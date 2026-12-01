import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import { spawn, type ChildProcess } from 'node:child_process';
import type { Request, Response, NextFunction } from 'express';

export const INVISIPROXY_MOUNT_PREFIX = '/invisiproxy';
export const INVISIPROXY_UPSTREAM_HOST = '127.0.0.1';
export const INVISIPROXY_DEFAULT_PORT = Number(process.env.INVISIPROXY_PORT || 8787);

const STRIPPED_DOWNSTREAM_HEADERS = new Set([
  // Allow embedding /invisiproxy/ inside the app iframe even when hosted inside an outer cross-origin preview frame
  'x-frame-options',
  'cross-origin-resource-policy',
  'cross-origin-opener-policy',
  'origin-agent-cluster',
]);

export function isInvisiProxyPath(rawUrl: string | undefined | null): boolean {
  if (!rawUrl) return false;
  const pathname = rawUrl.split(/[?#]/, 1)[0];
  return (
    pathname === INVISIPROXY_MOUNT_PREFIX ||
    pathname.startsWith(`${INVISIPROXY_MOUNT_PREFIX}/`)
  );
}

export function shouldRedirectInvisiProxyRoot(rawUrl: string | undefined | null): string | null {
  if (!rawUrl) return null;
  const queryIdx = rawUrl.indexOf('?');
  const pathname = queryIdx === -1 ? rawUrl : rawUrl.slice(0, queryIdx);
  if (pathname !== INVISIPROXY_MOUNT_PREFIX) return null;
  const search = queryIdx === -1 ? '' : rawUrl.slice(queryIdx);
  return `${INVISIPROXY_MOUNT_PREFIX}/${search}`;
}

export function buildUpstreamHttpHeaders(
  incomingHeaders: http.IncomingHttpHeaders
): http.OutgoingHttpHeaders {
  const out: http.OutgoingHttpHeaders = {};
  for (const [key, value] of Object.entries(incomingHeaders)) {
    if (value === undefined) continue;
    const lower = key.toLowerCase();
    // Skip hop-by-hop connection directives so Node's http.request manages sockets cleanly
    if (lower === 'connection' || lower === 'keep-alive' || lower === 'proxy-connection') {
      continue;
    }
    out[key] = value;
  }
  return out;
}

export function buildDownstreamResponseHeaders(
  upstreamHeaders: http.IncomingHttpHeaders
): http.OutgoingHttpHeaders {
  const out: http.OutgoingHttpHeaders = {};
  const rawContentType = String(upstreamHeaders['content-type'] || '').toLowerCase();
  const isDynamicHtmlOrJs =
    rawContentType.includes('text/html') ||
    rawContentType.includes('javascript') ||
    rawContentType.includes('ecmascript');
  for (const [key, value] of Object.entries(upstreamHeaders)) {
    if (value === undefined) continue;
    const lower = key.toLowerCase();
    if (STRIPPED_DOWNSTREAM_HEADERS.has(lower)) {
      continue;
    }
    if (lower === 'cache-control' && isDynamicHtmlOrJs) {
      out[key] = 'no-cache, no-store, must-revalidate';
      continue;
    }
    out[key] = value;
  }
  if (isDynamicHtmlOrJs && !('cache-control' in out)) {
    out['cache-control'] = 'no-cache, no-store, must-revalidate';
  }
  return out;
}

const VALID_HOST_RE = /^[a-z0-9.-]+(?::\d+)?$/i;

function isLoopbackHost(hostHeader: string | null): boolean {
  if (!hostHeader) return true;
  const normalized = hostHeader.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const hostname = normalized.split(':')[0] || '';
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '0.0.0.0' ||
    hostname === '::1'
  );
}

function isTrustedPreviewOriginHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower.endsWith('.run.app') ||
    lower.endsWith('.googleusercontent.com') ||
    lower.endsWith('.web.app') ||
    lower.endsWith('.firebaseapp.com')
  );
}

function extractValidForwardedHost(rawHeaders: string[]): string | null {
  let rfcForwardedHost: string | null = null;
  let incomingHost: string | null = null;
  let originHeader: string | null = null;

  for (let i = 0; i < rawHeaders.length; i += 2) {
    const name = rawHeaders[i];
    const value = rawHeaders[i + 1];
    if (!name || !value) continue;
    const lower = name.toLowerCase();
    if (lower === 'x-forwarded-host') {
      const first = value.split(',')[0]?.trim();
      if (first && VALID_HOST_RE.test(first)) {
        return first;
      }
    } else if (lower === 'forwarded' && !rfcForwardedHost) {
      const firstEntry = value.split(',')[0] ?? '';
      const hostMatch = firstEntry.match(/(?:^|;)\s*host="?([^";\s]+)"?/i);
      const candidate = hostMatch?.[1]?.trim();
      if (candidate && VALID_HOST_RE.test(candidate)) {
        rfcForwardedHost = candidate;
      }
    } else if (lower === 'host' && !incomingHost) {
      incomingHost = value.trim();
    } else if (lower === 'origin' && !originHeader) {
      originHeader = value.trim();
    }
  }

  if (rfcForwardedHost) {
    return rfcForwardedHost;
  }

  // When a reverse proxy (e.g. Cloud Run) rewrites Host to loopback without sending
  // X-Forwarded-Host / Forwarded, allow normalizing Host ONLY to a trusted preview origin
  // so fromOwnSite() accepts legitimate first-party Wisp upgrades while still blocking
  // arbitrary external third-party origins.
  if (originHeader && isLoopbackHost(incomingHost)) {
    try {
      const parsed = new URL(originHeader);
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        isTrustedPreviewOriginHostname(parsed.hostname) &&
        VALID_HOST_RE.test(parsed.host)
      ) {
        return parsed.host;
      }
    } catch {
      // ignore invalid origin
    }
  }

  return null;
}

function stripCrlf(value: string): string {
  return value.replace(/[\r\n]+/g, '');
}

export function buildRawUpgradeRequest(
  method: string,
  url: string,
  rawHeaders: string[]
): string {
  const safeMethod = stripCrlf(method || 'GET').replace(/[^A-Z]/gi, '') || 'GET';
  const safeUrl = stripCrlf(url || `${INVISIPROXY_MOUNT_PREFIX}/`).replace(/\s+/g, '');
  const forwardedHost = extractValidForwardedHost(rawHeaders);
  const lines: string[] = [`${safeMethod} ${safeUrl} HTTP/1.1`];
  let sawHost = false;
  for (let i = 0; i < rawHeaders.length; i += 2) {
    const rawName = rawHeaders[i];
    const rawValue = rawHeaders[i + 1];
    if (rawName === undefined || rawValue === undefined) continue;
    const name = stripCrlf(rawName).trim();
    const value = stripCrlf(rawValue);
    if (!name || !/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(name)) continue;
    if (name.toLowerCase() === 'host') {
      sawHost = true;
      lines.push(`${name}: ${forwardedHost ?? value}`);
    } else {
      lines.push(`${name}: ${value}`);
    }
  }
  if (!sawHost && forwardedHost) {
    lines.push(`Host: ${forwardedHost}`);
  }
  return `${lines.join('\r\n')}\r\n\r\n`;
}

let activeChild: ChildProcess | null = null;
let lastWorkspaceRoot: string | null = null;
let shutdownHooksRegistered = false;
let buildAttempted = false;

export function stopInvisiProxyProcess(): void {
  if (activeChild && !activeChild.killed) {
    try {
      activeChild.kill('SIGTERM');
    } catch {
      // ignore
    }
  }
  activeChild = null;
}

let buildInProgress = false;

export function getInvisiProxyArtifactPaths(projectDir: string) {
  return {
    serverEntry: path.join(projectDir, 'compiled', 'server.js'),
    routesManifest: path.join(projectDir, 'views', 'compiled', 'routes.json'),
    scramjetCore: path.join(projectDir, 'views', 'compiled', 'scram3', 'scramjet3.js'),
  };
}

function isInvisiProxyBuilt(projectDir: string): boolean {
  const { serverEntry, routesManifest, scramjetCore } = getInvisiProxyArtifactPaths(projectDir);
  return fs.existsSync(serverEntry) && fs.existsSync(routesManifest) && fs.existsSync(scramjetCore);
}

function triggerBackgroundBuild(workspaceRoot: string, projectDir: string, port: number): void {
  if (buildAttempted || buildInProgress || !fs.existsSync(path.join(projectDir, 'package.json'))) {
    return;
  }
  buildAttempted = true;
  buildInProgress = true;

  const viteBin = path.join(projectDir, 'node_modules', '.bin', 'vite');
  const runViteBuild = () => {
    if (!fs.existsSync(viteBin)) {
      buildInProgress = false;
      console.error('[InvisiProxyLTS] Vite binary unavailable after install.');
      return;
    }
    console.log('[InvisiProxyLTS] Building official InvisiProxy LTS v8.4.1 in background...');
    const buildProc = spawn(viteBin, ['build', '--configLoader', 'native'], {
      cwd: projectDir,
      stdio: 'inherit',
    });
    buildProc.on('exit', (code) => {
      buildInProgress = false;
      if (code === 0 && isInvisiProxyBuilt(projectDir)) {
        ensureInvisiProxyProcess(workspaceRoot, port);
      } else {
        console.error(`[InvisiProxyLTS] Background build exited with code ${code ?? 'unknown'}`);
      }
    });
  };

  if (!fs.existsSync(viteBin)) {
    console.log('[InvisiProxyLTS] Installing upstream dependencies in background...');
    const installProc = spawn(
      'npm',
      ['install', '--legacy-peer-deps', '--no-audit', '--no-fund', '--engine-strict=false'],
      { cwd: projectDir, stdio: 'inherit' }
    );
    installProc.on('exit', (code) => {
      if (code === 0) {
        runViteBuild();
      } else {
        buildInProgress = false;
        console.error(`[InvisiProxyLTS] Dependency install exited with code ${code ?? 'unknown'}`);
      }
    });
  } else {
    runViteBuild();
  }
}

export function ensureInvisiProxyProcess(
  workspaceRoot: string,
  port: number = INVISIPROXY_DEFAULT_PORT
): ChildProcess | null {
  lastWorkspaceRoot = workspaceRoot;
  if (activeChild && activeChild.exitCode === null && !activeChild.killed) {
    return activeChild;
  }

  const projectDir = path.join(workspaceRoot, 'invisiproxy-lts');
  const { serverEntry } = getInvisiProxyArtifactPaths(projectDir);
  const finalwispDir = path.join(projectDir, 'bin');
  const finalwispBin = path.join(finalwispDir, 'finalwisp');

  if (!isInvisiProxyBuilt(projectDir)) {
    console.warn(`[InvisiProxyLTS] Compiled build not found at ${serverEntry}; starting async build.`);
    triggerBackgroundBuild(workspaceRoot, projectDir, port);
    return null;
  }

  const childEnv: NodeJS.ProcessEnv = {
    ...process.env,
    PORT: String(port),
    NODE_ENV: 'production',
  };
  if (fs.existsSync(finalwispBin)) {
    try {
      fs.chmodSync(finalwispBin, 0o755);
    } catch {
      // ignore if read-only filesystem
    }
    childEnv.FINALWISP_BIN = finalwispDir;
  }

  const child = spawn(process.execPath, [serverEntry], {
    cwd: projectDir,
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  activeChild = child;

  child.stdout?.on('data', (chunk: Buffer) => {
    const text = chunk.toString('utf8').trim();
    if (text) console.log(`[InvisiProxyLTS] ${text}`);
  });
  child.stderr?.on('data', (chunk: Buffer) => {
    const text = chunk.toString('utf8').trim();
    if (text) console.error(`[InvisiProxyLTS] ${text}`);
  });
  child.on('exit', (code, signal) => {
    if (activeChild === child) {
      activeChild = null;
    }
    if (code !== 0 && code !== null) {
      console.error(`[InvisiProxyLTS] Exited with code ${code} (signal ${signal ?? 'none'})`);
    }
  });

  if (!shutdownHooksRegistered) {
    shutdownHooksRegistered = true;
    const cleanup = () => stopInvisiProxyProcess();
    process.once('exit', cleanup);
    process.once('SIGINT', () => {
      cleanup();
      process.exit(0);
    });
    process.once('SIGTERM', () => {
      cleanup();
      process.exit(0);
    });
  }

  return child;
}

export function createInvisiProxyHttpMiddleware(
  port: number = INVISIPROXY_DEFAULT_PORT,
  workspaceRoot?: string
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const rawUrl = req.originalUrl || req.url || '';
    if (!isInvisiProxyPath(rawUrl)) {
      next();
      return;
    }

    const root = workspaceRoot ?? lastWorkspaceRoot;
    if (root && (!activeChild || activeChild.exitCode !== null || activeChild.killed)) {
      ensureInvisiProxyProcess(root, port);
    }

    const redirectTarget = shouldRedirectInvisiProxyRoot(rawUrl);
    if (redirectTarget) {
      res.redirect(302, redirectTarget);
      return;
    }

    const proxyReq = http.request(
      {
        hostname: INVISIPROXY_UPSTREAM_HOST,
        port,
        method: req.method,
        path: rawUrl,
        headers: buildUpstreamHttpHeaders(req.headers),
      },
      (proxyRes) => {
        res.writeHead(
          proxyRes.statusCode ?? 502,
          proxyRes.statusMessage,
          buildDownstreamResponseHeaders(proxyRes.headers)
        );
        proxyRes.pipe(res);
      }
    );

    proxyReq.on('error', (err) => {
      if (!res.headersSent) {
        res.status(503).send(`InvisiProxy LTS upstream unavailable: ${err.message}`);
      } else {
        res.end();
      }
    });

    req.on('aborted', () => {
      proxyReq.destroy();
    });

    req.pipe(proxyReq);
  };
}

export function proxyInvisiProxyUpgrade(
  req: http.IncomingMessage,
  clientSocket: net.Socket,
  head: Buffer,
  port: number = INVISIPROXY_DEFAULT_PORT
): void {
  if (lastWorkspaceRoot && (!activeChild || activeChild.exitCode !== null || activeChild.killed)) {
    ensureInvisiProxyProcess(lastWorkspaceRoot, port);
  }

  const upstream = net.connect({ host: INVISIPROXY_UPSTREAM_HOST, port }, () => {
    const rawRequest = buildRawUpgradeRequest(
      req.method || 'GET',
      req.url || `${INVISIPROXY_MOUNT_PREFIX}/`,
      req.rawHeaders || []
    );
    upstream.write(rawRequest);
    if (head && head.length > 0) {
      upstream.write(head);
    }
    upstream.pipe(clientSocket);
    clientSocket.pipe(upstream);
  });

  const destroyBoth = () => {
    if (!clientSocket.destroyed) clientSocket.destroy();
    if (!upstream.destroyed) upstream.destroy();
  };

  upstream.on('error', () => {
    if (!clientSocket.destroyed) {
      try {
        clientSocket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n');
      } catch {
        // ignore
      }
    }
    destroyBoth();
  });

  clientSocket.on('error', destroyBoth);
  upstream.on('close', () => {
    if (!clientSocket.destroyed) clientSocket.end();
  });
  clientSocket.on('close', () => {
    if (!upstream.destroyed) upstream.end();
  });
}
