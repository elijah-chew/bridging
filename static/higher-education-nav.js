(function injectHigherEducationNav() {
  function onHome() {
    return location.pathname === "/" || location.pathname === "/index.html";
  }

  function isFaq(el) {
    const t = (el.textContent || "").replace(/\s+/g, " ").trim();
    return t === "FAQ";
  }

  function makeLink(href, label, attr, mobile) {
    const a = document.createElement("a");
    a.href = href;
    a.textContent = label;
    a.setAttribute(attr, "1");
    if (mobile) {
      a.style.cssText =
        "display:block;font:400 16px/24px Inter,sans-serif;color:#0F172A;cursor:pointer;padding:12px 0;text-decoration:none;letter-spacing:-0.04em;";
    } else {
      a.style.cssText =
        "color:#0a0a0a;font-size:14px;font-weight:500;letter-spacing:-0.04em;cursor:pointer;text-decoration:none;";
    }
    a.addEventListener("mouseenter", () => {
      a.style.color = "#2F62FD";
    });
    a.addEventListener("mouseleave", () => {
      a.style.color = mobile ? "#0F172A" : "#0a0a0a";
    });
    return a;
  }

  function textOf(el) {
    return (el.textContent || "").replace(/\s+/g, " ").trim();
  }

  function inDrawer(el) {
    var parent = el.parentElement;
    if (!parent) return false;
    return [...parent.children].some(function (child) {
      return textOf(child) === "Features";
    });
  }

  function fixDrawer() {
    document.querySelectorAll("a").forEach(function (link) {
      if (textOf(link) !== "Features") return;
      if ((link.getAttribute("href") || "") !== "") return;
      var menu = link.parentElement;
      if (!menu) return;
      link.style.setProperty("display", "none", "important");
      [...menu.children].forEach(function (child) {
        var label = textOf(child);
        if (label === "Features" || label === "Dashboard") {
          child.style.setProperty("display", "none", "important");
        }
        if (label === "Sign In") child.textContent = "Sign in";
      });
      var faq = [...menu.querySelectorAll("a")].find(function (a) { return textOf(a) === "FAQ"; });
      if (!faq || menu.querySelector("[data-bridging-drawer-he]")) return;
      var higher = faq.cloneNode(true);
      higher.href = "/higher-education";
      higher.textContent = "Higher Education";
      higher.setAttribute("data-bridging-drawer-he", "1");
      higher.removeAttribute("data-ww-uid");
      var about = faq.cloneNode(true);
      about.href = "/about";
      about.textContent = "About";
      about.setAttribute("data-bridging-drawer-about", "1");
      about.removeAttribute("data-ww-uid");
      faq.insertAdjacentElement("afterend", higher);
      higher.insertAdjacentElement("afterend", about);
    });
    document.querySelectorAll('a[href*="login"]').forEach(function (link) {
      if (textOf(link) === "Sign In") link.textContent = "Sign in";
    });
  }

  function run() {
    if (!onHome()) return;
    fixDrawer();
    const nodes = [...document.querySelectorAll("a, p, span, div, button")].filter(isFaq);
    for (const faq of nodes) {
      if (inDrawer(faq)) continue;
      if (faq.nextElementSibling && faq.nextElementSibling.hasAttribute("data-bridging-he-nav")) continue;
      if ((faq.textContent || "").includes("Higher Education")) continue;
      if (faq.closest('[data-section-uid="f9d9c27b-da5f-4e1d-b868-17a802ad6161"]')) continue;
      if (faq.closest(".bl-nav-panel")) continue;
      const mobile = textOf(faq) === "FAQ" && getComputedStyle(faq).fontSize >= "16px";
      const wide = mobile || faq.tagName === "P";
      const he = makeLink("/higher-education", "Higher Education", "data-bridging-he-nav", wide);
      const about = makeLink("/about", "About", "data-bridging-about-nav", wide);
      faq.insertAdjacentElement("afterend", he);
      he.insertAdjacentElement("afterend", about);
    }
  }

  run();
  new MutationObserver(run).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("bridging:route", run);
})();
