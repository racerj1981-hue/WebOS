/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ZERO_BACKEND_WEB_APPS,
  PLAYGROUND_STARTER_TEMPLATES,
  classifyLocalPreviewFile,
  parseYouTubeEmbedInput,
  buildPlaygroundSrcDoc,
} from './serverlessChromeApps';

test('parseYouTubeEmbedInput extracts valid 11-char IDs from URLs and raw IDs and rejects unsafe strings', () => {
  assert.deepEqual(parseYouTubeEmbedInput('dQw4w9WgXcQ'), {
    videoId: 'dQw4w9WgXcQ',
    embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0',
  });
  assert.equal(
    parseYouTubeEmbedInput('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s')?.videoId,
    'dQw4w9WgXcQ'
  );
  assert.equal(
    parseYouTubeEmbedInput('https://youtu.be/dQw4w9WgXcQ')?.videoId,
    'dQw4w9WgXcQ'
  );
  assert.equal(
    parseYouTubeEmbedInput('https://www.youtube.com/shorts/dQw4w9WgXcQ')?.videoId,
    'dQw4w9WgXcQ'
  );
  assert.equal(parseYouTubeEmbedInput('javascript:alert(1)'), null);
  assert.equal(parseYouTubeEmbedInput('https://evil.example/watch?v=dQw4w9WgXcQ'), null);
});

test('classifyLocalPreviewFile classifies common local browser-previewable formats cleanly', () => {
  assert.equal(classifyLocalPreviewFile('photo.png', 'image/png'), 'image');
  assert.equal(classifyLocalPreviewFile('clip.mp4', 'video/mp4'), 'video');
  assert.equal(classifyLocalPreviewFile('song.mp3', 'audio/mpeg'), 'audio');
  assert.equal(classifyLocalPreviewFile('report.pdf', 'application/pdf'), 'pdf');
  assert.equal(classifyLocalPreviewFile('demo.html', 'text/html'), 'html');
  assert.equal(classifyLocalPreviewFile('notes.md', ''), 'text');
  assert.equal(classifyLocalPreviewFile('archive.exe', 'application/octet-stream'), 'unsupported');
});

test('buildPlaygroundSrcDoc escapes closing style/script tags cleanly and includes user code', () => {
  const doc = buildPlaygroundSrcDoc('<h1>Hi</h1>', 'body{color:red}</style>', 'console.log("</script>")');
  assert.ok(doc.includes('<h1>Hi</h1>'));
  assert.ok(doc.includes('<\\/style>'));
  assert.ok(doc.includes('<\\/script>'));
  assert.ok(ZERO_BACKEND_WEB_APPS.length >= 6);
  assert.ok(PLAYGROUND_STARTER_TEMPLATES.length >= 3);
});
