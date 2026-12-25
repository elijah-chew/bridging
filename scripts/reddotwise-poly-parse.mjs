import fs from "node:fs";
import path from "node:path";

const SOURCE = "scripts/sources/reddotwise-poly-cop-2020-2026.txt";
const YEAR_COLS = [2020, 2021, 2022, 2023, 2024, 2025, 2026];

/** @returns {{ code: string, year: number, cop: number }[]} */
export function parseReddotwisePolyFile(filePath = SOURCE) {
  const abs = path.isAbsolute(filePath) ? filePath : path.join(process.cwd(), filePath);
  if (!fs.existsSync(abs)) return [];
  const text = fs.readFileSync(abs, "utf8");
  const out = [];
  const lineRe =
    /^\|\s*.+?\s·\s*([A-Z]\d{2,3})\b[^|]*\|\s*[^|]+\|\s*[A-D]\s*\|\s*([^|]+)\s*\|\s*([^|]+)\s*\|\s*([^|]+)\s*\|\s*([^|]+)\s*\|\s*([^|]+)\s*\|\s*([^|]+)\s*\|\s*([^|]+)\s*\|/;

  for (const line of text.split(/\r?\n/)) {
    const m = line.match(lineRe);
    if (!m) continue;
    const code = m[1].toUpperCase();
    const vals = m.slice(2, 9);
    vals.forEach((cell, i) => {
      const raw = String(cell).trim();
      if (!raw || raw === "—" || raw === "-") return;
      const cop = Number(raw);
      if (!Number.isFinite(cop)) return;
      out.push({ code, year: YEAR_COLS[i], cop });
    });
  }
  return out;
}