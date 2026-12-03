/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { resolveFaviconUrl } from './githubHosting';

export const CUSTOM_APPS_STORAGE_KEY = 'win11_custom_installed_apps_v1';
export const CUSTOM_APPS_CHANGED_EVENT = 'win11-custom-apps-changed';
export const DOWNLOAD_META_MARKER = '<!--LINWIZE_DOWNLOAD_META:';
export const DOWNLOAD_META_END = ':LINWIZE_META_END-->';

export type DownloadedPackageKind =
  | 'installer'
  | 'html-app'
  | 'archive'
  | 'image'
  | 'media'
  | 'pdf'
  | 'script'
  | 'document';

export interface DownloadedPackageMeta {
  fileName: string;
  appName: string;
  publisher: string;
  version: string;
  kind: DownloadedPackageKind;
  downloadUrl?: string;
  sourceUrl?: string;
  launchUrl?: string;
  contentType?: string;
  sizeBytes?: number;
  sizeLabel?: string;
  accentColor: string;
  iconLetter: string;
  iconKey?: string;
  faviconUrl?: string;
  dataUrl?: string;
  installedAppId?: string;
}

export interface CustomInstalledApp {
  id: string;
  name: string;
  publisher: string;
  version: string;
  launchUrl?: string;
  htmlContent?: string;
  sourceUrl?: string;
  installerFileName?: string;
  installDir: string;
  accentColor: string;
  iconLetter: string;
  iconKey?: string;
  faviconUrl?: string;
  sizeLabel: string;
  sizeBytes: number;
  installedAt: string;
  showOnDesktop: boolean;
}

interface KnownAppBlueprint {
  pattern: RegExp;
  name: string;
  publisher: string;
  launchUrl: string;
  accentColor: string;
  iconKey?: string;
}

const KNOWN_DOWNLOAD_APPS: KnownAppBlueprint[] = [
  { pattern: /discord/i, name: 'Discord', publisher: 'Discord Inc.', launchUrl: 'https://discord.com/app', accentColor: '#5865F2' },
  { pattern: /spotify/i, name: 'Spotify', publisher: 'Spotify AB', launchUrl: 'https://open.spotify.com', accentColor: '#1DB954', iconKey: 'spotify' },
  { pattern: /vscode|visual[\s._-]*studio[\s._-]*code|code[\s._-]*setup/i, name: 'Visual Studio Code', publisher: 'Microsoft Corporation', launchUrl: 'https://vscode.dev', accentColor: '#007ACC', iconKey: 'vscode' },
  { pattern: /roblox/i, name: 'Roblox Player', publisher: 'Roblox Corporation', launchUrl: 'https://www.roblox.com/discover', accentColor: '#00A2FF' },
  { pattern: /steam/i, name: 'Steam', publisher: 'Valve Corporation', launchUrl: 'https://store.steampowered.com', accentColor: '#1B2838' },
  { pattern: /minecraft/i, name: 'Minecraft Launcher', publisher: 'Mojang Studios', launchUrl: 'https://classic.minecraft.net', accentColor: '#3C8527' },
  { pattern: /photopea|photoshop/i, name: 'Photopea Studio', publisher: 'Photopea', launchUrl: 'https://www.photopea.com', accentColor: '#18A497' },
  { pattern: /figma/i, name: 'Figma Desktop', publisher: 'Figma, Inc.', launchUrl: 'https://www.figma.com', accentColor: '#A259FF' },
  { pattern: /canva/i, name: 'Canva', publisher: 'Canva Pty Ltd', launchUrl: 'https://www.canva.com', accentColor: '#00C4CC' },
  { pattern: /notion/i, name: 'Notion', publisher: 'Notion Labs, Inc.', launchUrl: 'https://www.notion.so', accentColor: '#191919' },
  { pattern: /slack/i, name: 'Slack', publisher: 'Salesforce', launchUrl: 'https://app.slack.com', accentColor: '#4A154B' },
  { pattern: /zoom/i, name: 'Zoom Workplace', publisher: 'Zoom Video Communications', launchUrl: 'https://app.zoom.us', accentColor: '#2D8CFF' },
  { pattern: /telegram/i, name: 'Telegram Desktop', publisher: 'Telegram FZ-LLC', launchUrl: 'https://web.telegram.org', accentColor: '#2AABEE' },
  { pattern: /whatsapp/i, name: 'WhatsApp Desktop', publisher: 'Meta Platforms', launchUrl: 'https://web.whatsapp.com', accentColor: '#25D366' },
  { pattern: /vlc/i, name: 'VLC Media Player', publisher: 'VideoLAN', launchUrl: 'https://www.videolan.org/vlc/', accentColor: '#FF8800' },
  { pattern: /obs[\s._-]*studio|obs[\s._-]*setup|\bobs\b/i, name: 'OBS Studio', publisher: 'OBS Project', launchUrl: 'https://obsproject.com', accentColor: '#302E31' },
  { pattern: /gimp/i, name: 'GIMP Image Editor', publisher: 'The GIMP Team', launchUrl: 'https://www.photopea.com', accentColor: '#5C5543' },
  { pattern: /audacity/i, name: 'Audacity', publisher: 'Muse Group', launchUrl: 'https://www.audacityteam.org', accentColor: '#0000CC' },
  { pattern: /blender/i, name: 'Blender 4.2', publisher: 'Blender Foundation', launchUrl: 'internal://blender', accentColor: '#E87D0D', iconKey: 'blender' },
  { pattern: /scratch/i, name: 'Scratch Desktop', publisher: 'MIT Scratch Foundation', launchUrl: 'https://scratch.mit.edu/projects/editor/', accentColor: '#F59E0B' },
  { pattern: /excalidraw/i, name: 'Excalidraw', publisher: 'Excalidraw', launchUrl: 'https://excalidraw.com', accentColor: '#6965DB' },
  { pattern: /codepen/i, name: 'CodePen', publisher: 'CodePen', launchUrl: 'https://codepen.io/pen/', accentColor: '#1E1F26' },
  { pattern: /github[\s._-]*desktop|github/i, name: 'GitHub Desktop', publisher: 'GitHub, Inc.', launchUrl: 'https://github.com', accentColor: '#24292F' },
  { pattern: /twitch/i, name: 'Twitch', publisher: 'Twitch Interactive', launchUrl: 'https://www.twitch.tv', accentColor: '#9146FF' },
  { pattern: /youtube[\s._-]*music/i, name: 'YouTube Music', publisher: 'Google LLC', launchUrl: 'https://music.youtube.com', accentColor: '#FF0000' },
  { pattern: /youtube/i, name: 'YouTube App', publisher: 'Google LLC', launchUrl: 'https://www.youtube.com', accentColor: '#FF0033' },
  { pattern: /reddit/i, name: 'Reddit', publisher: 'Reddit, Inc.', launchUrl: 'https://www.reddit.com', accentColor: '#FF4500' },
  { pattern: /firefox/i, name: 'Mozilla Firefox', publisher: 'Mozilla Corporation', launchUrl: 'https://www.mozilla.org', accentColor: '#FF7139' },
  { pattern: /opera/i, name: 'Opera GX', publisher: 'Opera Software', launchUrl: 'https://www.opera.com/gx', accentColor: '#FA1E4E' },
  { pattern: /brave/i, name: 'Brave Browser', publisher: 'Brave Software', launchUrl: 'https://search.brave.com', accentColor: '#FB542B' },
  { pattern: /epic[\s._-]*games/i, name: 'Epic Games Launcher', publisher: 'Epic Games, Inc.', launchUrl: 'https://store.epicgames.com', accentColor: '#2F2D2E' },
  { pattern: /itch/i, name: 'itch.io App', publisher: 'itch corp', launchUrl: 'https://itch.io', accentColor: '#FA5C5C' },
  { pattern: /7z|7-zip|7zip/i, name: '7-Zip File Manager', publisher: 'Igor Pavlov', launchUrl: 'https://www.7-zip.org', accentColor: '#334155' },
  { pattern: /python/i, name: 'Python 3.12', publisher: 'Python Software Foundation', launchUrl: 'https://www.python.org/shell/', accentColor: '#3776AB' },
  { pattern: /nodejs|node-v/i, name: 'Node.js Runtime', publisher: 'OpenJS Foundation', launchUrl: 'https://nodejs.org', accentColor: '#339933' },
  { pattern: /git[\s._-]*setup|\bgit-\d/i, name: 'Git for Windows', publisher: 'The Git Development Community', launchUrl: 'https://git-scm.com', accentColor: '#F05032' },
  { pattern: /notepad\+\+|npp\./i, name: 'Notepad++', publisher: 'Don Ho', launchUrl: 'internal://notepad', accentColor: '#84CC16', iconKey: 'notepad' },
  { pattern: /paint/i, name: 'Paint Studio', publisher: 'Microsoft Corporation', launchUrl: 'https://paint.js.org', accentColor: '#0EA5E9', iconKey: 'paint' },
  { pattern: /capcut/i, name: 'CapCut Editor', publisher: 'ByteDance', launchUrl: 'https://www.capcut.com', accentColor: '#111827' },
  { pattern: /postman/i, name: 'Postman', publisher: 'Postman, Inc.', launchUrl: 'https://web.postman.co', accentColor: '#FF6C37' },
];

export const DOWNLOADABLE_EXTENSIONS = new Set<string>([
  'exe', 'msi', 'msix', 'appx', 'dmg', 'pkg', 'appimage', 'deb', 'rpm', 'apk', 'jar',
  'zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'iso', 'cab',
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'rtf', 'epub',
  'mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a', 'mp4', 'mkv', 'webm', 'mov', 'avi',
  'ttf', 'otf', 'crx', 'xpi', 'vsix', 'torrent', 'wasm',
  'bat', 'cmd', 'ps1', 'sh',
]);

export const INSTALLER_EXTENSIONS = new Set<string>([
  'exe', 'msi', 'msix', 'appx', 'dmg', 'pkg', 'appimage', 'deb', 'rpm', 'apk', 'jar', 'crx', 'vsix',
]);

const ARCHIVE_EXTENSIONS = new Set<string>(['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'iso']);
const IMAGE_EXTENSIONS = new Set<string>(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif']);
const MEDIA_EXTENSIONS = new Set<string>(['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a', 'mp4', 'mkv', 'webm', 'mov', 'avi']);
const SCRIPT_EXTENSIONS = new Set<string>(['bat', 'cmd', 'ps1', 'sh']);

const ACCENT_PALETTE = [
  '#0078D4', '#2563EB', '#7C3AED', '#0D9488', '#059669', '#EA580C', '#DB2777', '#4F46E5',
];

function hashColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return ACCENT_PALETTE[h % ACCENT_PALETTE.length];
}

export function getFileExtension(fileName: string): string {
  const clean = fileName.trim().split(/[?#]/)[0];
  const base = clean.split(/[\\/]/).pop() || clean;
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return '';
  return base.slice(dot + 1).toLowerCase();
}

export function formatFileSize(bytes?: number): string {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return '1.2 MB';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function isDownloadableUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (/^(?:blob|data):/i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    const ext = getFileExtension(parsed.pathname);
    if (ext && DOWNLOADABLE_EXTENSIONS.has(ext)) return true;
    const dlParam =
      parsed.searchParams.get('download') ||
      parsed.searchParams.get('dl') ||
      parsed.searchParams.get('response-content-disposition');
    if (dlParam && (dlParam === '1' || dlParam === 'true' || /attachment/i.test(dlParam))) {
      return true;
    }
    return false;
  } catch {
    const ext = getFileExtension(trimmed);
    return Boolean(ext && DOWNLOADABLE_EXTENSIONS.has(ext));
  }
}

export function extractFilenameFromHeadersOrUrl(
  rawUrl: string,
  contentDisposition?: string | null,
  contentType?: string | null,
  fallbackName?: string
): string {
  if (contentDisposition) {
    const utf8Match = contentDisposition.match(/filename\*\s*=\s*UTF-8''([^;\r\n]+)/i);
    if (utf8Match?.[1]) {
      try {
        const decoded = decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, ''));
        if (decoded) return sanitizeFileName(decoded);
      } catch {}
    }
    const plainMatch = contentDisposition.match(/filename\s*=\s*(?:"([^"]+)"|'([^']+)'|([^;\r\n]+))/i);
    const matched = plainMatch?.[1] || plainMatch?.[2] || plainMatch?.[3];
    if (matched && matched.trim()) {
      return sanitizeFileName(matched.trim());
    }
  }

  if (fallbackName && fallbackName.trim()) {
    return sanitizeFileName(fallbackName.trim());
  }

  try {
    const u = new URL(rawUrl);
    const seg = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '');
    if (seg && seg.includes('.') && seg.length <= 120) {
      return sanitizeFileName(seg);
    }
    const hostSlug = u.hostname.replace(/^www\./, '').replace(/[^a-zA-Z0-9._-]+/g, '_');
    const ext = inferExtFromContentType(contentType);
    return sanitizeFileName(`${hostSlug || 'download'}.${ext}`);
  } catch {
    return sanitizeFileName(fallbackName || 'download.bin');
  }
}

function inferExtFromContentType(contentType?: string | null): string {
  const ct = (contentType || '').toLowerCase().split(';')[0].trim();
  if (ct.includes('msdownload') || ct.includes('portable-executable')) return 'exe';
  if (ct.includes('x-msi')) return 'msi';
  if (ct.includes('zip')) return 'zip';
  if (ct.includes('pdf')) return 'pdf';
  if (ct.includes('png')) return 'png';
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg';
  if (ct.includes('webp')) return 'webp';
  if (ct.includes('svg')) return 'svg';
  if (ct.includes('gif')) return 'gif';
  if (ct.includes('mpeg') || ct.includes('mp3')) return 'mp3';
  if (ct.includes('mp4')) return 'mp4';
  if (ct.includes('webm')) return 'webm';
  if (ct.includes('json')) return 'json';
  if (ct.includes('html')) return 'html';
  if (ct.includes('plain')) return 'txt';
  return 'exe';
}

export function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || 'download.file').slice(0, 96);
}

function extractVersionFromName(fileName: string): string {
  const m = fileName.match(/(?:^|[\s._-])[vV]?(\d+\.\d+(?:\.\d+){0,2})(?:[\s._-]|$)/);
  return m?.[1] || '1.0.0';
}

function cleanHumanAppName(fileName: string): string {
  const withoutExt = fileName.replace(/\.[a-z0-9]{1,8}$/i, '');
  const stripped = withoutExt
    .replace(/(?:[-_.\s]+)(?:setup|installer|install|win64|win32|x64|x86_64|x86|amd64|arm64|user|system|portable|release|latest|stable|windows|win11|win10|official|full|web|offline|online)\b/gi, '')
    .replace(/(?:setup|installer)$/i, '')
    .replace(/(?:[-_.\s]+)[vV]?\d+(?:\.\d+){1,3}.*$/g, '')
    .replace(/[_.-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
  if (!stripped) return 'Downloaded App';
  return stripped
    .split(' ')
    .map((w) => (w.length <= 2 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ')
    .slice(0, 42);
}

function extractHostAndOrigin(rawUrl?: string): { host: string; origin: string } {
  if (!rawUrl) return { host: '', origin: '' };
  try {
    const u = new URL(rawUrl);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return { host: u.hostname.replace(/^www\./i, ''), origin: u.origin };
    }
  } catch {}
  return { host: '', origin: '' };
}

export function detectPackageKind(fileName: string, contentType?: string): DownloadedPackageKind {
  const ext = getFileExtension(fileName);
  const ct = (contentType || '').toLowerCase();
  if (INSTALLER_EXTENSIONS.has(ext) || ct.includes('msdownload') || ct.includes('portable-executable') || ct.includes('x-msi')) {
    return 'installer';
  }
  if (ext === 'html' || ext === 'htm') return 'html-app';
  if (ARCHIVE_EXTENSIONS.has(ext) || ct.includes('zip') || ct.includes('compressed')) return 'archive';
  if (IMAGE_EXTENSIONS.has(ext) || ct.startsWith('image/')) return 'image';
  if (MEDIA_EXTENSIONS.has(ext) || ct.startsWith('audio/') || ct.startsWith('video/')) return 'media';
  if (ext === 'pdf' || ct.includes('pdf')) return 'pdf';
  if (SCRIPT_EXTENSIONS.has(ext)) return 'script';
  return 'document';
}

export function parseDownloadedPackage(
  fileName: string,
  content?: string,
  sourceUrl?: string,
  downloadUrl?: string,
  contentType?: string,
  sizeBytes?: number
): DownloadedPackageMeta {
  const embedded = parseDownloadFileContent(content);
  const effectiveSource = sourceUrl || embedded.meta?.sourceUrl || '';
  const effectiveDownload = downloadUrl || embedded.meta?.downloadUrl || '';
  const effectiveType = contentType || embedded.meta?.contentType;
  const effectiveSize = sizeBytes ?? embedded.meta?.sizeBytes ?? (content ? content.length : undefined);

  const kind = embedded.meta?.kind || detectPackageKind(fileName, effectiveType);
  const lookupText = `${fileName} ${effectiveSource} ${effectiveDownload}`;
  const known = KNOWN_DOWNLOAD_APPS.find((entry) => entry.pattern.test(lookupText));

  const srcInfo = extractHostAndOrigin(effectiveSource);
  const dlInfo = extractHostAndOrigin(effectiveDownload);
  const fallbackOrigin = srcInfo.origin || dlInfo.origin;
  const fallbackHost = srcInfo.host || dlInfo.host;

  const appName = embedded.meta?.appName || known?.name || cleanHumanAppName(fileName);
  const publisher =
    embedded.meta?.publisher ||
    known?.publisher ||
    (fallbackHost ? `${fallbackHost} Publisher` : 'Verified Web Publisher');
  const version = embedded.meta?.version || extractVersionFromName(fileName);

  let launchUrl = embedded.meta?.launchUrl || known?.launchUrl;
  if (!launchUrl) {
    if (fallbackOrigin) {
      launchUrl = effectiveSource && effectiveSource.startsWith('http') ? effectiveSource : fallbackOrigin;
    } else if (kind === 'installer') {
      launchUrl = `https://www.google.com/search?q=${encodeURIComponent(appName)}`;
    }
  }

  const accentColor = embedded.meta?.accentColor || known?.accentColor || hashColor(appName);
  const iconLetter = (appName.replace(/[^A-Za-z0-9]/g, '').charAt(0) || 'A').toUpperCase();
  const faviconHost = (() => {
    try {
      if (launchUrl && launchUrl.startsWith('http')) return new URL(launchUrl).hostname;
    } catch {}
    return fallbackHost;
  })();

  return {
    fileName,
    appName,
    publisher,
    version,
    kind,
    downloadUrl: effectiveDownload || undefined,
    sourceUrl: effectiveSource || undefined,
    launchUrl,
    contentType: effectiveType,
    sizeBytes: effectiveSize,
    sizeLabel: embedded.meta?.sizeLabel || formatFileSize(effectiveSize),
    accentColor,
    iconLetter,
    iconKey: embedded.meta?.iconKey || known?.iconKey,
    faviconUrl:
      embedded.meta?.faviconUrl ||
      (faviconHost ? resolveFaviconUrl(faviconHost) : undefined),
    dataUrl: embedded.meta?.dataUrl,
    installedAppId: embedded.meta?.installedAppId,
  };
}

export function serializeDownloadFileContent(
  meta: Partial<DownloadedPackageMeta>,
  bodyText = ''
): string {
  const safeJson = JSON.stringify(meta).replace(/-->/g, '--\\u003e');
  return `${DOWNLOAD_META_MARKER}${safeJson}${DOWNLOAD_META_END}\n${bodyText}`;
}

export function parseDownloadFileContent(content?: string): {
  meta: Partial<DownloadedPackageMeta> | null;
  body: string;
} {
  if (!content || typeof content !== 'string') {
    return { meta: null, body: '' };
  }
  const start = content.indexOf(DOWNLOAD_META_MARKER);
  if (start === 0) {
    const end = content.indexOf(DOWNLOAD_META_END, DOWNLOAD_META_MARKER.length);
    if (end !== -1) {
      const jsonStr = content.slice(DOWNLOAD_META_MARKER.length, end);
      const body = content.slice(end + DOWNLOAD_META_END.length).replace(/^\r?\n/, '');
      try {
        const parsed = JSON.parse(jsonStr) as Partial<DownloadedPackageMeta>;
        return { meta: parsed, body };
      } catch {}
    }
  }
  return { meta: null, body: content };
}

export function loadCustomInstalledApps(): CustomInstalledApp[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = localStorage.getItem(CUSTOM_APPS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => x && typeof x.id === 'string' && typeof x.name === 'string') : [];
  } catch {
    return [];
  }
}

export function saveCustomInstalledApps(apps: CustomInstalledApp[]): CustomInstalledApp[] {
  if (typeof window !== 'undefined') {
    if (window.localStorage) {
      try {
        localStorage.setItem(CUSTOM_APPS_STORAGE_KEY, JSON.stringify(apps));
      } catch {}
    }
    try {
      window.dispatchEvent(new CustomEvent(CUSTOM_APPS_CHANGED_EVENT, { detail: apps }));
    } catch {}
  }
  return apps;
}

export function buildCustomAppSlug(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return `custom-app-${slug || 'app'}`;
}

export function installCustomApp(
  pkg: DownloadedPackageMeta,
  options?: { showOnDesktop?: boolean; htmlContent?: string }
): CustomInstalledApp {
  const existing = loadCustomInstalledApps();
  const id = buildCustomAppSlug(pkg.appName);
  const nowStr = new Date().toLocaleDateString();
  const entry: CustomInstalledApp = {
    id,
    name: pkg.appName,
    publisher: pkg.publisher,
    version: pkg.version,
    launchUrl: pkg.launchUrl,
    htmlContent: options?.htmlContent,
    sourceUrl: pkg.sourceUrl,
    installerFileName: pkg.fileName,
    installDir: `C:\\Program Files\\${pkg.appName}`,
    accentColor: pkg.accentColor,
    iconLetter: pkg.iconLetter,
    iconKey: pkg.iconKey,
    faviconUrl: pkg.faviconUrl,
    sizeLabel: pkg.sizeLabel || '24.6 MB',
    sizeBytes: pkg.sizeBytes || 25800000,
    installedAt: nowStr,
    showOnDesktop: options?.showOnDesktop !== false,
  };
  const next = [entry, ...existing.filter((a) => a.id !== id)];
  saveCustomInstalledApps(next);
  return entry;
}

export function uninstallCustomApp(id: string): CustomInstalledApp[] {
  const existing = loadCustomInstalledApps();
  const next = existing.filter((a) => a.id !== id);
  return saveCustomInstalledApps(next);
}

export function restoreCustomApp(app: CustomInstalledApp): CustomInstalledApp[] {
  const existing = loadCustomInstalledApps();
  const restored: CustomInstalledApp = { ...app, showOnDesktop: true };
  const next = [restored, ...existing.filter((a) => a.id !== restored.id)];
  return saveCustomInstalledApps(next);
}

export function getCustomAppIconName(app: Pick<CustomInstalledApp, 'iconKey' | 'accentColor' | 'iconLetter' | 'faviconUrl'>): string {
  return (
    app.iconKey ||
    `custom:${encodeURIComponent(app.accentColor)}:${encodeURIComponent(app.iconLetter)}${
      app.faviconUrl ? `:${encodeURIComponent(app.faviconUrl)}` : ''
    }`
  );
}

export function findCustomAppById(
  id: string,
  apps?: CustomInstalledApp[]
): CustomInstalledApp | undefined {
  const list = apps ?? loadCustomInstalledApps();
  return list.find((a) => a.id === id);
}
