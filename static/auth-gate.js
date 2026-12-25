(function () {
  try {
    var oauthParams = new URLSearchParams(location.search);
    var oauthCode = oauthParams.get('code');
    var oauthPath = (location.pathname || '/').replace(/\/+$/, '') || '/';
    if (oauthCode && oauthPath !== '/api/auth/callback' && oauthPath !== '/auth/callback') {
      location.replace('/api/auth/callback?code=' + encodeURIComponent(oauthCode));
      return;
    }
  } catch (e) {}

  var ADMIN_EMAIL = '3lijahzhou@gmail.com';
  var gated = /^\/(practice|notes|topics|dashboard|analytics|account|admin)(\/|$)/;
  var adminPath = /^\/admin(\/|$)/;
  var checking = false;

  if (adminPath.test(location.pathname)) {
    document.documentElement.classList.add('admin-pending');
    var lock = document.createElement('style');
    lock.id = 'bridging-admin-lock';
    lock.textContent = 'html.admin-pending body{visibility:hidden!important}';
    document.head.appendChild(lock);
  }

  function unlockAdmin() {
    document.documentElement.classList.remove('admin-pending');
    var lockEl = document.getElementById('bridging-admin-lock');
    if (lockEl) lockEl.remove();
  }

  function supabaseSessionEmail() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i) || '';
        if (!/^sb-.*-auth-token$/i.test(key)) continue;
        var raw = localStorage.getItem(key);
        if (!raw) continue;
        var data = JSON.parse(raw);
        var email = (data && data.user && data.user.email) || (data && data.currentSession && data.currentSession.user && data.currentSession.user.email);
        if (email) return String(email).trim().toLowerCase();
      }
    } catch (e) {}
    return '';
  }

  function sessionLooksValid(payload) {
    if (!payload) return false;
    if (payload.user && (payload.user.id || payload.user.email)) return true;
    if (payload.session && payload.session.userId) return true;
    return false;
  }

  function sessionEmail(payload) {
    var email = payload && payload.user && payload.user.email;
    return String(email || '').trim().toLowerCase();
  }

  function isAdminSession(payload) {
    if (sessionEmail(payload) === ADMIN_EMAIL) return true;
    if (supabaseSessionEmail() === ADMIN_EMAIL) return true;
    return false;
  }

  function removeFloatingBrix() {
    var byId = document.getElementById('bridging-brix');
    if (byId) byId.remove();
    var imgs = document.querySelectorAll('img[src*="/brand/brix.png"], img[src*="brix.png"]');
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i];
      var style = window.getComputedStyle(img);
      if (style.position === 'fixed' || img.id === 'bridging-brix') img.remove();
    }
  }

  function loginRedirect() {
    var next = (location.pathname || '/') + (location.search || '');
    return '/login?redirect=' + encodeURIComponent(next);
  }

  function readSession() {
    return window.bridgingGetSession
      ? window.bridgingGetSession()
      : fetch('/api/auth/get-session', { credentials: 'include' }).then(function (res) { return res.json(); });
  }

  function guard(attempt) {
    removeFloatingBrix();
    if (!gated.test(location.pathname)) {
      checking = false;
      return;
    }
    if (checking && !attempt) return;
    checking = true;
    readSession()
      .then(function (session) {
        if (adminPath.test(location.pathname)) {
          if (isAdminSession(session)) {
            checking = false;
            unlockAdmin();
            removeFloatingBrix();
            return;
          }
          if (sessionLooksValid(session)) {
            checking = false;
            location.replace('/dashboard');
            return;
          }
          checking = false;
          location.replace(loginRedirect());
          return;
        }
        if (sessionLooksValid(session)) {
          checking = false;
          removeFloatingBrix();
          return;
        }
        checking = false;
        location.replace(loginRedirect());
      })
      .catch(function () {
        var next = (attempt || 0) + 1;
        if (next < 6) {
          setTimeout(function () { guard(next); }, 250);
          return;
        }
        checking = false;
        location.replace(loginRedirect());
      });
  }

  function dashboardTarget(node) {
    if (!node || !node.closest) return null;
    var el = node.closest("a,button,span,p,div");
    if (!el) return null;
    var text = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (text !== "Dashboard" && text !== "Go to Dashboard") return null;
    if (text === "Dashboard" && el.closest("[data-bl=side], [data-bl=tabbar], .bridging-he-side")) return null;
    return el;
  }

  document.addEventListener("click", function (event) {
    var path = (location.pathname || "/").replace(/\/+$/, "") || "/";
    if (path !== "/" && path !== "/index.html") return;
    var target = dashboardTarget(event.target);
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    (window.bridgingGetSession ? window.bridgingGetSession() : fetch("/api/auth/get-session", { credentials: "include" }).then(function (res) { return res.json(); }))
      .then(function (session) {
        location.assign(sessionLooksValid(session) ? "/dashboard" : "/login?redirect=/dashboard");
      })
      .catch(function () {
        location.assign("/login?redirect=/dashboard");
      });
  }, true);

  var rewritingCtas = false;
  function signedInLabel(session) {
    var name = session && session.user && (session.user.name || session.user.email);
    name = String(name || "").trim();
    if (!name) return "Signed in";
    if (name.indexOf("@") >= 0) name = name.split("@")[0];
    return name;
  }

  function rewriteSignedInCtas() {
    if (rewritingCtas) return;
    rewritingCtas = true;
    (window.bridgingGetSession ? window.bridgingGetSession() : fetch("/api/auth/get-session", { credentials: "include" }).then(function (res) { return res.json(); }))
      .then(function (session) {
        if (!sessionLooksValid(session)) {
          rewritingCtas = false;
          return;
        }
        var label = signedInLabel(session);
        document.querySelectorAll("a[href]").forEach(function (link) {
          var href = (link.getAttribute("href") || "").replace(/\/+$/, "");
          var text = (link.textContent || "").replace(/\s+/g, " ").trim();
          var guestHref = href === "/signup" || href === "signup" || href === "/login" || href === "login" || href.indexOf("/login?") === 0 || href.indexOf("/signup?") === 0;
          if (!guestHref && !/^(sign in|sign up|start revising)/i.test(text)) return;
          if (/start revising/i.test(text)) {
            link.setAttribute("href", "/practice");
            link.textContent = text.indexOf("→") >= 0 ? "Continue practice →" : "Continue practice";
            return;
          }
          if (/^(sign in|sign up)$/i.test(text) || href === "/login" || href === "login" || href.indexOf("/login?") === 0) {
            link.setAttribute("href", "/dashboard");
            link.textContent = label;
            link.setAttribute("aria-label", "Signed in as " + label);
          }
        });
        rewritingCtas = false;
      })
      .catch(function () { rewritingCtas = false; });
  }

  var push = history.pushState;
  history.pushState = function () {
    var result = push.apply(this, arguments);
    guard(0);
    return result;
  };
  var replace = history.replaceState;
  history.replaceState = function () {
    var result = replace.apply(this, arguments);
    guard(0);
    return result;
  };
  window.addEventListener('popstate', function () { guard(0); });
  guard(0);

  function appPath() {
    return (location.pathname || "/").replace(/\/+$/, "") || "/";
  }

  function injectSignOut() {
    if (!gated.test(location.pathname)) {
      var old = document.getElementById("bridging-sign-out");
      if (old) old.remove();
      return;
    }
    if (document.getElementById("bridging-sign-out")) return;
    var profile = document.querySelector("[data-bl=profile], a[href='/account/'], a[href='/account']");
    var host = profile && profile.parentElement ? profile.parentElement : document.querySelector("[data-bl=side]");
    if (!host) return;
    var btn = document.createElement("button");
    btn.id = "bridging-sign-out";
    btn.type = "button";
    btn.textContent = "Sign out";
    btn.style.cssText = "display:block;width:100%;margin-top:8px;padding:10px 14px;border-radius:14px;border:1px solid rgba(0,0,0,.08);background:#fff;color:#0a0a0a;font:600 13px/1.2 Inter,sans-serif;cursor:pointer";
    btn.addEventListener("click", function () {
      btn.disabled = true;
      try {
        Object.keys(localStorage).forEach(function (key) {
          if (key.indexOf("variable-") === 0 || key === "bridging-daily-streak") localStorage.removeItem(key);
        });
      } catch (e) {}
      if (window.bridgingClearSession) window.bridgingClearSession();
      fetch("/api/auth/sign-out", { method: "POST", credentials: "include" })
        .catch(function () {})
        .then(function () { location.assign("/"); });
    });
    host.appendChild(btn);
  }

  function accountField(placeholder) {
    return document.querySelector('input[placeholder="' + placeholder + '"]');
  }

  document.addEventListener("click", function (event) {
    if (appPath() !== "/account") return;
    var btn = event.target && event.target.closest ? event.target.closest("button") : null;
    if (!btn) return;
    var label = (btn.textContent || "").replace(/\s+/g, " ").trim();
    if (label !== "Change Password") return;
    var currentEl = accountField("Current password");
    var nextEl = accountField("New password");
    var confirmEl = accountField("Confirm new password");
    if (!currentEl || !nextEl || !confirmEl) return;
    event.preventDefault();
    event.stopPropagation();
    var currentPassword = currentEl.value || "";
    var newPassword = nextEl.value || "";
    if (!currentPassword || !newPassword) return;
    if (newPassword !== (confirmEl.value || "")) {
      alert("New password and confirmation do not match.");
      return;
    }
    btn.disabled = true;
    fetch("/api/auth/change-password", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: currentPassword, newPassword: newPassword })
    }).then(function (res) {
      return res.json().then(function (body) { return { ok: res.ok, body: body }; });
    }).then(function (result) {
      btn.disabled = false;
      if (!result.ok) {
        alert((result.body && (result.body.message || result.body.error)) || "Could not change password.");
        return;
      }
      currentEl.value = "";
      nextEl.value = "";
      confirmEl.value = "";
      alert("Password updated.");
    }).catch(function () {
      btn.disabled = false;
      alert("Could not change password.");
    });
  }, true);

  function clearStudentLocalState() {
    try {
      Object.keys(localStorage).forEach(function (key) {
        if (key.indexOf("variable-") === 0 || key === "bridging-daily-streak") localStorage.removeItem(key);
      });
    } catch (e) {}
  }
  (window.bridgingGetSession ? window.bridgingGetSession() : fetch("/api/auth/get-session", { credentials: "include" }).then(function (res) { return res.json(); }))
    .then(function (session) {
      var id = session && session.user && (session.user.id || session.user.email);
      if (!id) return;
      var previous = "";
      try { previous = localStorage.getItem("bridging.session_user") || ""; } catch (e) {}
      if (previous && previous !== String(id)) clearStudentLocalState();
      try { localStorage.setItem("bridging.session_user", String(id)); } catch (e) {}
    })
    .catch(function () {});

  injectSignOut();
  rewriteSignedInCtas();
  setTimeout(rewriteSignedInCtas, 600);
  setTimeout(rewriteSignedInCtas, 1800);
  new MutationObserver(function () {
    injectSignOut();
    rewriteSignedInCtas();
  }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("bridging:route", function () {
    injectSignOut();
    rewriteSignedInCtas();
    guard(0);
  });
})();
