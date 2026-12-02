import { evidentInAnswer } from './containment.js';
import { normalizeBasicText, normalizeTextExact } from '../normalizers/text.js';
import { parseRational, rationalsEqual } from '../parsers/rational.js';
import { symbolicExpressionsEqual } from '../parsers/expression.js';

function letterCount(value: string): number {
  return (value.match(/[a-z]/gi) || []).length;
}

function digitRuns(value: string): string {
  return (value.match(/-?\d+(?:\.\d+)?/g) || []).join('|');
}

function editDistanceAtMostOne(a: string, b: string): boolean {
  if (a === b) return true;
  const lenDiff = Math.abs(a.length - b.length);
  if (lenDiff > 1) return false;
  if (a.length < 8 || b.length < 8) return false;
  if (letterCount(a) < 4 || letterCount(b) < 4) return false;
  if (digitRuns(a) !== digitRuns(b)) return false;

  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (a.length > b.length) i += 1;
    else if (b.length > a.length) j += 1;
    else {
      i += 1;
      j += 1;
    }
  }
  if (i < a.length || j < b.length) edits += 1;
  return edits <= 1;
}

export function textAnswersCloseEnough(student: string, canonical: string): boolean {
  const a = normalizeTextExact(student).replace(/[^a-z0-9:+\-=./]/g, '');
  const b = normalizeTextExact(canonical).replace(/[^a-z0-9:+\-=./]/g, '');
  if (a === b) return true;
  const compactA = a.replace(/\s+/g, '');
  const compactB = b.replace(/\s+/g, '');
  if (compactA === compactB) return true;
  return editDistanceAtMostOne(compactA, compactB);
}

function parseAssignments(input: string): Record<string, string> | null {
  const parts = String(input)
    .split(/\s*(?:,|;|\band\b)\s*/i)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length < 2) return null;

  const result: Record<string, string> = {};
  for (const part of parts) {
    const match = part.match(/^([A-Za-z])\s*=\s*(.+)$/);
    if (!match) return null;
    result[match[1]!.toLowerCase()] = match[2]!.trim();
  }
  return Object.keys(result).length >= 2 ? result : null;
}

function valuesEquivalent(student: string, canonical: string): boolean {
  const left = normalizeBasicText(student);
  const right = normalizeBasicText(canonical);
  if (left === right) return true;

  const sr = parseRational(left);
  const cr = parseRational(right);
  if (sr && cr) return rationalsEqual(sr, cr);

  return symbolicExpressionsEqual(left, right);
}

export function assignmentAnswersEqual(student: string, canonical: string): boolean {
  const studentMap = parseAssignments(student);
  const canonicalMap = parseAssignments(canonical);
  if (!studentMap || !canonicalMap) return false;
  const keys = Object.keys(canonicalMap);
  if (keys.length !== Object.keys(studentMap).length) return false;
  return keys.every((key) => {
    const expected = canonicalMap[key];
    const given = studentMap[key];
    return Boolean(expected && given && valuesEquivalent(given, expected));
  });
}

export function multiPartAnswersEqual(student: string, canonical: string): boolean {
  const parts = String(canonical)
    .split(/\s*\(([a-z]|\d+|[ivx]+)\)\s*/i)
    .map((part) => part.trim())
    .filter((part, index) => index > 0 && !/^([a-z]|\d+|[ivx]+)$/i.test(part) && part.length > 0);

  if (parts.length < 2) return false;
  return parts.every((part) => evidentInAnswer(student, part));
}

export function expandAnswerVariants(expected: string, extras: string[] = []): string[] {
  const variants = new Set<string>();
  const add = (value?: string) => {
    const trimmed = String(value || '').trim();
    if (trimmed) variants.add(trimmed);
  };

  add(expected);
  extras.forEach(add);

  const basic = normalizeBasicText(expected);
  add(basic);
  add(basic.replace(/\*/g, 'x'));
  add(basic.replace(/\*/g, '×'));
  add(expected.replace(/[£$€]/g, '').trim());
  add(expected.replace(/,/g, '').trim());

  return [...variants];
}
