/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Search,
  MessageSquare,
  ArrowUp,
  ExternalLink,
  Loader2,
  X,
} from 'lucide-react';
import {
  fetchServerlessHackerNews,
  fetchServerlessHNComments,
  type ServerlessHNStory,
  type ServerlessHNComment,
} from '../../../utils/serverlessWeb';

interface StaticHackerNewsViewProps {
  url: string;
  isDark?: boolean;
  onNavigate: (url: string, title?: string) => void;
}

type HNFeed = 'top' | 'new' | 'ask' | 'show';

export const StaticHackerNewsView: React.FC<StaticHackerNewsViewProps> = ({
  url,
  isDark = false,
  onNavigate,
}) => {
  const [feed, setFeed] = useState<HNFeed>('top');
  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [stories, setStories] = useState<ServerlessHNStory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedStory, setSelectedStory] = useState<ServerlessHNStory | null>(null);
  const [comments, setComments] = useState<ServerlessHNComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchServerlessHackerNews(feed, appliedQuery)
      .then((list) => {
        if (!cancelled) {
          setStories(list);
          setLoading(false);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setError(err?.message || 'Unable to load Hacker News');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [feed, appliedQuery, url]);

  const openComments = (story: ServerlessHNStory) => {
    setSelectedStory(story);
    setComments([]);
    setCommentsLoading(true);
    fetchServerlessHNComments(story.id)
      .then((list) => {
        setComments(list);
        setCommentsLoading(false);
      })
      .catch(() => setCommentsLoading(false));
  };

  return (
    <div
      data-testid="serverless-hn-view"
      className={`flex-1 w-full h-full flex flex-col overflow-hidden select-text ${
        isDark ? 'bg-[#18191a] text-[#e8eaed]' : 'bg-[#f6f6ef] text-[#111]'
      }`}
    >
      {/* Classic Hacker News Orange Bar */}
      <header className="px-4 py-2 bg-[#ff6600] text-black flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setFeed('top');
              setSearchInput('');
              setAppliedQuery('');
              setSelectedStory(null);
            }}
            className="flex items-center gap-1.5 font-bold text-[14px] cursor-pointer"
          >
            <span className="w-5 h-5 border border-white text-white flex items-center justify-center text-[12px] leading-none">
              Y
            </span>
            <span>Hacker News</span>
          </button>

          <nav className="flex items-center gap-2 text-[12.5px]">
            {(
              [
                ['top', 'top'],
                ['new', 'new'],
                ['ask', 'ask'],
                ['show', 'show'],
              ] as Array<[HNFeed, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setFeed(id);
                  setAppliedQuery('');
                  setSelectedStory(null);
                }}
                className={`px-2 py-0.5 rounded cursor-pointer transition ${
                  feed === id && !appliedQuery
                    ? 'bg-black/15 font-semibold'
                    : 'hover:bg-black/10'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setAppliedQuery(searchInput.trim());
            setSelectedStory(null);
          }}
          className="flex items-center gap-1.5"
        >
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-black/60" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search HN…"
              aria-label="Search Hacker News"
              className="pl-7 pr-2.5 py-1 rounded bg-white/95 text-black text-[12px] outline-none w-44"
            />
          </div>
        </form>
      </header>

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          {loading ? (
            <div className="h-48 flex items-center justify-center gap-2 text-[13px] opacity-70">
              <Loader2 size={18} className="animate-spin text-[#ff6600]" />
              <span>Loading Hacker News…</span>
            </div>
          ) : error ? (
            <div className="p-4 text-[13px] text-red-500">{error}</div>
          ) : (
            <ol className="max-w-4xl mx-auto flex flex-col divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {stories.map((story, idx) => (
                <li key={story.id} className="py-2.5 flex items-start gap-2.5">
                  <span className="text-[12px] opacity-55 w-6 text-right shrink-0 pt-0.5">
                    {idx + 1}.
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <button
                        type="button"
                        onClick={() => onNavigate(story.url, story.title)}
                        className="text-left text-[13.5px] font-medium hover:underline cursor-pointer"
                      >
                        {story.title}
                      </button>
                      <span className="text-[11.5px] opacity-60">({story.displayHost})</span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] opacity-65">
                      <span className="inline-flex items-center gap-0.5">
                        <ArrowUp size={11} />
                        {story.points} points
                      </span>
                      <span>by {story.author}</span>
                      {story.createdAt && <span>{story.createdAt}</span>}
                      <button
                        type="button"
                        onClick={() => openComments(story)}
                        className="inline-flex items-center gap-1 hover:underline cursor-pointer text-[#ff6600]"
                      >
                        <MessageSquare size={11} />
                        <span>{story.numComments} comments</span>
                      </button>
                      <a
                        href={story.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 hover:underline"
                      >
                        <ExternalLink size={10} />
                        <span>tab</span>
                      </a>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* Inline Comments Drawer */}
        {selectedStory && (
          <aside
            className={`w-full max-w-md border-l flex flex-col overflow-hidden shrink-0 ${
              isDark ? 'bg-[#202124] border-white/[0.1]' : 'bg-white border-black/[0.1]'
            }`}
          >
            <div className="px-4 py-3 border-b border-inherit flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-[13.5px] font-semibold leading-snug">{selectedStory.title}</h2>
                <p className="text-[11.5px] opacity-65 mt-0.5">
                  {selectedStory.points} points • by {selectedStory.author}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStory(null)}
                aria-label="Close comments"
                className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
              {selectedStory.storyText && (
                <div className="p-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] text-[12.5px] leading-relaxed">
                  {selectedStory.storyText}
                </div>
              )}
              {commentsLoading ? (
                <div className="py-10 flex items-center justify-center gap-2 text-[12.5px] opacity-70">
                  <Loader2 size={16} className="animate-spin text-[#ff6600]" />
                  <span>Loading comments…</span>
                </div>
              ) : comments.length === 0 ? (
                <p className="text-[12.5px] opacity-65">No comments yet.</p>
              ) : (
                comments.map((c) => (
                  <div
                    key={c.id}
                    className="pb-3 border-b border-black/[0.06] dark:border-white/[0.08] last:border-none"
                  >
                    <div className="text-[11.5px] font-semibold text-[#ff6600]">
                      {c.author} <span className="opacity-60 font-normal">• {c.createdAt}</span>
                    </div>
                    <p className="text-[12.5px] leading-relaxed mt-1 whitespace-pre-line">
                      {c.text}
                    </p>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
