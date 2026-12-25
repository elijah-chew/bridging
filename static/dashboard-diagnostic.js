/**
 * Dashboard add-ons for the diagnostic test:
 *  - the hero button leads to the diagnostic until it has been taken, then to Practice
 *  - a "Predicted grade" card sits under the hero and follows the student's practice
 *
 * The dashboard is drawn by the app, so this script only adds to it. It watches for
 * nodes being added or removed (never attributes or text) and writes only when a
 * value is actually different, so it cannot feed itself.
 */
(function () {
  'use strict';

  var API = '/api/practice/diagnostic?summary=1';
  var DIAGNOSTIC = '/diagnostic';
  var CTA_UID = 'b38a6a52-65c2-414d-ae5b-cc3d5143646e';
  var HERO_ROW_UID = '10743702-708e-4f65-a714-92a47e2085ee';
  var DONE_KEY = 'bridging-diagnostic-done';
  var CARD_ID = 'bridging-predicted-grade';
  var TAKE_LABEL = 'Take the diagnostic test';
  var DONE_LABEL = 'Continue practising';
  var NOTE = 'Estimate from your practice and school results, not an official prediction.';

  function onDashboard() {
    return location.pathname.replace(/\/+$/, '') === '/dashboard';
  }
  if (!onDashboard()) return;

  var state = 'loading';   // loading | ready | error | signedOut
  var summary = null;      // latest answer from the server
  var completed = readDone();
  var cta = null;
  var heroRow = null;
  var card = null;
  var rendered = '';       // what the card currently shows, so it is only rebuilt on change
  var queued = false;
  var loading = false;

  /* ---------- small helpers ---------- */

  function readDone() {
    try { return Boolean(localStorage.getItem(DONE_KEY)); } catch (e) { return false; }
  }

  function writeDone(userId, done) {
    try {
      if (done && userId) localStorage.setItem(DONE_KEY, String(userId));
      else localStorage.removeItem(DONE_KEY);
    } catch (e) { /* storage blocked: the button simply updates a moment later */ }
  }

  /** Every node carries data-bl so the app theme leaves it alone. */
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    node.setAttribute('data-bl', 'x');
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        if (key === 'text') node.textContent = attrs[key];
        else if (key === 'class') node.className = attrs[key];
        else node.setAttribute(key, attrs[key]);
      });
    }
    (children || []).forEach(function (child) { if (child) node.appendChild(child); });
    return node;
  }

  function svg(tag, attrs) {
    var node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    node.setAttribute('data-bl', 'x');
    Object.keys(attrs || {}).forEach(function (key) { node.setAttribute(key, attrs[key]); });
    return node;
  }

  function plural(count, word) {
    return count + ' ' + word + (count === 1 ? '' : 's');
  }

  function addStyles() {
    if (document.getElementById('bridging-predicted-grade-style')) return;
    var style = document.createElement('style');
    style.id = 'bridging-predicted-grade-style';
    style.textContent = [
      '#' + CARD_ID + '{box-sizing:border-box;position:relative;z-index:1;align-self:stretch;flex:0 0 auto;flex-shrink:0;width:100%;height:auto;min-height:0;overflow:visible;padding:20px 24px;background:#fff;border:1px solid rgba(0,0,0,.08);border-radius:20px;box-shadow:0 8px 32px rgba(0,0,0,.04);font-family:Inter,sans-serif;color:#0a0a0a}',
      '#' + CARD_ID + ' *{box-sizing:border-box}',
      '#' + CARD_ID + ' .bpg-label{display:block;color:#94a3b8;font:600 11px/1.4 Inter,sans-serif;letter-spacing:.08em;text-transform:uppercase}',
      '#' + CARD_ID + ' .bpg-grid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr) minmax(0,.9fr);gap:16px 32px;align-items:center;margin-top:10px}',
      '#' + CARD_ID + ' .bpg-main{display:flex;align-items:center;gap:16px;min-width:0}',
      '#' + CARD_ID + ' .bpg-grade{font:500 48px/1 Inter,sans-serif;letter-spacing:-.05em;color:#0a0a0a;flex:0 0 auto}',
      '#' + CARD_ID + ' .bpg-facts{display:flex;flex-direction:column;gap:6px;min-width:0}',
      '#' + CARD_ID + ' .bpg-mark{font:500 15px/1.3 Inter,sans-serif;letter-spacing:-.01em;color:#0a0a0a}',
      '#' + CARD_ID + ' .bpg-change{display:inline-flex;align-items:center;gap:6px;align-self:flex-start;padding:4px 10px;border-radius:9999px;font:600 12px/1.3 Inter,sans-serif;background:#f4f4f5;color:#52525b}',
      '#' + CARD_ID + ' .bpg-change.up{background:rgba(5,150,105,.1);color:#047857}',
      '#' + CARD_ID + ' .bpg-change.down{background:rgba(220,38,38,.09);color:#b91c1c}',
      '#' + CARD_ID + ' .bpg-change svg{width:10px;height:10px;flex:0 0 auto}',
      '#' + CARD_ID + ' .bpg-next{font:500 14px/1.35 Inter,sans-serif;letter-spacing:-.01em;color:#0a0a0a}',
      '#' + CARD_ID + ' .bpg-bar{height:6px;margin:8px 0 6px;border-radius:9999px;background:rgba(15,23,42,.07);overflow:hidden}',
      '#' + CARD_ID + ' .bpg-bar i{display:block;height:100%;border-radius:9999px;background:#2f62fd}',
      '#' + CARD_ID + ' .bpg-ends{display:flex;justify-content:space-between;font:500 12px/1.3 Inter,sans-serif;color:#94a3b8}',
      '#' + CARD_ID + ' .bpg-muted{margin:8px 0 0;font:400 13px/1.45 Inter,sans-serif;color:#6b6b6b}',
      '#' + CARD_ID + ' .bpg-trend svg{display:block;width:100%;height:56px;overflow:visible}',
      '#' + CARD_ID + ' .bpg-trend .bpg-muted{margin-top:4px;font-size:12px}',
      '#' + CARD_ID + ' .bpg-empty{margin:10px 0 0;max-width:560px}',
      '#' + CARD_ID + ' .bpg-empty strong{display:block;font:600 20px/1.25 Inter,sans-serif;letter-spacing:-.03em;color:#0a0a0a}',
      '#' + CARD_ID + ' .bpg-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 20px;margin-top:16px;padding-top:12px;border-top:1px solid rgba(0,0,0,.06)}',
      '#' + CARD_ID + ' .bpg-note{margin:0;font:400 12.5px/1.45 Inter,sans-serif;color:#6b6b6b}',
      '#' + CARD_ID + ' .bpg-link{font:500 14px/1.3 Inter,sans-serif;color:#2f62fd;text-decoration:none;background:none;border:0;padding:0;cursor:pointer;white-space:normal}',
      '#' + CARD_ID + ' .bpg-link:hover{text-decoration:underline}',
      '#' + CARD_ID + ' .bpg-link:focus-visible{outline:2px solid #2f62fd;outline-offset:3px;border-radius:4px}',
      '@media (max-width:900px){#' + CARD_ID + ' .bpg-grid{grid-template-columns:1fr;gap:18px}#' + CARD_ID + '{padding:18px 20px}}',
    ].join('');
    document.head.appendChild(style);
  }

  /* ---------- the hero button ---------- */

  function findCta() {
    if (!cta || !cta.isConnected) cta = document.querySelector('[data-ww-uid="' + CTA_UID + '"]');
    return cta;
  }

  function syncCta() {
    var button = findCta();
    if (!button) return;
    if (!completed && button.getAttribute('href') !== DIAGNOSTIC) button.setAttribute('href', DIAGNOSTIC);
    var label = button.querySelector('.ww-text-content') || button.querySelector('span');
    if (!label) return;
    var wanted = completed ? DONE_LABEL : TAKE_LABEL;
    if (label.textContent === wanted) return;
    // Keep the app's own text node where there is one, so it can still update it later.
    var text = label.firstChild;
    if (label.childNodes.length === 1 && text && text.nodeType === 3) text.nodeValue = wanted;
    else label.textContent = wanted;
  }

  // Runs before the app's own click handling, which would otherwise open Practice.
  window.addEventListener('click', function (event) {
    if (completed || event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var target = event.target && event.target.closest ? event.target.closest('[data-ww-uid="' + CTA_UID + '"]') : null;
    if (!target || !onDashboard()) return;
    event.preventDefault();
    event.stopPropagation();
    location.assign(DIAGNOSTIC);
  }, true);

  /* ---------- the predicted grade card ---------- */

  function trendLine(history) {
    var wrap = el('div', { class: 'bpg-trend' });
    var points = (history || []).filter(function (point) { return point && typeof point.mark === 'number'; });
    if (points.length < 2) {
      wrap.appendChild(el('p', { class: 'bpg-muted', text: 'Your trend line appears here as you answer more questions.' }));
      return wrap;
    }
    var marks = points.map(function (point) { return point.mark; });
    var low = Math.min.apply(null, marks);
    var high = Math.max.apply(null, marks);
    // Keep at least a 20 mark window so a one mark wobble does not look like a cliff.
    var span = Math.max(20, high - low + 8);
    var mid = (high + low) / 2;
    var bottom = Math.max(0, Math.min(100 - span, mid - span / 2));
    var W = 200, H = 56, PAD = 5;
    var coords = points.map(function (point, index) {
      var x = PAD + (index / (points.length - 1)) * (W - PAD * 2);
      var y = H - PAD - ((point.mark - bottom) / span) * (H - PAD * 2);
      return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
    });
    var chart = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'none', role: 'img',
      'aria-label': 'Your estimate moved from ' + marks[0] + ' to ' + marks[marks.length - 1] + ' marks' });
    chart.appendChild(svg('polyline', {
      points: coords.map(function (pair) { return pair.join(','); }).join(' '),
      fill: 'none', stroke: '#2f62fd', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke',
    }));
    wrap.appendChild(chart);
    wrap.appendChild(el('p', { class: 'bpg-muted', text: 'How your estimate has moved' }));
    return wrap;
  }

  function changeChip(prediction) {
    var change = prediction.change;
    if (typeof change !== 'number') return null;
    var kind = change > 0 ? 'up' : change < 0 ? 'down' : '';
    var chip = el('span', { class: 'bpg-change' + (kind ? ' ' + kind : '') });
    if (kind) {
      var arrow = svg('svg', { viewBox: '0 0 10 10', 'aria-hidden': 'true' });
      arrow.appendChild(svg('path', { d: kind === 'up' ? 'M5 1.5 9 8H1z' : 'M5 8.5 1 2h8z', fill: 'currentColor' }));
      chip.appendChild(arrow);
    }
    var text = kind
      ? (kind === 'up' ? 'Up ' : 'Down ') + plural(Math.abs(change), 'mark') + ' over your last 10 questions'
      : 'Steady over your last 10 questions';
    chip.appendChild(el('span', { text: text }));
    return chip;
  }

  function nextGrade(prediction) {
    var box = el('div');
    var fill = el('i');
    fill.style.width = Math.round(Math.max(0, Math.min(1, Number(prediction.bandProgress) || 0)) * 100) + '%';
    if (prediction.nextGrade && prediction.marksToNext > 0) {
      box.appendChild(el('div', { class: 'bpg-next', text: plural(prediction.marksToNext, 'mark') + ' to ' + prediction.nextGrade }));
      box.appendChild(el('div', { class: 'bpg-bar', role: 'presentation' }, [fill]));
      box.appendChild(el('div', { class: 'bpg-ends' }, [el('span', { text: prediction.grade }), el('span', { text: prediction.nextGrade })]));
    } else {
      fill.style.width = '100%';
      box.appendChild(el('div', { class: 'bpg-next', text: 'You are in the top grade band' }));
      box.appendChild(el('div', { class: 'bpg-bar', role: 'presentation' }, [fill]));
    }
    var answered = plural(prediction.attempts || 0, 'question') + ' answered';
    var confidence = (prediction.confidence || 'Low') + ' confidence';
    box.appendChild(el('p', { class: 'bpg-muted', text: confidence + ' · ' + answered }));
    return box;
  }

  function footer(link) {
    return el('div', { class: 'bpg-foot' }, [el('p', { class: 'bpg-note', text: NOTE }), link]);
  }

  function build() {
    var label = el('span', { class: 'bpg-label', text: 'Predicted grade' });

    if (state === 'loading') {
      return [label, el('p', { class: 'bpg-muted', text: 'Working out your estimate.' })];
    }
    if (state === 'error') {
      var retry = el('button', { type: 'button', class: 'bpg-link', text: 'Try again' });
      retry.addEventListener('click', function () { load(); });
      return [label, el('p', { class: 'bpg-muted', text: 'Could not load your estimate just now.' }), el('div', { class: 'bpg-foot' }, [retry])];
    }

    var prediction = (summary && summary.prediction) || {};
    if (!prediction.hasData) {
      var left = Math.max(0, 5 - (Number(prediction.attempts) || 0));
      var body = completed
        ? 'Answer ' + plural(left || 1, 'more question') + ' and your estimate will appear here.'
        : 'Take the 10 question diagnostic test to get your first estimate. It then moves as you practise.';
      return [
        label,
        el('div', { class: 'bpg-empty' }, [el('strong', { text: 'No estimate yet' }), el('p', { class: 'bpg-muted', text: body })]),
        footer(completed
          ? el('a', { class: 'bpg-link', href: '/practice', text: 'Practise now →' })
          : el('a', { class: 'bpg-link', href: DIAGNOSTIC, text: 'Start the diagnostic →' })),
      ];
    }

    var facts = el('div', { class: 'bpg-facts' }, [
      el('span', { class: 'bpg-mark', text: 'About ' + prediction.mark + ' out of 100' }),
      changeChip(prediction),
    ]);
    return [
      label,
      el('div', { class: 'bpg-grid' }, [
        el('div', { class: 'bpg-main' }, [el('span', { class: 'bpg-grade', text: prediction.grade }), facts]),
        nextGrade(prediction),
        trendLine(prediction.history),
      ]),
      footer(completed
        ? el('a', { class: 'bpg-link', href: DIAGNOSTIC + '?scores=1', text: 'Update my school scores' })
        : el('a', { class: 'bpg-link', href: DIAGNOSTIC, text: 'Take the diagnostic to sharpen this →' })),
    ];
  }

  function signature() {
    return state + '|' + completed + '|' + (summary ? JSON.stringify(summary.prediction) : '');
  }

  function syncCard() {
    if (state === 'signedOut') {
      if (card && card.isConnected) card.remove();
      return;
    }
    if (!heroRow || !heroRow.isConnected) heroRow = document.querySelector('[data-ww-uid="' + HERO_ROW_UID + '"]');
    if (!heroRow || !heroRow.parentNode) return;

    if (!card) {
      addStyles();
      card = el('section', { id: CARD_ID, 'aria-label': 'Predicted grade' });
      rendered = '';
    }
    var wanted = signature();
    if (rendered !== wanted) {
      card.textContent = '';
      build().forEach(function (node) { card.appendChild(node); });
      rendered = wanted;
    }
    if (card.parentNode !== heroRow.parentNode || card.previousElementSibling !== heroRow) {
      heroRow.parentNode.insertBefore(card, heroRow.nextSibling);
    }
  }

  function sync() {
    queued = false;
    if (!onDashboard()) return;
    syncCta();
    syncCard();
  }

  function schedule() {
    if (queued) return;
    queued = true;
    (window.requestAnimationFrame || window.setTimeout)(sync);
  }

  /* ---------- data ---------- */

  async function fetchSummary() {
    var res = await fetch(API, { credentials: 'include', cache: 'no-store' });
    if (res.status === 401) {
      // The sign-in may only need refreshing. Do that once, then try again.
      try {
        if (window.bridgingGetSession) await window.bridgingGetSession(true);
        else await fetch('/api/auth/get-session', { credentials: 'include', cache: 'no-store' });
      } catch (e) { /* ignore */ }
      res = await fetch(API, { credentials: 'include', cache: 'no-store' });
    }
    return res;
  }

  async function load() {
    if (loading) return;
    loading = true;
    if (!summary) { state = 'loading'; schedule(); }
    try {
      var res = await fetchSummary();
      if (res.status === 401) {
        state = 'signedOut';
      } else if (!res.ok) {
        if (!summary) state = 'error';
      } else {
        var data = await res.json();
        summary = data;
        completed = Boolean(data.completed);
        writeDone(data.userId, completed);
        state = 'ready';
      }
    } catch (e) {
      if (!summary) state = 'error';
    }
    loading = false;
    schedule();
  }

  /* ---------- start up ---------- */

  function start() {
    var root = document.getElementById('app') || document.body;
    new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i += 1) {
        // Changes inside the card are our own.
        if (card && card.contains(records[i].target)) continue;
        schedule();
        return;
      }
    }).observe(root, { childList: true, subtree: true });
    schedule();
    load();
  }

  // Coming back with the browser's back button: the numbers may have moved.
  window.addEventListener('pageshow', function (event) { if (event.persisted) load(); });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
