import { values, route, cipherText, homoglyphText } from 'build:invisiproxy';
import {
  isScramjetErrorSignals,
  parseOpenHashUrl,
  proxiedFrameUrl,
  toServerRelayProxyUrl,
  unwrapServerRelayProxyUrl,
} from '../../../src/browser/frame-url.ts';
import { autoSiteFixes } from '../../../src/browser/site-fixes.ts';
import {
  maxTabs,
  parseBookmarks,
  parseSession,
  toggleBookmark,
  webUrl,
} from '../../../src/browser/tabs.ts';

(() => {
  const namespace = values.storageNamespace;
  const sessionKey = `${namespace}-tabs`;
  const openKey = `${namespace}-open-url`;
  const lastKey = `${namespace}-frame-url`;
  const bookmarksKey = `${namespace}-bookmarks`;
  const sandboxPermissions =
    'allow-forms allow-modals allow-orientation-lock allow-pointer-lock allow-presentation allow-same-origin allow-scripts allow-downloads';

  const read = (storage, key) => {
    try {
      return storage.getItem(key);
    } catch {
      return null;
    }
  };
  const write = (storage, key, value) => {
    try {
      storage.setItem(key, value);
    } catch {}
  };
  const forget = (storage, key) => {
    try {
      storage.removeItem(key);
    } catch {}
  };
  const setting = (name) => {
    try {
      return JSON.parse(localStorage.getItem(`${namespace}-storage`))?.[name];
    } catch {
      return undefined;
    }
  };

  const byId = (id) => document.getElementById(id);
  const loaderDismiss = () => loader?.getElementsByClassName('loader-dismiss')[0];
  const closedRoot = (host, sheet, ...children) => {
    const root = host.attachShadow({ mode: 'closed' });
    const styles = document.createElement('link');
    styles.rel = 'stylesheet';
    styles.href = sheet;
    host.hidden = true;
    const reveal = () => (host.hidden = false);
    styles.addEventListener('load', reveal, { once: true });
    styles.addEventListener('error', reveal, { once: true });
    root.append(styles, ...children);
    return root;
  };
  const host = byId('tab-frames');
  const container = closedRoot(host, route('assets/css/tab-frames.css'), ...host.children);
  const omnibar = byId('pr-sj');
  const omniInput = byId('search-input');
  const omniHost = document.createElement('span');
  omniInput.before(omniHost);
  const omniRoot = closedRoot(omniHost, route('assets/css/omnibox.css'), omniInput);
  const omniFocused = () => omniRoot.activeElement === omniInput;
  const loader = document.getElementsByClassName('loader')[0];
  const loaderText = loader?.getElementsByClassName('loader-text')[0];
  const toggle = byId('omnibar-toggle');
  const tabList = byId('tab-list');
  const newTabButton = byId('new-tab');
  const bookmarkToggle = byId('bookmark-toggle');
  const bookmarksMenu = byId('bookmarks-menu');
  const bookmarksList = byId('bookmarks-list');
  const bookmarksEmpty = byId('bookmarks-empty');
  const nativeQuery = Document.prototype.querySelector;
  const nativeAttribute = Element.prototype.getAttribute;

  const tabs = [];
  let active = null;
  let bundle = null;
  let scramjetUnavailable = Boolean(window.$invisiScramjetError);
  let bookmarks = parseBookmarks(read(localStorage, bookmarksKey));
  let restarting = false;
  let restartDismissed = false;
  let initError = null;
  let initWatchdog = null;
  const LOAD_OVERLAY_TIMEOUT_MS = 4500;
  const INIT_WATCHDOG_MS = 35000;
  const restartPrompt = () => setting('HideRestartPrompt') !== true;

  const documentOf = (tab) => {
    try {
      return tab.iframe.contentDocument;
    } catch {
      return null;
    }
  };
  const searchPathPrefix = route('/search');
  const isInternalSearchUrl = (url) => {
    if (!url) return false;
    try {
      const parsed = new URL(url, location.origin);
      return parsed.origin === location.origin && parsed.pathname === searchPathPrefix;
    } catch {
      return false;
    }
  };
  const displayUrlForOmnibar = (url) => {
    if (!url) return '';
    if (isInternalSearchUrl(url)) {
      try {
        return new URL(url, location.origin).searchParams.get('q') || '';
      } catch {
        return '';
      }
    }
    return url;
  };
  const hostname = (url) => {
    try {
      return new URL(url).hostname;
    } catch {
      return '';
    }
  };
  const titleOf = (tab) =>
    documentOf(tab)?.title?.trim() || hostname(tab.url) || tabList.dataset.untitled;

  const randomTitle = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(5 + Math.floor(Math.random() * 6))), (byte) =>
      String.fromCharCode(97 + (byte % 26))
    ).join('');

  const icon = (className) => {
    const element = document.createElement('i');
    element.className = className;
    element.setAttribute('aria-hidden', 'true');
    return element;
  };
  const faviconUrl = (tab) => {
    const doc = documentOf(tab);
    const link = doc && nativeQuery.call(doc, 'link[rel~="icon"][href]');
    return link ? new URL(nativeAttribute.call(link, 'href'), location.origin).href : '';
  };
  const faviconOf = (url) => {
    if (!url) return icon('fas fa-globe');
    const image = new Image();
    image.alt = '';
    image.src = url;
    image.addEventListener('error', () => image.replaceWith(icon('fas fa-globe')), {
      once: true,
    });
    return image;
  };

  const save = () =>
    write(
      sessionStorage,
      sessionKey,
      JSON.stringify({ urls: tabs.map((tab) => tab.url), active: tabs.indexOf(active) })
    );

  const clearLoadTimer = (tab) => {
    if (tab && tab.loadTimer) {
      clearTimeout(tab.loadTimer);
      tab.loadTimer = null;
    }
    if (tab && tab.readyPoll) {
      clearInterval(tab.readyPoll);
      tab.readyPoll = null;
    }
    if (tab && tab.scramjetFallbackTimer) {
      clearTimeout(tab.scramjetFallbackTimer);
      tab.scramjetFallbackTimer = null;
    }
  };

  const syncLoader = () => {
    if (!loader) return;
    if (initError) {
      loader.classList.remove('loader-restarting');
      loader.classList.add('loader-error', 'loader-active');
      return;
    }
    loader.classList.remove('loader-error');
    // Dismissed, the restart prompt leaves tabs usable offline.
    const prompt = restarting && !restartDismissed;
    loader.classList.toggle('loader-restarting', prompt);
    loader.classList.toggle(
      'loader-active',
      prompt || Boolean(active?.loading)
    );
  };
  const syncChip = (tab) => {
    tab.label.textContent = cipherText(titleOf(tab));
    tab.iframe.classList.toggle('proxy-tab-blank', !tab.url);
    const url = tab.loading ? '' : faviconUrl(tab);
    const key = tab.loading ? 'loading' : url;
    if (tab.iconKey === key) return;
    tab.iconKey = key;
    tab.open.firstElementChild.replaceWith(
      tab.loading ? icon('fas fa-circle-notch fa-spin') : faviconOf(url)
    );
  };
  const setLoading = (tab, loading) => {
    clearLoadTimer(tab);
    tab.loading = loading;
    if (loading) {
      tab.readyPoll = setInterval(() => {
        if (!tab.loading) {
          clearLoadTimer(tab);
          return;
        }
        const doc = documentOf(tab);
        if (!doc || !doc.URL || doc.URL === 'about:blank') return;
        if (tab.prevDocUrl && doc.URL === tab.prevDocUrl) return;
        if (
          (doc.readyState === 'interactive' || doc.readyState === 'complete') &&
          doc.body &&
          (doc.body.childElementCount > 0 || (doc.body.textContent || '').trim().length > 0)
        ) {
          setLoading(tab, false);
        }
      }, 250);
      tab.loadTimer = setTimeout(() => {
        tab.loadTimer = null;
        if (tab.loading) {
          setLoading(tab, false);
        }
      }, LOAD_OVERLAY_TIMEOUT_MS);
    }
    if (tab === active) syncLoader();
    syncChip(tab);
  };

  const applySandbox = (iframe) => {
    if (setting('Sandbox') === true) iframe.setAttribute('sandbox', sandboxPermissions);
    else iframe.removeAttribute('sandbox');
  };

  const retryError = (tab, doc) => {
    const failed = doc.head?.querySelector("meta[itemprop='http-status'][content='404']");
    if (!failed) {
      tab.errors = 0;
      return false;
    }
    if (tab.errors >= 5) return false;
    tab.errors++;
    if (tab.mode === 'scramjet' && tab.frame) tab.frame.reload();
    return true;
  };

  const isScramjetErrorDoc = (doc) => {
    try {
      if (!doc) return false;
      const hasErrorElement = Boolean(
        doc.querySelector(
          '#errorTrace, #errorTitle, #proxy-error-script, #error-trace, .error-trace, [data-scramjet-error]'
        )
      );
      const hasHttp404Meta = Boolean(
        doc.head?.querySelector("meta[itemprop='http-status'][content='404']")
      );
      return isScramjetErrorSignals({
        hasErrorElement,
        hasHttp404Meta,
        title: doc.title || '',
        bodyText: (doc.body?.innerText || '').slice(0, 800),
      });
    } catch {
      return false;
    }
  };

  const watch = (tab) =>
    setTimeout(() => {
      const doc = documentOf(tab);
      if (!doc) {
        setLoading(tab, false);
        return;
      }
      if (doc.URL === 'about:blank') {
        if (!tab.url) setLoading(tab, false);
        return;
      }
      if (isInternalSearchUrl(doc.URL)) {
        tab.mode = 'search';
        tab.url = doc.URL;
        if (tab === active) {
          if (!omniFocused()) omniInput.value = displayUrlForOmnibar(doc.URL);
          favBookmarks();
        }
        save();
      } else {
        let linwizeUrl = null;
        try {
          const maybeUrl = tab.iframe.contentWindow?.__LINWIZE_PROXY_URL__;
          if (typeof maybeUrl === 'string' && /^https?:\/\//i.test(maybeUrl)) {
            linwizeUrl = maybeUrl;
          }
        } catch {}
        const unwrappedRelay = linwizeUrl || unwrapServerRelayProxyUrl(doc.URL);
        if (unwrappedRelay) {
          tab.mode = 'relay';
          tab.url = unwrappedRelay;
          if (tab === active) {
            if (!omniFocused()) omniInput.value = displayUrlForOmnibar(unwrappedRelay);
            favBookmarks();
          }
          save();
        } else if (
          tab.mode === 'scramjet' &&
          !tab.relayFallbackTried &&
          tab.url &&
          !isInternalSearchUrl(tab.url) &&
          isScramjetErrorDoc(doc)
        ) {
          scramjetUnavailable = true;
          tab.relayFallbackTried = true;
          navigateViaRelay(tab, tab.url);
          return;
        }
      }
      applySandbox(tab.iframe);
      try {
        tab.iframe.contentWindow.addEventListener('beforeunload', () =>
          setLoading(tab, true)
        );
      } catch {}
      const update = () => {
        if (
          tab.mode === 'scramjet' &&
          !tab.relayFallbackTried &&
          tab.url &&
          !isInternalSearchUrl(tab.url) &&
          isScramjetErrorDoc(doc)
        ) {
          scramjetUnavailable = true;
          tab.relayFallbackTried = true;
          navigateViaRelay(tab, tab.url);
          return;
        }
        if (doc.readyState === 'complete') {
          if (!retryError(tab, doc)) setLoading(tab, false);
        } else if (doc.readyState === 'interactive') {
          setLoading(tab, false);
        } else {
          setLoading(tab, true);
        }
        syncChip(tab);
      };
      doc.addEventListener('readystatechange', update);
      update();
    });

  const favBookmarks = () => {
    const url = isInternalSearchUrl(active?.url) ? null : webUrl(active?.url);
    const saved = Boolean(url) && bookmarks.some((bookmark) => bookmark.url === url);
    const label = saved ? bookmarkToggle.dataset.remove : bookmarkToggle.dataset.add;
    bookmarkToggle.disabled = !url;
    bookmarkToggle.classList.toggle('bookmark-saved', saved);
    bookmarkToggle.setAttribute('aria-pressed', String(saved));
    bookmarkToggle.setAttribute('aria-label', label);
    bookmarkToggle.title = homoglyphText(label);
    bookmarkToggle.firstElementChild.className = `${saved ? 'fas' : 'far'} fa-star`;
  };
  const syncStrip = () => {
    newTabButton.disabled = tabs.length >= maxTabs;
    for (const tab of tabs) {
      const current = tab === active;
      tab.chip.classList.toggle('tab-chip-active', current);
      tab.open.setAttribute('aria-selected', String(current));
      tab.open.tabIndex = current ? 0 : -1;
    }
    active?.chip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  const isolateFor = (url) => {
    if (
      crossOriginIsolated ||
      !autoSiteFixes(url) ||
      document.cookie.split('; ').includes('AutoSiteFixes=true') ||
      read(sessionStorage, `${namespace}-auto-fixes-tried`) === '1'
    )
      return false;
    write(sessionStorage, `${namespace}-auto-fixes-tried`, '1');
    document.cookie = 'AutoSiteFixes=true; path=/; SameSite=None; Secure;';
    save();
    location.reload();
    return true;
  };

  const ensureScramjetFrame = (tab) => {
    if (tab.frame) return tab.frame;
    if (!bundle?.ready || typeof bundle.createFrame !== 'function') return null;
    try {
      tab.frame = bundle.createFrame(tab.iframe, (href) => onUrl(tab, href));
      if (tab === active) bundle.frame = tab.frame;
      return tab.frame;
    } catch {
      return null;
    }
  };

  const navigateViaRelay = (tab, url) => {
    const relayUrl = toServerRelayProxyUrl(url);
    if (!relayUrl) {
      setLoading(tab, false);
      return;
    }
    tab.mode = 'relay';
    tab.url = url;
    tab.prevDocUrl = documentOf(tab)?.URL || '';
    setLoading(tab, true);
    tab.iframe.src = relayUrl;
    if (tab === active) {
      if (!omniFocused()) omniInput.value = displayUrlForOmnibar(url);
      favBookmarks();
    }
    save();
  };

  const navigate = (tab, url) => {
    tab.url = url;
    tab.started = true;
    tab.relayFallbackTried = false;
    tab.prevDocUrl = documentOf(tab)?.URL || '';
    if (isInternalSearchUrl(url)) {
      tab.mode = 'search';
      setLoading(tab, true);
      tab.iframe.src = url;
      if (tab === active) {
        if (!omniFocused()) omniInput.value = displayUrlForOmnibar(url);
        favBookmarks();
      }
      save();
      return;
    }
    const sjFrame = !scramjetUnavailable ? ensureScramjetFrame(tab) : null;
    if (sjFrame) {
      if (isolateFor(url)) return;
      tab.mode = 'scramjet';
      setLoading(tab, true);
      tab.scramjetFallbackTimer = setTimeout(() => {
        tab.scramjetFallbackTimer = null;
        if (tab.mode !== 'scramjet' || tab.relayFallbackTried) return;
        const doc = documentOf(tab);
        const stuckOnBlankOrError =
          !doc ||
          !doc.URL ||
          doc.URL === 'about:blank' ||
          (tab.prevDocUrl && doc.URL === tab.prevDocUrl) ||
          isScramjetErrorDoc(doc);
        if (stuckOnBlankOrError) {
          scramjetUnavailable = true;
          tab.relayFallbackTried = true;
          navigateViaRelay(tab, url);
        }
      }, 4500);
      sjFrame.go(url);
      save();
      return;
    }
    // Scramjet SW/Wisp is not ready yet or blocked by embedded iframe policies:
    // seamlessly open the live site immediately through the same-origin Server Relay.
    navigateViaRelay(tab, url);
  };

  const onUrl = (tab, url) => {
    if (tab.mode !== 'scramjet') return;
    tab.url = url;
    if (isolateFor(url)) return;
    if (tab === active) {
      if (!omniFocused()) omniInput.value = displayUrlForOmnibar(url);
      favBookmarks();
    }
    syncChip(tab);
    save();
  };

  const createTab = (url, iframe) => {
    if (!iframe) {
      iframe = document.createElement('iframe');
      iframe.className = 'proxy-tab';
      iframe.allow = 'fullscreen';
      container.append(iframe);
    }
    iframe.title = values.usingSEO ? tabList.dataset.untitled : randomTitle();
    const tab = {
      iframe,
      url,
      started: false,
      loading: false,
      errors: 0,
      loadTimer: null,
      readyPoll: null,
      prevDocUrl: '',
      mode: 'relay',
      relayFallbackTried: false,
      frame: null,
    };
    ensureScramjetFrame(tab);
    iframe.addEventListener('load', () => watch(tab));
    applySandbox(iframe);
    tab.chip = document.createElement('div');
    tab.chip.className = 'tab-chip';
    tab.open = document.createElement('button');
    tab.open.type = 'button';
    tab.open.className = 'tab-chip-open';
    tab.open.setAttribute('role', 'tab');
    const label = cipherOf('tab-chip-title', '');
    tab.label = label.firstElementChild;
    tab.open.append(icon('fas fa-globe'), label);
    tab.open.addEventListener('click', () => activate(tab));
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'tab-chip-close';
    close.title = homoglyphText(tabList.dataset.close);
    close.setAttribute('aria-label', tabList.dataset.close);
    close.append(icon('fas fa-times'));
    close.addEventListener('click', () => closeTab(tab));
    tab.chip.addEventListener('mousedown', (event) => {
      if (event.button === 1) event.preventDefault();
    });
    tab.chip.addEventListener('auxclick', (event) => {
      if (event.button === 1) closeTab(tab);
    });
    tab.chip.append(tab.open, close);
    tabList.append(tab.chip);
    tabs.push(tab);
    syncChip(tab);
    syncStrip();
    return tab;
  };

  const activate = (tab) => {
    for (const other of tabs) {
      if (other === tab) continue;
      other.iframe.classList.remove('active-tab');
      other.iframe.removeAttribute('id');
    }
    active = tab;
    tab.iframe.classList.add('active-tab');
    tab.iframe.id = 'frame';
    if (bundle) bundle.frame = tab.frame;
    if (!tab.started) {
      tab.started = true;
      if (tab.url) navigate(tab, tab.url);
    }
    if (!omniFocused()) omniInput.value = displayUrlForOmnibar(tab.url);
    syncLoader();
    syncStrip();
    favBookmarks();
    save();
  };

  const closeTab = (tab) => {
    const index = tabs.indexOf(tab);
    tabs.splice(index, 1);
    const frames = bundle?.controller?.frames;
    if (frames && tab.frame && frames.includes(tab.frame))
      frames.splice(frames.indexOf(tab.frame), 1);
    clearLoadTimer(tab);
    tab.iframe.remove();
    tab.chip.remove();
    if (tab === active) {
      active = null;
      activate(tabs[Math.min(index, tabs.length - 1)] ?? createTab(''));
    } else {
      syncStrip();
      save();
    }
  };

  const closeMenus = () => {
    if (bookmarksMenu.parentElement.contains(document.activeElement))
      document.activeElement.blur();
  };

  const textOf = (className, text) => {
    const element = document.createElement('span');
    element.className = className;
    element.textContent = text;
    return element;
  };
  const cipherOf = (className, text) => {
    const element = textOf(className, '');
    const inner = document.createElement(values.fontCipher.tag || 'span');
    inner.textContent = cipherText(text);
    element.append(inner);
    return element;
  };

  const menuRow = ({ content, onOpen, removeLabel, onRemove }) => {
    const item = document.createElement('li');
    item.className = 'frame-menu-row';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'frame-menu-open';
    open.append(...content);
    open.addEventListener('click', onOpen);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'frame-menu-remove';
    remove.title = homoglyphText(removeLabel);
    remove.setAttribute('aria-label', removeLabel);
    remove.append(icon('fas fa-times'));
    remove.addEventListener('click', onRemove);
    item.append(open, remove);
    return item;
  };

  const saveBookmarks = () =>
    write(localStorage, bookmarksKey, JSON.stringify(bookmarks));

  const renderBookmarks = () => {
    bookmarksList.replaceChildren(
      ...bookmarks.map((bookmark) =>
        menuRow({
          content: [
            icon('fas fa-bookmark'),
            cipherOf('frame-menu-title', bookmark.title),
            cipherOf('frame-menu-detail', hostname(bookmark.url)),
          ],
          removeLabel: bookmarksList.dataset.remove,
          onOpen: () => {
            navigate(active, bookmark.url);
            closeMenus();
          },
          onRemove: () => {
            bookmarksMenu.focus();
            bookmarks = toggleBookmark(bookmarks, bookmark);
            saveBookmarks();
            renderBookmarks();
            favBookmarks();
          },
        })
      )
    );
    bookmarksEmpty.hidden = bookmarks.length > 0;
  };

  const navigationGetter =
    Object.getOwnPropertyDescriptor(window, 'navigation')?.get ??
    Object.getOwnPropertyDescriptor(Window.prototype, 'navigation')?.get;
  const navigationOf = (tab) => {
    try {
      return navigationGetter?.call(tab.iframe.contentWindow) ?? null;
    } catch {
      return null;
    }
  };

  const traverse = (back) => {
    if (!active) return;
    const navigation = navigationOf(active);
    if (!navigation) {
      if (active.mode === 'scramjet' && active.frame) {
        return back ? active.frame.back() : active.frame.forward();
      }
      try {
        if (back) active.iframe.contentWindow?.history.back();
        else active.iframe.contentWindow?.history.forward();
      } catch {}
      return;
    }
    if (!(back ? navigation.canGoBack : navigation.canGoForward)) return;
    const result = back ? navigation.back() : navigation.forward();
    result.committed.catch(() => {});
    result.finished.catch(() => {});
  };

  byId('omnibar-back').addEventListener('click', () => traverse(true));
  byId('omnibar-forward').addEventListener('click', () => traverse(false));
  byId('omnibar-reload').addEventListener('click', () => {
    if (!active) return;
    setLoading(active, true);
    if (isInternalSearchUrl(active.url)) {
      active.iframe.src = active.url;
    } else if (active.mode === 'scramjet' && active.frame) {
      active.frame.reload();
    } else if (active.url) {
      const relayUrl = toServerRelayProxyUrl(active.url);
      if (relayUrl) active.iframe.src = relayUrl;
      else setLoading(active, false);
    } else {
      setLoading(active, false);
    }
  });

  let hidden = false;
  toggle.addEventListener('click', () => {
    hidden = !hidden;
    omnibar.classList.toggle('omnibar-hidden', hidden);
    toggle.classList.toggle('omnibar-s', hidden);
    toggle.firstElementChild.className = `fas fa-chevron-${hidden ? 'down' : 'up'}`;
    (hidden ? document.body : omnibar).appendChild(toggle);
    toggle.title = homoglyphText(hidden ? 'Show Bar' : 'Hide Bar');
  });

  byId('bookmarks-button').addEventListener('focus', renderBookmarks);
  bookmarksMenu.addEventListener('click', (event) => {
    if (
      !event.target.closest('.settings-content') ||
      event.target.closest('.close-settings-btn')
    )
      closeMenus();
  });
  tabList.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step || !active) return;
    event.preventDefault();
    const next = tabs[(tabs.indexOf(active) + step + tabs.length) % tabs.length];
    activate(next);
    next.open.focus();
  });
  setInterval(() => {
    for (const tab of tabs) syncChip(tab);
  }, 2000);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMenus();
  });

  newTabButton.addEventListener('click', () => {
    if (tabs.length >= maxTabs) return;
    activate(createTab(''));
    omniInput.focus();
  });

  bookmarkToggle.addEventListener('click', () => {
    const url = webUrl(active?.url);
    if (!url) return;
    bookmarks = toggleBookmark(bookmarks, { url, title: titleOf(active) });
    saveBookmarks();
    favBookmarks();
  });
  window.addEventListener('storage', (event) => {
    if (event.key !== bookmarksKey) return;
    bookmarks = parseBookmarks(event.newValue);
    favBookmarks();
  });

  const keyboard = navigator.keyboard;
  const syncEscapeLock = () => {
    if (!keyboard?.lock) return;
    if (document.fullscreenElement) keyboard.lock(['Escape']).catch(() => {});
    else keyboard.unlock?.();
  };
  document.addEventListener('fullscreenchange', syncEscapeLock);
  window.addEventListener('focus', syncEscapeLock);

  const buildUrl = route('assets/js/frame.js');
  const checkBuild = () =>
    fetch(buildUrl, { method: 'HEAD', cache: 'no-store' }).then(
      (response) => (response.status >= 500 ? 'down' : response.ok ? 'same' : 'changed'),
      () => 'down'
    );
  const watchServer = async () => {
    const state = await checkBuild();
    if (state === 'changed' || (state === 'same' && restarting))
      return location.reload();
    if (state === 'down' && !restarting) {
      restarting = true;
      restartDismissed = false;
      if (loaderText?.dataset.restarting)
        loaderText.textContent = loaderText.dataset.restarting;
      syncLoader();
    }
    setTimeout(watchServer, restarting ? 2000 : 30000);
  };
  // Optional: no restart prompt and no watcher reloads while offline.
  if (!values.development && restartPrompt())
    checkBuild().then((state) => {
      if (state === 'same') setTimeout(watchServer, 30000);
    });
  const showInitError = (err) => {
    if (initWatchdog) {
      clearTimeout(initWatchdog);
      initWatchdog = null;
    }
    const raw =
      err instanceof Error
        ? err.message
        : typeof err === 'string'
          ? err
          : err && typeof err === 'object' && 'message' in err
            ? String(err.message)
            : '';
    initError =
      raw ||
      'Unable to initialize the web proxy worker. Try retrying or opening in a full browser tab.';
    if (loaderText) {
      loaderText.textContent = initError;
    }
    const dismissBtn = loaderDismiss();
    if (dismissBtn) {
      dismissBtn.textContent = 'Retry Proxy';
      dismissBtn.title = 'Retry Proxy';
      dismissBtn.setAttribute('aria-label', 'Retry Proxy');
    }
    if (loader && !loader.querySelector('.loader-open-tab')) {
      const openLink = document.createElement('a');
      openLink.className = 'loader-open-tab';
      openLink.href = location.href;
      openLink.target = '_blank';
      openLink.rel = 'noopener noreferrer';
      openLink.textContent = 'Open in Full Tab';
      if (dismissBtn && dismissBtn.parentNode === loader) {
        dismissBtn.after(openLink);
      } else {
        loader.append(openLink);
      }
    }
    syncLoader();
  };

  loaderDismiss()?.addEventListener('click', () => {
    if (initError) {
      location.reload();
      return;
    }
    restartDismissed = true;
    syncLoader();
  });

  let started = false;
  const attachScramjet = () => {
    if (!window.$invisiScramjet?.ready) return;
    scramjetUnavailable = false;
    bundle = window.$invisiScramjet;
    for (const tab of tabs) ensureScramjetFrame(tab);
    if (active && active.frame) bundle.frame = active.frame;
  };

  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin) return;
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    const targetTab = tabs.find((t) => t.iframe.contentWindow === event.source) || active;
    if (!targetTab) return;
    if (data.type === 'LINWIZE_PROXY_NAVIGATE' && typeof data.url === 'string' && /^https?:\/\//i.test(data.url)) {
      navigateViaRelay(targetTab, data.url);
      return;
    }
    if (
      (data.type === 'LINWIZE_PROXY_TITLE' || data.type === 'LINWIZE_PROXY_URL_CHANGE') &&
      typeof data.url === 'string' &&
      targetTab.mode === 'relay'
    ) {
      if (/^https?:\/\//i.test(data.url)) {
        targetTab.url = data.url;
        if (targetTab === active && !omniFocused()) {
          omniInput.value = displayUrlForOmnibar(data.url);
          favBookmarks();
        }
        syncChip(targetTab);
        save();
      }
    }
  });

  window.addEventListener('s-nav-error', (event) => {
    scramjetUnavailable = true;
    const targetUrl =
      (event && typeof event === 'object' && 'detail' in event && event.detail?.url) ||
      active?.url;
    if (
      active &&
      active.mode === 'scramjet' &&
      !active.relayFallbackTried &&
      targetUrl &&
      !isInternalSearchUrl(targetUrl)
    ) {
      active.relayFallbackTried = true;
      navigateViaRelay(active, targetUrl);
    }
  });

  const start = () => {
    if (started) return;
    started = true;
    if (initWatchdog) {
      clearTimeout(initWatchdog);
      initWatchdog = null;
    }
    initError = null;
    if (window.$invisiScramjet?.ready) {
      bundle = window.$invisiScramjet;
    }
    window.$invisiFrameNavigate = (url) => {
      if (active) navigate(active, url);
    };
    const hashOpened = parseOpenHashUrl(location.hash);
    if (hashOpened) {
      try {
        history.replaceState(null, '', location.pathname + location.search);
      } catch {}
    }
    const session = parseSession(read(sessionStorage, sessionKey));
    const opened = hashOpened ?? proxiedFrameUrl(read(localStorage, openKey));
    forget(localStorage, openKey);
    const first = container.getElementById('frame');
    if (session.urls.length) {
      session.urls.forEach((url, index) => createTab(url, index ? undefined : first));
      activate(tabs[session.active]);
      if (opened && tabs.length < maxTabs) activate(createTab(opened));
      else if (opened) navigate(active, opened);
    } else {
      activate(createTab(opened ?? proxiedFrameUrl(read(localStorage, lastKey)) ?? '', first));
    }
  };

  // Start immediately so search and Server Relay browsing work with zero wait even
  // when embedded in cross-origin preview iframes where SW/Wisp may be blocked.
  window.addEventListener('s-ready', attachScramjet, { once: true });
  window.addEventListener('s-error', () => {
    scramjetUnavailable = true;
  });

  start();
})();
