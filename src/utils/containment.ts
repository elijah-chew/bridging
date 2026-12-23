import { normalizeBasicText, stripOuterDelimiters } from '../normalizers/text.js';

const NUMBER = /^-?\d+(?:\.\d+)?$/;

/**
 * True when `needle` appears in `haystack` as a whole value rather than as a
 * fragment of something longer. "16" is evident in "x = 16 marks" but not in
 * "160", "1.16", "-16" or "q^16".
 */
function containsWhole(haystack: string, needle: string): boolean {
  if (!needle) return false;
  const startsWithDigit = /^\d/.test(needle);
  const startsWithLetter = /^[a-z]/i.test(needle);
  const endsWithDigit = /\d$/.test(needle);
  const endsWithLetter = /[a-z]$/i.test(needle);
  // A number or an expression, as opposed to a phrase such as "perfect squares".
  const isMaths = /[\d^=+*/()]/.test(needle) && !/[a-z]{4,}/i.test(needle);

  let from = 0;
  for (;;) {
    const at = haystack.indexOf(needle, from);
    if (at < 0) return false;
    from = at + 1;
    const end = at + needle.length;

    const before = haystack[at - 1] ?? '';
    const beforeThat = haystack[at - 2] ?? '';
    const after = haystack[end] ?? '';
    const afterThat = haystack[end + 1] ?? '';

    if (startsWithDigit) {
      // Part of a longer number.
      if (/\d/.test(before)) continue;
      if (/[.,]/.test(before) && /\d/.test(beforeThat)) continue;
    } else if (startsWithLetter && /[a-z0-9]/i.test(before)) {
      continue;
    }
    if (endsWithDigit) {
      if (/\d/.test(after)) continue;
      if (/[.,]/.test(after) && /\d/.test(afterThat)) continue;
    } else if (endsWithLetter && /[a-z0-9]/i.test(after)) {
      continue;
    }

    if (isMaths) {
      // An operand of something bigger (-16, q^16, 16/3, 16 + 4) is not the value on its own.
      const left = haystack.slice(0, at).trimEnd().slice(-1);
      const right = haystack.slice(end).trimStart().slice(0, 1);
      if (/[-−+*×÷/^]/.test(left)) continue;
      if (/[-−+*×÷/^(]/.test(right)) continue;
    }
    return true;
  }
}

function evidentPart(studentNorm: string, canonicalNorm: string): boolean {
  if (!canonicalNorm) return false;

  const numericCore = canonicalNorm.replace(/[£$€%]/g, '').trim();
  if (NUMBER.test(numericCore)) {
    return containsWhole(studentNorm, numericCore);
  }

  if (containsWhole(studentNorm, canonicalNorm)) return true;

  const studentCompact = studentNorm.replace(/\s+/g, '');
  const canonicalCompact = canonicalNorm.replace(/\s+/g, '');
  if (canonicalCompact.length >= 2 && containsWhole(studentCompact, canonicalCompact)) {
    return true;
  }

  const withUnit = canonicalNorm.match(/^(.+?)\s+(s|sec|secs|seconds|min|mins|minutes|h|hr|hrs|hours|m|cm|mm|km|%)$/);
  if (withUnit) {
    return evidentPart(studentNorm, withUnit[1]!.trim());
  }

  return false;
}

/** True when the model answer clearly appears inside a longer student response. */
export function evidentInAnswer(student: string, canonical: string): boolean {
  const studentNorm = normalizeBasicText(stripOuterDelimiters(student)).toLowerCase();
  const canonicalRaw = stripOuterDelimiters(canonical);

  if (/\s+and\s+/i.test(canonicalRaw)) {
    const parts = canonicalRaw
      .split(/\s+and\s+/i)
      .map((part) => normalizeBasicText(part).toLowerCase())
      .filter(Boolean);
    return parts.length > 0 && parts.every((part) => evidentPart(studentNorm, part));
  }

  const canonicalNorm = normalizeBasicText(canonicalRaw).toLowerCase();
  return evidentPart(studentNorm, canonicalNorm);
}
