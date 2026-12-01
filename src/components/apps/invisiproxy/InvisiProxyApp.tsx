/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { RefreshCw, AlertCircle, ExternalLink, Server } from 'lucide-react';
import {
  getConfiguredBackendBaseUrl,
  isStaticHostingWithoutBackend,
  resolveBackendUrl,
  saveConfiguredBackendBaseUrl,
} from '../../../utils/githubHosting';

export type InvisiPageRoute =
  | 'browse'
  | 'overview'
  | 'apps'
  | 'partners'
  | 'docs'
  | 'faq'
  | 'credits'
  | 'privacy';

interface InvisiProxyAppProps {
  isDark?: boolean;
  initialUrl?: string;
  initialRoute?: InvisiPageRoute;
  onTitleChange?: (title: string) => void;
  onNotify?: (title: string, content: string) => void;
}

const MOUNT_BASE = '/invisiproxy';

function resolveMountPath(route?: InvisiPageRoute): string {
  switch (route) {
    case 'overview':
      return `${MOUNT_BASE}/`;
    case 'apps':
      return `${MOUNT_BASE}/apps`;
    case 'partners':
      return `${MOUNT_BASE}/partners`;
    case 'docs':
      return `${MOUNT_BASE}/documentation`;
    case 'faq':
      return `${MOUNT_BASE}/questions`;
    case 'credits':
      return `${MOUNT_BASE}/credits`;
    case 'privacy':
      return `${MOUNT_BASE}/privacy`;
    case 'browse':
    default:
      return `${MOUNT_BASE}/browsing`;
  }
}

export const InvisiProxyApp: React.FC<InvisiProxyAppProps> = ({
  initialRoute = 'browse',
  onTitleChange,
}) => {
  const [backendInput, setBackendInput] = useState<string>(() => getConfiguredBackendBaseUrl());
  const [backendBase, setBackendBase] = useState<string>(() => getConfiguredBackendBaseUrl());
  const [serverState, setServerState] = useState<'checking' | 'ready' | 'static' | 'error'>(() =>
    isStaticHostingWithoutBackend() ? 'static' : 'checking'
  );
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  const iframeSrc = resolveBackendUrl(resolveMountPath(initialRoute), backendBase);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const onTitleChangeRef = useRef(onTitleChange);
  onTitleChangeRef.current = onTitleChange;
  const lastTitleRef = useRef<string>('');

  const syncTitle = useCallback((nextTitle: string | undefined | null) => {
    const cleaned = (nextTitle || '').trim();
    if (!cleaned || cleaned === lastTitleRef.current) return;
    lastTitleRef.current = cleaned;
    onTitleChangeRef.current?.(cleaned);
  }, []);

  const probeServer = useCallback(
    async (signal: AbortSignal) => {
      if (isStaticHostingWithoutBackend(undefined, backendBase)) {
        if (!signal.aborted) {
          setServerState('static');
          setErrorMessage('');
        }
        return;
      }

      const probeUrl = resolveBackendUrl(`${MOUNT_BASE}/favicon.ico`, backendBase);
      const deadline = Date.now() + 45_000;
      while (!signal.aborted && Date.now() < deadline) {
        try {
          const res = await fetch(probeUrl, {
            method: 'GET',
            cache: 'no-store',
            credentials: backendBase ? 'omit' : 'include',
            signal,
          });
          if (res.ok) {
            const ct = (res.headers.get('content-type') || '').toLowerCase();
            // Reject static host SPA HTML 200 fallback pages when probing favicon.ico
            if (!ct.includes('text/html')) {
              if (!signal.aborted) {
                setServerState('ready');
                setErrorMessage('');
              }
              return;
            }
          }
          if (res.status === 404 && !backendBase) {
            if (!signal.aborted) {
              setServerState('static');
              setErrorMessage('');
            }
            return;
          }
        } catch {
          // upstream still booting
        }
        await new Promise<void>((resolve) => {
          const timer = window.setTimeout(resolve, 400);
          signal.addEventListener(
            'abort',
            () => {
              window.clearTimeout(timer);
              resolve();
            },
            { once: true }
          );
        });
      }
      if (!signal.aborted) {
        setServerState('error');
        setErrorMessage('The InvisiProxy LTS server did not respond in time.');
      }
    },
    [backendBase]
  );

  useEffect(() => {
    const controller = new AbortController();
    if (isStaticHostingWithoutBackend(undefined, backendBase)) {
      setServerState('static');
      return () => controller.abort();
    }
    setServerState('checking');
    void probeServer(controller.signal);
    return () => controller.abort();
  }, [probeServer, reloadNonce, backendBase]);

  const handleSaveBackend = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = saveConfiguredBackendBaseUrl(backendInput);
    setBackendInput(saved);
    setBackendBase(saved);
    setReloadNonce((n) => n + 1);
  };

  const handleIframeLoad = useCallback(() => {
    try {
      const doc = iframeRef.current?.contentDocument;
      if (doc?.title) {
        syncTitle(doc.title);
      }
    } catch {
      // ignore cross-origin access if navigated externally
    }
  }, [syncTitle]);

  useEffect(() => {
    if (serverState !== 'ready') return;
    const timer = window.setInterval(() => {
      try {
        const doc = iframeRef.current?.contentDocument;
        if (doc?.title) {
          syncTitle(doc.title);
        }
      } catch {
        // ignore
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [serverState, syncTitle]);

  return (
    <div
      data-testid="invisiproxy-app"
      className="flex flex-col w-full h-full overflow-hidden bg-[#0d1117] text-[#e6edf3] relative"
    >
      {serverState === 'ready' ? (
        <iframe
          key={`${reloadNonce}-${backendBase}`}
          ref={iframeRef}
          src={iframeSrc}
          title="InvisiProxy LTS v8.4.1"
          data-testid="invisiproxy-live-frame"
          onLoad={handleIframeLoad}
          className="w-full h-full flex-1 border-0 bg-[#0d1117]"
          allow="fullscreen; clipboard-read; clipboard-write; autoplay; encrypted-media"
        />
      ) : serverState === 'checking' ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <RefreshCw className="w-6 h-6 text-[#e63946] animate-spin" />
          <p className="text-[14px] font-medium text-[#e6edf3]">
            Starting InvisiProxy LTS v8.4.1…
          </p>
        </div>
      ) : serverState === 'static' ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-4 p-6 text-center max-w-md mx-auto">
          <Server className="w-8 h-8 text-[#58a6ff]" />
          <div className="flex flex-col gap-1.5">
            <p className="text-[15px] font-semibold text-[#e6edf3]">
              Static GitHub Pages Mode
            </p>
            <p className="text-[13px] text-[#9aa4b2] leading-relaxed">
              InvisiProxy LTS needs the Node.js Express server (<code className="text-[#e6edf3]">npm start</code>) to proxy websites. Connect a deployed companion backend URL below to enable it on GitHub Pages.
            </p>
          </div>
          <form onSubmit={handleSaveBackend} className="w-full flex items-center gap-2">
            <input
              type="url"
              value={backendInput}
              onChange={(e) => setBackendInput(e.target.value)}
              placeholder="https://your-backend.onrender.com"
              aria-label="Companion backend URL"
              className="flex-1 px-3 py-2 rounded-lg bg-white/[0.06] border border-white/15 text-[13px] text-[#e6edf3] placeholder:text-[#6e7681] focus:outline-none focus:border-[#58a6ff]"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-lg bg-[#238636] hover:bg-[#2ea043] text-white text-[13px] font-medium cursor-pointer shrink-0"
            >
              Connect
            </button>
          </form>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center gap-4 p-6 text-center max-w-md mx-auto">
          <AlertCircle className="w-7 h-7 text-[#e63946]" />
          <div className="flex flex-col gap-1">
            <p className="text-[15px] font-semibold text-[#e6edf3]">
              InvisiProxy LTS Unavailable
            </p>
            <p className="text-[13px] text-[#9aa4b2]">
              {errorMessage || 'Could not reach the local InvisiProxy LTS server.'}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="px-4 py-2 rounded-lg bg-[#e63946] text-white text-[13px] font-semibold hover:opacity-90 cursor-pointer"
            >
              Retry Connection
            </button>
            <a
              href={iframeSrc}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 text-[#e6edf3] text-[13px] font-medium hover:bg-white/15"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Directly
            </a>
          </div>
        </div>
      )}
    </div>
  );
};

export default InvisiProxyApp;
