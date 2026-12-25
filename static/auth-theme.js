/* Restyle login / signup / forgot-password to the landing aesthetic. */
(function authTheme() {
  try {
    var oauthParams = new URLSearchParams(location.search);
    var oauthCode = oauthParams.get('code');
    var oauthPath = (location.pathname || '/').replace(/\/+$/, '') || '/';
    if (oauthCode && oauthPath !== '/api/auth/callback' && oauthPath !== '/auth/callback') {
      location.replace('/api/auth/callback?code=' + encodeURIComponent(oauthCode));
      return;
    }
  } catch (e) {}

  function pathName() {
    return (location.pathname || "/").replace(/\/+$/, "") || "/";
  }
  function isAuth(p) {
    return p === "/login" || p === "/signup" || p === "/forgot-password";
  }
  function rememberRedirect() {
    var redirect = new URLSearchParams(location.search).get("redirect");
    if (redirect && redirect.charAt(0) === "/" && redirect.indexOf("//") === -1) {
      try { sessionStorage.setItem("bridging_redirect", redirect); } catch (e) {}
    }
  }

  function signedInDestination() {
    try {
      var stored = sessionStorage.getItem("bridging_redirect");
      if (stored && stored.charAt(0) === "/" && stored.indexOf("//") === -1) return stored;
    } catch (e) {}
    var redirect = new URLSearchParams(location.search).get("redirect");
    if (redirect && redirect.charAt(0) === "/" && redirect.indexOf("//") === -1) return redirect;
    return "/dashboard";
  }

  if (isAuth(pathName()) && pathName() !== "/forgot-password") {
    (window.bridgingGetSession ? window.bridgingGetSession() : fetch("/api/auth/get-session", { credentials: "include" }).then(function (res) { return res.json(); }))
      .then(function (session) {
        if (session && session.user && (session.user.id || session.user.email)) {
          location.replace(signedInDestination());
        }
      })
      .catch(function () {});
  }

  var css =
    "html.bl-auth,html.bl-auth body{background:#fff!important;min-height:100%;}" +
    "html.bl-auth body{font-family:Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased;}" +
    ".bl-auth-glow{position:fixed;pointer-events:none;border-radius:50%;z-index:0}" +
    ".bl-auth-glow.a{width:560px;height:560px;left:-180px;top:-160px;background:rgba(59,130,246,.16);filter:blur(90px)}" +
    ".bl-auth-glow.b{width:640px;height:640px;right:-240px;top:18%;background:rgba(6,182,212,.12);filter:blur(120px)}" +
    ".bl-auth-glow.c{width:520px;height:520px;left:-160px;bottom:-200px;background:rgba(47,98,253,.10);filter:blur(110px)}" +
    "html.bl-auth #app,.bl-auth [data-section-uid],.bl-auth .section-base{position:relative;z-index:1;background:transparent!important}" +
    "html.bl-auth h1,html.bl-auth h2{font:600 clamp(28px,4vw,40px)/1.08 Inter,sans-serif!important;letter-spacing:-.05em!important;color:#0a0a0a!important}" +
    "html.bl-auth h1 em,html.bl-auth h2 em{font-family:'Source Serif 4',Georgia,serif;font-style:italic;font-weight:600;letter-spacing:-.06em}" +
    "html.bl-auth p{color:#6b6b6b!important}" +
    "html.bl-auth input,html.bl-auth .ww-input-basic{border-radius:12px!important;border:1px solid rgba(0,0,0,.08)!important;background:#fbfbfb!important;font:400 15px/1.4 Inter,sans-serif!important;min-height:46px!important}" +
    "html.bl-auth input:focus,html.bl-auth .ww-input-basic:focus{outline:none!important;border-color:#3b82f6!important;box-shadow:0 0 0 3px rgba(59,130,246,.16)!important;background:#fff!important}" +
    "html.bl-auth button[type=submit],html.bl-auth button.ww-button{border-radius:9999px!important;background:#0a0a0a!important;color:#fff!important;font:600 15px/1 Inter,sans-serif!important;letter-spacing:-.01em!important;min-height:48px!important;border:0!important;box-shadow:none!important;transition:transform .2s ease,box-shadow .2s ease}" +
    "html.bl-auth button[type=submit]:hover,html.bl-auth button.ww-button:hover{transform:translateY(-1px);box-shadow:0 12px 28px rgba(10,10,10,.18)!important}" +
    "html.bl-auth a{color:#3b82f6!important;font-weight:500}" +
    "html.bl-auth label{font:500 13px/1 Inter,sans-serif!important;color:#64748b!important;letter-spacing:-.01em!important}" +
    ".bl-auth-card-hit{border-radius:20px!important;border:1px solid rgba(0,0,0,.08)!important;box-shadow:0 8px 32px rgba(0,0,0,.04)!important;background:#fff!important;padding:34px 30px 30px!important}" +
    ".bl-auth-outer{background:transparent!important;border:0!important;box-shadow:none!important;border-radius:0!important}" +
    "html.bl-auth .bl-auth-title{font:600 28px/1.1 Inter,sans-serif!important;letter-spacing:-.045em!important;color:#0a0a0a!important;margin:0 0 8px!important}" +
    "html.bl-auth .bl-auth-title em{font-family:'Source Serif 4',Georgia,serif;font-style:italic;font-weight:600;letter-spacing:-.05em}" +
    "html.bl-auth .bl-auth-sub{font:400 15px/1.5 Inter,sans-serif!important;color:#6b6b6b!important;margin:0 auto 22px!important;max-width:300px}" +
    "html.bl-auth .bl-auth-label{display:block;width:100%;text-align:left;font:500 12.5px/1.2 Inter,sans-serif;color:#475569;margin:0 0 7px}" +
    "html.bl-auth .bl-auth-switch{display:flex!important;flex-direction:row!important;justify-content:center!important;align-items:center!important;gap:5px!important;white-space:nowrap}" +
    "html.bl-auth .bl-auth-switch *{white-space:nowrap}" +
    "@media (max-width:480px){.bl-auth-card-hit{padding:28px 20px 24px!important}}" +
    "html.bl-auth .bl-auth-fine{font:400 12.5px/1.5 Inter,sans-serif!important;color:#94a3b8!important}" +
    "html.bl-auth .bl-auth-fine a{color:#6b6b6b!important;text-decoration:none!important;border-bottom:1px solid rgba(0,0,0,.18)}" +
    "html.bl-auth .bl-google-wrap{margin:0 0 18px}" +
    "html.bl-auth button.bl-google{display:flex!important;align-items:center;justify-content:center;gap:10px;width:100%;min-height:48px!important;padding:0 16px!important;border-radius:9999px!important;border:1px solid rgba(0,0,0,.12)!important;background:#fff!important;color:#0a0a0a!important;font:600 15px/1 Inter,sans-serif!important;letter-spacing:-.01em!important;box-shadow:none!important;cursor:pointer}" +
    "html.bl-auth button.bl-google:hover{background:#f8fafc!important;transform:none!important;box-shadow:none!important}" +
    "html.bl-auth button.bl-google:disabled{opacity:.6;cursor:wait}" +
    "html.bl-auth button.bl-google svg{width:18px;height:18px;flex:none}" +
    "html.bl-auth .bl-google-or{display:flex;align-items:center;gap:12px;margin:16px 0 0;color:#94a3b8;font:500 12px/1 Inter,sans-serif;letter-spacing:.04em;text-transform:lowercase}" +
    "html.bl-auth .bl-google-or:before,html.bl-auth .bl-google-or:after{content:'';height:1px;flex:1;background:rgba(0,0,0,.08)}" +
    "html.bl-auth .bl-google-error{margin:10px 0 0;color:#b91c1c!important;font:500 13px/1.4 Inter,sans-serif!important;text-align:center}" +
    "#bl-auth-boot{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:2;font:600 16px/1.4 Inter,sans-serif;color:#0a0a0a;letter-spacing:-.02em}" +
    "html.bl-auth-ready #bl-auth-boot{display:none!important}";

  if (!document.getElementById("bl-auth-css")) {
    var style = document.createElement("style");
    style.id = "bl-auth-css";
    style.textContent = css;
    document.head.appendChild(style);
  }

  if (!document.querySelector('link[href*="Source+Serif+4"]')) {
    var font = document.createElement("link");
    font.rel = "stylesheet";
    font.href = "https://fonts.googleapis.com/css2?family=Source+Serif+4:ital,wght@1,600&display=swap";
    document.head.appendChild(font);
  }

  function accent(el, word) {
    if (!el || el.querySelector("em")) return;
    var t = (el.textContent || "").trim();
    var i = t.toLowerCase().lastIndexOf(word);
    if (i < 0) return;
    el.textContent = "";
    el.appendChild(document.createTextNode(t.slice(0, i)));
    var em = document.createElement("em");
    em.textContent = t.slice(i, i + word.length);
    el.appendChild(em);
    if (i + word.length < t.length) el.appendChild(document.createTextNode(t.slice(i + word.length)));
  }

  var googleIcon =
    '<svg viewBox="0 0 48 48" aria-hidden="true">' +
    '<path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3.1l5.7-5.7C34.2 6.1 29.4 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.3-.4-3.5z"/>' +
    '<path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 16 19 12 24 12c3.1 0 5.8 1.2 8 3.1l5.7-5.7C34.2 6.1 29.4 4 24 4 16.3 4 9.6 8.3 6.3 14.7z"/>' +
    '<path fill="#4CAF50" d="M24 44c5.2 0 10-2 13.6-5.2l-6.3-5.3C29.3 35.1 26.8 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>' +
    '<path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-1 2.9-3.1 5.2-5.9 6.5l6.3 5.3C38.2 37.3 44 32 44 24c0-1.2-.1-2.3-.4-3.5z"/>' +
    '</svg>';

  function fieldBlock(input) {
    var node = input;
    while (node.parentElement && node.parentElement !== document.body) {
      var parent = node.parentElement;
      if (parent.querySelectorAll('input').length > 1 || parent.querySelector('h1, h2')) return node;
      node = parent;
    }
    return input.parentElement;
  }

  function mountGoogle() {
    var path = pathName();
    if (path !== "/login" && path !== "/signup") return;
    if (document.querySelector(".bl-google")) return;
    var params = new URLSearchParams(location.search);
    var first = document.querySelector('input');
    var block = first ? fieldBlock(first) : null;
    if (!block || !block.parentElement) return;
    var wrap = document.createElement('div');
    wrap.className = 'bl-google-wrap';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bl-google';
    btn.innerHTML = googleIcon + '<span>Continue with Google</span>';
    var or = document.createElement('div');
    or.className = 'bl-google-or';
    or.textContent = 'or';
    wrap.appendChild(btn);
    if (params.get('error') === 'google') {
      var err = document.createElement('div');
      err.className = 'bl-google-error';
      err.textContent = path === '/signup'
        ? "Google sign-up didn't finish. Try again."
        : "Google sign-in didn't finish. Try again.";
      wrap.appendChild(err);
    }
    wrap.appendChild(or);
    block.parentElement.insertBefore(wrap, block);
    btn.addEventListener('click', function () {
      if (btn.disabled) return;
      btn.disabled = true;
      var label = btn.querySelector('span');
      if (label) label.textContent = 'Opening Google…';
      fetch('/api/auth/sign-in/social', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'google',
          from: path === '/signup' ? 'signup' : 'login',
          callbackURL: signedInDestination()
        })
      }).then(function (r) {
        return r.json().then(function (j) { return { ok: r.ok, body: j }; });
      }).then(function (res) {
        if (res.ok && res.body && res.body.url) {
          try {
            sessionStorage.setItem('bridging.pkce', JSON.stringify({
              storage: res.body.handoff || {},
              from: path === '/signup' ? 'signup' : 'login'
            }));
          } catch (e) {}
          location.href = res.body.url;
          return;
        }
        btn.disabled = false;
        if (label) label.textContent = 'Continue with Google';
        var note = wrap.querySelector('.bl-google-error');
        if (!note) {
          note = document.createElement('div');
          note.className = 'bl-google-error';
          wrap.insertBefore(note, or);
        }
        note.textContent = (res.body && res.body.message) || 'Google sign-up is unavailable right now.';
      }).catch(function () {
        btn.disabled = false;
        if (label) label.textContent = 'Continue with Google';
      });
    });
  }

  function ensureH1() {
    if (document.querySelector("h1")) return;
    var heads = document.querySelectorAll("h2, p, div, span");
    for (var i = 0; i < heads.length; i++) {
      var text = (heads[i].textContent || "").replace(/\s+/g, " ").trim();
      if (text.length > 40) continue;
      if (!/^(welcome back|create an account|forgot password|reset password)\b/i.test(text)) continue;
      if (heads[i].querySelector("input, button, a")) continue;
      var h1 = document.createElement("h1");
      h1.className = heads[i].className;
      h1.innerHTML = heads[i].innerHTML;
      heads[i].parentElement.replaceChild(h1, heads[i]);
      return;
    }
  }

  function polish() {
    ensureH1();
    var heads = document.querySelectorAll("h1, h2, p");
    heads.forEach(function (el) {
      var t = (el.textContent || "").trim();
      if (/welcome back/i.test(t)) { accent(el, "back"); el.classList.add("bl-auth-title"); }
      else if (/create an account/i.test(t)) { accent(el, "account"); el.classList.add("bl-auth-title"); }
      else if (/^(forgot|reset) /i.test(t) && el.tagName !== "A") { accent(el, "password"); el.classList.add("bl-auth-title"); }
      else if (/^(start mastering|sign in to your|enter your email)/i.test(t)) el.classList.add("bl-auth-sub");
      else if (/^by clicking/i.test(t)) el.classList.add("bl-auth-fine");
      else if (/^(don't|dont|already) have an account/i.test(t) && el.parentElement) el.parentElement.classList.add("bl-auth-switch");
      if (/BRIDGING/.test(t) && el.children.length === 0) el.textContent = t.replace(/BRIDGING/g, "Bridging");
    });

    // Login export ships the email field without a label; add one.
    var email = document.querySelector("input[type=email]");
    if (email && email.parentElement && !email.parentElement.querySelector(".bl-auth-label")) {
      var hasLabel = Array.prototype.some.call(document.querySelectorAll("label, p, span, div"), function (n) {
        return n.children.length === 0 && /^email$/i.test(n.textContent.trim());
      });
      if (!hasLabel) {
        var lab = document.createElement("div");
        lab.className = "bl-auth-label";
        lab.textContent = "Email";
        email.parentElement.insertBefore(lab, email.parentElement.firstChild);
      }
    }
    var btn = document.querySelector("button[type=submit], button.ww-button");
    if (btn) {
      // Innermost box that holds the whole form becomes the one card.
      var card = btn.parentElement;
      var best = null;
      for (var i = 0; i < 10 && card && card !== document.body; i++) {
        var r = card.getBoundingClientRect();
        if (r.width > 280 && r.width < 560 && r.height > 300 && card.querySelector("input") && card.querySelector(".bl-auth-title")) {
          best = card;
          break;
        }
        card = card.parentElement;
      }
      if (best && !best.classList.contains("bl-auth-card-hit")) {
        document.querySelectorAll(".bl-auth-card-hit").forEach(function (el) {
          el.classList.remove("bl-auth-card-hit");
        });
        best.classList.add("bl-auth-card-hit");
      }
      // Any boxed wrapper around it (logo + card + footer) goes flat, so
      // the card never sits inside a second card.
      var up = best ? best.parentElement : null;
      for (var j = 0; j < 8 && up && up !== document.body; j++) {
        var cs = getComputedStyle(up);
        var w = up.getBoundingClientRect().width;
        var boxed = cs.boxShadow !== "none" || parseFloat(cs.borderTopWidth) > 0 ||
          (cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent");
        if (boxed && w < 760) up.classList.add("bl-auth-outer");
        up = up.parentElement;
      }
    }
  }

  var obs = null;
  var paintQueued = false;
  function paint() {
    if (paintQueued) return;
    paintQueued = true;
    setTimeout(function () {
      paintQueued = false;
      if (!isAuth(pathName())) return;
      mountGoogle();
      polish();
      markAuthReady();
    }, 40);
  }
  function markAuthReady() {
    if (document.querySelector("input[type=email], input[type=password], button.bl-google")) {
      document.documentElement.classList.add("bl-auth-ready");
    }
  }
  function enter() {
    rememberRedirect();
    document.documentElement.classList.add("bl-auth");
    markAuthReady();
    if (!document.querySelector(".bl-auth-glow")) {
      ["a", "b", "c"].forEach(function (k) {
        var g = document.createElement("div");
        g.className = "bl-auth-glow " + k;
        g.setAttribute("aria-hidden", "true");
        document.body.appendChild(g);
      });
    }
    paint();
    if (!obs) {
      obs = new MutationObserver(paint);
      obs.observe(document.documentElement, { childList: true, subtree: true });
    }
  }
  function leave() {
    document.documentElement.classList.remove("bl-auth");
    document.querySelectorAll(".bl-auth-glow, .bl-google-wrap").forEach(function (el) { el.remove(); });
    if (obs) { obs.disconnect(); obs = null; }
  }
  function sync() {
    if (isAuth(pathName())) enter();
    else leave();
  }

  var signing = false;
  function showAuthError(message) {
    var note = document.querySelector(".bl-auth-error");
    if (!note) {
      note = document.createElement("div");
      note.className = "bl-google-error bl-auth-error";
      var anchor = document.querySelector("button[type=submit], button.ww-button");
      if (anchor && anchor.parentElement) anchor.parentElement.insertBefore(note, anchor);
      else document.body.appendChild(note);
    }
    note.textContent = message;
  }
  function afterAuth() {
    var next = "/dashboard";
    try {
      var stored = sessionStorage.getItem("bridging_redirect");
      if (stored && stored.charAt(0) === "/" && stored.indexOf("//") === -1) next = stored;
      sessionStorage.removeItem("bridging_redirect");
    } catch (e) {}
    location.assign(next);
  }
  document.addEventListener("click", function (event) {
    if (!isAuth(pathName())) return;
    var btn = event.target && event.target.closest ? event.target.closest("button") : null;
    if (!btn || btn.classList.contains("bl-google")) return;
    var label = (btn.textContent || "").replace(/\s+/g, " ").trim();
    if (!/sign in|log in|create account|sign up/i.test(label)) return;
    var emailEl = document.querySelector("input[type=email]");
    var passEl = document.querySelector("input[type=password]");
    if (!emailEl || !passEl) return;
    var email = (emailEl.value || "").trim();
    var password = passEl.value || "";
    if (!email || !password) return;
    event.preventDefault();
    event.stopPropagation();
    if (signing) return;
    signing = true;
    btn.disabled = true;
    var body = { email: email, password: password, rememberMe: true };
    var endpoint = "/api/auth/sign-in/email";
    if (pathName() === "/signup") {
      endpoint = "/api/auth/sign-up/email";
      var nameEl = document.querySelector("input[type=text], input:not([type])");
      if (nameEl && nameEl !== emailEl) body.name = (nameEl.value || "").trim();
    }
    fetch(endpoint, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().then(function (j) { return { ok: r.ok, body: j }; }).catch(function () { return { ok: r.ok, body: {} }; });
    }).then(function (res) {
      if (res.ok) { afterAuth(); return; }
      signing = false;
      btn.disabled = false;
      showAuthError((res.body && (res.body.message || res.body.error)) || "Sign-in failed. Check your email and password.");
    }).catch(function () {
      signing = false;
      btn.disabled = false;
      showAuthError("Sign-in failed. Try again.");
    });
  }, true);

  sync();
  window.addEventListener("bridging:route", sync);
})();
