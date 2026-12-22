/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Play,
  ExternalLink,
  Loader2,
  ArrowLeft,
  Flame,
  RotateCw,
} from 'lucide-react';
import {
  canUseProxyBackend,
  clearManualDirectMode,
  extractYouTubeVideoId,
  isExplicitStaticModeQuery,
  isStaticHostingHostname,
  resolveStealthBackendUrl,
} from '../../../utils/githubHosting';
import {
  fetchServerlessYouTubeVideos,
  type ServerlessYouTubeVideo,
} from '../../../utils/serverlessWeb';
import { PLAYABLE_IFRAME_ALLOW_POLICY } from '../../../utils/siteCompatibility';

interface StaticYouTubeViewProps {
  url: string;
  isDark?: boolean;
  onNavigate?: (url: string, title?: string) => void;
  onTitleChange?: (title: string) => void;
}

const YOUTUBE_CHIPS = [
  { id: 'trending', label: 'Trending', query: '' },
  { id: 'gaming', label: 'Gaming', query: 'minecraft gameplay' },
  { id: 'music', label: 'Music', query: 'official music video' },
  { id: 'lofi', label: 'Lo-Fi', query: 'lofi hip hop study beats' },
  { id: 'coding', label: 'Coding', query: 'programming tutorial' },
  { id: 'science', label: 'Science', query: 'space science documentary' },
  { id: 'sports', label: 'Sports', query: 'sports highlights' },
];

function extractInitialYouTubeQuery(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return (parsed.searchParams.get('search_query') || '').trim();
  } catch {
    return '';
  }
}

export const StaticYouTubeView: React.FC<StaticYouTubeViewProps> = ({
  url,
  isDark = false,
  onNavigate,
  onTitleChange,
}) => {
  const initialVideoId = useMemo(() => extractYouTubeVideoId(url), [url]);
  const initialQuery = useMemo(() => extractInitialYouTubeQuery(url), [url]);

  const [activeVideoId, setActiveVideoId] = useState<string | null>(initialVideoId);
  const [activeVideoMeta, setActiveVideoMeta] = useState<ServerlessYouTubeVideo | null>(null);
  const [searchInput, setSearchInput] = useState<string>(initialQuery);
  const [appliedQuery, setAppliedQuery] = useState<string>(initialQuery);
  const [activeChip, setActiveChip] = useState<string>(initialQuery ? '' : 'trending');
  const [videos, setVideos] = useState<ServerlessYouTubeVideo[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [sourceKind, setSourceKind] = useState<'live' | 'fallback'>('live');
  const [reloadTick, setReloadTick] = useState<number>(0);
  const [useNoCookie, setUseNoCookie] = useState<boolean>(false);
  const [streamAvailable, setStreamAvailable] = useState<boolean>(false);
  const [streamProbing, setStreamProbing] = useState<boolean>(false);
  const [playerMode, setPlayerMode] = useState<'stream' | 'embed'>('embed');

  const hasConfiguredBackend = canUseProxyBackend();
  const hasSameOriginServer = !isStaticHostingHostname() && !isExplicitStaticModeQuery();

  useEffect(() => {
    setActiveVideoId(initialVideoId);
    if (initialQuery) {
      setSearchInput(initialQuery);
      setAppliedQuery(initialQuery);
      setActiveChip('');
    }
  }, [initialVideoId, initialQuery]);

  // When hosted on a same-origin Node server, probe same-origin school-safe video streaming
  // (/s/vinfo -> /s/vplay) BEFORE mounting an external embed so videos play on school networks
  // where youtube.com/embed is blocked.
  useEffect(() => {
    setStreamAvailable(false);
    if (!activeVideoId || !hasSameOriginServer) {
      setStreamProbing(false);
      setPlayerMode('embed');
      return;
    }
    let cancelled = false;
    setStreamProbing(true);
    setPlayerMode('stream');
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    fetch(resolveStealthBackendUrl(`/api/yt-stream?v=${encodeURIComponent(activeVideoId)}`, ''), {
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((info) => {
        window.clearTimeout(timer);
        if (cancelled) return;
        setStreamProbing(false);
        if (info?.available && !info?.isHls) {
          setStreamAvailable(true);
          setPlayerMode('stream');
        } else {
          setStreamAvailable(false);
          setPlayerMode('embed');
        }
        if (info?.title) {
          setActiveVideoMeta((prev) =>
            prev
              ? { ...prev, title: prev.title.startsWith('YouTube Video (') ? info.title : prev.title }
              : {
                  videoId: activeVideoId,
                  title: String(info.title),
                  channel: String(info.author || 'YouTube'),
                  durationText: '',
                  viewsText: '',
                  uploadedDate: '',
                  thumbnailUrl: `https://i.ytimg.com/vi/${activeVideoId}/hqdefault.jpg`,
                  url: `https://www.youtube.com/watch?v=${activeVideoId}`,
                }
          );
          onTitleChange?.(`${info.title} - YouTube`);
        }
      })
      .catch(() => {
        window.clearTimeout(timer);
        if (cancelled) return;
        setStreamProbing(false);
        setStreamAvailable(false);
        setPlayerMode('embed');
      });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeVideoId, hasSameOriginServer]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchServerlessYouTubeVideos(appliedQuery, 18)
      .then((res) => {
        if (cancelled) return;
        setVideos(res.videos);
        setSourceKind(res.source);
        setLoading(false);
        if (activeVideoId) {
          const matched = res.videos.find((v) => v.videoId === activeVideoId);
          if (matched) {
            setActiveVideoMeta(matched);
            onTitleChange?.(`${matched.title} - YouTube`);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [appliedQuery, reloadTick]);

  const openVideo = (video: ServerlessYouTubeVideo) => {
    setActiveVideoId(video.videoId);
    setActiveVideoMeta(video);
    onTitleChange?.(`${video.title} - YouTube`);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (!q) {
      setActiveChip('trending');
      setAppliedQuery('');
      setActiveVideoId(null);
      return;
    }
    const directId =
      extractYouTubeVideoId(q) || (/^[a-zA-Z0-9_-]{11}$/.test(q) ? q : null);
    if (directId) {
      setActiveVideoId(directId);
      setActiveVideoMeta({
        videoId: directId,
        title: `YouTube Video (${directId})`,
        channel: 'YouTube',
        durationText: '',
        viewsText: '',
        uploadedDate: '',
        thumbnailUrl: `https://i.ytimg.com/vi/${directId}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${directId}`,
      });
      onTitleChange?.('YouTube');
      return;
    }
    setActiveChip('');
    setActiveVideoId(null);
    setAppliedQuery(q);
    onTitleChange?.(`${q} - YouTube`);
  };

  const embedHost = useNoCookie ? 'www.youtube-nocookie.com' : 'www.youtube.com';
  const embedUrl = activeVideoId
    ? `https://${embedHost}/embed/${activeVideoId}?autoplay=1&controls=1&rel=0&playsinline=1&fs=1&modestbranding=1`
    : '';
  const streamUrl =
    activeVideoId && hasSameOriginServer
      ? resolveStealthBackendUrl(`/api/yt-video?v=${encodeURIComponent(activeVideoId)}`, '')
      : '';

  return (
    <div
      data-testid="serverless-youtube-view"
      className={`flex-1 w-full h-full flex flex-col overflow-hidden select-text ${
        isDark ? 'bg-[#0f0f0f] text-[#f1f1f1]' : 'bg-white text-[#0f0f0f]'
      }`}
    >
      {/* YouTube Top Header */}
      <header
        className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-3 shrink-0 ${
          isDark ? 'bg-[#0f0f0f] border-white/[0.1]' : 'bg-white border-black/[0.08]'
        }`}
      >
        <div className="flex items-center gap-2 shrink-0">
          {activeVideoId && (
            <button
              type="button"
              onClick={() => setActiveVideoId(null)}
              aria-label="Back to YouTube results"
              className={`p-1.5 rounded-full transition cursor-pointer ${
                isDark ? 'hover:bg-white/[0.1]' : 'hover:bg-black/[0.06]'
              }`}
            >
              <ArrowLeft size={16} />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setActiveVideoId(null);
              setSearchInput('');
              setAppliedQuery('');
              setActiveChip('trending');
            }}
            className="flex items-center gap-1.5 cursor-pointer"
          >
            <svg width="26" height="19" viewBox="0 0 24 17" aria-hidden="true">
              <path
                d="M23.5 2.6a3 3 0 0 0-2.1-2.1C19.5 0 12 0 12 0S4.5 0 2.6.5A3 3 0 0 0 .5 2.6C0 4.5 0 8.5 0 8.5s0 4 .5 5.9a3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.9.5-5.9s0-4-.5-5.9z"
                fill="#FF0033"
              />
              <path d="M9.6 12.1V4.9L15.9 8.5l-6.3 3.6z" fill="#FFFFFF" />
            </svg>
            <span className="font-bold text-[15px] tracking-tight">YouTube</span>
          </button>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex-1 max-w-xl flex items-center">
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search YouTube or paste a video link / ID…"
            aria-label="Search YouTube videos"
            className={`flex-1 px-4 py-1.5 rounded-l-full border text-[13px] outline-none focus:border-[#1a73e8] ${
              isDark
                ? 'bg-[#121212] border-white/[0.18] text-white placeholder:text-[#888]'
                : 'bg-[#f8f9fa] border-black/[0.16] text-[#0f0f0f] placeholder:text-[#606060]'
            }`}
          />
          <button
            type="submit"
            aria-label="Search YouTube"
            className={`px-4 py-1.5 rounded-r-full border border-l-0 flex items-center gap-1.5 text-[13px] font-medium cursor-pointer transition ${
              isDark
                ? 'bg-[#222222] border-white/[0.18] hover:bg-[#303030] text-white'
                : 'bg-[#f0f0f0] border-black/[0.16] hover:bg-[#e5e5e5] text-[#0f0f0f]'
            }`}
          >
            <Search size={15} />
          </button>
        </form>

        <div className="flex items-center gap-2 shrink-0 text-[11.5px]">
          {hasConfiguredBackend && (
            <button
              type="button"
              onClick={() => clearManualDirectMode()}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border cursor-pointer transition ${
                isDark
                  ? 'border-white/[0.14] hover:bg-white/[0.08] text-[#aaa]'
                  : 'border-black/[0.12] hover:bg-black/[0.04] text-[#606060]'
              }`}
              title="Reconnect to full proxy server"
            >
              <RotateCw size={11} />
              <span>Retry Proxy</span>
            </button>
          )}
          <a
            href={activeVideoId ? `https://www.youtube.com/watch?v=${activeVideoId}` : 'https://www.youtube.com'}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border transition ${
              isDark
                ? 'border-white/[0.14] hover:bg-white/[0.08] text-[#f1f1f1]'
                : 'border-black/[0.12] hover:bg-black/[0.04] text-[#0f0f0f]'
            }`}
          >
            <ExternalLink size={11} />
            <span>Open</span>
          </a>
        </div>
      </header>

      {/* Category Chips */}
      {!activeVideoId && (
        <div
          className={`px-4 py-2 border-b flex items-center gap-2 overflow-x-auto shrink-0 ${
            isDark ? 'border-white/[0.08]' : 'border-black/[0.06]'
          }`}
        >
          {YOUTUBE_CHIPS.map((chip) => {
            const selected = activeChip === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  setActiveChip(chip.id);
                  setSearchInput(chip.query);
                  setAppliedQuery(chip.query);
                }}
                className={`px-3 py-1 rounded-lg text-[12px] font-medium whitespace-nowrap cursor-pointer transition ${
                  selected
                    ? isDark
                      ? 'bg-white text-[#0f0f0f]'
                      : 'bg-[#0f0f0f] text-white'
                    : isDark
                    ? 'bg-white/[0.1] hover:bg-white/[0.16] text-[#f1f1f1]'
                    : 'bg-black/[0.06] hover:bg-black/[0.1] text-[#0f0f0f]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
          {sourceKind === 'fallback' && !loading && (
            <span className="ml-auto text-[11px] opacity-60 whitespace-nowrap">
              Curated embeds (search API filtered)
            </span>
          )}
        </div>
      )}

      {/* Watch View (School-Safe Stream or Official YouTube Embed + Up Next Sidebar) */}
      {activeVideoId ? (
        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 flex flex-col gap-3">
            <div className="w-full aspect-video rounded-xl overflow-hidden bg-black shadow-md">
              {playerMode === 'stream' && streamProbing ? (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-white/80 text-xs">
                  <Loader2 size={24} className="animate-spin text-white" />
                  <span>Loading school-safe video stream…</span>
                </div>
              ) : playerMode === 'stream' && streamAvailable && streamUrl ? (
                <video
                  key={`stream-${activeVideoId}`}
                  src={streamUrl}
                  controls
                  autoPlay
                  playsInline
                  className="w-full h-full bg-black"
                  onError={() => {
                    setStreamAvailable(false);
                    setPlayerMode('embed');
                  }}
                />
              ) : (
                <iframe
                  key={`embed-${activeVideoId}-${useNoCookie ? 'nc' : 'std'}`}
                  src={embedUrl}
                  title={activeVideoMeta?.title || 'YouTube Video Player'}
                  className="w-full h-full border-none"
                  allow={PLAYABLE_IFRAME_ALLOW_POLICY}
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              )}
            </div>

            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h1 className="text-[17px] font-semibold leading-snug">
                  {activeVideoMeta?.title || `YouTube Video (${activeVideoId})`}
                </h1>
                <p className={`text-[12.5px] mt-1 ${isDark ? 'text-[#aaa]' : 'text-[#606060]'}`}>
                  {activeVideoMeta?.channel || 'YouTube'}
                  {activeVideoMeta?.viewsText ? ` • ${activeVideoMeta.viewsText}` : ''}
                  {activeVideoMeta?.uploadedDate ? ` • ${activeVideoMeta.uploadedDate}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {streamAvailable && (
                  <button
                    type="button"
                    onClick={() =>
                      setPlayerMode((prev) => (prev === 'stream' ? 'embed' : 'stream'))
                    }
                    className={`px-3 py-1.5 rounded-full border text-[12px] font-medium cursor-pointer transition ${
                      playerMode === 'stream'
                        ? 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700'
                        : isDark
                        ? 'border-white/[0.14] hover:bg-white/[0.08] text-[#e8eaed]'
                        : 'border-black/[0.12] hover:bg-black/[0.04] text-[#0f0f0f]'
                    }`}
                  >
                    {playerMode === 'stream' ? 'School-Safe Stream' : 'Use School-Safe Stream'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPlayerMode('embed');
                    setUseNoCookie((prev) => !prev);
                  }}
                  className={`px-3 py-1.5 rounded-full border text-[12px] font-medium cursor-pointer transition ${
                    isDark
                      ? 'border-white/[0.14] hover:bg-white/[0.08] text-[#e8eaed]'
                      : 'border-black/[0.12] hover:bg-black/[0.04] text-[#0f0f0f]'
                  }`}
                >
                  {useNoCookie ? 'Standard Embed' : 'No-Cookie Embed'}
                </button>
                <a
                  href={`https://www.youtube.com/watch?v=${activeVideoId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#cc0000] hover:bg-[#b00000] text-white text-[12px] font-medium transition"
                >
                  <ExternalLink size={12} />
                  <span>Watch on YouTube.com</span>
                </a>
              </div>
            </div>
          </div>

          {/* Up Next List */}
          <aside className="flex flex-col gap-2.5">
            <h2 className="text-[13px] font-semibold flex items-center gap-1.5">
              <Flame size={14} className="text-[#ff0033]" />
              <span>Up Next</span>
            </h2>
            {videos
              .filter((v) => v.videoId !== activeVideoId)
              .slice(0, 10)
              .map((video) => (
                <button
                  key={video.videoId}
                  type="button"
                  onClick={() => openVideo(video)}
                  className={`flex items-start gap-2.5 p-1.5 rounded-xl text-left transition cursor-pointer ${
                    isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-black/[0.04]'
                  }`}
                >
                  <div className="relative w-36 aspect-video rounded-lg overflow-hidden bg-black shrink-0">
                    <img
                      src={video.thumbnailUrl}
                      alt={video.title}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                    {video.durationText && (
                      <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/80 text-white text-[10px] font-medium">
                        {video.durationText}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-medium line-clamp-2 leading-snug">
                      {video.title}
                    </div>
                    <div className={`text-[11px] mt-1 truncate ${isDark ? 'text-[#aaa]' : 'text-[#606060]'}`}>
                      {video.channel}
                    </div>
                    {video.viewsText && (
                      <div className={`text-[11px] truncate ${isDark ? 'text-[#888]' : 'text-[#707070]'}`}>
                        {video.viewsText}
                      </div>
                    )}
                  </div>
                </button>
              ))}
          </aside>
        </div>
      ) : (
        /* Home / Search Video Grid */
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {loading ? (
            <div className="h-56 flex flex-col items-center justify-center gap-2 text-[13px] opacity-75">
              <Loader2 size={22} className="animate-spin text-[#ff0033]" />
              <span>Loading YouTube videos…</span>
            </div>
          ) : videos.length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center gap-3 text-center">
              <p className="text-[13px] opacity-75">No videos matched &ldquo;{appliedQuery}&rdquo;.</p>
              <button
                type="button"
                onClick={() => setReloadTick((t) => t + 1)}
                className="px-4 py-1.5 rounded-full bg-[#1a73e8] text-white text-[12.5px] font-medium cursor-pointer"
              >
                Try Again
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {videos.map((video) => (
                <button
                  key={video.videoId}
                  type="button"
                  onClick={() => openVideo(video)}
                  className={`group flex flex-col text-left rounded-xl overflow-hidden transition cursor-pointer ${
                    isDark ? 'hover:bg-white/[0.06]' : 'hover:bg-black/[0.03]'
                  }`}
                >
                  <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black">
                    <img
                      src={video.thumbnailUrl}
                      alt={video.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                    />
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition flex items-center justify-center">
                      <span className="w-10 h-10 rounded-full bg-black/75 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition">
                        <Play size={18} className="ml-0.5 fill-white" />
                      </span>
                    </div>
                    {video.durationText && (
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/85 text-white text-[11px] font-semibold">
                        {video.durationText}
                      </span>
                    )}
                  </div>
                  <div className="p-2.5 flex flex-col gap-0.5">
                    <h3 className="text-[13.5px] font-semibold line-clamp-2 leading-snug">
                      {video.title}
                    </h3>
                    <p className={`text-[12px] truncate ${isDark ? 'text-[#aaa]' : 'text-[#606060]'}`}>
                      {video.channel}
                    </p>
                    {(video.viewsText || video.uploadedDate) && (
                      <p className={`text-[11.5px] truncate ${isDark ? 'text-[#888]' : 'text-[#707070]'}`}>
                        {[video.viewsText, video.uploadedDate].filter(Boolean).join(' • ')}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}

          {onNavigate && (
            <div className="mt-6 pt-4 border-t border-black/[0.08] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-[11.5px] opacity-70">
              <span>Serverless YouTube Player — streams directly via official YouTube embeds with zero proxy required.</span>
              <button
                type="button"
                onClick={() => onNavigate('chrome://settings/proxy', 'Settings')}
                className="underline cursor-pointer"
              >
                Proxy Settings
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
