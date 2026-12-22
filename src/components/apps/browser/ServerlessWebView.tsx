/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Globe,
  ExternalLink,
  Archive,
  RotateCw,
  Loader2,
  Search,
  Zap,
  Settings,
  ArrowUpRight,
} from 'lucide-react';
import {
  canUseProxyBackend,
  clearManualDirectMode,
  resolveFaviconUrl,
  toStealthFaviconUrl,
} from '../../../utils/githubHosting';
import {
  fetchServerlessWebPage,
  type ServerlessInlineToken,
  type ServerlessWebPage,
} from '../../../utils/serverlessWeb';

interface ServerlessWebViewProps {
  url: string;
  title?: string;
  isDark?: boolean;
  onNavigate: (url: string, title?: string) => void;
  onTitleChange?: (title: string) => void;
  onTryDirectFrame: () => void;
  onOpenArchive: () => void;
}

export const ServerlessWebView: React.FC<ServerlessWebViewProps> = ({
  url,
  title,
  isDark = false,
  onNavigate,
  onTitleChange,
  onTryDirectFrame,
  onOpenArchive,
}) => {
  const [page, setPage] = useState<ServerlessWebPage | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [reloadTick, setReloadTick] = useState<number>(0);

  let domain = 'web';
  try {
    domain = new URL(url).hostname.replace(/^www\./, '');
  } catch {
    domain = url;
  }

  const hasConfiguredBackend = canUseProxyBackend();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchServerlessWebPage(url)
      .then((result) => {
        if (cancelled) return;
        setPage(result);
        setLoading(false);
        if (result.title && result.title !== domain) {
          onTitleChange?.(result.title);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [url, reloadTick]);

  const renderTokens = (tokens: ServerlessInlineToken[]) =>
    tokens.map((tok, i) => {
      if (tok.type === 'link') {
        return (
          <button
            key={i}
            type="button"
            onClick={() => onNavigate(tok.url, tok.label)}
            className="text-[#1a73e8] dark:text-[#8ab4f8] hover:underline inline text-left cursor-pointer font-medium"
          >
            {tok.label}
          </button>
        );
      }
      if (tok.type === 'code') {
        return (
          <code
            key={i}
            className="px-1.5 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.1] font-mono text-[0.9em]"
          >
            {tok.text}
          </code>
        );
      }
      if (tok.type === 'strong') {
        return (
          <strong key={i} className="font-semibold">
            {tok.text}
          </strong>
        );
      }
      return <React.Fragment key={i}>{tok.text}</React.Fragment>;
    });

  return (
    <div
      data-testid="serverless-web-view"
      className={`flex-1 w-full h-full flex flex-col overflow-hidden select-text ${
        isDark ? 'bg-[#18191a] text-[#e8eaed]' : 'bg-[#f8f9fa] text-[#202124]'
      }`}
    >
      {/* Compact Serverless Mode Toolbar */}
      <div
        className={`px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-[11.5px] shrink-0 ${
          isDark
            ? 'bg-[#242528] border-white/[0.08] text-[#bdc1c6]'
            : 'bg-white border-black/[0.08] text-[#3c4043]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <img
            src={toStealthFaviconUrl(resolveFaviconUrl(domain))}
            alt=""
            className="w-4 h-4 rounded-xs object-contain shrink-0"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
          <span className="font-semibold truncate text-[#202124] dark:text-white">{domain}</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium shrink-0 ${
              isDark
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            }`}
          >
            {page?.provider === 'server' ? 'Live Reader' : 'Serverless Live View'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setReloadTick((t) => t + 1)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.1] cursor-pointer transition"
          >
            <RotateCw size={11} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={onOpenArchive}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.1] cursor-pointer transition"
          >
            <Archive size={11} />
            <span>Wayback</span>
          </button>
          <button
            type="button"
            onClick={onTryDirectFrame}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.1] cursor-pointer transition"
          >
            <Globe size={11} />
            <span>Direct Frame</span>
          </button>
          {hasConfiguredBackend && (
            <button
              type="button"
              onClick={() => clearManualDirectMode()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1a73e8]/12 text-[#1a73e8] dark:text-[#8ab4f8] hover:bg-[#1a73e8]/20 font-medium cursor-pointer transition"
            >
              <Zap size={11} />
              <span>Reconnect Proxy</span>
            </button>
          )}
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1a73e8] hover:bg-[#1765cc] text-white font-medium transition"
          >
            <ExternalLink size={11} />
            <span>Open Tab</span>
          </a>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {loading ? (
          <div className="max-w-3xl mx-auto py-20 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 size={24} className="animate-spin text-[#1a73e8]" />
            <div className="text-[14px] font-medium">Loading live content from {domain}…</div>
            <div className="text-[12px] opacity-65">
              Fetching directly in Serverless Mode (works even while the proxy server is offline)
            </div>
          </div>
        ) : (
          <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-4 gap-5">
            <article
              className={`lg:col-span-3 rounded-2xl border p-5 sm:p-8 shadow-xs flex flex-col gap-4 ${
                isDark ? 'bg-[#202124] border-white/[0.09]' : 'bg-white border-black/[0.08]'
              }`}
            >
              <div className="pb-4 border-b border-black/[0.08] dark:border-white/[0.08]">
                <h1 className="text-[22px] sm:text-[26px] font-bold leading-tight">
                  {page?.title || title || domain}
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] opacity-65">
                  <span className="truncate max-w-md">{page?.url || url}</span>
                  {page?.publishedTime && <span>• {page.publishedTime}</span>}
                </div>
              </div>

              <div className="flex flex-col gap-3.5 text-[14.5px] leading-relaxed">
                {(page?.blocks || []).map((block, idx) => {
                  if (block.type === 'h1') {
                    return (
                      <h2 key={idx} className="text-[20px] font-bold mt-2 leading-snug">
                        {block.text}
                      </h2>
                    );
                  }
                  if (block.type === 'h2') {
                    return (
                      <h3 key={idx} className="text-[17px] font-semibold mt-2 leading-snug">
                        {block.text}
                      </h3>
                    );
                  }
                  if (block.type === 'h3') {
                    return (
                      <h4 key={idx} className="text-[15px] font-semibold mt-1 leading-snug">
                        {block.text}
                      </h4>
                    );
                  }
                  if (block.type === 'blockquote') {
                    return (
                      <blockquote
                        key={idx}
                        className="pl-3.5 border-l-3 border-[#1a73e8] opacity-85 italic"
                      >
                        {block.text}
                      </blockquote>
                    );
                  }
                  if (block.type === 'code') {
                    return (
                      <pre
                        key={idx}
                        className="p-3 rounded-xl bg-neutral-950 text-emerald-300 font-mono text-[12px] overflow-x-auto"
                      >
                        {block.text}
                      </pre>
                    );
                  }
                  if (block.type === 'image') {
                    return (
                      <div key={idx} className="my-1">
                        {block.href ? (
                          <button
                            type="button"
                            onClick={() => onNavigate(block.href!, block.alt)}
                            className="block cursor-pointer"
                          >
                            <img
                              src={block.src}
                              alt={block.alt}
                              loading="lazy"
                              className="max-h-72 rounded-xl border border-black/[0.08] dark:border-white/[0.1] object-contain"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          </button>
                        ) : (
                          <img
                            src={block.src}
                            alt={block.alt}
                            loading="lazy"
                            className="max-h-72 rounded-xl border border-black/[0.08] dark:border-white/[0.1] object-contain"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        )}
                      </div>
                    );
                  }
                  if (block.type === 'li') {
                    return (
                      <div key={idx} className="flex items-start gap-2 pl-2">
                        <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#1a73e8] shrink-0" />
                        <div className="min-w-0 flex-1">{renderTokens(block.tokens)}</div>
                      </div>
                    );
                  }
                  if (block.type === 'p') {
                    return (
                      <p key={idx} className="leading-relaxed">
                        {renderTokens(block.tokens)}
                      </p>
                    );
                  }
                  return null;
                })}
              </div>

              {page?.waybackUrl && page.provider !== 'jina' && page.provider !== 'server' && (
                <div className="pt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onOpenArchive}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1a73e8] hover:bg-[#1765cc] text-white text-[13px] font-medium cursor-pointer transition"
                  >
                    <Archive size={14} />
                    <span>View Live Wayback Snapshot</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate(`google://search?q=${encodeURIComponent(domain)}`)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-black/[0.12] dark:border-white/[0.14] text-[12.5px] font-medium cursor-pointer"
                  >
                    <Search size={13} />
                    <span>Search {domain}</span>
                  </button>
                </div>
              )}
            </article>

            {/* Quick Links Sidebar */}
            <aside className="flex flex-col gap-3">
              {page && page.links.length > 0 && (
                <div
                  className={`rounded-2xl border p-4 flex flex-col gap-2 ${
                    isDark ? 'bg-[#202124] border-white/[0.09]' : 'bg-white border-black/[0.08]'
                  }`}
                >
                  <h2 className="text-[12px] font-semibold uppercase tracking-wider opacity-65">
                    Links on Page
                  </h2>
                  <div className="flex flex-col gap-1 max-h-96 overflow-y-auto">
                    {page.links.slice(0, 20).map((lnk, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => onNavigate(lnk.url, lnk.label)}
                        className={`px-2 py-1.5 rounded-lg text-left text-[12px] flex items-center justify-between gap-1.5 transition cursor-pointer ${
                          isDark
                            ? 'hover:bg-white/[0.08] text-[#8ab4f8]'
                            : 'hover:bg-black/[0.04] text-[#1a73e8]'
                        }`}
                      >
                        <span className="truncate">{lnk.label}</span>
                        <ArrowUpRight size={11} className="shrink-0 opacity-60" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div
                className={`rounded-2xl border p-4 flex flex-col gap-2 text-[12px] ${
                  isDark ? 'bg-[#202124] border-white/[0.09]' : 'bg-white border-black/[0.08]'
                }`}
              >
                <div className="font-semibold">Browsing Options</div>
                <button
                  type="button"
                  onClick={() => onNavigate(`google://search?q=${encodeURIComponent(domain)}`)}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer text-left"
                >
                  <Search size={13} />
                  <span>Search about {domain}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('chrome://apps', 'Zero-Backend Web Apps')}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer text-left"
                >
                  <Zap size={13} />
                  <span>Zero-Backend Web Apps</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('chrome://settings/proxy', 'Settings')}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer text-left"
                >
                  <Settings size={13} />
                  <span>Proxy Connection Settings</span>
                </button>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};
