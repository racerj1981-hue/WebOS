import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeVisibleGoogleTabs,
  parseGoogleCategoryFromUrl,
  buildGoogleSearchUrl,
  hasActiveToolsFilter,
  buildCategorySearchQuery,
  parseVideoDurationSeconds,
  filterVideosByDuration,
  DEFAULT_GOOGLE_TOOLS,
} from './googleCategories';

test('computeVisibleGoogleTabs keeps primary Google tabs and dynamically promotes active More tab', () => {
  const defaultTabs = computeVisibleGoogleTabs('all');
  assert.deepEqual(
    defaultTabs.primaryTabs.map((t) => t.id),
    ['all', 'images', 'videos', 'short_videos', 'news', 'shopping', 'forums', 'web', 'maps']
  );
  assert.deepEqual(
    defaultTabs.moreTabs.map((t) => t.id),
    ['books', 'flights', 'finance']
  );

  // Selecting "Books" promotes it into the primary bar and removes it from More
  const withBooks = computeVisibleGoogleTabs('books');
  assert.equal(withBooks.primaryTabs[withBooks.primaryTabs.length - 1].id, 'books');
  assert.deepEqual(
    withBooks.moreTabs.map((t) => t.id),
    ['flights', 'finance']
  );
});

test('parseGoogleCategoryFromUrl and buildGoogleSearchUrl round-trip real Google udm/tbm parameters', () => {
  assert.equal(parseGoogleCategoryFromUrl('google://search?q=cats'), 'all');
  assert.equal(parseGoogleCategoryFromUrl('google://search?q=cats&udm=2'), 'images');
  assert.equal(parseGoogleCategoryFromUrl('https://www.google.com/search?q=cats&tbm=isch'), 'images');
  assert.equal(parseGoogleCategoryFromUrl('google://search?q=cats&udm=7'), 'videos');
  assert.equal(parseGoogleCategoryFromUrl('google://search?q=cats&udm=39'), 'short_videos');
  assert.equal(parseGoogleCategoryFromUrl('google://search?q=cats&tbm=nws'), 'news');
  assert.equal(parseGoogleCategoryFromUrl('google://search?q=laptop&udm=28'), 'shopping');
  assert.equal(parseGoogleCategoryFromUrl('google://search?q=react&udm=18'), 'forums');
  assert.equal(parseGoogleCategoryFromUrl('google://search?q=react&udm=14'), 'web');
  assert.equal(parseGoogleCategoryFromUrl('google://search?q=nyc&tbm=lcl'), 'maps');
  assert.equal(parseGoogleCategoryFromUrl('google://search?q=dune&tbm=bks'), 'books');
  assert.equal(parseGoogleCategoryFromUrl('google://search?q=tokyo&tbm=flm'), 'flights');
  assert.equal(parseGoogleCategoryFromUrl('google://search?q=nvda&tbm=fin'), 'finance');

  const url = buildGoogleSearchUrl('windows 11', 'shopping');
  assert.equal(parseGoogleCategoryFromUrl(url), 'shopping');
  assert.ok(url.includes('q=windows+11'));
});

test('hasActiveToolsFilter accurately tracks active filters per category', () => {
  assert.equal(hasActiveToolsFilter('all', DEFAULT_GOOGLE_TOOLS), false);
  assert.equal(
    hasActiveToolsFilter('all', { ...DEFAULT_GOOGLE_TOOLS, timeFilter: 'week' }),
    true
  );
  assert.equal(
    hasActiveToolsFilter('all', { ...DEFAULT_GOOGLE_TOOLS, resultMode: 'verbatim' }),
    true
  );
  assert.equal(
    hasActiveToolsFilter('images', { ...DEFAULT_GOOGLE_TOOLS, imageType: 'gif' }),
    true
  );
  assert.equal(
    hasActiveToolsFilter('videos', { ...DEFAULT_GOOGLE_TOOLS, videoDuration: 'short' }),
    true
  );
});

test('buildCategorySearchQuery applies verbatim quotes, category scoping, and sub-chips', () => {
  assert.equal(
    buildCategorySearchQuery('blender 4', 'all', { ...DEFAULT_GOOGLE_TOOLS, resultMode: 'verbatim' }),
    '"blender 4"'
  );
  assert.ok(
    buildCategorySearchQuery('mechanical keyboard', 'shopping', DEFAULT_GOOGLE_TOOLS, 'under $100')
      .includes('under $100')
  );
  assert.ok(
    buildCategorySearchQuery('rust borrow checker', 'forums', DEFAULT_GOOGLE_TOOLS)
      .includes('reddit')
  );
  assert.ok(
    buildCategorySearchQuery('space', 'images', { ...DEFAULT_GOOGLE_TOOLS, imageType: 'gif' })
      .includes('gif')
  );
});

test('parseVideoDurationSeconds and filterVideosByDuration bucket Short, Medium, and Long videos', () => {
  assert.equal(parseVideoDurationSeconds('3:15'), 195);
  assert.equal(parseVideoDurationSeconds('12:00'), 720);
  assert.equal(parseVideoDurationSeconds('1:05:10'), 3910);
  assert.equal(parseVideoDurationSeconds('LIVE'), null);

  const sample = [
    { id: 's', duration: '1:45' },
    { id: 'm', duration: '10:30' },
    { id: 'l', duration: '42:10' },
  ];
  assert.deepEqual(
    filterVideosByDuration(sample, 'short').map((v) => v.id),
    ['s']
  );
  assert.deepEqual(
    filterVideosByDuration(sample, 'medium').map((v) => v.id),
    ['m']
  );
  assert.deepEqual(
    filterVideosByDuration(sample, 'long').map((v) => v.id),
    ['l']
  );
});
