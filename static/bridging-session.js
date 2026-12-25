(function () {
  if (window.__bridgingSessionReady) return;
  window.__bridgingSessionReady = true;

  var cached = null;
  var hasCache = false;
  var cachedAt = 0;
  var inflight = null;
  var documentFresh = true;
  var TTL = 5 * 60 * 1000;

  var ensureInflight = null;
  var ensureCached = null;
  var ensureAt = 0;

  var rawFetch = window.fetch.bind(window);

  function cleanUrl(url) {
    var next = String(url || '');
    while (next.indexOf('/api/api/') !== -1) next = next.replace('/api/api/', '/api/');
    return next;
  }

  function requestUrl(input) {
    if (typeof input === 'string') return input;
    if (typeof URL !== 'undefined' && input instanceof URL) return input.href;
    if (input && typeof input.url === 'string') return input.url;
    return '';
  }

  function rewriteInput(input) {
    var url = requestUrl(input);
    var cleaned = cleanUrl(url);
    if (!url || cleaned === url) return input;
    if (typeof input === 'string') return cleaned;
    if (typeof URL !== 'undefined' && input instanceof URL) return cleaned;
    if (typeof Request !== 'undefined' && input instanceof Request) {
      try { return new Request(cleaned, input); } catch (e) { return cleaned; }
    }
    return cleaned;
  }

  function remember(body) {
    cached = body;
    hasCache = true;
    cachedAt = Date.now();
    documentFresh = false;
  }

  function load(force) {
    if (!force && !documentFresh && hasCache && Date.now() - cachedAt < TTL) {
      return Promise.resolve(cached);
    }
    if (!force && inflight) return inflight;
    inflight = rawFetch('/api/auth/get-session', { credentials: 'include', cache: 'no-store' })
      .then(function (res) { return res.json(); })
      .then(function (body) {
        remember(body);
        inflight = null;
        return cached;
      })
      .catch(function (error) {
        inflight = null;
        throw error;
      });
    return inflight;
  }

  window.bridgingGetSession = function (force) {
    return load(!!force);
  };
  window.bridgingClearSession = function () {
    cached = null;
    hasCache = false;
    cachedAt = 0;
    inflight = null;
    documentFresh = true;
    ensureInflight = null;
    ensureCached = null;
    ensureAt = 0;
    try { sessionStorage.removeItem('bridging.session.cache'); } catch (e) {}
  };

  function isSessionUrl(url) {
    return cleanUrl(url).indexOf('/api/auth/get-session') !== -1;
  }

  function isSeedUrl(url) {
    var cleaned = cleanUrl(url);
    return cleaned.indexOf('/api/admin/seed-syllabus') !== -1 || cleaned.indexOf('/ww/workflows/499be490') !== -1;
  }

  function isEnsureUrl(url) {
    return cleanUrl(url).indexOf('/api/account/ensure-settings') !== -1;
  }

  function onAdminPage() {
    return /^\/admin(\/|$)/.test(location.pathname || '');
  }

  function sessionResponse(body) {
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }

  function blockedSeed() {
    return new Response(JSON.stringify({ error: 'Admin access required' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  function loadEnsure(input, init) {
    if (ensureCached && Date.now() - ensureAt < 15000) {
      return Promise.resolve(new Response(ensureCached.body, { status: ensureCached.status, headers: { 'Content-Type': 'application/json' } }));
    }
    if (ensureInflight) {
      return ensureInflight.then(function (cachedRes) {
        return new Response(cachedRes.body, { status: cachedRes.status, headers: { 'Content-Type': 'application/json' } });
      });
    }
    ensureInflight = rawFetch(input, init).then(function (res) {
      return res.text().then(function (text) {
        ensureCached = { status: res.status, body: text };
        ensureAt = Date.now();
        ensureInflight = null;
        return { status: res.status, body: text };
      });
    }).catch(function (error) {
      ensureInflight = null;
      throw error;
    });
    return ensureInflight.then(function (cachedRes) {
      return new Response(cachedRes.body, { status: cachedRes.status, headers: { 'Content-Type': 'application/json' } });
    });
  }

  var open = XMLHttpRequest.prototype.open;
  var send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    var cleaned = cleanUrl(url);
    this.__bridgingSession = isSessionUrl(cleaned);
    this.__bridgingSeed = isSeedUrl(cleaned) && !onAdminPage();
    this.__bridgingEnsure = isEnsureUrl(cleaned);
    arguments[1] = cleaned;
    return open.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    var xhr = this;
    if (xhr.__bridgingSeed) {
      var denied = JSON.stringify({ error: 'Admin access required' });
      Object.defineProperty(xhr, 'readyState', { configurable: true, get: function () { return 4; } });
      Object.defineProperty(xhr, 'status', { configurable: true, get: function () { return 403; } });
      Object.defineProperty(xhr, 'responseText', { configurable: true, get: function () { return denied; } });
      Object.defineProperty(xhr, 'response', { configurable: true, get: function () { return denied; } });
      if (typeof xhr.onreadystatechange === 'function') xhr.onreadystatechange();
      xhr.dispatchEvent(new Event('readystatechange'));
      xhr.dispatchEvent(new Event('load'));
      xhr.dispatchEvent(new Event('loadend'));
      return;
    }
    if (xhr.__bridgingSession) {
      load(false).then(function (body) {
        var text = JSON.stringify(body);
        Object.defineProperty(xhr, 'readyState', { configurable: true, get: function () { return 4; } });
        Object.defineProperty(xhr, 'status', { configurable: true, get: function () { return 200; } });
        Object.defineProperty(xhr, 'responseText', { configurable: true, get: function () { return text; } });
        Object.defineProperty(xhr, 'response', { configurable: true, get: function () { return text; } });
        if (typeof xhr.onreadystatechange === 'function') xhr.onreadystatechange();
        xhr.dispatchEvent(new Event('readystatechange'));
        xhr.dispatchEvent(new Event('load'));
        xhr.dispatchEvent(new Event('loadend'));
      }).catch(function () {
        send.call(xhr);
      });
      return;
    }
    return send.apply(this, arguments);
  };

  window.fetch = function (input, init) {
    var rewritten = rewriteInput(input);
    var url = requestUrl(rewritten);
    var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    if (isSessionUrl(url)) {
      var force = !!(init && init.bridgingRefresh);
      return load(force).then(sessionResponse);
    }
    if (isSeedUrl(url) && !onAdminPage()) return Promise.resolve(blockedSeed());
    if (isEnsureUrl(url) && method === 'POST') return loadEnsure(rewritten, init);
    return rawFetch(rewritten, init).then(function (res) {
      if (res && res.status === 401) window.bridgingClearSession();
      return res;
    });
  };

  if (navigator.sendBeacon) {
    var rawBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (url, data) {
      return rawBeacon(cleanUrl(url), data);
    };
  }
})();
