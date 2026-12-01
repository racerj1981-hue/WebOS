import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidYouTubeVideoId,
  isBareYouTubeShortsUrl,
  extractYouTubeShortIdFromUrl,
  escapeHtmlText,
  safeSerializeJsonForInlineScript,
  extractShortVideoIdFromLockup,
  extractShortsQueueFromLockups,
  buildYouTubeShortsRedirectProxyPath,
  buildYouTubeShortsEmbedUrl,
  pickNextShortVideoId,
  pickMostVisibleReelIndex,
} from './youtubeShorts';
import { renderYouTubeShortsPageHtml } from './youtubeShortsPage';

describe('youtubeShorts utilities', () => {
  it('validates 11-character YouTube video IDs strictly', () => {
    assert.equal(isValidYouTubeVideoId('Nk4OnWIvdNA'), true);
    assert.equal(isValidYouTubeVideoId('a_B-1234567'), true);
    assert.equal(isValidYouTubeVideoId('tooShort'), false);
    assert.equal(isValidYouTubeVideoId('Nk4OnWIvdNA/../../etc'), false);
    assert.equal(isValidYouTubeVideoId('Nk4OnWIvdNA?x=1'), false);
    assert.equal(isValidYouTubeVideoId(''), false);
    assert.equal(isValidYouTubeVideoId(null), false);
  });

  it('detects bare YouTube /shorts URLs without matching specific Shorts or other hosts', () => {
    assert.equal(isBareYouTubeShortsUrl('https://www.youtube.com/shorts'), true);
    assert.equal(isBareYouTubeShortsUrl('https://www.youtube.com/shorts/'), true);
    assert.equal(isBareYouTubeShortsUrl('https://m.youtube.com/shorts?feature=share'), true);
    assert.equal(isBareYouTubeShortsUrl('https://www.youtube.com/shorts/Nk4OnWIvdNA'), false);
    assert.equal(isBareYouTubeShortsUrl('https://www.youtube.com/watch?v=Nk4OnWIvdNA'), false);
    assert.equal(isBareYouTubeShortsUrl('https://example.com/shorts'), false);
    assert.equal(isBareYouTubeShortsUrl('javascript:alert(1)'), false);
  });

  it('extracts valid 11-char Short IDs only from trusted YouTube Shorts URLs', () => {
    assert.equal(extractYouTubeShortIdFromUrl('https://www.youtube.com/shorts/V0bVpS9KOSQ'), 'V0bVpS9KOSQ');
    assert.equal(extractYouTubeShortIdFromUrl('https://m.youtube.com/shorts/wWN1CPsMgB4?feature=share'), 'wWN1CPsMgB4');
    assert.equal(extractYouTubeShortIdFromUrl('https://www.youtube.com/shorts/'), null);
    assert.equal(extractYouTubeShortIdFromUrl('https://www.youtube.com/watch?v=V0bVpS9KOSQ'), null);
    assert.equal(extractYouTubeShortIdFromUrl('https://evil-youtube.com/shorts/V0bVpS9KOSQ'), null);
    assert.equal(extractYouTubeShortIdFromUrl('https://www.youtube.com/shorts/bad'), null);
  });

  it('safely escapes HTML and inline script JSON against XSS breakout', () => {
    assert.equal(escapeHtmlText('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
    const serialized = safeSerializeJsonForInlineScript({ title: '</script><img src=x onerror=alert(1)>' });
    assert.equal(serialized.includes('</script>'), false);
    assert.ok(serialized.includes('\\u003c/script\\u003e'));
  });

  it('extracts deduplicated valid Shorts items from lockup view models', () => {
    const lockups = [
      {
        entityId: 'shorts-lockup-Nk4OnWIvdNA',
        onTap: {
          innertubeCommand: {
            reelWatchEndpoint: { videoId: 'Nk4OnWIvdNA' },
            commandMetadata: { webCommandMetadata: { url: '/shorts/Nk4OnWIvdNA' } },
          },
        },
        overlayMetadata: {
          primaryText: { content: 'Gym Highlight' },
          secondaryText: { content: '2.1M views' },
        },
        thumbnail: { sources: [{ url: 'https://i.ytimg.com/vi/Nk4OnWIvdNA/oar2.jpg' }] },
      },
      {
        // Duplicate ID should be skipped
        onTap: {
          innertubeCommand: {
            commandMetadata: { webCommandMetadata: { url: '/shorts/Nk4OnWIvdNA' } },
          },
        },
      },
      {
        // Malicious / invalid ID should be ignored
        onTap: {
          innertubeCommand: {
            reelWatchEndpoint: { videoId: '../bad' },
          },
        },
      },
      {
        onTap: {
          innertubeCommand: {
            commandMetadata: { webCommandMetadata: { url: '/shorts/qbraURNSRAM?feature=share' } },
          },
        },
        overlayMetadata: {
          primaryText: { content: 'Anatoly Cleaner Prank' },
          secondaryText: { content: '12M views' },
        },
      },
    ];

    assert.equal(extractShortVideoIdFromLockup(lockups[0]), 'Nk4OnWIvdNA');
    assert.equal(extractShortVideoIdFromLockup(lockups[2]), '');

    const queue = extractShortsQueueFromLockups(lockups, 10);
    assert.equal(queue.length, 2);
    assert.deepEqual(queue[0], {
      videoId: 'Nk4OnWIvdNA',
      title: 'Gym Highlight',
      views: '2.1M views',
      thumbnail: 'https://i.ytimg.com/vi/Nk4OnWIvdNA/oar2.jpg',
    });
    assert.equal(queue[1].videoId, 'qbraURNSRAM');
    assert.equal(queue[1].thumbnail, 'https://i.ytimg.com/vi/qbraURNSRAM/hqdefault.jpg');
  });

  it('builds safe Shorts redirect paths and clean single-video embed URLs with controls=1&fs=1', () => {
    assert.equal(
      buildYouTubeShortsRedirectProxyPath('Nk4OnWIvdNA'),
      '/proxy/https/www.youtube.com/shorts/Nk4OnWIvdNA'
    );
    assert.equal(buildYouTubeShortsRedirectProxyPath('../../evil'), null);

    const embed = buildYouTubeShortsEmbedUrl('Nk4OnWIvdNA', {
      origin: 'http://localhost:3000',
      muted: true,
    });
    assert.ok(embed);
    assert.ok(embed.startsWith('https://www.youtube.com/embed/Nk4OnWIvdNA?'));
    assert.equal(embed.includes('playlist='), false);
    assert.ok(embed.includes('controls=1'));
    assert.ok(embed.includes('fs=1'));
    assert.ok(embed.includes('enablejsapi=1'));
    assert.ok(embed.includes('mute=1'));
    assert.ok(embed.includes('origin=http%3A%2F%2Flocalhost%3A3000'));

    const nestedEmbed = buildYouTubeShortsEmbedUrl('Nk4OnWIvdNA', {
      origin: 'https://preview.example.com',
      nestedCrossOrigin: true,
    });
    assert.ok(nestedEmbed);
    assert.equal(nestedEmbed.includes('enablejsapi=1'), false);
    assert.equal(nestedEmbed.includes('origin='), false);
    assert.equal(nestedEmbed.includes('playlist='), false);
    assert.ok(nestedEmbed.includes('controls=1'));

    const proxyEmbed = buildYouTubeShortsEmbedUrl('Nk4OnWIvdNA', { useNoCookieProxy: true });
    assert.ok(proxyEmbed?.startsWith('/proxy/https/www.youtube-nocookie.com/embed/Nk4OnWIvdNA?'));
    assert.equal(buildYouTubeShortsEmbedUrl('bad-id'), null);
  });

  it('renders a safe, self-contained YouTube Shorts HTML page with referrer policy and escaped payload', () => {
    const html = renderYouTubeShortsPageHtml({
      initialVideoId: 'V0bVpS9KOSQ',
      initialMeta: {
        videoId: 'V0bVpS9KOSQ',
        title: 'Basketball <script>alert(1)</script> Highlight',
        channel: '@NasirTucker',
        channelUrl: 'https://www.youtube.com/@NasirTucker',
        views: '1.2K views',
      },
      initialQueue: [
        {
          videoId: 'V0bVpS9KOSQ',
          title: 'Basketball Highlight',
          views: '1.2K views',
          thumbnail: 'https://i.ytimg.com/vi/V0bVpS9KOSQ/hqdefault.jpg',
        },
        {
          videoId: 'wWN1CPsMgB4',
          title: 'Rush Hour Clip',
          views: '5K views',
          thumbnail: 'https://i.ytimg.com/vi/wWN1CPsMgB4/hqdefault.jpg',
        },
        {
          videoId: '../evil',
          title: 'Bad Entry',
          views: '0 views',
          thumbnail: '',
        },
      ],
    });
    assert.ok(html.includes('<meta name="referrer" content="strict-origin-when-cross-origin" />'));
    assert.ok(html.includes('data-video-id="V0bVpS9KOSQ"'));
    assert.ok(html.includes('wWN1CPsMgB4'));
    assert.equal(html.includes('../evil'), false);
    assert.equal(html.includes('<script>alert(1)</script>'), false);
    assert.ok(html.includes('Basketball &lt;script&gt;alert(1)&lt;/script&gt; Highlight'));
    assert.ok(html.includes("referrerpolicy', 'strict-origin-when-cross-origin'"));
    assert.ok(html.includes("allowfullscreen', ''"));
  });

  it('steps forward and backward cleanly across the Shorts queue', () => {
    const queue = ['Nk4OnWIvdNA', 'qbraURNSRAM', 'tcTI0QyRMBI', 'Nk4OnWIvdNA'];
    assert.equal(pickNextShortVideoId(queue, 'Nk4OnWIvdNA', 'next'), 'qbraURNSRAM');
    assert.equal(pickNextShortVideoId(queue, 'tcTI0QyRMBI', 'next'), 'Nk4OnWIvdNA');
    assert.equal(pickNextShortVideoId(queue, 'Nk4OnWIvdNA', 'prev'), 'tcTI0QyRMBI');
    assert.equal(pickNextShortVideoId(queue, 'unknownId11', 'next'), 'Nk4OnWIvdNA');
    assert.equal(pickNextShortVideoId(queue, 'unknownId11', 'prev'), 'tcTI0QyRMBI');
    assert.equal(pickNextShortVideoId(['Nk4OnWIvdNA'], 'Nk4OnWIvdNA', 'next'), null);
    assert.equal(pickNextShortVideoId([], 'Nk4OnWIvdNA', 'next'), null);
  });

  it('selects the most visible reel in the viewport instead of an off-screen reel #0', () => {
    // Reel 0 scrolled off top, Reel 1 centered in viewport, Reel 2 below fold
    const idx = pickMostVisibleReelIndex(
      [
        { top: -760, bottom: -36, height: 724, isActive: false },
        { top: 56, bottom: 780, height: 724, isActive: false },
        { top: 840, bottom: 1564, height: 724, isActive: false },
      ],
      820
    );
    assert.equal(idx, 1);

    // Returns -1 when no reels intersect the viewport
    assert.equal(
      pickMostVisibleReelIndex([{ top: -900, bottom: -100, height: 800 }], 820),
      -1
    );
  });
});
