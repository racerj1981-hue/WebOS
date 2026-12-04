/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Play,
  Search,
  ExternalLink,
  ArrowLeft,
  Copy,
  Check,
  X,
  Link2,
} from 'lucide-react';
import { extractYouTubeVideoId } from '../../../utils/githubHosting';

interface StaticYouTubeViewProps {
  url: string;
  isDark?: boolean;
  onNavigate?: (url: string, title?: string) => void;
}

type CategoryId = 'all' | 'music' | 'tech' | 'science' | 'entertainment';

interface CuratedVideo {
  id: string;
  title: string;
  channel: string;
  category: Exclude<CategoryId, 'all'>;
  badge: string;
  keywords: string;
}

const CATEGORIES: { id: CategoryId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'music', label: 'Lo-Fi & Music' },
  { id: 'tech', label: 'Tech & Coding' },
  { id: 'science', label: 'Science & Space' },
  { id: 'entertainment', label: '4K & Entertainment' },
];

const CURATED_VIDEOS: CuratedVideo[] = [
  {
    id: '4xDzrJKXOOY',
    title: 'synthwave radio - beats to chill/game to',
    channel: 'Lofi Girl',
    category: 'music',
    badge: 'LIVE',
    keywords: 'synthwave gaming chill music radio retro electronic lofi',
  },
  {
    id: 'hFZFjoX2cGg',
    title: 'Backyard Squirrel Maze 1.0 - Ninja Warrior Course',
    channel: 'Mark Rober',
    category: 'entertainment',
    badge: '21:19',
    keywords: 'squirrel maze mark rober engineering fun obstacle course',
  },
  {
    id: 'Tn6-PIqc4UM',
    title: 'React in 100 Seconds',
    channel: 'Fireship',
    category: 'tech',
    badge: '2:28',
    keywords: 'react javascript web dev coding fireship programming',
  },
  {
    id: 'DHjqpvDnNGE',
    title: 'JavaScript in 100 Seconds',
    channel: 'Fireship',
    category: 'tech',
    badge: '2:36',
    keywords: 'javascript js coding web development tutorial fireship',
  },
  {
    id: 'uD4izuDMUQA',
    title: 'TIMELAPSE OF THE FUTURE: A Journey to the End of Time (4K)',
    channel: 'melodysheep',
    category: 'science',
    badge: '29:21',
    keywords: 'space universe time cosmos future astronomy 4k documentary',
  },
  {
    id: 'aircAruvnKk',
    title: 'But what is a neural network? | Deep learning chapter 1',
    channel: '3Blue1Brown',
    category: 'science',
    badge: '19:13',
    keywords: 'ai neural network math machine learning 3blue1brown',
  },
  {
    id: 'LXb3EKWsInQ',
    title: 'COSTA RICA IN 4K 60fps HDR (ULTRA HD)',
    channel: 'Jacob + Katie Schwarz',
    category: 'entertainment',
    badge: '5:14',
    keywords: '4k hdr nature wildlife costa rica ultra hd video',
  },
  {
    id: 'aqz-KE-bpKQ',
    title: 'Big Buck Bunny 60fps 4K - Official Blender Short Film',
    channel: 'Blender',
    category: 'entertainment',
    badge: '10:35',
    keywords: '3d animation blender short film bunny 4k cartoon',
  },
  {
    id: '8mAITcNt710',
    title: 'Harvard CS50 - Full Computer Science University Course',
    channel: 'freeCodeCamp.org',
    category: 'tech',
    badge: '25:51:37',
    keywords: 'cs50 harvard computer science course python c sql programming',
  },
  {
    id: 'rStL7niR7gs',
    title: "The Rules for Rulers",
    channel: 'CGP Grey',
    category: 'science',
    badge: '19:10',
    keywords: 'history politics strategy cgp grey explainer animation',
  },
  {
    id: 'dQw4w9WgXcQ',
    title: 'Rick Astley - Never Gonna Give You Up (Official Video) (4K)',
    channel: 'Rick Astley',
    category: 'music',
    badge: '3:33',
    keywords: 'rick astley never gonna give you up classic pop 80s music',
  },
  {
    id: 'zOjov-2OZ0E',
    title: 'Introduction to Programming and Computer Science - Full Course',
    channel: 'freeCodeCamp.org',
    category: 'tech',
    badge: '1:59:09',
    keywords: 'programming computer science beginners tutorial code',
  },
  {
    id: 'UyyjU8fzEYU',
    title: 'My stroke of insight | Jill Bolte Taylor',
    channel: 'TED',
    category: 'science',
    badge: '18:45',
    keywords: 'ted talk neuroscience brain science psychology',
  },
];

function parseInitialSearchFromUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return (parsed.searchParams.get('search_query') || parsed.searchParams.get('q') || '').trim();
  } catch {
    return '';
  }
}

export const StaticYouTubeView: React.FC<StaticYouTubeViewProps> = ({
  url,
  isDark = false,
  onNavigate,
}) => {
  const urlVideoId = useMemo(() => extractYouTubeVideoId(url), [url]);
  const urlSearch = useMemo(() => parseInitialSearchFromUrl(url), [url]);

  const [activeVideoId, setActiveVideoId] = useState<string | null>(urlVideoId);
  const [searchInput, setSearchInput] = useState<string>(urlSearch);
  const [appliedQuery, setAppliedQuery] = useState<string>(urlSearch);
  const [category, setCategory] = useState<CategoryId>('all');
  const [videoMeta, setVideoMeta] = useState<{ title: string; channel: string } | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    setActiveVideoId(urlVideoId);
    if (urlSearch) {
      setSearchInput(urlSearch);
      setAppliedQuery(urlSearch);
    }
  }, [urlVideoId, urlSearch]);

  // Fetch live title & channel metadata via CORS-enabled noembed.com for any video ID
  useEffect(() => {
    if (!activeVideoId) {
      setVideoMeta(null);
      return;
    }
    const curated = CURATED_VIDEOS.find((v) => v.id === activeVideoId);
    if (curated) {
      setVideoMeta({ title: curated.title, channel: curated.channel });
      return;
    }
    let cancelled = false;
    setVideoMeta({ title: `YouTube Video (${activeVideoId})`, channel: 'YouTube' });
    fetch(
      `https://noembed.com/embed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${activeVideoId}`
      )}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data || data.error) return;
        if (typeof data.title === 'string' && data.title.trim()) {
          setVideoMeta({
            title: data.title.trim(),
            channel:
              typeof data.author_name === 'string' && data.author_name.trim()
                ? data.author_name.trim()
                : 'YouTube',
          });
        }
      })
      .catch(() => {
        // keep fallback title
      });
    return () => {
      cancelled = true;
    };
  }, [activeVideoId]);

  const filteredVideos = useMemo(() => {
    const q = appliedQuery.trim().toLowerCase();
    return CURATED_VIDEOS.filter((v) => {
      if (category !== 'all' && v.category !== category) return false;
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        v.channel.toLowerCase().includes(q) ||
        v.keywords.toLowerCase().includes(q)
      );
    });
  }, [category, appliedQuery]);

  const handleSelectVideo = (id: string) => {
    setActiveVideoId(id);
  };

  const handleSearchOrPasteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = searchInput.trim();
    if (!raw) {
      setAppliedQuery('');
      return;
    }
    const directId = extractYouTubeVideoId(raw);
    if (directId) {
      setActiveVideoId(directId);
      setAppliedQuery('');
      return;
    }
    // Accept bare 11-char video ID if pasted directly
    if (/^[a-zA-Z0-9_-]{11}$/.test(raw) && !raw.includes(' ')) {
      setActiveVideoId(raw);
      setAppliedQuery('');
      return;
    }
    setActiveVideoId(null);
    setCategory('all');
    setAppliedQuery(raw);
  };

  const handleCopyActiveLink = () => {
    if (!activeVideoId) return;
    navigator.clipboard?.writeText(`https://www.youtube.com/watch?v=${activeVideoId}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const activeWatchUrl = activeVideoId
    ? `https://www.youtube.com/watch?v=${activeVideoId}`
    : appliedQuery
    ? `https://www.youtube.com/results?search_query=${encodeURIComponent(appliedQuery)}`
    : 'https://www.youtube.com';

  return (
    <div
      data-testid="static-youtube-view"
      className={`flex flex-col h-full w-full overflow-hidden font-sans select-text ${
        isDark ? 'bg-[#0f0f0f] text-[#f1f1f1]' : 'bg-white text-[#0f0f0f]'
      }`}
    >
      {/* YouTube Top Header */}
      <header
        className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-3 shrink-0 ${
          isDark ? 'bg-[#0f0f0f] border-white/10' : 'bg-white border-black/10'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            setActiveVideoId(null);
            setAppliedQuery('');
            setSearchInput('');
            setCategory('all');
          }}
          className="flex items-center gap-2 cursor-pointer group shrink-0"
          aria-label="YouTube Home"
        >
          <span className="w-8 h-5.5 rounded-md bg-[#ff0000] text-white flex items-center justify-center shadow-xs">
            <Play size={12} fill="currentColor" className="ml-0.5" />
          </span>
          <span className="text-[16px] font-bold tracking-tight">YouTube</span>
        </button>

        <form
          onSubmit={handleSearchOrPasteSubmit}
          className="flex-1 max-w-xl min-w-[200px] flex items-center"
        >
          <div
            className={`flex items-center flex-1 rounded-l-full border px-3.5 h-9 transition ${
              isDark
                ? 'bg-[#121212] border-white/15 focus-within:border-[#3ea6ff]'
                : 'bg-[#f8f8f8] border-black/15 focus-within:border-[#1c62b9] focus-within:bg-white'
            }`}
          >
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search videos or paste any YouTube link..."
              aria-label="Search YouTube or paste a YouTube video link"
              className="flex-1 bg-transparent outline-none text-[13px] placeholder:opacity-60"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setAppliedQuery('');
                }}
                aria-label="Clear search"
                className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <button
            type="submit"
            aria-label="Search or play video"
            className={`h-9 px-4 rounded-r-full border border-l-0 flex items-center justify-center cursor-pointer transition ${
              isDark
                ? 'bg-white/10 border-white/15 hover:bg-white/15 text-white'
                : 'bg-[#f0f0f0] border-black/15 hover:bg-[#e5e5e5] text-[#0f0f0f]'
            }`}
          >
            <Search size={15} />
          </button>
        </form>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href={activeWatchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-medium border transition ${
              isDark
                ? 'border-white/15 hover:bg-white/10 text-[#f1f1f1]'
                : 'border-black/15 hover:bg-black/5 text-[#0f0f0f]'
            }`}
          >
            <ExternalLink size={12} />
            <span>Open on YouTube</span>
          </a>
        </div>
      </header>

      {/* Active Embedded Video Player */}
      {activeVideoId ? (
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setActiveVideoId(null)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-medium cursor-pointer transition ${
                    isDark
                      ? 'bg-white/10 hover:bg-white/15 text-white'
                      : 'bg-black/[0.06] hover:bg-black/10 text-[#0f0f0f]'
                  }`}
                >
                  <ArrowLeft size={13} />
                  <span>Browse Videos</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyActiveLink}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-medium cursor-pointer transition ${
                      isDark
                        ? 'bg-white/10 hover:bg-white/15 text-white'
                        : 'bg-black/[0.06] hover:bg-black/10 text-[#0f0f0f]'
                    }`}
                  >
                    {copied ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                    <span>{copied ? 'Copied' : 'Copy Link'}</span>
                  </button>
                  <a
                    href={`https://www.youtube.com/watch?v=${activeVideoId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-medium bg-[#ff0000] hover:bg-[#cc0000] text-white transition"
                  >
                    <ExternalLink size={12} />
                    <span>Watch on YouTube</span>
                  </a>
                </div>
              </div>

              <div className="w-full aspect-video rounded-xl overflow-hidden bg-black shadow-md">
                <iframe
                  key={activeVideoId}
                  data-testid="static-youtube-player"
                  src={`https://www.youtube-nocookie.com/embed/${activeVideoId}?autoplay=1&rel=0&playsinline=1&fs=1`}
                  title={videoMeta?.title || 'YouTube Video Player'}
                  className="w-full h-full border-none"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>

              <div className="flex flex-col gap-1 px-0.5">
                <h1 className="text-[17px] font-bold leading-snug">
                  {videoMeta?.title || 'Loading video...'}
                </h1>
                <p className={`text-[13px] font-medium ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                  {videoMeta?.channel || 'YouTube'}
                </p>
              </div>
            </div>

            {/* Up Next Queue */}
            <aside className="flex flex-col gap-2.5">
              <h2 className="text-[13px] font-semibold uppercase tracking-wide opacity-70">
                Up Next
              </h2>
              <div className="flex flex-col gap-2.5">
                {CURATED_VIDEOS.filter((v) => v.id !== activeVideoId)
                  .slice(0, 8)
                  .map((video) => (
                    <button
                      key={video.id}
                      type="button"
                      onClick={() => handleSelectVideo(video.id)}
                      className={`flex gap-2.5 p-1.5 rounded-lg text-left transition cursor-pointer ${
                        isDark ? 'hover:bg-white/10' : 'hover:bg-black/[0.05]'
                      }`}
                    >
                      <div className="relative w-36 aspect-video rounded-lg overflow-hidden bg-neutral-900 shrink-0">
                        <img
                          src={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`}
                          alt=""
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                        <span
                          className={`absolute bottom-1 right-1 px-1 py-0.5 rounded text-[10px] font-semibold ${
                            video.badge === 'LIVE'
                              ? 'bg-[#cc0000] text-white'
                              : 'bg-black/80 text-white'
                          }`}
                        >
                          {video.badge}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                        <span className="text-[12.5px] font-semibold line-clamp-2 leading-snug">
                          {video.title}
                        </span>
                        <span className={`text-[11.5px] truncate ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                          {video.channel}
                        </span>
                      </div>
                    </button>
                  ))}
              </div>
            </aside>
          </div>
        </div>
      ) : (
        /* Browse & Search Grid */
        <div className="flex-1 overflow-y-auto flex flex-col">
          {/* Category Filter Strip */}
          <div
            className={`px-4 py-2.5 flex items-center gap-2 overflow-x-auto border-b shrink-0 ${
              isDark ? 'border-white/10' : 'border-black/10'
            }`}
          >
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-3 py-1 rounded-lg text-[12.5px] font-medium whitespace-nowrap cursor-pointer transition ${
                  category === cat.id
                    ? isDark
                      ? 'bg-white text-black'
                      : 'bg-[#0f0f0f] text-white'
                    : isDark
                    ? 'bg-white/10 hover:bg-white/15 text-[#f1f1f1]'
                    : 'bg-black/[0.06] hover:bg-black/10 text-[#0f0f0f]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="p-4 sm:p-5 max-w-6xl w-full mx-auto flex flex-col gap-4">
            {/* Search / Paste Link Hint Bar */}
            {appliedQuery ? (
              <div
                className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 text-[12.5px] ${
                  isDark
                    ? 'bg-white/[0.04] border-white/10 text-neutral-300'
                    : 'bg-[#f8f9fa] border-black/10 text-neutral-700'
                }`}
              >
                <span>
                  Showing instant videos matching <strong>&ldquo;{appliedQuery}&rdquo;</strong>. Paste any{' '}
                  <code>youtube.com/watch?v=...</code> link above to play it directly here.
                </span>
                <div className="flex items-center gap-2">
                  <a
                    href={`https://www.youtube.com/results?search_query=${encodeURIComponent(appliedQuery)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#ff0000] hover:bg-[#cc0000] text-white font-medium text-[12px] transition"
                  >
                    <ExternalLink size={12} />
                    <span>Full YouTube Search</span>
                  </a>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate(`google://search?q=${encodeURIComponent(`site:youtube.com ${appliedQuery}`)}`)}
                      className={`px-3 py-1.5 rounded-full text-[12px] font-medium border cursor-pointer transition ${
                        isDark
                          ? 'border-white/15 hover:bg-white/10 text-white'
                          : 'border-black/15 hover:bg-black/5 text-[#0f0f0f]'
                      }`}
                    >
                      Web Search
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div
                className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px] ${
                  isDark
                    ? 'bg-white/[0.04] border-white/10 text-neutral-300'
                    : 'bg-[#f8f9fa] border-black/10 text-neutral-600'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Link2 size={14} className="text-[#ff0000] shrink-0" />
                  <span>
                    Click any video below to play right inside Chrome, or paste any{' '}
                    <strong>YouTube link</strong> in the bar above.
                  </span>
                </span>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('chrome://settings/proxy', 'Settings')}
                    className="text-[#1a73e8] dark:text-[#8ab4f8] hover:underline font-medium cursor-pointer"
                  >
                    Connect full backend
                  </button>
                )}
              </div>
            )}

            {/* Video Grid */}
            {filteredVideos.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredVideos.map((video) => (
                  <button
                    key={video.id}
                    type="button"
                    onClick={() => handleSelectVideo(video.id)}
                    className="group text-left flex flex-col gap-2 cursor-pointer focus:outline-none"
                  >
                    <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-neutral-900">
                      <img
                        src={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`}
                        alt=""
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                        loading="lazy"
                      />
                      <span
                        className={`absolute bottom-2 right-2 px-1.5 py-0.5 rounded text-[11px] font-semibold ${
                          video.badge === 'LIVE'
                            ? 'bg-[#cc0000] text-white'
                            : 'bg-black/80 text-white'
                        }`}
                      >
                        {video.badge}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5 px-0.5">
                      <h3 className="text-[14px] font-semibold leading-snug line-clamp-2 group-hover:text-[#1a73e8] dark:group-hover:text-[#8ab4f8] transition-colors">
                        {video.title}
                      </h3>
                      <span
                        className={`text-[12.5px] ${
                          isDark ? 'text-neutral-400' : 'text-neutral-600'
                        }`}
                      >
                        {video.channel}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="py-12 text-center flex flex-col items-center gap-3">
                <p className="text-[14px] font-medium">
                  No instant curated videos matched &ldquo;{appliedQuery}&rdquo;.
                </p>
                <p className={`text-[12.5px] max-w-md ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                  Open YouTube search in a tab to find your video, then paste its link into the bar
                  above to play it directly inside Chrome.
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <a
                    href={`https://www.youtube.com/results?search_query=${encodeURIComponent(appliedQuery)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#ff0000] hover:bg-[#cc0000] text-white text-[13px] font-medium"
                  >
                    <ExternalLink size={14} />
                    <span>Search &ldquo;{appliedQuery}&rdquo; on YouTube</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedQuery('');
                      setSearchInput('');
                    }}
                    className={`px-4 py-2 rounded-full text-[13px] font-medium border cursor-pointer ${
                      isDark ? 'border-white/15 hover:bg-white/10' : 'border-black/15 hover:bg-black/5'
                    }`}
                  >
                    Show All Videos
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
