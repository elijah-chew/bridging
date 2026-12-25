(function () {
  function path() {
    return (location.pathname || '/').replace(/\/+$/, '') || '/';
  }

  function lockAccount() {
    if (path() !== '/account') {
      document.documentElement.classList.remove('bl-account-pending');
      return;
    }
    document.documentElement.classList.add('bl-account-pending');
    if (!document.getElementById('bl-account-lock')) {
      var style = document.createElement('style');
      style.id = 'bl-account-lock';
      style.textContent = 'html.bl-account-pending #app{visibility:hidden!important}';
      document.head.appendChild(style);
    }
  }

  function unlockAccount() {
    document.documentElement.classList.remove('bl-account-pending');
  }

  function cleanAccountChrome() {
    if (path() !== '/account') return;
    var crawl = document.getElementById('bridging-crawl');
    if (crawl) crawl.remove();
    document.querySelectorAll('h1, h2, footer, [data-bridging-site-footer]').forEach(function (node) {
      var text = (node.textContent || '').replace(/\s+/g, ' ').trim();
      if (/Bridge your foundations/i.test(text) || node.matches('footer, [data-bridging-site-footer]')) {
        if (node.closest && node.closest('#app') && /Profile|Account|Settings/i.test(text) && !/Bridge your foundations/i.test(text)) return;
        node.style.display = 'none';
        if (!node.closest || !node.closest('#app')) node.remove();
      }
    });
  }

  lockAccount();

  function topicIdFromCard(card) {
    var text = (card && card.innerText) || '';
    var code = (text.match(/\bT\d{2}\b/) || [])[0];
    return code || '';
  }

  function bindPracticeCards() {
    if (path() !== '/practice') return;
    document.querySelectorAll('#app *').forEach(function (node) {
      if (node.getAttribute('data-bl-card') === '1') return;
      var text = (node.innerText || '').replace(/\s+/g, ' ').trim();
      if (text.length > 48 || !/^t\d{2}\s.+\d+\squestions?$/i.test(text)) return;
      if (node.parentElement && /^t\d{2}\s.+\d+\squestions?$/i.test((node.parentElement.innerText || '').replace(/\s+/g, ' ').trim())) return;
      node.setAttribute('data-bl-card', '1');
      node.addEventListener('click', function (event) {
        if (event.target === node) return;
        if (event.target && event.target.closest && event.target.closest('button, a, input')) return;
        var before = node.className;
        setTimeout(function () {
          if (node.className === before) node.click();
        }, 0);
      });
    });
    var wanted = new URLSearchParams(location.search).get('topicId');
    if (!wanted || document.documentElement.getAttribute('data-bl-topic') === wanted) return;
    fetch('/api/ww/table-views/2e7e24ea-7339-4bca-954a-24f38b47379d', { credentials: 'include' })
      .then(function (res) { return res.json(); })
      .then(function (payload) {
        var rows = (payload && payload.data) || [];
        var topic = rows.filter(function (row) { return String(row.id) === wanted || String(row.code) === wanted; })[0];
        if (!topic) return;
        var cards = document.querySelectorAll('[data-bl-card="1"]');
        for (var i = 0; i < cards.length; i++) {
          var label = (cards[i].innerText || '');
          if (label.indexOf(topic.name) === -1 && label.indexOf(String(topic.code || '').toUpperCase()) === -1) continue;
          var box = cards[i].querySelector('input[type=checkbox]');
          if (box && !box.checked) box.click();
          else if (!box) cards[i].click();
          document.documentElement.setAttribute('data-bl-topic', wanted);
          return;
        }
      })
      .catch(function () {});
  }

  function bindTopics() {
    if (path() !== '/topics') return;
    var seen = {};
    document.querySelectorAll('#app *').forEach(function (node) {
      var text = (node.innerText || '').replace(/\s+/g, ' ').trim();
      if (!/^View all questions \(\d+\)$/.test(text)) return;
      if (node.getAttribute('data-bl-viewall') === '1') return;
      node.setAttribute('data-bl-viewall', '1');
      node.style.cursor = 'pointer';
      node.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        fetch('/api/ww/table-views/2e7e24ea-7339-4bca-954a-24f38b47379d', { credentials: 'include' })
          .then(function (res) { return res.json(); })
          .then(function (payload) {
            var rows = (payload && payload.data) || [];
            var card = node.parentElement;
            var topic = null;
            while (card && card !== document.body && !topic) {
              var label = (card.innerText || '').replace(/\s+/g, ' ');
              var hits = rows.filter(function (row) { return row.name && label.indexOf(row.name) !== -1; });
              if (hits.length === 1) topic = hits[0];
              card = card.parentElement;
            }
            var id = topic && topic.id ? topic.id : '';
            location.assign('/practice/' + (id ? '?topicId=' + encodeURIComponent(id) : ''));
          })
          .catch(function () { location.assign('/practice/'); });
      });
    });
    document.querySelectorAll('#app *').forEach(function (node) {
      var text = (node.innerText || '').replace(/\s+/g, ' ').trim();
      var match = text.match(/^Numbers \(T01\)$/);
      if (!match) return;
      if (seen.numbers) {
        var card = node.parentElement;
        while (card && card.parentElement && card.parentElement.id !== 'app' && (card.innerText || '').length < 400) card = card.parentElement;
        if (card && card !== document.body) card.style.display = 'none';
      } else {
        seen.numbers = true;
      }
    });
  }

  var accountRow = null;
  var accountLoading = false;
  var selectBusy = false;

  function setInputValue(input, value) {
    if (!input || value == null || value === '') return;
    if (String(input.value || '') === String(value)) return;
    var proto = window.HTMLInputElement && HTMLInputElement.prototype;
    var desc = proto && Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) desc.set.call(input, value);
    else input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function comboLabel(combo) {
    return ((combo && combo.textContent) || '').replace(/\s+/g, ' ').trim();
  }

  function clickMatchingOption(value) {
    var options = document.querySelectorAll('[role=option]');
    for (var i = 0; i < options.length; i++) {
      if (((options[i].textContent || '').replace(/\s+/g, ' ').trim()) === value) {
        options[i].click();
        return true;
      }
    }
    return false;
  }

  function closeOpenSelects() {
    var expanded = document.querySelectorAll('[role=combobox][aria-expanded="true"]');
    for (var i = 0; i < expanded.length; i++) expanded[i].click();
  }

  function comboHas(combo, value) {
    if (!combo || !value) return false;
    return comboLabel(combo).indexOf(String(value)) !== -1;
  }

  function fillAccountSelects(row) {
    if (!row || selectBusy) return;
    var combos = document.querySelectorAll('[role=combobox]');
    if (combos.length < 2) return;
    var levelCombo = null;
    var examCombo = null;
    for (var i = 0; i < combos.length; i++) {
      var label = comboLabel(combos[i]);
      if (!levelCombo && (label === 'Select level' || comboHas(combos[i], row.level) || /select level/i.test(label))) levelCombo = combos[i];
      if (!examCombo && (label === 'Select exam track' || comboHas(combos[i], row.exam_track) || /select exam track/i.test(label))) examCombo = combos[i];
    }
    if (!levelCombo) levelCombo = combos[0];
    if (!examCombo) examCombo = combos[1];
    if (row.level && levelCombo && !comboHas(levelCombo, row.level)) {
      selectBusy = true;
      levelCombo.click();
      setTimeout(function () {
        clickMatchingOption(row.level);
        closeOpenSelects();
        selectBusy = false;
        if (accountRow) applyAccount(null, accountRow);
      }, 80);
    }
    if (row.exam_track && examCombo && !comboHas(examCombo, row.exam_track)) {
      setTimeout(function () {
        selectBusy = true;
        examCombo.click();
        setTimeout(function () {
          clickMatchingOption(row.exam_track);
          closeOpenSelects();
          selectBusy = false;
          if (accountRow) applyAccount(null, accountRow);
        }, 80);
      }, 180);
    }
  }

  function ensureAccountHeading() {
    if (path() !== '/account') return;
    if (document.querySelector('#app h1[data-bl="account-title"]')) return;
    var heads = document.querySelectorAll('#app h2, #app h3, #app h4');
    for (var i = 0; i < heads.length; i++) {
      var text = (heads[i].textContent || '').replace(/\s+/g, ' ').trim();
      if (!/^profile$/i.test(text) && !/account|profile|settings/i.test(text)) continue;
      if (text.length > 40) continue;
      var h1 = document.createElement('h1');
      h1.setAttribute('data-bl', 'account-title');
      h1.textContent = text;
      h1.style.cssText = 'margin:0 0 12px;font:600 clamp(22px,2.2vw,28px)/1.1 Inter,sans-serif;letter-spacing:-.045em;color:#0a0a0a';
      heads[i].parentElement.insertBefore(h1, heads[i]);
      heads[i].style.display = 'none';
      return;
    }
  }

  function applyAccount(session, row) {
    var nameInput = document.querySelector('input[placeholder="Your full name"]');
    if (!nameInput) return;
    var name = (row && (row.full_name || row.display_name)) || (session && session.user && session.user.name) || '';
    if (name) setInputValue(nameInput, name);
    var school = document.querySelector('input[placeholder="Your school"]');
    if (school && row && row.school) setInputValue(school, row.school);
    fillAccountSelects(row);
    var initial = String(name || 'U').trim().charAt(0).toUpperCase() || 'U';
    var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    var pair = parts.length > 1 ? (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase() : '';
    document.querySelectorAll('#app *').forEach(function (node) {
      if (node.children.length !== 0) return;
      var text = (node.textContent || '').trim();
      if (!text || text === initial) return;
      if (text === 'U' || (pair && text === pair) || (/^[A-Z]{2}$/.test(text) && initial !== 'U' && text.charAt(0) === initial)) {
        node.textContent = initial;
      }
    });
    ensureAccountHeading();
    cleanAccountChrome();
    var levelReady = !row || !row.level || [].some.call(document.querySelectorAll('[role=combobox]'), function (combo) {
      return comboHas(combo, row.level);
    });
    var examReady = !row || !row.exam_track || [].some.call(document.querySelectorAll('[role=combobox]'), function (combo) {
      return comboHas(combo, row.exam_track);
    });
    var headingReady = !!document.querySelector('#app h1[data-bl="account-title"], #app h1');
    if (name && levelReady && examReady && headingReady) unlockAccount();
  }

  function fillAccount() {
    if (path() !== '/account') {
      unlockAccount();
      return;
    }
    lockAccount();
    cleanAccountChrome();
    ensureAccountHeading();
    var nameInput = document.querySelector('input[placeholder="Your full name"]');
    if (!nameInput) return;
    if (accountRow) {
      applyAccount(null, accountRow);
      return;
    }
    if (accountLoading) return;
    accountLoading = true;
    Promise.all([
      window.bridgingGetSession ? window.bridgingGetSession() : Promise.resolve(null),
      fetch('/api/account/ensure-settings', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      }).then(function (res) { return res.ok ? res.json() : null; }).catch(function () { return null; }),
      fetch('/api/ww/table-views/e35cda4a-0218-44ea-80bd-4873baf9cd84', { credentials: 'include' }).then(function (res) { return res.json(); }).catch(function () { return null; }),
    ]).then(function (parts) {
      accountLoading = false;
      var session = parts[0];
      var ensured = parts[1];
      var viewed = parts[2] && parts[2].data && parts[2].data[0];
      var row = (ensured && (ensured.full_name || ensured.level || ensured.exam_track)) ? ensured : viewed;
      accountRow = row || { full_name: session && session.user && session.user.name };
      applyAccount(session, accountRow);
    }).catch(function () {
      accountLoading = false;
      unlockAccount();
    });
  }

  var topicBank = null;
  var topicBankLoading = false;
  function fixTopicSamples() {
    if (path() !== '/topics') return;
    if (!topicBank) {
      if (topicBankLoading) return;
      topicBankLoading = true;
      Promise.all([
        fetch('/api/ww/table-views/2e7e24ea-7339-4bca-954a-24f38b47379d', { credentials: 'include' }).then(function (res) { return res.json(); }),
        fetch('/api/ww/table-views/34ff8d97-be2e-423a-9ada-8749a59a7742', { credentials: 'include' }).then(function (res) { return res.json(); }),
      ]).then(function (parts) {
        topicBankLoading = false;
        topicBank = {
          topics: (parts[0] && parts[0].data) || [],
          questions: (parts[1] && parts[1].data) || [],
        };
        fixTopicSamples();
      }).catch(function () { topicBankLoading = false; });
      return;
    }
    var prompts = document.querySelectorAll('[data-ww-uid="ae5f2e79-0b46-4c4a-8e23-639000357860"]');
    for (var p = 0; p < prompts.length; p++) {
      var promptEl = prompts[p];
      if (promptEl.getAttribute('data-bl-topic-sample') === '1') continue;
      var shown = (promptEl.textContent || '').replace(/\s+/g, ' ').trim();
      if (!shown) continue;
      var card = promptEl.parentElement;
      var topic = null;
      while (card && card !== document.body && !topic) {
        var label = (card.textContent || '').replace(/\s+/g, ' ');
        if (label.length > 1400) break;
        var hits = topicBank.topics.filter(function (row) { return row.name && label.indexOf(row.name) !== -1; });
        if (hits.length === 1) topic = hits[0];
        card = card.parentElement;
      }
      if (!topic) continue;
      var allowed = topicBank.questions.filter(function (q) { return String(q.topic_id || '') === String(topic.id); });
      if (!allowed.length) continue;
      var match = allowed.filter(function (q) {
        var prompt = String(q.prompt || '').replace(/\s+/g, ' ').trim();
        return prompt && (shown.indexOf(prompt.slice(0, 40)) !== -1 || prompt.indexOf(shown.slice(0, 40)) !== -1);
      })[0];
      if (!match) {
        var replacement = allowed[0];
        if (replacement && replacement.prompt && replacement.prompt !== shown) promptEl.textContent = replacement.prompt;
      }
      promptEl.setAttribute('data-bl-topic-sample', '1');
    }
  }

  function prefetch() {
    var p = path();
    if (!/^\/(dashboard|practice|notes|topics|account|analytics)(\/|$)/.test(p)) return;
    if (document.documentElement.getAttribute('data-bl-prefetch') === '1') return;
    document.documentElement.setAttribute('data-bl-prefetch', '1');
    [
      '/api/ww/table-views/2e7e24ea-7339-4bca-954a-24f38b47379d',
      '/api/ww/table-views/34ff8d97-be2e-423a-9ada-8749a59a7742',
      '/api/ww/table-views/7d4719cb-9d6a-48ce-9a85-4bf524fabe90',
    ].forEach(function (url) {
      fetch(url, { credentials: 'include' }).catch(function () {});
    });
  }

  function tick() {
    try {
      prefetch();
      bindPracticeCards();
      bindTopics();
      fillAccount();
      fixTopicSamples();
    } catch (error) {
      /* A page that is still rendering should not stop the next check. */
    }
  }

  tick();
  var n = 0;
  var timer = setInterval(function () {
    n += 1;
    tick();
    if (n > 20) {
      clearInterval(timer);
      if (path() === '/account' && document.documentElement.classList.contains('bl-account-pending')) {
        setTimeout(unlockAccount, 2000);
      } else {
        unlockAccount();
      }
    }
  }, 400);
  new MutationObserver(tick).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  window.addEventListener('bridging:route', function () {
    document.documentElement.removeAttribute('data-bl-topic');
    accountRow = null;
    document.querySelectorAll('[data-bl-topic-sample]').forEach(function (node) {
      node.removeAttribute('data-bl-topic-sample');
    });
    lockAccount();
    tick();
  });
})();
