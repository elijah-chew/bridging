/* Shows an original figure under the practice prompt when the question has one. */
(function questionDiagram() {
  function onPractice() {
    var path = (location.pathname || "/").replace(/\/+$/, "") || "/";
    return path === "/practice";
  }

  var PROMPT = '[data-ww-uid="cb1a6e43-05fe-4831-8dc5-bed0b06045a5"]';
  var items = [];

  function norm(text) {
    return String(text || "").replace(/\s+/g, " ").trim();
  }

  function visible(el) {
    var rects = el.getClientRects();
    return rects.length > 0 && rects[0].width > 0 && rects[0].height > 0;
  }

  function promptEl() {
    var nodes = document.querySelectorAll(PROMPT);
    for (var i = 0; i < nodes.length; i += 1) {
      if (visible(nodes[i])) return nodes[i];
    }
    return nodes[0] || null;
  }

  function match(text) {
    for (var i = 0; i < items.length; i += 1) {
      if (text.indexOf(items[i].needle) !== -1) return items[i];
    }
    return null;
  }

  function alreadyShown(host, hit) {
    if (!host) return false;
    if (host.querySelector("img, svg, figure, picture")) return true;
    var scope = host.parentElement || host;
    var images = scope.querySelectorAll("img, svg, figure, picture");
    for (var i = 0; i < images.length; i += 1) {
      var node = images[i];
      if (node.closest && node.closest("[data-bridging-diagram]")) continue;
      var src = node.getAttribute("src") || "";
      if (src.indexOf("/diagrams/") !== -1) return true;
      if (hit && hit.path && src.indexOf(hit.path) !== -1) return true;
      if ((node.tagName === "SVG" || node.tagName === "FIGURE" || node.tagName === "PICTURE") && host.parentElement && host.parentElement.contains(node)) return true;
    }
    var next = host.nextElementSibling;
    if (next && !next.hasAttribute("data-bridging-diagram")) {
      if (next.matches("img, svg, figure, picture") || next.querySelector("img, svg, figure, picture")) return true;
    }
    return false;
  }

  function sync() {
    if (!onPractice()) {
      var gone = document.querySelector("[data-bridging-diagram]");
      if (gone) gone.remove();
      return;
    }
    var host = promptEl();
    var hit = host ? match(norm(host.textContent)) : null;
    var fig = document.querySelector("[data-bridging-diagram]");
    if (!host || !hit) {
      if (fig) fig.remove();
      return;
    }
    if (alreadyShown(host, hit)) {
      if (fig) fig.remove();
      return;
    }
    if (!fig) {
      fig = document.createElement("figure");
      fig.setAttribute("data-bridging-diagram", "");
      fig.style.cssText =
        "margin:16px 0 4px;padding:12px;max-width:440px;background:#fff;border:1px solid rgba(0,0,0,.08);border-radius:16px;";
      var img = document.createElement("img");
      img.alt = "";
      img.style.cssText = "display:block;width:100%;height:auto;";
      fig.appendChild(img);
    }
    var image = fig.querySelector("img");
    if (fig.getAttribute("data-src") !== hit.path) {
      fig.setAttribute("data-src", hit.path);
      image.src = hit.path;
      image.alt = hit.alt || "Question diagram";
    }
    if (fig.previousElementSibling !== host) host.insertAdjacentElement("afterend", fig);
  }

  var queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () {
      queued = false;
      sync();
    });
  }

  fetch("/diagrams/manifest.json")
    .then(function (res) {
      if (!res.ok) throw new Error("manifest");
      return res.json();
    })
    .then(function (data) {
      items = Array.isArray(data) ? data : [];
      schedule();
      if (onPractice()) {
        new MutationObserver(schedule).observe(document.body, {
          childList: true,
          subtree: true,
          characterData: true,
        });
      }
      window.addEventListener("bridging:route", schedule);
    })
    .catch(function () {});
})();
