import { describe, expect, it } from 'vitest';
import { markMathAnswer } from '../src/markMathAnswer.js';

function isCorrect(studentAnswer: string, expectedAnswer: string): boolean {
  return markMathAnswer({ studentAnswer, expectedAnswer, questionType: 'open' }).isCorrect;
}

describe('marker does not accept wrong answers that merely contain the right one', () => {
  it('rejects a longer number that contains the answer', () => {
    expect(isCorrect('160', '16')).toBe(false);
    expect(isCorrect('1.16', '16')).toBe(false);
    expect(isCorrect('16.4', '16')).toBe(false);
    expect(isCorrect('139', '9')).toBe(false);
    expect(isCorrect('12.5%', '2.5%')).toBe(false);
  });

  it('rejects the answer used as part of a bigger expression', () => {
    expect(isCorrect('-16', '16')).toBe(false);
    expect(isCorrect('q^3', '3')).toBe(false);
    expect(isCorrect('2^k × 2^4 = 64', '2')).toBe(false);
    expect(isCorrect('16 + 4', '16')).toBe(false);
  });

  it('still accepts the answer inside a sentence or with a unit', () => {
    expect(isCorrect('x = 16', '16')).toBe(true);
    expect(isCorrect('The answer is 16 marks', '16')).toBe(true);
    expect(isCorrect('24s', '24 s')).toBe(true);
    expect(isCorrect('12 + 4 = 16', '16')).toBe(true);
    expect(isCorrect('$250', '250')).toBe(true);
  });
});

describe('marker keeps no state between answers', () => {
  it('is not thrown off by an earlier answer written as an equation', () => {
    const before = [isCorrect('5', '87 - 9n'), isCorrect('$180', '180/(x - 2.5)'), isCorrect('3.5 km^2', '14 cm^2')];

    // Each of these used to leave "x = ..." behind inside the algebra engine.
    isCorrect('98765.4321', 'x = -1.5');
    isCorrect('x = 7', 'x = -64/19');
    isCorrect('x = 3', '2x + 1');

    const after = [isCorrect('5', '87 - 9n'), isCorrect('$180', '180/(x - 2.5)'), isCorrect('3.5 km^2', '14 cm^2')];
    expect(before).toEqual([false, false, false]);
    expect(after).toEqual([false, false, false]);
    expect(isCorrect('2x + 1', '2x + 1')).toBe(true);
    expect(isCorrect('1 + 2x', '2x + 1')).toBe(true);
  });

  it('rejects a wrong value for an equation answer', () => {
    expect(isCorrect('5', 'x = -64/19')).toBe(false);
    expect(isCorrect('98765.4321', 'x = -1.5')).toBe(false);
  });

  it('accepts the bare value for a single-variable equation answer', () => {
    expect(isCorrect('-1.5', 'x = -1.5')).toBe(true);
    expect(isCorrect('-64/19', 'x = -64/19')).toBe(true);
    expect(isCorrect('x = -3/2', 'x = -1.5')).toBe(true);
    expect(isCorrect('S/(3S - R)', 'V = S / (3S - R)')).toBe(true);
  });
});

describe('marker catches sign errors in expressions', () => {
  it('rejects an expression with a flipped sign', () => {
    expect(isCorrect('87 + 9n', '87 - 9n')).toBe(false);
    expect(isCorrect('2x^2 - 3x + 20', '2x^2 + 3x - 20')).toBe(false);
    expect(isCorrect('x + 1', 'x - 1')).toBe(false);
  });

  it('accepts a reordered but equal expression', () => {
    expect(isCorrect('-9n + 87', '87 - 9n')).toBe(true);
    expect(isCorrect('3x - 20 + 2x^2', '2x^2 + 3x - 20')).toBe(true);
  });
});
