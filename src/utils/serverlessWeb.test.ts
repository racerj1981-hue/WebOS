/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizePublicWebUrl,
  tokenizeMarkdownInline,
  parseJinaReaderMarkdown,
  formatVideoDuration,
  formatCompactViews,
  parsePipedVideoItems,
  extractYouTubeVideosFromMarkdown,
} from './serverlessWeb';

test('sanitizePublicWebUrl allows public http/https URLs and blocks private or script schemes', () => {
  assert.equal(sanitizePublicWebUrl('https://example.com/news'), 'https://example.com/news');
  assert.equal(sanitizePublicWebUrl('/about', 'https://bbc.com/news'), 'https://bbc.com/about');
  assert.equal(sanitizePublicWebUrl('javascript:alert(1)'), null);
  assert.equal(sanitizePublicWebUrl('data:text/html,<h1>x</h1>'), null);
  assert.equal(sanitizePublicWebUrl('http://127.0.0.1:3000/secret'), null);
  assert.equal(sanitizePublicWebUrl('http://localhost/admin'), null);
  assert.equal(sanitizePublicWebUrl('http://192.168.1.5/router'), null);
  assert.equal(sanitizePublicWebUrl('http://169.254.169.254/latest/meta-data/'), null);
});

test('tokenizeMarkdownInline extracts safe clickable links, bold text, and code while neutralizing javascript links', () => {
  const tokens = tokenizeMarkdownInline(
    'Read [BBC News](/news) and [Bad](javascript:alert(1)) with **bold** and `code`',
    'https://www.bbc.com/'
  );
  assert.ok(tokens.some((t) => t.type === 'link' && t.label === 'BBC News' && t.url === 'https://www.bbc.com/news'));
  assert.ok(!tokens.some((t) => t.type === 'link' && t.url.includes('javascript:')));
  assert.ok(tokens.some((t) => t.type === 'strong' && t.text === 'bold'));
  assert.ok(tokens.some((t) => t.type === 'code' && t.text === 'code'));
});

test('parseJinaReaderMarkdown parses title, headings, images, lists, code fences, and links cleanly', () => {
  const sample = [
    'Title: Example Breaking News',
    'URL Source: https://example.com/article',
    'Published Time: Sun, 06 Dec 2026 18:00:00 GMT',
    '',
    'Markdown Content:',
    '# Main Headline',
    'Read the [full story](/details) right here.',
    '![Hero Photo](/hero.jpg)',
    '- First [item](https://example.com/one)',
    '> Notable quote',
    '```js',
    'console.log("hi");',
    '```',
  ].join('\n');

  const page = parseJinaReaderMarkdown(sample, 'https://example.com/fallback');
  assert.equal(page.title, 'Example Breaking News');
  assert.equal(page.url, 'https://example.com/article');
  assert.equal(page.provider, 'jina');
  assert.ok(page.blocks.some((b) => b.type === 'h1' && b.text === 'Main Headline'));
  assert.ok(page.blocks.some((b) => b.type === 'image' && b.src === 'https://example.com/hero.jpg'));
  assert.ok(page.blocks.some((b) => b.type === 'li' && b.plainText.includes('First item')));
  assert.ok(page.blocks.some((b) => b.type === 'blockquote' && b.text === 'Notable quote'));
  assert.ok(page.blocks.some((b) => b.type === 'code' && b.text.includes('console.log')));
  assert.ok(page.links.some((l) => l.url === 'https://example.com/details'));
});

test('parsePipedVideoItems and extractYouTubeVideosFromMarkdown normalize valid 11-char YouTube videos', () => {
  assert.equal(formatVideoDuration(65), '1:05');
  assert.equal(formatVideoDuration(3661), '1:01:01');
  assert.equal(formatCompactViews(1520000), '1.5M views');
  assert.equal(formatCompactViews(8400), '8.4K views');

  const piped = parsePipedVideoItems({
    items: [
      {
        url: '/watch?v=dQw4w9WgXcQ',
        title: 'Never Gonna Give You Up',
        uploaderName: 'Rick Astley',
        duration: 213,
        views: 1600000000,
        uploadedDate: '15 years ago',
      },
      {
        url: '/channel/UC12345',
        title: 'Channel Should Be Skipped',
      },
    ],
  });
  assert.equal(piped.length, 1);
  assert.equal(piped[0].videoId, 'dQw4w9WgXcQ');
  assert.equal(piped[0].thumbnailUrl, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  assert.equal(piped[0].durationText, '3:33');
  assert.equal(piped[0].viewsText, '1.6B views');

  const fromMd = extractYouTubeVideosFromMarkdown(
    '[Minecraft Survival Guide](https://www.youtube.com/watch?v=Q2yOBzD7QqY) and [Short](https://www.youtube.com/shorts/V0bVpS9KOSQ)'
  );
  assert.equal(fromMd.length, 2);
  assert.equal(fromMd[0].videoId, 'Q2yOBzD7QqY');
  assert.equal(fromMd[1].videoId, 'V0bVpS9KOSQ');
});
