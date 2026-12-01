import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendHlsProxyAuthParam,
  stripHlsProxyAuthParam,
  rewriteHlsPlaylistForProxy,
  parseYouTubeHomeCategoryToken,
  buildYouTubeHomeContinuationBrowseResponse,
  hasEmptyYouTubeHistoryOffGrid,
  injectVideosIntoYouTubeHomeInitialData,
} from './youtubeHomeFeed';

test('appendHlsProxyAuthParam adds __lw_hls=1 cleanly and is idempotent', () => {
  assert.equal(
    appendHlsProxyAuthParam('/proxy/https/rr1.googlevideo.com/videoplayback?expire=123&sig=abc'),
    '/proxy/https/rr1.googlevideo.com/videoplayback?expire=123&sig=abc&__lw_hls=1'
  );
  assert.equal(
    appendHlsProxyAuthParam('/proxy/https/manifest.googlevideo.com/index.m3u8'),
    '/proxy/https/manifest.googlevideo.com/index.m3u8?__lw_hls=1'
  );
  assert.equal(
    appendHlsProxyAuthParam('/proxy/https/manifest.googlevideo.com/index.m3u8?__lw_hls=1'),
    '/proxy/https/manifest.googlevideo.com/index.m3u8?__lw_hls=1'
  );
  assert.equal(
    appendHlsProxyAuthParam('/proxy/https/cdn.example.com/a.ts#frag'),
    '/proxy/https/cdn.example.com/a.ts?__lw_hls=1#frag'
  );
});

test('stripHlsProxyAuthParam restores exact signed upstream URL and detects authorization', () => {
  const signed = 'https://rr2.googlevideo.com/videoplayback?expire=1700000&id=abc&sig=XYZ_99';
  assert.deepEqual(stripHlsProxyAuthParam(`${signed}&__lw_hls=1`), {
    url: signed,
    authorized: true,
  });
  assert.deepEqual(stripHlsProxyAuthParam('https://manifest.googlevideo.com/index.m3u8?__lw_hls=1'), {
    url: 'https://manifest.googlevideo.com/index.m3u8',
    authorized: true,
  });
  assert.deepEqual(stripHlsProxyAuthParam('https://rr2.googlevideo.com/videoplayback?__lw_hls=1&expire=123'), {
    url: 'https://rr2.googlevideo.com/videoplayback?expire=123',
    authorized: true,
  });
  assert.deepEqual(stripHlsProxyAuthParam(signed), {
    url: signed,
    authorized: false,
  });
});

test('rewriteHlsPlaylistForProxy rewrites both URI attributes and segment URLs with __lw_hls=1', () => {
  const manifest = [
    '#EXTM3U',
    '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",URI="https://manifest.googlevideo.com/audio/index.m3u8"',
    '#EXT-X-STREAM-INF:BANDWIDTH=1200000',
    'https://rr1.googlevideo.com/videoplayback?id=seg1&sig=ok',
    '',
  ].join('\n');

  const toProxy = (uri: string) =>
    uri.replace(/^https:\/\//, '/proxy/https/');

  const out = rewriteHlsPlaylistForProxy(manifest, 'https://manifest.googlevideo.com/master.m3u8', toProxy);
  assert.ok(out.includes('URI="/proxy/https/manifest.googlevideo.com/audio/index.m3u8?__lw_hls=1"'));
  assert.ok(out.includes('\n/proxy/https/rr1.googlevideo.com/videoplayback?id=seg1&sig=ok&__lw_hls=1\n'));
});

test('parseYouTubeHomeCategoryToken and buildYouTubeHomeContinuationBrowseResponse handle chip reload vs infinite scroll', () => {
  assert.deepEqual(parseYouTubeHomeCategoryToken('LINWIZE_HOME_CHIP_gaming'), {
    kind: 'chip',
    slug: 'gaming',
    page: 1,
  });
  assert.deepEqual(parseYouTubeHomeCategoryToken('LINWIZE_HOME_CAT_gaming_PAGE_2'), {
    kind: 'cat-page',
    slug: 'gaming',
    page: 2,
  });

  const sampleRenderers = [
    {
      videoId: 'dQw4w9WgXcQ',
      title: { runs: [{ text: 'Sample Video 1' }] },
      thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' }] },
    },
    {
      videoId: 'abcDEF12345',
      title: { runs: [{ text: 'Sample Video 2' }] },
      thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/abcDEF12345/hqdefault.jpg' }] },
    },
  ];

  const chipResp = buildYouTubeHomeContinuationBrowseResponse(
    sampleRenderers,
    'LINWIZE_HOME_CHIP_gaming',
    1,
    1,
    'browse-feedFEwhat_to_watch',
    undefined,
    true
  );
  assert.equal(chipResp.onResponseReceivedActions.length, 1);
  assert.ok(chipResp.onResponseReceivedActions[0].reloadContinuationItemsCommand);
  assert.equal(
    chipResp.onResponseReceivedActions[0].reloadContinuationItemsCommand?.targetId,
    'browse-feedFEwhat_to_watch'
  );
  assert.equal(
    chipResp.onResponseReceivedActions[0].reloadContinuationItemsCommand?.continuationItems.length,
    2
  );

  const pageResp = buildYouTubeHomeContinuationBrowseResponse(
    sampleRenderers,
    'LINWIZE_HOME_CAT_gaming_PAGE_1',
    1,
    1,
    'browse-feedFEwhat_to_watch',
    undefined,
    true
  );
  assert.ok(pageResp.onResponseReceivedActions[0].appendContinuationItemsAction);
  assert.equal(
    pageResp.onResponseReceivedActions[0].appendContinuationItemsAction?.continuationItems.length,
    2
  );
});

test('hasEmptyYouTubeHistoryOffGrid detects signed-out history-off nudge and clears after injection', () => {
  const signedOutHistoryOffPayload = {
    contents: {
      twoColumnBrowseResultsRenderer: {
        tabs: [
          {
            tabRenderer: {
              selected: true,
              content: {
                richGridRenderer: {
                  contents: [
                    {
                      richSectionRenderer: {
                        content: {
                          feedNudgeRenderer: {
                            title: { runs: [{ text: 'Your YouTube history is off' }] },
                            subtitle: { runs: [{ text: 'Try searching to get started' }] },
                          },
                        },
                      },
                    },
                  ],
                },
              },
            },
          },
        ],
      },
    },
  };

  assert.equal(hasEmptyYouTubeHistoryOffGrid(signedOutHistoryOffPayload), true);
  assert.equal(hasEmptyYouTubeHistoryOffGrid(null), false);
  assert.equal(hasEmptyYouTubeHistoryOffGrid({ contents: {} }), false);

  const emptyContentsPayload = {
    contents: {
      twoColumnBrowseResultsRenderer: {
        tabs: [
          {
            tabRenderer: {
              content: {
                richGridRenderer: {
                  contents: [],
                },
              },
            },
          },
        ],
      },
    },
  };
  assert.equal(hasEmptyYouTubeHistoryOffGrid(emptyContentsPayload), true);

  const injected = injectVideosIntoYouTubeHomeInitialData(
    signedOutHistoryOffPayload,
    [
      {
        videoId: 'dQw4w9WgXcQ',
        title: { runs: [{ text: 'Live Video' }] },
        thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' }] },
      },
    ],
    { limit: 12, continuationToken: 'LINWIZE_HOME_PAGE_1', hasMore: true }
  );

  assert.equal(injected.injected, true);
  assert.equal(injected.itemCount, 1);
  assert.equal(hasEmptyYouTubeHistoryOffGrid(injected.data), false);
  const grid = injected.data.contents.twoColumnBrowseResultsRenderer.tabs[0].tabRenderer.content.richGridRenderer;
  assert.ok(grid.header?.feedFilterChipBarRenderer);
  assert.equal(grid.contents.length, 2); // 1 richItemRenderer + 1 continuationItemRenderer
});

