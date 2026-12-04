/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Star,
  GitFork,
  ExternalLink,
  ArrowLeft,
  Loader2,
  BookOpen,
  AlertCircle,
  Code2,
} from 'lucide-react';
import { parseGitHubRepoPath } from '../../../utils/githubHosting';

interface StaticGitHubViewProps {
  url: string;
  isDark?: boolean;
  onNavigate?: (url: string, title?: string) => void;
}

interface GitHubRepoSummary {
  id: number;
  full_name: string;
  description: string | null;
  stargazers_count: number;
  forks_count: number;
  language: string | null;
  html_url: string;
  homepage?: string | null;
  topics?: string[];
}

function parseInitialGitHubQuery(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return (parsed.searchParams.get('q') || '').trim();
  } catch {
    return '';
  }
}

export const StaticGitHubView: React.FC<StaticGitHubViewProps> = ({
  url,
  isDark = false,
  onNavigate,
}) => {
  const initialRepo = useMemo(() => parseGitHubRepoPath(url), [url]);
  const initialQuery = useMemo(() => parseInitialGitHubQuery(url), [url]);

  const [selectedRepo, setSelectedRepo] = useState<{ owner: string; repo: string } | null>(
    initialRepo
  );
  const [searchInput, setSearchInput] = useState<string>(initialQuery);
  const [appliedQuery, setAppliedQuery] = useState<string>(initialQuery);

  const [repos, setRepos] = useState<GitHubRepoSummary[]>([]);
  const [listLoading, setListLoading] = useState<boolean>(false);
  const [listError, setListError] = useState<string | null>(null);

  const [repoDetail, setRepoDetail] = useState<GitHubRepoSummary | null>(null);
  const [readmeText, setReadmeText] = useState<string>('');
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedRepo(initialRepo);
    if (initialQuery) {
      setSearchInput(initialQuery);
      setAppliedQuery(initialQuery);
    }
  }, [initialRepo, initialQuery]);

  // Fetch search or trending repositories via official CORS-enabled GitHub REST API
  useEffect(() => {
    if (selectedRepo) return;
    let cancelled = false;
    setListLoading(true);
    setListError(null);
    const q = appliedQuery.trim() || 'stars:>50000';
    fetch(
      `https://api.github.com/search/repositories?q=${encodeURIComponent(
        q
      )}&sort=stars&order=desc&per_page=12`
    )
      .then(async (res) => {
        if (!res.ok) throw new Error(`GitHub API ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        setRepos(Array.isArray(data?.items) ? data.items : []);
        setListLoading(false);
      })
      .catch((err: any) => {
        if (cancelled) return;
        setListError(err?.message || 'Unable to load repositories');
        setListLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedRepo, appliedQuery]);

  // Fetch individual repository metadata + README
  useEffect(() => {
    if (!selectedRepo) return;
    let cancelled = false;
    setDetailLoading(true);
    setDetailError(null);
    setRepoDetail(null);
    setReadmeText('');

    const { owner, repo } = selectedRepo;
    Promise.all([
      fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`)
        .then(async (r) => {
          if (!r.ok) throw new Error(`Repository not found (HTTP ${r.status})`);
          return (await r.json()) as GitHubRepoSummary;
        }),
      fetch(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/readme`,
        { headers: { Accept: 'application/vnd.github.raw+json' } }
      )
        .then((r) => (r.ok ? r.text() : ''))
        .catch(() => ''),
    ])
      .then(([meta, readme]) => {
        if (cancelled) return;
        setRepoDetail(meta);
        setReadmeText(readme.slice(0, 40000));
        setDetailLoading(false);
      })
      .catch((err: any) => {
        if (cancelled) return;
        setDetailError(err?.message || 'Could not load repository');
        setDetailLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedRepo]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = searchInput.trim();
    const slashMatch = raw.match(/^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)$/);
    if (slashMatch) {
      setSelectedRepo({ owner: slashMatch[1], repo: slashMatch[2] });
      return;
    }
    setSelectedRepo(null);
    setAppliedQuery(raw);
  };

  const openExternalUrl = selectedRepo
    ? `https://github.com/${selectedRepo.owner}/${selectedRepo.repo}`
    : appliedQuery
    ? `https://github.com/search?q=${encodeURIComponent(appliedQuery)}`
    : 'https://github.com';

  return (
    <div
      data-testid="static-github-view"
      className={`flex flex-col h-full w-full overflow-hidden font-sans select-text ${
        isDark ? 'bg-[#0d1117] text-[#e6edf3]' : 'bg-[#f6f8fa] text-[#1f2328]'
      }`}
    >
      {/* GitHub Top Bar */}
      <header className="px-4 py-2.5 bg-[#24292f] text-white border-b border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={() => {
            setSelectedRepo(null);
            setAppliedQuery('');
            setSearchInput('');
          }}
          className="flex items-center gap-2 font-semibold text-[15px] cursor-pointer"
        >
          <Code2 size={18} />
          <span>GitHub</span>
        </button>

        <form onSubmit={handleSearchSubmit} className="flex-1 max-w-md min-w-[180px] flex items-center gap-1.5">
          <div className="flex items-center flex-1 rounded-md bg-white/10 border border-white/20 px-2.5 h-8 focus-within:border-[#58a6ff]">
            <Search size={13} className="text-white/60 mr-2 shrink-0" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search repos or type owner/repo..."
              aria-label="Search GitHub repositories"
              className="flex-1 bg-transparent text-[12.5px] text-white placeholder:text-white/55 outline-none"
            />
          </div>
          <button
            type="submit"
            className="h-8 px-3 rounded-md bg-[#238636] hover:bg-[#2ea043] text-white text-[12px] font-medium cursor-pointer transition"
          >
            Search
          </button>
        </form>

        <a
          href={openExternalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/20 hover:bg-white/10 text-[12px] font-medium transition"
        >
          <ExternalLink size={12} />
          <span>Open on GitHub</span>
        </a>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-4xl mx-auto flex flex-col gap-4">
          {selectedRepo ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedRepo(null)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-[12px] font-medium cursor-pointer transition ${
                    isDark
                      ? 'bg-[#161b22] border-white/15 hover:bg-white/10'
                      : 'bg-white border-black/15 hover:bg-black/[0.04]'
                  }`}
                >
                  <ArrowLeft size={13} />
                  <span>Back to Explore</span>
                </button>
              </div>

              {detailLoading ? (
                <div className="py-16 flex flex-col items-center justify-center gap-2 opacity-75">
                  <Loader2 size={22} className="animate-spin text-[#1f883d]" />
                  <span className="text-[13px]">
                    Loading {selectedRepo.owner}/{selectedRepo.repo}...
                  </span>
                </div>
              ) : detailError ? (
                <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-[13px] flex items-center gap-2 text-red-600 dark:text-red-300">
                  <AlertCircle size={16} />
                  <span>{detailError}</span>
                </div>
              ) : repoDetail ? (
                <>
                  <div
                    className={`rounded-xl border p-5 flex flex-col gap-3 ${
                      isDark ? 'bg-[#161b22] border-white/10' : 'bg-white border-black/10'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h1 className="text-[20px] font-bold text-[#0969da] dark:text-[#58a6ff]">
                          {repoDetail.full_name}
                        </h1>
                        {repoDetail.description && (
                          <p className="text-[13.5px] opacity-80 mt-1">{repoDetail.description}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-[12.5px]">
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Star size={14} className="text-amber-500" />
                          {repoDetail.stargazers_count.toLocaleString()}
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium">
                          <GitFork size={14} className="opacity-70" />
                          {repoDetail.forks_count.toLocaleString()}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[12px]">
                      {repoDetail.language && (
                        <span
                          className={`px-2.5 py-0.5 rounded-full border ${
                            isDark ? 'border-white/15 bg-white/5' : 'border-black/10 bg-black/[0.04]'
                          }`}
                        >
                          {repoDetail.language}
                        </span>
                      )}
                      {repoDetail.homepage && onNavigate && (
                        <button
                          type="button"
                          onClick={() => onNavigate(repoDetail.homepage!)}
                          className="text-[#0969da] dark:text-[#58a6ff] hover:underline cursor-pointer"
                        >
                          {repoDetail.homepage}
                        </button>
                      )}
                    </div>
                  </div>

                  {readmeText && (
                    <div
                      className={`rounded-xl border overflow-hidden ${
                        isDark ? 'bg-[#161b22] border-white/10' : 'bg-white border-black/10'
                      }`}
                    >
                      <div
                        className={`px-4 py-2 border-b text-[12px] font-semibold flex items-center gap-2 ${
                          isDark ? 'border-white/10 bg-white/[0.03]' : 'border-black/10 bg-[#f6f8fa]'
                        }`}
                      >
                        <BookOpen size={13} />
                        <span>README.md</span>
                      </div>
                      <pre className="p-4 text-[12.5px] leading-relaxed whitespace-pre-wrap font-mono overflow-x-auto">
                        {readmeText}
                      </pre>
                    </div>
                  )}
                </>
              ) : null}
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h1 className="text-[18px] font-bold">
                  {appliedQuery
                    ? `Search results for "${appliedQuery}"`
                    : 'Popular Repositories on GitHub'}
                </h1>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('chrome://settings/proxy', 'Settings')}
                    className="text-[12px] text-[#0969da] dark:text-[#58a6ff] hover:underline cursor-pointer"
                  >
                    Connect full backend
                  </button>
                )}
              </div>

              {listLoading ? (
                <div className="py-16 flex flex-col items-center justify-center gap-2 opacity-75">
                  <Loader2 size={22} className="animate-spin text-[#1f883d]" />
                  <span className="text-[13px]">Loading repositories from GitHub...</span>
                </div>
              ) : listError ? (
                <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-[13px] flex items-center justify-between gap-3">
                  <span>{listError}</span>
                  <a
                    href={openExternalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1 rounded-md bg-[#238636] text-white text-[12px] font-medium"
                  >
                    Open GitHub
                  </a>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {repos.map((repo) => {
                    const [owner, name] = repo.full_name.split('/');
                    return (
                      <button
                        key={repo.id}
                        type="button"
                        onClick={() => owner && name && setSelectedRepo({ owner, repo: name })}
                        className={`p-4 rounded-xl border text-left flex flex-col justify-between gap-3 transition cursor-pointer ${
                          isDark
                            ? 'bg-[#161b22] border-white/10 hover:border-[#58a6ff]/60'
                            : 'bg-white border-black/10 hover:border-[#0969da]/50 shadow-2xs'
                        }`}
                      >
                        <div className="flex flex-col gap-1">
                          <span className="text-[14px] font-semibold text-[#0969da] dark:text-[#58a6ff] truncate">
                            {repo.full_name}
                          </span>
                          <p className="text-[12.5px] opacity-75 line-clamp-2 leading-relaxed">
                            {repo.description || 'No description provided.'}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 text-[11.5px] opacity-75">
                          {repo.language && <span>{repo.language}</span>}
                          <span className="inline-flex items-center gap-1">
                            <Star size={12} className="text-amber-500" />
                            {repo.stargazers_count.toLocaleString()}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <GitFork size={12} />
                            {repo.forks_count.toLocaleString()}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
