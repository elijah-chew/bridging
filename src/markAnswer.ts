import type {
  MarkAnswerInput,
  MarkAnswerResult,
  QuestionType,
  ValidationContext,
} from './types.js';
import { resolveConstraints } from './utils/form-check.js';
import { runValidator } from './validators/registry.js';
import { stripOuterDelimiters, normalizeBasicText } from './normalizers/text.js';
import { evidentInAnswer } from './utils/containment.js';
import {
  assignmentAnswersEqual,
  expandAnswerVariants,
  multiPartAnswersEqual,
} from './utils/answer-variants.js';

function toVerdict(isCorrect: boolean): MarkAnswerResult {
  return {
    isCorrect,
    verdict: isCorrect ? 'Correct' : 'Wrong',
  };
}

function buildContext(
  input: MarkAnswerInput,
  studentAnswer: string,
  canonicalAnswer: string
): ValidationContext {
  return {
    questionType: input.questionType,
    studentAnswer: stripOuterDelimiters(normalizeBasicText(studentAnswer)),
    canonicalAnswer: stripOuterDelimiters(normalizeBasicText(canonicalAnswer)),
    constraints: resolveConstraints(input.answerConstraints),
  };
}

const FALLBACK_TYPES: QuestionType[] = [
  'numeric',
  'fraction',
  'algebraic-expression',
  'equation',
  'coordinate',
  'ratio',
  'percentage',
  'text-exact',
];

function looksNumeric(value: string): boolean {
  const s = normalizeBasicText(value)
    .replace(/[£$€]/g, '')
    .replace(/\s*(cm\^?[23]?|mm\^?[23]?|km\^?[23]?|m\^?[23]?|kg|g|ml|l|s|min|h)\s*$/i, '')
    .trim();
  return /^-?\d+(?:\.\d+)?(?:\s*\/\s*-?\d+(?:\.\d+)?)?(?:\s*[eE*]\s*10\^?\s*-?\d+)?$/.test(s)
    || /^-?\d+(?:\.\d+)?\*10\^-?\d+$/.test(s.replace(/\s+/g, ''));
}

function looksAlgebraic(value: string): boolean {
  const s = normalizeBasicText(value);
  if (s.split(/\s+/).length > 8) return false;
  return /[a-zA-Z]/.test(s) && /[\^+\-*/=()]/.test(s);
}

function canUseFallback(type: QuestionType, student: string, canonical: string): boolean {
  if (type === 'numeric' || type === 'fraction') {
    return looksNumeric(student) && looksNumeric(canonical);
  }
  if (type === 'algebraic-expression' || type === 'equation') {
    return looksAlgebraic(student) && looksAlgebraic(canonical);
  }
  if (type === 'percentage') {
    return /%|percent/i.test(student) || /%|percent/i.test(canonical);
  }
  if (type === 'ratio') {
    return student.includes(':') && canonical.includes(':');
  }
  if (type === 'coordinate') {
    return /^\s*[(\[]/.test(student) && /^\s*[(\[]/.test(canonical);
  }
  return type === 'text-exact';
}

function evaluatePair(input: MarkAnswerInput, student: string, canonical: string): boolean {
  const ctx = buildContext(input, student, canonical);

  if (input.customValidator) {
    const custom = input.customValidator(
      ctx.studentAnswer,
      ctx.canonicalAnswer,
      ctx.constraints
    );
    if (custom !== null) return custom;
  }

  if (runValidator(ctx)) return true;

  const constraints = resolveConstraints(input.answerConstraints);
  if (constraints.requireExactForm || constraints.requiredForm) return false;

  if (assignmentAnswersEqual(student, canonical)) return true;
  if (multiPartAnswersEqual(student, canonical)) return true;

  for (const fallbackType of FALLBACK_TYPES) {
    if (fallbackType === ctx.questionType) continue;
    if (!canUseFallback(fallbackType, student, canonical)) continue;
    if (runValidator({ ...ctx, questionType: fallbackType })) return true;
  }

  return false;
}

/**
 * Deterministic binary math answer marker.
 * Student-facing output is strictly Correct / Wrong only.
 */
export function markAnswer(input: MarkAnswerInput): MarkAnswerResult {
  const student = input.studentAnswer ?? '';
  const canonical = input.canonicalAnswer ?? '';

  if (student.trim() === '' || canonical.trim() === '') {
    return toVerdict(false);
  }

  const accepted = expandAnswerVariants(canonical, input.acceptedAnswers || []);

  if (evaluatePair(input, student, canonical)) {
    return toVerdict(true);
  }

  for (const alt of accepted) {
    if (alt !== canonical && evaluatePair(input, student, alt)) {
      return toVerdict(true);
    }
  }

  const constraints = resolveConstraints(input.answerConstraints);
  if (!constraints.requireExactForm && !constraints.requiredForm) {
    if (evidentInAnswer(student, canonical)) {
      return toVerdict(true);
    }
    for (const alt of accepted) {
      if (alt.trim() && evidentInAnswer(student, alt)) {
        return toVerdict(true);
      }
    }
  }

  return toVerdict(false);
}

export { markAnswer as default };
