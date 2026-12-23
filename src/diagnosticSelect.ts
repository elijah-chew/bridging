import { markQuestion, type MarkableQuestion } from './markQuestion.js';

/**
 * Picks the ten questions for the diagnostic test.
 *
 * A diagnostic score feeds the predicted grade, so a question only qualifies when
 * the marker can judge a typed answer fairly: a short single answer, no diagram,
 * every natural way of typing the right answer is accepted, and copying the
 * question back is not.
 */

export interface BankQuestion extends MarkableQuestion {
  id: string;
  topic_id?: string | null;
  prompt: string;
  explanation?: string | null;
  difficulty?: string | null;
  diagram_path?: string | null;
  created_at?: string | null;
}

export interface BankTopic {
  id: string;
  code?: string | null;
  name?: string | null;
  category?: string | null;
}

export type AnswerKind =
  | 'number'
  | 'fraction'
  | 'standard-form'
  | 'prime-product'
  | 'set'
  | 'coordinate'
  | 'inequality'
  | 'equation'
  | 'expression';

export const DIAGNOSTIC_LENGTH = 10;
export const CATEGORY_QUOTA: Record<string, number> = { Number: 3, Algebra: 3, Geometry: 2, Statistics: 2 };
export const DIFFICULTY_QUOTA: Record<string, number> = { Easy: 4, Medium: 4, Hard: 2 };
/** Topics met by the end of Secondary 2. */
export const LOWER_SECONDARY_CODES = new Set(['t01', 't02', 't03', 't04', 't05', 't06', 't09', 't10', 't13', 't16', 't17']);

const MAX_PER_TOPIC = 2;
const MAX_PROMPT_LENGTH = 340;
const MAX_ANSWER_LENGTH = 40;
const DIFFICULTY_ORDER: Record<string, number> = { Easy: 0, Medium: 1, Hard: 2 };

const SUPERSCRIPTS: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-',
};
const SUPERSCRIPT_RUN = /[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g;

function asciiPowers(value: string): string {
  return value.replace(SUPERSCRIPT_RUN, (run) => '^' + run.split('').map((c) => SUPERSCRIPTS[c]).join(''));
}

function compact(value: string): string {
  return value.replace(/\s+/g, '');
}

const UNIT = '[A-Za-z°][A-Za-z ]{0,28}?(?:\\s?\\^?[23]|[²³])?';
const NUMBER_RE = new RegExp(`^(S\\$|[£$¥€])?\\s*(-?\\d[\\d,]*(?:\\.\\d+)?)(?:\\s*(%)|\\s+(${UNIT}))?$`);
const STANDARD_FORM_RE = new RegExp(
  `^(-?\\d+(?:\\.\\d+)?)\\s*[x×*]\\s*10\\s*(?:\\^\\s*\\(?(-?\\d+)\\)?|([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+))(?:\\s+(${UNIT}))?$`,
);
const PRIME_POWER = '\\d+(?:\\^\\d+|[²³⁴⁵⁶⁷⁸⁹])?';
const PRIME_PRODUCT_RE = new RegExp(`^${PRIME_POWER}(?:\\s*[x×*]\\s*${PRIME_POWER})+$`);
const FRACTION_RE = /^(-?\d+)\s*\/\s*(\d+)$/;
const SET_RE = /^\{([^{}]+)\}$/;
const COORDINATE_RE = /^\(\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*\)$/;
const BOUND = '-?\\d+(?:\\.\\d+)?(?:\\/\\d+)?';
const INEQUALITY_RE = new RegExp(
  `^(?:[a-z]\\s*(?:>=|<=|>|<|≥|≤)\\s*${BOUND}|${BOUND}\\s*(?:<=|<|≤)\\s*[a-z]\\s*(?:<=|<|≤)\\s*${BOUND})$`,
);
const EQUATION_RE = /^([A-Za-z])\s*=\s*([^=]+)$/;

/** True when the text is symbols and short variable names rather than words. */
function isSymbolic(value: string): boolean {
  if (!value || /[=,;:?!]/.test(value) || /\b(?:and|or|to)\b/i.test(value)) return false;
  const letters = value.replace(/sqrt/gi, '').match(/[A-Za-z]+/g) || [];
  if (letters.some((run) => run.length > 3)) return false;
  return !/[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(value.replace(/sqrt/gi, ''));
}

/**
 * Classifies a model answer and lists the ways a student would naturally type it.
 * Returns null for answers that need words, several parts or a judgement call.
 */
export function answerForms(modelAnswer: string): { kind: AnswerKind; forms: string[] } | null {
  const answer = String(modelAnswer ?? '').trim();
  if (!answer || answer.length > MAX_ANSWER_LENGTH || /\n/.test(answer)) return null;
  if (/\((?:[a-d]|i{1,3}|iv)\)/i.test(answer)) return null;

  const forms = new Set<string>([answer, compact(answer)]);
  const done = (kind: AnswerKind) => ({ kind, forms: [...forms].filter(Boolean) });

  const standard = STANDARD_FORM_RE.exec(answer);
  if (standard) {
    const mantissa = standard[1]!;
    const exponent = standard[2] ?? asciiPowers(standard[3]!).slice(1);
    forms.add(`${mantissa} x 10^${exponent}`);
    forms.add(`${mantissa} × 10^${exponent}`);
    forms.add(`${mantissa}*10^${exponent}`);
    forms.add(`${mantissa}x10^${exponent}`);
    return done('standard-form');
  }

  if (PRIME_PRODUCT_RE.test(answer)) {
    const spaced = asciiPowers(answer).replace(/\s*[x×*]\s*/g, ' x ');
    forms.add(spaced);
    forms.add(spaced.replace(/ x /g, ' × '));
    forms.add(spaced.replace(/ x /g, '*'));
    forms.add(spaced.replace(/ x /g, 'x'));
    return done('prime-product');
  }

  const number = NUMBER_RE.exec(answer);
  if (number) {
    const [, currency, digits, percent, unit] = number;
    const bare = digits!.replace(/,/g, '');
    const trimmed = String(Number(bare));
    forms.add(bare);
    if (Number.isFinite(Number(bare)) && trimmed !== bare) forms.add(trimmed);
    if (currency) forms.add(currency + bare);
    if (percent) forms.add(bare + '%');
    if (unit) {
      forms.add(`${bare} ${asciiPowers(unit)}`);
      forms.add(bare + compact(asciiPowers(unit)));
    }
    return done('number');
  }

  const fraction = FRACTION_RE.exec(answer);
  if (fraction) {
    const value = Number(fraction[1]) / Number(fraction[2]);
    if (Number.isFinite(value)) {
      const decimal = String(Number(value.toFixed(4)));
      if (Math.abs(Number(decimal) - value) < 1e-12) forms.add(decimal);
    }
    return done('fraction');
  }

  const set = SET_RE.exec(answer);
  if (set) {
    const items = set[1]!.split(',').map((item) => item.trim());
    forms.add(`{${items.slice().reverse().join(', ')}}`);
    forms.add(`{${items.join(',')}}`);
    return done('set');
  }

  if (COORDINATE_RE.test(answer)) return done('coordinate');

  if (INEQUALITY_RE.test(answer)) {
    const ascii = answer.replace(/≥/g, '>=').replace(/≤/g, '<=');
    forms.add(ascii);
    forms.add(compact(ascii));
    forms.add(ascii.replace(/>=/g, '≥').replace(/<=/g, '≤'));
    return done('inequality');
  }

  const equation = EQUATION_RE.exec(answer);
  if (equation) {
    const body = equation[2]!.trim();
    if (!isSymbolic(body)) return null;
    forms.add(asciiPowers(answer));
    forms.add(compact(asciiPowers(answer)));
    forms.add(asciiPowers(body));
    forms.add(compact(asciiPowers(body)));
    return done('equation');
  }

  if (!isSymbolic(answer) || !/[A-Za-z]/.test(answer)) return null;
  // A bare word such as "Yes" is a guess, not working.
  if (!/[\d^+\-*/()⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(answer) && answer.length > 2) return null;
  forms.add(asciiPowers(answer));
  forms.add(compact(asciiPowers(answer)));
  return done('expression');
}

const UNSUITABLE_PROMPT =
  /\[\[|\\(?:frac|dfrac|sqrt)|shown below|the figure|the diagram|stem-and-leaf|matri(?:x|ces)|\b(?:explain|show that|describe|suggest|prove|justify|give a reason|show your working|is it possible|determine whether|decide whether|state whether|(?:one|two) (?:of the )?possible)\b/i;

function needsDiagram(question: BankQuestion): boolean {
  const meta = (question.metadata as Record<string, unknown> | null) || {};
  return Boolean(question.diagram_path) || meta.diagram_required === true;
}

function isMultipart(prompt: string): boolean {
  return /\(a\)[\s\S]*\(b\)/i.test(prompt) || /\(i\)[\s\S]*\(ii\)/i.test(prompt);
}

/** Checks that need only the question text: no marking involved. */
export function isDiagnosticCandidate(question: BankQuestion): boolean {
  const prompt = String(question.prompt ?? '').trim();
  if (!question.id || prompt.length < 12 || prompt.length > MAX_PROMPT_LENGTH) return false;
  if (needsDiagram(question) || isMultipart(prompt) || UNSUITABLE_PROMPT.test(prompt)) return false;
  if (!(String(question.difficulty ?? '') in DIFFICULTY_ORDER)) return false;
  return answerForms(question.model_answer) !== null;
}

/**
 * Pulls the bits of working out of a prompt ("x^2 - 9x + 20" from "Factorise x^2 - 9x + 20.")
 * so we can check that copying the question back does not earn the mark.
 */
export function promptExpressions(prompt: string): string[] {
  const tokens = String(prompt ?? '').split(/\s+/).filter(Boolean);
  const isMathy = (token: string) => !/[A-Za-z]{3,}/.test(token.replace(/sqrt/gi, ''));
  const hasSubstance = (token: string) => /[\d^()=+\-−×÷*/<>≤≥²³⁴⁵⁶⁷⁸⁹]/.test(token);
  const out = new Set<string>();
  const add = (raw: string) => {
    const text = raw.replace(/[.,;:?!]+$/, '').replace(/^[,;:]+/, '').trim();
    if (!text || !/\d/.test(text)) return;
    out.add(text);
    if (/[÷−]/.test(text)) out.add(text.replace(/÷/g, '/').replace(/−/g, '-'));
  };
  let run: string[] = [];
  const flush = () => {
    while (run.length && !hasSubstance(run[0]!)) run.shift();
    while (run.length && !hasSubstance(run[run.length - 1]!)) run.pop();
    add(run.join(' '));
    run = [];
  };
  for (const token of tokens) {
    if (isMathy(token)) {
      run.push(token);
      // A value given in the question ("Express 5906000 in standard form") on its own.
      add(token);
    } else flush();
  }
  flush();
  return [...out];
}

/** Answers that are certainly wrong, used to confirm the marker is not waving everything through. */
function wrongAnswers(kind: AnswerKind, forms: string[]): string[] {
  const wrong = ['98765.4321'];
  if (kind === 'number') {
    const value = forms.map(Number).find((n) => Number.isFinite(n));
    if (value !== undefined) {
      wrong.push(String(value + 1));
      if (value !== 0) wrong.push(String(value * 10));
    }
  }
  return wrong;
}

const fairnessCache = new Map<string, boolean>();

/**
 * Runs the marker over a candidate: every natural form of the right answer must
 * pass, a wrong answer must fail, and the question copied back must fail.
 */
export function isFairlyMarkable(question: BankQuestion): boolean {
  const key = `${question.id}|${question.model_answer}|${question.prompt}`;
  const cached = fairnessCache.get(key);
  if (cached !== undefined) return cached;

  let fair = false;
  try {
    const parsed = answerForms(question.model_answer);
    if (parsed) {
      const passes = (answer: string) => markQuestion(question, answer).isCorrect === true;
      fair =
        parsed.forms.every(passes) &&
        !wrongAnswers(parsed.kind, parsed.forms).some(passes) &&
        !promptExpressions(question.prompt).some(passes);
    }
  } catch {
    fair = false;
  }
  fairnessCache.set(key, fair);
  return fair;
}

export function isDiagnosticEligible(question: BankQuestion): boolean {
  return isDiagnosticCandidate(question) && isFairlyMarkable(question);
}

export function isLowerSecondaryLevel(level?: string | null): boolean {
  return /\b(?:sec(?:ondary)?\.?\s*)?[12]\b/i.test(String(level ?? '')) && !/[34]/.test(String(level ?? ''));
}

function promptKey(prompt: string): string {
  return String(prompt ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

interface Candidate {
  question: BankQuestion;
  category: string;
  topicKey: string;
  difficulty: string;
  attempted: boolean;
  levelOk: boolean;
  order: number;
}

export interface SelectOptions {
  questions: BankQuestion[];
  topics: BankTopic[];
  attemptedIds?: Iterable<string>;
  level?: string | null;
  count?: number;
  rng?: () => number;
  /** Overrides the text-only screening. */
  isCandidate?: (question: BankQuestion) => boolean;
  /** Overrides the marker check, which is the slow part and so runs only on questions about to be picked. */
  isFair?: (question: BankQuestion) => boolean;
}

/**
 * Chooses the diagnostic set: a spread over the four strands, roughly four easy,
 * four medium and two hard, unseen questions first, and topics the student has met.
 * Each rule is relaxed only when the bank cannot satisfy it.
 */
export function selectDiagnosticQuestions(options: SelectOptions): BankQuestion[] {
  const count = options.count ?? DIAGNOSTIC_LENGTH;
  const rng = options.rng ?? Math.random;
  const isCandidate = options.isCandidate ?? isDiagnosticCandidate;
  const isFair = options.isFair ?? isFairlyMarkable;
  const attempted = new Set(options.attemptedIds ?? []);
  const topicById = new Map(options.topics.map((topic) => [topic.id, topic]));
  const lowerSecondary = isLowerSecondaryLevel(options.level);

  const seenPrompts = new Set<string>();
  const pool: Candidate[] = [];
  const ordered = options.questions
    .slice()
    .sort((a, b) => String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')));
  for (const question of ordered) {
    const topic = question.topic_id ? topicById.get(question.topic_id) : undefined;
    const category = String(topic?.category ?? '');
    if (!(category in CATEGORY_QUOTA)) continue;
    const key = promptKey(question.prompt);
    if (seenPrompts.has(key) || !isCandidate(question)) continue;
    seenPrompts.add(key);
    pool.push({
      question,
      category,
      topicKey: String(topic?.code ?? topic?.id ?? ''),
      difficulty: String(question.difficulty ?? ''),
      attempted: attempted.has(question.id),
      levelOk: !lowerSecondary || LOWER_SECONDARY_CODES.has(String(topic?.code ?? '')),
      order: rng(),
    });
  }
  pool.sort((a, b) => a.order - b.order);

  const picked: Candidate[] = [];
  const categoryLeft: Record<string, number> = { ...CATEGORY_QUOTA };
  const difficultyLeft: Record<string, number> = { ...DIFFICULTY_QUOTA };
  const topicUse = new Map<string, number>();
  const scale = count / DIAGNOSTIC_LENGTH;
  if (scale !== 1) {
    for (const key of Object.keys(categoryLeft)) categoryLeft[key] = Math.ceil(categoryLeft[key]! * scale);
    for (const key of Object.keys(difficultyLeft)) difficultyLeft[key] = Math.ceil(difficultyLeft[key]! * scale);
  }

  const take = (candidate: Candidate) => {
    picked.push(candidate);
    pool.splice(pool.indexOf(candidate), 1);
    categoryLeft[candidate.category] = (categoryLeft[candidate.category] ?? 0) - 1;
    difficultyLeft[candidate.difficulty] = (difficultyLeft[candidate.difficulty] ?? 0) - 1;
    topicUse.set(candidate.topicKey, (topicUse.get(candidate.topicKey) ?? 0) + 1);
  };

  const fill = (allow: (candidate: Candidate) => boolean) => {
    while (picked.length < count) {
      const next = pool.find(allow);
      if (!next) return;
      if (isFair(next.question)) take(next);
      else pool.splice(pool.indexOf(next), 1);
    }
  };

  const inCategory = (c: Candidate) => (categoryLeft[c.category] ?? 0) > 0;
  const inDifficulty = (c: Candidate) => (difficultyLeft[c.difficulty] ?? 0) > 0;
  const topicFree = (c: Candidate) => (topicUse.get(c.topicKey) ?? 0) < MAX_PER_TOPIC;

  for (const levelOnly of [true, false]) {
    const level = (c: Candidate) => !levelOnly || c.levelOk;
    for (const freshOnly of [true, false]) {
      const fresh = (c: Candidate) => !freshOnly || !c.attempted;
      // Hard questions are the scarcest, so they get first pick of the category slots.
      for (const difficulty of ['Hard', 'Medium', 'Easy']) {
        fill((c) => level(c) && fresh(c) && c.difficulty === difficulty && inDifficulty(c) && inCategory(c) && topicFree(c));
      }
      fill((c) => level(c) && fresh(c) && inCategory(c) && topicFree(c));
      fill((c) => level(c) && fresh(c) && inCategory(c));
    }
    fill((c) => level(c) && !c.attempted && topicFree(c));
    fill((c) => level(c));
  }

  return picked
    .map((candidate, index) => ({ candidate, index }))
    .sort(
      (a, b) =>
        (DIFFICULTY_ORDER[a.candidate.difficulty] ?? 1) - (DIFFICULTY_ORDER[b.candidate.difficulty] ?? 1) || a.index - b.index,
    )
    .map(({ candidate }) => candidate.question);
}
