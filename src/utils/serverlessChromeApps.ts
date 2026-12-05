/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type ZeroBackendAppCategory = 'creative' | 'dev' | 'knowledge' | 'tools';

export interface ZeroBackendWebApp {
  id: string;
  name: string;
  description: string;
  url: string;
  category: ZeroBackendAppCategory;
  badge: string;
  accentHex: string;
  isInternal?: boolean;
}

export const ZERO_BACKEND_WEB_APPS: ZeroBackendWebApp[] = [
  {
    id: 'chrome-playground',
    name: 'Live HTML / CSS / JS Playground',
    description: 'Write and preview interactive webpages right inside Chrome with zero server needed.',
    url: 'chrome://playground',
    category: 'dev',
    badge: 'Offline',
    accentHex: '#1a73e8',
    isInternal: true,
  },
  {
    id: 'photopea',
    name: 'Photopea Photo Editor',
    description: 'Full layered Photoshop-style PSD, PNG, and vector editor running 100% in your browser.',
    url: 'https://www.photopea.com/',
    category: 'creative',
    badge: 'Direct Embed',
    accentHex: '#18a497',
  },
  {
    id: 'excalidraw',
    name: 'Excalidraw Whiteboard',
    description: 'Hand-drawn diagrams, flowcharts, and architecture sketches with local browser storage.',
    url: 'https://excalidraw.com/',
    category: 'creative',
    badge: 'Direct Embed',
    accentHex: '#6965db',
  },
  {
    id: 'desmos',
    name: 'Desmos Graphing Calculator',
    description: 'Real-time interactive math graphing, sliders, and geometry explorer.',
    url: 'https://www.desmos.com/calculator',
    category: 'tools',
    badge: 'Direct Embed',
    accentHex: '#2f72dc',
  },
  {
    id: 'wikipedia',
    name: 'Wikipedia Encyclopedia',
    description: 'Browse millions of free encyclopedia articles natively with direct iframe & Reader Mode.',
    url: 'https://en.wikipedia.org/wiki/Main_Page',
    category: 'knowledge',
    badge: 'Direct Embed',
    accentHex: '#4b5563',
  },
  {
    id: 'openstreetmap',
    name: 'OpenStreetMap Explorer',
    description: 'Interactive open-source global map viewer without needing an API key or backend.',
    url: 'https://www.openstreetmap.org/export/embed.html?bbox=-122.52%2C37.70%2C-122.35%2C37.82&layer=mapnik',
    category: 'tools',
    badge: 'Direct Embed',
    accentHex: '#7ebc6f',
  },
  {
    id: 'archive',
    name: 'Internet Archive',
    description: 'Free digital library of Wayback Machine snapshots, retro software, books, and audio.',
    url: 'https://archive.org/',
    category: 'knowledge',
    badge: 'Direct Embed',
    accentHex: '#d97706',
  },
  {
    id: 'onecompiler',
    name: 'OneCompiler Code Studio',
    description: 'Run HTML, Python, JavaScript, and C++ snippets right inside your Chrome tab.',
    url: 'https://onecompiler.com/html',
    category: 'dev',
    badge: 'Direct Embed',
    accentHex: '#0ea5e9',
  },
];

export type LocalPreviewKind = 'image' | 'video' | 'audio' | 'pdf' | 'html' | 'text' | 'unsupported';

export function classifyLocalPreviewFile(fileName: string, mimeType: string): LocalPreviewKind {
  const mime = (mimeType || '').toLowerCase().trim();
  const ext = (fileName.split('.').pop() || '').toLowerCase();

  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico'].includes(ext)) {
    return 'image';
  }
  if (mime.startsWith('video/') || ['mp4', 'webm', 'ogg', 'mov'].includes(ext)) {
    return 'video';
  }
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'flac', 'aac', 'm4a'].includes(ext)) {
    return 'audio';
  }
  if (mime === 'application/pdf' || ext === 'pdf') {
    return 'pdf';
  }
  if (mime === 'text/html' || ext === 'html' || ext === 'htm') {
    return 'html';
  }
  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    ['txt', 'md', 'json', 'js', 'ts', 'tsx', 'jsx', 'css', 'csv', 'xml', 'yml', 'yaml', 'py', 'log'].includes(ext)
  ) {
    return 'text';
  }
  return 'unsupported';
}

const YT_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

export function parseYouTubeEmbedInput(rawInput: string): { videoId: string; embedUrl: string } | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (YT_ID_RE.test(trimmed)) {
    return {
      videoId: trimmed,
      embedUrl: `https://www.youtube-nocookie.com/embed/${trimmed}?autoplay=1&rel=0`,
    };
  }

  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProto);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    let candidate = '';

    if (host === 'youtu.be') {
      candidate = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname === '/watch') {
        candidate = parsed.searchParams.get('v') || '';
      } else {
        const match = parsed.pathname.match(/^\/(?:shorts|embed|live|v)\/([a-zA-Z0-9_-]{11})/);
        if (match) candidate = match[1];
      }
    }

    if (YT_ID_RE.test(candidate)) {
      return {
        videoId: candidate,
        embedUrl: `https://www.youtube-nocookie.com/embed/${candidate}?autoplay=1&rel=0`,
      };
    }
  } catch {
    return null;
  }

  return null;
}

export interface PlaygroundTemplate {
  id: string;
  name: string;
  html: string;
  css: string;
  js: string;
}

export const PLAYGROUND_STARTER_TEMPLATES: PlaygroundTemplate[] = [
  {
    id: 'interactive-clock',
    name: 'Live Digital Clock',
    html: `<main class="card">
  <span class="tag">Running Offline in Chrome</span>
  <h1 id="clock">--:--:--</h1>
  <p id="date">Loading date...</p>
  <button id="toggle">Switch 12h / 24h</button>
</main>`,
    css: `* { box-sizing: border-box; font-family: system-ui, sans-serif; }
body {
  margin: 0; min-height: 100vh; display: grid; place-items: center;
  background: linear-gradient(135deg, #0f172a, #1e3a8a);
  color: #f8fafc;
}
.card {
  text-align: center; padding: 2rem 2.5rem; border-radius: 20px;
  background: rgba(255,255,255,0.08); backdrop-filter: blur(12px);
  border: 1px solid rgba(255,255,255,0.16);
}
.tag { font-size: 12px; opacity: 0.8; letter-spacing: 0.08em; text-transform: uppercase; }
h1 { font-size: 3.2rem; margin: 0.5rem 0; font-variant-numeric: tabular-nums; }
button {
  margin-top: 1rem; padding: 0.6rem 1.2rem; border-radius: 999px; border: none;
  background: #38bdf8; color: #0f172a; font-weight: 600; cursor: pointer;
}`,
    js: `let hour12 = true;
const clockEl = document.getElementById('clock');
const dateEl = document.getElementById('date');
function tick() {
  const now = new Date();
  clockEl.textContent = now.toLocaleTimeString([], { hour12 });
  dateEl.textContent = now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}
document.getElementById('toggle').addEventListener('click', () => { hour12 = !hour12; tick(); });
tick();
setInterval(tick, 1000);`,
  },
  {
    id: 'canvas-sparks',
    name: 'Interactive Canvas Sparks',
    html: `<canvas id="stage"></canvas>
<div class="hint">Click or drag anywhere to paint sparks</div>`,
    css: `body { margin: 0; overflow: hidden; background: #090d16; font-family: system-ui, sans-serif; }
canvas { display: block; width: 100vw; height: 100vh; }
.hint {
  position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%);
  color: rgba(255,255,255,0.8); font-size: 13px; pointer-events: none;
  background: rgba(15,23,42,0.7); padding: 6px 14px; border-radius: 999px;
}`,
    js: `const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const sparks = [];
function resize() { canvas.width = innerWidth; canvas.height = innerHeight; }
addEventListener('resize', resize); resize();
function burst(x, y) {
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 1 + Math.random() * 4;
    sparks.push({ x, y, vx: Math.cos(a)*s, vy: Math.sin(a)*s, life: 1, hue: 190 + Math.random()*140 });
  }
}
canvas.addEventListener('pointermove', (e) => { if (e.buttons) burst(e.clientX, e.clientY); });
canvas.addEventListener('pointerdown', (e) => burst(e.clientX, e.clientY));
burst(innerWidth / 2, innerHeight / 2);
function loop() {
  ctx.fillStyle = 'rgba(9,13,22,0.18)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i];
    p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.life -= 0.02;
    if (p.life <= 0) { sparks.splice(i, 1); continue; }
    ctx.fillStyle = 'hsla(' + p.hue + ', 95%, 65%, ' + p.life + ')';
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.2 * p.life, 0, Math.PI * 2); ctx.fill();
  }
  requestAnimationFrame(loop);
}
loop();`,
  },
  {
    id: 'todo-scratchpad',
    name: 'Quick Task Checklist',
    html: `<div class="app">
  <h2>Offline Checklist</h2>
  <form id="form">
    <input id="input" placeholder="Add a task..." required />
    <button type="submit">Add</button>
  </form>
  <ul id="list"></ul>
</div>`,
    css: `body { margin: 0; padding: 2rem; font-family: system-ui, sans-serif; background: #f8fafc; color: #0f172a; }
.app { max-width: 420px; margin: 0 auto; background: white; padding: 1.5rem; border-radius: 16px; box-shadow: 0 10px 30px rgba(0,0,0,0.06); }
form { display: flex; gap: 8px; margin-bottom: 1rem; }
input { flex: 1; padding: 8px 12px; border: 1px solid #cbd5e1; border-radius: 10px; }
button { padding: 8px 14px; border: none; border-radius: 10px; background: #1a73e8; color: white; font-weight: 600; cursor: pointer; }
ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
li { padding: 10px 12px; border-radius: 10px; background: #f1f5f9; cursor: pointer; }
li.done { text-decoration: line-through; opacity: 0.55; }`,
    js: `const list = document.getElementById('list');
const input = document.getElementById('input');
['Try Photopea without a backend', 'Drop a local PDF into Chrome', 'Customize this HTML sandbox'].forEach(addItem);
function addItem(text) {
  const li = document.createElement('li');
  li.textContent = text;
  li.addEventListener('click', () => li.classList.toggle('done'));
  list.appendChild(li);
}
document.getElementById('form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!input.value.trim()) return;
  addItem(input.value.trim());
  input.value = '';
});`,
  },
];

export function buildPlaygroundSrcDoc(html: string, css: string, js: string): string {
  // Escape closing script/style tags inside user code so the template structure never breaks
  const safeCss = css.replace(/<\/style/gi, '<\\/style');
  const safeJs = js.replace(/<\/script/gi, '<\\/script');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>${safeCss}</style>
</head>
<body>
${html}
<script>
try {
${safeJs}
} catch (err) {
  const pre = document.createElement('pre');
  pre.style.cssText = 'position:fixed;bottom:8px;left:8px;right:8px;padding:8px 12px;background:#fef2f2;color:#b91c1c;border:1px solid #fca5a5;border-radius:8px;font:12px monospace;margin:0;';
  pre.textContent = 'Runtime error: ' + (err && err.message ? err.message : String(err));
  document.body.appendChild(pre);
}
</script>
</body>
</html>`;
}
