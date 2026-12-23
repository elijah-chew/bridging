import { describe, expect, it } from 'vitest';
import {
  answerForms,
  isDiagnosticCandidate,
  isDiagnosticEligible,
  isLowerSecondaryLevel,
  promptExpressions,
  selectDiagnosticQuestions,
  type BankQuestion,
  type BankTopic,
} from '../src/diagnosticSelect.js';

const TOPICS: BankTopic[] = [
  { id: 'n1', code: 't01', category: 'Number', name: 'Numbers' },
  { id: 'n2', code: 't02', category: 'Number', name: 'Ratio' },
  { id: 'n3', code: 't03', category: 'Number', name: 'Percentages' },
  { id: 'a1', code: 't04', category: 'Algebra', name: 'Algebra' },
  { id: 'a2', code: 't06', category: 'Algebra', name: 'Equations' },
  { id: 'a3', code: 't08', category: 'Algebra', name: 'Matrices' },
  { id: 'g1', code: 't09', category: 'Geometry', name: 'Angles' },
  { id: 'g2', code: 't12', category: 'Geometry', name: 'Trigonometry' },
  { id: 's1', code: 't16', category: 'Statistics', name: 'Statistics' },
  { id: 's2', code: 't17', category: 'Statistics', name: 'Probability' },
];

function question(id: string, topicId: string, difficulty: string, extra: Partial<BankQuestion> = {}): BankQuestion {
  return {
    id,
    topic_id: topicId,
    difficulty,
    prompt: `Work out the value asked for in question ${id}.`,
    model_answer: '42',
    ...extra,
  };
}

/** A bank with plenty of every strand and difficulty. */
function bank(perCell = 4): BankQuestion[] {
  const out: BankQuestion[] = [];
  for (const topic of TOPICS) {
    for (const difficulty of ['Easy', 'Medium', 'Hard']) {
      for (let i = 0; i < perCell; i += 1) out.push(question(`${topic.id}-${difficulty}-${i}`, topic.id, difficulty));
    }
  }
  return out;
}

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const always = () => true;

function tally(chosen: BankQuestion[]) {
  const byTopic = new Map(TOPICS.map((topic) => [topic.id, topic]));
  const categories: Record<string, number> = {};
  const difficulties: Record<string, number> = {};
  const topics: Record<string, number> = {};
  for (const q of chosen) {
    const topic = byTopic.get(q.topic_id!)!;
    categories[topic.category!] = (categories[topic.category!] ?? 0) + 1;
    difficulties[q.difficulty!] = (difficulties[q.difficulty!] ?? 0) + 1;
    topics[topic.code!] = (topics[topic.code!] ?? 0) + 1;
  }
  return { categories, difficulties, topics };
}

describe('answerForms', () => {
  it('classifies short answers and lists how a student might type them', () => {
    expect(answerForms('$250')).toMatchObject({ kind: 'number' });
    expect(answerForms('$250')!.forms).toEqual(expect.arrayContaining(['$250', '250']));
    expect(answerForms('2.5%')!.forms).toEqual(expect.arrayContaining(['2.5%', '2.5']));
    expect(answerForms('$18,000')!.forms).toContain('18000');
    expect(answerForms('4250 cm³')!.forms).toEqual(expect.arrayContaining(['4250', '4250 cm^3', '4250cm^3']));
    expect(answerForms('3/4')).toMatchObject({ kind: 'fraction' });
    expect(answerForms('3/4')!.forms).toContain('0.75');
    expect(answerForms('14/9')!.forms).not.toContain('1.5556');
    expect(answerForms('7.36 × 10⁻⁴')).toMatchObject({ kind: 'standard-form' });
    expect(answerForms('7.36 × 10⁻⁴')!.forms).toContain('7.36 x 10^-4');
    expect(answerForms('2^3 × 3 × 5 × 7')).toMatchObject({ kind: 'prime-product' });
    expect(answerForms('{2, 3, 5}')).toMatchObject({ kind: 'set' });
    expect(answerForms('(0, 2)')).toMatchObject({ kind: 'coordinate' });
    expect(answerForms('x >= -8')).toMatchObject({ kind: 'inequality' });
    expect(answerForms('x ≥ -8')!.forms).toContain('x >= -8');
    expect(answerForms('x = -64/19')).toMatchObject({ kind: 'equation' });
    expect(answerForms('x = -64/19')!.forms).toContain('-64/19');
    expect(answerForms('2a^3b')).toMatchObject({ kind: 'expression' });
    expect(answerForms('3ab⁶')!.forms).toContain('3ab^6');
  });

  it('turns down answers that need words, several parts or a judgement', () => {
    for (const answer of [
      '',
      'Yes',
      'Perfect squares',
      'x = 5 or x = -1',
      'x = -2, y = 3',
      '15 and 35',
      '(a) 0.877\n(b) x = 4',
      'The number of sides is not a whole number.',
      '0.8% increase',
      'a = 69, b = 60, c = 51',
      'x'.repeat(60),
    ]) {
      expect(answerForms(answer)).toBeNull();
    }
  });
});

describe('isDiagnosticCandidate', () => {
  it('accepts a plain single-answer question', () => {
    expect(isDiagnosticCandidate(question('q', 'n1', 'Easy'))).toBe(true);
  });

  it('rejects diagrams, multi-part questions, explanations and unknown difficulty', () => {
    const rejected: Partial<BankQuestion>[] = [
      { diagram_path: '/diagrams/a.svg' },
      { metadata: { diagram_required: true } },
      { prompt: '(a) Find the first value. (b) Find the second value.' },
      { prompt: 'Explain why the polygon cannot exist in this case.' },
      { prompt: 'Show that the expression is a multiple of 12.' },
      { prompt: 'The diagram shows a circle. Find the missing angle.' },
      { prompt: 'Calculate PQ for the matrix given in the question.' },
      { prompt: 'Find one possible value of p for this number.' },
      { prompt: 'Too short' },
      { prompt: 'Find the value. ' + 'word '.repeat(90) },
      { difficulty: 'Unknown' },
      { model_answer: 'Because the two events overlap.' },
    ];
    for (const extra of rejected) {
      expect(isDiagnosticCandidate(question('q', 'n1', 'Easy', extra))).toBe(false);
    }
  });
});

describe('promptExpressions', () => {
  it('pulls out the working a student could copy back', () => {
    expect(promptExpressions('Factorise completely: x^2 - 9x + 20.')).toContain('x^2 - 9x + 20');
    expect(promptExpressions('Express 840 as a product of prime factors.')).toContain('840');
    expect(promptExpressions('Simplify 6a^5b^2 ÷ 3a^2b.')).toEqual(expect.arrayContaining(['6a^5b^2 ÷ 3a^2b', '6a^5b^2 / 3a^2b']));
    expect(promptExpressions('The population is 5906000 in 2026. Express this number in standard form.')).toContain('5906000');
    expect(promptExpressions('How many students are in the class?')).toEqual([]);
  });
});

describe('isDiagnosticEligible with the real marker', () => {
  it('passes a question the marker judges fairly', () => {
    expect(isDiagnosticEligible(question('fair-1', 'n1', 'Easy', { prompt: 'How many odd integers are there from 1 to 49?', model_answer: '25' }))).toBe(true);
    expect(
      isDiagnosticEligible(
        question('fair-2', 'a1', 'Easy', {
          prompt: 'Write an expression in terms of n for the nth term of the sequence 78, 69, 60, 51, ...',
          model_answer: '87 - 9n',
        }),
      ),
    ).toBe(true);
  });

  it('fails a question where copying the prompt earns the mark', () => {
    expect(
      isDiagnosticEligible(question('copy-1', 'a1', 'Easy', { prompt: 'Factorise completely: x^2 - 9x + 20.', model_answer: '(x - 4)(x - 5)' })),
    ).toBe(false);
    expect(
      isDiagnosticEligible(question('copy-2', 'n1', 'Easy', { prompt: 'Express 840 as a product of prime factors.', model_answer: '2^3 × 3 × 5 × 7' })),
    ).toBe(false);
  });

  it('fails a question where a natural way of typing the answer is rejected', () => {
    expect(
      isDiagnosticEligible(
        question('unit-1', 'n2', 'Easy', {
          prompt: 'A car uses fuel steadily. Find its fuel consumption in litres per kilometre.',
          model_answer: '12.2 litres per kilometre',
        }),
      ),
    ).toBe(false);
  });
});

describe('isLowerSecondaryLevel', () => {
  it('recognises Secondary 1 and 2 only', () => {
    expect(isLowerSecondaryLevel('Sec 1')).toBe(true);
    expect(isLowerSecondaryLevel('Secondary 2')).toBe(true);
    expect(isLowerSecondaryLevel('sec 2')).toBe(true);
    expect(isLowerSecondaryLevel('Sec 3')).toBe(false);
    expect(isLowerSecondaryLevel('Sec 4')).toBe(false);
    expect(isLowerSecondaryLevel('Sec 5')).toBe(false);
    expect(isLowerSecondaryLevel('')).toBe(false);
    expect(isLowerSecondaryLevel(null)).toBe(false);
  });
});

describe('selectDiagnosticQuestions', () => {
  it('returns ten distinct questions spread over strands and difficulty', () => {
    for (let seed = 1; seed <= 25; seed += 1) {
      const chosen = selectDiagnosticQuestions({ questions: bank(), topics: TOPICS, rng: seeded(seed), isFair: always });
      expect(chosen).toHaveLength(10);
      expect(new Set(chosen.map((q) => q.id)).size).toBe(10);
      const { categories, difficulties, topics } = tally(chosen);
      expect(categories).toEqual({ Number: 3, Algebra: 3, Geometry: 2, Statistics: 2 });
      expect(difficulties).toEqual({ Easy: 4, Medium: 4, Hard: 2 });
      expect(Math.max(...Object.values(topics))).toBeLessThanOrEqual(2);
    }
  });

  it('orders the test from easy to hard', () => {
    const chosen = selectDiagnosticQuestions({ questions: bank(), topics: TOPICS, rng: seeded(7), isFair: always });
    const rank: Record<string, number> = { Easy: 0, Medium: 1, Hard: 2 };
    const ranks = chosen.map((q) => rank[q.difficulty!]!);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it('avoids questions the student has already attempted', () => {
    const questions = bank();
    const attempted = questions.filter((_, index) => index % 2 === 0).map((q) => q.id);
    const chosen = selectDiagnosticQuestions({ questions, topics: TOPICS, attemptedIds: attempted, rng: seeded(3), isFair: always });
    expect(chosen).toHaveLength(10);
    expect(chosen.some((q) => attempted.includes(q.id))).toBe(false);
  });

  it('falls back to attempted questions rather than coming up short', () => {
    const questions = bank();
    const chosen = selectDiagnosticQuestions({
      questions,
      topics: TOPICS,
      attemptedIds: questions.map((q) => q.id),
      rng: seeded(4),
      isFair: always,
    });
    expect(chosen).toHaveLength(10);
    expect(tally(chosen).categories).toEqual({ Number: 3, Algebra: 3, Geometry: 2, Statistics: 2 });
  });

  it('keeps Secondary 1 and 2 students on lower-secondary topics', () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const chosen = selectDiagnosticQuestions({ questions: bank(), topics: TOPICS, level: 'Sec 2', rng: seeded(seed), isFair: always });
      expect(chosen).toHaveLength(10);
      const { topics } = tally(chosen);
      expect(topics.t08).toBeUndefined();
      expect(topics.t12).toBeUndefined();
    }
    const upper = new Set<string>();
    for (let seed = 1; seed <= 30; seed += 1) {
      const chosen = selectDiagnosticQuestions({ questions: bank(), topics: TOPICS, level: 'Sec 4', rng: seeded(seed), isFair: always });
      for (const code of Object.keys(tally(chosen).topics)) upper.add(code);
    }
    expect(upper.has('t08') || upper.has('t12')).toBe(true);
  });

  it('relaxes difficulty before strand when hard questions are missing', () => {
    const questions = bank().filter((q) => q.difficulty !== 'Hard');
    const chosen = selectDiagnosticQuestions({ questions, topics: TOPICS, rng: seeded(5), isFair: always });
    expect(chosen).toHaveLength(10);
    const { categories, difficulties } = tally(chosen);
    expect(categories).toEqual({ Number: 3, Algebra: 3, Geometry: 2, Statistics: 2 });
    expect(difficulties.Hard).toBeUndefined();
  });

  it('borrows from other strands when one strand is empty', () => {
    const questions = bank().filter((q) => !q.topic_id!.startsWith('g'));
    const chosen = selectDiagnosticQuestions({ questions, topics: TOPICS, rng: seeded(6), isFair: always });
    expect(chosen).toHaveLength(10);
    expect(tally(chosen).categories.Geometry).toBeUndefined();
  });

  it('returns what it can from a small bank', () => {
    const questions = [question('a', 'n1', 'Easy'), question('b', 'a1', 'Medium'), question('c', 'g1', 'Hard')];
    const chosen = selectDiagnosticQuestions({ questions, topics: TOPICS, rng: seeded(8), isFair: always });
    expect(chosen.map((q) => q.id).sort()).toEqual(['a', 'b', 'c']);
  });

  it('never repeats a prompt and skips unsuitable or unfair questions', () => {
    const questions = [
      ...bank(),
      question('dup-1', 'n1', 'Easy', { prompt: 'Work out the value asked for in question n1-Easy-0.' }),
      question('diagram', 'g1', 'Easy', { diagram_path: '/d.svg' }),
      question('no-topic', 'missing', 'Easy'),
      question('unfair', 'n1', 'Easy', { prompt: 'This one the marker cannot judge fairly at all.' }),
    ];
    for (let seed = 1; seed <= 20; seed += 1) {
      const chosen = selectDiagnosticQuestions({
        questions,
        topics: TOPICS,
        rng: seeded(seed),
        isFair: (q) => q.id !== 'unfair',
      });
      const ids = chosen.map((q) => q.id);
      expect(ids).not.toContain('diagram');
      expect(ids).not.toContain('no-topic');
      expect(ids).not.toContain('unfair');
      expect(new Set(chosen.map((q) => q.prompt)).size).toBe(chosen.length);
      expect(chosen).toHaveLength(10);
    }
  });
});
