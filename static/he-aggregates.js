/* Shared JAE aggregate rules and subject rows for the L1R5 calculator and the pathway matcher. */
globalThis.HeAggregates = (function () {
  const DEFAULT_ROWS = [
    { cat: "el", name: "English Language" },
    { cat: "mtl", name: "Chinese" },
    { cat: "math", name: "Elementary Mathematics" },
    { cat: "math", name: "Additional Mathematics" },
    { cat: "hum", name: "Combined Humanities" },
    { cat: "sci", name: "Combined Science" },
    { cat: "sci", name: "Physics" },
  ];

  /** O-Level subjects grouped for the picker (optgroup = category). */
  const O_LEVEL_CATALOG = [
    { group: "English", cat: "el", subjects: ["English Language"] },
    {
      group: "Mother Tongue",
      cat: "mtl",
      subjects: ["Chinese", "Malay", "Tamil", "Chinese (Special Programme)", "Malay (Special Programme)"],
    },
    {
      group: "Humanities",
      cat: "hum",
      subjects: [
        "Combined Humanities",
        "Geography",
        "History",
        "Literature in English",
        "Social Studies",
      ],
    },
    {
      group: "Mathematics",
      cat: "math",
      subjects: ["Elementary Mathematics", "Additional Mathematics"],
    },
    {
      group: "Science",
      cat: "sci",
      subjects: [
        "Combined Science",
        "Physics",
        "Chemistry",
        "Biology",
        "Science (Physics, Chemistry)",
        "Science (Physics, Biology)",
        "Science (Chemistry, Biology)",
      ],
    },
    { group: "POA", cat: "poa", subjects: ["Principles of Accounts"] },
  ];

  const SUBJECT_VAL_SEP = "\x1e";

  function subjectOptionValue(cat, name) {
    return `${cat}${SUBJECT_VAL_SEP}${name}`;
  }

  function parseSubjectOptionValue(value) {
    const i = value.indexOf(SUBJECT_VAL_SEP);
    if (i < 0) return null;
    return { cat: value.slice(0, i), name: value.slice(i + 1) };
  }

  const HUM = new Set(["hum"]);
  const MATHSCI = new Set(["math", "sci"]);
  const ITE_R2 = new Set(["sci"]);
  const ELR2 = {
    A: { r1: new Set(["hum"]), r2: new Set(["hum", "math", "sci", "poa", "mtl"]) },
    B: { r1: new Set(["math"]), r2: new Set(["hum", "poa", "mtl"]) },
    C: { r1: new Set(["math"]), r2: new Set(["sci"]) },
    D: { r1: new Set(["math"]), r2: new Set(["hum", "poa"]) },
  };

  const G3_LABELS = ["A1", "A2", "B3", "B4", "C5", "C6", "D7", "E8", "9"];
  const G1_LABELS = ["A", "B", "C", "D", "E"];
  const BANDS = [
    ["g3", "G3"],
    ["g2", "G2"],
    ["g1", "G1"],
  ];

  function gradeLabel(s) {
    if (s.band === "g3") return G3_LABELS[s.grade - 1] || String(s.grade);
    if (s.band === "g1") return G1_LABELS[s.grade - 1] || String(s.grade);
    return String(s.grade);
  }

  function g3ToG2(g) {
    if (g <= 3) return 1;
    if (g <= 6) return 2;
    if (g === 7) return 3;
    if (g === 8) return 4;
    return 5;
  }

  function combinations(arr, k) {
    const out = [];
    const n = arr.length;
    if (k > n || k <= 0) return out;
    const idx = Array.from({ length: k }, (_, i) => i);
    const take = () => idx.map((i) => arr[i]);
    out.push(take());
    while (true) {
      let i = k - 1;
      while (i >= 0 && idx[i] === n - k + i) i -= 1;
      if (i < 0) break;
      idx[i] += 1;
      for (let j = i + 1; j < k; j++) idx[j] = idx[j - 1] + 1;
      out.push(take());
    }
    return out;
  }

  function restOf(subjects, used, usedHmtl) {
    return subjects.filter((s) => !used.includes(s) && !(usedHmtl && s.cat === "mtl"));
  }

  function g3Only(subjects) {
    return subjects.filter((s) => s.band === "g3");
  }

  function asG2(s) {
    if (s.band === "g2") return s.grade;
    if (s.band === "g3") return g3ToG2(s.grade);
    return null;
  }

  function labelPts(s, pts) {
    const band = s.band === "g1" ? "G1" : s.band === "g2" ? "G2" : "G3";
    return `${s.name} ${band} ${pts}`;
  }

  function bestL1R5(subjects) {
    const pool = g3Only(subjects);
    const l1s = pool.filter((s) => s.cat === "el");
    let best = null;
    for (const l1 of l1s) {
      const rest = restOf(pool, [l1], false);
      if (rest.length < 5) continue;
      for (const five of combinations(rest, 5)) {
        if (!five.some((s) => HUM.has(s.cat)) || !five.some((s) => MATHSCI.has(s.cat))) continue;
        const gross = l1.grade + five.reduce((a, s) => a + s.grade, 0);
        if (!best || gross < best.gross) best = { gross, parts: [l1, ...five] };
      }
    }
    return best;
  }

  function bestL1R4(subjects, mode2028) {
    const pool = g3Only(subjects);
    const l1s = pool.filter((s) => s.cat === "el");
    let best = null;
    for (const l1 of l1s) {
      const rest = restOf(pool, [l1], false);
      if (mode2028) {
        const r1 = rest.filter((s) => HUM.has(s.cat)).sort((a, b) => a.grade - b.grade)[0];
        const r2 = rest.filter((s) => MATHSCI.has(s.cat) && s !== r1).sort((a, b) => a.grade - b.grade)[0];
        if (!r1 || !r2) continue;
        const rem = rest.filter((s) => s !== r1 && s !== r2);
        const r3 = rem.filter((s) => HUM.has(s.cat) || MATHSCI.has(s.cat)).sort((a, b) => a.grade - b.grade)[0];
        const r4 = rem.filter((s) => s !== r3).sort((a, b) => a.grade - b.grade)[0];
        if (!r3 || !r4) continue;
        const parts = [l1, r1, r2, r3, r4];
        const gross = parts.reduce((a, s) => a + s.grade, 0);
        if (!best || gross < best.gross) best = { gross, parts };
      } else {
        if (rest.length < 4) continue;
        for (const four of combinations(rest, 4)) {
          if (!four.some((s) => HUM.has(s.cat)) || !four.some((s) => MATHSCI.has(s.cat))) continue;
          const gross = l1.grade + four.reduce((a, s) => a + s.grade, 0);
          if (!best || gross < best.gross) best = { gross, parts: [l1, ...four] };
        }
      }
    }
    return best;
  }

  function bestELR2B2(subjects, type, for2028) {
    const el = g3Only(subjects).filter((s) => s.cat === "el").sort((a, b) => a.grade - b.grade)[0];
    if (!el) return null;
    const { r1: r1set, r2: r2set } = ELR2[type];
    const g3rest = restOf(g3Only(subjects), [el], false);
    let best = null;
    for (const r1 of g3rest.filter((s) => r1set.has(s.cat))) {
      for (const r2 of g3rest.filter((s) => s !== r1 && r2set.has(s.cat))) {
        const othersG3 = g3rest.filter((s) => s !== r1 && s !== r2).sort((a, b) => a.grade - b.grade);
        if (for2028) {
          if (!othersG3.length) continue;
          const b1 = othersG3[0];
          const b2pool = subjects.filter((s) => s !== el && s !== r1 && s !== r2 && s !== b1);
          let b2Best = null;
          for (const cand of b2pool) {
            if (cand.band === "g1") continue;
            let pts = null;
            if (cand.band === "g2") {
              if (cand.grade <= 4) pts = cand.grade;
            } else if (cand.band === "g3" && cand.grade <= 8) {
              pts = g3ToG2(cand.grade);
            }
            if (pts == null) continue;
            if (!b2Best || pts < b2Best.pts) b2Best = { sub: cand, pts };
          }
          if (!b2Best) continue;
          const gross = el.grade + r1.grade + r2.grade + b1.grade + b2Best.pts;
          if (!best || gross < best.gross) {
            best = { gross, parts: [el, r1, r2, b1, b2Best.sub], mapped: { [b2Best.sub.name]: b2Best.pts } };
          }
        } else {
          if (othersG3.length < 2) continue;
          const b1 = othersG3[0];
          const b2 = othersG3[1];
          const gross = el.grade + r1.grade + r2.grade + b1.grade + b2.grade;
          if (!best || gross < best.gross) best = { gross, parts: [el, r1, r2, b1, b2] };
        }
      }
    }
    return best;
  }

  function bestELB4(subjects) {
    const el = g3Only(subjects).filter((s) => s.cat === "el").sort((a, b) => a.grade - b.grade)[0];
    if (!el) return null;
    const rest = restOf(g3Only(subjects), [el], false).sort((a, b) => a.grade - b.grade);
    if (rest.length < 4) return null;
    const four = rest.slice(0, 4);
    return { gross: el.grade + four.reduce((a, s) => a + s.grade, 0), parts: [el, ...four] };
  }

  function bestELR1B3(subjects) {
    const el = g3Only(subjects).filter((s) => s.cat === "el").sort((a, b) => a.grade - b.grade)[0];
    if (!el) return null;
    const rest = restOf(g3Only(subjects), [el], false);
    let best = null;
    for (const r1 of rest.filter((s) => s.cat === "math" || s.cat === "poa")) {
      const others = rest.filter((s) => s !== r1).sort((a, b) => a.grade - b.grade);
      if (others.length < 3) continue;
      const three = others.slice(0, 3);
      const gross = el.grade + r1.grade + three.reduce((a, s) => a + s.grade, 0);
      if (!best || gross < best.gross) best = { gross, parts: [el, r1, ...three] };
    }
    return best;
  }

  function bestITEC(subjects) {
    const el = g3Only(subjects).filter((s) => s.cat === "el").sort((a, b) => a.grade - b.grade)[0];
    if (!el) return null;
    const rest = restOf(g3Only(subjects), [el], false);
    let best = null;
    for (const r1 of rest.filter((s) => s.cat === "math")) {
      for (const r2 of rest.filter((s) => s !== r1 && ITE_R2.has(s.cat))) {
        const others = rest.filter((s) => s !== r1 && s !== r2).sort((a, b) => a.grade - b.grade);
        if (others.length < 2) continue;
        const two = others.slice(0, 2);
        const gross = el.grade + r1.grade + r2.grade + two.reduce((a, s) => a + s.grade, 0);
        if (!best || gross < best.gross) best = { gross, parts: [el, r1, r2, ...two] };
      }
    }
    return best;
  }

  function bestELMAB3(subjects) {
    const scored = subjects.map((s) => ({ s, pts: asG2(s) })).filter((x) => x.pts != null);
    const el = scored.filter((x) => x.s.cat === "el").sort((a, b) => a.pts - b.pts)[0];
    const ma = scored.filter((x) => x.s.cat === "math" && x !== el).sort((a, b) => a.pts - b.pts)[0];
    if (!el || !ma) return null;
    const others = scored.filter((x) => x !== el && x !== ma).sort((a, b) => a.pts - b.pts);
    if (others.length < 3) return null;
    const three = others.slice(0, 3);
    const parts = [el, ma, ...three];
    return {
      gross: parts.reduce((a, x) => a + x.pts, 0),
      parts: parts.map((x) => x.s),
      mapped: Object.fromEntries(parts.map((x) => [x.s.name, x.pts])),
    };
  }

  function jcBonus(cca, hmtl, affiliated, lep, cap) {
    return Math.min(cap, cca + (hmtl ? 2 : 0) + (affiliated ? 2 : 0)) + (lep ? 2 : 0);
  }

  function breakdown(sel) {
    if (!sel) return "";
    return sel.parts.map((s) => {
      const mapped = sel.mapped?.[s.name];
      if (mapped != null) return labelPts(s, mapped);
      const band = s.band === "g1" ? "G1" : s.band === "g2" ? "G2" : "G3";
      return `${s.name} ${band} ${gradeLabel(s)}`;
    }).join(" · ");
  }

  /* ---------- Subject rows (shared form) ---------- */

  function buildSubjectPick(select, preset) {
    select.innerHTML = "";
    const blank = document.createElement("option");
    blank.value = "";
    blank.textContent = "Choose subject";
    select.appendChild(blank);
    for (const block of O_LEVEL_CATALOG) {
      const group = document.createElement("optgroup");
      group.label = block.group;
      for (const name of block.subjects) {
        const o = document.createElement("option");
        o.value = subjectOptionValue(block.cat, name);
        o.textContent = name;
        group.appendChild(o);
      }
      select.appendChild(group);
    }
    if (preset) {
      const want = subjectOptionValue(preset.cat, preset.name);
      if ([...select.options].some((o) => o.value === want)) select.value = want;
    }
  }

  function fillGrades(select, band, keep) {
    select.innerHTML = "";
    const blank = document.createElement("option");
    blank.value = "";
    blank.textContent = "–";
    select.appendChild(blank);
    const opts = band === "g1"
      ? G1_LABELS.map((label, i) => [String(i + 1), label])
      : band === "g2"
        ? [1, 2, 3, 4, 5, 6].map((n) => [String(n), String(n)])
        : G3_LABELS.map((label, i) => [String(i + 1), label]);
    for (const [value, label] of opts) {
      const o = document.createElement("option");
      o.value = value;
      o.textContent = label;
      select.appendChild(o);
    }
    const keepStr = keep == null || keep === "" ? "" : String(keep);
    select.value = keepStr && opts.some(([v]) => v === keepStr) ? keepStr : "";
  }

  /** One subject row: subject, level and grade selects plus a remove button. */
  function createSubjectRow(preset, onChange) {
    const row = document.createElement("div");
    row.className = "subject-row";
    const pick = document.createElement("select");
    pick.className = "pick grow";
    pick.setAttribute("aria-label", "Subject");
    buildSubjectPick(pick, preset);
    const band = document.createElement("select");
    band.className = "band";
    band.setAttribute("aria-label", "Level");
    for (const [value, label] of BANDS) {
      const o = document.createElement("option");
      o.value = value;
      o.textContent = label;
      band.appendChild(o);
    }
    band.value = preset && BANDS.some(([v]) => v === preset.band) ? preset.band : "g3";
    const grade = document.createElement("select");
    grade.className = "grade";
    grade.setAttribute("aria-label", "Grade");
    fillGrades(grade, band.value, preset ? preset.grade : "");
    band.addEventListener("change", () => fillGrades(grade, band.value, grade.value));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "ghost row-remove";
    remove.textContent = "×";
    remove.setAttribute("aria-label", "Remove subject");
    remove.addEventListener("click", () => {
      row.remove();
      onChange();
    });
    row.append(pick, band, grade, remove);
    row.addEventListener("change", onChange);
    return row;
  }

  /** Every row with a subject chosen, graded or not (what gets remembered). */
  function snapshotRows(container) {
    return [...container.querySelectorAll(".subject-row")]
      .map((row) => {
        const meta = parseSubjectOptionValue(row.querySelector(".pick").value);
        if (!meta) return null;
        const grade = Number(row.querySelector(".grade").value);
        return {
          name: meta.name,
          cat: meta.cat,
          band: row.querySelector(".band").value,
          grade: grade >= 1 ? grade : null,
        };
      })
      .filter(Boolean);
  }

  /** Rows that count towards an aggregate: subject chosen and grade entered. */
  function readSubjectRows(container) {
    return snapshotRows(container).filter((s) => s.grade != null);
  }

  /* ---------- Remembered grades (this browser only) ---------- */

  const GRADES_KEY = "bridging.he.grades.v1";

  function loadGrades() {
    try {
      const value = JSON.parse(localStorage.getItem(GRADES_KEY) || "null");
      return value && typeof value === "object" ? value : null;
    } catch (err) {
      return null;
    }
  }

  function saveGrades(patch) {
    try {
      localStorage.setItem(GRADES_KEY, JSON.stringify(Object.assign({}, loadGrades() || {}, patch)));
    } catch (err) {
      /* Private mode or storage full: the page still works, it just forgets. */
    }
  }

  return {
    DEFAULT_ROWS,
    O_LEVEL_CATALOG,
    G3_LABELS,
    G1_LABELS,
    gradeLabel,
    g3ToG2,
    bestL1R5,
    bestL1R4,
    bestELR2B2,
    bestELB4,
    bestELR1B3,
    bestITEC,
    bestELMAB3,
    jcBonus,
    breakdown,
    createSubjectRow,
    snapshotRows,
    readSubjectRows,
    loadGrades,
    saveGrades,
  };
})();
