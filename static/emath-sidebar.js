/* Pin a Higher Education link at the bottom of the E-Math sidebar. */
(function emathSidebar() {
  var app = /^\/(dashboard|practice|notes|topics|account|analytics|admin)(\/|$)/;

  if (app.test(location.pathname)) {
    try {
      var bounce = sessionStorage.getItem("bridging_redirect");
      if (bounce && bounce.charAt(0) === "/" && bounce.indexOf("//") === -1) {
        sessionStorage.removeItem("bridging_redirect");
        if (bounce !== location.pathname + location.search) {
          location.replace(bounce);
          return;
        }
      }
    } catch (e) {}
  }

  var CSS_ID = "bridging-he-side-css";
  if (!document.getElementById(CSS_ID)) {
    var style = document.createElement("style");
    style.id = CSS_ID;
    style.textContent =
      "a.bridging-he-side{display:flex;flex-direction:column;align-items:flex-start;gap:2px;margin-top:12px;padding:11px 14px;border-radius:14px;border:1px solid rgba(0,0,0,.08);background:#fff;color:#0a0a0a;font:600 13px/1.2 Inter,sans-serif;letter-spacing:-.01em;text-decoration:none;box-shadow:0 4px 16px rgba(0,0,0,.03);transition:border-color .18s ease,transform .18s ease}" +
      "a.bridging-he-side:hover{border-color:rgba(0,0,0,.22);color:#0a0a0a;transform:translateY(-1px)}" +
      "a.bridging-he-side small{display:block;font:500 11px/1.3 Inter,sans-serif;color:#94a3b8;white-space:nowrap}" +
      "a.bridging-dx-side{display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:12px;color:#6b6b6b;font:500 14px/20px Inter,sans-serif;text-decoration:none;cursor:pointer}" +
      "a.bridging-dx-side svg{display:block;width:18px;height:18px;flex:0 0 auto}";
    document.head.appendChild(style);
  }

  var DX_ICON =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" data-bl="x">' +
    '<path d="m12 14 4-4" data-bl="x"></path><path d="M3.34 19a10 10 0 1 1 17.32 0" data-bl="x"></path></svg>';

  function hrefOf(a) {
    try { return new URL(a.href, location.origin).pathname.replace(/\/+$/, "") || "/"; }
    catch (e) { return (a.getAttribute("href") || "").replace(/\/+$/, ""); }
  }

  function findSidebar() {
    var wanted = { "/dashboard": 1, "/practice": 1, "/notes": 1, "/topics": 1, "/account": 1 };
    var links = [].slice.call(document.querySelectorAll("a[href]")).filter(function (a) {
      return wanted[hrefOf(a)];
    });
    if (links.length < 3) return null;
    var node = links[0];
    while (node && node !== document.body) {
      var hits = 0;
      node.querySelectorAll("a[href]").forEach(function (a) {
        if (wanted[hrefOf(a)]) hits += 1;
      });
      var r = node.getBoundingClientRect();
      if (hits >= 3 && r.width > 80 && r.width < 360 && r.height > 180) return node;
      node = node.parentElement;
    }
    return null;
  }

  /* Diagnostic sits under Practice, styled as one of the sidebar's own links. */
  function injectDiagnostic(side) {
    var practice = null;
    side.querySelectorAll("a[href]").forEach(function (a) {
      if (!practice && hrefOf(a) === "/practice") practice = a;
    });
    if (!practice || !practice.parentNode) return;
    var a = document.createElement("a");
    a.className = "bridging-dx-side";
    a.href = "/diagnostic";
    a.setAttribute("data-bl", "navlink");
    a.innerHTML = DX_ICON + '<span data-bl="x">Diagnostic</span>';
    practice.parentNode.insertBefore(a, practice.nextSibling);
  }

  function inject() {
    var hasHe = !!document.querySelector("a.bridging-he-side");
    var hasDx = !!document.querySelector("a.bridging-dx-side");
    if (hasHe && hasDx) return true;
    var side = findSidebar();
    if (!side) return false;
    if (!hasDx) injectDiagnostic(side);
    if (!hasHe) {
      var a = document.createElement("a");
      a.className = "bridging-he-side";
      a.href = "/higher-education";
      a.innerHTML = "Higher Education<small>Calculator and cut-offs</small>";
      side.appendChild(a);
    }
    return true;
  }

  function tick() {
    if (!app.test(location.pathname)) {
      document.querySelectorAll("a.bridging-he-side, a.bridging-dx-side").forEach(function (old) { old.remove(); });
      return;
    }
    inject();
  }

  tick();
  new MutationObserver(tick).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("bridging:route", tick);
})();
