/* Pathway matcher: grades and a short interest quiz in, JC, polytechnic and ITE courses in range out.
   Aggregate rules come from /he-aggregates.js and interest areas from /he-interests.js.
   Everything runs in the browser against /data/higher-ed-cutoffs.json. */
globalThis.HeMatcher = (function () {
  const HE = globalThis.HeAggregates;
  const HI = globalThis.HeInterests;

  const KINDS = [
    { id: "jc", label: "JC · MI", noun: "JC and MI" },
    { id: "poly", label: "Polytechnic", noun: "polytechnic" },
    { id: "ite", label: "ITE", noun: "Higher Nitec" },
  ];
  const KIND_IDS = KINDS.map((k) => k.id);

  /* margin = latest cut-off minus the student's net aggregate (lower aggregates are better). */
  const BANDS = [
    { id: "likely", label: "Likely", note: "At least 2 points better than the latest cut-off" },
    { id: "possible", label: "Possible", note: "Within 1 point of the latest cut-off" },
    { id: "reach", label: "Reach", note: "2 to 3 points short of the latest cut-off" },
    { id: "out", label: "Further out", note: "4 or more points short, or past the entry limit for this pathway" },
  ];

  const ENJOY_OPTIONS = [
    { value: 0, label: "Not for me" },
    { value: 1, label: "A little" },
    { value: 2, label: "Love it" },
  ];

  /* Each answer adds weight to interest areas defined in /he-interests.js. */
  const ENJOY = [
    { id: "build", text: "Building or fixing machines, electronics or robots", weights: { engineering: 1, aerospace: 0.8 } },
    { id: "code", text: "Coding, data, or working out how apps and networks run", weights: { computing: 1, cyber: 0.8, games: 0.5 } },
    { id: "money", text: "Running a business, selling ideas, or managing money", weights: { business: 1, finance: 1, marketing: 0.8, logistics: 0.6 } },
    { id: "design", text: "Drawing, designing products or spaces, or making things look good", weights: { design: 1, architecture: 0.8, games: 0.5, beauty: 0.5 } },
    { id: "lab", text: "Experiments, lab work, and how the natural world works", weights: { science: 1, environment: 0.8 } },
    { id: "care", text: "Looking after people's health, fitness or wellbeing", weights: { health: 1, sports: 0.8, psychology: 0.5 } },
    { id: "story", text: "Telling stories through film, writing, music or social media", weights: { media: 1, arts: 0.7, marketing: 0.5 } },
    { id: "people", text: "Teaching, helping, hosting or debating with people", weights: { psychology: 1, education: 1, hospitality: 0.8, law: 0.8, arts: 0.4 } },
  ];

  /* How they like to learn. `lean` adds to a pathway; `why` is the phrase used in the suggestion. */
  const STYLE = [
    {
      id: "learn",
      text: "How do you learn best?",
      options: [
        { value: "exams", label: "Exams and theory", lean: { jc: 2 }, why: { jc: "exam-based study" } },
        { value: "mix", label: "A mix of both", lean: { jc: 1, poly: 1 } },
        { value: "projects", label: "Projects and hands-on work", lean: { poly: 2, ite: 1 }, why: { poly: "project work", ite: "hands-on learning" } },
      ],
    },
    {
      id: "field",
      text: "How sure are you about the field you want?",
      options: [
        { value: "sure", label: "Very sure", lean: { poly: 2, ite: 1 }, why: { poly: "a clear field of interest", ite: "a clear field of interest" } },
        { value: "ideas", label: "I have a few ideas", lean: { jc: 1, poly: 1 } },
        { value: "exploring", label: "Still exploring", lean: { jc: 2 }, why: { jc: "keeping your options open" } },
      ],
    },
    {
      id: "uni",
      text: "What are your plans for university?",
      options: [
        { value: "direct", label: "Straight after this", lean: { jc: 2 }, why: { jc: "a direct route to university" } },
        { value: "later", label: "Maybe later", lean: { jc: 1, poly: 1 } },
        { value: "work", label: "I would rather start working", lean: { poly: 1, ite: 2 }, why: { poly: "starting work sooner", ite: "starting work sooner" } },
      ],
    },
    {
      id: "day",
      text: "Which sounds most like you?",
      options: [
        { value: "broad", label: "Broad subjects, one big exam", lean: { jc: 2 }, why: { jc: "broad academic subjects" } },
        { value: "depth", label: "One field, with an internship", lean: { poly: 2 }, why: { poly: "studying one field in depth" } },
        { value: "trade", label: "Practical training for a job", lean: { poly: 1, ite: 2 }, why: { ite: "practical job training" } },
      ],
    },
  ];

  const FIT_SHOWN = 0.5; // a course counts as an interest match from "A little" on its main area
  const CLEAR_FIELD = 0.75; // one area clearly stands out
  const THIN_POLY = 3; // fewer polytechnic courses in range than this leans ITE

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function plural(n, one, many) {
    return n === 1 ? one : many;
  }

  function joinAnd(list) {
    if (list.length <= 1) return list.join("");
    return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
  }

  /** Interest area id -> 0..1, from the eight "what you enjoy" answers. */
  function interestScores(answers) {
    const scores = {};
    for (const q of ENJOY) {
      const v = Number(answers[q.id]);
      if (!(v > 0)) continue;
      for (const [id, weight] of Object.entries(q.weights)) {
        scores[id] = round2(Math.min(1, (scores[id] || 0) + (v / 2) * weight));
      }
    }
    return scores;
  }

  function topInterest(scores) {
    let best = null;
    for (const item of HI.INTERESTS) {
      const score = scores[item.id] || 0;
      if (score > 0 && (!best || score > best.score)) best = { id: item.id, label: item.label, score };
    }
    return best;
  }

  /** Pathway points and reasons from the four "how you like to learn" answers. */
  function styleScores(answers) {
    const out = { jc: 0, poly: 0, ite: 0, why: { jc: [], poly: [], ite: [] }, answered: 0 };
    for (const q of STYLE) {
      const opt = q.options.find((o) => o.value === answers[q.id]);
      if (!opt) continue;
      out.answered += 1;
      for (const kind of KIND_IDS) {
        out[kind] += opt.lean[kind] || 0;
        if (opt.why && opt.why[kind]) out.why[kind].push(opt.why[kind]);
      }
    }
    return out;
  }

  /** The student's best selection for every aggregate type in the cut-off data (current JAE rules). */
  function studentNets(subjects) {
    return {
      l1r5: HE.bestL1R5(subjects),
      l1r4: HE.bestL1R4(subjects, false),
      poly: {
        A: HE.bestELR2B2(subjects, "A", false),
        B: HE.bestELR2B2(subjects, "B", false),
        C: HE.bestELR2B2(subjects, "C", false),
        D: HE.bestELR2B2(subjects, "D", false),
      },
      elb4: HE.bestELB4(subjects),
      elr1b3: HE.bestELR1B3(subjects),
      itec: HE.bestITEC(subjects),
    };
  }

  function latestCutoff(row) {
    const years = Object.keys(row.cop || {})
      .map(Number)
      .filter((y) => row.cop[y] != null && !Number.isNaN(Number(row.cop[y])));
    if (!years.length) return null;
    const year = Math.max(...years);
    return { year, cutoff: Number(row.cop[year]) };
  }

  function bandFor(margin, eligible) {
    if (!eligible) return "out";
    if (margin >= 2) return "likely";
    if (margin >= -1) return "possible";
    if (margin >= -3) return "reach";
    return "out";
  }

  /**
   * Compare one course with the student's own aggregate of the same type.
   * Returns null when the course cannot be compared like with like: no recent cut-off,
   * or a polytechnic row whose ELR2B2 type (A to D) is not known.
   */
  function assess(row, nets, bonus, maxYear) {
    const latest = latestCutoff(row);
    if (!latest || latest.year < maxYear - 1) return null;
    const cca = Math.min(2, bonus.cca || 0);
    let sel;
    let minus;
    let limit;
    if (row.kind === "jc") {
      sel = row.aggregate === "L1R4" ? nets.l1r4 : nets.l1r5;
      // Affiliation points only count at the student's affiliated JC.
      minus = HE.jcBonus(bonus.cca || 0, bonus.hmtl, Boolean(bonus.affiliatedJc) && bonus.affiliatedJc === row.institution, bonus.lep, 4);
      limit = 20;
    } else if (row.kind === "poly") {
      const type = /^ELR2B2-([A-D])$/.exec(row.aggregate || "");
      if (!type) return null;
      sel = nets.poly[type[1]];
      minus = cca;
      limit = /nursing/i.test(row.course || "") ? 28 : 26;
    } else if (row.kind === "ite") {
      if (row.aggregate === "ELB4") sel = nets.elb4;
      else if (row.aggregate === "ELR1B3") sel = nets.elr1b3;
      else if (/^ELR2B2/.test(row.aggregate || "")) sel = nets.itec;
      else return null;
      minus = cca;
      limit = 26;
    } else {
      return null;
    }
    if (!sel) return { year: latest.year, cutoff: latest.cutoff, net: null, band: null };
    const net = sel.gross - minus;
    const margin = latest.cutoff - net;
    const eligible = net <= limit;
    return { year: latest.year, cutoff: latest.cutoff, net, margin, eligible, band: bandFor(margin, eligible) };
  }

  const interestCache = new WeakMap();
  function interestsOf(row) {
    if (!interestCache.has(row)) interestCache.set(row, HI.interestsFor(row));
    return interestCache.get(row);
  }

  /** Interest fit for a course: its strongest matching area, plus a little for a second one. */
  function fitFor(row, scores) {
    const hits = interestsOf(row)
      .map((id) => ({ id, score: scores[id] || 0 }))
      .filter((h) => h.score > 0)
      .sort((a, b) => b.score - a.score);
    if (!hits.length) return { fit: 0, matched: [] };
    const fit = round2(hits[0].score + 0.2 * (hits[1] ? hits[1].score : 0));
    const matched = hits.filter((h) => h.score >= FIT_SHOWN).map((h) => HI.interestById(h.id).label);
    return { fit, matched };
  }

  function compareRows(a, b) {
    return (
      b.fit - a.fit ||
      a.cutoff - b.cutoff ||
      a.institution.localeCompare(b.institution) ||
      a.course.localeCompare(b.course)
    );
  }

  function summarise(rows, nets, bonus) {
    const cca = Math.min(2, bonus.cca || 0);
    const jcMinus = HE.jcBonus(bonus.cca || 0, bonus.hmtl, false, bonus.lep, 4);
    const counts = {};
    for (const kind of KIND_IDS) counts[kind] = { likely: 0, possible: 0, reach: 0, out: 0 };
    for (const r of rows) counts[r.kind][r.band] += 1;

    const jcNet = nets.l1r5 ? nets.l1r5.gross - jcMinus : null;
    const miNet = nets.l1r4 ? nets.l1r4.gross - jcMinus : null;

    let poly = null;
    for (const type of ["A", "B", "C", "D"]) {
      const sel = nets.poly[type];
      if (!sel) continue;
      const net = sel.gross - cca;
      if (!poly || net < poly.net) poly = { net, type };
    }

    let ite = null;
    for (const [name, sel] of [["ELR1B3", nets.elr1b3], ["ELB4", nets.elb4]]) {
      if (!sel) continue;
      const net = sel.gross - cca;
      if (!ite || net < ite.net) ite = { net, type: name };
    }

    const inRange = (kind) => counts[kind].likely + counts[kind].possible;
    return {
      jc: { net: jcNet, miNet, eligible: jcNet != null && jcNet <= 20, miEligible: miNet != null && miNet <= 20, counts: counts.jc, inRange: inRange("jc") },
      poly: { net: poly ? poly.net : null, type: poly ? poly.type : null, eligible: Boolean(poly) && poly.net <= 26, counts: counts.poly, inRange: inRange("poly") },
      ite: { net: ite ? ite.net : null, type: ite ? ite.type : null, eligible: Boolean(ite) && ite.net <= 26, counts: counts.ite, inRange: inRange("ite") },
    };
  }

  /** One line per pathway for the summary cards. */
  function summaryLine(kind, s) {
    if (kind === "jc") {
      if (s.net == null) return "Needs G3 English, a humanities subject, a math or science subject, and three more G3 subjects.";
      if (s.eligible) return `Net L1R5 ${s.net}. JC-eligible (20 or better).`;
      return `Net L1R5 ${s.net}, above the JC limit of 20.${s.miEligible ? ` MI-eligible on a net L1R4 of ${s.miNet}.` : ""}`;
    }
    if (kind === "poly") {
      if (s.net == null) return "Needs G3 English and four more G3 subjects, including math or a humanities subject.";
      return `Best net ELR2B2 ${s.net} (type ${s.type}). ${s.eligible ? "Within the polytechnic limit of 26." : "Above the polytechnic limit of 26."}`;
    }
    if (s.net == null) return "Needs G3 English and four more G3 subjects.";
    return s.eligible ? `Best net ${s.type} ${s.net}.` : `Best net ${s.type} ${s.net}, above the limit of 26.`;
  }

  /**
   * Suggested pathway. A rule set, not a prediction:
   * learning-style points, +1 to polytechnic for a clear field, +3 to ITE when polytechnic options are thin,
   * and only pathways with courses in range (Likely or Possible) can be suggested.
   */
  function leanFor(summary, style, scores) {
    if (!style.answered) {
      return { kind: null, reason: "Answer the four questions on how you like to learn to get a pathway suggestion." };
    }
    let viable = KIND_IDS.filter((k) => summary[k].inRange > 0);
    let stretch = false;
    if (!viable.length) {
      viable = KIND_IDS.filter((k) => summary[k].counts.reach > 0);
      stretch = true;
    }
    if (!viable.length) {
      return { kind: null, reason: "No courses are within 3 points of these grades, so there is no pathway to suggest yet." };
    }
    const top = topInterest(scores);
    const clearField = Boolean(top && top.score >= CLEAR_FIELD);
    const thinPoly = summary.poly.inRange < THIN_POLY;
    const points = {
      jc: style.jc,
      poly: style.poly + (clearField ? 1 : 0),
      ite: style.ite + (thinPoly ? 3 : 0),
    };
    const order = clearField ? ["poly", "jc", "ite"] : ["jc", "poly", "ite"];
    const kind = viable.slice().sort((a, b) => points[b] - points[a] || order.indexOf(a) - order.indexOf(b))[0];

    const why = [...new Set(style.why[kind])].slice(0, 2);
    const answersLine = why.length ? ` Your answers point to ${joinAnd(why)}.` : "";
    const s = summary[kind];
    const n = stretch ? s.counts.reach : s.inRange;
    const where = stretch ? "2 to 3 points away" : "Likely or Possible on your grades";
    let reason;
    if (kind === "jc") {
      reason = s.eligible
        ? `You are JC-eligible with a net L1R5 of ${s.net}, and ${n} JC ${plural(n, "course is", "courses are")} ${where}.`
        : `Your net L1R5 is above the JC limit of 20, but Millennia Institute is within reach on a net L1R4 of ${s.miNet}.`;
    } else if (kind === "poly") {
      reason = `${n} polytechnic ${plural(n, "course is", "courses are")} ${where}.`;
      if (clearField) reason += ` Your strongest interest is ${top.label}.`;
    } else {
      reason = thinPoly && !stretch
        ? `Few polytechnic courses are in range on these grades, while ${n} Higher Nitec ${plural(n, "course is", "courses are")} ${where}.`
        : `${n} Higher Nitec ${plural(n, "course is", "courses are")} ${where}.`;
    }
    // Be upfront when the answers favour a pathway the grades do not reach.
    const preferred = KIND_IDS.slice().sort((a, b) => points[b] - points[a] || order.indexOf(a) - order.indexOf(b))[0];
    let gapLine = "";
    if (preferred !== kind && points[preferred] > points[kind]) {
      const p = summary[preferred];
      if (preferred === "jc") {
        gapLine = p.net == null
          ? " Your answers lean towards JC, but these subjects do not form an L1R5 yet."
          : p.eligible
            ? " Your answers lean towards JC, but no JC is within 1 point on these grades."
            : ` Your answers lean towards JC, but a net L1R5 of ${p.net} is above the JC limit of 20.`;
      } else {
        const name = preferred === "poly" ? "polytechnic" : "ITE";
        gapLine = ` Your answers lean towards ${name}, but no ${name} course is within 1 point on these grades.`;
      }
    }
    return { kind, reason: reason + answersLine + gapLine, points, clearField, thinPoly, stretch };
  }

  /**
   * data: the cut-off JSON. subjects: graded rows. bonus: { cca, hmtl, lep, affiliatedJc }.
   * answers: { questionId: value } for both quiz halves.
   */
  function match(data, subjects, bonus, answers) {
    const courses = data.courses || [];
    const dataYears = (data.years || []).map(Number).filter(Boolean);
    const maxYear = dataYears.length
      ? Math.max(...dataYears)
      : Math.max(0, ...courses.map((c) => (latestCutoff(c) || { year: 0 }).year));
    const nets = studentNets(subjects);
    const scores = interestScores(answers || {});
    const style = styleScores(answers || {});
    const rows = [];
    for (const row of courses) {
      const a = assess(row, nets, bonus, maxYear);
      if (!a || a.net == null) continue;
      const f = fitFor(row, scores);
      rows.push({
        kind: row.kind,
        institution: row.institution,
        course: row.course,
        code: row.code || "",
        stream: row.stream || "",
        aggregate: row.aggregate || "",
        year: a.year,
        cutoff: a.cutoff,
        net: a.net,
        margin: a.margin,
        band: a.band,
        fit: f.fit,
        matched: f.matched,
      });
    }
    rows.sort(compareRows);
    const summary = summarise(rows, nets, bonus);
    return {
      maxYear,
      rows,
      summary,
      lean: leanFor(summary, style, scores),
      scores,
      style,
      hasInterestSignal: Object.values(scores).some((s) => s >= FIT_SHOWN),
      hasAggregate: KIND_IDS.some((k) => summary[k].net != null) || summary.jc.miNet != null,
    };
  }

  return { KINDS, BANDS, ENJOY, ENJOY_OPTIONS, STYLE, FIT_SHOWN, interestScores, styleScores, summaryLine, match, plural };
})();

/* ---------- Page ---------- */
if (typeof document !== "undefined") {
  (function matcherPage() {
    const HE = window.HeAggregates;
    const M = window.HeMatcher;
    const QUIZ_KEY = "bridging.he.quiz.v1";
    const ROW_CAP = 10;

    const subjectsEl = document.getElementById("subjects");
    const matchesEl = document.getElementById("matches");
    const progressEl = document.getElementById("quiz-progress");
    const affiliatedEl = document.getElementById("affiliated-jc");

    const state = { data: null, failed: false, answers: loadAnswers(), tab: null, expanded: new Set(), showOut: new Set() };

    function esc(value) {
      return String(value == null ? "" : value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function loadAnswers() {
      let stored = null;
      try {
        stored = JSON.parse(localStorage.getItem(QUIZ_KEY) || "null");
      } catch (err) {
        stored = null;
      }
      const raw = stored && typeof stored.answers === "object" && stored.answers ? stored.answers : {};
      const clean = {};
      for (const q of M.ENJOY) {
        if (M.ENJOY_OPTIONS.some((o) => o.value === raw[q.id])) clean[q.id] = raw[q.id];
      }
      for (const q of M.STYLE) {
        if (q.options.some((o) => o.value === raw[q.id])) clean[q.id] = raw[q.id];
      }
      return clean;
    }

    function saveAnswers() {
      try {
        localStorage.setItem(QUIZ_KEY, JSON.stringify({ answers: state.answers }));
      } catch (err) {
        /* Private mode or storage full: the quiz still works, it just forgets. */
      }
    }

    /* ----- Step 1: grades ----- */

    function addRow(preset) {
      subjectsEl.appendChild(HE.createSubjectRow(preset, render));
    }

    function readBonus() {
      return {
        cca: Number(document.getElementById("cca").value) || 0,
        hmtl: document.getElementById("hmtl-pass").checked,
        lep: document.getElementById("lep").checked,
        affiliatedJc: affiliatedEl.value || "",
      };
    }

    function restoreGrades() {
      const remembered = HE.loadGrades();
      if (remembered) {
        if ([0, 1, 2].includes(Number(remembered.cca))) document.getElementById("cca").value = String(Number(remembered.cca));
        document.getElementById("hmtl-pass").checked = Boolean(remembered.hmtl);
        document.getElementById("lep").checked = Boolean(remembered.lep);
      }
      const rows = remembered && Array.isArray(remembered.rows) && remembered.rows.length ? remembered.rows : HE.DEFAULT_ROWS;
      rows.forEach((s) => addRow(s));
      return remembered;
    }

    function fillAffiliated(wanted) {
      const names = [...new Set(state.data.courses.filter((c) => c.kind === "jc" && c.aggregate !== "L1R4").map((c) => c.institution))].sort();
      affiliatedEl.innerHTML = '<option value="">None</option>' + names.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("");
      if (wanted && names.includes(wanted)) affiliatedEl.value = wanted;
    }

    /* ----- Step 2: quiz ----- */

    function questionHtml(q, options) {
      const labelId = `q-${q.id}`;
      const buttons = options
        .map((o) => {
          const on = state.answers[q.id] === o.value;
          return `<button type="button" class="ghost quiz-opt" data-q="${q.id}" data-v="${esc(o.value)}" aria-pressed="${on ? "true" : "false"}">${esc(o.label)}</button>`;
        })
        .join("");
      return `<div class="quiz-q" role="group" aria-labelledby="${labelId}"><p id="${labelId}">${esc(q.text)}</p><div class="quiz-opts">${buttons}</div></div>`;
    }

    function renderQuiz() {
      document.getElementById("quiz-enjoy").innerHTML = M.ENJOY.map((q) => questionHtml(q, M.ENJOY_OPTIONS)).join("");
      document.getElementById("quiz-style").innerHTML = M.STYLE.map((q) => questionHtml(q, q.options)).join("");
      paintProgress();
    }

    function paintProgress() {
      const total = M.ENJOY.length + M.STYLE.length;
      const done = Object.keys(state.answers).length;
      progressEl.textContent = done === total ? `All ${total} answered` : `${done} of ${total} answered`;
    }

    function onQuizClick(e) {
      const btn = e.target.closest(".quiz-opt");
      if (!btn) return;
      const id = btn.getAttribute("data-q");
      const raw = btn.getAttribute("data-v");
      const isEnjoy = M.ENJOY.some((q) => q.id === id);
      state.answers[id] = isEnjoy ? Number(raw) : raw;
      btn.closest(".quiz-q").querySelectorAll(".quiz-opt").forEach((el) => {
        el.setAttribute("aria-pressed", el === btn ? "true" : "false");
      });
      saveAnswers();
      paintProgress();
      render();
    }

    /* ----- Step 3: matches ----- */

    function countsLine(counts) {
      const parts = [];
      if (counts.likely) parts.push(`${counts.likely} likely`);
      if (counts.possible) parts.push(`${counts.possible} possible`);
      if (counts.reach) parts.push(`${counts.reach} reach`);
      return parts.length ? parts.join(" · ") : "No courses within 3 points";
    }

    function summaryHtml(result) {
      const cards = M.KINDS.map((k) => {
        const s = result.summary[k.id];
        const suggested = result.lean.kind === k.id;
        return `<div class="fact${suggested ? " is-suggested" : ""}">
          <strong>${k.label}${suggested ? ' <span class="badge">Suggested</span>' : ""}</strong>
          <span>${esc(M.summaryLine(k.id, s))}</span>
          <span class="meta">${s.net == null && !(k.id === "jc" && s.miNet != null) ? "" : countsLine(s.counts)}</span>
        </div>`;
      }).join("");
      const tail = result.lean.kind ? " This is a suggestion, not a rule. All three pathways are below." : "";
      return `<p class="panel-sub lean-line">${esc(result.lean.reason + tail)}</p>
        <div class="fact-strip pathway-strip" aria-label="Your pathways">${cards}</div>`;
    }

    function rowHtml(r, maxYear) {
      const attrs = `data-kind="${r.kind}" data-institution="${esc(r.institution)}" data-course="${esc(r.course)}" data-code="${esc(r.code)}"`;
      const stream = r.stream && r.stream !== r.course ? ` <span class="meta">(${esc(r.stream)})</span>` : "";
      const fit = r.matched.length ? `<div class="meta fit">Fits: ${esc(r.matched.join(", "))}</div>` : "";
      const year = r.year !== maxYear ? ` <span class="meta">(${r.year})</span>` : "";
      const history = `/cut-off-points?q=${encodeURIComponent(`${r.institution} ${r.course}`)}`;
      return `<tr>
        <td class="course">${esc(r.course)}${stream} <button type="button" class="he-save" data-he-save="course" ${attrs}>Save</button>
          <div class="meta where">${esc(r.institution)} · ${esc(r.aggregate)}</div>${fit}</td>
        <td class="col-wide">${esc(r.institution)}</td>
        <td class="col-wide">${esc(r.aggregate)}</td>
        <td class="yr">${r.cutoff}${year}</td>
        <td class="yr num">${r.net}</td>
        <td><a class="match-link" href="${history}" aria-label="Past cut-off points for ${esc(r.course)}, ${esc(r.institution)}">History</a></td>
      </tr>`;
    }

    function tableHtml(result, kind) {
      const kindRows = result.rows.filter((r) => r.kind === kind.id);
      const bandIds = ["likely", "possible", "reach"];
      if (state.showOut.has(kind.id)) bandIds.push("out");
      const colCount = 6;
      let body = "";
      for (const bandId of bandIds) {
        const band = M.BANDS.find((b) => b.id === bandId);
        const all = kindRows.filter((r) => r.band === bandId);
        if (!all.length) continue;
        const key = `${kind.id}|${bandId}`;
        let shown = all;
        if (!state.expanded.has(key)) {
          // JC and MI are general routes, so they are never filtered by interest.
          if (result.hasInterestSignal && kind.id !== "jc") shown = shown.filter((r) => r.fit >= M.FIT_SHOWN);
          shown = shown.slice(0, ROW_CAP);
        }
        body += `<tr class="school-row"><td colspan="${colCount}"><span class="badge">${band.label}</span> <span class="band-note">${band.note} · ${all.length} ${M.plural(all.length, "course", "courses")}</span></td></tr>`;
        body += shown.map((r) => rowHtml(r, result.maxYear)).join("");
        if (shown.length < all.length) {
          const lead = shown.length ? "" : '<span class="meta">None of these sit near your interests. </span>';
          body += `<tr class="more-row"><td colspan="${colCount}">${lead}<button type="button" class="ghost" data-more="${key}">Show all ${all.length} ${band.label.toLowerCase()} ${M.plural(all.length, "course", "courses")}</button></td></tr>`;
        }
      }
      if (!body) {
        const s = result.summary[kind.id];
        const none = s.net == null && !(kind.id === "jc" && s.miNet != null)
          ? M.summaryLine(kind.id, s)
          : `No ${kind.noun} courses are within 3 points of the latest cut-offs on these grades.`;
        body = `<tr class="more-row"><td colspan="${colCount}"><span class="meta">${esc(none)}</span></td></tr>`;
      }
      const outCount = kindRows.filter((r) => r.band === "out").length;
      const outOn = state.showOut.has(kind.id);
      const outToggle = outCount
        ? `<div class="toolbar add-row"><button type="button" class="ghost" data-out="${kind.id}" aria-pressed="${outOn ? "true" : "false"}">${outOn ? "Hide" : "Show"} ${outCount} ${M.plural(outCount, "course", "courses")} further out</button></div>`
        : "";
      return `<div class="table-wrap"><table>
          <thead><tr><th class="course">Course</th><th class="col-wide">School</th><th class="col-wide">Type</th><th class="yr">Cut-off</th><th class="yr">Your net</th><th><span class="sr-only">Past cut-off points</span></th></tr></thead>
          <tbody>${body}</tbody>
        </table></div>${outToggle}`;
    }

    function activeKind(result) {
      if (state.tab) return state.tab;
      if (result.lean.kind) return result.lean.kind;
      const withRows = M.KINDS.find((k) => {
        const c = result.summary[k.id].counts;
        return c.likely + c.possible + c.reach > 0;
      });
      return withRows ? withRows.id : "poly";
    }

    function paintSaved() {
      const saves = window.bridgingHeSaves;
      if (!saves) return;
      matchesEl.querySelectorAll("[data-he-save]").forEach((btn) => {
        const on = saves.isSaved({
          itemType: btn.getAttribute("data-he-save"),
          kind: btn.getAttribute("data-kind") || "",
          institution: btn.getAttribute("data-institution") || "",
          course: btn.getAttribute("data-course") || "",
          code: btn.getAttribute("data-code") || "",
        });
        btn.classList.toggle("is-saved", on);
        btn.textContent = on ? "Saved" : "Save";
        btn.setAttribute("aria-pressed", on ? "true" : "false");
      });
    }

    function render() {
      const subjects = HE.readSubjectRows(subjectsEl);
      const bonus = readBonus();
      const patch = { rows: HE.snapshotRows(subjectsEl), cca: bonus.cca, hmtl: bonus.hmtl, lep: bonus.lep };
      // The affiliated JC list only exists once the data has loaded; do not wipe the remembered one before that.
      if (state.data) patch.affiliatedJc = bonus.affiliatedJc;
      HE.saveGrades(patch);

      if (state.failed) {
        matchesEl.innerHTML = '<p class="panel-sub">Could not load cut-off data. Refresh the page to try again.</p>';
        return;
      }
      if (!state.data) {
        matchesEl.innerHTML = '<p class="panel-sub">Loading cut-off data.</p>';
        return;
      }
      const result = M.match(state.data, subjects, bonus, state.answers);
      if (!result.hasAggregate) {
        matchesEl.innerHTML = `<p class="panel-sub">${
          subjects.length
            ? "These subjects do not form a JAE aggregate yet. You need G3 English and at least four more G3 subjects."
            : "Enter your grades in Step 1 to see your matches."
        }</p>`;
        return;
      }
      const active = activeKind(result);
      const kind = M.KINDS.find((k) => k.id === active);
      const tabs = M.KINDS.map((k) => {
        const c = result.summary[k.id].counts;
        const n = c.likely + c.possible + c.reach;
        return `<button type="button" class="ghost" data-tab="${k.id}" aria-pressed="${k.id === active ? "true" : "false"}">${k.label} (${n})</button>`;
      }).join("");
      const c = result.summary[active].counts;
      const within = c.likely + c.possible + c.reach;
      const ranked = result.hasInterestSignal
        ? "Ranked by how closely each course sits to your interests."
        : "Answer the quiz in Step 2 to rank these by interest.";
      matchesEl.innerHTML = `${summaryHtml(result)}
        <div class="toolbar pathway-tabs" role="group" aria-label="Pathway">${tabs}</div>
        <p class="meta count">${within} ${kind.noun} ${M.plural(within, "course", "courses")} within 3 points of your grades. ${ranked}</p>
        ${tableHtml(result, kind)}`;
      paintSaved();
    }

    function onMatchesClick(e) {
      const tab = e.target.closest("[data-tab]");
      if (tab) {
        state.tab = tab.getAttribute("data-tab");
        render();
        return;
      }
      const more = e.target.closest("[data-more]");
      if (more) {
        state.expanded.add(more.getAttribute("data-more"));
        render();
        return;
      }
      const out = e.target.closest("[data-out]");
      if (out) {
        const id = out.getAttribute("data-out");
        if (state.showOut.has(id)) state.showOut.delete(id);
        else state.showOut.add(id);
        render();
      }
    }

    /* ----- Start ----- */

    const remembered = restoreGrades();
    renderQuiz();

    document.getElementById("add-subject").addEventListener("click", () => {
      addRow();
      render();
    });
    ["cca", "hmtl-pass", "lep", "affiliated-jc"].forEach((id) => {
      document.getElementById(id).addEventListener("change", render);
    });
    document.getElementById("quiz").addEventListener("click", onQuizClick);
    document.getElementById("quiz-reset").addEventListener("click", () => {
      state.answers = {};
      state.tab = null;
      saveAnswers();
      renderQuiz();
      render();
    });
    matchesEl.addEventListener("click", onMatchesClick);

    render();

    fetch("/data/higher-ed-cutoffs.json")
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((data) => {
        state.data = data;
        fillAffiliated(remembered && remembered.affiliatedJc);
        render();
      })
      .catch(() => {
        state.failed = true;
        render();
      });
  })();
}
