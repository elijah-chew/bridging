import type { QuestionType } from './types.js';

const TYPE_MAP: Record<string, QuestionType> = {
  numeric: 'numeric',
  integer: 'numeric',
  fraction: 'fraction',
  decimal: 'decimal',
  percentage: 'percentage',
  ratio: 'ratio',
  expression: 'algebraic-expression',
  'algebraic-expression': 'algebraic-expression',
  equation: 'equation',
  set: 'set',
  interval: 'interval',
  coordinate: 'coordinate',
  matrix: 'matrix',
  multiple_choice: 'text-exact',
  short_text: 'text-exact',
  'text-exact': 'text-exact',
  manual_review: 'text-exact',
};

const WEAK_TYPES = new Set(['', 'open', 'open-ended', 'openended', 'unknown', 'auto']);

export function isKnownQuestionType(raw?: string): boolean {
  const key = String(raw || '').toLowerCase().trim();
  return Boolean(key && TYPE_MAP[key]);
}

export function inferQuestionTypeFromAnswer(expectedAnswer: string): QuestionType {
  const s = String(expectedAnswer || '').trim();
  if (!s) return 'numeric';

  if (/\([a-z0-9ivx]+\)/i.test(s) && /\n|\([a-z0-9ivx]+\)/i.test(s.slice(3))) {
    return 'text-exact';
  }
  if (/^\{.+\}$/.test(s)) return 'set';
  if (/^\(\s*[^,)]+,\s*[^)]+\s*\)$/.test(s)) return 'coordinate';
  if (/^x\s*[<>]=?/.test(s) || /^[\[(].*,.*[\])]$/.test(s)) return 'interval';
  if (/%/.test(s)) return 'percentage';
  if (/^-?\d+(?:\.\d+)?\s*:\s*-?\d+(?:\.\d+)?(?:\s*:\s*-?\d+(?:\.\d+)?)*$/.test(s)) {
    return 'ratio';
  }
  if (/^[A-Za-z]\s*=/.test(s) && /,\s*[A-Za-z]\s*=/.test(s)) {
    return 'equation';
  }
  if (/=/.test(s) && /[A-Za-z]/.test(s)) return 'equation';
  if (/\[\[/.test(s) || /;\s*-?\d/.test(s)) return 'matrix';

  const stripped = s
    .replace(/[£$€]/g, '')
    .replace(/\b(cm|mm|m|km|g|kg|ml|l|s|min|h)\^?[23]?\b/gi, '')
    .replace(/(-?\d+(?:\.\d+)?)\s*[xX×]\s*10\s*\^/g, '$1e')
    .trim();

  if (/[a-zA-Z]/.test(s) && (/[\^()]/.test(s) || /[a-zA-Z]\s*[+\-*/]/.test(s))) {
    return 'algebraic-expression';
  }
  if (/^yes$|^no$/i.test(s)) return 'text-exact';
  if (/^-?\d/.test(stripped) || /\//.test(stripped)) return 'numeric';
  if (s.length > 48) return 'text-exact';
  return 'text-exact';
}

export function resolveQuestionType(raw: string | undefined, expectedAnswer: string): QuestionType {
  const key = String(raw || '').toLowerCase().trim();
  if (key && !WEAK_TYPES.has(key) && TYPE_MAP[key]) {
    return TYPE_MAP[key];
  }
  return inferQuestionTypeFromAnswer(expectedAnswer);
}

export function methodForResolvedType(questionType: QuestionType, raw?: string): string {
  if (String(raw || '').toLowerCase() === 'manual_review') return 'manual_review';
  if (questionType === 'fraction' || questionType === 'percentage') return 'fraction_decimal';
  if (questionType === 'ratio') return 'ratio';
  if (questionType === 'set') return 'set';
  if (questionType === 'interval') return 'interval';
  if (questionType === 'algebraic-expression' || questionType === 'equation') {
    return 'expression_equivalence';
  }
  if (questionType === 'text-exact') return 'normalized_text';
  return 'numeric';
}
