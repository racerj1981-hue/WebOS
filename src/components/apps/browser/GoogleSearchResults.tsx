/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search, Mic, Camera,
  MapPin, MoreVertical, ChevronDown,
  ExternalLink, Calculator as CalcIcon,
  CloudSun, Clock, Globe, Play,
  ShoppingBag, MessageSquare, BookOpen, Plane, TrendingUp, X, Check
} from 'lucide-react';

import { toLinwizeProxyPath, buildYouTubeEmbedUrl, buildYouTubeSearchUrl } from '../../../utils/browserNavigation';
import { isAdOrTrackerSearchUrl, type NewsResultItem } from '../../../utils/searchParsers';
import { prioritizeOfficialSearchResults } from '../../../utils/siteCompatibility';
import {
  isExplicitStaticModeQuery,
  isStaticHostingHostname,
  isStaticHostingWithoutBackend,
  resolveBackendUrl,
  resolveStealthBackendUrl,
  resolveFaviconUrl,
  toStealthFaviconUrl,
} from '../../../utils/githubHosting';
import { encodeStealthProxyUrl } from '../../../utils/stealthTransport';
import {
  fetchServerlessSuggestions,
  fetchServerlessYouTubeVideos,
  fetchServerlessHackerNews,
} from '../../../utils/serverlessWeb';
import {
  GoogleCategoryId,
  GoogleToolsState,
  GoogleTimeFilter,
  GoogleImageSizeFilter,
  GoogleImageTypeFilter,
  GoogleVideoDurationFilter,
  GoogleSafeSearchMode,
  DEFAULT_GOOGLE_TOOLS,
  GOOGLE_TIME_LABELS,
  GOOGLE_VIDEO_DURATION_LABELS,
  computeVisibleGoogleTabs,
  hasActiveToolsFilter,
  buildCategorySearchQuery,
  filterVideosByDuration,
} from '../../../utils/googleCategories';

interface GoogleSearchResultsProps {
  query: string;
  initialCategory?: GoogleCategoryId;
  reloadKey?: number;
  searchEngineName?: string;
  onSearch: (q: string, category?: GoogleCategoryId) => void;
  onNavigate: (url: string, title?: string) => void;
  isDark?: boolean;
}

interface WebResult {
  title: string;
  url: string;
  displayUrl: string;
  snippet: string;
  date?: string;
}

export const GoogleSearchResults: React.FC<GoogleSearchResultsProps> = ({
  query,
  initialCategory = 'all',
  reloadKey = 0,
  searchEngineName = 'Google',
  onSearch,
  onNavigate,
  isDark = false,
}) => {
  const [searchInput, setSearchInput] = useState(query);
  const [headerSuggestions, setHeaderSuggestions] = useState<string[]>([]);
  const [isHeaderFocused, setIsHeaderFocused] = useState<boolean>(false);
  const [headerActiveIdx, setHeaderActiveIdx] = useState<number>(-1);
  const [activeTab, setActiveTab] = useState<GoogleCategoryId>(initialCategory);
  const [showMoreMenu, setShowMoreMenu] = useState<boolean>(false);
  const [showToolsBar, setShowToolsBar] = useState<boolean>(false);
  const [openToolMenu, setOpenToolMenu] = useState<string | null>(null);
  const [tools, setTools] = useState<GoogleToolsState>(DEFAULT_GOOGLE_TOOLS);
  const [imageChip, setImageChip] = useState<string>('');
  const [shoppingChip, setShoppingChip] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [results, setResults] = useState<WebResult[]>([]);
  const [knowledgePanel, setKnowledgePanel] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const containerTopRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setActiveTab(initialCategory);
  }, [initialCategory, query]);

  useEffect(() => {
    const dismissMenus = () => {
      setShowMoreMenu(false);
      setOpenToolMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismissMenus();
    };
    window.addEventListener('click', dismissMenus);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', dismissMenus);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    setHeaderActiveIdx(-1);
    const q = searchInput.trim();
    if (!isHeaderFocused || q.length < 2) {
      setHeaderSuggestions([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      if (isStaticHostingWithoutBackend()) {
        fetchServerlessSuggestions(q)
          .then((list) => {
            if (active) setHeaderSuggestions(list);
          })
          .catch(() => {});
        return;
      }
      fetch(resolveStealthBackendUrl(`/api/suggest?q=${encodeURIComponent(q)}`))
        .then((r) => (r.ok ? r.json() : { suggestions: [] }))
        .then((data) => {
          if (active && Array.isArray(data?.suggestions)) {
            setHeaderSuggestions(data.suggestions.slice(0, 6).map(String));
          }
        })
        .catch(() => {});
    }, 160);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchInput, isHeaderFocused]);

  // Calculator State for math expressions
  const [calcInput, setCalcInput] = useState<string>('');
  const [calcResult, setCalcResult] = useState<string>('');
  const [selectedImage, setSelectedImage] = useState<any | null>(null);
  const [selectedVideo, setSelectedVideo] = useState<any | null>(null);
  const [quickPlayMode, setQuickPlayMode] = useState<'stream' | 'embed'>('embed');
  const [quickStreamAvailable, setQuickStreamAvailable] = useState<boolean>(false);
  const [imageResults, setImageResults] = useState<{ title: string; src: string; sourceUrl: string; sourceHost: string }[]>([]);
  const [imagesLoading, setImagesLoading] = useState<boolean>(false);
  const [videoResults, setVideoResults] = useState<{
    videoId: string;
    title: string;
    channel: string;
    duration: string;
    views: string;
    publishedTime: string;
    thumbnail: string;
    url: string;
  }[]>([]);
  const [videosLoading, setVideosLoading] = useState<boolean>(false);
  const [shortVideoResults, setShortVideoResults] = useState<{
    videoId: string;
    title: string;
    channel: string;
    duration: string;
    views: string;
    publishedTime: string;
    thumbnail: string;
    url: string;
  }[]>([]);
  const [shortVideosLoading, setShortVideosLoading] = useState<boolean>(false);
  const [newsResults, setNewsResults] = useState<NewsResultItem[]>([]);
  const [newsLoading, setNewsLoading] = useState<boolean>(false);
  const [categoryWebResults, setCategoryWebResults] = useState<Partial<Record<GoogleCategoryId, WebResult[]>>>({});
  const [categoryLoading, setCategoryLoading] = useState<boolean>(false);
  const [bookResults, setBookResults] = useState<{
    title: string;
    author: string;
    year: string;
    coverUrl?: string;
    url: string;
    editions?: number;
  }[]>([]);
  const [booksLoading, setBooksLoading] = useState<boolean>(false);
  const [mapPlace, setMapPlace] = useState<{
    displayName: string;
    lat: number;
    lon: number;
    bbox?: [number, number, number, number];
  } | null>(null);

  const toolsFilterSignature = `${tools.timeFilter}|${tools.resultMode}|${tools.imageSize}|${tools.imageType}`;

  useEffect(() => {
    let active = true;
    setSearchInput(query);
    setCurrentPage(1);
    setImageResults([]);
    setVideoResults([]);
    setShortVideoResults([]);
    setNewsResults([]);
    setCategoryWebResults({});
    setBookResults([]);
    setMapPlace(null);
    const effectiveAllQuery = buildCategorySearchQuery(query, 'all', tools);
    performSearch(effectiveAllQuery || query, 1, () => active);
    return () => {
      active = false;
    };
  }, [query, reloadKey, tools.timeFilter, tools.resultMode]);

  useEffect(() => {
    if (activeTab !== 'images' || !query.trim()) return;
    let active = true;
    setImagesLoading(true);
    const imgQuery = buildCategorySearchQuery(query, 'images', tools, imageChip);
    const staticMode = isStaticHostingWithoutBackend();
    const requestPromise = staticMode
      ? fetch(
          `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
            imgQuery
          )}&gsrnamespace=6&gsrlimit=18&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=480&format=json&origin=*`
        )
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
            return {
              images: (pages as any[])
                .map((p) => {
                  const info = Array.isArray(p?.imageinfo) ? p.imageinfo[0] : null;
                  const thumb = info?.thumburl || info?.url;
                  if (!thumb || !/^https?:\/\//i.test(thumb)) return null;
                  return {
                    title: String(p.title || imgQuery).replace(/^File:/i, ''),
                    src: thumb,
                    sourceUrl: info?.descriptionurl || 'https://commons.wikimedia.org',
                    sourceHost: 'commons.wikimedia.org',
                  };
                })
                .filter(Boolean),
            };
          })
          .catch(() => ({ images: [] }))
      : fetch(resolveStealthBackendUrl(`/api/images?q=${encodeURIComponent(imgQuery)}`))
          .then((r) => (r.ok ? r.json() : { images: [] }))
          .catch(() => ({ images: [] }));

    requestPromise.then((data) => {
      if (!active) return;
      setImageResults(Array.isArray(data?.images) ? data.images : []);
      setImagesLoading(false);
    });
    return () => {
      active = false;
    };
  }, [activeTab, query, imageChip, tools.imageSize, tools.imageType, tools.timeFilter]);

  useEffect(() => {
    if (!selectedVideo?.videoId) return;
    const staticMode = isStaticHostingWithoutBackend();
    setQuickPlayMode('embed');
    setQuickStreamAvailable(false);
    if (staticMode) return;
    let active = true;
    fetch(resolveStealthBackendUrl(`/api/yt-stream?v=${encodeURIComponent(selectedVideo.videoId)}`))
      .then((r) => (r.ok ? r.json() : null))
      .then((info) => {
        if (!active) return;
        if (info?.available) {
          setQuickStreamAvailable(true);
          // Auto-prefer same-origin server video stream so Linwize school filters cannot block YouTube playback
          setQuickPlayMode('stream');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedVideo?.videoId]);

  useEffect(() => {
    if (activeTab !== 'videos' || !query.trim()) return;
    let active = true;
    setVideosLoading(true);
    const vidQuery = buildCategorySearchQuery(query, 'videos', tools);
    if (isStaticHostingWithoutBackend()) {
      fetchServerlessYouTubeVideos(vidQuery, 12)
        .then((res) => {
          if (!active) return;
          setVideoResults(
            res.videos.map((v) => ({
              videoId: v.videoId,
              title: v.title,
              channel: v.channel,
              duration: v.durationText,
              views: v.viewsText,
              publishedTime: v.uploadedDate,
              thumbnail: v.thumbnailUrl,
              url: v.url,
            }))
          );
          setVideosLoading(false);
        })
        .catch(() => {
          if (active) setVideosLoading(false);
        });
      return () => {
        active = false;
      };
    }
    fetch(resolveStealthBackendUrl(`/api/yt-search?q=${encodeURIComponent(vidQuery)}`))
      .then((r) => (r.ok ? r.json() : { videos: [] }))
      .then((data) => {
        if (!active) return;
        setVideoResults(Array.isArray(data?.videos) ? data.videos : []);
        setVideosLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setVideosLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, query, tools.timeFilter]);

  useEffect(() => {
    if (activeTab !== 'short_videos' || !query.trim()) return;
    let active = true;
    setShortVideosLoading(true);
    const shortQuery = buildCategorySearchQuery(query, 'short_videos', tools);
    if (isStaticHostingWithoutBackend()) {
      fetchServerlessYouTubeVideos(`${shortQuery} shorts`, 12)
        .then((res) => {
          if (!active) return;
          setShortVideoResults(
            res.videos.map((v) => ({
              videoId: v.videoId,
              title: v.title,
              channel: v.channel,
              duration: v.durationText,
              views: v.viewsText,
              publishedTime: v.uploadedDate,
              thumbnail: v.thumbnailUrl,
              url: v.url,
            }))
          );
          setShortVideosLoading(false);
        })
        .catch(() => {
          if (active) setShortVideosLoading(false);
        });
      return () => {
        active = false;
      };
    }
    fetch(resolveStealthBackendUrl(`/api/yt-search?q=${encodeURIComponent(shortQuery)}`))
      .then((r) => (r.ok ? r.json() : { videos: [] }))
      .then((data) => {
        if (!active) return;
        setShortVideoResults(Array.isArray(data?.videos) ? data.videos : []);
        setShortVideosLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setShortVideosLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, query, tools.timeFilter]);

  useEffect(() => {
    if ((activeTab !== 'news' && activeTab !== 'finance') || !query.trim()) return;
    let active = true;
    setNewsLoading(true);
    const newsQuery = activeTab === 'finance' ? `${query} stock market finance` : buildCategorySearchQuery(query, 'news', tools);
    const req = isStaticHostingWithoutBackend()
      ? Promise.allSettled([
          fetchServerlessHackerNews('top', newsQuery),
          fetch(
            `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
              newsQuery
            )}&srlimit=6&format=json&origin=*`
          ).then((r) => (r.ok ? r.json() : null)),
        ]).then(([hnRes, wikiRes]) => {
          const articles: NewsResultItem[] = [];
          if (hnRes.status === 'fulfilled') {
            for (const story of hnRes.value.slice(0, 6)) {
              articles.push({
                title: story.title,
                url: story.url,
                source: story.displayHost,
                publishedTime: story.createdAt || 'Recent',
                snippet: `${story.points} points • ${story.numComments} comments on Hacker News`,
              });
            }
          }
          if (wikiRes.status === 'fulfilled') {
            const items = Array.isArray(wikiRes.value?.query?.search) ? wikiRes.value.query.search : [];
            for (const it of items.slice(0, 4)) {
              articles.push({
                title: String(it.title || newsQuery),
                url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(it.title || '').replace(/ /g, '_'))}`,
                source: 'Wikipedia Reference',
                publishedTime: it.timestamp ? new Date(it.timestamp).toLocaleDateString() : 'Recent',
                snippet: String(it.snippet || '').replace(/<[^>]+>/g, ''),
              });
            }
          }
          return { articles };
        })
      : fetch(resolveStealthBackendUrl(`/api/news?q=${encodeURIComponent(newsQuery)}`))
          .then((r) => (r.ok ? r.json() : { articles: [] }))
          .catch(() => ({ articles: [] }));

    req.then((data) => {
      if (!active) return;
      setNewsResults(Array.isArray(data?.articles) ? data.articles : []);
      setNewsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [activeTab, query, tools.timeFilter]);

  // Live category-scoped web search for Shopping, Forums, Maps, Flights, Finance
  useEffect(() => {
    const webScopedCategories: GoogleCategoryId[] = ['shopping', 'forums', 'maps', 'flights', 'finance'];
    if (!webScopedCategories.includes(activeTab) || !query.trim()) return;
    let active = true;
    setCategoryLoading(true);
    const scopedQ = buildCategorySearchQuery(
      query,
      activeTab,
      tools,
      activeTab === 'shopping' ? shoppingChip : ''
    );
    const req = isStaticHostingWithoutBackend()
      ? fetch(
          `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
            scopedQ
          )}&srlimit=8&format=json&origin=*`
        )
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => ({
            results: (Array.isArray(d?.query?.search) ? d.query.search : []).map((it: any) => {
              const slug = encodeURIComponent(String(it.title || '').replace(/ /g, '_'));
              return {
                title: `${it.title} - Wikipedia`,
                url: `https://en.wikipedia.org/wiki/${slug}`,
                displayUrl: `en.wikipedia.org › wiki › ${String(it.title || '').replace(/ /g, '_')}`,
                snippet: String(it.snippet || '').replace(/<[^>]+>/g, ''),
              };
            }),
          }))
          .catch(() => ({ results: [] }))
      : fetch(resolveStealthBackendUrl(`/api/search?q=${encodeURIComponent(scopedQ)}&page=1`))
          .then((r) => (r.ok ? r.json() : { results: [] }))
          .catch(() => ({ results: [] }));

    req.then((data) => {
      if (!active) return;
      const list: WebResult[] = Array.isArray(data?.results)
        ? data.results
            .filter((item: any) => item?.title && item?.url && !isAdOrTrackerSearchUrl(String(item.url)))
            .map((item: any) => ({
              title: String(item.title),
              url: String(item.url),
              displayUrl: String(item.displayUrl || item.url),
              snippet: String(item.snippet || ''),
            }))
        : [];
      setCategoryWebResults((prev) => ({ ...prev, [activeTab]: list }));
      setCategoryLoading(false);
    });
    return () => {
      active = false;
    };
  }, [activeTab, query, shoppingChip, toolsFilterSignature]);

  // Live OpenStreetMap geocoding for Maps tab
  useEffect(() => {
    if (activeTab !== 'maps' || !query.trim()) return;
    let active = true;
    const nominatimTarget = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
    const nominatimUrl = isStaticHostingWithoutBackend()
      ? nominatimTarget
      : resolveBackendUrl(encodeStealthProxyUrl(nominatimTarget));
    fetch(nominatimUrl)
      .then((r) => (r.ok ? r.json() : []))
      .then((arr) => {
        if (!active || !Array.isArray(arr) || !arr[0]) return;
        const first = arr[0];
        const lat = parseFloat(first.lat);
        const lon = parseFloat(first.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
        const bb = Array.isArray(first.boundingbox) && first.boundingbox.length === 4
          ? ([
              parseFloat(first.boundingbox[2]),
              parseFloat(first.boundingbox[0]),
              parseFloat(first.boundingbox[3]),
              parseFloat(first.boundingbox[1]),
            ] as [number, number, number, number])
          : undefined;
        setMapPlace({
          displayName: String(first.display_name || query),
          lat,
          lon,
          bbox: bb,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeTab, query]);

  // Live Open Library book lookup for Books tab (More -> Books) with live /api/search fallback
  useEffect(() => {
    if (activeTab !== 'books' || !query.trim()) return;
    let active = true;
    setBooksLoading(true);
    const staticMode = isStaticHostingWithoutBackend();
    const olTarget = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=10`;
    const olUrl = staticMode
      ? olTarget
      : resolveBackendUrl(encodeStealthProxyUrl(olTarget));
    const olPromise = fetch(olUrl)
      .then((r) => (r.ok ? r.json() : { docs: [] }))
      .catch(() => ({ docs: [] }));
    const webBooksQuery = buildCategorySearchQuery(query, 'books', tools);
    const webBooksPromise = staticMode
      ? Promise.resolve({ results: [] })
      : fetch(resolveStealthBackendUrl(`/api/search?q=${encodeURIComponent(webBooksQuery)}&page=1`))
          .then((r) => (r.ok ? r.json() : { results: [] }))
          .catch(() => ({ results: [] }));

    Promise.all([olPromise, webBooksPromise])
      .then(([olData, webData]) => {
        if (!active) return;
        const docs = Array.isArray(olData?.docs) ? olData.docs : [];
        let mapped = docs.slice(0, 10).map((doc: any) => ({
          title: String(doc.title || query),
          author: Array.isArray(doc.author_name) ? doc.author_name.slice(0, 2).join(', ') : 'Open Library',
          year: doc.first_publish_year ? String(doc.first_publish_year) : '',
          coverUrl: doc.cover_i
            ? (staticMode
                ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
                : resolveBackendUrl(encodeStealthProxyUrl(`https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`)))
            : undefined,
          url: doc.key ? `https://openlibrary.org${doc.key}` : `https://openlibrary.org/search?q=${encodeURIComponent(query)}`,
          editions: typeof doc.edition_count === 'number' ? doc.edition_count : undefined,
        }));
        if (mapped.length === 0 && Array.isArray(webData?.results)) {
          mapped = webData.results
            .filter((item: any) => item?.title && item?.url && !isAdOrTrackerSearchUrl(String(item.url)))
            .slice(0, 10)
            .map((item: any) => {
              let host = 'Web Book';
              try {
                host = new URL(String(item.url)).hostname.replace(/^www\./, '');
              } catch {
                // ignore
              }
              return {
                title: String(item.title),
                author: host,
                year: '',
                url: String(item.url),
              };
            });
        }
        setBookResults(mapped);
        setBooksLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setBooksLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, query, toolsFilterSignature]);

  const filteredVideos = useMemo(
    () => filterVideosByDuration(videoResults, tools.videoDuration),
    [videoResults, tools.videoDuration]
  );

  const { primaryTabs, moreTabs } = useMemo(
    () => computeVisibleGoogleTabs(activeTab),
    [activeTab]
  );

  const toolsActive = hasActiveToolsFilter(activeTab, tools);

  // Check if query is a math calculation
  const isMathQuery = (q: string): boolean => {
    const mathRegex = /^[\d\s+\-*/().^%sqrt]+$/i;
    const hasOperator = /[+\-*/^%]/.test(q);
    return hasOperator && mathRegex.test(q);
  };

  const isWeatherQuery = query.toLowerCase().includes('weather');
  const isTimeQuery = query.toLowerCase().includes('time');

  const evaluateMath = (expr: string): string => {
    try {
      // Safe math evaluation
      const sanitized = expr.replace(/[^0-9+\-*/().%]/g, '');
      const res = Function(`"use strict"; return (${sanitized})`)();
      return String(res);
    } catch {
      return '';
    }
  };

  const buildTopicResults = (searchTerm: string, wikiSnippet?: string, wikiTitle?: string): WebResult[] => {
    const qLower = searchTerm.toLowerCase().trim();
    const cleanWord = qLower.replace(/[^a-z0-9]/g, '');

    // 1. Topic: Blender / 3D Creation
    if (qLower.includes('blender') || qLower === '3d' || qLower.includes('3d model')) {
      return [
        {
          title: 'Blender.org - Home of the Blender project - Free and Open 3D Creation',
          url: 'https://www.blender.org',
          displayUrl: 'blender.org',
          snippet: 'Blender is the free and open source 3D creation suite. It supports the entirety of the 3D pipeline—modeling, rigging, animation, simulation, rendering, compositing and motion tracking, video editing.',
          date: 'Official Site',
        },
        {
          title: 'Blender Git Source Code Repository - projects.blender.org',
          url: 'https://projects.blender.org/blender/blender',
          displayUrl: 'projects.blender.org › blender › blender',
          snippet: 'Official source repository for the Blender 3D creation suite. Browse the C/C++ source code, commit history, pull requests, issue tracker, build guides, and core submodules.',
          date: 'Source Code',
        },
        {
          title: 'Blender 4.2 LTS Reference Manual & Python API Documentation',
          url: 'https://docs.blender.org',
          displayUrl: 'docs.blender.org › manual',
          snippet: 'Comprehensive reference manual covering the 3D Viewport, EEVEE & Cycles render engines, Geometry Nodes, Shader Editor, sculpting tools, and Python scripting API.',
          date: 'Documentation',
        },
        {
          title: 'r/blender - 3D Art, Animation, Modeling and Renders Community',
          url: 'https://reddit.com/r/blender',
          displayUrl: 'reddit.com › r › blender',
          snippet: 'A community of 1.4M 3D artists sharing daily renders, geometry node setups, topology advice, rigging breakthroughs, and lighting workflows.',
          date: 'Community',
        },
        {
          title: 'Blender Tutorials for Beginners to Advanced - YouTube',
          url: 'https://www.youtube.com/results?search_query=blender+tutorial',
          displayUrl: 'youtube.com › results?search_query=blender',
          snippet: 'Watch step-by-step video courses covering donut modeling, hard surface modeling, procedural texturing, character rigging, and animation principles.',
          date: 'Video Guides',
        },
        {
          title: 'GitHub - blender/blender: The official Git mirror of Blender',
          url: 'https://github.com/blender/blender',
          displayUrl: 'github.com › blender › blender',
          snippet: 'Official Git mirror of the Blender 3D modeling and rendering engine. View releases, CMake compilation scripts, and pull requests.',
          date: 'GitHub Mirror',
        },
        {
          title: 'Blender (software) - Wikipedia',
          url: 'https://en.wikipedia.org/wiki/Blender_(software)',
          displayUrl: 'en.wikipedia.org › wiki › Blender_(software)',
          snippet: wikiSnippet || 'Blender is a free and open-source 3D computer graphics software tool set used for creating animated films, visual effects, art, 3D-printed models, motion graphics, and interactive 3D applications.',
          date: 'Encyclopedia',
        },
        {
          title: 'Hacker News - Blender 4 Architecture, Geometry Nodes & Metal/Vulkan Ports',
          url: 'https://news.ycombinator.com',
          displayUrl: 'news.ycombinator.com › item?id=blender-4',
          snippet: 'In-depth engineering discussions analyzing Blender’s GPU acceleration pipeline, memory optimization, and open-source funding model.',
          date: 'Tech News',
        },
      ];
    }

    // 2. Topic: Chrome / Chromium / Web Browser
    if (qLower.includes('chrome') || qLower.includes('chromium') || qLower === 'browser') {
      return [
        {
          title: 'Google Chrome - The Fast & Secure Web Browser Built to be Yours',
          url: 'https://www.google.com/chrome/',
          displayUrl: 'google.com › chrome',
          snippet: 'Get more done with Google Chrome. A fast, simple, and secure web browser built for the modern web with Google smarts built in.',
          date: 'Official Site',
        },
        {
          title: 'The Chromium Projects - Open Source Browser Engine',
          url: 'https://www.chromium.org',
          displayUrl: 'chromium.org',
          snippet: 'Chromium is an open-source browser project that aims to build a safer, faster, and more stable way for all Internet users to experience the web.',
          date: 'Official Project',
        },
        {
          title: 'Chromium Source Code & Architecture - source.chromium.org',
          url: 'https://source.chromium.org/chromium/chromium/src',
          displayUrl: 'source.chromium.org › chromium › src',
          snippet: 'Search and cross-reference the complete Chromium C++ source tree, Blink rendering engine, V8 JavaScript engine, and network stack.',
          date: 'Source Code',
        },
        {
          title: 'Chrome Web Store - Extensions & Themes for Google Chrome',
          url: 'https://chromewebstore.google.com',
          displayUrl: 'chromewebstore.google.com',
          snippet: 'Discover great apps, games, extensions and themes for Google Chrome to customize your browsing experience.',
          date: 'Web Store',
        },
        {
          title: 'Google Chrome - Wikipedia',
          url: 'https://en.wikipedia.org/wiki/Google_Chrome',
          displayUrl: 'en.wikipedia.org › wiki › Google_Chrome',
          snippet: 'Google Chrome is a web browser developed by Google, first released in 2008 for Microsoft Windows, built with free software components from Apple WebKit and Mozilla Firefox.',
          date: 'Encyclopedia',
        },
        {
          title: 'r/chrome - Google Chrome Tips, Flags & Troubleshooting Community',
          url: 'https://reddit.com/r/chrome',
          displayUrl: 'reddit.com › r › chrome',
          snippet: 'Discussions on experimental Chrome flags, memory saving features, extension updates, and browser productivity tricks.',
          date: 'Community',
        },
      ];
    }

    // 3. Topic: Minecraft / Gaming
    if (qLower.includes('minecraft') || qLower.includes('craft')) {
      return [
        {
          title: 'Official Minecraft Website | Build, Explore & Survive',
          url: 'https://www.minecraft.net',
          displayUrl: 'minecraft.net',
          snippet: 'Explore new gaming adventures, accessories, and merchandise on the Minecraft Official Site. Buy, download, and play the game today.',
          date: 'Official Site',
        },
        {
          title: 'Minecraft Wiki - The Ultimate Encyclopedia for Minecraft',
          url: 'https://minecraft.wiki',
          displayUrl: 'minecraft.wiki',
          snippet: 'Complete guide to crafting recipes, redstone logic gates, mob mechanics, biomes, enchantments, and nether portal physics.',
          date: 'Gaming Wiki',
        },
        {
          title: 'CurseForge - Minecraft Mods, Resource Packs & Shaders',
          url: 'https://www.curseforge.com/minecraft',
          displayUrl: 'curseforge.com › minecraft',
          snippet: 'Browse over 100,000 Minecraft mods, modpacks, Iris shader packs, texture packs, and custom survival maps.',
          date: 'Modding Portal',
        },
        {
          title: 'r/Minecraft - 7.5M Player Community',
          url: 'https://reddit.com/r/Minecraft',
          displayUrl: 'reddit.com › r › Minecraft',
          snippet: 'Screenshots of mega survival bases, redstone contraptions, building inspiration, and developer changelogs.',
          date: 'Community',
        },
        {
          title: 'Minecraft - Wikipedia',
          url: 'https://en.wikipedia.org/wiki/Minecraft',
          displayUrl: 'en.wikipedia.org › wiki › Minecraft',
          snippet: 'Minecraft is a sandbox game developed by Mojang Studios, originally created by Markus "Notch" Persson using the Java programming language.',
          date: 'Encyclopedia',
        },
      ];
    }

    // 4. Topic: Python / Programming
    if (qLower.includes('python') || qLower.includes('pip') || qLower === 'py') {
      return [
        {
          title: 'Welcome to Python.org - Official Home of the Python Language',
          url: 'https://www.python.org',
          displayUrl: 'python.org',
          snippet: 'The official home of the Python Programming Language. Download Python 3.12, read beginner guides, join Python events, and access official documentation.',
          date: 'Official Site',
        },
        {
          title: 'Python 3 Standard Library & Language Reference Documentation',
          url: 'https://docs.python.org/3/',
          displayUrl: 'docs.python.org › 3',
          snippet: 'Official reference documentation covering built-in types, concurrency, networking, asynchronous I/O, math, and data structures.',
          date: 'Documentation',
        },
        {
          title: 'PyPI · The Python Package Index - Over 500,000 Packages',
          url: 'https://pypi.org',
          displayUrl: 'pypi.org',
          snippet: 'Find, install and publish Python packages with pip. Essential packages include numpy, pandas, torch, fastapi, and requests.',
          date: 'Package Index',
        },
        {
          title: 'GitHub - python/cpython: The Python programming language',
          url: 'https://github.com/python/cpython',
          displayUrl: 'github.com › python › cpython',
          snippet: 'The official source code repository for the CPython interpreter, virtual machine, and standard library modules.',
          date: 'Source Code',
        },
        {
          title: 'Python (programming language) - Wikipedia',
          url: 'https://en.wikipedia.org/wiki/Python_(programming_language)',
          displayUrl: 'en.wikipedia.org › wiki › Python_(programming_language)',
          snippet: 'Python is a high-level, general-purpose programming language designed by Guido van Rossum with an emphasis on code readability.',
          date: 'Encyclopedia',
        },
      ];
    }

    // 5. Topic: Linwize / Proxy / Unblocker
    if (qLower.includes('linwize') || qLower.includes('unblock') || qLower.includes('proxy')) {
      return [
        {
          title: 'Hacker News - High Performance Web Proxies, Tunneling & Sandbox Architecture',
          url: 'https://news.ycombinator.com',
          displayUrl: 'news.ycombinator.com › proxy-architecture',
          snippet: 'Technical engineering discussion detailing WebSocket tunnels, CORS bypassing, reverse proxy configurations, and client-side emulator isolation.',
          date: 'Tech News',
        },
        {
          title: 'GitHub - Open-Source Web Proxies & CORS Relay Toolkits',
          url: 'https://github.com/search?q=web+proxy+unblocker',
          displayUrl: 'github.com › search › web+proxy',
          snippet: 'Explore open source repository collections for full-duplex HTTP/HTTPS proxy relays, iframe sandboxes, and network simulation tools.',
          date: 'Developer Code',
        },
        {
          title: 'MDN Web Docs - Content Security Policy & Cross-Origin Resource Sharing',
          url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS',
          displayUrl: 'developer.mozilla.org › Web › HTTP › CORS',
          snippet: 'Learn how browsers handle cross-origin requests, iframe sandboxing permissions, and secure proxy communication headers.',
          date: 'MDN Web Docs',
        },
        {
          title: 'Proxy server - Wikipedia',
          url: 'https://en.wikipedia.org/wiki/Proxy_server',
          displayUrl: 'en.wikipedia.org › wiki › Proxy_server',
          snippet: 'In computer networks, a proxy server is a server application that acts as an intermediary for requests from clients seeking resources from other servers.',
          date: 'Encyclopedia',
        },
      ];
    }

    // 5b. Topic: Playable browser games & portals
    if (
      /\b(poki|crazy\s*games?|cool\s*math(?:\s*games?)?|itch\.io|itch|scratch|2048|tetris|chess|lichess|wordle|bloxd|slither|agar|skribbl|krunker|slope|retro bowl|browser games|online games|web games|free games|play games)\b/i.test(
        qLower
      )
    ) {
      return [
        {
          title: 'Poki — Free Online Games (Play Instantly in Browser)',
          url: 'https://poki.com',
          displayUrl: 'poki.com',
          snippet: 'Play thousands of free HTML5 and WebGL browser games instantly with zero downloads.',
          date: 'Playable Web Games',
        },
        {
          title: 'CrazyGames — Free Online Games on CrazyGames.com',
          url: 'https://www.crazygames.com',
          displayUrl: 'crazygames.com',
          snippet: 'Play the best browser-based 3D, WebGL, Unity, and multiplayer games right in your browser.',
          date: 'Playable Web Games',
        },
        {
          title: 'Play 2048 — Official HTML5 Puzzle Game',
          url: 'https://play2048.co',
          displayUrl: 'play2048.co',
          snippet: 'Join the numbers and get to the 2048 tile! Playable with arrow keys or WASD.',
          date: 'HTML5 Game',
        },
        {
          title: 'Coolmath Games — Free Online Math, Logic & Skill Games',
          url: 'https://www.coolmathgames.com',
          displayUrl: 'coolmathgames.com',
          snippet: 'Classic and modern HTML5 strategy, puzzle, skill, and arcade games playable in browser.',
          date: 'Playable Web Games',
        },
        {
          title: 'Lichess — Free Online Chess (Play Instantly)',
          url: 'https://lichess.org',
          displayUrl: 'lichess.org',
          snippet: 'Free, open-source chess server with instant matchmaking, puzzles, and Stockfish analysis.',
          date: 'Playable Game',
        },
        {
          title: 'itch.io — Top Free HTML5 Games Playable in Browser',
          url: 'https://itch.io/games/html5',
          displayUrl: 'itch.io › games › html5',
          snippet: 'Explore thousands of indie HTML5, WebGL, Godot, and Unity games playable directly in your browser.',
          date: 'HTML5 Games',
        },
        {
          title: 'Scratch — Imagine, Program, Share Interactive Games',
          url: 'https://scratch.mit.edu/explore/projects/games',
          displayUrl: 'scratch.mit.edu › explore › games',
          snippet: 'Play and remix millions of interactive community-built browser games on Scratch.',
          date: 'Interactive Games',
        },
      ];
    }

    // 6. Real multi-portal fallback (only real verifiable destinations — zero fabricated domains)
    const capitalizedTerm = searchTerm.charAt(0).toUpperCase() + searchTerm.slice(1);

    return [
      {
        title: `${wikiTitle || capitalizedTerm} - Wikipedia`,
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent((wikiTitle || searchTerm).replace(/ /g, '_'))}`,
        displayUrl: `en.wikipedia.org › wiki › ${encodeURIComponent((wikiTitle || searchTerm).replace(/ /g, '_'))}`,
        snippet: wikiSnippet || `${capitalizedTerm} overview, history, key facts, and curated encyclopedia references.`,
        date: 'Encyclopedia',
      },
      {
        title: `${capitalizedTerm} Videos & Guides - YouTube`,
        url: buildYouTubeSearchUrl(searchTerm),
        displayUrl: `youtube.com › results?search_query=${encodeURIComponent(searchTerm)}`,
        snippet: `Watch high-definition video walkthroughs, tutorials, news clips, and channels covering ${searchTerm}.`,
        date: 'YouTube Videos',
      },
      {
        title: `GitHub - Search: ${searchTerm} Open-Source Repositories`,
        url: `https://github.com/search?q=${encodeURIComponent(searchTerm)}`,
        displayUrl: `github.com › search?q=${encodeURIComponent(searchTerm)}`,
        snippet: `Browse open-source code repositories, libraries, releases, and developer discussions related to ${searchTerm}.`,
        date: 'GitHub Code',
      },
      {
        title: `Reddit - Discussions & Community for ${searchTerm}`,
        url: `https://reddit.com/search/?q=${encodeURIComponent(searchTerm)}`,
        displayUrl: `reddit.com › search?q=${encodeURIComponent(searchTerm)}`,
        snippet: `Real user discussions, answers, tips, and community recommendations for ${searchTerm}.`,
        date: 'Community',
      },
      {
        title: `Developer Reference & Documentation for ${capitalizedTerm} - MDN`,
        url: `https://developer.mozilla.org/en-US/search?q=${encodeURIComponent(searchTerm)}`,
        displayUrl: `developer.mozilla.org › search?q=${encodeURIComponent(searchTerm)}`,
        snippet: `Web standards, guides, technical documentation, and code examples covering ${searchTerm}.`,
        date: 'MDN Web Docs',
      },
      {
        title: `Hacker News - Discussions & Analysis`,
        url: 'https://news.ycombinator.com',
        displayUrl: 'news.ycombinator.com',
        snippet: `Read engineering discussions, launches, and commentary across software and technology.`,
        date: 'Tech News',
      },
    ];
  };

  const performSearch = async (
    searchTerm: string,
    pageNum = 1,
    isActive: () => boolean = () => true
  ) => {
    setIsLoading(true);
    if (pageNum === 1) {
      setKnowledgePanel(null);
    }

    if (pageNum === 1 && isMathQuery(searchTerm)) {
      const res = evaluateMath(searchTerm);
      if (res) {
        setCalcInput(searchTerm);
        setCalcResult(res);
      }
    }

    let topSnippet = '';
    let topTitle = '';
    let liveResults: WebResult[] = [];

    const staticMode = isStaticHostingWithoutBackend();
    const fetchJsonWithTimeout = async (url: string, timeoutMs = 4500): Promise<any | null> => {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), timeoutMs);
      try {
        const r = await fetch(url, { signal: controller.signal });
        if (!r.ok) return null;
        const ct = (r.headers.get('content-type') || '').toLowerCase();
        if (ct && !ct.includes('json')) return null;
        return await r.json();
      } catch {
        return null;
      } finally {
        window.clearTimeout(timer);
      }
    };

    const fetchDirectWikiSearch = async () => {
      try {
        const offset = Math.max(0, (pageNum - 1) * 10);
        const data = await fetchJsonWithTimeout(
          `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(searchTerm)}&srlimit=10&sroffset=${offset}&format=json&origin=*`,
          4500
        );
        const items = Array.isArray(data?.query?.search) ? data.query.search : [];
        return {
          results: items.map((it: any) => {
            const slug = encodeURIComponent(String(it.title || '').replace(/ /g, '_'));
            const plainSnippet = String(it.snippet || '')
              .replace(/<[^>]+>/g, '')
              .replace(/&quot;/g, '"')
              .replace(/&#0*39;|&apos;/g, "'")
              .replace(/&amp;/g, '&')
              .replace(/&lt;/g, '<')
              .replace(/&gt;/g, '>');
            return {
              title: `${it.title} - Wikipedia`,
              url: `https://en.wikipedia.org/wiki/${slug}`,
              displayUrl: `en.wikipedia.org › wiki › ${String(it.title || '').replace(/ /g, '_')}`,
              snippet: plainSnippet,
            };
          }),
        };
      } catch {
        return { results: [] };
      }
    };

    const fetchDirectWikiSummary = async (q: string) => {
      try {
        const slug = encodeURIComponent(q.replace(/ /g, '_'));
        const d = await fetchJsonWithTimeout(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`,
          4500
        );
        return d?.title && d?.extract ? d : null;
      } catch {
        return null;
      }
    };

    const fetchDirectMultiEngineSearch = async () => {
      const mergedLive: WebResult[] = [];
      const seen = new Set<string>();
      const pushUnique = (item: WebResult) => {
        const key = item.url.toLowerCase().replace(/\/+$/, '');
        if (!item.title || !item.url || seen.has(key)) return;
        seen.add(key);
        mergedLive.push(item);
      };

      const [wikiRes, hnRes, ghRes] = await Promise.allSettled([
        fetchDirectWikiSearch(),
        fetchJsonWithTimeout(
          `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(
            searchTerm
          )}&tags=story&hitsPerPage=8&page=${Math.max(0, pageNum - 1)}`,
          4500
        ),
        pageNum === 1
          ? fetchJsonWithTimeout(
              `https://api.github.com/search/repositories?q=${encodeURIComponent(
                searchTerm
              )}&per_page=4`,
              4500
            )
          : Promise.resolve(null),
      ]);

      if (hnRes.status === 'fulfilled' && Array.isArray(hnRes.value?.hits)) {
        for (const hit of hnRes.value.hits) {
          const rawUrl = typeof hit?.url === 'string' && /^https?:\/\//i.test(hit.url) ? hit.url : '';
          const title = String(hit?.title || '').trim();
          if (!rawUrl || !title) continue;
          let displayUrl = rawUrl;
          try {
            const parsed = new URL(rawUrl);
            displayUrl = `${parsed.hostname.replace(/^www\./, '')}${parsed.pathname !== '/' ? parsed.pathname.slice(0, 44) : ''}`;
          } catch {}
          pushUnique({
            title,
            url: rawUrl,
            displayUrl,
            snippet: `${hit.points ? `${hit.points} points · ` : ''}${hit.num_comments ? `${hit.num_comments} comments · ` : ''}Live web result indexed via Hacker News.`,
          });
        }
      }

      if (wikiRes.status === 'fulfilled' && Array.isArray(wikiRes.value?.results)) {
        for (const item of wikiRes.value.results) {
          pushUnique(item);
        }
      }

      if (ghRes.status === 'fulfilled' && Array.isArray(ghRes.value?.items)) {
        for (const repo of ghRes.value.items) {
          const url = String(repo?.html_url || '');
          const fullName = String(repo?.full_name || '');
          if (!url || !fullName) continue;
          pushUnique({
            title: `${fullName} - GitHub`,
            url,
            displayUrl: `github.com/${fullName}`,
            snippet: String(repo?.description || `Open-source repository ${fullName} on GitHub.`),
          });
        }
      }

      return { results: mergedLive };
    };

    const canUseSameOriginStealthApi =
      !isStaticHostingHostname() && !isExplicitStaticModeQuery();

    const searchPromise =
      staticMode && !canUseSameOriginStealthApi
        ? fetchDirectMultiEngineSearch()
        : fetchJsonWithTimeout(
            resolveStealthBackendUrl(
              `/api/search?q=${encodeURIComponent(searchTerm)}&page=${encodeURIComponent(String(pageNum))}`,
              staticMode ? '' : undefined
            ),
            5000
          ).then((data) =>
            data && Array.isArray(data.results) && data.results.length > 0
              ? data
              : fetchDirectMultiEngineSearch()
          );

    const cleanWikiQuery = searchTerm.trim();
    const wikiPromise =
      pageNum === 1 && cleanWikiQuery && !/[<>"]/g.test(cleanWikiQuery)
        ? staticMode && !canUseSameOriginStealthApi
          ? fetchDirectWikiSummary(cleanWikiQuery)
          : fetchJsonWithTimeout(
              resolveStealthBackendUrl(
                `/api/wiki-summary?q=${encodeURIComponent(cleanWikiQuery)}`,
                staticMode ? '' : undefined
              ),
              4500
            ).then((data) => {
              if (!data) return fetchDirectWikiSummary(cleanWikiQuery);
              return data?.found && data?.summary ? data.summary : null;
            })
        : Promise.resolve(null);

    const [liveResp, wikiResp] = await Promise.allSettled([searchPromise, wikiPromise]);

    if (!isActive()) return;

    if (liveResp.status === 'fulfilled' && Array.isArray(liveResp.value?.results)) {
      liveResults = liveResp.value.results
        .filter((item: any) => item?.title && item?.url && !isAdOrTrackerSearchUrl(String(item.url)))
        .map((item: any) => ({
          title: String(item.title),
          url: String(item.url),
          displayUrl: String(item.displayUrl || item.url),
          snippet: String(item.snippet || ''),
          date: '',
        }));
    }

    if (pageNum === 1 && wikiResp.status === 'fulfilled' && wikiResp.value?.title && wikiResp.value?.extract) {
      topSnippet = wikiResp.value.extract;
      topTitle = wikiResp.value.title;
    }

    const topicResults = pageNum === 1 ? buildTopicResults(searchTerm, topSnippet, topTitle) : [];
    const { results: merged, officialUrl: prioritizedOfficialUrl } = prioritizeOfficialSearchResults(
      searchTerm,
      liveResults,
      topicResults,
      12
    );

    if (pageNum === 1 && wikiResp.status === 'fulfilled' && wikiResp.value?.title && wikiResp.value?.extract) {
      const summaryData = wikiResp.value;
      let officialUrl = prioritizedOfficialUrl;
      if (!officialUrl) {
        if (searchTerm.toLowerCase().includes('blender')) {
          officialUrl = 'https://www.blender.org';
        } else if (searchTerm.toLowerCase().includes('chrome')) {
          officialUrl = 'https://www.google.com/chrome/';
        } else if (searchTerm.toLowerCase().includes('minecraft')) {
          officialUrl = 'https://www.minecraft.net';
        } else if (searchTerm.toLowerCase().includes('python')) {
          officialUrl = 'https://www.python.org';
        }
      }

      setKnowledgePanel({
        title: summaryData.title,
        description: summaryData.description || 'Overview & Information',
        extract: summaryData.extract,
        thumbnail: summaryData.thumbnail?.source,
        url:
          summaryData.content_urls?.desktop?.page ||
          `https://en.wikipedia.org/wiki/${encodeURIComponent(summaryData.title)}`,
        officialUrl,
      });
    }

    setResults(merged);
    setIsLoading(false);
  };

  const handleGoToPage = (pageNum: number) => {
    const safePage = Math.max(1, pageNum);
    setCurrentPage(safePage);
    performSearch(query, safePage);
    containerTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      onSearch(searchInput.trim(), activeTab);
    }
  };

  const renderMoreIcon = (id: GoogleCategoryId) => {
    switch (id) {
      case 'books':
        return <BookOpen size={14} className="shrink-0 opacity-75" />;
      case 'flights':
        return <Plane size={14} className="shrink-0 opacity-75" />;
      case 'finance':
        return <TrendingUp size={14} className="shrink-0 opacity-75" />;
      default:
        return <Search size={14} className="shrink-0 opacity-75" />;
    }
  };

  return (
    <div
      ref={containerTopRef}
      className={`flex flex-col min-h-full w-full select-none font-sans ${
        isDark ? 'bg-[#202124] text-neutral-200' : 'bg-white text-neutral-800'
      }`}
    >
      {/* Top Google Search Header */}
      <div className={`sticky top-0 z-20 border-b px-4 sm:px-8 py-3 ${
        isDark ? 'bg-[#202124] border-neutral-800' : 'bg-white border-neutral-200'
      }`}>
        <div className="flex items-center gap-4 max-w-5xl">
          {/* Search Engine Mini Logo */}
          <button
            type="button"
            onClick={() => onNavigate('chrome://newtab')}
            className="flex items-center text-2xl font-bold tracking-tight shrink-0 select-none cursor-pointer"
            title={`${searchEngineName} Home`}
          >
            {searchEngineName === 'DuckDuckGo' ? (
              <span className="text-[#de5833] text-[20px]">DuckDuckGo</span>
            ) : searchEngineName === 'Bing' ? (
              <span className="text-[#00809d] dark:text-[#4cc2ff] text-[22px]">Bing</span>
            ) : searchEngineName === 'Brave' ? (
              <span className="text-[#fb542b] text-[21px]">Brave</span>
            ) : searchEngineName === 'Yahoo' ? (
              <span className="text-[#6001d2] dark:text-[#b47cff] text-[22px]">Yahoo!</span>
            ) : (
              <>
                <span className="text-[#4285F4]">G</span>
                <span className="text-[#EA4335]">o</span>
                <span className="text-[#FBBC05]">o</span>
                <span className="text-[#4285F4]">g</span>
                <span className="text-[#34A853]">l</span>
                <span className="text-[#EA4335]">e</span>
              </>
            )}
          </button>

          {/* Search Input Bar with Live Autocomplete */}
          <div className="relative flex-1 max-w-2xl">
            <form
              onSubmit={(e) => {
                setIsHeaderFocused(false);
                handleSearchSubmit(e);
              }}
              className={`flex items-center gap-3 px-4 py-2 border shadow-sm hover:shadow-md focus-within:shadow-md transition ${
                isHeaderFocused && headerSuggestions.length > 0 ? 'rounded-t-[20px] rounded-b-none' : 'rounded-full'
              } ${
                isDark ? 'bg-[#303134] border-neutral-700' : 'bg-white border-neutral-200'
              }`}
            >
              <input
                type="text"
                value={searchInput}
                onFocus={() => setIsHeaderFocused(true)}
                onBlur={() => window.setTimeout(() => setIsHeaderFocused(false), 120)}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setIsHeaderFocused(true);
                }}
                onKeyDown={(e) => {
                  if (!isHeaderFocused || headerSuggestions.length === 0) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setHeaderActiveIdx((prev) => (prev + 1) % headerSuggestions.length);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setHeaderActiveIdx((prev) => (prev <= 0 ? headerSuggestions.length - 1 : prev - 1));
                  } else if (e.key === 'Escape') {
                    setIsHeaderFocused(false);
                    setHeaderActiveIdx(-1);
                  } else if (e.key === 'Enter' && headerActiveIdx >= 0 && headerSuggestions[headerActiveIdx]) {
                    e.preventDefault();
                    const chosen = headerSuggestions[headerActiveIdx];
                    setIsHeaderFocused(false);
                    onSearch(chosen);
                  }
                }}
                aria-label="Search query"
                className="flex-1 bg-transparent text-sm outline-none text-neutral-900 dark:text-neutral-100"
              />
              <button
                type="button"
                onClick={() => onSearch('voice query')}
                className="text-neutral-400 hover:text-blue-500 cursor-pointer"
                title="Search by voice"
                aria-label="Search by voice"
              >
                <Mic size={16} />
              </button>
              <button
                type="button"
                onClick={() => onSearch('google lens')}
                className="text-neutral-400 hover:text-blue-500 cursor-pointer"
                title="Search by image"
                aria-label="Search by image"
              >
                <Camera size={16} />
              </button>
              <button type="submit" aria-label="Submit search" className="text-blue-500 hover:text-blue-600 cursor-pointer">
                <Search size={16} />
              </button>
            </form>

            {isHeaderFocused && headerSuggestions.length > 0 && (
              <div
                className={`absolute left-0 right-0 top-full z-40 rounded-b-[20px] border border-t-0 shadow-lg py-1.5 flex flex-col overflow-hidden ${
                  isDark
                    ? 'bg-[#303134] border-neutral-700 text-neutral-200'
                    : 'bg-white border-neutral-200 text-neutral-800'
                }`}
              >
                {headerSuggestions.map((sug, idx) => (
                  <button
                    key={`${sug}-${idx}`}
                    type="button"
                    onMouseEnter={() => setHeaderActiveIdx(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setIsHeaderFocused(false);
                      onSearch(sug);
                    }}
                    className={`flex items-center gap-3 px-4 py-1.5 text-left text-xs transition cursor-pointer ${
                      idx === headerActiveIdx
                        ? 'bg-blue-500/15 dark:bg-blue-500/25'
                        : 'hover:bg-black/5 dark:hover:bg-white/10'
                    }`}
                  >
                    <Search size={13} className="text-neutral-400 shrink-0" />
                    <span className="truncate">{sug}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Authentic Google Search Category Bar: All, Images, Videos, Short videos, News, Shopping, Forums, Web, Maps, More ▾ + Tools */}
        <div
          data-testid="google-category-bar"
          className="flex items-center justify-between gap-4 mt-3.5 sm:pl-[124px] max-w-5xl"
        >
          <div className="flex items-center gap-5 min-w-0 text-[14px] text-[#5f6368] dark:text-[#9aa0a6]">
            <div className="flex items-center gap-5 overflow-x-auto no-scrollbar min-w-0">
              {primaryTabs.map((tab) => {
                const isSel = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-google-category={tab.id}
                    aria-current={isSel ? 'page' : undefined}
                    onClick={() => {
                      setActiveTab(tab.id);
                      setShowMoreMenu(false);
                      setOpenToolMenu(null);
                    }}
                    className={`relative pb-2.5 whitespace-nowrap transition-colors duration-150 cursor-pointer shrink-0 ${
                      isSel
                        ? 'text-[#1f1f1f] dark:text-[#e8eaed] font-medium'
                        : 'hover:text-[#1f1f1f] dark:hover:text-[#e8eaed] font-normal'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {isSel && (
                      <span
                        className="absolute left-0 right-0 bottom-0 h-[3px] rounded-t-[1.5px] bg-[#1a73e8] dark:bg-[#8ab4f8]"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Authentic Google "More ▾" Overflow Category Dropdown (outside overflow-x-auto so popover never clips) */}
            <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                data-testid="google-more-categories-btn"
                aria-expanded={showMoreMenu}
                aria-haspopup="menu"
                onClick={() => {
                  setShowMoreMenu((v) => !v);
                  setOpenToolMenu(null);
                }}
                className={`flex items-center gap-0.5 pb-2.5 whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                  showMoreMenu
                    ? 'text-[#1f1f1f] dark:text-[#e8eaed] font-medium'
                    : 'hover:text-[#1f1f1f] dark:hover:text-[#e8eaed]'
                }`}
              >
                <MoreVertical size={14} className="-ml-1 opacity-75" />
                <span>More</span>
                <ChevronDown size={13} className={`transition-transform duration-150 ${showMoreMenu ? 'rotate-180' : ''}`} />
              </button>

              {showMoreMenu && (
                <div
                  role="menu"
                  data-testid="google-more-categories-menu"
                  className={`absolute left-0 top-full mt-0.5 w-44 py-1.5 rounded-[8px] border shadow-[0_8px_28px_rgba(0,0,0,0.22)] z-50 win11-menu-pop ${
                    isDark
                      ? 'bg-[#303134] border-neutral-700 text-[#e8eaed]'
                      : 'bg-white border-neutral-200 text-[#3c4043]'
                  }`}
                >
                  {moreTabs.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      data-google-category={item.id}
                      onClick={() => {
                        setActiveTab(item.id);
                        setShowMoreMenu(false);
                      }}
                      className="w-full px-3.5 py-2 text-[13.5px] flex items-center gap-2.5 text-left hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer transition-colors"
                    >
                      {renderMoreIcon(item.id)}
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right-side Authentic Google "Tools" Toggle Button */}
          <button
            type="button"
            data-testid="google-tools-btn"
            onClick={(e) => {
              e.stopPropagation();
              setShowToolsBar((v) => !v);
              setShowMoreMenu(false);
              setOpenToolMenu(null);
            }}
            className={`mb-2 px-3 py-1 rounded-[4px] text-[13.5px] whitespace-nowrap transition-colors duration-100 cursor-pointer shrink-0 border ${
              showToolsBar || toolsActive
                ? isDark
                  ? 'bg-[#303134] border-[#5f6368] text-[#e8eaed]'
                  : 'bg-[#f8f9fa] border-[#dadce0] text-[#202124] shadow-[inset_0_1px_2px_rgba(0,0,0,0.08)]'
                : 'border-transparent text-[#5f6368] dark:text-[#9aa0a6] hover:bg-[#f8f9fa] dark:hover:bg-[#303134] hover:border-[#dadce0] dark:hover:border-[#5f6368]'
            }`}
          >
            Tools
          </button>
        </div>
      </div>

      {/* Main Results Body */}
      <div className="flex-1 max-w-5xl px-4 sm:px-8 py-3.5">
        {/* Authentic Google Tools Filter Row OR Result Stats Line */}
        {showToolsBar || toolsActive ? (
          <div
            data-testid="google-tools-bar"
            onClick={(e) => e.stopPropagation()}
            className="mb-4 sm:pl-[124px] flex items-center gap-2 flex-wrap text-[13px]"
          >
            {/* Time filter dropdown (all categories) */}
            <div className="relative">
              <button
                type="button"
                data-testid="google-tool-time"
                onClick={() => setOpenToolMenu((m) => (m === 'time' ? null : 'time'))}
                className={`px-2.5 py-1 rounded-[4px] flex items-center gap-1 cursor-pointer transition-colors ${
                  tools.timeFilter !== 'any'
                    ? 'text-[#1a73e8] dark:text-[#8ab4f8] font-medium bg-blue-500/8'
                    : 'text-[#5f6368] dark:text-[#bdc1c6] hover:bg-black/[0.04] dark:hover:bg-white/[0.08]'
                }`}
              >
                <span>{GOOGLE_TIME_LABELS[tools.timeFilter]}</span>
                <ChevronDown size={13} />
              </button>
              {openToolMenu === 'time' && (
                <div
                  className={`absolute left-0 top-full mt-1 w-40 py-1 rounded-[8px] border shadow-xl z-40 win11-menu-pop ${
                    isDark ? 'bg-[#303134] border-neutral-700 text-[#e8eaed]' : 'bg-white border-neutral-200 text-[#3c4043]'
                  }`}
                >
                  {(Object.keys(GOOGLE_TIME_LABELS) as GoogleTimeFilter[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setTools((prev) => ({ ...prev, timeFilter: key }));
                        setOpenToolMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left text-[13px] flex items-center justify-between hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                    >
                      <span>{GOOGLE_TIME_LABELS[key]}</span>
                      {tools.timeFilter === key && <Check size={13} className="text-[#1a73e8] dark:text-[#8ab4f8]" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Category-specific Tool Dropdowns */}
            {activeTab === 'images' ? (
              <>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenToolMenu((m) => (m === 'imgSize' ? null : 'imgSize'))}
                    className={`px-2.5 py-1 rounded-[4px] flex items-center gap-1 cursor-pointer transition-colors ${
                      tools.imageSize !== 'any'
                        ? 'text-[#1a73e8] dark:text-[#8ab4f8] font-medium bg-blue-500/8'
                        : 'text-[#5f6368] dark:text-[#bdc1c6] hover:bg-black/[0.04] dark:hover:bg-white/[0.08]'
                    }`}
                  >
                    <span>Size{tools.imageSize !== 'any' ? `: ${tools.imageSize}` : ''}</span>
                    <ChevronDown size={13} />
                  </button>
                  {openToolMenu === 'imgSize' && (
                    <div className={`absolute left-0 top-full mt-1 w-36 py-1 rounded-[8px] border shadow-xl z-40 win11-menu-pop ${
                      isDark ? 'bg-[#303134] border-neutral-700 text-[#e8eaed]' : 'bg-white border-neutral-200 text-[#3c4043]'
                    }`}>
                      {(['any', 'large', 'medium', 'icon'] as GoogleImageSizeFilter[]).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => {
                            setTools((prev) => ({ ...prev, imageSize: sz }));
                            setOpenToolMenu(null);
                          }}
                          className="w-full px-3 py-1.5 text-left text-[13px] capitalize flex items-center justify-between hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                        >
                          <span>{sz === 'any' ? 'Any size' : sz}</span>
                          {tools.imageSize === sz && <Check size={13} className="text-[#1a73e8] dark:text-[#8ab4f8]" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenToolMenu((m) => (m === 'imgType' ? null : 'imgType'))}
                    className={`px-2.5 py-1 rounded-[4px] flex items-center gap-1 cursor-pointer transition-colors ${
                      tools.imageType !== 'any'
                        ? 'text-[#1a73e8] dark:text-[#8ab4f8] font-medium bg-blue-500/8'
                        : 'text-[#5f6368] dark:text-[#bdc1c6] hover:bg-black/[0.04] dark:hover:bg-white/[0.08]'
                    }`}
                  >
                    <span>Type{tools.imageType !== 'any' ? `: ${tools.imageType}` : ''}</span>
                    <ChevronDown size={13} />
                  </button>
                  {openToolMenu === 'imgType' && (
                    <div className={`absolute left-0 top-full mt-1 w-36 py-1 rounded-[8px] border shadow-xl z-40 win11-menu-pop ${
                      isDark ? 'bg-[#303134] border-neutral-700 text-[#e8eaed]' : 'bg-white border-neutral-200 text-[#3c4043]'
                    }`}>
                      {(['any', 'photo', 'clipart', 'gif'] as GoogleImageTypeFilter[]).map((tp) => (
                        <button
                          key={tp}
                          type="button"
                          onClick={() => {
                            setTools((prev) => ({ ...prev, imageType: tp }));
                            setOpenToolMenu(null);
                          }}
                          className="w-full px-3 py-1.5 text-left text-[13px] capitalize flex items-center justify-between hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                        >
                          <span>{tp === 'any' ? 'Any type' : tp === 'gif' ? 'GIF' : tp}</span>
                          {tools.imageType === tp && <Check size={13} className="text-[#1a73e8] dark:text-[#8ab4f8]" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : activeTab === 'videos' || activeTab === 'short_videos' ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenToolMenu((m) => (m === 'duration' ? null : 'duration'))}
                  className={`px-2.5 py-1 rounded-[4px] flex items-center gap-1 cursor-pointer transition-colors ${
                    tools.videoDuration !== 'any'
                      ? 'text-[#1a73e8] dark:text-[#8ab4f8] font-medium bg-blue-500/8'
                      : 'text-[#5f6368] dark:text-[#bdc1c6] hover:bg-black/[0.04] dark:hover:bg-white/[0.08]'
                  }`}
                >
                  <span>{GOOGLE_VIDEO_DURATION_LABELS[tools.videoDuration]}</span>
                  <ChevronDown size={13} />
                </button>
                {openToolMenu === 'duration' && (
                  <div className={`absolute left-0 top-full mt-1 w-44 py-1 rounded-[8px] border shadow-xl z-40 win11-menu-pop ${
                    isDark ? 'bg-[#303134] border-neutral-700 text-[#e8eaed]' : 'bg-white border-neutral-200 text-[#3c4043]'
                  }`}>
                    {(Object.keys(GOOGLE_VIDEO_DURATION_LABELS) as GoogleVideoDurationFilter[]).map((dur) => (
                      <button
                        key={dur}
                        type="button"
                        onClick={() => {
                          setTools((prev) => ({ ...prev, videoDuration: dur }));
                          setOpenToolMenu(null);
                        }}
                        className="w-full px-3 py-1.5 text-left text-[13px] flex items-center justify-between hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                      >
                        <span>{GOOGLE_VIDEO_DURATION_LABELS[dur]}</span>
                        {tools.videoDuration === dur && <Check size={13} className="text-[#1a73e8] dark:text-[#8ab4f8]" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="relative">
                <button
                  type="button"
                  data-testid="google-tool-results"
                  onClick={() => setOpenToolMenu((m) => (m === 'mode' ? null : 'mode'))}
                  className={`px-2.5 py-1 rounded-[4px] flex items-center gap-1 cursor-pointer transition-colors ${
                    tools.resultMode === 'verbatim'
                      ? 'text-[#1a73e8] dark:text-[#8ab4f8] font-medium bg-blue-500/8'
                      : 'text-[#5f6368] dark:text-[#bdc1c6] hover:bg-black/[0.04] dark:hover:bg-white/[0.08]'
                  }`}
                >
                  <span>{tools.resultMode === 'verbatim' ? 'Verbatim' : 'All results'}</span>
                  <ChevronDown size={13} />
                </button>
                {openToolMenu === 'mode' && (
                  <div className={`absolute left-0 top-full mt-1 w-36 py-1 rounded-[8px] border shadow-xl z-40 win11-menu-pop ${
                    isDark ? 'bg-[#303134] border-neutral-700 text-[#e8eaed]' : 'bg-white border-neutral-200 text-[#3c4043]'
                  }`}>
                    {([
                      { id: 'all', label: 'All results' },
                      { id: 'verbatim', label: 'Verbatim' },
                    ] as const).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setTools((prev) => ({ ...prev, resultMode: opt.id }));
                          setOpenToolMenu(null);
                        }}
                        className="w-full px-3 py-1.5 text-left text-[13px] flex items-center justify-between hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                      >
                        <span>{opt.label}</span>
                        {tools.resultMode === opt.id && <Check size={13} className="text-[#1a73e8] dark:text-[#8ab4f8]" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* SafeSearch dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenToolMenu((m) => (m === 'safe' ? null : 'safe'))}
                className={`px-2.5 py-1 rounded-[4px] flex items-center gap-1 cursor-pointer transition-colors ${
                  tools.safeSearch !== 'filter'
                    ? 'text-[#1a73e8] dark:text-[#8ab4f8] font-medium bg-blue-500/8'
                    : 'text-[#5f6368] dark:text-[#bdc1c6] hover:bg-black/[0.04] dark:hover:bg-white/[0.08]'
                }`}
              >
                <span>SafeSearch{tools.safeSearch !== 'filter' ? `: ${tools.safeSearch}` : ''}</span>
                <ChevronDown size={13} />
              </button>
              {openToolMenu === 'safe' && (
                <div className={`absolute left-0 top-full mt-1 w-36 py-1 rounded-[8px] border shadow-xl z-40 win11-menu-pop ${
                  isDark ? 'bg-[#303134] border-neutral-700 text-[#e8eaed]' : 'bg-white border-neutral-200 text-[#3c4043]'
                }`}>
                  {(['filter', 'blur', 'off'] as GoogleSafeSearchMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setTools((prev) => ({ ...prev, safeSearch: mode }));
                        setOpenToolMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left text-[13px] capitalize flex items-center justify-between hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                    >
                      <span>{mode}</span>
                      {tools.safeSearch === mode && <Check size={13} className="text-[#1a73e8] dark:text-[#8ab4f8]" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {toolsActive && (
              <button
                type="button"
                data-testid="google-tools-clear"
                onClick={() => {
                  setTools(DEFAULT_GOOGLE_TOOLS);
                  setImageChip('');
                  setShoppingChip('');
                  setOpenToolMenu(null);
                }}
                className="px-2.5 py-1 rounded-[4px] text-[#5f6368] dark:text-[#bdc1c6] hover:text-[#1f1f1f] dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.08] cursor-pointer flex items-center gap-1"
              >
                <X size={12} />
                <span>Clear</span>
              </button>
            )}
          </div>
        ) : (
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mb-4 sm:pl-[124px] flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span>
                {isLoading && activeTab === 'all'
                  ? `Searching ${searchEngineName} for "${query}"${currentPage > 1 ? ` (Page ${currentPage})` : ''}...`
                  : `${currentPage > 1 && activeTab === 'all' ? `Page ${currentPage} • ` : ''}About ${results.length} results for `}
                {(!isLoading || activeTab !== 'all') && (
                  <span className="font-semibold text-neutral-800 dark:text-neutral-200">"{query}"</span>
                )}
              </span>
              {searchEngineName !== 'Google' && (
                <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[10px] font-medium">
                  via {searchEngineName}
                </span>
              )}
            </div>
            {(activeTab === 'all' || activeTab === 'videos' || activeTab === 'short_videos') && (
              <button
                type="button"
                onClick={() => onNavigate(buildYouTubeSearchUrl(query), `${query} - YouTube`)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-600/10 hover:bg-red-600/20 text-red-600 dark:text-red-400 text-[11px] font-semibold cursor-pointer transition"
              >
                <Play size={11} fill="currentColor" />
                <span>Search YouTube for "{query}"</span>
              </button>
            )}
          </div>
        )}

        {/* Tab 1: ALL RESULTS */}
        {activeTab === 'all' && (
          <div className="flex flex-col lg:flex-row gap-8 sm:pl-[124px]">
            {/* Left Main Column: Answers, Results & FAQs */}
            <div className="flex-1 flex flex-col gap-6 max-w-2xl">
              {/* Direct Answer Widget: Google Calculator */}
              {(isMathQuery(query) || calcResult) && (
                <div className={`p-4 rounded-2xl border shadow-sm ${
                  isDark ? 'bg-[#303134] border-neutral-700' : 'bg-neutral-50 border-neutral-200'
                }`}>
                  <div className="flex items-center gap-2 mb-2 text-neutral-500 text-xs">
                    <CalcIcon size={14} className="text-blue-500" />
                    <span>Google Calculator</span>
                  </div>
                  <div className="text-right p-3 bg-white dark:bg-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-700 mb-3">
                    <div className="text-xs text-neutral-400">{calcInput || query} =</div>
                    <div className="text-3xl font-bold text-neutral-900 dark:text-neutral-100">{calcResult || '0'}</div>
                  </div>
                  {/* Quick Calculator Buttons Grid */}
                  <div className="grid grid-cols-4 gap-1.5 text-sm font-semibold">
                    {['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', '.', '=', '+'].map((btn) => (
                      <button
                        key={btn}
                        onClick={() => {
                          if (btn === '=') {
                            setCalcResult(evaluateMath(calcInput));
                          } else {
                            setCalcInput((prev) => prev + btn);
                          }
                        }}
                        className="py-2 rounded-lg bg-white dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-neutral-700 transition"
                      >
                        {btn}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Direct Answer Widget: Google Weather */}
              {isWeatherQuery && (
                <div className={`p-4 rounded-2xl border shadow-sm ${
                  isDark ? 'bg-[#303134] border-neutral-700' : 'bg-gradient-to-br from-blue-50 to-sky-100 border-blue-200'
                }`}>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs text-neutral-500">Weather Forecast</div>
                      <div className="text-lg font-bold text-neutral-800 dark:text-neutral-100">San Francisco, CA</div>
                      <div className="text-xs text-neutral-500">Partly Cloudy • Humidity: 58% • Wind: 9 mph</div>
                    </div>
                    <div className="text-right">
                      <div className="text-4xl font-bold text-amber-500 flex items-center gap-1 justify-end">
                        <CloudSun size={36} />
                        <span>72°F</span>
                      </div>
                      <div className="text-xs text-neutral-500">High: 76° • Low: 58°</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-5 gap-2 mt-4 pt-3 border-t border-black/10 dark:border-white/10 text-center text-xs">
                    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((d, i) => (
                      <div key={d} className="p-1.5 bg-white/60 dark:bg-neutral-800/60 rounded-lg">
                        <div className="text-neutral-400 text-[10px]">{d}</div>
                        <div className="font-bold my-0.5">{70 + i}°</div>
                        <div className="text-[10px] text-blue-500">Sunny</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Direct Answer Widget: Google Digital Clock */}
              {isTimeQuery && (
                <div className={`p-4 rounded-2xl border shadow-sm flex items-center justify-between ${
                  isDark ? 'bg-[#303134] border-neutral-700' : 'bg-neutral-50 border-neutral-200'
                }`}>
                  <div className="flex items-center gap-3">
                    <Clock size={28} className="text-blue-500" />
                    <div>
                      <div className="text-xs text-neutral-500">Current Local Time</div>
                      <div className="text-2xl font-bold text-neutral-900 dark:text-neutral-100">
                        {new Date().toLocaleTimeString()}
                      </div>
                      <div className="text-xs text-neutral-400">
                        {new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Web Search Results List */}
              <div className="flex flex-col gap-6">
                {results.map((res, idx) => {
                  let host = '';
                  let siteName = '';
                  let breadcrumb = res.displayUrl;
                  try {
                    const parsed = new URL(res.url);
                    host = parsed.hostname;
                    const cleanHost = host.replace(/^www\./i, '');
                    const hostParts = cleanHost.split('.');
                    const baseName = hostParts.length >= 2 ? hostParts[hostParts.length - 2] : cleanHost;
                    siteName = baseName.charAt(0).toUpperCase() + baseName.slice(1);
                    const pathParts = parsed.pathname.split('/').filter(Boolean).slice(0, 3);
                    breadcrumb = `${parsed.origin}${pathParts.length ? ` › ${pathParts.join(' › ')}` : ''}`;
                  } catch {
                    siteName = res.displayUrl.split('/')[0] || 'Web';
                  }

                  return (
                    <div key={`${res.url}-${idx}`} className="flex flex-col gap-1 group">
                      <a
                        href={res.url}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(res.url, res.title);
                        }}
                        className="flex items-center gap-3 w-fit max-w-full cursor-pointer"
                      >
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 overflow-hidden border ${
                            isDark
                              ? 'bg-[#303134] border-neutral-700'
                              : 'bg-[#f1f3f4] border-neutral-200/80'
                          }`}
                        >
                          {host ? (
                            <img
                              src={toStealthFaviconUrl(resolveFaviconUrl(host))}
                              alt=""
                              className="w-4 h-4 object-contain"
                              onError={(ev) => {
                                (ev.currentTarget as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          ) : (
                            <Globe size={13} className="text-neutral-400" />
                          )}
                        </div>
                        <div className="flex flex-col min-w-0 leading-tight">
                          <span className="text-[13px] font-normal text-neutral-800 dark:text-neutral-200 truncate">
                            {siteName}
                          </span>
                          <span className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                            {breadcrumb}
                          </span>
                        </div>
                      </a>

                      <a
                        href={res.url}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(res.url, res.title);
                        }}
                        className="text-[19px] font-normal text-[#1a0dab] dark:text-[#8ab4f8] hover:underline leading-snug mt-0.5 w-fit"
                      >
                        {res.title}
                      </a>

                      {res.snippet && (
                        <p className="text-[13px] text-[#4d5156] dark:text-[#bdc1c6] leading-relaxed">
                          {res.snippet}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Column: Google Knowledge Graph Panel */}
            {knowledgePanel && (
              <div className={`w-full lg:w-80 shrink-0 p-4 rounded-2xl border self-start ${
                isDark ? 'bg-[#303134] border-neutral-700' : 'bg-neutral-50 border-neutral-200 shadow-sm'
              }`}>
                {knowledgePanel.thumbnail && (
                  <img
                    src={
                      isStaticHostingWithoutBackend()
                        ? knowledgePanel.thumbnail
                        : resolveBackendUrl(encodeStealthProxyUrl(knowledgePanel.thumbnail))
                    }
                    alt={knowledgePanel.title}
                    className="w-full h-44 object-cover rounded-xl mb-3 shadow-sm"
                  />
                )}
                <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 leading-tight">
                  {knowledgePanel.title}
                </h3>
                <div className="text-xs text-neutral-500 dark:text-neutral-400 mb-2">
                  {knowledgePanel.description}
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed mb-4">
                  {knowledgePanel.extract.slice(0, 260)}...
                </p>
                <div className="flex flex-col gap-2">
                  {knowledgePanel.officialUrl && (
                    <button
                      onClick={() => onNavigate(knowledgePanel.officialUrl, `${knowledgePanel.title} - Official Site`)}
                      className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition shadow-sm"
                    >
                      <span>Visit Official Website</span>
                      <ExternalLink size={13} />
                    </button>
                  )}
                  <button
                    onClick={() => onNavigate(knowledgePanel.url, knowledgePanel.title)}
                    className="w-full py-2 rounded-xl bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 text-neutral-700 dark:text-neutral-200 text-xs font-medium flex items-center justify-center gap-2 transition"
                  >
                    <span>Read on Wikipedia</span>
                    <ExternalLink size={13} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: IMAGES */}
        {activeTab === 'images' && (
          <div className="flex flex-col gap-4 sm:pl-[124px]">
            {/* Authentic Google Images Quick-Refinement Chips */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {[
                { label: 'All', val: '' },
                { label: 'HD', val: 'hd' },
                { label: 'Wallpaper', val: 'wallpaper' },
                { label: 'Transparent', val: 'transparent png' },
                { label: 'Clipart', val: 'clipart' },
                { label: 'GIF', val: 'gif' },
                { label: 'Art', val: 'art' },
              ].map((chip) => {
                const active = imageChip === chip.val;
                return (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => setImageChip(chip.val)}
                    className={`px-3.5 py-1.5 rounded-[8px] border text-[12.5px] whitespace-nowrap cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#e8f0fe] dark:bg-[#394457] border-[#1a73e8]/40 dark:border-[#8ab4f8]/40 text-[#1967d2] dark:text-[#8ab4f8] font-medium'
                        : isDark
                        ? 'bg-[#303134] border-neutral-700 text-neutral-200 hover:bg-[#3c4043]'
                        : 'bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {imagesLoading ? (
              <div className="py-10 text-xs text-neutral-500 dark:text-neutral-400">
                Loading images for "{query}"...
              </div>
            ) : imageResults.length === 0 ? (
              <div className="py-10 text-xs text-neutral-500 dark:text-neutral-400">
                No indexed images matched "{query}". Try a broader search phrase.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {imageResults.map((item, idx) => (
                  <button
                    type="button"
                    key={idx}
                    onClick={() => setSelectedImage(item)}
                    className="group text-left cursor-pointer rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-700/80 bg-neutral-100 dark:bg-neutral-800 hover:shadow-lg transition relative flex flex-col"
                  >
                    <img
                      src={item.src}
                      alt={item.title}
                      className={`w-full h-40 object-cover group-hover:scale-105 transition duration-300 ${
                        tools.safeSearch === 'blur' ? 'blur-md hover:blur-none' : ''
                      }`}
                    />
                    <div className="p-2.5 flex flex-col gap-0.5 w-full">
                      <span className="text-[10px] text-neutral-400 truncate">{item.sourceHost}</span>
                      <h5 className="text-xs font-semibold text-neutral-800 dark:text-neutral-200 truncate">
                        {item.title}
                      </h5>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* Image Detail Lightbox Modal */}
            {selectedImage && (
              <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
                <div className={`w-full max-w-2xl rounded-xl border shadow-2xl overflow-hidden flex flex-col ${
                  isDark ? 'bg-[#292a2d] border-neutral-700 text-white' : 'bg-white border-neutral-200 text-neutral-900'
                }`}>
                  <div className="flex items-center justify-between p-3 border-b border-inherit">
                    <span className="text-xs font-bold truncate">{selectedImage.title}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedImage(null)}
                      aria-label="Close image preview"
                      className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="p-4 bg-black/40 flex items-center justify-center">
                    <img
                      src={selectedImage.src}
                      alt={selectedImage.title}
                      className="max-h-80 object-contain rounded-lg shadow-md"
                    />
                  </div>
                  <div className="p-4 flex items-center justify-between">
                    <div className="text-xs text-neutral-500">Source: {selectedImage.sourceHost}</div>
                    <button
                      type="button"
                      onClick={() => {
                        const target = selectedImage.sourceUrl;
                        setSelectedImage(null);
                        onNavigate(target, selectedImage.title);
                      }}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center gap-2"
                    >
                      <span>Visit Source Page</span>
                      <ExternalLink size={13} />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: VIDEOS */}
        {activeTab === 'videos' && (
          <div className="flex flex-col gap-4 sm:pl-[124px] max-w-2xl">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {(Object.keys(GOOGLE_VIDEO_DURATION_LABELS) as GoogleVideoDurationFilter[]).map((dur) => (
                <button
                  key={dur}
                  type="button"
                  onClick={() => setTools((prev) => ({ ...prev, videoDuration: dur }))}
                  className={`px-3 py-1 rounded-[8px] border text-[12px] whitespace-nowrap cursor-pointer transition-colors ${
                    tools.videoDuration === dur
                      ? 'bg-[#e8f0fe] dark:bg-[#394457] border-[#1a73e8]/40 text-[#1967d2] dark:text-[#8ab4f8] font-medium'
                      : isDark
                      ? 'bg-[#303134] border-neutral-700 text-neutral-200 hover:bg-[#3c4043]'
                      : 'bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  {GOOGLE_VIDEO_DURATION_LABELS[dur]}
                </button>
              ))}
            </div>

            {videosLoading ? (
              <div className="py-10 text-xs text-neutral-500 dark:text-neutral-400">
                Searching YouTube videos for "{query}"...
              </div>
            ) : filteredVideos.length === 0 ? (
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs flex items-center justify-between gap-4">
                <span>
                  {videoResults.length > 0
                    ? `No videos matched that duration filter. Clear filter or open YouTube search directly.`
                    : `Open YouTube search results directly for "${query}".`}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    videoResults.length > 0
                      ? setTools((prev) => ({ ...prev, videoDuration: 'any' }))
                      : onNavigate(
                          `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
                          `${query} - YouTube`
                        )
                  }
                  className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold shrink-0 cursor-pointer"
                >
                  {videoResults.length > 0 ? 'Show All Durations' : 'Search YouTube'}
                </button>
              </div>
            ) : (
              filteredVideos.map((v) => (
                <div
                  key={v.videoId}
                  className="flex gap-4 p-3 rounded-xl border border-neutral-200 dark:border-neutral-700/80 hover:bg-neutral-100 dark:hover:bg-neutral-800/80 transition group"
                >
                  <button
                    type="button"
                    onClick={() => onNavigate(v.url, v.title)}
                    className="relative w-44 h-28 bg-neutral-900 rounded-lg shrink-0 overflow-hidden shadow-sm cursor-pointer"
                    aria-label={`Watch ${v.title} on YouTube`}
                  >
                    <img
                      src={v.thumbnail}
                      alt={v.title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                      <div className="w-9 h-9 rounded-full bg-red-600 text-white flex items-center justify-center group-hover:scale-110 transition shadow-lg text-xs">
                        ▶
                      </div>
                    </div>
                    <span className="absolute bottom-1.5 right-1.5 text-[10px] font-mono px-1.5 py-0.5 bg-black/85 text-white rounded">
                      {v.duration}
                    </span>
                  </button>
                  <div className="flex flex-col justify-between py-0.5 min-w-0 flex-1">
                    <div>
                      <a
                        href={v.url}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(v.url, v.title);
                        }}
                        className="text-sm font-semibold text-blue-600 dark:text-blue-400 leading-snug hover:underline line-clamp-2"
                      >
                        {v.title}
                      </a>
                      <p className="text-xs text-neutral-500 mt-1 truncate">
                        {v.channel}
                        {v.views ? ` • ${v.views}` : ''}
                        {v.publishedTime ? ` • ${v.publishedTime}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      <button
                        type="button"
                        onClick={() => onNavigate(v.url, v.title)}
                        className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] font-medium cursor-pointer"
                      >
                        Watch on YouTube
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedVideo(v)}
                        className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-600 hover:bg-black/5 dark:hover:bg-white/10 text-[11px] font-medium cursor-pointer"
                      >
                        Quick preview
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}

            {/* Inline Live Video Player Modal */}
            {selectedVideo && (
              <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center z-50 p-4">
                <div className={`w-full max-w-3xl rounded-xl border shadow-2xl overflow-hidden flex flex-col ${
                  isDark ? 'bg-[#292a2d] border-neutral-700 text-white' : 'bg-white border-neutral-200 text-neutral-900'
                }`}>
                  <div className="flex items-center justify-between gap-2 p-3 border-b border-inherit">
                    <span className="text-xs font-bold truncate">{selectedVideo.title}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      {quickStreamAvailable && (
                        <button
                          type="button"
                          onClick={() => setQuickPlayMode((m) => (m === 'stream' ? 'embed' : 'stream'))}
                          className="px-2 py-0.5 rounded bg-black/10 dark:bg-white/10 hover:bg-black/20 dark:hover:bg-white/20 text-[11px] font-medium cursor-pointer"
                        >
                          {quickPlayMode === 'stream' ? 'YouTube Embed' : 'Direct Stream'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedVideo(null)}
                        aria-label="Close video player"
                        className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                  <div className="aspect-video bg-black relative">
                    {quickPlayMode === 'stream' && quickStreamAvailable ? (
                      <video
                        key={`${selectedVideo.videoId}-stream`}
                        src={resolveStealthBackendUrl(`/api/yt-video?v=${encodeURIComponent(selectedVideo.videoId)}`)}
                        controls
                        autoPlay
                        playsInline
                        onError={() => setQuickPlayMode('embed')}
                        className="w-full h-full object-contain bg-black"
                      />
                    ) : (
                      <iframe
                        key={`${selectedVideo.videoId}-embed`}
                        src={
                          isStaticHostingWithoutBackend()
                            ? buildYouTubeEmbedUrl(selectedVideo.videoId, { nocookie: false, autoplay: true })
                            : resolveBackendUrl(
                                encodeStealthProxyUrl(
                                  buildYouTubeEmbedUrl(selectedVideo.videoId, { nocookie: true, autoplay: true })
                                )
                              )
                        }
                        title={selectedVideo.title}
                        referrerPolicy="strict-origin-when-cross-origin"
                        allow="autoplay; fullscreen; encrypted-media; picture-in-picture; accelerometer; gyroscope"
                        className="w-full h-full border-0 bg-black"
                      />
                    )}
                  </div>
                  <div className="p-3.5 flex justify-between items-center text-xs">
                    <span className="text-neutral-500 dark:text-neutral-400 truncate">
                      {selectedVideo.channel} {selectedVideo.views ? `• ${selectedVideo.views}` : ''} • {selectedVideo.duration}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const targetUrl = selectedVideo.url;
                        const targetTitle = selectedVideo.title;
                        setSelectedVideo(null);
                        onNavigate(targetUrl, targetTitle);
                      }}
                      className="px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg shrink-0 cursor-pointer"
                    >
                      Watch Full Page on YouTube
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 4: SHORT VIDEOS (Authentic Google 9:16 Vertical Cards) */}
        {activeTab === 'short_videos' && (
          <div className="flex flex-col gap-4 sm:pl-[124px]">
            {shortVideosLoading ? (
              <div className="py-10 text-xs text-neutral-500 dark:text-neutral-400">
                Loading short videos for "{query}"...
              </div>
            ) : shortVideoResults.length === 0 ? (
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs flex items-center justify-between gap-4 max-w-2xl">
                <span>Browse short videos for "{query}" on YouTube Shorts.</span>
                <button
                  type="button"
                  onClick={() => onNavigate(buildYouTubeSearchUrl(`${query} shorts`), `${query} Shorts - YouTube`)}
                  className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold shrink-0 cursor-pointer"
                >
                  Open YouTube Shorts
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5 max-w-3xl">
                {shortVideoResults.slice(0, 12).map((v) => (
                  <button
                    key={v.videoId}
                    type="button"
                    onClick={() => onNavigate(v.url, v.title)}
                    className="group text-left rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-700/80 bg-neutral-100 dark:bg-[#303134] hover:shadow-lg transition flex flex-col cursor-pointer"
                  >
                    <div className="relative aspect-[9/14] w-full bg-neutral-900 overflow-hidden">
                      <img
                        src={v.thumbnail}
                        alt={v.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                      <div className="absolute inset-0 flex items-center justify-center opacity-85 group-hover:opacity-100 transition">
                        <div className="w-10 h-10 rounded-full bg-black/55 backdrop-blur-xs text-white flex items-center justify-center">
                          <Play size={16} fill="currentColor" className="ml-0.5" />
                        </div>
                      </div>
                      <span className="absolute bottom-2 left-2 text-[10px] font-medium px-1.5 py-0.5 rounded bg-black/75 text-white">
                        {v.duration || 'Short'}
                      </span>
                    </div>
                    <div className="p-2.5 flex flex-col gap-1">
                      <span className="text-[12.5px] font-medium leading-snug text-neutral-900 dark:text-neutral-100 line-clamp-2">
                        {v.title}
                      </span>
                      <span className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                        YouTube · {v.channel}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 5: NEWS (Live Google News RSS) */}
        {activeTab === 'news' && (
          <div className="flex flex-col gap-4 sm:pl-[124px] max-w-2xl">
            {newsLoading ? (
              <div className="py-10 text-xs text-neutral-500 dark:text-neutral-400">
                Loading recent news for "{query}"...
              </div>
            ) : newsResults.length === 0 ? (
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs text-neutral-500 dark:text-neutral-400">
                No recent news headlines matched "{query}".
              </div>
            ) : (
              newsResults.map((n, idx) => (
                <a
                  key={`${n.url}-${idx}`}
                  href={n.url}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(n.url, n.title);
                  }}
                  className="p-4 rounded-2xl border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800/80 transition cursor-pointer flex flex-col gap-1.5 overflow-hidden break-words"
                >
                  <div className="flex items-center gap-2 text-[11px] text-neutral-400">
                    <span className="font-semibold text-neutral-600 dark:text-neutral-300">{n.source}</span>
                    <span>•</span>
                    <span>{n.publishedTime}</span>
                  </div>
                  <h4 className="text-base font-semibold text-blue-600 dark:text-blue-400 hover:underline break-words">
                    {n.title}
                  </h4>
                  <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed break-words">
                    {n.snippet}
                  </p>
                </a>
              ))
            )}
          </div>
        )}

        {/* Tab 6: SHOPPING (Authentic Google Shopping Filter Chips + Store Cards) */}
        {activeTab === 'shopping' && (
          <div className="flex flex-col gap-4 sm:pl-[124px] max-w-3xl">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {[
                { label: 'All products', val: '' },
                { label: 'Top rated', val: 'best rated review' },
                { label: 'Deals & sale', val: 'sale discount deal' },
                { label: 'Under $50', val: 'under $50 budget' },
                { label: 'Official stores', val: 'official store' },
              ].map((chip) => {
                const active = shoppingChip === chip.val;
                return (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => setShoppingChip(chip.val)}
                    className={`px-3.5 py-1.5 rounded-[8px] border text-[12.5px] whitespace-nowrap cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#e8f0fe] dark:bg-[#394457] border-[#1a73e8]/40 text-[#1967d2] dark:text-[#8ab4f8] font-medium'
                        : isDark
                        ? 'bg-[#303134] border-neutral-700 text-neutral-200 hover:bg-[#3c4043]'
                        : 'bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {categoryLoading ? (
              <div className="py-10 text-xs text-neutral-500 dark:text-neutral-400">
                Finding shopping results for "{query}"...
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {(categoryWebResults.shopping?.length ? categoryWebResults.shopping : results).slice(0, 9).map((item, idx) => {
                  let host = '';
                  try {
                    host = new URL(item.url).hostname.replace(/^www\./, '');
                  } catch {
                    host = item.displayUrl.split('/')[0] || 'Store';
                  }
                  return (
                    <a
                      key={`${item.url}-${idx}`}
                      href={item.url}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(item.url, item.title);
                      }}
                      className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 transition hover:shadow-md cursor-pointer ${
                        isDark
                          ? 'bg-[#303134] border-neutral-700 hover:border-neutral-500'
                          : 'bg-white border-neutral-200 hover:border-neutral-300'
                      }`}
                    >
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                          <ShoppingBag size={13} className="text-[#1a73e8] dark:text-[#8ab4f8] shrink-0" />
                          <span className="truncate font-medium">{host}</span>
                        </div>
                        <h4 className="text-[14px] font-medium text-[#1a0dab] dark:text-[#8ab4f8] leading-snug line-clamp-2 hover:underline">
                          {item.title}
                        </h4>
                        {item.snippet && (
                          <p className="text-[12px] text-[#4d5156] dark:text-[#bdc1c6] line-clamp-3 leading-relaxed">
                            {item.snippet}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-black/[0.06] dark:border-white/[0.08] text-[11.5px] font-medium text-[#1a73e8] dark:text-[#8ab4f8]">
                        <span>Visit store</span>
                        <ExternalLink size={12} />
                      </div>
                    </a>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 7: FORUMS (Authentic Google Discussions & Forums Feed) */}
        {activeTab === 'forums' && (
          <div className="flex flex-col gap-4 sm:pl-[124px] max-w-2xl">
            {categoryLoading ? (
              <div className="py-10 text-xs text-neutral-500 dark:text-neutral-400">
                Searching forums and community discussions for "{query}"...
              </div>
            ) : (
              (categoryWebResults.forums?.length ? categoryWebResults.forums : results).map((item, idx) => {
                let host = '';
                try {
                  host = new URL(item.url).hostname.replace(/^www\./, '');
                } catch {
                  host = item.displayUrl.split('/')[0] || 'Forum';
                }
                return (
                  <a
                    key={`${item.url}-${idx}`}
                    href={item.url}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(item.url, item.title);
                    }}
                    className={`p-4 rounded-2xl border flex flex-col gap-1.5 transition cursor-pointer ${
                      isDark
                        ? 'bg-[#292a2d] border-neutral-700/90 hover:bg-[#303134]'
                        : 'bg-white border-neutral-200 hover:bg-neutral-50'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[11.5px] text-neutral-500 dark:text-neutral-400">
                      <MessageSquare size={13} className="text-[#1a73e8] dark:text-[#8ab4f8] shrink-0" />
                      <span className="font-medium text-neutral-700 dark:text-neutral-200">{host}</span>
                      <span>·</span>
                      <span className="truncate">{item.displayUrl}</span>
                    </div>
                    <h4 className="text-[16px] font-normal text-[#1a0dab] dark:text-[#8ab4f8] hover:underline leading-snug">
                      {item.title}
                    </h4>
                    {item.snippet && (
                      <p className="text-[13px] text-[#4d5156] dark:text-[#bdc1c6] leading-relaxed">
                        {item.snippet}
                      </p>
                    )}
                  </a>
                );
              })
            )}
          </div>
        )}

        {/* Tab 8: WEB (Authentic Google Minimalist Pure-Web Links Only) */}
        {activeTab === 'web' && (
          <div className="flex flex-col gap-5 sm:pl-[124px] max-w-2xl">
            {results.map((res, idx) => (
              <div key={`${res.url}-${idx}`} className="flex flex-col gap-0.5">
                <span className="text-[12px] text-neutral-500 dark:text-neutral-400 truncate">
                  {res.displayUrl}
                </span>
                <a
                  href={res.url}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(res.url, res.title);
                  }}
                  className="text-[18px] font-normal text-[#1a0dab] dark:text-[#8ab4f8] hover:underline leading-snug w-fit"
                >
                  {res.title}
                </a>
                {res.snippet && (
                  <p className="text-[13px] text-[#4d5156] dark:text-[#bdc1c6] leading-relaxed">
                    {res.snippet}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Tab 9: MAPS (Interactive Map Embed + Place Results) */}
        {activeTab === 'maps' && (
          <div className="flex flex-col gap-5 sm:pl-[124px] max-w-3xl">
            <div className={`rounded-2xl border overflow-hidden ${
              isDark ? 'bg-[#303134] border-neutral-700' : 'bg-white border-neutral-200 shadow-sm'
            }`}>
              <div className="p-3.5 flex items-center justify-between gap-3 border-b border-black/[0.06] dark:border-white/[0.08]">
                <div className="flex items-center gap-2 min-w-0">
                  <MapPin size={16} className="text-[#ea4335] shrink-0" />
                  <span className="text-[13.5px] font-medium truncate">
                    {mapPlace?.displayName || `Map search: ${query}`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(
                      `https://www.openstreetmap.org/search?query=${encodeURIComponent(query)}`,
                      `${query} - Maps`
                    )
                  }
                  className="px-3 py-1 rounded-full bg-[#1a73e8] hover:bg-[#1765cc] text-white text-[12px] font-medium shrink-0 cursor-pointer flex items-center gap-1.5"
                >
                  <span>Open full map</span>
                  <ExternalLink size={12} />
                </button>
              </div>
              <div className="w-full h-72 bg-neutral-200 dark:bg-neutral-800 relative">
                {(() => {
                  const lon = mapPlace?.lon ?? -122.4194;
                  const lat = mapPlace?.lat ?? 37.7749;
                  const bbox = mapPlace?.bbox
                    ? mapPlace.bbox.join(',')
                    : `${lon - 0.12},${lat - 0.08},${lon + 0.12},${lat + 0.08}`;
                  return (
                    <iframe
                      title={`Map of ${query}`}
                      src={`https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${lat},${lon}`}
                      className="w-full h-full border-0"
                    />
                  );
                })()}
              </div>
            </div>

            <div className="flex flex-col gap-3">
              {(categoryWebResults.maps?.length ? categoryWebResults.maps : results).slice(0, 6).map((item, idx) => (
                <a
                  key={`${item.url}-${idx}`}
                  href={item.url}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(item.url, item.title);
                  }}
                  className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800/80 transition cursor-pointer flex flex-col gap-1"
                >
                  <span className="text-[14px] font-medium text-[#1a0dab] dark:text-[#8ab4f8] hover:underline">
                    {item.title}
                  </span>
                  <span className="text-[11.5px] text-neutral-500 truncate">{item.displayUrl}</span>
                  {item.snippet && (
                    <p className="text-[12.5px] text-[#4d5156] dark:text-[#bdc1c6] line-clamp-2">{item.snippet}</p>
                  )}
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Tab 10 (More ▾): BOOKS (Live Open Library Catalog) */}
        {activeTab === 'books' && (
          <div className="flex flex-col gap-4 sm:pl-[124px] max-w-2xl">
            {booksLoading ? (
              <div className="py-10 text-xs text-neutral-500 dark:text-neutral-400">
                Searching books for "{query}"...
              </div>
            ) : bookResults.length === 0 ? (
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs flex items-center justify-between gap-4">
                <span>Browse books matching "{query}" on Open Library.</span>
                <button
                  type="button"
                  onClick={() => onNavigate(`https://openlibrary.org/search?q=${encodeURIComponent(query)}`, `${query} - Books`)}
                  className="px-3 py-1.5 rounded-lg bg-[#1a73e8] hover:bg-[#1765cc] text-white font-semibold shrink-0 cursor-pointer"
                >
                  Search Open Library
                </button>
              </div>
            ) : (
              bookResults.map((bk, idx) => (
                <a
                  key={`${bk.url}-${idx}`}
                  href={bk.url}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(bk.url, bk.title);
                  }}
                  className="flex gap-4 p-3.5 rounded-2xl border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800/80 transition cursor-pointer"
                >
                  <div className="w-16 h-24 rounded-lg bg-neutral-200 dark:bg-neutral-700 overflow-hidden shrink-0 flex items-center justify-center">
                    {bk.coverUrl ? (
                      <img src={bk.coverUrl} alt={bk.title} className="w-full h-full object-cover" />
                    ) : (
                      <BookOpen size={22} className="text-neutral-400" />
                    )}
                  </div>
                  <div className="flex flex-col justify-center gap-1 min-w-0">
                    <h4 className="text-[16px] font-medium text-[#1a0dab] dark:text-[#8ab4f8] hover:underline truncate">
                      {bk.title}
                    </h4>
                    <div className="text-[12.5px] text-neutral-600 dark:text-neutral-300">
                      {bk.author}
                      {bk.year ? ` · ${bk.year}` : ''}
                      {bk.editions ? ` · ${bk.editions} editions` : ''}
                    </div>
                    <span className="text-[11.5px] text-neutral-500 truncate">
                      {(() => {
                        try {
                          return new URL(bk.url).hostname.replace(/^www\./, '');
                        } catch {
                          return 'openlibrary.org';
                        }
                      })()}
                    </span>
                  </div>
                </a>
              ))
            )}
          </div>
        )}

        {/* Tab 11 (More ▾): FLIGHTS */}
        {activeTab === 'flights' && (
          <div className="flex flex-col gap-4 sm:pl-[124px] max-w-2xl">
            <div className={`p-4 rounded-2xl border flex items-center justify-between gap-4 ${
              isDark ? 'bg-[#303134] border-neutral-700' : 'bg-blue-50/70 border-blue-200/80'
            }`}>
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-[#1a73e8]/15 text-[#1a73e8] dark:text-[#8ab4f8] flex items-center justify-center shrink-0">
                  <Plane size={18} />
                </div>
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold">Flights for "{query}"</div>
                  <div className="text-[12px] text-neutral-500 dark:text-neutral-400">
                    Compare airlines, routes, and live airfare deals
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(`https://www.kayak.com/flights`, `Flights - ${query}`)}
                className="px-3.5 py-1.5 rounded-full bg-[#1a73e8] hover:bg-[#1765cc] text-white text-[12px] font-medium shrink-0 cursor-pointer"
              >
                Explore flights
              </button>
            </div>
            {(categoryWebResults.flights?.length ? categoryWebResults.flights : results).map((item, idx) => (
              <a
                key={`${item.url}-${idx}`}
                href={item.url}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(item.url, item.title);
                }}
                className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800/80 transition cursor-pointer flex flex-col gap-1"
              >
                <span className="text-[15px] text-[#1a0dab] dark:text-[#8ab4f8] hover:underline">{item.title}</span>
                <span className="text-[11.5px] text-neutral-500 truncate">{item.displayUrl}</span>
                {item.snippet && <p className="text-[12.5px] text-[#4d5156] dark:text-[#bdc1c6]">{item.snippet}</p>}
              </a>
            ))}
          </div>
        )}

        {/* Tab 12 (More ▾): FINANCE */}
        {activeTab === 'finance' && (
          <div className="flex flex-col gap-4 sm:pl-[124px] max-w-2xl">
            <div className={`p-4 rounded-2xl border flex items-center justify-between gap-4 ${
              isDark ? 'bg-[#303134] border-neutral-700' : 'bg-emerald-50/70 border-emerald-200/80'
            }`}>
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <TrendingUp size={18} />
                </div>
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold">Market & Finance: "{query}"</div>
                  <div className="text-[12px] text-neutral-500 dark:text-neutral-400">
                    Quotes, market analysis, and real-time financial news
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(`https://finance.yahoo.com/lookup/?s=${encodeURIComponent(query)}`, `${query} - Finance`)}
                className="px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-medium shrink-0 cursor-pointer"
              >
                Yahoo Finance
              </button>
            </div>

            {newsResults.length > 0 && (
              <div className="flex flex-col gap-2.5">
                <div className="text-[12.5px] font-semibold text-neutral-600 dark:text-neutral-300">Financial News</div>
                {newsResults.slice(0, 4).map((n, idx) => (
                  <a
                    key={`fin-news-${idx}`}
                    href={n.url}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(n.url, n.title);
                    }}
                    className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800/80 transition cursor-pointer flex flex-col gap-1"
                  >
                    <span className="text-[11px] text-neutral-400">{n.source} · {n.publishedTime}</span>
                    <span className="text-[14px] font-medium text-[#1a0dab] dark:text-[#8ab4f8] hover:underline">{n.title}</span>
                  </a>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-3">
              {(categoryWebResults.finance?.length ? categoryWebResults.finance : results).slice(0, 6).map((item, idx) => (
                <a
                  key={`${item.url}-${idx}`}
                  href={item.url}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(item.url, item.title);
                  }}
                  className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800/80 transition cursor-pointer flex flex-col gap-1"
                >
                  <span className="text-[15px] text-[#1a0dab] dark:text-[#8ab4f8] hover:underline">{item.title}</span>
                  <span className="text-[11.5px] text-neutral-500 truncate">{item.displayUrl}</span>
                  {item.snippet && <p className="text-[12.5px] text-[#4d5156] dark:text-[#bdc1c6]">{item.snippet}</p>}
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Related Searches Section */}
        <div className="mt-12 pt-6 border-t border-neutral-200 dark:border-neutral-800 sm:pl-[124px] max-w-3xl">
          <h4 className="text-sm font-bold text-neutral-800 dark:text-neutral-200 mb-3 flex items-center gap-2">
            <Search size={14} className="text-neutral-400" />
            <span>Related searches</span>
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              `${query} overview`,
              `${query} tutorial`,
              `${query} latest news`,
              `${query} guide`,
              `${query} github`,
              `${query} documentation`,
              `${query} community`,
              `${query} alternatives`,
            ].map((rel, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onSearch(rel)}
                className="flex items-center gap-2 p-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-xs text-neutral-800 dark:text-neutral-200 text-left transition cursor-pointer"
              >
                <Search size={12} className="text-neutral-400 shrink-0" />
                <span className="truncate">{rel}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Google Pagination Footer ("Gooooooogle") */}
        <div className="mt-10 mb-8 sm:pl-[124px] flex flex-col items-center max-w-2xl select-none">
          <div className="text-3xl font-bold tracking-tight mb-2">
            <span className="text-[#4285F4]">G</span>
            <span className="text-[#EA4335]">o</span>
            <span className="text-[#FBBC05]">o</span>
            <span className="text-[#FBBC05]">o</span>
            <span className="text-[#4285F4]">g</span>
            <span className="text-[#34A853]">l</span>
            <span className="text-[#EA4335]">e</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-blue-600 dark:text-blue-400">
            {currentPage > 1 && (
              <button
                type="button"
                onClick={() => handleGoToPage(currentPage - 1)}
                className="px-2 py-1 rounded hover:bg-black/5 dark:hover:bg-white/10 hover:underline cursor-pointer"
              >
                &lt; Previous
              </button>
            )}
            {(() => {
              const startPage = currentPage <= 3 ? 1 : currentPage - 2;
              return [0, 1, 2, 3, 4].map((offset) => startPage + offset);
            })().map((pageNum) => (
              <button
                key={pageNum}
                type="button"
                aria-label={`Search page ${pageNum}`}
                onClick={() => handleGoToPage(pageNum)}
                className={`px-2.5 py-1 rounded cursor-pointer transition ${
                  currentPage === pageNum
                    ? 'font-bold text-neutral-800 dark:text-white bg-black/8 dark:bg-white/12'
                    : 'hover:underline hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                {pageNum}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleGoToPage(currentPage + 1)}
              className="px-2 py-1 rounded hover:bg-black/5 dark:hover:bg-white/10 hover:underline cursor-pointer"
            >
              Next &gt;
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
