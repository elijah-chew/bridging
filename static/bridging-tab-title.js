(function () {
  var TAB = 'Bridging';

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
    var wanted = TITLES[path()] || TAB;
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

  function needsDocument(next) {
    if (!next || next.origin !== location.origin) return false;
    if (next.pathname.indexOf('/api/') === 0) return false;
    return normPath(next.pathname) !== normPath(location.pathname) || next.search !== location.search;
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
    return r;
  };
  window.addEventListener('popstate', notify);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js?v=9', { scope: '/' }).catch(function () {});
  }

  document.addEventListener('click', function (event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
    var next = asUrl(link.getAttribute('href'));
    if (!needsDocument(next)) return;
    event.preventDefault();
    event.stopPropagation();
    hardGo(next, false);
  }, true);
})();
