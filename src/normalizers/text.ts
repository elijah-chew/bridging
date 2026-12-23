/**
 * Text normalization for math answers.
 * Handles unicode symbols, Singapore thousands separators, and whitespace.
 */

const UNICODE_MINUS = /[\u2212\u2013\u2014\uFE63\uFF0D]/g;
const MULTIPLY_SYMBOLS = /[×·∙⋅]/g;
const SUPERSCRIPT_CHARS: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
  '⁺': '+',
  '⁻': '-',
};
const SUPERSCRIPT_RUN = /[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+/g;

/** Strip currency/unit suffixes for separate unit handling. */
const TRAILING_UNIT =
  /\s*(cm\^?[23]?|mm\^?[23]?|km\^?[23]?|m\^?[23]?|g|kg|ml|l|s|sec|secs|seconds|min|mins|minutes|h|hr|hrs|hours|°|deg|degrees?|%|percent|sgd|usd|£|\$|€)\s*$/i;

export function normalizeWhitespace(input: string): string {
  return input.trim().replace(/\s+/g, ' ');
}

export function normalizeUnicodeMath(input: string): string {
  return input
    .replace(UNICODE_MINUS, '-')
    .replace(MULTIPLY_SYMBOLS, '*')
    .replace(/÷/g, '/')
    .replace(/√/g, 'sqrt')
    .replace(/\*\*/g, '^')
    .replace(SUPERSCRIPT_RUN, (run) => `^${[...run].map((ch) => SUPERSCRIPT_CHARS[ch] ?? ch).join('')}`)
    .replace(/\\times/gi, '*')
    .replace(/\\div/gi, '/')
    .replace(/\\circ/gi, '')
    .replace(/\\\(|\\\)|\\\[|\\\]/g, '')
    .replace(/\^\{([^{}]+)\}/g, '^$1');
}

/** "2.67 x 10^-2" and "2.67 × 10^{-2}" → scientific-style multiply. */
export function normalizeStandardForm(input: string): string {
  return input.replace(
    /(-?\d+(?:\.\d+)?)\s*[xX*]\s*10\s*\^\s*([+-]?\d+)/g,
    '$1*10^$2'
  );
}

/** "18,000" / "15 049" style thousands grouping. */
export function normalizeGroupedThousands(input: string): string {
  let s = input.replace(/(\d),(\d{3})\b/g, '$1$2');
  while (/(\d),(\d{3})\b/.test(s)) {
    s = s.replace(/(\d),(\d{3})\b/g, '$1$2');
  }
  return s;
}

/**
 * Singapore-style thousands separator: "15 049" -> "15049"
 * Only applied when the string looks like a plain integer with spaces.
 */
export function normalizeThousandsSeparator(input: string): string {
  const trimmed = input.trim();
  if (/^-?\d{1,3}(?: \d{3})+$/.test(trimmed)) {
    return trimmed.replace(/ /g, '');
  }
  return trimmed;
}

export function normalizeBasicText(input: string): string {
  let s = stripOuterDelimiters(String(input || ''));
  s = normalizeGroupedThousands(s);
  s = normalizeThousandsSeparator(s);
  s = normalizeUnicodeMath(s);
  s = normalizeStandardForm(s);
  s = s.replace(/^[£$€]\s*/, '').replace(/\s*[£$€]$/, '');
  s = s.replace(/[.;,]+$/g, '');
  return normalizeWhitespace(s);
}

export function stripOuterDelimiters(input: string): string {
  const s = input.trim();
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    return s.slice(1, -1).trim();
  }
  return s;
}

export function splitValueAndUnit(input: string): { value: string; unit: string | null } {
  const normalized = normalizeBasicText(input);
  const trailing = normalized.match(
    /^(.+?)\s*(cm\^?[23]?|mm\^?[23]?|km\^?[23]?|m\^?[23]?|kg|g|ml|l|sec|secs|seconds|mins|minutes|min|hrs|hours|hr|h|s|°)$/i
  );
  if (trailing && trailing[1]!.trim()) {
    return { value: trailing[1]!.trim(), unit: trailing[2]!.toLowerCase() };
  }

  const match = normalized.match(/^(.+?)\s+([a-zA-Z°%$£€]+(?:\/[a-zA-Z]+)?)$/);
  if (match) {
    return { value: match[1]!.trim(), unit: match[2]!.toLowerCase() };
  }

  const unitMatch = normalized.match(TRAILING_UNIT);
  if (unitMatch) {
    return {
      value: normalized.replace(TRAILING_UNIT, '').trim(),
      unit: unitMatch[1]!.toLowerCase(),
    };
  }

  return { value: normalized, unit: null };
}

export function normalizeUnit(unit: string): string {
  return unit.toLowerCase().replace(/\./g, '').replace(/\s+/g, '');
}

export function unitsMatch(studentUnit: string | null, accepted: string[]): boolean {
  if (accepted.length === 0) return true;
  if (!studentUnit) return false;
  const normalizedStudent = normalizeUnit(studentUnit);
  return accepted.some((u) => normalizeUnit(u) === normalizedStudent);
}

export function normalizeTextExact(input: string): string {
  return normalizeBasicText(stripOuterDelimiters(input)).toLowerCase();
}

export function normalizePercentageLiteral(input: string): string {
  const s = normalizeBasicText(input);
  const percentMatch = s.match(/^(-?\d+(?:\.\d+)?)\s*(?:%|percent)$/i);
  if (percentMatch) return percentMatch[1]!;
  return s;
}

export function normalizeRatio(input: string): string {
  return normalizeBasicText(input).replace(/\s*:\s*/g, ':');
}

export function collapseSpacesInMath(input: string): string {
  return input.replace(/\s+/g, '');
}
