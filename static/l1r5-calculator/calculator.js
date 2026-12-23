/* L1R5 calculator page. The aggregate rules and subject rows live in /he-aggregates.js. */
const HE = window.HeAggregates;
const { bestL1R5, bestL1R4, bestELR2B2, bestELB4, bestELR1B3, bestITEC, bestELMAB3, jcBonus, breakdown } = HE;

const subjectsEl = document.getElementById("subjects");

function isSec() {
  return document.getElementById("system").value === "sec";
}

function status(net, limit, okText, miss) {
  if (net == null) return miss;
  return net <= limit ? okText : `Above limit of ${limit}`;
}

function renderTable(rows) {
  return `<div class="table-wrap score-table"><table>
    <thead><tr><th>Aggregate</th><th>Net</th><th>Gross</th><th>Bonus</th><th>Guide</th></tr></thead>
    <tbody>${rows.map((r) => `<tr>
      <td><strong>${r.name}</strong><div class="meta">${breakdown(r.sel)}</div></td>
      <td class="num net">${r.net == null ? "-" : r.net}</td>
      <td class="num">${r.sel ? r.sel.gross : "-"}</td>
      <td class="num">−${r.bonus}</td>
      <td>${r.guide}</td>
    </tr>`).join("")}</tbody>
  </table></div>`;
}

function addRow(preset) {
  subjectsEl.appendChild(HE.createSubjectRow(preset, compute));
  syncBands();
}

function syncBands() {
  document.querySelectorAll(".band").forEach((el) => {
    el.hidden = false;
    el.disabled = false;
  });
}

function compute() {
  syncBands();
  const subjects = HE.readSubjectRows(subjectsEl);
  const cca = Number(document.getElementById("cca").value);
  const hmtl = document.getElementById("hmtl-pass").checked;
  const affiliated = document.getElementById("affiliated").checked;
  const lep = document.getElementById("lep").checked;
  const bonusJc = jcBonus(cca, hmtl, affiliated, lep, 4);
  const bonus28 = jcBonus(cca, hmtl, affiliated, lep, 3);
  const bonusCca = Math.min(2, cca);
  const sec = isSec();

  const l1r5 = bestL1R5(subjects);
  const l1r4 = bestL1R4(subjects, false);
  const l1r428 = bestL1R4(subjects, true);
  const poly = ["A", "B", "C", "D"].map((t) => [t, bestELR2B2(subjects, t, sec)]);
  const elb4 = bestELB4(subjects);
  const elr1 = bestELR1B3(subjects);
  const itec = bestITEC(subjects);
  const elmab3 = bestELMAB3(subjects);

  const jcRows = sec
    ? [
        row("L1R4 · JC from 2028", l1r428, bonus28, status(l1r428 ? l1r428.gross - bonus28 : null, 16, "JC-eligible (≤ 16)", "Need G3 English, humanities, math/science")),
        row("L1R4 · MI from 2028", l1r428, bonus28, status(l1r428 ? l1r428.gross - bonus28 : null, 20, "MI-eligible (≤ 20)", "Need G3 English, humanities, math/science")),
      ]
    : [
        row("L1R5 · JC today", l1r5, bonusJc, status(l1r5 ? l1r5.gross - bonusJc : null, 20, "JC-eligible (≤ 20)", "Need English + 5 G3 subjects")),
        row("L1R4 · MI today", l1r4, bonusJc, status(l1r4 ? l1r4.gross - bonusJc : null, 20, "MI-eligible (≤ 20)", "Need 4 G3 relevant subjects")),
      ];

  const polyRows = poly.map(([t, sel]) => {
    const limit = sec ? 22 : 26;
    const nursing = t === "C" ? (sec ? " · Nursing ≤ 24" : " · Nursing ≤ 28") : "";
    return row(
      `ELR2B2-${t}`,
      sel,
      bonusCca,
      status(sel ? sel.gross - bonusCca : null, limit, `Within poly limit${nursing}`, "Need G3 English and relevant subjects")
    );
  });
  polyRows.push(
    row(
      "ELMAB3 · PFP",
      elmab3,
      bonusCca,
      status(elmab3 ? elmab3.gross - bonusCca : null, 12, "PFP uses ELMAB3 on the G2 scale", "Need English, Math, and 3 other subjects")
    )
  );

  const iteRows = [
    row("ELB4-A", elb4, bonusCca, status(elb4 ? elb4.gross - bonusCca : null, 26, "ITE type A (current JAE)", "Need English + 4 other G3 subjects")),
    row("ELR1B3-B", elr1, bonusCca, status(elr1 ? elr1.gross - bonusCca : null, 26, "ITE type B (current JAE)", "Need English, Math or POA, + 3 others")),
    row("ELR2B2-C", itec, bonusCca, status(itec ? itec.gross - bonusCca : null, 26, "ITE type C (current JAE)", "Need English, Math, a science-related subject, + 2 others")),
    row(
      "ELMAB3 · Higher Nitec from 2028",
      elmab3,
      bonusCca,
      status(elmab3 ? elmab3.gross - bonusCca : null, 19, "Within 2028 ITE limit (≤ 19)", "Need English, Math, and 3 other G2/G3 subjects")
    ),
  ];

  const jcBlock = `<section class="panel"><span class="overline">Results</span><h2>JC / MI</h2>${renderTable(jcRows)}</section>`;
  const polyBlock = `<section class="panel"><span class="overline">Results</span><h2>Polytechnic</h2>${renderTable(polyRows)}</section>`;
  const iteBlock = `<section class="panel"><span class="overline">Results</span><h2>ITE</h2>${renderTable(iteRows)}</section>`;
  const focus = document.body.getAttribute("data-focus");
  document.getElementById("results").innerHTML =
    focus === "elr2b2" ? polyBlock + jcBlock + iteBlock : jcBlock + polyBlock + iteBlock;

  // Remember the sheet in this browser so the pathway matcher opens with the same grades.
  const savedSystem = document.body.getAttribute("data-focus") === "l1r4" && !systemTouched
    ? (remembered && remembered.system === "sec" ? "sec" : "olevel")
    : (sec ? "sec" : "olevel");
  HE.saveGrades({ rows: HE.snapshotRows(subjectsEl), cca, hmtl, affiliated, lep, system: savedSystem });

  function row(name, sel, bonus, guide) {
    return { name, sel, bonus, net: sel ? sel.gross - bonus : null, guide };
  }
}

document.getElementById("add-subject").addEventListener("click", () => {
  addRow();
  compute();
});
let systemTouched = false;
["cca", "hmtl-pass", "affiliated", "lep", "system"].forEach((id) => {
  document.getElementById(id).addEventListener("change", () => {
    if (id === "system") systemTouched = true;
    compute();
  });
});

const remembered = HE.loadGrades();
if (remembered) {
  if ([0, 1, 2].includes(Number(remembered.cca))) document.getElementById("cca").value = String(Number(remembered.cca));
  document.getElementById("hmtl-pass").checked = Boolean(remembered.hmtl);
  document.getElementById("affiliated").checked = Boolean(remembered.affiliated);
  document.getElementById("lep").checked = Boolean(remembered.lep);
  if (remembered.system === "sec") document.getElementById("system").value = "sec";
}
if (document.body.getAttribute("data-focus") === "l1r4") document.getElementById("system").value = "sec";
const startRows = remembered && Array.isArray(remembered.rows) && remembered.rows.length ? remembered.rows : HE.DEFAULT_ROWS;
startRows.forEach((s) => addRow(s));
compute();
