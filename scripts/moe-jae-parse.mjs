/** Parse MOE JAE course booklet text extracts (scripts/sources/moe-jae-*.txt). */

export function detectPreviousJaeYear(text) {
  const m = text.match(/Previous\s+\((\d{4})\)\s+JAE/i);
  return m ? Number(m[1]) : null;
}

function highCop(low, high) {
  const a = Number(low);
  const b = Number(high);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(a, b);
}

const JC_NAME = {
  "anderson serangoon junior college": "Anderson Serangoon Junior College",
  "anglo-chinese junior college": "Anglo-Chinese Junior College",
  "anglo-chinese school (independent)": "Anglo-Chinese School (Independent)",
  "catholic junior college": "Catholic Junior College",
  "dunman high school": "Dunman High School",
  "eunoia junior college": "Eunoia Junior College",
  "hwa chong institution": "Hwa Chong Institution",
  "jurong pioneer junior college": "Jurong Pioneer Junior College",
  "nanyang junior college": "Nanyang Junior College",
  "national junior college": "National Junior College",
  "raffles institution": "Raffles Institution",
  "river valley high school": "River Valley High School",
  "st andrew's junior college": "St. Andrew's Junior College",
  "st. andrew's junior college": "St. Andrew's Junior College",
  "st andrews junior college": "St. Andrew's Junior College",
  "st. joseph's institution": "St. Joseph's Institution",
  "st joseph's institution": "St. Joseph's Institution",
  "tampines meridian junior college": "Tampines Meridian Junior College",
  "temasek junior college": "Temasek Junior College",
  "victoria junior college": "Victoria Junior College",
  "yishun innova junior college": "Yishun Innova Junior College",
  "millennia institute": "Millennia Institute",
};

function normJcName(raw) {
  const k = raw.replace(/\s+/g, " ").trim().toLowerCase();
  return JC_NAME[k] || raw.replace(/\s+/g, " ").trim();
}

/** @returns {{ institution: string, stream: string, cop: number }[]} */
export function parseJcFromMoeText(text, year) {
  if (!year) return [];
  const out = [];
  const jcChunk = text.match(
    /Junior College \(JC\) Courses[\s\S]*?(?=Millennia Institute|## NANYANG|## NGEE ANN)/i
  );
  const block = jcChunk ? jcChunk[0] : text;

  const pairRe =
    /([A-Za-z][\w\s.'()]+?)\s+(\d{2})A\s+([\d*]+)\s+to\s+([\d*]+)\s+(\d{2})S\s+([\d*]+)\s+to\s+([\d*]+)/g;
  let m;
  while ((m = pairRe.exec(block))) {
    const inst = normJcName(m[1]);
    const arts = highCop(m[3].replace("*", ""), m[4].replace("*", ""));
    const sci = highCop(m[6].replace("*", ""), m[7].replace("*", ""));
    if (arts != null) out.push({ institution: inst, stream: "Arts", cop: arts, year });
    if (sci != null) out.push({ institution: inst, stream: "Science", cop: sci, year });
  }

  const ibRe =
    /Anglo-Chinese School \(Independent\)\s+-\s+-\s+-\s+-\s+51I\s+(\d+)\s+to\s+(\d+)/i;
  const ib1 = block.match(ibRe);
  if (ib1) {
    const cop = highCop(ib1[1], ib1[2]);
    if (cop != null) {
      out.push({
        institution: "Anglo-Chinese School (Independent)",
        stream: "International Baccalaureate",
        cop,
        year,
      });
    }
  }
  const sjiRe = /St\.?\s*Joseph['']s Institution\s+-\s+-\s+-\s+-\s+52I\s+(\d+)\s+to\s+(\d+)/i;
  const ib2 = block.match(sjiRe);
  if (ib2) {
    const cop = highCop(ib2[1], ib2[2]);
    if (cop != null) {
      out.push({
        institution: "St. Joseph's Institution",
        stream: "International Baccalaureate",
        cop,
        year,
      });
    }
  }

  const miRe =
    /Millennia Institute\s+(\d{2})A\s+([\d*]+)\s+to\s+([\d*]+)\s+(\d{2})C\s+([\d*]+)\s+to\s+([\d*]+)\s+(\d{2})S\s+([\d*]+)\s+to\s+([\d*]+)/i;
  const mi = text.match(miRe);
  if (mi) {
    const arts = highCop(mi[2].replace("*", ""), mi[3].replace("*", ""));
    const sci = highCop(mi[8].replace("*", ""), mi[9].replace("*", ""));
    if (arts != null) {
      out.push({ institution: "Millennia Institute", stream: "Arts / L1R4", cop: arts, year });
    }
    if (sci != null) {
      out.push({ institution: "Millennia Institute", stream: "Science / L1R4", cop: sci, year });
    }
  }

  return out;
}

/** @returns {{ code: string, cop: number, year: number }[]} */
export function parsePolyFromMoeText(text, year) {
  if (!year) return [];
  const out = [];
  const seen = new Set();
  const patterns = [
    /\b([CNSTRT]\d{2,3})\s+ELR2B2(?:-[A-D])?\s+(\d+)\s+to\s+(\d+)/gi,
    /\b([CNSTRT]\d{2,3})\s+(\d+)\s+to\s+(\d+)\s+ELR2B2(?:-[A-D])?/gi,
    /\|\s*([CNSTRT]\d{2,3})\s*\|\s*ELR2B2-[A-D]\s*\|\s*(\d+)\s+to\s+(\d+)/gi,
    /\|\s*[^|]+\|\s*([CNSTRT]\d{2,3})\s*\|\s*ELR2B2-[A-D]\s*\|\s*(\d+)\s+to\s+(\d+)/gi,
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(text))) {
      const code = m[1].toUpperCase();
      const cop = highCop(m[2], m[3]);
      if (cop == null) continue;
      const key = `${code}|${year}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ code, cop, year });
    }
  }
  return out;
}

export function loadMoeSourceFiles() {
  return [
    { path: "scripts/sources/moe-jae-2026-courses.txt", targetYear: 2025 },
    { path: "scripts/sources/moe-jae-2027-courses.txt", targetYear: 2026 },
  ];
}