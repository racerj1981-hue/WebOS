/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAuthenticGoogleSearchHtml,
  buildGoogleTabCanonicalUrl,
  highlightSearchTermsHtml,
  parseGoogleSearchTabFromUrl,
} from './googleSearchPage';

test('parseGoogleSearchTabFromUrl resolves All, Images, Videos, and News parameters', () => {
  assert.equal(parseGoogleSearchTabFromUrl('https://www.google.com/search?q=minecraft'), 'all');
  assert.equal(parseGoogleSearchTabFromUrl('https://www.google.com/search?q=minecraft&udm=2'), 'images');
  assert.equal(parseGoogleSearchTabFromUrl('https://www.google.com/search?q=minecraft&tbm=isch'), 'images');
  assert.equal(parseGoogleSearchTabFromUrl('https://www.google.com/search?q=minecraft&udm=7'), 'videos');
  assert.equal(parseGoogleSearchTabFromUrl('https://www.google.com/search?q=minecraft&tbm=vid'), 'videos');
  assert.equal(parseGoogleSearchTabFromUrl('https://www.google.com/search?q=minecraft&tbm=nws'), 'news');
  assert.equal(parseGoogleSearchTabFromUrl('https://www.google.com/search?q=minecraft&udm=12'), 'news');
});

test('buildGoogleTabCanonicalUrl produces canonical Google Search URLs per tab and page', () => {
  assert.equal(
    buildGoogleTabCanonicalUrl('minecraft', 'all', 1),
    'https://www.google.com/search?q=minecraft'
  );
  assert.equal(
    buildGoogleTabCanonicalUrl('minecraft', 'all', 2),
    'https://www.google.com/search?q=minecraft&start=10'
  );
  assert.equal(
    buildGoogleTabCanonicalUrl('minecraft', 'images', 1),
    'https://www.google.com/search?q=minecraft&udm=2'
  );
  assert.equal(
    buildGoogleTabCanonicalUrl('minecraft', 'videos', 1),
    'https://www.google.com/search?q=minecraft&udm=7'
  );
  assert.equal(
    buildGoogleTabCanonicalUrl('minecraft', 'news', 1),
    'https://www.google.com/search?q=minecraft&tbm=nws'
  );
});

test('highlightSearchTermsHtml escapes HTML tags before bolding query terms', () => {
  const out = highlightSearchTermsHtml('<script>alert(1)</script> Minecraft world', 'minecraft');
  assert.ok(!out.includes('<script>'));
  assert.ok(out.includes('&lt;script&gt;'));
  assert.ok(out.includes('<strong>Minecraft</strong>'));
});

test('buildAuthenticGoogleSearchHtml renders authentic All page with Knowledge Panel, related searches, stealth URLs, and zero /proxy/ leaks', () => {
  const html = buildAuthenticGoogleSearchHtml({
    query: 'minecraft',
    tab: 'all',
    page: 1,
    results: [
      {
        title: 'Minecraft Official Site',
        url: 'https://www.minecraft.net/en-us',
        displayUrl: 'minecraft.net/en-us',
        snippet: 'Explore new Minecraft adventures and build anything you imagine.',
      },
    ],
    knowledgePanel: {
      title: 'Minecraft',
      subtitle: '2011 sandbox video game',
      extract: 'Minecraft is a sandbox video game developed by Mojang Studios.',
      thumbSrc: '/c/samplethumb',
      wikiUrl: 'https://en.wikipedia.org/wiki/Minecraft',
    },
    relatedSearches: ['minecraft download', 'minecraft wiki'],
    elapsedSec: 0.24,
  });

  assert.ok(html.includes('Minecraft Official Site'));
  assert.ok(html.includes('People also search for'));
  assert.ok(html.includes('minecraft download'));
  assert.ok(html.includes('2011 sandbox video game'));
  assert.ok(html.includes('/s/ac?t='));
  assert.ok(html.includes('LINWIZE_PROXY_READY'));
  assert.ok(!html.includes('/proxy/'), 'Must never leak cleartext /proxy/ routes');
  assert.ok(!html.includes('Showing 1 live Google Search results'), 'Must not render synthetic status banner');
});

test('buildAuthenticGoogleSearchHtml renders Images, Videos, and News tabs cleanly with safe escaping', () => {
  const imgHtml = buildAuthenticGoogleSearchHtml({
    query: '<b>cats</b>',
    tab: 'images',
    page: 1,
    results: [],
    images: [
      {
        title: 'Cute cat',
        src: '/c/img1',
        sourceUrl: 'https://example.com/cat',
        sourceHost: 'example.com',
      },
    ],
  });
  assert.ok(!imgHtml.includes('<b>cats</b>'));
  assert.ok(imgHtml.includes('id="giGrid"'));
  assert.ok(imgHtml.includes('id="giModal"'));

  const vidHtml = buildAuthenticGoogleSearchHtml({
    query: 'cats',
    tab: 'videos',
    page: 1,
    results: [],
    videos: [
      {
        title: 'Funny Cats Compilation',
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        channel: 'Cat Channel',
        duration: '4:12',
        thumbSrc: '/c/vid1',
      },
    ],
  });
  assert.ok(vidHtml.includes('Funny Cats Compilation'));
  assert.ok(vidHtml.includes('4:12'));

  const newsHtml = buildAuthenticGoogleSearchHtml({
    query: 'cats',
    tab: 'news',
    page: 1,
    results: [],
    news: [
      {
        title: 'Cat News Today',
        url: 'https://example.com/news/cats',
        source: 'Example News',
        publishedTime: '2 hours ago',
        snippet: 'Breaking stories about cats.',
      },
    ],
  });
  assert.ok(newsHtml.includes('Cat News Today'));
  assert.ok(newsHtml.includes('Example News'));
});
