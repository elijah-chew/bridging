/**
 * JC COP gaps for merged / new colleges (2014–2018) and one-off fixes.
 * Sources: economics cafe, domain of experts, MOE JAE booklets (cross-check).
 * Values fill only missing years in build-higher-ed-cutoffs.mjs.
 */

/** @type {[string, string, Record<number, number>][]} */
export const JC_COP_BACKFILL = [
  // Anderson Serangoon — Anderson JC (older name) pre-merger
  ["Anderson Serangoon Junior College", "Arts", { 2014: 9, 2015: 9, 2016: 9, 2017: 11, 2018: 12 }],
  ["Anderson Serangoon Junior College", "Science", { 2014: 8, 2015: 8, 2016: 8, 2017: 9, 2018: 12 }],
  // Jurong Pioneer — Jurong JC pre-merger
  ["Jurong Pioneer Junior College", "Arts", { 2014: 14, 2015: 15, 2016: 15, 2017: 15, 2018: 17 }],
  ["Jurong Pioneer Junior College", "Science", { 2014: 15, 2015: 15, 2016: 15, 2017: 15, 2018: 14 }],
  // Tampines Meridian — higher of Tampines / Meridian (both fed the merged college)
  ["Tampines Meridian Junior College", "Arts", { 2014: 13, 2015: 13, 2016: 13, 2017: 13, 2018: 13 }],
  ["Tampines Meridian Junior College", "Science", { 2014: 13, 2015: 13, 2016: 13, 2017: 14, 2018: 14 }],
  // Yishun Innova — Yishun JC pre-merger
  ["Yishun Innova Junior College", "Arts", { 2014: 18, 2015: 16, 2016: 17, 2017: 17, 2018: 19 }],
  ["Yishun Innova Junior College", "Science", { 2014: 18, 2015: 17, 2016: 16, 2017: 16, 2018: 19 }],
  // Eunoia opened 2017
  ["Eunoia Junior College", "Arts", { 2017: 10, 2018: 11 }],
  ["Eunoia Junior College", "Science", { 2017: 9, 2018: 10 }],
  // Millennia Institute — published 2024 JAE (L1R4)
  ["Millennia Institute", "Arts / L1R4", { 2024: 19 }],
  ["Millennia Institute", "Science / L1R4", { 2024: 17 }],
  // Yishun Innova 2025 Arts (MOE 2026 booklet previous-year range)
  ["Yishun Innova Junior College", "Arts", { 2025: 19 }],
];