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
  shouldMountYouTubeShortsPlayer,
  shouldShowFallbackShortsNav,
  isShortsVideoPlaybackNoiseRequest,
  isYouTubeNoiseModulePath,
  buildYouTubeDirectEmbedUrl,
  isPassiveGoogleAuthProbeUrl,
} from './youtubeShorts';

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

  it('waits for Polymer ytd-reel-video-renderer and overlay hydration before mounting Shorts player', () => {
    // Must NOT mount early at 1.2s–5s while Polymer is still booting (even if SSR error text exists)
    assert.equal(
      shouldMountYouTubeShortsPlayer({
        hasReelPlayerContainer: false,
        hasOverlayHydrated: false,
        hasPlayerError: true,
        elapsedSinceLoadMs: 3500,
        elapsedSinceHostMountedMs: 0,
      }),
      false
    );
    // Once reel container AND overlay hydrated, mount promptly after 150ms settle
    assert.equal(
      shouldMountYouTubeShortsPlayer({
        hasReelPlayerContainer: true,
        hasOverlayHydrated: true,
        hasPlayerError: false,
        elapsedSinceLoadMs: 4200,
        elapsedSinceHostMountedMs: 200,
      }),
      true
    );
    // If reel container exists without overlay yet, give Polymer 1200ms to render actions/metadata
    assert.equal(
      shouldMountYouTubeShortsPlayer({
        hasReelPlayerContainer: true,
        hasOverlayHydrated: false,
        hasPlayerError: false,
        elapsedSinceLoadMs: 4200,
        elapsedSinceHostMountedMs: 500,
      }),
      false
    );
    assert.equal(
      shouldMountYouTubeShortsPlayer({
        hasReelPlayerContainer: true,
        hasOverlayHydrated: false,
        hasPlayerError: false,
        elapsedSinceLoadMs: 5500,
        elapsedSinceHostMountedMs: 1300,
      }),
      true
    );
    // Safety ceiling if Polymer completely fails to boot after 12s
    assert.equal(
      shouldMountYouTubeShortsPlayer({
        hasReelPlayerContainer: false,
        hasOverlayHydrated: false,
        hasPlayerError: false,
        elapsedSinceLoadMs: 12500,
        elapsedSinceHostMountedMs: 0,
      }),
      true
    );
  });

  it('suppresses fallback Shorts nav controls while Polymer is booting or when native arrows exist', () => {
    assert.equal(
      shouldShowFallbackShortsNav({
        nativeDownVisible: true,
        hasReelPlayerContainer: true,
        elapsedSinceLoadMs: 9000,
        elapsedSinceHostMountedMs: 5000,
      }),
      false
    );
    assert.equal(
      shouldShowFallbackShortsNav({
        nativeDownVisible: false,
        hasReelPlayerContainer: false,
        elapsedSinceLoadMs: 2500,
        elapsedSinceHostMountedMs: 0,
      }),
      false
    );
    assert.equal(
      shouldShowFallbackShortsNav({
        nativeDownVisible: false,
        hasReelPlayerContainer: true,
        elapsedSinceLoadMs: 4000,
        elapsedSinceHostMountedMs: 800,
      }),
      false
    );
    assert.equal(
      shouldShowFallbackShortsNav({
        nativeDownVisible: false,
        hasReelPlayerContainer: true,
        elapsedSinceLoadMs: 6500,
        elapsedSinceHostMountedMs: 2200,
      }),
      true
    );
  });

  it('silences only Shorts-originated googlevideo /videoplayback requests without touching /watch', () => {
    assert.equal(
      isShortsVideoPlaybackNoiseRequest(
        'https://rr1---sn-q4flrnes.googlevideo.com/videoplayback?itag=18',
        'https://www.youtube.com/shorts/q2TVIiuYCd4'
      ),
      true
    );
    assert.equal(
      isShortsVideoPlaybackNoiseRequest(
        'https://rr1---sn-q4flrnes.googlevideo.com/videoplayback?itag=18',
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      ),
      false
    );
    assert.equal(
      isShortsVideoPlaybackNoiseRequest(
        'https://www.youtube.com/youtubei/v1/reel/reel_item_watch',
        'https://www.youtube.com/shorts/q2TVIiuYCd4'
      ),
      false
    );
    assert.equal(
      isShortsVideoPlaybackNoiseRequest(
        'https://rr1---sn-q4flrnes.googlevideo.com/videoplayback?itag=18',
        undefined
      ),
      false
    );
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

  it('detects YouTube /Md= closure module probes on root and /shorts sub-routes', () => {
    assert.equal(isYouTubeNoiseModulePath('/Md=1/m=QlbBce'), true);
    assert.equal(isYouTubeNoiseModulePath('/shorts/Md=1/m=QlbBce,De8mUc'), true);
    assert.equal(isYouTubeNoiseModulePath('/watch/Md=1/m=abc'), true);
    assert.equal(isYouTubeNoiseModulePath('/s/player/abc/base.js'), false);
    assert.equal(isYouTubeNoiseModulePath('/youtubei/v1/browse'), false);
  });

  it('builds official YouTube direct embed URLs with clean parameters', () => {
    assert.equal(
      buildYouTubeDirectEmbedUrl('dQw4w9WgXcQ'),
      'https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&controls=1&rel=0&playsinline=1&fs=1&modestbranding=1'
    );
    assert.equal(
      buildYouTubeDirectEmbedUrl('dQw4w9WgXcQ', {
        enableJsApi: true,
        origin: 'https://webos-v4ud.onrender.com',
        muted: true,
      }),
      'https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&controls=1&rel=0&playsinline=1&fs=1&modestbranding=1&enablejsapi=1&origin=https%3A%2F%2Fwebos-v4ud.onrender.com&mute=1'
    );
    assert.equal(buildYouTubeDirectEmbedUrl('invalid'), null);
  });

  it('allows interactive YouTube Sign-In URLs while catching silent passive Google auth probes', () => {
    const ytSignInUrl =
      'https://accounts.google.com/ServiceLogin?service=youtube&uilel=3&passive=true&continue=https%3A%2F%2Fwww.youtube.com%2Fsignin%3Faction_handle_signin%3Dtrue%26app%3Ddesktop%26hl%3Den%26next%3Dhttps%253A%252F%252Fwww.youtube.com%252F&hl=en&ec=65620';
    assert.equal(isPassiveGoogleAuthProbeUrl(ytSignInUrl), false);
    assert.equal(
      isPassiveGoogleAuthProbeUrl('https://accounts.google.com/v3/signin/identifier?service=youtube&flowName=GlifWebSignIn'),
      false
    );
    assert.equal(isPassiveGoogleAuthProbeUrl('https://accounts.google.com/_/bscframe'), true);
    assert.equal(isPassiveGoogleAuthProbeUrl('https://accounts.google.com/gsi/status?client_id=123'), true);
    assert.equal(isPassiveGoogleAuthProbeUrl('https://accounts.google.com/gsi/log'), true);
    assert.equal(isPassiveGoogleAuthProbeUrl('https://accounts.youtube.com/accounts/CheckConnection?pmpo=https%3A%2F%2Fwww.youtube.com'), true);
    assert.equal(
      isPassiveGoogleAuthProbeUrl(
        'https://accounts.google.com/ServiceLogin?service=youtube&passive=true&continue=https%3A%2F%2Fwww.youtube.com%2Fsignin%3Ffeature%3Dpassive'
      ),
      true
    );
    assert.equal(isPassiveGoogleAuthProbeUrl('https://accounts.google.com/ServiceLogin?passive=true'), true);
  });
});


