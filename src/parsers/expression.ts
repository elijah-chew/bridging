import nerdamer from 'nerdamer';
import 'nerdamer/Algebra.js';
import 'nerdamer/Calculus.js';
import { math } from './rational.js';
import { collapseSpacesInMath, normalizeBasicText, splitValueAndUnit } from '../normalizers/text.js';

const IMPLICIT_MULTIPLICATION = [
  [/(\d)([a-zA-Z(])/g, '$1*$2'],
  [/([a-zA-Z)])(\d)/g, '$1*$2'],
  [/(\))(\()/g, '$1*$2'],
];

export function prepareExpression(input: string): string {
  const split = splitValueAndUnit(input);
  let s = split.unit ? split.value : normalizeBasicText(input);
  s = s.replace(/\*\*/g, '^');
  s = s.replace(/(-?\d+(?:\.\d+)?)\s*[xX*]\s*10\s*\^\s*([+-]?\d+)/g, '$1*10^$2');
  for (const [pattern, replacement] of IMPLICIT_MULTIPLICATION) {
    s = s.replace(pattern, replacement as string);
  }
  return collapseSpacesInMath(s);
}

/**
 * nerdamer reads "x = 5" as an assignment and keeps x = 5 for the rest of the
 * process, which then corrupts every later comparison. Anything with an equals
 * sign must be split into sides before it reaches the algebra engine.
 */
function isAssignment(expression: string): boolean {
  return expression.includes('=');
}

export function symbolicExpressionsEqual(a: string, b: string): boolean {
  const left = prepareExpression(a);
  const right = prepareExpression(b);
  if (left === right) return true;
  if (isAssignment(left) || isAssignment(right)) return false;

  try {
    const diff = nerdamer(`(${left})-(${right})`).expand().text();
    const cleaned = diff.replace(/\s+/g, '');
    if (cleaned === '0' || cleaned === '-0') return true;
  } catch {
    // fall through to numeric sampling
  }

  try {
    const nodeA = math.parse(left);
    const nodeB = math.parse(right);
    // Brackets matter: without them "a - (x - 1)" would be read as "a - x - 1".
    const simplified = math.simplify(`(${nodeA.toString()})-(${nodeB.toString()})`);
    const text = simplified.toString();
    if (text === '0') return true;
  } catch {
    // fall through
  }

  return numericSampleEqual(left, right);
}

function numericSampleEqual(left: string, right: string): boolean {
  const samples = [1, 2, 3, -1, 0.5, 4, 7];
  try {
    const exprA = nerdamer(left);
    const exprB = nerdamer(right);
    let compared = 0;
    for (const x of samples) {
      const valA = Number(exprA.evaluate({ x }).text());
      const valB = Number(exprB.evaluate({ x }).text());
      if (!Number.isFinite(valA) || !Number.isFinite(valB)) continue;
      compared += 1;
      if (Math.abs(valA - valB) > 1e-9) return false;
    }
    return compared > 0;
  } catch {
    return false;
  }
}

export function isFactorisedForm(input: string): boolean {
  const s = prepareExpression(input);
  return /\([^)]+\)\s*\([^)]+\)/.test(s) || /\([^)]+\)\^?\d/.test(s);
}

export function isExpandedPolynomial(input: string): boolean {
  const s = prepareExpression(input);
  if (isFactorisedForm(s)) return false;
  return /[a-zA-Z]\^?\d/.test(s) || /\d\s*[a-zA-Z]/.test(s);
}

export function containsSurd(input: string): boolean {
  return /sqrt\s*\(/i.test(input);
}

export function containsDecimalApproximation(input: string): boolean {
  return /\d\.\d+/.test(input) && !containsSurd(input);
}

export function equationsEquivalent(a: string, b: string): boolean {
  const normA = normalizeBasicText(a);
  const normB = normalizeBasicText(b);
  if (normA === normB) return true;

  // "x = 5" answered as "5": compare the bare value with the right-hand side.
  if (isAssignment(normA) !== isAssignment(normB)) {
    const equation = isAssignment(normA) ? normA : normB;
    const bare = isAssignment(normA) ? normB : normA;
    const value = rightSide(equation);
    if (!/^[a-zA-Z]$/.test(leftSide(equation)) || isAssignment(value)) return false;
    return symbolicExpressionsEqual(bare, value);
  }

  const rearrangedA = rearrangeEquation(normA);
  const rearrangedB = rearrangeEquation(normB);
  if (rearrangedA && rearrangedB && rearrangedA === rearrangedB) return true;

  return symbolicExpressionsEqual(leftSide(normA), leftSide(normB)) &&
    symbolicExpressionsEqual(rightSide(normA), rightSide(normB));
}

function leftSide(eq: string): string {
  const idx = eq.indexOf('=');
  return idx === -1 ? eq : eq.slice(0, idx).trim();
}

function rightSide(eq: string): string {
  const idx = eq.indexOf('=');
  return idx === -1 ? '0' : eq.slice(idx + 1).trim();
}

function rearrangeEquation(eq: string): string | null {
  if (!eq.includes('=')) return null;
  try {
    const lhs = leftSide(eq);
    const rhs = rightSide(eq);
    if (isAssignment(rhs)) return null;
    const diff = nerdamer(`(${lhs})-(${rhs})`).expand().text();
    return `${diff}=0`;
  } catch {
    return null;
  }
}
