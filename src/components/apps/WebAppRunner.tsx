/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Download,
  FolderOpen,
  HardDrive,
  Home,
  Info,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Pin,
  PinOff,
  RotateCw,
  Terminal,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CustomInstalledApp,
  DownloadedPackageKind,
  extractFilenameFromHeadersOrUrl,
  formatFileSize,
  getCustomAppIconName,
  parseDownloadedPackage,
  serializeDownloadFileContent,
} from '../../utils/downloadedApps';
import { VirtualFileSystem } from '../../utils/fileSystem';
import { useWindowChrome } from '../WindowFrame';
import { renderAppIcon } from '../Win11Icons';
import {
  isStaticHostingWithoutBackend,
  isTrustedProxyMessageOrigin,
  resolveBackendUrl,
} from '../../utils/githubHosting';

interface WebAppRunnerProps {
  app?: CustomInstalledApp;
  title?: string;
  launchUrl?: string;
  htmlContent?: string;
  dataUrl?: string;
  kind?: DownloadedPackageKind;
  fileName?: string;
  accentColor?: string;
  iconLetter?: string;
  isDark: boolean;
  fs?: VirtualFileSystem;
  onNotify?: (title: string, content: string) => void;
  onLaunchTerminal?: () => void;
  onOpenDownloads?: () => void;
  isPinnedToTaskbar?: boolean;
  onTogglePinToTaskbar?: () => void;
  onUninstallApp?: (appKey: string) => boolean;
}

const FULL_APP_IFRAME_ALLOW =
  'autoplay; fullscreen; clipboard-read; clipboard-write; gamepad; pointer-lock; microphone; camera; display-capture; encrypted-media; picture-in-picture; accelerometer; gyroscope; web-share';

const FULL_APP_IFRAME_SANDBOX =
  'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-presentation allow-downloads allow-pointer-lock';

function buildLinwizeProxyUrl(rawUrl: string): string {
  if (isStaticHostingWithoutBackend()) {
    return rawUrl;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      const proto = parsed.protocol.replace(':', '');
      return resolveBackendUrl(`/proxy/${proto}/${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`);
    }
  } catch {}
  return resolveBackendUrl(`/api/proxy?url=${encodeURIComponent(rawUrl)}`);
}

export const WebAppRunner: React.FC<WebAppRunnerProps> = ({
  app,
  title,
  launchUrl,
  htmlContent,
  dataUrl,
  kind,
  fileName,
  accentColor,
  iconLetter,
  isDark,
  fs,
  onNotify,
  onLaunchTerminal,
  onOpenDownloads,
  isPinnedToTaskbar,
  onTogglePinToTaskbar,
  onUninstallApp,
}) => {
  const chrome = useWindowChrome();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const initialTitle = title || app?.name || fileName || 'Windows App';
  const resolvedUrl = launchUrl || app?.launchUrl || app?.sourceUrl || '';
  const resolvedHtml = htmlContent || app?.htmlContent || '';
  const resolvedAccent = accentColor || app?.accentColor || '#0067c0';
  const resolvedLetter = iconLetter || app?.iconLetter || initialTitle.charAt(0).toUpperCase();
  const resolvedIconName = useMemo(
    () =>
      app
        ? getCustomAppIconName(app)
        : `custom:${encodeURIComponent(resolvedAccent)}:${encodeURIComponent(resolvedLetter)}`,
    [app, resolvedAccent, resolvedLetter]
  );

  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [currentUrl, setCurrentUrl] = useState<string>(resolvedUrl);
  const [liveTitle, setLiveTitle] = useState<string>(initialTitle);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(resolvedUrl && !resolvedHtml && !dataUrl));
  const [showAppMenu, setShowAppMenu] = useState<boolean>(false);
  const [showAppInfo, setShowAppInfo] = useState<boolean>(false);
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [isViewportFullscreen, setIsViewportFullscreen] = useState<boolean>(false);

  const resolvedTitle = liveTitle || initialTitle;

  const proxiedSrc = useMemo(() => {
    if (!currentUrl || !/^https?:\/\//i.test(currentUrl)) return '';
    return buildLinwizeProxyUrl(currentUrl);
  }, [currentUrl]);

  // Dismiss splash smoothly if an external site takes longer to signal onload
  useEffect(() => {
    if (!isLoading) return;
    const timer = window.setTimeout(() => setIsLoading(false), 2600);
    return () => window.clearTimeout(timer);
  }, [isLoading, reloadNonce, proxiedSrc]);

  // Listen to Linwize proxy bridge messages scoped to this app's iframe
  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      if (!isTrustedProxyMessageOrigin(event.origin)) return;
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      const data = event.data;
      if (!data || typeof data !== 'object') return;

      if (
        (data.type === 'LINWIZE_PROXY_TITLE' ||
          data.type === 'LINWIZE_PROXY_READY' ||
          data.type === 'LINWIZE_PROXY_URL_CHANGE') &&
        typeof data.title === 'string' &&
        data.title.trim()
      ) {
        setLiveTitle(data.title.trim().slice(0, 64));
      } else if (
        (data.type === 'LINWIZE_PROXY_NAVIGATE' || data.type === 'LINWIZE_OPEN_TAB') &&
        typeof data.url === 'string' &&
        /^https?:\/\//i.test(data.url)
      ) {
        setIsLoading(true);
        setCurrentUrl(data.url);
      } else if (data.type === 'LINWIZE_DOWNLOAD_REQUEST' && typeof data.url === 'string' && fs) {
        try {
          const fallbackName = extractFilenameFromHeadersOrUrl(
            data.url,
            null,
            typeof data.contentType === 'string' ? data.contentType : null,
            typeof data.fileName === 'string' ? data.fileName : undefined
          );
          let finalName = fallbackName;
          let sizeBytes = typeof data.sizeBytes === 'number' ? data.sizeBytes : 0;
          let contentType = typeof data.contentType === 'string' ? data.contentType : 'application/octet-stream';
          let bodyText = '';
          let downloadedDataUrl = typeof data.dataUrl === 'string' ? data.dataUrl : undefined;

          if (!downloadedDataUrl && /^https?:\/\//i.test(data.url) && !isStaticHostingWithoutBackend()) {
            const resp = await fetch(resolveBackendUrl(`/api/download-fetch?url=${encodeURIComponent(data.url)}`));
            if (resp.ok && (resp.headers.get('content-type') || '').includes('application/json')) {
              const json = await resp.json();
              if (json.fileName) finalName = json.fileName;
              if (typeof json.sizeBytes === 'number') sizeBytes = json.sizeBytes;
              if (typeof json.contentType === 'string') contentType = json.contentType;
              if (typeof json.textPreview === 'string') bodyText = json.textPreview;
              if (typeof json.dataUrl === 'string') downloadedDataUrl = json.dataUrl;
            }
          }

          const parsedMeta = parseDownloadedPackage(
            finalName,
            bodyText,
            currentUrl || resolvedUrl,
            data.url,
            contentType,
            sizeBytes
          );
          const meta = downloadedDataUrl ? { ...parsedMeta, dataUrl: downloadedDataUrl } : parsedMeta;
          const serialized = serializeDownloadFileContent(meta, bodyText);
          fs.createFile('downloads', finalName, serialized);
          onNotify?.(
            'Download complete',
            `Saved ${finalName} (${formatFileSize(sizeBytes)}) to Downloads.`
          );
        } catch {}
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [fs, currentUrl, resolvedUrl, onNotify]);

  // Escape exits in-window fullscreen cleanly
  useEffect(() => {
    if (!isViewportFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsViewportFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isViewportFullscreen]);

  // Close app menu when clicking outside
  useEffect(() => {
    if (!showAppMenu) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-win11-app-menu="true"]')) {
        setShowAppMenu(false);
      }
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [showAppMenu]);

  const adjustZoom = (delta: number) => {
    setZoomLevel((prev) => Math.max(50, Math.min(175, prev + delta)));
  };

  const titlebarBg = isDark
    ? 'bg-[#202020] border-white/[0.08] text-neutral-100'
    : 'bg-[#f3f3f3] border-black/[0.06] text-neutral-900';

  const renderNativeTitlebar = (subtitle?: string, showNavControls = false) => {
    if (isViewportFullscreen) {
      return (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-2 right-3 z-40 flex items-center gap-1 px-2 py-1 rounded-[6px] bg-[#202020]/90 text-white border border-white/15 shadow-lg opacity-65 hover:opacity-100 transition-opacity"
        >
          <span className="text-[11px] font-medium px-1 max-w-[160px] truncate">{resolvedTitle}</span>
          <button
            type="button"
            data-testid="win11-app-exit-fullscreen"
            onClick={() => setIsViewportFullscreen(false)}
            className="w-6 h-6 rounded-[4px] flex items-center justify-center hover:bg-white/15 cursor-pointer"
            title="Exit fullscreen (Esc)"
            aria-label="Exit fullscreen"
          >
            <Minimize2 size={12} />
          </button>
        </div>
      );
    }

    return (
      <div
        data-testid="win11-native-app-titlebar"
        onPointerDown={(e) => chrome?.startWindowDrag(e)}
        onDoubleClick={() => chrome?.toggleMaximize()}
        className={`h-[38px] pl-3 pr-[140px] border-b flex items-center justify-between gap-2 select-none shrink-0 relative z-30 ${titlebarBg}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {showNavControls && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="flex items-center gap-0.5 mr-0.5"
            >
              <button
                type="button"
                onClick={() => {
                  try {
                    iframeRef.current?.contentWindow?.history.back();
                  } catch {}
                }}
                className="w-7 h-7 rounded-[4px] flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-neutral-600 dark:text-neutral-300 transition-colors cursor-default"
                title="Back"
                aria-label="Back"
              >
                <ArrowLeft size={13} />
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    iframeRef.current?.contentWindow?.history.forward();
                  } catch {}
                }}
                className="w-7 h-7 rounded-[4px] flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-neutral-600 dark:text-neutral-300 transition-colors cursor-default"
                title="Forward"
                aria-label="Forward"
              >
                <ArrowRight size={13} />
              </button>
            </div>
          )}
          <span className="w-[18px] h-[18px] shrink-0 flex items-center justify-center pointer-events-none">
            {renderAppIcon(resolvedIconName, 18)}
          </span>
          <span className="text-[12px] font-medium truncate pointer-events-none">
            {resolvedTitle}
          </span>
          {subtitle && (
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate pointer-events-none hidden sm:inline">
              {subtitle}
            </span>
          )}
        </div>

        {/* Native Windows 11 App Controls (Zoom pill, Refresh, Fullscreen, Options Menu) */}
        <div
          data-win11-app-menu="true"
          onPointerDown={(e) => e.stopPropagation()}
          className="flex items-center gap-0.5 relative shrink-0"
        >
          {zoomLevel !== 100 && (
            <button
              type="button"
              onClick={() => setZoomLevel(100)}
              className="px-1.5 h-6 rounded-[4px] text-[10.5px] font-medium bg-black/[0.06] dark:bg-white/[0.1] hover:bg-black/[0.1] dark:hover:bg-white/[0.16] text-neutral-700 dark:text-neutral-200 mr-0.5 cursor-pointer tabular-nums"
              title="Reset zoom to 100%"
            >
              {zoomLevel}%
            </button>
          )}
          {(showNavControls || resolvedHtml) && (
            <>
              <button
                type="button"
                onClick={() => {
                  setIsLoading(Boolean(proxiedSrc));
                  setReloadNonce((n) => n + 1);
                }}
                className="w-7 h-7 rounded-[4px] flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-neutral-600 dark:text-neutral-300 transition-colors cursor-default"
                title="Refresh app"
                aria-label="Refresh app"
              >
                <RotateCw size={12.5} className={isLoading ? 'animate-spin' : ''} />
              </button>
              <button
                type="button"
                data-testid="win11-app-fullscreen-btn"
                onClick={() => setIsViewportFullscreen(true)}
                className="w-7 h-7 rounded-[4px] flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-neutral-600 dark:text-neutral-300 transition-colors cursor-default"
                title="Full screen"
                aria-label="Full screen"
              >
                <Maximize2 size={12.5} />
              </button>
            </>
          )}
          <button
            type="button"
            data-testid="win11-app-more-btn"
            onClick={() => setShowAppMenu((v) => !v)}
            className={`w-7 h-7 rounded-[4px] flex items-center justify-center transition-colors cursor-default ${
              showAppMenu
                ? 'bg-black/[0.08] dark:bg-white/[0.12]'
                : 'hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
            } text-neutral-600 dark:text-neutral-300`}
            title="App options"
            aria-label="App options"
          >
            <MoreHorizontal size={14} />
          </button>

          {showAppMenu && (
            <div
              className={`absolute top-full right-0 mt-1 w-56 p-1.5 rounded-[8px] border shadow-[0_14px_34px_rgba(0,0,0,0.26)] win11-menu-pop z-50 text-[12px] flex flex-col gap-0.5 ${
                isDark
                  ? 'bg-[#2b2b2b] border-white/[0.12] text-neutral-100'
                  : 'bg-[#f9f9f9] border-black/[0.1] text-neutral-800'
              }`}
            >
              {(showNavControls || resolvedHtml) && (
                <>
                  <div className="flex items-center justify-between px-2.5 py-1">
                    <span className="text-[11.5px] text-neutral-500 dark:text-neutral-400">Zoom</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => adjustZoom(-10)}
                        className="w-6 h-6 rounded-[4px] flex items-center justify-center hover:bg-black/[0.07] dark:hover:bg-white/[0.1] cursor-pointer"
                        title="Zoom out"
                        aria-label="Zoom out"
                      >
                        <ZoomOut size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setZoomLevel(100)}
                        className="px-1.5 h-6 rounded-[4px] text-[11px] font-medium hover:bg-black/[0.07] dark:hover:bg-white/[0.1] tabular-nums cursor-pointer"
                        title="Reset zoom"
                      >
                        {zoomLevel}%
                      </button>
                      <button
                        type="button"
                        onClick={() => adjustZoom(10)}
                        className="w-6 h-6 rounded-[4px] flex items-center justify-center hover:bg-black/[0.07] dark:hover:bg-white/[0.1] cursor-pointer"
                        title="Zoom in"
                        aria-label="Zoom in"
                      >
                        <ZoomIn size={12} />
                      </button>
                    </div>
                  </div>
                  <div className="h-px bg-black/[0.07] dark:bg-white/[0.08] my-0.5" />
                </>
              )}
              {resolvedUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setShowAppMenu(false);
                    setIsLoading(true);
                    setCurrentUrl(resolvedUrl);
                    setReloadNonce((n) => n + 1);
                  }}
                  className="flex items-center gap-2.5 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <Home size={13} className="text-neutral-500 dark:text-neutral-400" />
                  <span>App home</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowAppMenu(false);
                  setIsLoading(Boolean(proxiedSrc));
                  setReloadNonce((n) => n + 1);
                }}
                className="flex items-center gap-2.5 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
              >
                <RotateCw size={13} className="text-neutral-500 dark:text-neutral-400" />
                <span>Restart app</span>
              </button>
              {onTogglePinToTaskbar && (
                <button
                  type="button"
                  data-testid="win11-app-menu-pin"
                  onClick={() => {
                    setShowAppMenu(false);
                    onTogglePinToTaskbar();
                  }}
                  className="flex items-center gap-2.5 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  {isPinnedToTaskbar ? (
                    <>
                      <PinOff size={13} className="text-neutral-500 dark:text-neutral-400" />
                      <span>Unpin from taskbar</span>
                    </>
                  ) : (
                    <>
                      <Pin size={13} className="text-neutral-500 dark:text-neutral-400" />
                      <span>Pin to taskbar</span>
                    </>
                  )}
                </button>
              )}
              {onOpenDownloads && (
                <button
                  type="button"
                  onClick={() => {
                    setShowAppMenu(false);
                    onOpenDownloads();
                  }}
                  className="flex items-center gap-2.5 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <Download size={13} className="text-neutral-500 dark:text-neutral-400" />
                  <span>Downloads</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowAppMenu(false);
                  setShowAppInfo(true);
                }}
                className="flex items-center gap-2.5 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
              >
                <Info size={13} className="text-neutral-500 dark:text-neutral-400" />
                <span>App info</span>
              </button>
              {app && onUninstallApp && (
                <>
                  <div className="h-px bg-black/[0.07] dark:bg-white/[0.08] my-0.5" />
                  <button
                    type="button"
                    data-testid="win11-app-menu-uninstall"
                    onClick={() => {
                      setShowAppMenu(false);
                      onUninstallApp(app.id);
                    }}
                    className="flex items-center gap-2.5 px-2.5 py-1.5 win11-menu-item text-left text-[#c42b1c] dark:text-red-400 cursor-pointer"
                  >
                    <Trash2 size={13} />
                    <span>Uninstall {initialTitle}</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderAppInfoModal = () =>
    showAppInfo ? (
      <div
        onClick={() => setShowAppInfo(false)}
        className="absolute inset-0 z-40 bg-black/30 backdrop-blur-[2px] flex items-center justify-center p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className={`w-full max-w-[360px] rounded-[8px] border p-4 shadow-2xl win11-menu-pop ${
            isDark
              ? 'bg-[#262626] border-white/[0.12] text-neutral-100'
              : 'bg-white border-black/[0.1] text-neutral-900'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {renderAppIcon(resolvedIconName, 28)}
              <div className="min-w-0">
                <div className="text-[13px] font-semibold truncate">{resolvedTitle}</div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                  {app?.publisher || 'Windows 11 Application'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowAppInfo(false)}
              className="w-7 h-7 rounded-[4px] flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
          <div
            className={`rounded-[6px] border p-3 space-y-2 text-[11.5px] ${
              isDark ? 'bg-white/[0.03] border-white/[0.08]' : 'bg-[#f8f9fb] border-black/[0.06]'
            }`}
          >
            <div className="flex justify-between gap-3">
              <span className="text-neutral-500 dark:text-neutral-400">Version</span>
              <span className="font-medium">{app?.version || '1.0.0'}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-neutral-500 dark:text-neutral-400">Size</span>
              <span className="font-medium">{app?.sizeLabel || '24.6 MB'}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-neutral-500 dark:text-neutral-400 shrink-0">Location</span>
              <span className="font-mono text-[10.5px] truncate">
                {app?.installDir || `C:\\Program Files\\${initialTitle}`}
              </span>
            </div>
          </div>
          <div className="mt-3.5 flex items-center justify-end gap-2">
            {app && onUninstallApp && (
              <button
                type="button"
                onClick={() => {
                  setShowAppInfo(false);
                  onUninstallApp(app.id);
                }}
                className="px-3 py-1.5 rounded-[5px] text-[11.5px] font-medium border border-[#c42b1c]/35 text-[#c42b1c] dark:text-red-400 hover:bg-[#c42b1c]/10 cursor-pointer"
              >
                Uninstall
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAppInfo(false)}
              className="px-4 py-1.5 rounded-[5px] text-[11.5px] font-medium win11-control cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    ) : null;

  const zoomWrapperStyle =
    zoomLevel !== 100
      ? {
          transform: `scale(${zoomLevel / 100})`,
          transformOrigin: 'top left',
          width: `${10000 / zoomLevel}%`,
          height: `${10000 / zoomLevel}%`,
        }
      : undefined;

  // 1. Native Windows 11 Photos app for downloaded images
  if (kind === 'image' && dataUrl) {
    return (
      <div className="flex flex-col h-full w-full bg-[#181818] text-white select-none relative">
        {renderNativeTitlebar('Photos')}
        <div className="flex-1 flex items-center justify-center p-6 overflow-auto">
          <img
            src={dataUrl}
            alt={resolvedTitle}
            className="max-w-full max-h-full object-contain rounded-[6px] shadow-2xl"
          />
        </div>
        {renderAppInfoModal()}
      </div>
    );
  }

  // 2. Native Windows 11 Media Player for downloaded audio/video
  if (kind === 'media' && (dataUrl || proxiedSrc)) {
    const mediaSrc = dataUrl || proxiedSrc;
    const isAudio = /\.(?:mp3|wav|ogg|flac|aac|m4a)$/i.test(fileName || resolvedTitle);
    return (
      <div className="flex flex-col h-full w-full bg-[#141414] text-white select-none relative">
        {renderNativeTitlebar('Media Player')}
        <div className="flex-1 flex flex-col items-center justify-center p-6 gap-4">
          {isAudio ? (
            <div className="w-full max-w-md p-6 rounded-xl bg-white/[0.05] border border-white/10 flex flex-col items-center gap-4">
              <div className="w-20 h-20 rounded-2xl flex items-center justify-center shadow-lg">
                {renderAppIcon(resolvedIconName, 64)}
              </div>
              <div className="text-[14px] font-medium text-center truncate w-full">{resolvedTitle}</div>
              <audio src={mediaSrc} controls autoPlay className="w-full" />
            </div>
          ) : (
            <video src={mediaSrc} controls autoPlay className="max-w-full max-h-full rounded-lg shadow-2xl" />
          )}
        </div>
        {renderAppInfoModal()}
      </div>
    );
  }

  // 3. Native PDF viewer inside Windows 11 app frame
  if (kind === 'pdf' && (dataUrl || proxiedSrc)) {
    return (
      <div className="flex flex-col h-full w-full bg-[#2a2a2a] relative">
        {renderNativeTitlebar('PDF Document')}
        <iframe
          title={resolvedTitle}
          src={dataUrl || proxiedSrc}
          className="flex-1 w-full border-0 bg-white"
        />
        {renderAppInfoModal()}
      </div>
    );
  }

  // 4. Standalone HTML Windows 11 App (runs downloaded .html apps & games natively!)
  if (resolvedHtml) {
    return (
      <div
        data-testid="win11-webapp-runner"
        className="flex flex-col h-full w-full bg-white dark:bg-[#191919] relative"
      >
        {renderNativeTitlebar()}
        <div className="flex-1 min-h-0 relative overflow-hidden">
          <div className="w-full h-full" style={zoomWrapperStyle}>
            <iframe
              key={reloadNonce}
              title={resolvedTitle}
              srcDoc={resolvedHtml}
              sandbox={FULL_APP_IFRAME_SANDBOX}
              allow={FULL_APP_IFRAME_ALLOW}
              className="w-full h-full border-0 bg-white"
            />
          </div>
        </div>
        {renderAppInfoModal()}
      </div>
    );
  }

  // 5. Native Windows 11 Desktop App Shell (full-bleed app viewport + authentic Mica titlebar + Win11 launch splash)
  if (proxiedSrc) {
    return (
      <div
        data-testid="win11-webapp-runner"
        className={`flex flex-col h-full w-full relative ${
          isDark ? 'bg-[#191919]' : 'bg-[#f8f9fb]'
        }`}
      >
        {renderNativeTitlebar(undefined, true)}

        <div className="relative flex-1 min-h-0 overflow-hidden bg-white dark:bg-[#191919]">
          {/* Authentic Windows 11 App Launch Splash */}
          {isLoading && (
            <div
              className={`absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 transition-opacity duration-200 ${
                isDark ? 'bg-[#1c1c1c] text-neutral-100' : 'bg-[#f3f5f8] text-neutral-900'
              }`}
            >
              <div className="w-16 h-16 flex items-center justify-center drop-shadow-md">
                {renderAppIcon(resolvedIconName, 60)}
              </div>
              <div className="text-[15px] font-semibold tracking-tight">{resolvedTitle}</div>
              <svg
                width="26"
                height="26"
                viewBox="0 0 44 44"
                className="win11-spinner-svg text-[#0067c0] dark:text-[#4cc2ff]"
                aria-hidden="true"
              >
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.2"
                  className="win11-spinner-circle"
                />
              </svg>
            </div>
          )}

          <div className="w-full h-full" style={zoomWrapperStyle}>
            <iframe
              ref={iframeRef}
              key={`${proxiedSrc}-${reloadNonce}`}
              src={proxiedSrc}
              title={resolvedTitle}
              onLoad={() => setIsLoading(false)}
              className="w-full h-full border-0 bg-white"
              allow={FULL_APP_IFRAME_ALLOW}
              sandbox={FULL_APP_IFRAME_SANDBOX}
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        </div>

        {renderAppInfoModal()}
      </div>
    );
  }

  // 6. Native Windows 11 WinUI App Workspace for standalone custom binaries
  return (
    <div
      data-testid="win11-webapp-runner"
      className={`flex flex-col h-full w-full relative ${
        isDark ? 'bg-[#1e1e1e] text-neutral-100' : 'bg-[#f8f9fb] text-neutral-900'
      }`}
    >
      {renderNativeTitlebar()}
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <div className="w-20 h-20 flex items-center justify-center drop-shadow-lg mb-4">
          {renderAppIcon(resolvedIconName, 72)}
        </div>
        <h2 className="text-[20px] font-semibold">{resolvedTitle}</h2>
        <p className="text-[12.5px] text-neutral-500 dark:text-neutral-400 mt-1 max-w-md flex items-center justify-center gap-1.5">
          <HardDrive size={13} className="shrink-0" />
          <span>
            {app?.installDir || `C:\\Program Files\\${initialTitle}`} • v{app?.version || '1.0.0'}
          </span>
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              const url = `https://www.google.com/search?q=${encodeURIComponent(resolvedTitle)}`;
              setCurrentUrl(url);
              setIsLoading(true);
            }}
            className="px-4 py-2 rounded-[6px] text-[12.5px] font-medium bg-[#0067c0] hover:bg-[#005fb2] text-white flex items-center gap-2 cursor-pointer"
          >
            <FolderOpen size={14} />
            Launch App Workspace
          </button>
          {onLaunchTerminal && (
            <button
              type="button"
              onClick={onLaunchTerminal}
              className="px-4 py-2 rounded-[6px] text-[12.5px] font-medium win11-control flex items-center gap-2 cursor-pointer"
            >
              <Terminal size={14} />
              Open in Terminal
            </button>
          )}
        </div>
      </div>
      {renderAppInfoModal()}
    </div>
  );
};
