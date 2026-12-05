/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Code2,
  FolderOpen,
  Youtube,
  Play,
  RotateCcw,
  Download,
  ExternalLink,
  FileText,
  Film,
  Music,
  Image as ImageIcon,
  FileCode,
  X,
  CheckCircle2,
  Globe,
} from 'lucide-react';
import {
  ZERO_BACKEND_WEB_APPS,
  PLAYGROUND_STARTER_TEMPLATES,
  classifyLocalPreviewFile,
  parseYouTubeEmbedInput,
  buildPlaygroundSrcDoc,
  type ZeroBackendAppCategory,
  type LocalPreviewKind,
} from '../../../utils/serverlessChromeApps';
import {
  OfflineImageStudio,
  OfflineDevCryptoToolkit,
  OfflineMarkdownStudio,
} from './OfflineBrowserTools';

interface LocalOpenedFile {
  name: string;
  sizeBytes: number;
  kind: LocalPreviewKind;
  objectUrl?: string;
  textContent?: string;
}

export const ZeroBackendAppsHub: React.FC<{
  isDark: boolean;
  onNavigate: (url: string, title?: string) => void;
}> = ({ isDark, onNavigate }) => {
  const [studioTab, setStudioTab] = useState<'apps' | 'images' | 'dev' | 'markdown'>('apps');
  const [category, setCategory] = useState<'all' | ZeroBackendAppCategory>('all');
  const [ytInput, setYtInput] = useState('');
  const [ytEmbed, setYtEmbed] = useState<{ videoId: string; embedUrl: string } | null>(null);
  const [ytError, setYtError] = useState<string | null>(null);
  const [localFile, setLocalFile] = useState<LocalOpenedFile | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (localFile?.objectUrl) {
        URL.revokeObjectURL(localFile.objectUrl);
      }
    };
  }, [localFile?.objectUrl]);

  const filteredApps =
    category === 'all'
      ? ZERO_BACKEND_WEB_APPS
      : ZERO_BACKEND_WEB_APPS.filter((a) => a.category === category);

  const handleOpenLocalFile = (file: File | undefined) => {
    if (!file) return;
    setFileError(null);
    const kind = classifyLocalPreviewFile(file.name, file.type);
    if (kind === 'unsupported') {
      setFileError(`"${file.name}" cannot be previewed directly. Try PDF, PNG/JPG, MP4, MP3, HTML, Markdown, or TXT.`);
      return;
    }
    if (localFile?.objectUrl) {
      URL.revokeObjectURL(localFile.objectUrl);
    }
    if (kind === 'text' || kind === 'html') {
      const reader = new FileReader();
      reader.onload = () => {
        setLocalFile({
          name: file.name,
          sizeBytes: file.size,
          kind,
          textContent: String(reader.result || '').slice(0, 200_000),
        });
      };
      reader.readAsText(file);
    } else {
      const objectUrl = URL.createObjectURL(file);
      setLocalFile({
        name: file.name,
        sizeBytes: file.size,
        kind,
        objectUrl,
      });
    }
  };

  const handleYouTubeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseYouTubeEmbedInput(ytInput);
    if (!parsed) {
      setYtError('Paste a valid youtube.com/watch?v=..., youtu.be/..., Shorts URL, or 11-character video ID.');
      return;
    }
    setYtError(null);
    setYtEmbed(parsed);
  };

  const cardSurface = isDark
    ? 'bg-[#292a2d] border-white/10 text-neutral-100'
    : 'bg-white border-black/[0.08] text-neutral-900';

  return (
    <div
      data-testid="chrome-serverless-hub"
      className={`flex-1 h-full overflow-y-auto p-6 sm:p-8 select-text ${
        isDark ? 'bg-[#202124] text-neutral-100' : 'bg-[#f8f9fa] text-neutral-900'
      }`}
    >
      <div className="max-w-5xl mx-auto flex flex-col gap-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#1a73e8] text-white flex items-center justify-center shadow-sm shrink-0">
              <Sparkles size={20} />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight">
                Zero-Backend Chrome Tools &amp; Web Apps
              </h1>
              <p className="text-xs opacity-75 mt-0.5">
                Everything on this page runs 100% free in your browser — no companion backend server required.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="serverless-open-playground-btn"
              onClick={() => onNavigate('chrome://playground', 'Live Web Playground')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-medium shadow-xs cursor-pointer transition"
            >
              <Code2 size={14} />
              <span>Open Live Code Playground</span>
            </button>
          </div>
        </div>

        {/* Zero-Backend Studio Mode Switcher */}
        <div
          role="tablist"
          aria-label="Zero-backend browser tools"
          className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl border self-start ${cardSurface}`}
        >
          {(
            [
              { id: 'apps', label: 'Apps, YouTube & Files' },
              { id: 'images', label: 'Image Compressor & Converter' },
              { id: 'dev', label: 'JSON, Base64 & Crypto' },
              { id: 'markdown', label: 'Offline Markdown Notes' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={studioTab === t.id}
              data-testid={`serverless-studio-tab-${t.id}`}
              onClick={() => setStudioTab(t.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition ${
                studioTab === t.id
                  ? 'bg-[#1a73e8] text-white shadow-2xs'
                  : 'hover:bg-black/5 dark:hover:bg-white/10 opacity-80'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {studioTab === 'images' && <OfflineImageStudio isDark={isDark} />}
        {studioTab === 'dev' && <OfflineDevCryptoToolkit isDark={isDark} />}
        {studioTab === 'markdown' && <OfflineMarkdownStudio isDark={isDark} />}

        {studioTab === 'apps' && (
        <>
        {/* Two-column Zero-Backend Utility Deck: Direct YouTube Embedder + Local File Viewer */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Direct Official YouTube Embed Player */}
          <div className={`rounded-2xl border p-4 flex flex-col gap-3 shadow-2xs ${cardSurface}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Youtube size={16} className="text-red-500 shrink-0" />
                <h2 className="text-sm font-semibold">Direct YouTube Player (No Backend)</h2>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 font-medium">
                Official Embed
              </span>
            </div>
            <p className="text-xs opacity-75">
              Even on static hosting with no backend server, paste any YouTube video link or 11-character ID to play it directly inside Chrome:
            </p>
            <form onSubmit={handleYouTubeSubmit} className="flex items-center gap-2">
              <input
                type="text"
                data-testid="serverless-yt-input"
                value={ytInput}
                onChange={(e) => setYtInput(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=... or video ID"
                className={`flex-1 h-9 px-3 rounded-xl border text-xs outline-none ${
                  isDark
                    ? 'bg-[#202124] border-white/15 focus:border-[#8ab4f8]'
                    : 'bg-[#f8f9fa] border-black/15 focus:border-[#1a73e8]'
                }`}
              />
              <button
                type="submit"
                data-testid="serverless-yt-play-btn"
                className="h-9 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition"
              >
                <Play size={12} />
                <span>Watch</span>
              </button>
            </form>
            {ytError && <p className="text-[11px] text-red-500">{ytError}</p>}
            {ytEmbed && (
              <div className="rounded-xl overflow-hidden border border-black/10 dark:border-white/10 bg-black aspect-video relative">
                <iframe
                  src={ytEmbed.embedUrl}
                  title="Official YouTube Video Player"
                  className="w-full h-full border-0"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  allowFullScreen
                />
              </div>
            )}
          </div>

          {/* Local File Viewer (PDF, Video, Audio, Images, HTML, Markdown, TXT) */}
          <div className={`rounded-2xl border p-4 flex flex-col gap-3 shadow-2xs ${cardSurface}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FolderOpen size={16} className="text-[#1a73e8] shrink-0" />
                <h2 className="text-sm font-semibold">Local File Viewer (100% Offline)</h2>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#1a73e8]/12 text-[#1a73e8] dark:text-[#8ab4f8] font-medium">
                PDF · Media · Code
              </span>
            </div>
            <p className="text-xs opacity-75">
              Open files from your computer directly inside Chrome (PDFs, images, MP4/WebM videos, MP3 audio, HTML, Markdown, or text) — files never leave your device.
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.mp4,.webm,.mp3,.wav,.txt,.md,.json,.html,.htm,.css,.js,.ts"
                onChange={(e) => handleOpenLocalFile(e.target.files?.[0])}
              />
              <button
                type="button"
                data-testid="serverless-local-file-btn"
                onClick={() => fileInputRef.current?.click()}
                className="h-9 px-4 rounded-xl bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <FolderOpen size={13} />
                <span>Choose Local File to Open</span>
              </button>
              {localFile && (
                <button
                  type="button"
                  onClick={() => setLocalFile(null)}
                  className="h-9 px-3 rounded-xl border border-black/15 dark:border-white/15 text-xs hover:bg-black/5 dark:hover:bg-white/10 inline-flex items-center gap-1 cursor-pointer"
                >
                  <X size={12} />
                  <span>Close Preview</span>
                </button>
              )}
            </div>
            {fileError && <p className="text-[11px] text-red-500">{fileError}</p>}

            {localFile && (
              <div
                data-testid="serverless-local-file-preview"
                className="rounded-xl border border-black/10 dark:border-white/10 overflow-hidden bg-black/[0.03] dark:bg-black/30"
              >
                <div className="px-3 py-1.5 text-[11px] font-medium border-b border-black/10 dark:border-white/10 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 truncate">
                    {localFile.kind === 'image' && <ImageIcon size={12} />}
                    {localFile.kind === 'video' && <Film size={12} />}
                    {localFile.kind === 'audio' && <Music size={12} />}
                    {localFile.kind === 'html' && <FileCode size={12} />}
                    {(localFile.kind === 'text' || localFile.kind === 'pdf') && <FileText size={12} />}
                    <span className="truncate">{localFile.name}</span>
                  </span>
                  <span className="opacity-65 shrink-0">
                    {Math.max(1, Math.round(localFile.sizeBytes / 1024))} KB
                  </span>
                </div>
                {localFile.kind === 'image' && localFile.objectUrl && (
                  <img
                    src={localFile.objectUrl}
                    alt={localFile.name}
                    className="max-h-64 w-full object-contain bg-black/5"
                  />
                )}
                {localFile.kind === 'video' && localFile.objectUrl && (
                  <video src={localFile.objectUrl} controls className="w-full max-h-64 bg-black" />
                )}
                {localFile.kind === 'audio' && localFile.objectUrl && (
                  <div className="p-4">
                    <audio src={localFile.objectUrl} controls className="w-full" />
                  </div>
                )}
                {localFile.kind === 'pdf' && localFile.objectUrl && (
                  <iframe
                    src={localFile.objectUrl}
                    title={localFile.name}
                    className="w-full h-72 border-0 bg-white"
                  />
                )}
                {localFile.kind === 'html' && (
                  <iframe
                    srcDoc={localFile.textContent || ''}
                    sandbox="allow-scripts"
                    title={localFile.name}
                    className="w-full h-64 border-0 bg-white"
                  />
                )}
                {localFile.kind === 'text' && (
                  <pre className="p-3 text-[11px] font-mono max-h-64 overflow-auto whitespace-pre-wrap">
                    {localFile.textContent}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Real Embeddable Web Apps Catalog */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe size={15} className="text-[#1a73e8]" />
              <h2 className="text-sm font-semibold">Real Web Apps That Work Directly Without Any Backend</h2>
            </div>
            <div className="flex items-center gap-1 rounded-full p-0.5 bg-black/[0.05] dark:bg-white/[0.07]">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'creative', label: 'Creative' },
                  { id: 'dev', label: 'Code & Dev' },
                  { id: 'tools', label: 'Math & Maps' },
                  { id: 'knowledge', label: 'Knowledge' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-medium cursor-pointer transition ${
                    category === tab.id
                      ? 'bg-[#1a73e8] text-white'
                      : 'hover:bg-black/5 dark:hover:bg-white/10 opacity-80'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {filteredApps.map((app) => (
              <button
                key={app.id}
                type="button"
                data-testid={`serverless-app-${app.id}`}
                onClick={() => onNavigate(app.url, app.name)}
                className={`p-4 rounded-2xl border text-left flex flex-col gap-2 hover:shadow-md transition cursor-pointer group ${cardSurface}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="w-8 h-8 rounded-xl text-white flex items-center justify-center text-xs font-bold shrink-0"
                    style={{ backgroundColor: app.accentHex }}
                  >
                    {app.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-black/[0.06] dark:bg-white/[0.1] opacity-80">
                    {app.badge}
                  </span>
                </div>
                <div className="text-xs font-semibold group-hover:text-[#1a73e8] dark:group-hover:text-[#8ab4f8] transition">
                  {app.name}
                </div>
                <p className="text-[11px] opacity-70 leading-relaxed flex-1">{app.description}</p>
                <div className="text-[11px] font-medium text-[#1a73e8] dark:text-[#8ab4f8] flex items-center gap-1 pt-1">
                  <span>Launch in Chrome</span>
                  <ExternalLink size={11} />
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Built-in Free Capabilities Summary */}
        <div className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${cardSurface}`}>
          <div className="flex items-center gap-2 text-xs">
            <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
            <span>
              <strong>All Chrome tools are 100% free:</strong> Vertical Tabs, Unlimited Workspaces, Page Notes, Video Speed (0.5x–3x), Cinema Dimmer, Dark Reader, DevTools, Image Converter, Crypto Tools, Markdown Studio, and Local File Viewer.
            </span>
          </div>
        </div>
        </>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// Built-In Offline HTML / CSS / JS Live Code Playground (chrome://playground)
// ============================================================================

export const ChromeLivePlayground: React.FC<{
  isDark: boolean;
  onSaveDownload?: (fileName: string, content: string) => void;
}> = ({ isDark, onSaveDownload }) => {
  const [templateId, setTemplateId] = useState(PLAYGROUND_STARTER_TEMPLATES[0].id);
  const [activeTab, setActiveTab] = useState<'html' | 'css' | 'js'>('html');
  const [html, setHtml] = useState(PLAYGROUND_STARTER_TEMPLATES[0].html);
  const [css, setCss] = useState(PLAYGROUND_STARTER_TEMPLATES[0].css);
  const [js, setJs] = useState(PLAYGROUND_STARTER_TEMPLATES[0].js);
  const [runCounter, setRunCounter] = useState(0);
  const [exportToast, setExportToast] = useState(false);

  const srcDoc = buildPlaygroundSrcDoc(html, css, js);

  const loadTemplate = (id: string) => {
    const found = PLAYGROUND_STARTER_TEMPLATES.find((t) => t.id === id);
    if (!found) return;
    setTemplateId(found.id);
    setHtml(found.html);
    setCss(found.css);
    setJs(found.js);
    setRunCounter((c) => c + 1);
  };

  const handleExportHtml = () => {
    const fileName = `playground_${templateId}.html`;
    if (onSaveDownload) {
      onSaveDownload(fileName, srcDoc);
    } else {
      const blob = new Blob([srcDoc], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    setExportToast(true);
    window.setTimeout(() => setExportToast(false), 1800);
  };

  return (
    <div
      data-testid="chrome-live-playground"
      className={`flex-1 h-full flex flex-col overflow-hidden ${
        isDark ? 'bg-[#1e1f22] text-neutral-100' : 'bg-[#f8f9fa] text-neutral-900'
      }`}
    >
      {/* Playground Toolbar */}
      <div
        className={`px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0 ${
          isDark ? 'bg-[#292a2d] border-white/10' : 'bg-white border-black/[0.08]'
        }`}
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Code2 size={15} className="text-[#1a73e8]" />
            <span>Chrome Live Playground</span>
          </div>
          <select
            aria-label="Choose starter template"
            value={templateId}
            onChange={(e) => loadTemplate(e.target.value)}
            className={`px-2.5 py-1 rounded-lg border text-xs outline-none ${
              isDark
                ? 'bg-[#202124] border-white/15 text-neutral-100'
                : 'bg-[#f8f9fa] border-black/15 text-neutral-800'
            }`}
          >
            {PLAYGROUND_STARTER_TEMPLATES.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                Template: {tpl.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRunCounter((c) => c + 1)}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-medium cursor-pointer"
          >
            <Play size={11} />
            <span>Run</span>
          </button>
          <button
            type="button"
            onClick={() => loadTemplate(templateId)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-black/15 dark:border-white/15 text-xs hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <RotateCcw size={11} />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={handleExportHtml}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-black/15 dark:border-white/15 text-xs hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <Download size={11} />
            <span>{exportToast ? 'Saved!' : 'Export HTML'}</span>
          </button>
        </div>
      </div>

      {/* Split Code Editor & Sandboxed Live Preview */}
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2">
        <div
          className={`flex flex-col min-h-0 border-b md:border-b-0 md:border-r ${
            isDark ? 'border-white/10 bg-[#18191c]' : 'border-black/[0.08] bg-[#ffffff]'
          }`}
        >
          <div className="flex items-center gap-1 px-3 pt-2 border-b border-black/[0.06] dark:border-white/[0.08]">
            {(['html', 'css', 'js'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1.5 text-xs font-mono font-medium border-b-2 transition cursor-pointer ${
                  activeTab === tab
                    ? 'border-[#1a73e8] text-[#1a73e8] dark:text-[#8ab4f8]'
                    : 'border-transparent opacity-65 hover:opacity-100'
                }`}
              >
                {tab === 'html' ? 'index.html' : tab === 'css' ? 'styles.css' : 'script.js'}
              </button>
            ))}
          </div>
          <textarea
            aria-label={`Edit ${activeTab.toUpperCase()} code`}
            spellCheck={false}
            value={activeTab === 'html' ? html : activeTab === 'css' ? css : js}
            onChange={(e) => {
              if (activeTab === 'html') setHtml(e.target.value);
              else if (activeTab === 'css') setCss(e.target.value);
              else setJs(e.target.value);
            }}
            className={`flex-1 w-full p-4 font-mono text-xs leading-relaxed resize-none outline-none ${
              isDark ? 'bg-[#18191c] text-neutral-100' : 'bg-white text-neutral-900'
            }`}
          />
        </div>

        <div className="flex flex-col min-h-0 bg-white">
          <div className="px-3 py-1.5 text-[11px] font-medium bg-[#f1f3f4] text-neutral-600 border-b border-black/[0.08] flex items-center justify-between">
            <span>Live Sandboxed Preview (Zero Backend)</span>
            <span className="text-[10px] opacity-75">sandbox=&quot;allow-scripts&quot;</span>
          </div>
          <iframe
            key={runCounter}
            data-testid="chrome-playground-preview-iframe"
            title="Live HTML Playground Preview"
            srcDoc={srcDoc}
            sandbox="allow-scripts"
            className="flex-1 w-full border-0 bg-white"
          />
        </div>
      </div>
    </div>
  );
};
