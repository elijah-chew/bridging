import { describe, expect, it } from 'vitest';
import {
  countSchoolScores,
  gradeForMark,
  practiceSignal,
  predictGrade,
  sanitizeSchoolScores,
  schoolSignal,
  type PracticeAttempt,
} from '../src/predictedGrade.js';

function attempts(pattern: string, difficulty = 'Medium'): PracticeAttempt[] {
  // "1" is a correct attempt, "0" a wrong one, oldest first.
  return pattern.split('').map((flag, index) => ({
    isCorrect: flag === '1',
    difficulty,
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
  }));
}

describe('gradeForMark', () => {
  it('maps marks to O-Level grade bands at each boundary', () => {
    const cases: [number, string][] = [
      [100, 'A1'], [75, 'A1'], [74, 'A2'], [70, 'A2'], [69, 'B3'], [65, 'B3'], [64, 'B4'], [60, 'B4'],
      [59, 'C5'], [55, 'C5'], [54, 'C6'], [50, 'C6'], [49, 'D7'], [45, 'D7'], [44, 'E8'], [40, 'E8'], [39, 'F9'], [0, 'F9'],
    ];
    for (const [mark, grade] of cases) expect(gradeForMark(mark)).toBe(grade);
  });
});

describe('sanitizeSchoolScores', () => {
  it('keeps valid scores and drops everything else', () => {
    const clean = sanitizeSchoolScores({
      psle: 'al3',
      s1: { t1: '72', t2: null, t3: 65.44, eoy: 101 },
      s2: { t1: -1, eoy: 'abc' },
      s3: 'nope',
      s9: { t1: 50 },
      extra: 'ignored',
    });
    expect(clean).toEqual({ psle: 'AL3', s1: { t1: 72, t3: 65.4 } });
    expect(countSchoolScores(clean)).toBe(3);
  });

  it('returns an empty object for junk input', () => {
    expect(sanitizeSchoolScores(null)).toEqual({});
    expect(sanitizeSchoolScores('x')).toEqual({});
    expect(sanitizeSchoolScores([1, 2])).toEqual({});
    expect(sanitizeSchoolScores({ psle: 'AL9' })).toEqual({});
  });
});

describe('schoolSignal', () => {
  it('is null with no scores', () => {
    expect(schoolSignal({})).toBeNull();
  });

  it('weights later years and end-of-year papers more', () => {
    const early = schoolSignal({ s1: { t1: 40 }, s4: { eoy: 80 } })!;
    expect(early.mark).toBeGreaterThan(70);
    const flat = schoolSignal({ s3: { t1: 60, t2: 60, eoy: 60 } })!;
    expect(flat.mark).toBeCloseTo(60, 5);
  });

  it('treats a PSLE band alone as weaker evidence than term results', () => {
    const psleOnly = schoolSignal({ psle: 'AL2' })!;
    const withTerms = schoolSignal({ psle: 'AL2', s4: { eoy: 60 } })!;
    expect(psleOnly.mark).toBe(87);
    expect(psleOnly.strength).toBeLessThan(withTerms.strength);
    expect(withTerms.mark).toBeLessThan(65);
  });
});

describe('practiceSignal', () => {
  it('is plain accuracy when difficulty and recency are equal', () => {
    expect(practiceSignal([])).toBeNull();
    expect(practiceSignal(attempts('11111'))).toBeCloseTo(100, 5);
    expect(practiceSignal(attempts('00000'))).toBeCloseTo(0, 5);
  });

  it('counts hard questions for more than easy ones', () => {
    const hardRight: PracticeAttempt[] = [
      { isCorrect: true, difficulty: 'Hard', createdAt: '2026-01-01T00:00:00Z' },
      { isCorrect: false, difficulty: 'Easy', createdAt: '2026-01-01T00:00:00Z' },
    ];
    const easyRight: PracticeAttempt[] = [
      { isCorrect: false, difficulty: 'Hard', createdAt: '2026-01-01T00:00:00Z' },
      { isCorrect: true, difficulty: 'Easy', createdAt: '2026-01-01T00:00:00Z' },
    ];
    expect(practiceSignal(hardRight)!).toBeGreaterThan(practiceSignal(easyRight)!);
  });

  it('counts recent attempts for more than old ones', () => {
    const improving = practiceSignal(attempts('0'.repeat(40) + '1'.repeat(40)))!;
    const declining = practiceSignal(attempts('1'.repeat(40) + '0'.repeat(40)))!;
    expect(improving).toBeGreaterThan(50);
    expect(declining).toBeLessThan(50);
  });
});

describe('predictGrade', () => {
  it('has no prediction below five attempts with no school scores', () => {
    const prediction = predictGrade(attempts('1111'));
    expect(prediction.hasData).toBe(false);
    expect(prediction.grade).toBeNull();
    expect(prediction.mark).toBeNull();
    expect(prediction.attempts).toBe(4);
    expect(prediction.history).toEqual([]);
  });

  it('predicts from five attempts, pulled towards a neutral start', () => {
    const prediction = predictGrade(attempts('11111'));
    expect(prediction.hasData).toBe(true);
    expect(prediction.basis).toBe('practice');
    expect(prediction.confidence).toBe('Low');
    // Five correct answers is not yet proof of an A1.
    expect(prediction.mark!).toBeGreaterThan(70);
    expect(prediction.mark!).toBeLessThan(90);
  });

  it('predicts from school scores alone before any practice', () => {
    const prediction = predictGrade([], { s4: { t1: 68, eoy: 68 } });
    expect(prediction.hasData).toBe(true);
    expect(prediction.basis).toBe('school');
    expect(prediction.mark).toBe(68);
    expect(prediction.grade).toBe('B3');
    expect(prediction.nextGrade).toBe('A2');
    expect(prediction.marksToNext).toBe(2);
    expect(prediction.change).toBeNull();
    expect(prediction.history).toEqual([{ attempts: 0, mark: 68 }]);
  });

  it('blends practice with school scores using n / (n + 20)', () => {
    // 20 attempts, all correct: practice 100, school 60, weight one half each.
    const prediction = predictGrade(attempts('1'.repeat(20)), { s4: { eoy: 60 } });
    expect(prediction.basis).toBe('both');
    expect(prediction.mark).toBe(80);
    expect(prediction.grade).toBe('A1');
    expect(prediction.nextGrade).toBeNull();
    expect(prediction.marksToNext).toBeNull();
    expect(prediction.bandProgress).toBe(1);
  });

  it('lets practice dominate as attempts build up', () => {
    const few = predictGrade(attempts('1'.repeat(5)), { s4: { eoy: 40 } });
    const many = predictGrade(attempts('1'.repeat(200)), { s4: { eoy: 40 } });
    expect(many.mark!).toBeGreaterThan(few.mark!);
    expect(many.mark!).toBeGreaterThan(90);
  });

  it('raises confidence with the number of attempts', () => {
    expect(predictGrade(attempts('1'.repeat(19))).confidence).toBe('Low');
    expect(predictGrade(attempts('1'.repeat(20))).confidence).toBe('Medium');
    expect(predictGrade(attempts('1'.repeat(59))).confidence).toBe('Medium');
    expect(predictGrade(attempts('1'.repeat(60))).confidence).toBe('High');
  });

  it('reports the change over the last ten attempts', () => {
    const up = predictGrade(attempts('0'.repeat(20) + '1'.repeat(10)));
    expect(up.change!).toBeGreaterThan(0);
    const down = predictGrade(attempts('1'.repeat(20) + '0'.repeat(10)));
    expect(down.change!).toBeLessThan(0);
    expect(down.previousGrade).toBe('A1');
    // Ten attempts and no school scores: nothing earlier to compare with.
    expect(predictGrade(attempts('1'.repeat(10))).change).toBeNull();
    // With school scores the first ten attempts are compared with the school estimate.
    expect(predictGrade(attempts('1'.repeat(10)), { s4: { eoy: 50 } }).change!).toBeGreaterThan(0);
  });

  it('moves when more practice is added', () => {
    const base = attempts('1010101010');
    const better = predictGrade([...base, ...attempts('1111111111').map((a, i) => ({ ...a, createdAt: new Date(Date.UTC(2026, 1, 1, 0, i)).toISOString() }))]);
    const worse = predictGrade([...base, ...attempts('0000000000').map((a, i) => ({ ...a, createdAt: new Date(Date.UTC(2026, 1, 1, 0, i)).toISOString() }))]);
    const start = predictGrade(base);
    expect(better.mark!).toBeGreaterThan(start.mark!);
    expect(worse.mark!).toBeLessThan(start.mark!);
  });

  it('orders attempts by time, whatever order they arrive in', () => {
    const ordered = attempts('0'.repeat(30) + '1'.repeat(30));
    const newestFirst = ordered.slice().reverse();
    expect(predictGrade(newestFirst)).toEqual(predictGrade(ordered));
  });

  it('builds a short history that ends at the current estimate', () => {
    const prediction = predictGrade(attempts('1'.repeat(100)));
    expect(prediction.history.length).toBeLessThanOrEqual(12);
    expect(prediction.history.length).toBeGreaterThan(2);
    expect(prediction.history[0]!.attempts).toBe(5);
    const last = prediction.history[prediction.history.length - 1]!;
    expect(last).toEqual({ attempts: 100, mark: prediction.mark });
    const counts = prediction.history.map((point) => point.attempts);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
  });

  it('keeps the estimate and the band progress inside their ranges', () => {
    for (const pattern of ['0'.repeat(50), '1'.repeat(50), '10'.repeat(25)]) {
      const prediction = predictGrade(attempts(pattern), { psle: 'AL8', s1: { t1: 0 }, s4: { eoy: 100 } });
      expect(prediction.mark!).toBeGreaterThanOrEqual(0);
      expect(prediction.mark!).toBeLessThanOrEqual(100);
      expect(prediction.bandProgress).toBeGreaterThanOrEqual(0);
      expect(prediction.bandProgress).toBeLessThanOrEqual(1);
      expect(prediction.grade).toBe(gradeForMark(prediction.mark!));
    }
  });

  it('ignores malformed school scores', () => {
    const prediction = predictGrade(attempts('111'), { s4: { eoy: 500 } } as never);
    expect(prediction.hasData).toBe(false);
    expect(prediction.schoolScoreCount).toBe(0);
  });
});
