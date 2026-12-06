/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Globe,
  BookOpen,
  Code,
  AlertCircle,
  Copy,
  Check,
  ExternalLink,
  Loader2,
  Smartphone,
  Archive,
  Zap,
  Volume2,
  Square,
  RotateCw,
  Search,
  Settings,
  X,
} from 'lucide-react';
import {
  BrowserRenderEngine,
  BROWSER_RENDER_ENGINES,
  buildRenderEngineUrl,
  isDirectFrameBlockedHost,
  resolveSafeRenderEngine,
  PLAYABLE_IFRAME_ALLOW_POLICY,
} from '../../../utils/siteCompatibility';
import {
  extractYouTubeVideoId,
  getBackendConnectionState,
  getConfiguredBackendBaseUrl,
  isStaticHostingWithoutBackend,
  isTrustedProxyMessageOrigin,
  isYouTubeHost,
  markRuntimeBackendUnavailable,
  resetRuntimeBackendUnavailable,
  resolveBackendUrl,
  resolveFaviconUrl,
  resolveStealthBackendUrl,
  resolveStaticBrowserTarget,
  resolveStaticHostFrameStrategy,
  resolveStaticSiteAppMode,
  subscribeBackendAvailability,
} from '../../../utils/githubHosting';
import { encodeStealthProxyUrl } from '../../../utils/stealthTransport';
import { StaticGitHubView } from './StaticGitHubView';

interface ReaderBlock {
  type: 'h1' | 'h2' | 'p' | 'li';
  text: string;
}

interface ReaderLink {
  label: string;
  url: string;
}

interface ReaderResponse {
  title?: string;
  description?: string;
  url?: string;
  blocks: ReaderBlock[];
  links: ReaderLink[];
}

export type WebReaderViewMode = BrowserRenderEngine;

interface UnblockedWebReaderProps {
  tabId?: string;
  url: string;
  title?: string;
  navVersion?: number;
  reloadKey?: number;
  isMuted?: boolean;
  viewMode?: WebReaderViewMode;
  onViewModeChange?: (mode: WebReaderViewMode) => void;
  zoomLevel?: number;
  hideToolbar?: boolean;
  forceDarkMode?: boolean;
  inspectMode?: boolean;
  iframeRefCallback?: (el: HTMLIFrameElement | null) => void;
  onNavigate: (url: string, title?: string) => void;
  onTitleChange?: (title: string) => void;
  onLoadingChange?: (loading: boolean) => void;
  isDark?: boolean;
}

export const UnblockedWebReader: React.FC<UnblockedWebReaderProps> = ({
  tabId = 'default',
  url,
  title,
  navVersion = 0,
  reloadKey = 0,
  isMuted = false,
  viewMode: controlledViewMode,
  onViewModeChange,
  zoomLevel: controlledZoomLevel = 100,
  hideToolbar = true,
  forceDarkMode = false,
  inspectMode = false,
  iframeRefCallback,
  onNavigate,
  onTitleChange,
  onLoadingChange,
  isDark = false,
}) => {
  const isViewSourceUrl = /^view-source:/i.test(url.trim());
  const strippedUrl = isViewSourceUrl ? url.trim().replace(/^view-source:/i, '').trim() : url.trim();
  const [internalViewMode, setInternalViewMode] = useState<WebReaderViewMode>(
    isViewSourceUrl ? 'source' : 'proxy'
  );
  useEffect(() => {
    if (!isViewSourceUrl && internalViewMode === 'source') {
      setInternalViewMode('proxy');
    }
  }, [isViewSourceUrl, internalViewMode]);
  const viewMode: WebReaderViewMode = isViewSourceUrl
    ? 'source'
    : (controlledViewMode ?? internalViewMode);
  const setViewMode = (next: WebReaderViewMode) => {
    setInternalViewMode(next);
    onViewModeChange?.(next);
  };

  const [proxyLoading, setProxyLoading] = useState<boolean>(true);
  const [proxyError, setProxyError] = useState<string | null>(null);
  const [sourceCode, setSourceCode] = useState<string>('');
  const [sourceLoading, setSourceLoading] = useState<boolean>(false);
  const [readerData, setReaderData] = useState<ReaderResponse | null>(null);
  const [readerLoading, setReaderLoading] = useState<boolean>(false);
  const [readerError, setReaderError] = useState<string | null>(null);
  const [readerFontSize, setReaderFontSize] = useState<number>(15);
  const [readerFontFamily, setReaderFontFamily] = useState<'sans' | 'serif' | 'mono'>('sans');
  const [readerTheme, setReaderTheme] = useState<'auto' | 'light' | 'sepia' | 'dark'>('auto');
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [localReloadCounter, setLocalReloadCounter] = useState<number>(0);
  const [forceStaticDirectFrame, setForceStaticDirectFrame] = useState<boolean>(false);
  const [dismissStaticBanner, setDismissStaticBanner] = useState<boolean>(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const cleanUrl = strippedUrl.startsWith('http') ? strippedUrl : `https://${strippedUrl}`;
  let domain = 'web';
  try {
    domain = new URL(cleanUrl).hostname.replace(/^www\./, '');
  } catch {
    domain = cleanUrl.split('/')[0] || 'web';
  }

  useEffect(() => {
    setForceStaticDirectFrame(false);
    setDismissStaticBanner(false);
  }, [cleanUrl, navVersion]);

  const [directFrameCheck, setDirectFrameCheck] = useState<{
    url: string;
    status: 'idle' | 'checking' | 'allowed' | 'blocked';
  }>({ url: '', status: 'idle' });

  const [, setBackendTick] = useState(0);
  const [slowRemoteLoad, setSlowRemoteLoad] = useState(false);
  const [staticQuickInput, setStaticQuickInput] = useState('');

  useEffect(() => {
    setStaticQuickInput('');
  }, [cleanUrl, navVersion]);

  useEffect(() => {
    return subscribeBackendAvailability(() => {
      setBackendTick((t) => t + 1);
    });
  }, []);

  const effectiveReload = reloadKey + localReloadCounter;
  const { effectiveEngine: staticSafeEngine, blockedDirect: staticallyBlockedDirect } =
    resolveSafeRenderEngine(cleanUrl, viewMode);

  const activeBackendBase = getConfiguredBackendBaseUrl();
  const backendConnState = getBackendConnectionState();
  const staticNoBackend = isStaticHostingWithoutBackend();
  const staticTarget = staticNoBackend ? resolveStaticBrowserTarget(cleanUrl) : null;
  const staticStrategy = staticNoBackend
    ? resolveStaticHostFrameStrategy(cleanUrl, isDirectFrameBlockedHost(cleanUrl))
    : null;
  const staticSiteAppMode =
    staticNoBackend &&
    viewMode !== 'reader' &&
    viewMode !== 'source' &&
    viewMode !== 'archive' &&
    !forceStaticDirectFrame
      ? resolveStaticSiteAppMode(cleanUrl)
      : null;
  const showStaticBlockedCard =
    staticNoBackend &&
    !staticSiteAppMode &&
    viewMode !== 'reader' &&
    viewMode !== 'source' &&
    viewMode !== 'archive' &&
    staticStrategy === 'frame-blocked' &&
    !forceStaticDirectFrame;

  // When Direct Frame is requested on an unknown host, verify via /api/frame-check before
  // ever putting a raw third-party URL into <iframe src> (prevents "<host> refused to connect.").
  useEffect(() => {
    if (staticNoBackend) {
      setDirectFrameCheck({ url: cleanUrl, status: 'allowed' });
      return;
    }
    if (viewMode !== 'direct' || staticallyBlockedDirect) {
      setDirectFrameCheck({ url: cleanUrl, status: staticallyBlockedDirect ? 'blocked' : 'idle' });
      return;
    }
    let cancelled = false;
    setDirectFrameCheck({ url: cleanUrl, status: 'checking' });
    fetch(resolveStealthBackendUrl(`/api/frame-check?url=${encodeURIComponent(cleanUrl)}`))
      .then((r) => (r.ok ? r.json() : { frameable: false }))
      .then((data: { frameable?: boolean }) => {
        if (cancelled) return;
        setDirectFrameCheck({
          url: cleanUrl,
          status: data?.frameable === true ? 'allowed' : 'blocked',
        });
      })
      .catch(() => {
        if (!cancelled) {
          setDirectFrameCheck({ url: cleanUrl, status: 'blocked' });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [viewMode, cleanUrl, staticallyBlockedDirect, effectiveReload, staticNoBackend]);

  const isDirectChecking =
    !staticNoBackend &&
    viewMode === 'direct' &&
    !staticallyBlockedDirect &&
    (directFrameCheck.url !== cleanUrl || directFrameCheck.status === 'checking' || directFrameCheck.status === 'idle');

  const directAutoProtected =
    !staticNoBackend &&
    viewMode === 'direct' &&
    (staticallyBlockedDirect ||
      (directFrameCheck.url === cleanUrl && directFrameCheck.status === 'blocked'));

  const resolvedEngine: WebReaderViewMode = staticNoBackend
    ? viewMode === 'reader' || viewMode === 'source' || viewMode === 'archive'
      ? viewMode
      : 'direct'
    : viewMode === 'direct' && directAutoProtected
    ? 'proxy'
    : staticSafeEngine;

  const isIframeViewMode =
    resolvedEngine === 'proxy' ||
    resolvedEngine === 'direct' ||
    resolvedEngine === 'mobile' ||
    resolvedEngine === 'archive';
  const proxyEndpoint = staticNoBackend
    ? staticTarget?.url || cleanUrl
    : resolveBackendUrl(encodeStealthProxyUrl(cleanUrl));
  const rawSourceEndpoint = staticNoBackend
    ? cleanUrl
    : resolveStealthBackendUrl(`/api/raw-source?url=${encodeURIComponent(cleanUrl)}`);
  const rawFrameUrl = staticNoBackend
    ? resolvedEngine === 'archive'
      ? `https://web.archive.org/web/${cleanUrl}`
      : staticTarget?.url || cleanUrl
    : resolvedEngine === 'proxy'
    ? encodeStealthProxyUrl(cleanUrl)
    : resolvedEngine === 'mobile'
    ? encodeStealthProxyUrl(cleanUrl, { mobile: true })
    : resolvedEngine === 'archive'
    ? resolveStealthBackendUrl(buildRenderEngineUrl(cleanUrl, 'archive'))
    : buildRenderEngineUrl(cleanUrl, resolvedEngine);
  const resolvedFrameUrl =
    !staticNoBackend && rawFrameUrl.startsWith('/') ? resolveBackendUrl(rawFrameUrl) : rawFrameUrl;
  const navSyncKey = `${tabId}::${navVersion}::${effectiveReload}::${resolvedEngine}::${isDirectChecking ? 'chk' : 'go'}::${staticNoBackend ? 'static' : activeBackendBase || 'local'}`;
  const lockedSrcRef = useRef<{ key: string; src: string }>({
    key: navSyncKey,
    src: resolvedFrameUrl,
  });
  if (lockedSrcRef.current.key !== navSyncKey) {
    lockedSrcRef.current = { key: navSyncKey, src: resolvedFrameUrl };
  }
  const iframeSrc = lockedSrcRef.current.src;

  useEffect(() => {
    setProxyLoading(!showStaticBlockedCard && !staticSiteAppMode);
    setProxyError(null);
    setSlowRemoteLoad(false);
  }, [
    tabId,
    navVersion,
    effectiveReload,
    resolvedEngine,
    showStaticBlockedCard,
    staticSiteAppMode,
    isDirectChecking,
    staticNoBackend,
    activeBackendBase,
  ]);

  // If loading through a remote companion server (GitHub Pages -> Render) takes >2.5s, show waking banner
  useEffect(() => {
    if (!proxyLoading || staticNoBackend || !activeBackendBase) {
      setSlowRemoteLoad(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setSlowRemoteLoad(true);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [proxyLoading, staticNoBackend, activeBackendBase, navSyncKey]);

  useEffect(() => {
    onLoadingChange?.(isIframeViewMode && !showStaticBlockedCard && !staticSiteAppMode && proxyLoading);
  }, [proxyLoading, isIframeViewMode, showStaticBlockedCard, staticSiteAppMode, onLoadingChange]);

  useEffect(() => {
    if (!isIframeViewMode) return;
    const onMsg = (ev: MessageEvent) => {
      if (!isTrustedProxyMessageOrigin(ev.origin)) return;
      if (iframeRef.current?.contentWindow && ev.source !== iframeRef.current.contentWindow) return;
      const d = ev.data;
      if (!d || typeof d !== 'object') return;
      if (
        d.type === 'LINWIZE_PROXY_READY' ||
        d.type === 'LINWIZE_PROXY_TITLE' ||
        d.type === 'LINWIZE_PROXY_URL_CHANGE' ||
        d.type === 'LINWIZE_AUDIO_STATE'
      ) {
        setProxyLoading(false);
        setSlowRemoteLoad(false);
        setProxyError(null);
        if (d.type === 'LINWIZE_PROXY_READY') {
          postAudioStateToIframe();
        }
      } else if (d.type === 'LINWIZE_SWITCH_ENGINE' && typeof d.engine === 'string') {
        const valid: BrowserRenderEngine[] = ['proxy', 'direct', 'mobile', 'archive', 'reader', 'source'];
        if (valid.includes(d.engine as BrowserRenderEngine)) {
          const safe = resolveSafeRenderEngine(cleanUrl, d.engine as BrowserRenderEngine);
          setViewMode(safe.effectiveEngine);
        }
      }
    };
    window.addEventListener('message', onMsg);
    const safetyTimer = proxyLoading
      ? window.setTimeout(() => {
          setProxyLoading(false);
        }, 7000)
      : null;
    return () => {
      window.removeEventListener('message', onMsg);
      if (safetyTimer) window.clearTimeout(safetyTimer);
    };
  }, [isIframeViewMode, proxyLoading, tabId, navVersion, effectiveReload]);

  useEffect(() => {
    setSourceCode('');
    setReaderData(null);
    setReaderError(null);
  }, [cleanUrl, effectiveReload]);

  const getInitialMasterVolume = (): number => {
    try {
      const raw = localStorage.getItem('win11_settings_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.volume === 'number' && Number.isFinite(parsed.volume)) {
          return Math.max(0, Math.min(100, parsed.volume));
        }
      }
    } catch {}
    return 80;
  };
  const masterVolumeRef = useRef<number>(getInitialMasterVolume());

  const postAudioStateToIframe = () => {
    try {
      const targetWin = iframeRef.current?.contentWindow;
      if (!targetWin) return;
      targetWin.postMessage({ type: 'LINWIZE_SET_MUTED', muted: Boolean(isMuted) }, '*');
      targetWin.postMessage({ type: 'LINWIZE_SET_VOLUME', volume: masterVolumeRef.current }, '*');
      targetWin.postMessage({ type: 'LINWIZE_SET_FORCE_DARK', enabled: Boolean(forceDarkMode) }, '*');
      targetWin.postMessage({ type: 'LINWIZE_INSPECT_MODE', enabled: Boolean(inspectMode) }, '*');
    } catch {}
  };

  useEffect(() => {
    postAudioStateToIframe();
  }, [isMuted, forceDarkMode, inspectMode, iframeSrc]);

  useEffect(() => {
    const onVolumeChange = (ev: Event) => {
      const detail = (ev as CustomEvent<{ volume?: number }>)?.detail;
      if (typeof detail?.volume === 'number' && Number.isFinite(detail.volume)) {
        masterVolumeRef.current = Math.max(0, Math.min(100, detail.volume));
        postAudioStateToIframe();
      }
    };
    window.addEventListener('win11-volume-change', onVolumeChange as EventListener);
    return () => {
      window.removeEventListener('win11-volume-change', onVolumeChange as EventListener);
    };
  }, []);

  useEffect(() => {
    if (viewMode !== 'source') return;
    let cancelled = false;
    setSourceLoading(true);
    fetch(rawSourceEndpoint)
      .then((r) => r.text())
      .then((txt) => {
        if (!cancelled) {
          setSourceCode(txt.slice(0, 120000));
          setSourceLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSourceCode(
            staticNoBackend
              ? `<!-- Direct cross-origin source fetch was blocked by ${domain}'s CORS policy on static hosting.\n     Open ${cleanUrl} in a new browser tab or configure a companion backend in chrome://settings/proxy. -->`
              : '<!-- Failed to load source through proxy -->'
          );
          setSourceLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [viewMode, rawSourceEndpoint, effectiveReload]);

  useEffect(() => {
    if (viewMode !== 'reader') return;
    let cancelled = false;
    setReaderLoading(true);
    setReaderError(null);

    if (isStaticHostingWithoutBackend()) {
      (async () => {
        try {
          const parsed = new URL(cleanUrl);
          const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
          // Direct CORS Wikipedia REST reader
          if (host.endsWith('wikipedia.org') && parsed.pathname.includes('/wiki/')) {
            const slug = parsed.pathname.split('/wiki/')[1]?.split('#')[0] || '';
            if (slug) {
              const r = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`);
              if (r.ok) {
                const d = await r.json();
                if (!cancelled && d?.extract) {
                  setReaderData({
                    title: d.title || title || domain,
                    description: d.description || 'Wikipedia',
                    url: cleanUrl,
                    blocks: [{ type: 'p', text: String(d.extract) }],
                    links: [{ label: `Read full article on Wikipedia`, url: cleanUrl }],
                  });
                  setReaderLoading(false);
                  return;
                }
              }
            }
          }
          // Direct CORS GitHub repository reader
          if (host === 'github.com') {
            const parts = parsed.pathname.replace(/^\/+|\/+$/g, '').split('/');
            if (parts.length >= 2) {
              const r = await fetch(`https://api.github.com/repos/${encodeURIComponent(parts[0])}/${encodeURIComponent(parts[1])}`);
              if (r.ok) {
                const repo = await r.json();
                if (!cancelled && repo?.full_name) {
                  setReaderData({
                    title: repo.full_name,
                    description: repo.description || 'GitHub Repository',
                    url: cleanUrl,
                    blocks: [
                      {
                        type: 'p',
                        text: `Stars: ${repo.stargazers_count ?? 0} · Forks: ${repo.forks_count ?? 0} · Language: ${repo.language || 'Various'}`,
                      },
                      ...(repo.homepage
                        ? [{ type: 'p' as const, text: `Homepage: ${repo.homepage}` }]
                        : []),
                    ],
                    links: [
                      { label: `Open ${repo.full_name} on GitHub`, url: cleanUrl },
                      ...(repo.homepage ? [{ label: 'Project Homepage', url: String(repo.homepage) }] : []),
                    ],
                  });
                  setReaderLoading(false);
                  return;
                }
              }
            }
          }
        } catch {}
        if (!cancelled) {
          setReaderData({
            title: title || domain,
            description: 'Static hosting mode — connect a backend server in chrome://settings/proxy for full proxy Reader Mode.',
            url: cleanUrl,
            blocks: [
              {
                type: 'p',
                text: `You are viewing ${domain} on static hosting without a connected server proxy. Use "Open in New Tab" or connect your server in chrome://settings/proxy to unlock full proxy browsing.`,
              },
            ],
            links: [{ label: `Open ${domain}`, url: cleanUrl }],
          });
          setReaderLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }

    fetch(resolveStealthBackendUrl(`/api/reader?url=${encodeURIComponent(cleanUrl)}`))
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as ReaderResponse;
      })
      .then((data) => {
        if (cancelled) return;
        setReaderData(data);
        setReaderLoading(false);
        if (data.title && onTitleChange) {
          onTitleChange(data.title);
        }
      })
      .catch((err: any) => {
        if (cancelled) return;
        setReaderError(err?.message || 'Unable to extract article content');
        setReaderLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [viewMode, cleanUrl, effectiveReload]);

  // Stop speech synthesis cleanly on unmount or when leaving Reader Mode / changing URL
  useEffect(() => {
    return () => {
      try {
        window.speechSynthesis?.cancel();
      } catch {}
      setIsSpeaking(false);
    };
  }, [viewMode, cleanUrl]);

  const handleToggleReadAloud = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      if (isSpeaking) {
        window.speechSynthesis.cancel();
        setIsSpeaking(false);
        return;
      }
      const parts = [
        readerData?.title || title || '',
        readerData?.description || '',
        ...(readerData?.blocks || []).map((b) => b.text),
      ]
        .filter(Boolean)
        .join('. ');
      if (!parts.trim()) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(parts.slice(0, 6000));
      utterance.rate = 1;
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      setIsSpeaking(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard?.writeText(cleanUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleReload = () => {
    setLocalReloadCounter((c) => c + 1);
  };

  return (
    <div
      className={`flex flex-col h-full w-full select-none overflow-hidden font-sans ${
        isDark ? 'bg-[#18191a] text-neutral-200' : 'bg-white text-neutral-800'
      }`}
    >
      {/* Compact bar shown when using Direct / Mobile / Archive / Reader / Source mode */}
      {(!hideToolbar || viewMode !== 'proxy') && (
        <div
          data-testid="web-engine-banner"
          className={`px-3 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 select-none ${
            isDark ? 'bg-[#292a2d] border-white/[0.08]' : 'bg-[#f8f9fa] border-black/[0.08]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {viewMode === 'reader' ? (
              <BookOpen size={13} className="text-[#1a73e8] shrink-0" />
            ) : viewMode === 'source' ? (
              <Code size={13} className="text-emerald-500 shrink-0" />
            ) : viewMode === 'mobile' ? (
              <Smartphone size={13} className="text-violet-500 shrink-0" />
            ) : viewMode === 'archive' ? (
              <Archive size={13} className="text-amber-500 shrink-0" />
            ) : viewMode === 'direct' ? (
              <Zap size={13} className="text-emerald-500 shrink-0" />
            ) : (
              <Globe size={13} className="text-[#1a73e8] shrink-0" />
            )}
            <span className="font-medium truncate">
              {viewMode === 'reader'
                ? `Reading Mode — ${domain}`
                : viewMode === 'source'
                ? `Page Source — ${domain}`
                : viewMode === 'direct' && directAutoProtected
                ? `Linwize Proxy Active — ${domain} blocks direct framing`
                : viewMode === 'direct'
                ? `Direct Frame — ${domain}`
                : viewMode === 'mobile'
                ? `Mobile Engine — ${domain}`
                : viewMode === 'archive'
                ? `Web Archive — ${domain}`
                : domain}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center rounded-full border border-black/[0.08] dark:border-white/[0.1] p-0.5 bg-black/[0.04] dark:bg-white/[0.06]">
              {BROWSER_RENDER_ENGINES.map((eng) => (
                <button
                  key={eng.id}
                  type="button"
                  onClick={() => setViewMode(eng.id)}
                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium transition cursor-pointer ${
                    viewMode === eng.id
                      ? 'bg-[#1a73e8] text-white'
                      : 'text-neutral-600 dark:text-neutral-300 hover:text-black dark:hover:text-white'
                  }`}
                  title={eng.description}
                >
                  {eng.shortLabel}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-neutral-600 dark:text-neutral-300 transition cursor-pointer"
              title="Copy URL"
              aria-label="Copy current URL"
            >
              {copied ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
            </button>
          </div>
        </div>
      )}

      {/* VIEW MODE 1A: BUILT-IN STATIC INTERACTIVE VIEW (GitHub on GitHub Pages) */}
      {isIframeViewMode && staticSiteAppMode === 'github-app' && (
        <StaticGitHubView url={cleanUrl} isDark={isDark} onNavigate={onNavigate} />
      )}

      {/* VIEW MODE 1B: STATIC HOST FALLBACK CARD FOR REMAINING X-FRAME-OPTIONS SITES */}
      {isIframeViewMode && !staticSiteAppMode && showStaticBlockedCard && (
        <div
          data-testid="static-host-fallback-card"
          className={`flex-1 w-full overflow-y-auto flex items-center justify-center p-6 select-text ${
            isDark ? 'bg-[#202124] text-[#e8eaed]' : 'bg-[#f8f9fa] text-[#202124]'
          }`}
        >
          <div
            className={`w-full max-w-lg rounded-2xl border p-6 sm:p-7 shadow-sm flex flex-col gap-5 ${
              isDark ? 'bg-[#292a2d] border-white/[0.1]' : 'bg-white border-black/[0.08]'
            }`}
          >
            <div className="flex items-start gap-3.5">
              <div
                className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 overflow-hidden ${
                  isDark ? 'bg-[#202124] border-white/[0.1]' : 'bg-[#f1f3f4] border-black/[0.08]'
                }`}
              >
                <img
                  src={resolveFaviconUrl(domain)}
                  alt=""
                  className="w-6 h-6 object-contain"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-[16px] font-semibold leading-snug truncate">{domain}</h2>
                <p
                  className={`text-[12px] truncate mt-0.5 ${
                    isDark ? 'text-[#9aa0a6]' : 'text-[#5f6368]'
                  }`}
                >
                  {cleanUrl}
                </p>
              </div>
            </div>

            <div
              className={`rounded-xl p-3.5 text-[12.5px] leading-relaxed border ${
                isDark
                  ? 'bg-[#202124]/80 border-white/[0.08] text-[#bdc1c6]'
                  : 'bg-[#f8f9fa] border-black/[0.06] text-[#3c4043]'
              }`}
            >
              <strong className={isDark ? 'text-white' : 'text-[#202124]'}>{domain}</strong> blocks
              being embedded inside an iframe (<code className="text-[11px]">X-Frame-Options</code>{' '}
              / <code className="text-[11px]">CSP</code>) in Chromebook Direct Mode.
              {isYouTubeHost(cleanUrl)
                ? ' Paste any YouTube video link below to play it right here using the official YouTube player, or retry the proxy server for the full YouTube homepage.'
                : domain === 'google.com'
                ? ' Search the web directly below inside Chrome, or retry the proxy server.'
                : ' Open it directly, view a Web Archive snapshot, or retry the proxy server below.'}
            </div>

            {(isYouTubeHost(cleanUrl) || domain === 'google.com') && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const q = staticQuickInput.trim();
                  if (!q) return;
                  if (isYouTubeHost(cleanUrl)) {
                    const directId =
                      extractYouTubeVideoId(q) ||
                      (/^[a-zA-Z0-9_-]{11}$/.test(q) ? q : null);
                    if (directId) {
                      onNavigate(`https://www.youtube.com/watch?v=${directId}`, 'YouTube');
                    } else {
                      onNavigate(`google://search?q=${encodeURIComponent(`youtube ${q}`)}`, `${q} - YouTube Search`);
                    }
                  } else {
                    onNavigate(`google://search?q=${encodeURIComponent(q)}`, `${q} - Google Search`);
                  }
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={staticQuickInput}
                  onChange={(e) => setStaticQuickInput(e.target.value)}
                  placeholder={
                    isYouTubeHost(cleanUrl)
                      ? 'Paste a YouTube video link / ID or search videos…'
                      : 'Search Google right inside Chrome…'
                  }
                  aria-label={isYouTubeHost(cleanUrl) ? 'YouTube video link or search' : 'Search Google'}
                  className={`flex-1 px-3.5 py-2 rounded-full border text-[12.5px] outline-none focus:border-[#1a73e8] ${
                    isDark
                      ? 'bg-[#202124] border-white/[0.14] text-white placeholder:text-[#9aa0a6]'
                      : 'bg-white border-black/[0.14] text-[#202124] placeholder:text-[#5f6368]'
                  }`}
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-full bg-[#1a73e8] hover:bg-[#1765cc] text-white text-[12.5px] font-medium cursor-pointer transition shrink-0"
                >
                  {isYouTubeHost(cleanUrl) ? 'Play / Search' : 'Search'}
                </button>
              </form>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={cleanUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#1a73e8] hover:bg-[#1765cc] text-white text-[13px] font-medium transition shadow-xs"
              >
                <ExternalLink size={14} />
                <span>Open {domain} in New Tab</span>
              </a>

              <button
                type="button"
                onClick={() => setViewMode('archive')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12.5px] font-medium border transition cursor-pointer ${
                  isDark
                    ? 'border-white/[0.14] hover:bg-white/[0.08] text-[#e8eaed]'
                    : 'border-black/[0.12] hover:bg-black/[0.04] text-[#202124]'
                }`}
              >
                <Archive size={13} />
                <span>Web Archive</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode('reader')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12.5px] font-medium border transition cursor-pointer ${
                  isDark
                    ? 'border-white/[0.14] hover:bg-white/[0.08] text-[#e8eaed]'
                    : 'border-black/[0.12] hover:bg-black/[0.04] text-[#202124]'
                }`}
              >
                <BookOpen size={13} />
                <span>Reader View</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate(`google://search?q=${encodeURIComponent(domain)}`)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12.5px] font-medium border transition cursor-pointer ${
                  isDark
                    ? 'border-white/[0.14] hover:bg-white/[0.08] text-[#e8eaed]'
                    : 'border-black/[0.12] hover:bg-black/[0.04] text-[#202124]'
                }`}
              >
                <Search size={13} />
                <span>Search</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('chrome://apps', 'Zero-Backend Web Apps')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12.5px] font-medium border transition cursor-pointer ${
                  isDark
                    ? 'border-[#8ab4f8]/35 bg-[#8ab4f8]/10 hover:bg-[#8ab4f8]/20 text-[#8ab4f8]'
                    : 'border-[#1a73e8]/30 bg-[#1a73e8]/10 hover:bg-[#1a73e8]/15 text-[#1a73e8]'
                }`}
              >
                <Zap size={13} />
                <span>No-Backend Apps &amp; File Viewer</span>
              </button>
            </div>

            <div
              className={`pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-[11.5px] ${
                isDark ? 'border-white/[0.08] text-[#9aa0a6]' : 'border-black/[0.08] text-[#5f6368]'
              }`}
            >
              <button
                type="button"
                onClick={() => setForceStaticDirectFrame(true)}
                className="hover:underline cursor-pointer"
              >
                Try embedded frame anyway
              </button>
              <div className="flex items-center gap-3">
                {activeBackendBase && (
                  <button
                    type="button"
                    onClick={() => {
                      resetRuntimeBackendUnavailable();
                      handleReload();
                    }}
                    className="hover:underline cursor-pointer text-[#1a73e8] dark:text-[#8ab4f8] font-medium"
                  >
                    Retry Proxy Server
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('chrome://settings/proxy', 'Settings')}
                  className="hover:underline cursor-pointer"
                >
                  Proxy Settings
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isIframeViewMode && !staticSiteAppMode && !showStaticBlockedCard && (
        <div className="flex-1 w-full flex flex-col relative overflow-hidden bg-white dark:bg-neutral-900">
          {!hideToolbar && proxyLoading && (
            <div className="absolute top-0 left-0 right-0 h-[2px] bg-blue-500/20 overflow-hidden z-20">
              <div className="h-full bg-[#1a73e8] animate-pulse w-full" />
            </div>
          )}

          {!staticNoBackend && (backendConnState === 'waking' || slowRemoteLoad) && proxyLoading && (
            <div
              data-testid="remote-backend-waking-banner"
              className={`px-3 py-1.5 border-b text-[11.5px] flex flex-wrap items-center justify-between gap-2 shrink-0 z-20 ${
                isDark
                  ? 'bg-[#292a2d] border-white/[0.08] text-[#bdc1c6]'
                  : 'bg-[#f1f3f4] border-black/[0.08] text-[#3c4043]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Loader2 size={13} className="animate-spin text-[#1a73e8] dark:text-[#8ab4f8] shrink-0" />
                <span className="truncate">
                  Connecting to browser proxy for <strong>{domain}</strong> (server may be waking up)…
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => markRuntimeBackendUnavailable()}
                  className="px-2.5 py-0.5 rounded-full bg-[#1a73e8] hover:bg-[#1765cc] text-white font-medium text-[11px] cursor-pointer transition"
                >
                  Use Chromebook Direct Mode
                </button>
                <a
                  href={cleanUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black/[0.06] dark:bg-white/[0.1] hover:bg-black/[0.1] font-medium text-[11px]"
                >
                  <ExternalLink size={11} />
                  <span>Open Tab</span>
                </a>
              </div>
            </div>
          )}

          {staticNoBackend && !dismissStaticBanner && staticStrategy !== 'youtube-embed' && (
            <div
              data-testid="static-host-direct-banner"
              className={`px-3 py-1.5 border-b text-[11.5px] flex flex-wrap items-center justify-between gap-2 shrink-0 ${
                isDark
                  ? 'bg-[#292a2d] border-white/[0.08] text-[#bdc1c6]'
                  : 'bg-[#f1f3f4] border-black/[0.08] text-[#3c4043]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Globe size={13} className="text-[#1a73e8] dark:text-[#8ab4f8] shrink-0" />
                <span className="truncate">
                  Static hosting mode — if <strong>{domain}</strong> refuses to connect inside this
                  frame, open it directly:
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={cleanUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#1a73e8] hover:bg-[#1765cc] text-white font-medium text-[11px] transition"
                >
                  <ExternalLink size={11} />
                  <span>Open in New Tab</span>
                </a>
                <button
                  type="button"
                  onClick={() => onNavigate(`google://search?q=${encodeURIComponent(domain)}`)}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black/[0.06] dark:bg-white/[0.1] hover:bg-black/[0.1] dark:hover:bg-white/[0.16] font-medium text-[11px] cursor-pointer"
                >
                  <Search size={11} />
                  <span>Search</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDismissStaticBanner(true)}
                  aria-label="Dismiss static hosting notice"
                  className="p-0.5 rounded-full hover:bg-black/[0.08] dark:hover:bg-white/[0.12] cursor-pointer"
                >
                  <X size={12} />
                </button>
              </div>
            </div>
          )}

          {proxyError && (
            <div className="p-3 bg-amber-500/10 border-b border-amber-500/20 text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle size={14} className="shrink-0" />
                <span>Could not load {domain} normally. Try another engine:</span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <a
                  href={cleanUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 font-medium flex items-center gap-1"
                >
                  <ExternalLink size={11} />
                  <span>Open in New Tab</span>
                </a>
                <button
                  type="button"
                  onClick={handleReload}
                  className="px-2.5 py-1 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 font-medium cursor-pointer flex items-center gap-1"
                >
                  <RotateCw size={11} />
                  <span>Retry</span>
                </button>
                {!staticNoBackend && (
                  <>
                    <button
                      type="button"
                      onClick={() => setViewMode('mobile')}
                      className="px-2.5 py-1 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 font-medium cursor-pointer"
                    >
                      Mobile Engine
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('archive')}
                      className="px-2.5 py-1 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 font-medium cursor-pointer"
                    >
                      Web Archive
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('reader')}
                      className="px-2.5 py-1 rounded-full bg-[#1a73e8] text-white font-semibold hover:bg-[#1557b0] cursor-pointer"
                    >
                      Reader Mode
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          <div
            className="flex-1 w-full h-full relative overflow-hidden"
            onPointerDown={() => {
              try {
                iframeRef.current?.focus();
                if (resolvedEngine !== 'direct') {
                  iframeRef.current?.contentWindow?.postMessage(
                    { type: 'LINWIZE_UNLOCK_AUDIO' },
                    '*'
                  );
                }
              } catch {}
            }}
            style={
              controlledZoomLevel !== 100
                ? {
                    transform: `scale(${controlledZoomLevel / 100})`,
                    transformOrigin: 'top left',
                    width: `${10000 / controlledZoomLevel}%`,
                    height: `${10000 / controlledZoomLevel}%`,
                  }
                : undefined
            }
          >
            {isDirectChecking ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2.5 bg-white dark:bg-[#18191a] text-neutral-500 dark:text-neutral-400 text-xs">
                <Loader2 size={20} className="animate-spin text-[#1a73e8]" />
                <span>Checking Direct Frame compatibility for {domain}...</span>
              </div>
            ) : (
              <iframe
                key={`${tabId}-${navVersion}-${effectiveReload}-${resolvedEngine}-${staticNoBackend ? 'static' : activeBackendBase || 'local'}-${forceStaticDirectFrame ? 'forced' : 'auto'}`}
                ref={(el) => {
                  iframeRef.current = el;
                  iframeRefCallback?.(el);
                }}
                data-linwize-frame="true"
                data-render-engine={resolvedEngine}
                data-tab-id={tabId}
                src={iframeSrc}
                title={title || domain}
                onLoad={() => {
                  setProxyLoading(false);
                  setSlowRemoteLoad(false);
                  setProxyError(null);
                  if (resolvedEngine !== 'direct') {
                    postAudioStateToIframe();
                  }
                  try {
                    iframeRef.current?.focus();
                  } catch {}
                }}
                onError={() => {
                  setProxyLoading(false);
                  setProxyError('Failed to load website');
                }}
                className="w-full h-full border-none bg-white"
                allow={PLAYABLE_IFRAME_ALLOW_POLICY}
                referrerPolicy="strict-origin-when-cross-origin"
              />
            )}
          </div>
        </div>
      )}

      {/* VIEW MODE 2: SOURCE CODE VIEWER */}
      {viewMode === 'source' && (
        <div className="flex-1 overflow-auto p-4 bg-neutral-950 text-neutral-200 font-mono text-xs select-text">
          <div className="flex items-center justify-between pb-2 mb-3 border-b border-neutral-800 text-[11px] text-neutral-400">
            <span>view-source:{cleanUrl}</span>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(sourceCode)}
              className="px-2.5 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-white font-sans text-xs cursor-pointer"
            >
              Copy Source
            </button>
          </div>
          <pre className="whitespace-pre-wrap leading-relaxed text-emerald-400/90 font-mono text-[11px]">
            {sourceLoading ? 'Loading HTML source...' : sourceCode || '<!-- Empty response -->'}
          </pre>
        </div>
      )}

      {/* VIEW MODE 3: READER VIEW */}
      {viewMode === 'reader' && (() => {
        const effectiveTheme = readerTheme === 'auto' ? (isDark ? 'dark' : 'light') : readerTheme;
        const outerBg =
          effectiveTheme === 'sepia'
            ? 'bg-[#f4ecd8] text-[#3b2f1e]'
            : effectiveTheme === 'dark'
            ? 'bg-[#18191a] text-neutral-100'
            : 'bg-[#f8f9fa] text-neutral-900';
        const cardSurface =
          effectiveTheme === 'sepia'
            ? 'bg-[#fbf6e9] border-[#e2d5b5] text-[#3b2f1e]'
            : effectiveTheme === 'dark'
            ? 'bg-[#292a2d] border-neutral-700 text-neutral-100'
            : 'bg-white border-neutral-200 text-neutral-900';
        const fontClass =
          readerFontFamily === 'serif'
            ? 'font-serif'
            : readerFontFamily === 'mono'
            ? 'font-mono'
            : 'font-sans';
        return (
          <div className={`flex-1 overflow-y-auto flex flex-col items-center p-4 sm:p-8 select-text transition-colors ${outerBg}`}>
            <article
              data-testid="chrome-reader-article"
              className={`w-full max-w-3xl p-6 sm:p-10 rounded-2xl border shadow-sm flex flex-col gap-5 ${cardSurface} ${fontClass}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs pb-3 border-b border-inherit">
                <div className="flex items-center gap-2 min-w-0">
                  <BookOpen size={14} className="text-[#1a73e8] shrink-0" />
                  <span className="font-semibold uppercase tracking-wide truncate">
                    {domain}
                  </span>
                  <span className="opacity-50">•</span>
                  <span className="opacity-70">Reader Mode</span>
                </div>

                {/* Typography, Theme & Read Aloud Controls */}
                <div className="flex flex-wrap items-center gap-1.5 font-sans">
                  <div className="flex items-center rounded-full border border-black/15 dark:border-white/15 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setReaderFontSize((s) => Math.max(12, s - 1))}
                      title="Decrease text size"
                      className="px-2 py-0.5 text-[11px] font-semibold hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    >
                      A-
                    </button>
                    <span className="px-1.5 text-[10px] opacity-70 tabular-nums">{readerFontSize}px</span>
                    <button
                      type="button"
                      onClick={() => setReaderFontSize((s) => Math.min(24, s + 1))}
                      title="Increase text size"
                      className="px-2 py-0.5 text-[11px] font-semibold hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    >
                      A+
                    </button>
                  </div>

                  <div className="flex items-center rounded-full border border-black/15 dark:border-white/15 p-0.5">
                    {(['sans', 'serif', 'mono'] as const).map((ff) => (
                      <button
                        key={ff}
                        type="button"
                        onClick={() => setReaderFontFamily(ff)}
                        className={`px-2 py-0.5 rounded-full text-[10px] capitalize cursor-pointer ${
                          readerFontFamily === ff
                            ? 'bg-[#1a73e8] text-white'
                            : 'hover:bg-black/5 dark:hover:bg-white/10'
                        }`}
                      >
                        {ff}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1">
                    {([
                      { id: 'light', bg: '#ffffff', label: 'Light theme' },
                      { id: 'sepia', bg: '#f4ecd8', label: 'Sepia theme' },
                      { id: 'dark', bg: '#202124', label: 'Dark theme' },
                    ] as const).map((th) => (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => setReaderTheme(th.id)}
                        title={th.label}
                        aria-label={th.label}
                        className={`w-4 h-4 rounded-full border cursor-pointer ${
                          effectiveTheme === th.id
                            ? 'ring-2 ring-[#1a73e8] border-white'
                            : 'border-black/25'
                        }`}
                        style={{ backgroundColor: th.bg }}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleToggleReadAloud}
                    disabled={!readerData || readerData.blocks.length === 0}
                    className={`flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium transition cursor-pointer disabled:opacity-40 ${
                      isSpeaking
                        ? 'bg-red-500 text-white'
                        : 'bg-[#1a73e8]/12 text-[#1a73e8] dark:text-[#8ab4f8] hover:bg-[#1a73e8]/20'
                    }`}
                    title={isSpeaking ? 'Stop reading aloud' : 'Read article aloud'}
                  >
                    {isSpeaking ? <Square size={10} /> : <Volume2 size={11} />}
                    <span>{isSpeaking ? 'Stop' : 'Listen'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setViewMode('proxy')}
                    className="text-[#1a73e8] dark:text-[#8ab4f8] hover:underline font-medium shrink-0 ml-1 cursor-pointer"
                  >
                    Exit
                  </button>
                </div>
              </div>

              {readerLoading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-3 opacity-70">
                  <Loader2 size={24} className="animate-spin text-[#1a73e8]" />
                  <p className="text-xs">Extracting readable content from {domain}...</p>
                </div>
              ) : readerError ? (
                <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-300 flex flex-col gap-3">
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertCircle size={15} />
                    <span>Failed to extract article ({readerError})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleReload}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700 cursor-pointer"
                    >
                      Retry
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('proxy')}
                      className="px-3 py-1.5 rounded-lg bg-neutral-200 dark:bg-neutral-700 text-neutral-800 dark:text-neutral-100 font-medium cursor-pointer"
                    >
                      Return to Page
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <header className="flex flex-col gap-2">
                    <h1 className="text-2xl sm:text-3xl font-bold leading-tight">
                      {readerData?.title || title || domain}
                    </h1>
                    {readerData?.description && (
                      <p className="text-sm opacity-75 leading-relaxed">
                        {readerData.description}
                      </p>
                    )}
                  </header>

                  {readerData && readerData.blocks.length > 0 ? (
                    <div
                      className="space-y-3.5 leading-relaxed opacity-90"
                      style={{ fontSize: `${readerFontSize}px` }}
                    >
                      {readerData.blocks.map((block, idx) => {
                        if (block.type === 'h1') {
                          return (
                            <h2 key={idx} className="text-[1.35em] font-bold pt-2">
                              {block.text}
                            </h2>
                          );
                        }
                        if (block.type === 'h2') {
                          return (
                            <h3 key={idx} className="text-[1.15em] font-semibold pt-2">
                              {block.text}
                            </h3>
                          );
                        }
                        if (block.type === 'li') {
                          return (
                            <div key={idx} className="flex items-start gap-2 pl-2">
                              <span className="text-[#1a73e8] mt-1 text-xs">•</span>
                              <span>{block.text}</span>
                            </div>
                          );
                        }
                        return <p key={idx}>{block.text}</p>;
                      })}
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-black/5 dark:bg-white/5 text-xs opacity-80">
                      No long-form article paragraphs were detected on this page. Return to the live view to interact with the full site.
                    </div>
                  )}

                  {readerData && readerData.links.length > 0 && (
                    <section className="pt-4 border-t border-inherit flex flex-col gap-2.5 font-sans">
                      <h4 className="text-xs font-semibold uppercase tracking-wide opacity-65">
                        Page Links ({readerData.links.length})
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {readerData.links.map((lnk, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => onNavigate(lnk.url, lnk.label)}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-black/10 dark:border-white/10 hover:bg-black/5 dark:hover:bg-white/10 text-left text-xs transition cursor-pointer"
                          >
                            <span className="truncate text-[#1a73e8] dark:text-[#8ab4f8] font-medium">
                              {lnk.label}
                            </span>
                            <ExternalLink size={12} className="opacity-50 shrink-0" />
                          </button>
                        ))}
                      </div>
                    </section>
                  )}
                </>
              )}
            </article>
          </div>
        );
      })()}
    </div>
  );
};
