import type { ValidationContext } from '../types.js';
import { normalizeTextExact } from '../normalizers/text.js';
import { textAnswersCloseEnough } from '../utils/answer-variants.js';

export function validateTextExact(ctx: ValidationContext): boolean {
  const { studentAnswer, canonicalAnswer } = ctx;
  if (normalizeTextExact(studentAnswer) === normalizeTextExact(canonicalAnswer)) {
    return true;
  }
  return textAnswersCloseEnough(studentAnswer, canonicalAnswer);
}
