/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Image as ImageIcon,
  Download,
  RefreshCw,
  Copy,
  Check,
  Shield,
  Braces,
  KeyRound,
  FileText,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  formatJsonText,
  encodeBase64Utf8,
  decodeBase64Utf8,
  generateSecurePassword,
  computeSha256Hex,
  calculateCompressionSavings,
  sanitizeDownloadBaseName,
  parseSafeMarkdownBlocks,
  countTextStats,
} from '../../../utils/offlineToolkit';

// ============================================================================
// 1. Offline Image Compressor & Format Converter (100% Client-Side Canvas API)
// ============================================================================

export const OfflineImageStudio: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const [sourceFile, setSourceFile] = useState<{
    name: string;
    size: number;
    url: string;
    width: number;
    height: number;
  } | null>(null);
  const [format, setFormat] = useState<'image/webp' | 'image/jpeg' | 'image/png'>('image/webp');
  const [quality, setQuality] = useState<number>(82);
  const [maxWidth, setMaxWidth] = useState<number>(1600);
  const [converted, setConverted] = useState<{
    url: string;
    size: number;
    width: number;
    height: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (sourceFile?.url) URL.revokeObjectURL(sourceFile.url);
    };
  }, [sourceFile?.url]);

  useEffect(() => {
    return () => {
      if (converted?.url) URL.revokeObjectURL(converted.url);
    };
  }, [converted?.url]);

  const handleSelectImage = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file (PNG, JPG, WebP, or GIF).');
      return;
    }
    if (sourceFile?.url) URL.revokeObjectURL(sourceFile.url);
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setSourceFile({
        name: file.name,
        size: file.size,
        url: objectUrl,
        width: img.naturalWidth,
        height: img.naturalHeight,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setError('Could not decode that image file.');
    };
    img.src = objectUrl;
  };

  useEffect(() => {
    if (!sourceFile) return;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const scale = sourceFile.width > maxWidth ? maxWidth / sourceFile.width : 1;
      const targetW = Math.max(1, Math.round(sourceFile.width * scale));
      const targetH = Math.max(1, Math.round(sourceFile.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      if (format === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      canvas.toBlob(
        (blob) => {
          if (cancelled || !blob) return;
          const nextUrl = URL.createObjectURL(blob);
          setConverted((prev) => {
            if (prev?.url) URL.revokeObjectURL(prev.url);
            return { url: nextUrl, size: blob.size, width: targetW, height: targetH };
          });
        },
        format,
        format === 'image/png' ? undefined : quality / 100
      );
    };
    img.src = sourceFile.url;
    return () => {
      cancelled = true;
    };
  }, [sourceFile, format, quality, maxWidth]);

  const cardSurface = isDark
    ? 'bg-[#292a2d] border-white/10 text-neutral-100'
    : 'bg-white border-black/[0.08] text-neutral-900';

  const ext = format === 'image/webp' ? 'webp' : format === 'image/jpeg' ? 'jpg' : 'png';
  const savings =
    sourceFile && converted
      ? calculateCompressionSavings(sourceFile.size, converted.size)
      : null;

  return (
    <div data-testid="offline-image-studio" className="flex flex-col gap-4">
      <div className={`rounded-2xl border p-5 flex flex-col gap-4 ${cardSurface}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
              <ImageIcon size={18} />
            </div>
            <div>
              <h2 className="text-sm font-semibold">Offline Image Compressor &amp; Converter</h2>
              <p className="text-[11.5px] opacity-75">
                Resize and convert PNG, JPEG, or WebP right inside Chrome — your images never leave your device.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleSelectImage(e.target.files?.[0])}
            />
            <button
              type="button"
              data-testid="offline-image-pick-btn"
              onClick={() => fileInputRef.current?.click()}
              className="h-9 px-4 rounded-xl bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload size={13} />
              <span>{sourceFile ? 'Choose Another Image' : 'Select Image'}</span>
            </button>
          </div>
        </div>

        {error && <p className="text-xs text-red-500">{error}</p>}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="flex flex-col gap-1 text-[11px]">
            <span className="font-medium opacity-75">Output Format</span>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as 'image/webp' | 'image/jpeg' | 'image/png')}
              className={`h-9 px-2.5 rounded-xl border text-xs outline-none ${
                isDark ? 'bg-[#202124] border-white/15' : 'bg-[#f8f9fa] border-black/15'
              }`}
            >
              <option value="image/webp">WebP (Smallest size)</option>
              <option value="image/jpeg">JPEG (Universal photo)</option>
              <option value="image/png">PNG (Lossless)</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-[11px]">
            <span className="font-medium opacity-75">
              Quality: {format === 'image/png' ? 'Lossless' : `${quality}%`}
            </span>
            <input
              type="range"
              min={20}
              max={100}
              value={quality}
              disabled={format === 'image/png'}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="mt-2 accent-[#1a73e8] cursor-pointer disabled:opacity-40"
            />
          </label>

          <label className="flex flex-col gap-1 text-[11px]">
            <span className="font-medium opacity-75">Max Width: {maxWidth}px</span>
            <input
              type="range"
              min={320}
              max={2560}
              step={80}
              value={maxWidth}
              onChange={(e) => setMaxWidth(Number(e.target.value))}
              className="mt-2 accent-[#1a73e8] cursor-pointer"
            />
          </label>
        </div>

        {sourceFile && converted ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="rounded-xl border border-black/10 dark:border-white/10 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[11px] font-medium">
                <span className="truncate">Original: {sourceFile.name}</span>
                <span className="opacity-70 shrink-0">
                  {(sourceFile.size / 1024).toFixed(1)} KB · {sourceFile.width}×{sourceFile.height}
                </span>
              </div>
              <img
                src={sourceFile.url}
                alt="Original preview"
                className="w-full max-h-56 object-contain rounded-lg bg-black/5"
              />
            </div>

            <div className="rounded-xl border border-black/10 dark:border-white/10 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[11px] font-medium">
                <span>
                  Converted (.{ext})
                  {savings && (
                    <span className="ml-2 text-emerald-600 dark:text-emerald-400">
                      {savings.savedPercent >= 0
                        ? `${savings.savedPercent}% smaller`
                        : `${Math.abs(savings.savedPercent)}% larger`}
                    </span>
                  )}
                </span>
                <span className="opacity-70 shrink-0">
                  {(converted.size / 1024).toFixed(1)} KB · {converted.width}×{converted.height}
                </span>
              </div>
              <img
                src={converted.url}
                alt="Converted preview"
                className="w-full max-h-56 object-contain rounded-lg bg-black/5"
              />
              <a
                href={converted.url}
                download={`${sanitizeDownloadBaseName(sourceFile.name)}.${ext}`}
                className="mt-1 h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition"
              >
                <Download size={13} />
                <span>Download Converted .{ext.toUpperCase()}</span>
              </a>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-black/15 dark:border-white/15 py-10 px-4 text-center text-xs opacity-70">
            Click <strong>Select Image</strong> above to compress or convert photos locally without uploading to any server.
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 2. Offline Developer & Web Crypto Toolkit (JSON, Base64, SHA-256, Passwords)
// ============================================================================

export const OfflineDevCryptoToolkit: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const [jsonInput, setJsonInput] = useState('{"browser":"Chrome","offlineTools":true,"price":"Free"}');
  const [jsonOut, setJsonOut] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);

  const [b64Input, setB64Input] = useState('Hello from Zero-Backend Chrome!');
  const [b64Output, setB64Output] = useState('');
  const [b64Error, setB64Error] = useState<string | null>(null);

  const [hashInput, setHashInput] = useState('Windows 11 WebOS');
  const [sha256Hex, setSha256Hex] = useState('');

  const [pwLength, setPwLength] = useState(20);
  const [pwSymbols, setPwSymbols] = useState(true);
  const [password, setPassword] = useState(() =>
    generateSecurePassword({
      length: 20,
      uppercase: true,
      lowercase: true,
      numbers: true,
      symbols: true,
    })
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    computeSha256Hex(hashInput)
      .then((hex) => {
        if (active) setSha256Hex(hex);
      })
      .catch(() => {
        if (active) setSha256Hex('');
      });
    return () => {
      active = false;
    };
  }, [hashInput]);

  const copyText = (id: string, value: string) => {
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1400);
  };

  const cardSurface = isDark
    ? 'bg-[#292a2d] border-white/10 text-neutral-100'
    : 'bg-white border-black/[0.08] text-neutral-900';
  const inputSurface = isDark
    ? 'bg-[#202124] border-white/15 text-neutral-100'
    : 'bg-[#f8f9fa] border-black/15 text-neutral-900';

  return (
    <div data-testid="offline-dev-toolkit" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* JSON Formatter & Validator */}
      <div className={`rounded-2xl border p-4 flex flex-col gap-3 ${cardSurface}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Braces size={15} className="text-[#1a73e8]" />
            <span>JSON Formatter &amp; Validator</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="toolkit-json-format-btn"
              onClick={() => {
                const res = formatJsonText(jsonInput, 2);
                if (res.ok) {
                  setJsonOut(res.output);
                  setJsonError(null);
                } else {
                  setJsonError(res.error || 'Invalid JSON');
                }
              }}
              className="px-2.5 py-1 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-[11px] font-medium cursor-pointer"
            >
              Prettify
            </button>
            <button
              type="button"
              onClick={() => {
                const res = formatJsonText(jsonInput, 0);
                if (res.ok) {
                  setJsonOut(res.output);
                  setJsonError(null);
                } else {
                  setJsonError(res.error || 'Invalid JSON');
                }
              }}
              className="px-2.5 py-1 rounded-lg border border-black/15 dark:border-white/15 text-[11px] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              Minify
            </button>
          </div>
        </div>
        <textarea
          aria-label="JSON input"
          rows={4}
          value={jsonInput}
          onChange={(e) => setJsonInput(e.target.value)}
          className={`w-full p-2.5 rounded-xl border font-mono text-[11px] outline-none resize-none ${inputSurface}`}
        />
        {jsonError && <p className="text-[11px] text-red-500">{jsonError}</p>}
        {jsonOut && (
          <pre
            data-testid="toolkit-json-output"
            className={`p-2.5 rounded-xl border font-mono text-[11px] max-h-40 overflow-auto ${inputSurface}`}
          >
            {jsonOut}
          </pre>
        )}
      </div>

      {/* Secure Password Generator & SHA-256 Hasher */}
      <div className={`rounded-2xl border p-4 flex flex-col gap-3 ${cardSurface}`}>
        <div className="flex items-center gap-2 text-sm font-semibold">
          <KeyRound size={15} className="text-emerald-500" />
          <span>Web Crypto Password &amp; SHA-256</span>
        </div>

        <div className="flex items-center gap-2">
          <code
            data-testid="toolkit-password-output"
            className={`flex-1 px-3 py-2 rounded-xl border font-mono text-xs truncate ${inputSurface}`}
          >
            {password}
          </code>
          <button
            type="button"
            onClick={() => copyText('pw', password)}
            aria-label="Copy password"
            className="h-9 px-3 rounded-xl border border-black/15 dark:border-white/15 text-xs inline-flex items-center gap-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            {copiedId === 'pw' ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
          </button>
          <button
            type="button"
            data-testid="toolkit-password-regen-btn"
            onClick={() =>
              setPassword(
                generateSecurePassword({
                  length: pwLength,
                  uppercase: true,
                  lowercase: true,
                  numbers: true,
                  symbols: pwSymbols,
                })
              )
            }
            className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw size={12} />
            <span>New</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 text-[11px]">
          <label className="flex items-center gap-2 flex-1">
            <span className="opacity-75">Length: {pwLength}</span>
            <input
              type="range"
              min={10}
              max={40}
              value={pwLength}
              onChange={(e) => {
                const nextLen = Number(e.target.value);
                setPwLength(nextLen);
                setPassword(
                  generateSecurePassword({
                    length: nextLen,
                    uppercase: true,
                    lowercase: true,
                    numbers: true,
                    symbols: pwSymbols,
                  })
                );
              }}
              className="flex-1 accent-emerald-600 cursor-pointer"
            />
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={pwSymbols}
              onChange={(e) => {
                setPwSymbols(e.target.checked);
                setPassword(
                  generateSecurePassword({
                    length: pwLength,
                    uppercase: true,
                    lowercase: true,
                    numbers: true,
                    symbols: e.target.checked,
                  })
                );
              }}
              className="accent-emerald-600"
            />
            <span>Symbols</span>
          </label>
        </div>

        <div className="pt-2 border-t border-black/[0.08] dark:border-white/[0.08] flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-medium opacity-80">
            <Shield size={12} className="text-[#1a73e8]" />
            <span>Instant SHA-256 Digest (Web Crypto)</span>
          </div>
          <input
            type="text"
            aria-label="Text to hash with SHA-256"
            value={hashInput}
            onChange={(e) => setHashInput(e.target.value)}
            className={`h-8 px-2.5 rounded-xl border text-xs outline-none ${inputSurface}`}
          />
          <div className="flex items-center gap-2">
            <code
              data-testid="toolkit-sha256-output"
              className={`flex-1 px-2.5 py-1.5 rounded-xl border font-mono text-[10.5px] break-all ${inputSurface}`}
            >
              {sha256Hex}
            </code>
            <button
              type="button"
              onClick={() => copyText('sha', sha256Hex)}
              aria-label="Copy SHA-256 hash"
              className="h-8 px-2.5 rounded-xl border border-black/15 dark:border-white/15 text-xs hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              {copiedId === 'sha' ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
            </button>
          </div>
        </div>
      </div>

      {/* Base64 & URL Encoder/Decoder */}
      <div className={`rounded-2xl border p-4 flex flex-col gap-3 lg:col-span-2 ${cardSurface}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Sparkles size={15} className="text-indigo-500" />
            <span>Base64 &amp; URL Encoder / Decoder</span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setB64Output(encodeBase64Utf8(b64Input));
                setB64Error(null);
              }}
              className="px-2.5 py-1 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-[11px] font-medium cursor-pointer"
            >
              Base64 Encode
            </button>
            <button
              type="button"
              onClick={() => {
                const res = decodeBase64Utf8(b64Input);
                if (res.ok) {
                  setB64Output(res.output);
                  setB64Error(null);
                } else {
                  setB64Error(res.error || 'Invalid Base64');
                }
              }}
              className="px-2.5 py-1 rounded-lg border border-black/15 dark:border-white/15 text-[11px] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              Base64 Decode
            </button>
            <button
              type="button"
              onClick={() => {
                setB64Output(encodeURIComponent(b64Input));
                setB64Error(null);
              }}
              className="px-2.5 py-1 rounded-lg border border-black/15 dark:border-white/15 text-[11px] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              URL Encode
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  setB64Output(decodeURIComponent(b64Input));
                  setB64Error(null);
                } catch {
                  setB64Error('Invalid URL-encoded text.');
                }
              }}
              className="px-2.5 py-1 rounded-lg border border-black/15 dark:border-white/15 text-[11px] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              URL Decode
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <textarea
            aria-label="Encoder input"
            rows={3}
            value={b64Input}
            onChange={(e) => setB64Input(e.target.value)}
            className={`w-full p-2.5 rounded-xl border font-mono text-[11px] outline-none resize-none ${inputSurface}`}
          />
          <textarea
            aria-label="Encoder output"
            rows={3}
            readOnly
            value={b64Error ? `Error: ${b64Error}` : b64Output}
            placeholder="Encoded or decoded result appears here..."
            className={`w-full p-2.5 rounded-xl border font-mono text-[11px] outline-none resize-none ${inputSurface}`}
          />
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 3. Offline Markdown & Document Studio (Safe React AST Preview — Zero innerHTML)
// ============================================================================

const DEFAULT_MD = `# My Offline Chrome Notebook

Write **clean notes**, study guides, or project plans directly inside Chrome — saved locally in your browser with zero backend required.

## What Works Offline
- Instant live preview (rendered safely as native elements)
- Automatic local save in your browser
- One-click export to a .md file

> Tip: Switch back to Apps & Media to launch Photopea, Excalidraw, or Desmos directly.

\`\`\`js
console.log("100% Free & Offline");
\`\`\``;

const MD_STORAGE_KEY = 'chrome_offline_markdown_note_v1';

export const OfflineMarkdownStudio: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const [markdown, setMarkdown] = useState<string>(() => {
    try {
      return localStorage.getItem(MD_STORAGE_KEY) || DEFAULT_MD;
    } catch {
      return DEFAULT_MD;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(MD_STORAGE_KEY, markdown);
    } catch {
      // Ignore storage quota errors
    }
  }, [markdown]);

  const blocks = parseSafeMarkdownBlocks(markdown);
  const stats = countTextStats(markdown);

  const handleExportMd = () => {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'chrome-offline-notes.md';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const cardSurface = isDark
    ? 'bg-[#292a2d] border-white/10 text-neutral-100'
    : 'bg-white border-black/[0.08] text-neutral-900';

  return (
    <div data-testid="offline-markdown-studio" className={`rounded-2xl border overflow-hidden ${cardSurface}`}>
      <div className="px-4 py-2.5 border-b border-black/[0.08] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <FileText size={14} className="text-[#1a73e8]" />
          <span>Offline Markdown Studio</span>
          <span className="text-[10.5px] font-normal opacity-65">
            · {stats.words} words · {stats.readMinutes} min read
          </span>
        </div>
        <button
          type="button"
          onClick={handleExportMd}
          className="px-3 py-1 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
        >
          <Download size={11} />
          <span>Export .md</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 min-h-[340px]">
        <textarea
          aria-label="Markdown note editor"
          value={markdown}
          onChange={(e) => setMarkdown(e.target.value)}
          className={`w-full h-full min-h-[340px] p-4 font-mono text-xs leading-relaxed outline-none resize-none border-b md:border-b-0 md:border-r border-black/[0.08] dark:border-white/[0.08] ${
            isDark ? 'bg-[#1e1f22] text-neutral-100' : 'bg-[#fcfcfd] text-neutral-900'
          }`}
        />

        <div
          data-testid="offline-markdown-preview"
          className="p-5 flex flex-col gap-3 overflow-y-auto max-h-[420px] text-xs leading-relaxed"
        >
          {blocks.map((block, idx) => {
            if (block.type === 'h1') {
              return (
                <h1 key={idx} className="text-lg font-bold tracking-tight">
                  {block.text}
                </h1>
              );
            }
            if (block.type === 'h2') {
              return (
                <h2 key={idx} className="text-sm font-semibold pt-1">
                  {block.text}
                </h2>
              );
            }
            if (block.type === 'h3') {
              return (
                <h3 key={idx} className="text-xs font-semibold uppercase tracking-wide opacity-80">
                  {block.text}
                </h3>
              );
            }
            if (block.type === 'bullet') {
              return (
                <ul key={idx} className="list-disc pl-5 flex flex-col gap-1">
                  {block.items.map((item, j) => (
                    <li key={j}>{item}</li>
                  ))}
                </ul>
              );
            }
            if (block.type === 'quote') {
              return (
                <blockquote
                  key={idx}
                  className="border-l-2 border-[#1a73e8] pl-3 py-0.5 italic opacity-85"
                >
                  {block.text}
                </blockquote>
              );
            }
            if (block.type === 'code') {
              return (
                <pre
                  key={idx}
                  className="p-3 rounded-xl bg-black/[0.05] dark:bg-black/40 font-mono text-[11px] overflow-x-auto"
                >
                  <code>{block.code}</code>
                </pre>
              );
            }
            if (block.type === 'hr') {
              return <hr key={idx} className="border-black/10 dark:border-white/10" />;
            }
            return <p key={idx}>{block.text}</p>;
          })}
        </div>
      </div>
    </div>
  );
};
