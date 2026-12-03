/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Globe, BookOpen, ExternalLink, ArrowLeft,
  Search, ShieldCheck, Share2, Bookmark, Sparkles, Loader2
} from 'lucide-react';
import { sanitizeWikipediaHtml } from '../../../utils/browserNavigation';
import { isStaticHostingWithoutBackend, resolveBackendUrl } from '../../../utils/githubHosting';
import { encodeStealthProxyUrl } from '../../../utils/stealthTransport';

interface WikipediaViewerProps {
  url: string;
  onNavigate: (url: string, title?: string) => void;
  isDark?: boolean;
}

export const WikipediaViewer: React.FC<WikipediaViewerProps> = ({
  url,
  onNavigate,
  isDark = false,
}) => {
  const [title, setTitle] = useState<string>('Wikipedia');
  const [summary, setSummary] = useState<any | null>(null);
  const [sections, setSections] = useState<{ id: number; line: string }[]>([]);
  const [articleHtml, setArticleHtml] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchTopic, setSearchTopic] = useState<string>('');

  useEffect(() => {
    // Extract topic name from url e.g. https://en.wikipedia.org/wiki/Minecraft or title query
    let topic = 'Wikipedia';
    if (url.includes('/wiki/')) {
      const slug = url.split('/wiki/')[1];
      topic = decodeURIComponent(slug.split('#')[0].replace(/_/g, ' '));
    } else if (url.includes('query=')) {
      topic = decodeURIComponent(url.split('query=')[1]);
    }
    setTitle(topic);
    fetchArticle(topic);
  }, [url]);

  const fetchArticle = async (topicName: string) => {
    setIsLoading(true);
    try {
      const slug = encodeURIComponent(topicName.replace(/ /g, '_'));
      const staticMode = isStaticHostingWithoutBackend();
      const summaryPrimary = staticMode
        ? `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`
        : resolveBackendUrl(encodeStealthProxyUrl(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`));
      const parsePrimary = staticMode
        ? `https://en.wikipedia.org/w/api.php?action=parse&page=${slug}&prop=sections|text&format=json&origin=*`
        : resolveBackendUrl(encodeStealthProxyUrl(`https://en.wikipedia.org/w/api.php?action=parse&page=${slug}&prop=sections|text&format=json&origin=*`));

      // 1. Fetch REST summary (proxy when available, direct CORS on GitHub Pages)
      let sumRes = await fetch(summaryPrimary);
      if (!sumRes.ok && !staticMode) {
        sumRes = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`);
      }
      if (sumRes.ok) {
        const sumData = await sumRes.json();
        setSummary(sumData);
      }

      // 2. Fetch sections & text preview (proxy when available, direct CORS on GitHub Pages)
      let parseRes = await fetch(parsePrimary);
      if (!parseRes.ok && !staticMode) {
        parseRes = await fetch(
          `https://en.wikipedia.org/w/api.php?action=parse&page=${slug}&prop=sections|text&format=json&origin=*`
        );
      }
      if (parseRes.ok) {
        const parseData = await parseRes.json();
        if (parseData?.parse) {
          setSections(parseData.parse.sections || []);
          const raw = parseData.parse.text['*'] || '';
          setArticleHtml(sanitizeWikipediaHtml(raw));
        }
      }
    } catch {
      // Offline fallback
      setSummary({
        title: topicName,
        extract: `${topicName} is documented across global encyclopedic archives with detailed historical context, timeline events, and reference material.`,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleWikiLinkClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = (e.target as HTMLElement).closest('[data-wikilink]');
    if (target) {
      e.preventDefault();
      const wikilink = target.getAttribute('data-wikilink');
      if (wikilink) {
        onNavigate(`https://en.wikipedia.org/wiki/${wikilink}`, wikilink.replace(/_/g, ' '));
      }
    }
  };

  return (
    <div className={`flex flex-col h-full w-full select-none font-sans overflow-hidden ${
      isDark ? 'bg-[#1c1c1e] text-neutral-200' : 'bg-white text-neutral-800'
    }`}>
      {/* Wikipedia Reader Header */}
      <div className={`flex items-center justify-between px-6 py-3 border-b shrink-0 ${
        isDark ? 'bg-[#252528] border-neutral-700' : 'bg-[#f8f9fa] border-neutral-200'
      }`}>
        <div className="flex items-center gap-3">
          <button
            onClick={() => onNavigate('https://www.google.com')}
            className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition"
            title="Back to Google Search"
          >
            <ArrowLeft size={16} />
          </button>
          <div className="flex items-center gap-2">
            <span className="text-xl font-serif font-bold">W</span>
            <div className="leading-none">
              <span className="font-serif font-semibold text-sm">WIKIPEDIA</span>
              <span className="text-[10px] text-neutral-500 block">The Free Encyclopedia • Linwize Unblocked</span>
            </div>
          </div>
        </div>

        {/* Quick Topic Search */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (searchTopic.trim()) {
              onNavigate(`https://en.wikipedia.org/wiki/${encodeURIComponent(searchTopic.trim().replace(/ /g, '_'))}`, searchTopic.trim());
              setSearchTopic('');
            }
          }}
          className="flex items-center gap-2 px-3 py-1 bg-white dark:bg-neutral-800 rounded-full border border-neutral-300 dark:border-neutral-700 max-w-xs w-full"
        >
          <Search size={13} className="text-neutral-400" />
          <input
            type="text"
            value={searchTopic}
            onChange={(e) => setSearchTopic(e.target.value)}
            placeholder="Search Wikipedia..."
            className="w-full bg-transparent text-xs outline-none"
          />
        </form>
      </div>

      {/* Reader Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-6 py-8 max-w-4xl mx-auto w-full">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 text-neutral-400 gap-3">
            <Loader2 size={32} className="animate-spin text-blue-500" />
            <span className="text-xs">Loading Wikipedia article...</span>
          </div>
        ) : (
          <div>
            {/* Article Title */}
            <div className="border-b pb-3 mb-6 border-neutral-300 dark:border-neutral-700 flex items-start justify-between">
              <div>
                <h1 className="text-3xl font-serif font-bold text-neutral-900 dark:text-neutral-100">
                  {summary?.title || title}
                </h1>
                {summary?.description && (
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 italic">
                    {summary.description}
                  </p>
                )}
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-1 border border-emerald-500/20">
                <ShieldCheck size={13} />
                <span>Unblocked View</span>
              </span>
            </div>

            {/* Lead Summary with Thumbnail Image */}
            <div className="flex flex-col md:flex-row gap-6 mb-8 items-start">
              <div className="flex-1 text-sm leading-relaxed space-y-4 font-serif text-neutral-800 dark:text-neutral-200">
                <p className="first-letter:text-4xl first-letter:font-bold first-letter:float-left first-letter:mr-2">
                  {summary?.extract || 'Loading article summary...'}
                </p>
              </div>

              {summary?.thumbnail && (
                <div className="w-full md:w-64 shrink-0 p-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-center">
                  <img
                    src={
                      isStaticHostingWithoutBackend()
                        ? summary.thumbnail.source
                        : resolveBackendUrl(encodeStealthProxyUrl(summary.thumbnail.source))
                    }
                    alt={summary.title}
                    className="w-full h-auto rounded-lg object-cover shadow-sm mb-2"
                  />
                  <span className="text-[11px] text-neutral-500 italic">
                    {summary.title}
                  </span>
                </div>
              )}
            </div>

            {/* Table of Contents Pill Quick-links */}
            {sections.length > 0 && (
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800/50 mb-8">
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-3">
                  Contents
                </h3>
                <div className="flex flex-wrap gap-2">
                  {sections.slice(0, 12).map((sec, idx) => (
                    <span
                      key={`${sec.id}-${idx}`}
                      className="px-2.5 py-1 rounded-md bg-white dark:bg-neutral-700 border border-neutral-200 dark:border-neutral-600 text-xs text-blue-600 dark:text-blue-400 font-medium"
                    >
                      {sec.line}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Formatted Article Body */}
            {articleHtml && (
              <div
                onClick={handleWikiLinkClick}
                className="prose dark:prose-invert max-w-none text-xs sm:text-sm font-serif leading-relaxed wiki-content"
                dangerouslySetInnerHTML={{ __html: articleHtml }}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};
