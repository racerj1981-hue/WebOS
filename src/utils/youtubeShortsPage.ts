import {
  YouTubeShortItem,
  escapeHtmlText,
  isValidYouTubeVideoId,
  safeSerializeJsonForInlineScript,
} from './youtubeShorts';

export interface YouTubeShortMetaSeed {
  videoId: string;
  title?: string;
  channel?: string;
  channelUrl?: string;
  views?: string;
  subscribers?: string;
  description?: string;
  thumbnail?: string;
}

export interface YouTubeShortsPageParams {
  initialVideoId: string;
  initialMeta?: YouTubeShortMetaSeed | null;
  initialQueue: YouTubeShortItem[];
}

export function renderYouTubeShortsPageHtml(params: YouTubeShortsPageParams): string {
  const safeVideoId = isValidYouTubeVideoId(params.initialVideoId)
    ? params.initialVideoId.trim()
    : '';

  const dedupedQueue: YouTubeShortItem[] = [];
  const seen = new Set<string>();

  const seedTitle =
    (params.initialMeta?.title && params.initialMeta.title.trim()) ||
    params.initialQueue.find((item) => item.videoId === safeVideoId)?.title ||
    'YouTube Shorts';
  const seedViews =
    (params.initialMeta?.views && params.initialMeta.views.trim()) ||
    params.initialQueue.find((item) => item.videoId === safeVideoId)?.views ||
    '';
  const seedChannel =
    (params.initialMeta?.channel && params.initialMeta.channel.trim()) || '';
  const seedChannelUrl =
    (params.initialMeta?.channelUrl && /^https?:\/\//i.test(params.initialMeta.channelUrl))
      ? params.initialMeta.channelUrl
      : '';
  const seedDescription =
    (params.initialMeta?.description && params.initialMeta.description.trim()) || '';

  if (safeVideoId) {
    seen.add(safeVideoId);
    dedupedQueue.push({
      videoId: safeVideoId,
      title: seedTitle.slice(0, 140),
      views: seedViews.slice(0, 64),
      thumbnail: `/proxy/https/i.ytimg.com/vi/${encodeURIComponent(safeVideoId)}/hqdefault.jpg`,
    });
  }

  for (const raw of params.initialQueue || []) {
    if (!raw || !isValidYouTubeVideoId(raw.videoId)) continue;
    const vid = raw.videoId.trim();
    if (seen.has(vid)) continue;
    seen.add(vid);
    dedupedQueue.push({
      videoId: vid,
      title: String(raw.title || `YouTube Short (${vid})`).trim().slice(0, 140),
      views: String(raw.views || '').trim().slice(0, 64),
      thumbnail: `/proxy/https/i.ytimg.com/vi/${encodeURIComponent(vid)}/hqdefault.jpg`,
    });
    if (dedupedQueue.length >= 36) break;
  }

  const activeId = safeVideoId || dedupedQueue[0]?.videoId || '';
  const initialTitleText = seedTitle === 'YouTube Shorts' ? 'Shorts - YouTube' : `${seedTitle} - YouTube`;
  const bootPayload = {
    activeVideoId: activeId,
    initialMeta: {
      videoId: activeId,
      title: seedTitle,
      channel: seedChannel,
      channelUrl: seedChannelUrl,
      views: seedViews,
      subscribers: String(params.initialMeta?.subscribers || '').trim().slice(0, 64),
      description: seedDescription.slice(0, 500),
    },
    queue: dedupedQueue,
  };

  const posterBgUrl = activeId
    ? `/proxy/https/i.ytimg.com/vi/${encodeURIComponent(activeId)}/hqdefault.jpg`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="referrer" content="strict-origin-when-cross-origin" />
  <title>${escapeHtmlText(initialTitleText)}</title>
  <link rel="icon" href="/proxy/https/www.youtube.com/s/desktop/28b0985e/img/favicon_32x32.png" />
  <style>
    :root {
      --yt-bg: #ffffff;
      --yt-surface: #f2f2f2;
      --yt-surface-hover: #e5e5e5;
      --yt-surface-active: #d9d9d9;
      --yt-border: #e5e5e5;
      --yt-text: #0f0f0f;
      --yt-text-muted: #606060;
      --yt-search-bg: #ffffff;
      --yt-search-border: #cccccc;
      --yt-search-btn: #f8f8f8;
      --yt-blue: #065fd4;
      --yt-blue-bg: rgba(6, 95, 212, 0.1);
      --yt-drawer-bg: #ffffff;
      --yt-shadow: 0 4px 20px rgba(0, 0, 0, 0.14);
    }
    html[data-theme="dark"] {
      --yt-bg: #0f0f0f;
      --yt-surface: #272727;
      --yt-surface-hover: #3f3f3f;
      --yt-surface-active: #525252;
      --yt-border: #2a2a2a;
      --yt-text: #f1f1f1;
      --yt-text-muted: #aaaaaa;
      --yt-search-bg: #121212;
      --yt-search-border: #303030;
      --yt-search-btn: #222222;
      --yt-blue: #3ea6ff;
      --yt-blue-bg: rgba(62, 166, 255, 0.16);
      --yt-drawer-bg: #181818;
      --yt-shadow: 0 6px 24px rgba(0, 0, 0, 0.55);
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: var(--yt-bg);
      color: var(--yt-text);
      font-family: Roboto, "Segoe UI", Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    button, input { font-family: inherit; }

    /* Authentic YouTube Masthead (56px) */
    .yt-masthead {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      height: 56px;
      padding: 0 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      background: var(--yt-bg);
      z-index: 60;
    }
    .yt-masthead-start {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-shrink: 0;
    }
    .yt-icon-btn {
      width: 40px;
      height: 40px;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: var(--yt-text);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: background 0.12s ease;
    }
    .yt-icon-btn:hover { background: var(--yt-surface); }
    .yt-logo-link {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      text-decoration: none;
      color: var(--yt-text);
      padding: 4px 2px;
      cursor: pointer;
    }
    .yt-logo-wordmark {
      font-size: 18px;
      font-weight: 700;
      letter-spacing: -0.6px;
      line-height: 1;
    }

    .yt-search-form {
      flex: 1;
      max-width: 560px;
      display: flex;
      align-items: center;
      height: 40px;
    }
    .yt-search-input {
      flex: 1;
      min-width: 0;
      height: 40px;
      padding: 0 16px;
      border: 1px solid var(--yt-search-border);
      border-right: 0;
      border-radius: 40px 0 0 40px;
      background: var(--yt-search-bg);
      color: var(--yt-text);
      font-size: 15px;
      outline: none;
    }
    .yt-search-input:focus { border-color: var(--yt-blue); }
    .yt-search-submit {
      width: 60px;
      height: 40px;
      border: 1px solid var(--yt-search-border);
      border-radius: 0 40px 40px 0;
      background: var(--yt-search-btn);
      color: var(--yt-text);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      flex-shrink: 0;
    }
    .yt-search-submit:hover { background: var(--yt-surface-hover); }

    .yt-masthead-end {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }
    .yt-signin-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 36px;
      padding: 0 14px;
      border-radius: 18px;
      border: 1px solid var(--yt-border);
      background: transparent;
      color: var(--yt-blue);
      font-size: 14px;
      font-weight: 500;
      text-decoration: none;
      cursor: pointer;
      white-space: nowrap;
    }
    .yt-signin-btn:hover { background: var(--yt-blue-bg); border-color: transparent; }

    /* Left Mini-Guide & Expanded Drawer */
    .yt-shell {
      position: fixed;
      top: 56px;
      left: 0;
      right: 0;
      bottom: 0;
      display: flex;
      background: var(--yt-bg);
    }
    .yt-mini-guide {
      width: 72px;
      flex-shrink: 0;
      padding: 4px 4px 12px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      background: var(--yt-bg);
      z-index: 30;
    }
    .yt-guide-item {
      width: 64px;
      min-height: 64px;
      padding: 12px 2px 10px;
      border-radius: 10px;
      border: 0;
      background: transparent;
      color: var(--yt-text);
      text-decoration: none;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 5px;
      cursor: pointer;
      transition: background 0.12s ease;
    }
    .yt-guide-item:hover { background: var(--yt-surface); }
    .yt-guide-item.is-active { background: var(--yt-surface); font-weight: 600; }
    .yt-guide-item svg { width: 24px; height: 24px; flex-shrink: 0; fill: currentColor; }
    .yt-guide-label {
      font-size: 10px;
      line-height: 1.2;
      text-align: center;
      max-width: 60px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .yt-full-guide-backdrop {
      display: none;
      position: fixed;
      inset: 56px 0 0 0;
      background: rgba(0, 0, 0, 0.42);
      z-index: 55;
    }
    .yt-full-guide-backdrop.is-open { display: block; }
    .yt-full-guide {
      position: fixed;
      top: 56px;
      left: 0;
      bottom: 0;
      width: 224px;
      padding: 12px;
      background: var(--yt-bg);
      border-right: 1px solid var(--yt-border);
      z-index: 58;
      display: none;
      flex-direction: column;
      gap: 4px;
      overflow-y: auto;
    }
    .yt-full-guide.is-open { display: flex; }
    .yt-full-guide-row {
      display: flex;
      align-items: center;
      gap: 16px;
      height: 40px;
      padding: 0 12px;
      border-radius: 10px;
      color: var(--yt-text);
      text-decoration: none;
      font-size: 14px;
      cursor: pointer;
      border: 0;
      background: transparent;
      width: 100%;
      text-align: left;
    }
    .yt-full-guide-row:hover { background: var(--yt-surface); }
    .yt-full-guide-row.is-active { background: var(--yt-surface); font-weight: 600; }
    .yt-full-guide-row svg { width: 22px; height: 22px; fill: currentColor; flex-shrink: 0; }

    /* Main Shorts Stage */
    .yt-shorts-stage {
      flex: 1;
      min-width: 0;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 8px 72px 12px 12px;
      position: relative;
      overflow: hidden;
    }
    .yt-shorts-unit {
      display: flex;
      align-items: flex-end;
      justify-content: center;
      gap: 14px;
      height: 100%;
      max-height: 100%;
    }

    /* 9:16 Portrait Shorts Player Card */
    .yt-shorts-card {
      position: relative;
      height: clamp(300px, calc(100vh - 80px), 840px);
      max-height: calc(100vh - 76px);
      aspect-ratio: 9 / 16;
      max-width: calc(100vw - 244px);
      min-width: 220px;
      border-radius: 12px;
      overflow: hidden;
      background-color: #000;
      background-size: cover;
      background-position: center;
      background-repeat: no-repeat;
      box-shadow: 0 6px 28px rgba(0, 0, 0, 0.24);
      flex-shrink: 0;
      align-self: center;
    }
    .yt-shorts-player-host {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      z-index: 2;
    }
    .yt-shorts-iframe {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      border: 0;
      background: transparent;
      display: block;
    }
    .yt-shorts-stream-video {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      background: #000;
      display: block;
    }

    /* Subtle non-blocking top metadata bar inside Shorts card (never blocks bottom YouTube scrubber!) */
    .yt-shorts-caption-bar {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 48px;
      padding: 20px 12px 8px;
      background: linear-gradient(to top, rgba(0, 0, 0, 0.68) 0%, rgba(0, 0, 0, 0) 100%);
      color: #ffffff;
      z-index: 4;
      pointer-events: none;
      display: flex;
      flex-direction: column;
      gap: 4px;
      transition: opacity 0.2s ease;
    }
    .yt-shorts-card:hover .yt-shorts-caption-bar { opacity: 0.92; }
    .yt-shorts-channel-row {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .yt-shorts-avatar {
      width: 26px;
      height: 26px;
      border-radius: 50%;
      background: #ff0033;
      color: #ffffff;
      font-size: 12px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      text-transform: uppercase;
    }
    .yt-shorts-channel-link {
      color: #ffffff;
      font-size: 13px;
      font-weight: 600;
      text-decoration: none;
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.75);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      pointer-events: auto;
      cursor: pointer;
    }
    .yt-shorts-channel-link:hover { text-decoration: underline; }
    .yt-shorts-title-line {
      font-size: 12.5px;
      line-height: 1.3;
      color: rgba(255, 255, 255, 0.95);
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    /* Non-blocking error recovery pill (shown ONLY if embed fires onError) */
    .yt-shorts-error-bar {
      display: none;
      position: absolute;
      left: 10px;
      right: 10px;
      bottom: 58px;
      z-index: 12;
      padding: 8px 10px;
      border-radius: 10px;
      background: rgba(15, 15, 15, 0.92);
      border: 1px solid rgba(255, 255, 255, 0.2);
      color: #fff;
      font-size: 12px;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .yt-shorts-error-bar.is-visible { display: flex; }
    .yt-shorts-error-actions { display: flex; gap: 6px; flex-shrink: 0; }
    .yt-shorts-error-btn {
      border: 0;
      border-radius: 999px;
      padding: 5px 10px;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      background: #ff0033;
      color: #fff;
    }
    .yt-shorts-error-btn.secondary {
      background: rgba(255, 255, 255, 0.16);
    }

    /* Authentic Right Action Rail beside Shorts card */
    .yt-action-rail {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      padding-bottom: 10px;
      flex-shrink: 0;
      z-index: 10;
    }
    .yt-action-item {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
    }
    .yt-action-btn {
      width: 46px;
      height: 46px;
      border-radius: 50%;
      border: 0;
      background: var(--yt-surface);
      color: var(--yt-text);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: background 0.12s ease, transform 0.12s ease;
    }
    .yt-action-btn:hover { background: var(--yt-surface-hover); }
    .yt-action-btn:active { transform: scale(0.94); }
    .yt-action-btn.is-active { background: var(--yt-text); color: var(--yt-bg); }
    .yt-action-btn svg { width: 22px; height: 22px; fill: currentColor; pointer-events: none; }
    .yt-action-label {
      font-size: 11.5px;
      font-weight: 500;
      color: var(--yt-text);
      text-align: center;
      line-height: 1.1;
      max-width: 58px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* Right-edge Circular Up / Down Navigation Controls */
    .yt-shorts-nav-rail {
      position: fixed;
      right: 18px;
      top: 54%;
      transform: translateY(-50%);
      display: flex;
      flex-direction: column;
      gap: 12px;
      z-index: 35;
    }
    .yt-nav-circle {
      width: 48px;
      height: 48px;
      border-radius: 50%;
      border: 1px solid var(--yt-border);
      background: var(--yt-surface);
      color: var(--yt-text);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
      transition: background 0.12s ease, transform 0.12s ease;
    }
    .yt-nav-circle:hover { background: var(--yt-surface-hover); transform: scale(1.04); }
    .yt-nav-circle:active { transform: scale(0.95); }
    .yt-nav-circle svg { width: 22px; height: 22px; fill: currentColor; pointer-events: none; }

    /* Slide-over Details & Up Next Queue Panel */
    .yt-details-panel {
      display: none;
      width: 320px;
      max-width: 38vw;
      height: clamp(300px, calc(100vh - 80px), 840px);
      max-height: calc(100vh - 76px);
      border-radius: 12px;
      border: 1px solid var(--yt-border);
      background: var(--yt-drawer-bg);
      box-shadow: var(--yt-shadow);
      flex-direction: column;
      overflow: hidden;
      align-self: center;
      z-index: 25;
    }
    .yt-details-panel.is-open { display: flex; }
    .yt-details-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 14px;
      border-bottom: 1px solid var(--yt-border);
      font-size: 15px;
      font-weight: 600;
    }
    .yt-details-body {
      flex: 1;
      overflow-y: auto;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .yt-details-title { font-size: 14px; font-weight: 600; line-height: 1.35; }
    .yt-details-meta { font-size: 12px; color: var(--yt-text-muted); }
    .yt-details-desc {
      font-size: 12.5px;
      line-height: 1.45;
      color: var(--yt-text);
      white-space: pre-wrap;
      word-break: break-word;
    }
    .yt-queue-heading {
      font-size: 13px;
      font-weight: 600;
      padding-top: 8px;
      border-top: 1px solid var(--yt-border);
    }
    .yt-queue-list { display: flex; flex-direction: column; gap: 8px; }
    .yt-queue-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px;
      border-radius: 8px;
      border: 0;
      background: transparent;
      color: var(--yt-text);
      text-align: left;
      cursor: pointer;
      width: 100%;
    }
    .yt-queue-item:hover { background: var(--yt-surface); }
    .yt-queue-item.is-current { background: var(--yt-surface); font-weight: 600; }
    .yt-queue-thumb {
      width: 44px;
      height: 64px;
      border-radius: 6px;
      object-fit: cover;
      background: #181818;
      flex-shrink: 0;
    }
    .yt-queue-info { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 3px; }
    .yt-queue-item-title {
      font-size: 12.5px;
      line-height: 1.25;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .yt-queue-item-views { font-size: 11px; color: var(--yt-text-muted); }

    /* Toast */
    .yt-toast {
      position: fixed;
      left: 88px;
      bottom: 20px;
      padding: 10px 16px;
      border-radius: 8px;
      background: #212121;
      color: #ffffff;
      font-size: 13px;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.32);
      opacity: 0;
      transform: translateY(8px);
      pointer-events: none;
      transition: opacity 0.18s ease, transform 0.18s ease;
      z-index: 90;
    }
    .yt-toast.is-visible { opacity: 1; transform: translateY(0); }

    @media (max-height: 620px) {
      .yt-action-rail { gap: 7px; padding-bottom: 4px; }
      .yt-action-btn { width: 38px; height: 38px; }
      .yt-action-btn svg { width: 19px; height: 19px; }
      .yt-action-label { font-size: 10.5px; }
      .yt-nav-circle { width: 42px; height: 42px; }
    }
    @media (max-width: 640px) {
      .yt-mini-guide { display: none; }
      .yt-shorts-stage { padding: 6px 56px 10px 8px; }
      .yt-shorts-card { max-width: calc(100vw - 130px); }
    }
  </style>
</head>
<body>
  <header class="yt-masthead" role="banner">
    <div class="yt-masthead-start">
      <button type="button" class="yt-icon-btn" id="yt-guide-toggle" aria-label="Guide" title="Menu">
        <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="M21 6H3V5h18v1zm0 5H3v1h18v-1zm0 6H3v1h18v-1z"/></svg>
      </button>
      <a class="yt-logo-link" href="/proxy/https/www.youtube.com/" data-yt-nav="https://www.youtube.com/" data-yt-title="YouTube" aria-label="YouTube Home">
        <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden="true">
          <path d="M27.4 3.1a3.5 3.5 0 0 0-2.46-2.47C22.76 0 14 0 14 0S5.24 0 3.06.63A3.5 3.5 0 0 0 .6 3.1C0 5.3 0 10 0 10s0 4.7.6 6.9a3.5 3.5 0 0 0 2.46 2.47C5.24 20 14 20 14 20s8.76 0 10.94-.63a3.5 3.5 0 0 0 2.46-2.47C28 14.7 28 10 28 10s0-4.7-.6-6.9z" fill="#FF0033"/>
          <path d="M11.2 14.3 18.5 10l-7.3-4.3v8.6z" fill="#FFFFFF"/>
        </svg>
        <span class="yt-logo-wordmark">YouTube</span>
      </a>
    </div>

    <form class="yt-search-form" id="yt-search-form" role="search">
      <input type="text" class="yt-search-input" id="yt-search-input" placeholder="Search" aria-label="Search YouTube" autocomplete="off" />
      <button type="submit" class="yt-search-submit" aria-label="Search" title="Search">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M20.87 20.17l-5.59-5.59C16.35 13.35 17 11.75 17 10c0-3.87-3.13-7-7-7s-7 3.13-7 7 3.13 7 7 7c1.75 0 3.35-.65 4.58-1.71l5.59 5.59.7-.71zM10 16c-3.31 0-6-2.69-6-6s2.69-6 6-6 6 2.69 6 6-2.69 6-6 6z"/></svg>
      </button>
    </form>

    <div class="yt-masthead-end">
      <button type="button" class="yt-icon-btn" id="yt-theme-toggle" aria-label="Toggle dark theme" title="Appearance">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.389 5.389 0 0 1-4.4 2.26 5.403 5.403 0 0 1-3.14-9.8c-.44-.06-.9-.1-1.36-.1z"/></svg>
      </button>
      <a class="yt-signin-btn" href="/proxy/https/www.youtube.com/" data-yt-nav="https://www.youtube.com/" data-yt-title="YouTube">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 1c4.96 0 9 4.04 9 9 0 1.42-.34 2.76-.93 3.96-1.53-1.72-3.98-2.89-7.38-3.03A3.996 3.996 0 0 0 16 9c0-2.21-1.79-4-4-4S8 6.79 8 9c0 1.97 1.43 3.6 3.31 3.93-3.4.14-5.85 1.31-7.38 3.03C3.34 14.76 3 13.42 3 12c0-4.96 4.04-9 9-9zM9 9c0-1.65 1.35-3 3-3s3 1.35 3 3-1.35 3-3 3-3-1.35-3-3zm3 12c-3.16 0-5.94-1.64-7.55-4.12C6.01 15.14 8.61 14 12 14c3.39 0 5.99 1.14 7.55 2.88C17.94 19.36 15.16 21 12 21z"/></svg>
        <span>Home</span>
      </a>
    </div>
  </header>

  <div class="yt-full-guide-backdrop" id="yt-guide-backdrop"></div>
  <nav class="yt-full-guide" id="yt-full-guide" aria-label="Full navigation">
    <a class="yt-full-guide-row" href="/proxy/https/www.youtube.com/" data-yt-nav="https://www.youtube.com/" data-yt-title="YouTube">
      <svg viewBox="0 0 24 24"><path d="M12 3.333 3.5 10.2V21h6v-6h5v6h6V10.2L12 3.333Z"/></svg>
      <span>Home</span>
    </a>
    <button type="button" class="yt-full-guide-row is-active" id="yt-guide-shorts-btn">
      <svg viewBox="0 0 24 24"><path d="m17.77 10.32-1.2-.5L18 9.06c1.84-.96 2.53-3.23 1.56-5.06s-3.24-2.53-5.07-1.56L6 6.94c-1.29.68-2.07 2.04-2 3.49.07 1.42.93 2.67 2.22 3.25.03.01 1.2.5 1.2.5L6 14.93c-1.83.97-2.53 3.24-1.56 5.07.97 1.83 3.24 2.53 5.07 1.56l8.5-4.5c1.29-.68 2.06-2.04 1.99-3.49-.07-1.42-.94-2.68-2.23-3.25zM10 14.65v-5.3L15 12l-5 2.65z"/></svg>
      <span>Shorts</span>
    </button>
    <a class="yt-full-guide-row" href="/proxy/https/www.youtube.com/feed/subscriptions" data-yt-nav="https://www.youtube.com/feed/subscriptions" data-yt-title="Subscriptions - YouTube">
      <svg viewBox="0 0 24 24"><path d="M10 18v-6l5 3-5 3zm7-15H7v1h10V3zm3 3H4v1h16V6zm2 3H2v12h20V9zM3 10h18v10H3V10z"/></svg>
      <span>Subscriptions</span>
    </a>
    <a class="yt-full-guide-row" href="/proxy/https/www.youtube.com/feed/history" data-yt-nav="https://www.youtube.com/feed/history" data-yt-title="History - YouTube">
      <svg viewBox="0 0 24 24"><path d="M14.97 16.95 10 13.87V7h2v5.76l4.03 2.49-1.06 1.7zM22 12c0 5.51-4.49 10-10 10S2 17.51 2 12h1c0 4.96 4.04 9 9 9s9-4.04 9-9-4.04-9-9-9C8.81 3 5.92 4.64 4.28 7.38c-.11.18-.22.37-.31.56L3.94 8H8v1H1.96V3h1v4.74c.04-.09.07-.17.11-.25.11-.22.23-.42.35-.63C5.22 3.86 8.51 2 12 2c5.51 0 10 4.49 10 10z"/></svg>
      <span>History</span>
    </a>
  </nav>

  <div class="yt-shell">
    <aside class="yt-mini-guide" aria-label="Sidebar">
      <a class="yt-guide-item" href="/proxy/https/www.youtube.com/" data-yt-nav="https://www.youtube.com/" data-yt-title="YouTube" title="Home">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.333 3.5 10.2V21h6v-6h5v6h6V10.2L12 3.333Z"/></svg>
        <span class="yt-guide-label">Home</span>
      </a>
      <button type="button" class="yt-guide-item is-active" id="yt-mini-shorts-btn" title="Shorts">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m17.77 10.32-1.2-.5L18 9.06c1.84-.96 2.53-3.23 1.56-5.06s-3.24-2.53-5.07-1.56L6 6.94c-1.29.68-2.07 2.04-2 3.49.07 1.42.93 2.67 2.22 3.25.03.01 1.2.5 1.2.5L6 14.93c-1.83.97-2.53 3.24-1.56 5.07.97 1.83 3.24 2.53 5.07 1.56l8.5-4.5c1.29-.68 2.06-2.04 1.99-3.49-.07-1.42-.94-2.68-2.23-3.25zM10 14.65v-5.3L15 12l-5 2.65z"/></svg>
        <span class="yt-guide-label">Shorts</span>
      </button>
      <a class="yt-guide-item" href="/proxy/https/www.youtube.com/feed/subscriptions" data-yt-nav="https://www.youtube.com/feed/subscriptions" data-yt-title="Subscriptions - YouTube" title="Subscriptions">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 18v-6l5 3-5 3zm7-15H7v1h10V3zm3 3H4v1h16V6zm2 3H2v12h20V9zM3 10h18v10H3V10z"/></svg>
        <span class="yt-guide-label">Subscriptions</span>
      </a>
      <a class="yt-guide-item" href="/proxy/https/www.youtube.com/feed/you" data-yt-nav="https://www.youtube.com/feed/you" data-yt-title="You - YouTube" title="You">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"/></svg>
        <span class="yt-guide-label">You</span>
      </a>
    </aside>

    <main class="yt-shorts-stage" id="yt-shorts-stage">
      <div class="yt-shorts-unit">
        <section class="yt-shorts-card" id="yt-shorts-card" data-linwize-shorts-card="true" data-video-id="${escapeHtmlText(activeId)}" style="${posterBgUrl ? `background-image:url('${escapeHtmlText(posterBgUrl)}')` : ''}">
          <div class="yt-shorts-player-host" id="yt-shorts-player-host" data-linwize-embed="true" data-shorts="true" data-video-id="${escapeHtmlText(activeId)}"></div>
          <div class="yt-shorts-caption-bar" id="yt-shorts-caption-bar">
            <div class="yt-shorts-channel-row">
              <span class="yt-shorts-avatar" id="yt-shorts-avatar">${escapeHtmlText((seedChannel || 'Y').charAt(0))}</span>
              <a class="yt-shorts-channel-link" id="yt-shorts-channel" href="${escapeHtmlText(seedChannelUrl ? '/proxy/https/' + seedChannelUrl.replace(/^https?:\/\//i, '') : '/proxy/https/www.youtube.com/')}" data-yt-nav="${escapeHtmlText(seedChannelUrl || 'https://www.youtube.com/')}">${escapeHtmlText(seedChannel || 'YouTube Shorts')}</a>
            </div>
            <div class="yt-shorts-title-line" id="yt-shorts-title">${escapeHtmlText(seedTitle)}</div>
          </div>
          <div class="yt-shorts-error-bar" id="yt-shorts-error-bar">
            <span id="yt-shorts-error-msg">This Short restricts embedding.</span>
            <div class="yt-shorts-error-actions">
              <button type="button" class="yt-shorts-error-btn secondary" id="yt-error-watch-btn">Watch Page</button>
              <button type="button" class="yt-shorts-error-btn" id="yt-error-next-btn">Next Short</button>
            </div>
          </div>
        </section>

        <div class="yt-action-rail" id="yt-action-rail" aria-label="Short actions">
          <div class="yt-action-item">
            <button type="button" class="yt-action-btn" id="yt-btn-like" aria-label="Like" title="I like this">
              <svg viewBox="0 0 24 24"><path d="M18.77 11h-4.23l1.52-4.94C16.38 5.03 15.54 4 14.38 4c-.58 0-1.14.24-1.52.65L7 11H3v10h4h1h9.43c1.06 0 1.98-.67 2.19-1.61l1.34-6C21.23 12.15 20.18 11 18.77 11zM7 20H4v-8h3v8zm12.98-6.83-1.34 6c-.1.48-.61.83-1.21.83H8v-8.61l5.6-6.06c.19-.21.48-.33.78-.33.26 0 .5.11.63.3.07.1.15.26.09.47l-1.52 4.94-.4 1.29h5.59c.41 0 .8.17 1.03.46.12.15.25.4.18.71z"/></svg>
            </button>
            <span class="yt-action-label" id="yt-like-label">Like</span>
          </div>
          <div class="yt-action-item">
            <button type="button" class="yt-action-btn" id="yt-btn-dislike" aria-label="Dislike" title="I dislike this">
              <svg viewBox="0 0 24 24"><path d="M17 4h-1H6.57C5.5 4 4.59 4.67 4.38 5.61l-1.34 6C2.77 12.85 3.82 14 5.23 14h4.23l-1.52 4.94C7.62 19.97 8.46 21 9.62 21c.58 0 1.14-.24 1.52-.65L17 14h4V4h-4zm-6.6 15.67c-.19.21-.48.33-.78.33-.26 0-.5-.11-.63-.3-.07-.1-.15-.26-.09-.47l1.52-4.94.4-1.29H5.23c-.41 0-.8-.17-1.03-.46-.12-.15-.25-.4-.18-.72l1.34-6c.1-.47.61-.82 1.21-.82H16v8.61l-5.6 6.06zM20 13h-3V5h3v8z"/></svg>
            </button>
            <span class="yt-action-label">Dislike</span>
          </div>
          <div class="yt-action-item">
            <button type="button" class="yt-action-btn" id="yt-btn-details" aria-label="Details and Up Next" title="Details &amp; Up Next">
              <svg viewBox="0 0 24 24"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H5.17L4 17.17V4h16v12zM7 9h10v2H7V9zm0-3h10v2H7V6zm0 6h7v2H7v-2z"/></svg>
            </button>
            <span class="yt-action-label">Up Next</span>
          </div>
          <div class="yt-action-item">
            <button type="button" class="yt-action-btn" id="yt-btn-share" aria-label="Share" title="Share link">
              <svg viewBox="0 0 24 24"><path d="M15 5.63 20.66 12 15 18.37V14h-1c-3.96 0-7.14 1-9.75 3.09 1.84-4.07 5.11-6.4 9.89-7.1l.86-.13V5.63M14 3v6C6.22 10.13 3.11 15.33 2 21c2.78-3.97 6.44-6 12-6v6l8-9-8-9z"/></svg>
            </button>
            <span class="yt-action-label">Share</span>
          </div>
          <div class="yt-action-item">
            <button type="button" class="yt-action-btn" id="yt-btn-watch" aria-label="Watch full video" title="Open in full YouTube player">
              <svg viewBox="0 0 24 24"><path d="M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z"/></svg>
            </button>
            <span class="yt-action-label">Watch</span>
          </div>
        </div>

        <aside class="yt-details-panel" id="yt-details-panel" aria-label="Short details and queue">
          <div class="yt-details-header">
            <span>Details &amp; Up Next</span>
            <button type="button" class="yt-icon-btn" id="yt-details-close" aria-label="Close details" style="width:32px;height:32px;">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
            </button>
          </div>
          <div class="yt-details-body">
            <div class="yt-details-title" id="yt-details-title">${escapeHtmlText(seedTitle)}</div>
            <div class="yt-details-meta" id="yt-details-meta">${escapeHtmlText([seedChannel, seedViews].filter(Boolean).join(' · ') || 'YouTube Shorts')}</div>
            <div class="yt-details-desc" id="yt-details-desc">${escapeHtmlText(seedDescription)}</div>
            <div class="yt-queue-heading" id="yt-queue-heading">Up Next Shorts</div>
            <div class="yt-queue-list" id="yt-queue-list"></div>
          </div>
        </aside>
      </div>
    </main>
  </div>

  <div class="yt-shorts-nav-rail" data-linwize-shorts-nav="true">
    <button type="button" class="yt-nav-circle" id="yt-nav-prev" data-linwize-shorts-dir="prev" aria-label="Previous Short" title="Previous Short (Arrow Up)">
      <svg viewBox="0 0 24 24"><path d="M4 12l1.41 1.41L11 7.83V20h2V7.83l5.58 5.59L20 12l-8-8-8 8z"/></svg>
    </button>
    <button type="button" class="yt-nav-circle" id="yt-nav-next" data-linwize-shorts-dir="next" aria-label="Next Short" title="Next Short (Arrow Down)">
      <svg viewBox="0 0 24 24"><path d="M20 12l-1.41-1.41L13 16.17V4h-2v12.17l-5.58-5.59L4 12l8 8 8-8z"/></svg>
    </button>
  </div>

  <div class="yt-toast" id="yt-toast" role="status" aria-live="polite"></div>

  <script>
  (function() {
    var BOOT = ${safeSerializeJsonForInlineScript(bootPayload)};
    var VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
    var queue = Array.isArray(BOOT.queue) ? BOOT.queue.slice() : [];
    var metaCache = {};
    if (BOOT.initialMeta && VIDEO_ID_RE.test(BOOT.initialMeta.videoId || '')) {
      metaCache[BOOT.initialMeta.videoId] = BOOT.initialMeta;
    }

    var currentVideoId = VIDEO_ID_RE.test(BOOT.activeVideoId || '')
      ? BOOT.activeVideoId
      : (queue[0] && queue[0].videoId) || '';
    var nextFeedPage = 1;
    var loadingFeedPage = false;
    var tabMuted = false;
    var systemVolume = 100;
    var likedMap = {};
    var dislikedMap = {};
    var lastWheelAt = 0;
    var toastTimer = null;

    var cardEl = document.getElementById('yt-shorts-card');
    var playerHostEl = document.getElementById('yt-shorts-player-host');
    var avatarEl = document.getElementById('yt-shorts-avatar');
    var channelEl = document.getElementById('yt-shorts-channel');
    var titleEl = document.getElementById('yt-shorts-title');
    var errorBarEl = document.getElementById('yt-shorts-error-bar');
    var errorMsgEl = document.getElementById('yt-shorts-error-msg');
    var detailsPanelEl = document.getElementById('yt-details-panel');
    var detailsTitleEl = document.getElementById('yt-details-title');
    var detailsMetaEl = document.getElementById('yt-details-meta');
    var detailsDescEl = document.getElementById('yt-details-desc');
    var queueHeadingEl = document.getElementById('yt-queue-heading');
    var queueListEl = document.getElementById('yt-queue-list');
    var likeBtn = document.getElementById('yt-btn-like');
    var dislikeBtn = document.getElementById('yt-btn-dislike');
    var likeLabel = document.getElementById('yt-like-label');
    var toastEl = document.getElementById('yt-toast');

    function isNestedInCrossOriginTop() {
      try {
        return Boolean(window.top && window.top !== window && window.top.location.origin !== window.location.origin);
      } catch (e) {
        return true;
      }
    }

    function showToast(msg) {
      if (!toastEl) return;
      toastEl.textContent = String(msg || '');
      toastEl.classList.add('is-visible');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function() {
        toastEl.classList.remove('is-visible');
      }, 2200);
    }

    function postToHost(payload) {
      try {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage(payload, window.location.origin);
        }
      } catch (e) {}
    }

    function navigateUpstream(targetUrl, title) {
      if (!targetUrl || !/^https?:\\/\\//i.test(targetUrl)) return;
      if (window.parent && window.parent !== window) {
        postToHost({
          type: 'LINWIZE_PROXY_NAVIGATE',
          url: targetUrl,
          title: title || 'YouTube'
        });
      } else {
        var stripped = targetUrl.replace(/^https?:\\/\\//i, '');
        var proto = /^http:\\/\\//i.test(targetUrl) ? 'http' : 'https';
        window.location.assign('/proxy/' + proto + '/' + stripped);
      }
    }

    function getSeenHistory() {
      try {
        var raw = window.sessionStorage.getItem('linwize_shorts_seen_v1');
        var arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr.filter(function(id) { return typeof id === 'string' && VIDEO_ID_RE.test(id); }) : [];
      } catch (e) {
        return [];
      }
    }

    function recordSeen(vid) {
      if (!VIDEO_ID_RE.test(vid)) return;
      try {
        var hist = getSeenHistory().filter(function(id) { return id !== vid; });
        hist.push(vid);
        if (hist.length > 50) hist = hist.slice(hist.length - 50);
        window.sessionStorage.setItem('linwize_shorts_seen_v1', JSON.stringify(hist));
      } catch (e) {}
    }

    function buildEmbedUrl(vid) {
      var nested = isNestedInCrossOriginTop();
      var params = [
        'autoplay=1',
        'controls=1',
        'rel=0',
        'playsinline=1',
        'fs=1',
        'modestbranding=1'
      ];
      if (!nested && window.location.origin && /^https?:\\/\\//i.test(window.location.origin)) {
        params.push('enablejsapi=1');
        params.push('origin=' + encodeURIComponent(window.location.origin));
      }
      if (tabMuted || systemVolume <= 0) {
        params.push('mute=1');
      }
      return 'https://www.youtube.com/embed/' + encodeURIComponent(vid) + '?' + params.join('&');
    }

    function sendIframeAudioState(iframe) {
      if (!iframe || !iframe.contentWindow) return;
      if (iframe.getAttribute('data-yt-api-ready') !== 'true') return;
      try {
        var muted = Boolean(tabMuted || systemVolume <= 0);
        iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: muted ? 'mute' : 'unMute', args: [] }), '*');
        if (!muted) {
          iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'setVolume', args: [Math.max(0, Math.min(100, systemVolume))] }), '*');
        }
      } catch (e) {}
    }

    function applyAudioState() {
      var iframe = playerHostEl && playerHostEl.querySelector('iframe');
      if (iframe) sendIframeAudioState(iframe);
      var video = playerHostEl && playerHostEl.querySelector('video');
      if (video) {
        video.muted = Boolean(tabMuted || systemVolume <= 0);
        try { video.volume = Math.max(0, Math.min(1, systemVolume / 100)); } catch (e) {}
      }
    }

    function renderMetaUi(vid) {
      var qItem = null;
      for (var i = 0; i < queue.length; i++) {
        if (queue[i].videoId === vid) { qItem = queue[i]; break; }
      }
      var m = metaCache[vid] || {};
      var title = (m.title && m.title.trim()) || (qItem && qItem.title) || 'YouTube Shorts';
      var channel = (m.channel && m.channel.trim()) || 'YouTube Shorts';
      var views = (m.views && m.views.trim()) || (qItem && qItem.views) || '';
      var desc = (m.description && m.description.trim()) || '';
      var chUrl = (m.channelUrl && /^https?:\\/\\//i.test(m.channelUrl)) ? m.channelUrl : 'https://www.youtube.com/';

      if (avatarEl) avatarEl.textContent = (channel.replace(/^@/, '').charAt(0) || 'Y').toUpperCase();
      if (channelEl) {
        channelEl.textContent = channel;
        channelEl.setAttribute('data-yt-nav', chUrl);
        channelEl.setAttribute('href', '/proxy/https/' + chUrl.replace(/^https?:\\/\\//i, ''));
      }
      if (titleEl) titleEl.textContent = title;
      if (detailsTitleEl) detailsTitleEl.textContent = title;
      if (detailsMetaEl) detailsMetaEl.textContent = [channel, m.subscribers || '', views].filter(Boolean).join(' · ') || 'YouTube Shorts';
      if (detailsDescEl) detailsDescEl.textContent = desc || 'Watch this Short on YouTube or browse the Up Next queue below.';

      document.title = (title === 'YouTube Shorts' ? 'Shorts' : title) + ' - YouTube';
      postToHost({
        type: 'LINWIZE_PROXY_TITLE',
        title: document.title,
        url: 'https://www.youtube.com/shorts/' + vid
      });

      if (likeBtn) likeBtn.classList.toggle('is-active', Boolean(likedMap[vid]));
      if (dislikeBtn) dislikeBtn.classList.toggle('is-active', Boolean(dislikedMap[vid]));
      if (likeLabel) likeLabel.textContent = likedMap[vid] ? 'Liked' : 'Like';
    }

    function renderQueueList() {
      if (!queueListEl) return;
      queueListEl.textContent = '';
      if (queueHeadingEl) {
        var curIdx = -1;
        for (var k = 0; k < queue.length; k++) {
          if (queue[k].videoId === currentVideoId) { curIdx = k; break; }
        }
        queueHeadingEl.textContent = 'Up Next Shorts (' + (curIdx >= 0 ? (curIdx + 1) + ' / ' : '') + queue.length + ')';
      }
      for (var i = 0; i < queue.length; i++) {
        (function(item) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'yt-queue-item' + (item.videoId === currentVideoId ? ' is-current' : '');
          btn.setAttribute('data-short-id', item.videoId);

          var img = document.createElement('img');
          img.className = 'yt-queue-thumb';
          img.alt = item.title || 'Short thumbnail';
          img.loading = 'lazy';
          img.src = '/proxy/https/i.ytimg.com/vi/' + encodeURIComponent(item.videoId) + '/hqdefault.jpg';

          var info = document.createElement('div');
          info.className = 'yt-queue-info';

          var t = document.createElement('div');
          t.className = 'yt-queue-item-title';
          t.textContent = item.title || 'YouTube Short';

          var v = document.createElement('div');
          v.className = 'yt-queue-item-views';
          v.textContent = item.views || 'YouTube Shorts';

          info.appendChild(t);
          info.appendChild(v);
          btn.appendChild(img);
          btn.appendChild(info);
          btn.addEventListener('click', function() {
            loadShort(item.videoId, false);
          });
          queueListEl.appendChild(btn);
        })(queue[i]);
      }
    }

    function fetchShortMetadata(vid) {
      if (!VIDEO_ID_RE.test(vid)) return;
      if (metaCache[vid] && metaCache[vid].channel) {
        if (currentVideoId === vid) renderMetaUi(vid);
        return;
      }
      fetch('/api/yt-video-info?v=' + encodeURIComponent(vid))
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(info) {
          if (!info || !info.title) return;
          metaCache[vid] = {
            videoId: vid,
            title: String(info.title || '').trim(),
            channel: String(info.channel || '').trim(),
            channelUrl: String(info.channelUrl || '').trim(),
            views: String(info.views || '').trim(),
            subscribers: String(info.subscribers || '').trim(),
            description: String(info.description || '').trim()
          };
          if (currentVideoId === vid) renderMetaUi(vid);
        })
        .catch(function() {});
    }

    function fetchMoreShortsIfNeeded() {
      if (loadingFeedPage || nextFeedPage > 8) return;
      var curIdx = -1;
      for (var i = 0; i < queue.length; i++) {
        if (queue[i].videoId === currentVideoId) { curIdx = i; break; }
      }
      if (queue.length >= 6 && curIdx >= 0 && curIdx < queue.length - 4) return;
      loadingFeedPage = true;
      var pageToFetch = nextFeedPage++;
      fetch('/api/yt-shorts-feed?page=' + pageToFetch)
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(data) {
          if (!data || !Array.isArray(data.shorts)) return;
          var existingIds = {};
          for (var i = 0; i < queue.length; i++) existingIds[queue[i].videoId] = true;
          var added = false;
          for (var j = 0; j < data.shorts.length; j++) {
            var item = data.shorts[j];
            if (item && VIDEO_ID_RE.test(item.videoId || '') && !existingIds[item.videoId]) {
              existingIds[item.videoId] = true;
              queue.push({
                videoId: item.videoId,
                title: String(item.title || 'YouTube Short').slice(0, 140),
                views: String(item.views || '').slice(0, 64),
                thumbnail: '/proxy/https/i.ytimg.com/vi/' + encodeURIComponent(item.videoId) + '/hqdefault.jpg'
              });
              added = true;
            }
          }
          if (added) renderQueueList();
        })
        .catch(function() {})
        .finally(function() { loadingFeedPage = false; });
    }

    function tryStreamFallback(vid) {
      if (currentVideoId !== vid) return;
      fetch('/api/yt-stream?v=' + encodeURIComponent(vid))
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(info) {
          if (currentVideoId !== vid) return;
          if (info && info.available && info.streamEndpoint) {
            playerHostEl.textContent = '';
            var video = document.createElement('video');
            video.className = 'yt-shorts-stream-video';
            video.setAttribute('controls', 'true');
            video.setAttribute('autoplay', 'true');
            video.setAttribute('playsinline', 'true');
            video.setAttribute('loop', 'true');
            video.src = info.streamEndpoint;
            video.muted = Boolean(tabMuted || systemVolume <= 0);
            playerHostEl.appendChild(video);
            try { video.play().catch(function() {}); } catch (e) {}
            if (errorBarEl) errorBarEl.classList.remove('is-visible');
          } else {
            if (errorMsgEl) errorMsgEl.textContent = 'This Short cannot play embedded.';
            if (errorBarEl) errorBarEl.classList.add('is-visible');
          }
        })
        .catch(function() {
          if (currentVideoId === vid && errorBarEl) errorBarEl.classList.add('is-visible');
        });
    }

    var activeMsgHandler = null;
    function mountEmbedForShort(vid) {
      if (!playerHostEl || !VIDEO_ID_RE.test(vid)) return;
      if (activeMsgHandler) {
        window.removeEventListener('message', activeMsgHandler);
        activeMsgHandler = null;
      }
      if (errorBarEl) errorBarEl.classList.remove('is-visible');
      playerHostEl.textContent = '';
      playerHostEl.setAttribute('data-video-id', vid);
      if (cardEl) {
        cardEl.setAttribute('data-video-id', vid);
        cardEl.style.backgroundImage = "url('/proxy/https/i.ytimg.com/vi/" + encodeURIComponent(vid) + "/hqdefault.jpg')";
      }

      var nested = isNestedInCrossOriginTop();
      var iframe = document.createElement('iframe');
      iframe.className = 'yt-shorts-iframe';
      iframe.id = 'yt-shorts-iframe';
      iframe.title = 'YouTube Shorts video player';
      iframe.setAttribute('data-video-id', vid);
      iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen');
      iframe.setAttribute('allowfullscreen', '');
      iframe.src = buildEmbedUrl(vid);

      if (!nested) {
        activeMsgHandler = function(ev) {
          if (currentVideoId !== vid || !iframe.isConnected) return;
          if (ev.origin !== 'https://www.youtube.com' && ev.origin !== 'https://www.youtube-nocookie.com') return;
          if (iframe.contentWindow && ev.source !== iframe.contentWindow) return;
          try {
            var payload = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
            if (!payload || typeof payload !== 'object') return;
            if (payload.event === 'onReady' || payload.event === 'infoDelivery') {
              if (iframe.getAttribute('data-yt-api-ready') !== 'true') {
                iframe.setAttribute('data-yt-api-ready', 'true');
                sendIframeAudioState(iframe);
              }
            } else if (payload.event === 'onError') {
              var code = Number(payload.info);
              if (code === 101 || code === 150 || code === 152 || code === 153 || code === 100 || code === 5) {
                tryStreamFallback(vid);
              }
            }
          } catch (e) {}
        };
        window.addEventListener('message', activeMsgHandler);
        iframe.addEventListener('load', function() {
          try {
            if (iframe.contentWindow) {
              iframe.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1 }), '*');
            }
          } catch (e) {}
        });
      }

      playerHostEl.appendChild(iframe);
    }

    function loadShort(vid, isInitial) {
      if (!VIDEO_ID_RE.test(vid)) return;
      currentVideoId = vid;
      window.__LINWIZE_PROXY_URL__ = 'https://www.youtube.com/shorts/' + vid;
      recordSeen(vid);

      try {
        var nextProxyPath = '/proxy/https/www.youtube.com/shorts/' + vid;
        if (window.location.pathname !== nextProxyPath) {
          window.history.replaceState(null, '', nextProxyPath);
        }
      } catch (e) {}

      mountEmbedForShort(vid);
      renderMetaUi(vid);
      renderQueueList();
      fetchShortMetadata(vid);
      fetchMoreShortsIfNeeded();

      postToHost({
        type: 'LINWIZE_PROXY_URL_CHANGE',
        url: 'https://www.youtube.com/shorts/' + vid,
        title: document.title,
        replace: Boolean(isInitial)
      });
    }

    function stepShort(direction) {
      if (!queue.length) return;
      var seenHist = getSeenHistory();
      if (direction === 'prev' && seenHist.length >= 2) {
        var curHistIdx = seenHist.lastIndexOf(currentVideoId);
        if (curHistIdx > 0) {
          var prevId = seenHist[curHistIdx - 1];
          if (prevId && prevId !== currentVideoId) {
            loadShort(prevId, false);
            return;
          }
        }
      }
      var idx = -1;
      for (var i = 0; i < queue.length; i++) {
        if (queue[i].videoId === currentVideoId) { idx = i; break; }
      }
      var nextIdx;
      if (idx === -1) {
        nextIdx = direction === 'prev' ? queue.length - 1 : 0;
      } else {
        nextIdx = direction === 'prev'
          ? (idx - 1 + queue.length) % queue.length
          : (idx + 1) % queue.length;
      }
      var target = queue[nextIdx];
      if (target && target.videoId && target.videoId !== currentVideoId) {
        loadShort(target.videoId, false);
      }
    }

    // Wire Masthead, Guide, Actions, Nav, Keyboard, Wheel, and Touch
    var guideToggle = document.getElementById('yt-guide-toggle');
    var fullGuide = document.getElementById('yt-full-guide');
    var guideBackdrop = document.getElementById('yt-guide-backdrop');
    function setGuideOpen(open) {
      if (fullGuide) fullGuide.classList.toggle('is-open', open);
      if (guideBackdrop) guideBackdrop.classList.toggle('is-open', open);
    }
    if (guideToggle) guideToggle.addEventListener('click', function() { setGuideOpen(!(fullGuide && fullGuide.classList.contains('is-open'))); });
    if (guideBackdrop) guideBackdrop.addEventListener('click', function() { setGuideOpen(false); });

    var searchForm = document.getElementById('yt-search-form');
    var searchInput = document.getElementById('yt-search-input');
    if (searchForm) {
      searchForm.addEventListener('submit', function(ev) {
        ev.preventDefault();
        var q = searchInput ? searchInput.value.trim() : '';
        if (!q) return;
        navigateUpstream('https://www.youtube.com/results?search_query=' + encodeURIComponent(q), q + ' - YouTube');
      });
    }

    var themeToggle = document.getElementById('yt-theme-toggle');
    if (themeToggle) {
      themeToggle.addEventListener('click', function() {
        var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        document.documentElement.setAttribute('data-theme', isDark ? 'light' : 'dark');
      });
    }

    document.addEventListener('click', function(ev) {
      var target = ev.target;
      var navEl = target && target.closest ? target.closest('[data-yt-nav]') : null;
      if (!navEl) return;
      ev.preventDefault();
      var dest = navEl.getAttribute('data-yt-nav');
      var navTitle = navEl.getAttribute('data-yt-title') || navEl.textContent || 'YouTube';
      if (dest) navigateUpstream(dest, navTitle.trim());
    });

    var navPrev = document.getElementById('yt-nav-prev');
    var navNext = document.getElementById('yt-nav-next');
    if (navPrev) navPrev.addEventListener('click', function() { stepShort('prev'); });
    if (navNext) navNext.addEventListener('click', function() { stepShort('next'); });

    var miniShortsBtn = document.getElementById('yt-mini-shorts-btn');
    var guideShortsBtn = document.getElementById('yt-guide-shorts-btn');
    if (miniShortsBtn) miniShortsBtn.addEventListener('click', function() { stepShort('next'); });
    if (guideShortsBtn) guideShortsBtn.addEventListener('click', function() { setGuideOpen(false); stepShort('next'); });

    if (likeBtn) {
      likeBtn.addEventListener('click', function() {
        likedMap[currentVideoId] = !likedMap[currentVideoId];
        if (likedMap[currentVideoId]) dislikedMap[currentVideoId] = false;
        renderMetaUi(currentVideoId);
      });
    }
    if (dislikeBtn) {
      dislikeBtn.addEventListener('click', function() {
        dislikedMap[currentVideoId] = !dislikedMap[currentVideoId];
        if (dislikedMap[currentVideoId]) likedMap[currentVideoId] = false;
        renderMetaUi(currentVideoId);
      });
    }

    var detailsBtn = document.getElementById('yt-btn-details');
    var detailsClose = document.getElementById('yt-details-close');
    if (detailsBtn && detailsPanelEl) {
      detailsBtn.addEventListener('click', function() {
        var nextOpen = !detailsPanelEl.classList.contains('is-open');
        detailsPanelEl.classList.toggle('is-open', nextOpen);
        detailsBtn.classList.toggle('is-active', nextOpen);
      });
    }
    if (detailsClose && detailsPanelEl) {
      detailsClose.addEventListener('click', function() {
        detailsPanelEl.classList.remove('is-open');
        if (detailsBtn) detailsBtn.classList.remove('is-active');
      });
    }

    var shareBtn = document.getElementById('yt-btn-share');
    if (shareBtn) {
      shareBtn.addEventListener('click', function() {
        var shareUrl = 'https://www.youtube.com/shorts/' + currentVideoId;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(shareUrl).then(function() {
            showToast('Link copied to clipboard');
          }).catch(function() {
            showToast(shareUrl);
          });
        } else {
          showToast(shareUrl);
        }
      });
    }

    var watchBtn = document.getElementById('yt-btn-watch');
    if (watchBtn) {
      watchBtn.addEventListener('click', function() {
        navigateUpstream('https://www.youtube.com/watch?v=' + currentVideoId, document.title);
      });
    }
    var errWatchBtn = document.getElementById('yt-error-watch-btn');
    var errNextBtn = document.getElementById('yt-error-next-btn');
    if (errWatchBtn) errWatchBtn.addEventListener('click', function() { navigateUpstream('https://www.youtube.com/watch?v=' + currentVideoId, document.title); });
    if (errNextBtn) errNextBtn.addEventListener('click', function() { stepShort('next'); });

    window.addEventListener('keydown', function(ev) {
      var tag = (ev.target && ev.target.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      var mod = ev.ctrlKey || ev.metaKey;
      var k = String(ev.key || '');
      var lower = k.toLowerCase();
      if (k === 'F12' || (ev.altKey && !mod && (k === 'ArrowLeft' || k === 'ArrowRight')) || (mod && (lower === 'l' || lower === 'r' || lower === 't' || lower === 'w'))) {
        if (k === 'F12' || lower === 'l' || ev.altKey) ev.preventDefault();
        postToHost({
          type: 'LINWIZE_PROXY_SHORTCUT',
          key: k,
          ctrlKey: Boolean(ev.ctrlKey),
          metaKey: Boolean(ev.metaKey),
          shiftKey: Boolean(ev.shiftKey),
          altKey: Boolean(ev.altKey)
        });
        return;
      }
      if (k === 'ArrowDown' || k === 'PageDown') {
        ev.preventDefault();
        stepShort('next');
      } else if (k === 'ArrowUp' || k === 'PageUp') {
        ev.preventDefault();
        stepShort('prev');
      }
    });

    window.addEventListener('wheel', function(ev) {
      if (Math.abs(ev.deltaY || 0) < 28) return;
      var target = ev.target;
      if (target && target.closest && target.closest('#yt-details-panel, #yt-full-guide')) return;
      var now = Date.now();
      if (now - lastWheelAt < 550) return;
      lastWheelAt = now;
      stepShort(ev.deltaY > 0 ? 'next' : 'prev');
    }, { passive: true });

    var touchStartY = 0;
    window.addEventListener('touchstart', function(ev) {
      if (ev.touches && ev.touches.length === 1) touchStartY = ev.touches[0].clientY;
    }, { passive: true });
    window.addEventListener('touchend', function(ev) {
      if (!touchStartY || !ev.changedTouches || !ev.changedTouches.length) return;
      var delta = touchStartY - ev.changedTouches[0].clientY;
      touchStartY = 0;
      if (Math.abs(delta) > 55) stepShort(delta > 0 ? 'next' : 'prev');
    }, { passive: true });

    // Listen to Chrome/Linwize host messages (audio mute/volume, dark mode)
    window.addEventListener('message', function(ev) {
      if (ev.origin !== window.location.origin) return;
      var d = ev.data;
      if (!d || typeof d !== 'object') return;
      if (d.type === 'LINWIZE_AUDIO_CONTROL') {
        if (typeof d.muted === 'boolean') tabMuted = d.muted;
        if (typeof d.volume === 'number' && isFinite(d.volume)) systemVolume = Math.max(0, Math.min(100, d.volume));
        applyAudioState();
      } else if (d.type === 'LINWIZE_DARK_MODE') {
        document.documentElement.setAttribute('data-theme', d.enabled ? 'dark' : 'light');
      }
    });

    // Boot immediately!
    if (currentVideoId) {
      loadShort(currentVideoId, true);
    } else {
      fetch('/api/yt-shorts-feed?page=0')
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(data) {
          if (data && Array.isArray(data.shorts) && data.shorts.length) {
            queue = data.shorts;
            loadShort(queue[0].videoId, true);
          }
        })
        .catch(function() {});
    }

    postToHost({
      type: 'LINWIZE_PROXY_READY',
      url: 'https://www.youtube.com/shorts/' + (currentVideoId || ''),
      title: document.title
    });
  })();
  </script>
</body>
</html>`;
}
