(function () {
  var TAB = 'Bridging';
  var BUILD = 'nav1';

  var TITLES = {
    '/': 'Bridging',
    '/higher-education': 'JAE Tools: L1R5 and Cut-off Points | Bridging',
    '/signup': 'Sign up | Bridging',
    '/login': 'Sign in | Bridging',
    '/privacy': 'Privacy Policy | Bridging',
    '/terms': 'Terms of Service | Bridging',
    '/l1r5-calculator': 'L1R5 Calculator | Bridging',
    '/l1r4-calculator': 'L1R4 Calculator | Bridging',
    '/elr2b2-calculator': 'ELR2B2 Calculator | Bridging',
    '/cut-off-points': 'JAE Cut-off Points 2026 for JC, Poly and ITE | Bridging',
    '/jc-cut-off-points': 'JC Cut-off Points 2026 | Bridging',
    '/poly-cut-off-points': 'Polytechnic Cut-off Points 2026 | Bridging',
    '/ite-cut-off-points': 'ITE Cut-off Points 2026 | Bridging',
    '/pathway-matcher': 'Pathway Matcher for JC, Poly and ITE | Bridging',
    '/about': 'About Bridging | Free O-Level E-Math Practice',
    '/elijah-chew': 'About Bridging | Free O-Level E-Math Practice',
    '/today': 'Daily O-Level E-Math Question | Bridging',
    '/diagnostic': 'Diagnostic Test | Bridging',
  };

  function path() {
    var p = location.pathname || '/';
    if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
    return p;
  }

  function apply() {
    var p = path();
    var wanted = TITLES[p];
    if (!wanted) {
      if (/^\/higher-education\/.+/.test(p) || /^\/e-math(\/|$)/.test(p) || /^\/questions(\/|$)/.test(p)) return;
      wanted = TAB;
    }
    if (document.title !== wanted) document.title = wanted;
  }

  function notify() {
    apply();
    try { window.dispatchEvent(new Event('bridging:route')); } catch (e) {}
  }

  notify();

  var titleEl = document.querySelector('title');
  if (titleEl) {
    new MutationObserver(apply).observe(titleEl, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  }

  window.addEventListener('DOMContentLoaded', notify);
  window.addEventListener('load', notify);
  window.addEventListener('pageshow', notify);

  function normPath(p) {
    if (!p) return '/';
    if (p.length > 1 && p.charAt(p.length - 1) === '/') p = p.slice(0, -1);
    return p || '/';
  }

  function asUrl(url) {
    if (!url || typeof url !== 'string') return null;
    try {
      var baseEl = document.querySelector('base[href]');
      var base = baseEl && baseEl.href ? baseEl.href : location.href;
      return new URL(url, base);
    } catch (e) { return null; }
  }

  var FIX = { '/login/signup': '/signup', '/login/forgot-password': '/forgot-password' };
  if (FIX[path()]) location.replace(FIX[path()]);

  function isAppPath(p) {
    return /^\/(dashboard|practice|notes|topics|account|analytics|admin)(\/|$)/.test(normPath(p));
  }

  function sameShell(next) {
    return !!(next && isAppPath(location.pathname) && isAppPath(next.pathname));
  }

  function needsDocument(next) {
    if (!next || next.origin !== location.origin) return false;
    if (next.pathname.indexOf('/api/') === 0) return false;
    var changed = normPath(next.pathname) !== normPath(location.pathname) || next.search !== location.search;
    if (!changed) return false;
    // App pages share one shell. Let the router change those pages in place.
    if (sameShell(next)) return false;
    return true;
  }

  function hardGo(next, replace) {
    var dest = next.pathname + next.search + next.hash;
    var skipped = false;
    try {
      var stamp = sessionStorage.getItem('bridging-hard-nav') || '';
      var now = Date.now();
      var parts = stamp.split('|');
      if (parts[0] === dest && now - Number(parts[1]) < 2500) skipped = true;
      if (!skipped) sessionStorage.setItem('bridging-hard-nav', dest + '|' + now);
    } catch (e) {}
    if (skipped) return;
    if (replace) location.replace(dest);
    else location.assign(dest);
  }

  var pushState = history.pushState;
  var replaceState = history.replaceState;
  history.pushState = function (state, title, url) {
    var next = asUrl(url);
    if (needsDocument(next)) {
      hardGo(next, false);
      return;
    }
    var r = pushState.apply(this, arguments);
    notify();
    revealApp();
    return r;
  };
  history.replaceState = function (state, title, url) {
    var next = asUrl(url);
    if (needsDocument(next)) {
      hardGo(next, true);
      return;
    }
    var r = replaceState.apply(this, arguments);
    notify();
    revealApp();
    return r;
  };
  window.addEventListener('popstate', function () {
    notify();
    revealApp();
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js?v=9', { scope: '/' }).catch(function () {});
  }

  document.addEventListener('click', function (event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
    var next = asUrl(link.getAttribute('href'));
    if (!next || next.origin !== location.origin) return;
    if (sameShell(next) && (normPath(next.pathname) !== normPath(location.pathname) || next.search !== location.search)) {
      // App links are handled by the router. Do not turn the click into a document load.
      return;
    }
    if (!needsDocument(next)) return;
    event.preventDefault();
    event.stopPropagation();
    hardGo(next, false);
  }, true);

  function revealApp() {
    if (!isAppPath(location.pathname)) {
      document.documentElement.classList.remove('bl-boot');
      return;
    }
    var app = document.getElementById('app');
    if (!app) return;
    var text = app.innerText || '';
    if (!text.trim()) return;
    if (text.indexOf('Bridge your foundations') !== -1) return;
    document.documentElement.classList.remove('bl-boot');
  }

  if (isAppPath(location.pathname)) {
    var tries = 0;
    var bootTimer = setInterval(function () {
      tries += 1;
      revealApp();
      if (!document.documentElement.classList.contains('bl-boot') || tries > 40) {
        clearInterval(bootTimer);
        document.documentElement.classList.remove('bl-boot');
      }
    }, 100);
    new MutationObserver(revealApp).observe(document.documentElement, { childList: true, subtree: true });
  }

  function checkBuild() {
    fetch('/bridging-build.txt', { cache: 'no-store' })
      .then(function (res) { return res.ok ? res.text() : ''; })
      .then(function (text) {
        var next = String(text || '').trim();
        if (next && next !== BUILD) location.reload();
      })
      .catch(function () {});
  }
  window.addEventListener('focus', checkBuild);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') checkBuild();
  });
})();
