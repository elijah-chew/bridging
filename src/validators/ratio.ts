import type { ValidationContext } from '../types.js';
import { normalizeRatio } from '../normalizers/text.js';
import { parseRational, rationalsEqual } from '../parsers/rational.js';

function parseRatio(input: string): [string, string] | null {
  const s = normalizeRatio(input);
  const parts = s.split(':');
  if (parts.length !== 2) return null;
  return [parts[0]!.trim(), parts[1]!.trim()];
}

export function validateRatio(ctx: ValidationContext): boolean {
  const { studentAnswer, canonicalAnswer, constraints } = ctx;
  const studentParts = parseRatio(studentAnswer);
  const canonicalParts = parseRatio(canonicalAnswer);
  if (!studentParts || !canonicalParts) return false;

  const [sa, sb] = studentParts;
  const [ca, cb] = canonicalParts;
  const sA = parseRational(sa);
  const sB = parseRational(sb);
  const cA = parseRational(ca);
  const cB = parseRational(cb);
  if (!sA || !sB || !cA || !cB) return false;

  if (rationalsEqual(sA, cA) && rationalsEqual(sB, cB)) return true;

  if (constraints.allowEquivalentForms !== false) {
    // a:b = c:d  <=>  (a/b) = (c/d)  <=>  a*d = b*c
    const left = sA.numerator * sB.denominator * cA.denominator * cB.numerator;
    const right = sA.denominator * sB.numerator * cA.numerator * cB.denominator;
    if (left === right) return true;
  }

  if (constraints.ordered) return false;
  return rationalsEqual(sA, cB) && rationalsEqual(sB, cA);
}
