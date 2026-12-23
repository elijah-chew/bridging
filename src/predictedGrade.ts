/**
 * Predicted O-Level E-Math grade.
 *
 * Two signals are blended: how the student is doing in practice, and the school
 * results they chose to share. Practice counts for more as attempts build up.
 * This is an estimate for motivation and planning, not an official prediction.
 */

export type PsleBand = 'AL1' | 'AL2' | 'AL3' | 'AL4' | 'AL5' | 'AL6' | 'AL7' | 'AL8';
export type TermKey = 't1' | 't2' | 't3' | 'eoy';
export type YearKey = 's1' | 's2' | 's3' | 's4';
export type YearScores = Partial<Record<TermKey, number | null>>;

export interface SchoolScores {
  psle?: PsleBand | null;
  s1?: YearScores;
  s2?: YearScores;
  s3?: YearScores;
  s4?: YearScores;
}

export interface PracticeAttempt {
  isCorrect: boolean;
  difficulty?: string | null;
  /** ISO timestamp. Attempts are ordered oldest to newest by this. */
  createdAt?: string | null;
}

export type Confidence = 'Low' | 'Medium' | 'High';

export interface PredictionPoint {
  attempts: number;
  mark: number;
}

export interface Prediction {
  hasData: boolean;
  /** Estimated mark out of 100, rounded to a whole number. */
  mark: number | null;
  grade: string | null;
  confidence: Confidence | null;
  attempts: number;
  schoolScoreCount: number;
  basis: 'none' | 'practice' | 'school' | 'both';
  /** Marks gained or lost over the last ten attempts. Null until there is something to compare with. */
  change: number | null;
  previousGrade: string | null;
  nextGrade: string | null;
  marksToNext: number | null;
  /** How far through the current grade band the estimate sits, from 0 to 1. */
  bandProgress: number;
  history: PredictionPoint[];
}

export const YEAR_KEYS: YearKey[] = ['s1', 's2', 's3', 's4'];
export const TERM_KEYS: TermKey[] = ['t1', 't2', 't3', 'eoy'];
export const PSLE_BANDS: PsleBand[] = ['AL1', 'AL2', 'AL3', 'AL4', 'AL5', 'AL6', 'AL7', 'AL8'];

/** Lowest mark for each grade, best first. */
export const GRADE_BANDS: { grade: string; min: number }[] = [
  { grade: 'A1', min: 75 },
  { grade: 'A2', min: 70 },
  { grade: 'B3', min: 65 },
  { grade: 'B4', min: 60 },
  { grade: 'C5', min: 55 },
  { grade: 'C6', min: 50 },
  { grade: 'D7', min: 45 },
  { grade: 'E8', min: 40 },
  { grade: 'F9', min: 0 },
];

export const MIN_ATTEMPTS = 5;
const CHANGE_WINDOW = 10;
const HISTORY_POINTS = 12;
const RECENCY_HALF_LIFE = 40;
const DIFFICULTY_WEIGHT: Record<string, number> = { easy: 1, medium: 1.5, hard: 2 };

/** How many practice attempts each kind of prior evidence is worth. */
const SCHOOL_STRENGTH = 20;
const PSLE_ONLY_STRENGTH = 8;
const NEUTRAL_STRENGTH = 5;
const NEUTRAL_MARK = 55;

const YEAR_WEIGHT: Record<YearKey, number> = { s1: 1, s2: 1.5, s3: 2.25, s4: 3 };
const TERM_WEIGHT: Record<TermKey, number> = { t1: 1, t2: 1, t3: 1, eoy: 2 };
const PSLE_WEIGHT = 0.5;
/** Midpoint of each PSLE Achievement Level mark range. */
const PSLE_MARK: Record<PsleBand, number> = { AL1: 95, AL2: 87, AL3: 82, AL4: 77, AL5: 70, AL6: 55, AL7: 32, AL8: 10 };

export function gradeForMark(mark: number): string {
  for (const band of GRADE_BANDS) {
    if (mark >= band.min) return band.grade;
  }
  return 'F9';
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toPercentage(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const number = typeof value === 'number' ? value : Number(String(value).trim().replace(/%$/, ''));
  if (!Number.isFinite(number) || number < 0 || number > 100) return null;
  return Math.round(number * 10) / 10;
}

/** Keeps only well-formed scores, so whatever is stored is safe to read back. */
export function sanitizeSchoolScores(input: unknown): SchoolScores {
  const out: SchoolScores = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  const raw = input as Record<string, unknown>;

  const psle = String(raw.psle ?? '').trim().toUpperCase();
  if ((PSLE_BANDS as string[]).includes(psle)) out.psle = psle as PsleBand;

  for (const year of YEAR_KEYS) {
    const terms = raw[year];
    if (!terms || typeof terms !== 'object' || Array.isArray(terms)) continue;
    const clean: YearScores = {};
    for (const term of TERM_KEYS) {
      const value = toPercentage((terms as Record<string, unknown>)[term]);
      if (value !== null) clean[term] = value;
    }
    if (Object.keys(clean).length) out[year] = clean;
  }
  return out;
}

export function countSchoolScores(scores: SchoolScores): number {
  let count = scores.psle ? 1 : 0;
  for (const year of YEAR_KEYS) {
    for (const term of TERM_KEYS) {
      if (typeof scores[year]?.[term] === 'number') count += 1;
    }
  }
  return count;
}

/** The school-results estimate and how much practice it should be worth. */
export function schoolSignal(scores: SchoolScores): { mark: number; strength: number } | null {
  let total = 0;
  let weight = 0;
  for (const year of YEAR_KEYS) {
    for (const term of TERM_KEYS) {
      const value = scores[year]?.[term];
      if (typeof value !== 'number') continue;
      const w = YEAR_WEIGHT[year] * TERM_WEIGHT[term];
      total += value * w;
      weight += w;
    }
  }
  const hasTerms = weight > 0;
  if (scores.psle) {
    total += PSLE_MARK[scores.psle] * PSLE_WEIGHT;
    weight += PSLE_WEIGHT;
  }
  if (weight === 0) return null;
  return { mark: total / weight, strength: hasTerms ? SCHOOL_STRENGTH : PSLE_ONLY_STRENGTH };
}

/** Practice accuracy as a mark out of 100: harder and more recent questions count for more. */
export function practiceSignal(attempts: PracticeAttempt[]): number | null {
  if (!attempts.length) return null;
  let earned = 0;
  let possible = 0;
  const last = attempts.length - 1;
  for (let i = 0; i <= last; i += 1) {
    const attempt = attempts[i]!;
    const difficulty = DIFFICULTY_WEIGHT[String(attempt.difficulty ?? '').toLowerCase()] ?? 1;
    const recency = Math.pow(0.5, (last - i) / RECENCY_HALF_LIFE);
    const w = difficulty * recency;
    possible += w;
    if (attempt.isCorrect) earned += w;
  }
  return possible > 0 ? (earned / possible) * 100 : null;
}

function sortOldestFirst(attempts: PracticeAttempt[]): PracticeAttempt[] {
  return attempts
    .map((attempt, index) => ({ attempt, index, time: Date.parse(String(attempt.createdAt ?? '')) }))
    .sort((a, b) => {
      const aTime = Number.isFinite(a.time) ? a.time : Number.POSITIVE_INFINITY;
      const bTime = Number.isFinite(b.time) ? b.time : Number.POSITIVE_INFINITY;
      return aTime - bTime || a.index - b.index;
    })
    .map((entry) => entry.attempt);
}

/** The blended estimate as an unrounded mark, or null when there is too little to go on. */
function estimate(ordered: PracticeAttempt[], school: { mark: number; strength: number } | null): number | null {
  const count = ordered.length;
  if (!school && count < MIN_ATTEMPTS) return null;
  const prior = school ?? { mark: NEUTRAL_MARK, strength: NEUTRAL_STRENGTH };
  const practice = practiceSignal(ordered);
  if (practice === null) return prior.mark;
  const practiceWeight = count / (count + prior.strength);
  return clamp(practiceWeight * practice + (1 - practiceWeight) * prior.mark, 0, 100);
}

function confidenceFor(attempts: number): Confidence {
  if (attempts >= 60) return 'High';
  if (attempts >= 20) return 'Medium';
  return 'Low';
}

export function predictGrade(attempts: PracticeAttempt[], schoolScores?: SchoolScores | null): Prediction {
  const scores = sanitizeSchoolScores(schoolScores ?? {});
  const school = schoolSignal(scores);
  const ordered = sortOldestFirst(attempts);
  const count = ordered.length;
  const schoolScoreCount = countSchoolScores(scores);

  const empty: Prediction = {
    hasData: false,
    mark: null,
    grade: null,
    confidence: null,
    attempts: count,
    schoolScoreCount,
    basis: 'none',
    change: null,
    previousGrade: null,
    nextGrade: null,
    marksToNext: null,
    bandProgress: 0,
    history: [],
  };

  const current = estimate(ordered, school);
  if (current === null) return empty;

  const mark = Math.round(current);
  const grade = gradeForMark(mark);
  const bandIndex = GRADE_BANDS.findIndex((band) => band.grade === grade);
  const band = GRADE_BANDS[bandIndex]!;
  const next = bandIndex > 0 ? GRADE_BANDS[bandIndex - 1]! : null;

  let change: number | null = null;
  let previousGrade: string | null = null;
  if (count > 0) {
    const earlier = estimate(ordered.slice(0, Math.max(0, count - CHANGE_WINDOW)), school);
    if (earlier !== null) {
      change = mark - Math.round(earlier);
      previousGrade = gradeForMark(Math.round(earlier));
    }
  }

  const history: PredictionPoint[] = [];
  const first = school ? 0 : MIN_ATTEMPTS;
  if (count >= first) {
    const steps = Math.min(HISTORY_POINTS, count - first + 1);
    const seen = new Set<number>();
    for (let step = 0; step < steps; step += 1) {
      const at = steps === 1 ? count : Math.round(first + ((count - first) * step) / (steps - 1));
      if (seen.has(at)) continue;
      seen.add(at);
      const value = estimate(ordered.slice(0, at), school);
      if (value !== null) history.push({ attempts: at, mark: Math.round(value) });
    }
  }

  return {
    hasData: true,
    mark,
    grade,
    confidence: confidenceFor(count),
    attempts: count,
    schoolScoreCount,
    basis: school && count > 0 ? 'both' : school ? 'school' : 'practice',
    change,
    previousGrade,
    nextGrade: next ? next.grade : null,
    marksToNext: next ? next.min - mark : null,
    bandProgress: next ? clamp((mark - band.min) / (next.min - band.min), 0, 1) : 1,
    history,
  };
}
