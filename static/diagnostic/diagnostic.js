(function () {
  'use strict';

  var API = '/api/practice/diagnostic';
  var SIGN_IN = '/login?redirect=/diagnostic';
  var STORE_PREFIX = 'bridging-diagnostic:';
  var YEARS = [
    { key: 's1', label: 'Secondary 1' },
    { key: 's2', label: 'Secondary 2' },
    { key: 's3', label: 'Secondary 3' },
    { key: 's4', label: 'Secondary 4' },
  ];
  var TERMS = [
    { key: 't1', label: 'Term 1' },
    { key: 't2', label: 'Term 2' },
    { key: 't3', label: 'Term 3' },
    { key: 'eoy', label: 'End of year' },
  ];
  var AREAS = ['Number', 'Algebra', 'Geometry', 'Statistics'];
  var INTRO = 'Ten questions across Number, Algebra, Geometry and Statistics to set your predicted grade.';

  function $(id) { return document.getElementById(id); }

  var views = { loading: $('dxLoading'), error: $('dxError'), scores: $('dxScores'), test: $('dxTest'), results: $('dxResults') };
  var status = null;      // latest answer from the server
  var test = null;        // { testId, questions, answers, index }
  var busy = false;
  var scoresMode = 'start'; // 'start' before a test, 'edit' from the results page
  var blankConfirmed = false;
  var openScoresFirst = /(?:^|[?&])scores=1(?:&|$)/.test(location.search);

  /* ---------- helpers ---------- */

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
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

  function show(name) {
    Object.keys(views).forEach(function (key) { views[key].hidden = key !== name; });
    window.scrollTo(0, 0);
  }

  function setMessage(node, text, html) {
    if (!text && !html) { node.hidden = true; node.textContent = ''; return; }
    node.hidden = false;
    node.textContent = text || '';
    if (html) node.appendChild(html);
  }

  function signInLink() {
    return el('a', { href: SIGN_IN, text: ' Sign in again' });
  }

  /** Wraps x^2 style powers so they render as maths. Text already marked up is left alone. */
  function wrapMath(text) {
    var value = String(text == null ? '' : text);
    if (/\\\(|\\\[/.test(value)) return value;
    return value.replace(/([A-Za-z0-9]+)\^(\d+)/g, function (_, base, exp) { return '\\(' + base + '^{' + exp + '}\\)'; });
  }

  function typeset(node) {
    if (typeof window.renderMathInElement === 'function') {
      try {
        window.renderMathInElement(node, {
          delimiters: [
            { left: '\\(', right: '\\)', display: false },
            { left: '\\[', right: '\\]', display: true },
          ],
          throwOnError: false,
        });
        return;
      } catch (e) { /* fall through to plain text */ }
    }
    // No maths renderer (offline or blocked): show the plain caret form instead of raw markup.
    var walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    var texts = [];
    while (walker.nextNode()) texts.push(walker.currentNode);
    texts.forEach(function (textNode) {
      textNode.nodeValue = textNode.nodeValue.replace(/\\\(|\\\)|\\\[|\\\]/g, '').replace(/\^\{(\d+)\}/g, '^$1');
    });
  }

  /** Shows typed comparison signs the way they are printed in an exam paper. */
  function pretty(text) {
    return String(text == null ? '' : text).replace(/<=/g, '≤').replace(/>=/g, '≥');
  }

  function setMath(node, text, alreadyWrapped) {
    node.textContent = pretty(alreadyWrapped ? text : wrapMath(text));
    typeset(node);
  }

  async function request(method, url, body, retried) {
    var res;
    try {
      res = await fetch(url, {
        method: method,
        credentials: 'include',
        cache: 'no-store',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      return { ok: false, status: 0, data: {} };
    }
    if (res.status === 401 && !retried) {
      // The sign-in may only need refreshing. Do that once, then try again.
      try {
        if (window.bridgingGetSession) await window.bridgingGetSession(true);
        else await fetch('/api/auth/get-session', { credentials: 'include', cache: 'no-store' });
      } catch (e) { /* ignore */ }
      return request(method, url, body, true);
    }
    var data = {};
    try { data = (await res.json()) || {}; } catch (e) { data = {}; }
    return { ok: res.ok, status: res.status, data: data };
  }

  /* ---------- saved progress in this browser ---------- */

  function storeKey() { return STORE_PREFIX + (status && status.userId ? status.userId : 'anon'); }

  function loadLocal() {
    try {
      var saved = JSON.parse(localStorage.getItem(storeKey()) || 'null');
      if (!saved || !saved.testId || !Array.isArray(saved.questions) || !saved.questions.length) return null;
      if (!saved.answers || typeof saved.answers !== 'object') saved.answers = {};
      saved.index = Math.min(Math.max(0, Number(saved.index) || 0), saved.questions.length - 1);
      return saved;
    } catch (e) { return null; }
  }

  function saveLocal() {
    if (!test) return;
    try { localStorage.setItem(storeKey(), JSON.stringify(test)); } catch (e) { /* storage full or blocked: carry on in memory */ }
  }

  function clearLocal() {
    try { localStorage.removeItem(storeKey()); } catch (e) { /* ignore */ }
  }

  /* ---------- step 1: school results ---------- */

  function buildYears() {
    var mount = $('dxYears');
    mount.textContent = '';
    YEARS.forEach(function (year) {
      var details = el('details', { class: 'dx-year', id: 'dxYear-' + year.key });
      var summary = el('summary', null, [el('span', { text: year.label }), el('small', { id: 'dxYearCount-' + year.key })]);
      var grid = el('div', { class: 'dx-terms' });
      TERMS.forEach(function (term) {
        var id = 'dx-' + year.key + '-' + term.key;
        var input = el('input', {
          type: 'number', id: id, min: '0', max: '100', step: '0.1', inputmode: 'decimal', placeholder: '%',
          'data-year': year.key, 'data-term': term.key, 'aria-label': year.label + ' ' + term.label + ' percentage',
        });
        input.addEventListener('input', function () { updateYearCounts(); setMessage($('dxScoresMsg'), ''); });
        grid.appendChild(el('div', { class: 'field' }, [el('label', { for: id, text: term.label }), input]));
      });
      details.appendChild(summary);
      details.appendChild(grid);
      mount.appendChild(details);
    });
  }

  function scoreInputs() {
    return Array.prototype.slice.call(document.querySelectorAll('#dxYears input[data-year]'));
  }

  function updateYearCounts() {
    YEARS.forEach(function (year) {
      var filled = scoreInputs().filter(function (input) { return input.getAttribute('data-year') === year.key && input.value.trim() !== ''; }).length;
      $('dxYearCount-' + year.key).textContent = filled ? filled + ' entered' : '';
    });
  }

  function fillScores(scores) {
    scores = scores || {};
    $('dxPsle').value = scores.psle || '';
    scoreInputs().forEach(function (input) {
      var year = scores[input.getAttribute('data-year')] || {};
      var value = year[input.getAttribute('data-term')];
      input.value = typeof value === 'number' ? String(value) : '';
    });
    var current = 's' + ((String((status && status.level) || '').match(/[1-4]/) || ['4'])[0]);
    YEARS.forEach(function (year) {
      var hasData = scores[year.key] && Object.keys(scores[year.key]).length > 0;
      $('dxYear-' + year.key).open = year.key === current || Boolean(hasData);
    });
    updateYearCounts();
  }

  /** Reads the form. Returns { scores } or { error } when a value is not a percentage. */
  function readScores() {
    var scores = {};
    var psle = $('dxPsle').value;
    if (psle) scores.psle = psle;
    var bad = null;
    scoreInputs().forEach(function (input) {
      var raw = input.value.trim();
      if (raw === '') {
        // A number field reports empty for text it cannot read, such as "7o".
        if (input.validity && input.validity.badInput) bad = bad || input;
        return;
      }
      var value = Number(raw);
      if (!isFinite(value) || value < 0 || value > 100) { bad = bad || input; return; }
      var year = input.getAttribute('data-year');
      scores[year] = scores[year] || {};
      scores[year][input.getAttribute('data-term')] = Math.round(value * 10) / 10;
    });
    if (bad) {
      var details = bad.closest('details');
      if (details) details.open = true;
      bad.focus();
      return { error: 'Enter each result as a percentage from 0 to 100.' };
    }
    return { scores: scores };
  }

  function showScores(mode) {
    scoresMode = mode;
    if (mode === 'start') $('dxLede').textContent = INTRO;
    var resume = mode === 'start' && Boolean(status && status.pendingTestId);
    $('dxFacts').hidden = mode === 'edit';
    $('dxScoresStep').textContent = mode === 'edit' ? 'Optional' : 'Step 1 of 2 · Optional';
    $('dxScoresPrimary').textContent = mode === 'edit' ? 'Save my scores' : resume ? 'Save and continue the test' : 'Save and start the test';
    $('dxScoresSecondary').textContent = mode === 'edit' ? 'Cancel' : resume ? 'Skip and continue the test' : 'Skip this step';
    setMessage($('dxScoresMsg'), '');
    fillScores(status && status.schoolScores);
    show('scores');
  }

  function setBusy(value) {
    busy = value;
    ['dxScoresPrimary', 'dxScoresSecondary', 'dxNext', 'dxBack', 'dxRetake', 'dxEditScores', 'dxRetry'].forEach(function (id) {
      $(id).disabled = value;
    });
  }

  function handleAuthFailure(node) {
    setMessage(node, 'Your sign-in has expired. Your answers are saved on this device.', signInLink());
  }

  async function submitScores(event) {
    event.preventDefault();
    if (busy) return;
    var read = readScores();
    if (read.error) { setMessage($('dxScoresMsg'), read.error); return; }
    setBusy(true);
    setMessage($('dxScoresMsg'), '');
    var res = await request('POST', API, { schoolScores: read.scores });
    setBusy(false);
    if (res.status === 401) { handleAuthFailure($('dxScoresMsg')); return; }
    if (!res.ok) { setMessage($('dxScoresMsg'), res.data.error || 'Could not save your scores. Check your connection and try again.'); return; }
    status = res.data;
    if (scoresMode === 'edit') { renderResults('Your school scores are saved and your predicted grade is updated.'); return; }
    await startTest($('dxScoresMsg'));
  }

  async function skipScores() {
    if (busy) return;
    if (scoresMode === 'edit') { renderResults(); return; }
    await startTest($('dxScoresMsg'));
  }

  /* ---------- step 2: the questions ---------- */

  async function startTest(messageNode) {
    if (busy) return;
    setBusy(true);
    setMessage(messageNode, '');
    var res = await request('GET', API + '?start=1');
    setBusy(false);
    if (res.status === 401) { handleAuthFailure(messageNode); return; }
    if (!res.ok || !Array.isArray(res.data.questions) || !res.data.questions.length) {
      setMessage(messageNode, res.data.error || 'Could not load the questions. Check your connection and try again.');
      return;
    }
    var saved = loadLocal();
    var sameTest = saved && saved.testId === res.data.testId;
    test = { testId: res.data.testId, questions: res.data.questions, answers: sameTest ? saved.answers : {}, index: sameTest ? saved.index : 0 };
    if (status) status.pendingTestId = test.testId;
    saveLocal();
    showTest();
  }

  function blanks() {
    var out = [];
    test.questions.forEach(function (question, index) {
      if (!String(test.answers[question.id] || '').trim()) out.push(index);
    });
    return out;
  }

  function showTest() {
    blankConfirmed = false;
    $('dxLede').textContent = 'Work each one out on paper, then type your final answer. Your progress is saved on this device.';
    renderQuestion();
    show('test');
  }

  function renderQuestion() {
    var total = test.questions.length;
    var index = test.index;
    var question = test.questions[index];
    var last = index === total - 1;

    $('dxCount').textContent = 'Question ' + (index + 1) + ' of ' + total;
    $('dxMeta').textContent = [question.topic, question.difficulty].filter(Boolean).join(' · ');
    $('dxBarFill').style.width = Math.round(((index + 1) / total) * 100) + '%';
    setMath($('dxPrompt'), question.prompt, true);

    var input = $('dxAnswer');
    input.value = test.answers[question.id] || '';
    $('dxBack').hidden = index === 0;
    setMessage($('dxTestMsg'), '');

    var missing = last ? blanks() : [];
    var warn = last && blankConfirmed && missing.length > 0;
    $('dxBlank').hidden = !warn;
    if (warn) renderBlankWarning(missing);
    $('dxNext').textContent = !last ? 'Next' : warn ? 'Finish anyway' : 'Finish and see my results';

    if (!window.matchMedia || !window.matchMedia('(pointer: coarse)').matches) {
      try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
    }
  }

  function renderBlankWarning(missing) {
    $('dxBlankText').textContent = missing.length === 1
      ? 'You left 1 question blank. Blank answers are marked incorrect.'
      : 'You left ' + missing.length + ' questions blank. Blank answers are marked incorrect.';
    var jump = $('dxBlankJump');
    jump.textContent = '';
    missing.forEach(function (index) {
      var button = el('button', { type: 'button', class: 'ghost', text: 'Question ' + (index + 1) });
      button.addEventListener('click', function () { goTo(index); });
      jump.appendChild(button);
    });
  }

  function keepAnswer() {
    var question = test.questions[test.index];
    test.answers[question.id] = $('dxAnswer').value.slice(0, 300);
    saveLocal();
  }

  function goTo(index) {
    if (busy || !test) return;
    keepAnswer();
    test.index = Math.min(Math.max(0, index), test.questions.length - 1);
    blankConfirmed = false;
    saveLocal();
    renderQuestion();
  }

  async function nextOrFinish(event) {
    event.preventDefault();
    if (busy || !test) return;
    keepAnswer();
    var last = test.index === test.questions.length - 1;
    if (!last) { goTo(test.index + 1); return; }
    if (blanks().length && !blankConfirmed) {
      blankConfirmed = true;
      renderQuestion();
      return;
    }
    await submitTest();
  }

  async function submitTest() {
    setBusy(true);
    $('dxNext').textContent = 'Marking your answers…';
    setMessage($('dxTestMsg'), '');
    var res = await request('POST', API, { testId: test.testId, answers: test.answers });
    setBusy(false);

    if (res.ok && res.data.completed) {
      clearLocal();
      test = null;
      status = res.data;
      renderResults();
      return;
    }
    if (res.status === 409) {
      // This test was finished or replaced somewhere else. Show whatever is current.
      clearLocal();
      test = null;
      await load('That test was already handed in or restarted on another device. Here is where things stand.');
      return;
    }
    renderQuestion();
    if (res.status === 401) { handleAuthFailure($('dxTestMsg')); return; }
    setMessage($('dxTestMsg'), res.status === 0
      ? 'Could not send your answers. Check your connection and try again. Nothing has been lost.'
      : (res.data.error || 'Could not mark your answers. Please try again. Nothing has been lost.'));
  }

  /* ---------- step 3: results ---------- */

  function formatDate(iso) {
    var date = new Date(iso || '');
    if (isNaN(date.getTime())) return '';
    try { return date.toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return date.toDateString(); }
  }

  function renderPrediction() {
    var prediction = (status && status.prediction) || {};
    if (!prediction.hasData) {
      $('dxGrade').textContent = 'Not yet';
      $('dxGradeSub').textContent = 'Answer a few more questions to unlock it.';
      return;
    }
    $('dxGrade').textContent = prediction.grade;
    var parts = ['About ' + prediction.mark + ' marks', prediction.confidence + ' confidence'];
    if (prediction.nextGrade && prediction.marksToNext > 0) {
      parts.push(prediction.marksToNext + (prediction.marksToNext === 1 ? ' mark' : ' marks') + ' to ' + prediction.nextGrade);
    }
    $('dxGradeSub').textContent = parts.join(' · ');
  }

  function renderAreas(results) {
    var mount = $('dxAreas');
    mount.textContent = '';
    var stats = AREAS.map(function (name) {
      var rows = results.filter(function (row) { return row.category === name; });
      var correct = rows.filter(function (row) { return row.isCorrect; }).length;
      return { name: name, total: rows.length, correct: correct, rate: rows.length ? correct / rows.length : null };
    }).filter(function (area) { return area.total > 0; });

    var rates = stats.map(function (area) { return area.rate; });
    var best = Math.max.apply(null, rates);
    var worst = Math.min.apply(null, rates);
    var spread = stats.length > 1 && best !== worst;

    stats.forEach(function (area) {
      var label = !spread ? '' : area.rate === best ? 'Strongest' : area.rate === worst ? 'Practise first' : '';
      mount.appendChild(el('div', { class: 'dx-area' + (label === 'Strongest' ? ' best' : label ? ' worst' : '') }, [
        el('strong', { text: area.correct + ' / ' + area.total }),
        el('span', { text: area.name }),
        label ? el('em', { text: label }) : null,
      ]));
    });
    mount.hidden = stats.length === 0;
  }

  function renderReview(results) {
    var list = $('dxReview');
    list.textContent = '';
    results.forEach(function (row, index) {
      var prompt = el('p', { class: 'q' });
      setMath(prompt, row.prompt, true);
      var yours = el('dd', { text: row.studentAnswer ? row.studentAnswer : 'Left blank' });
      var correct = el('dd');
      setMath(correct, row.modelAnswer);
      var item = el('li', null, [
        el('div', { class: 'head' }, [
          el('span', { class: 'dx-tag ' + (row.isCorrect ? 'ok' : 'no'), text: row.isCorrect ? 'Correct' : 'Incorrect' }),
          el('span', { text: ['Question ' + (index + 1), row.topic, row.difficulty].filter(Boolean).join(' · ') }),
        ]),
        prompt,
        el('dl', null, [el('dt', { text: 'Your answer' }), yours, el('dt', { text: 'Correct answer' }), correct]),
      ]);
      if (row.explanation) {
        var body = el('p');
        setMath(body, row.explanation);
        item.appendChild(el('details', null, [el('summary', { text: 'How to work it out' }), body]));
      }
      list.appendChild(item);
    });
  }

  function renderResults(message) {
    var last = status && status.last;
    if (!last) { showScores('start'); return; }
    var results = Array.isArray(last.results) ? last.results : [];
    var total = Number(last.totalQuestions) || results.length;
    var correct = Number(last.correctCount) || 0;

    $('dxLede').textContent = 'Your result. These answers now count towards your dashboard, topics and analytics.';
    var when = formatDate(last.completedAt);
    $('dxResultsWhen').textContent = when ? 'Taken on ' + when : 'Your result';
    $('dxScore').textContent = correct + ' / ' + total;
    $('dxScoreSub').textContent = total ? Math.round((correct / total) * 100) + '% correct' : '';
    renderPrediction();
    renderAreas(results);
    renderReview(results);
    $('dxRetake').textContent = status.pendingTestId ? 'Continue retake' : 'Retake';
    setMessage($('dxResultsMsg'), message || '');
    setMessage($('dxResultsErr'), '');
    show('results');
  }

  /* ---------- sidebar: who is signed in, and signing out ---------- */

  var studentName = '';

  function showProfile() {
    var parts = [studentName, status && status.level, 'O-Level E-Math'].filter(Boolean);
    var text = parts.join(' · ');
    if ($('dxProfile').textContent !== text) $('dxProfile').textContent = text;
  }

  async function loadName() {
    try {
      var session = window.bridgingGetSession
        ? await window.bridgingGetSession()
        : await fetch('/api/auth/get-session', { credentials: 'include', cache: 'no-store' }).then(function (res) { return res.json(); });
      var name = String((session && session.user && (session.user.name || session.user.email)) || '').trim();
      if (name.indexOf('@') >= 0) name = name.split('@')[0];
      studentName = name;
      showProfile();
    } catch (e) { /* the chip just stays generic */ }
  }

  function signOut() {
    var button = $('dxSignOut');
    button.disabled = true;
    // The same tidy-up the dashboard does. Unfinished test answers stay on this device for the next sign-in.
    try {
      Object.keys(localStorage).forEach(function (key) {
        if (key.indexOf('variable-') === 0 || key === 'bridging-daily-streak' || key === 'bridging-diagnostic-done') localStorage.removeItem(key);
      });
    } catch (e) { /* ignore */ }
    fetch('/api/auth/sign-out', { method: 'POST', credentials: 'include' })
      .catch(function () {})
      .then(function () { location.assign('/'); });
  }

  /* ---------- start up ---------- */

  async function load(message) {
    show('loading');
    var res = await request('GET', API);
    if (res.status === 401) { location.replace(SIGN_IN); return; }
    if (!res.ok || !res.data.userId) {
      $('dxErrorText').textContent = res.status === 0
        ? 'Could not reach Bridging. Check your connection and try again.'
        : (res.data.error || 'Could not load the diagnostic. Please try again.');
      show('error');
      return;
    }
    status = res.data;
    showProfile();

    var saved = loadLocal();
    if (saved && status.pendingTestId && saved.testId === status.pendingTestId) {
      // Pick up an unfinished test exactly where it was left.
      test = saved;
      showTest();
      return;
    }
    if (saved) clearLocal();
    if (status.completed) {
      // The dashboard's "Update my school scores" link lands here once.
      if (openScoresFirst) { openScoresFirst = false; showScores('edit'); return; }
      renderResults(message);
      return;
    }
    openScoresFirst = false;
    showScores('start');
  }

  buildYears();
  $('dxScoresForm').addEventListener('submit', submitScores);
  $('dxScoresSecondary').addEventListener('click', skipScores);
  $('dxPsle').addEventListener('change', function () { setMessage($('dxScoresMsg'), ''); });
  $('dxAnswerForm').addEventListener('submit', nextOrFinish);
  $('dxAnswer').addEventListener('input', function () { if (test) keepAnswer(); });
  $('dxAnswer').addEventListener('keydown', function (event) {
    // Enter moves on, but on the last question it must not hand the test in by accident.
    if (event.key !== 'Enter' || !test || test.index !== test.questions.length - 1) return;
    event.preventDefault();
    keepAnswer();
    $('dxNext').focus();
  });
  $('dxBack').addEventListener('click', function () { if (test) goTo(test.index - 1); });
  $('dxRetake').addEventListener('click', function () { startTest($('dxResultsErr')); });
  $('dxEditScores').addEventListener('click', function () { if (!busy) showScores('edit'); });
  $('dxRetry').addEventListener('click', function () { if (!busy) load(); });
  $('dxSignOut').addEventListener('click', signOut);

  // Coming back to the tab after signing in elsewhere or finishing on another device.
  window.addEventListener('pageshow', function (event) { if (event.persisted) load(); });

  load();
  loadName();
})();
