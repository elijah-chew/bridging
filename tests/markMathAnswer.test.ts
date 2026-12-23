import { describe, expect, it } from 'vitest';
import { markMathAnswer } from '../src/markMathAnswer.js';

describe('markMathAnswer', () => {
  it('returns invalid for empty answers', () => {
    expect(markMathAnswer({ studentAnswer: '', expectedAnswer: '5' })).toMatchObject({
      isCorrect: false,
      status: 'invalid',
    });
  });

  it('returns correct for matching numeric answers', () => {
    expect(
      markMathAnswer({
        studentAnswer: '2.5',
        expectedAnswer: '5/2',
        questionType: 'fraction',
      })
    ).toMatchObject({
      isCorrect: true,
      status: 'correct',
      method: 'fraction_decimal',
    });
  });

  it('returns needs_review for manual_review type', () => {
    expect(
      markMathAnswer({
        studentAnswer: 'anything',
        expectedAnswer: 'x',
        questionType: 'manual_review',
      })
    ).toMatchObject({
      isCorrect: false,
      status: 'needs_review',
      method: 'manual_review',
    });
  });

  it('returns needs_review when simplified form is required but only equivalent', () => {
    expect(
      markMathAnswer({
        studentAnswer: '2.5',
        expectedAnswer: '5/2',
        questionType: 'fraction',
        options: { requireSimplifiedForm: true },
      })
    ).toMatchObject({
      isCorrect: false,
      status: 'needs_review',
    });
  });

  it('treats open questions as math and accepts equivalent forms', () => {
    expect(
      markMathAnswer({
        studentAnswer: '0.75',
        expectedAnswer: '3/4',
        questionType: 'open',
      })
    ).toMatchObject({ isCorrect: true, status: 'correct' });

    expect(
      markMathAnswer({
        studentAnswer: '(x-4)(x-5)',
        expectedAnswer: 'x^2 - 9x + 20',
        questionType: 'open-ended',
      })
    ).toMatchObject({ isCorrect: true, status: 'correct' });
  });

  it('accepts standard-form and unit spelling variants', () => {
    expect(
      markMathAnswer({
        studentAnswer: '2.67 × 10^-2',
        expectedAnswer: '2.67 x 10^-2 s',
        questionType: 'open',
      })
    ).toMatchObject({ isCorrect: true, status: 'correct' });

    expect(
      markMathAnswer({
        studentAnswer: '21',
        expectedAnswer: '21 kg',
        questionType: 'open',
      })
    ).toMatchObject({ isCorrect: true, status: 'correct' });
  });

  it('accepts money and assignment variants', () => {
    expect(
      markMathAnswer({
        studentAnswer: '18000',
        expectedAnswer: '$18,000',
        questionType: 'open',
      })
    ).toMatchObject({ isCorrect: true, status: 'correct' });

    expect(
      markMathAnswer({
        studentAnswer: 'y = -15, x = 12',
        expectedAnswer: 'x = 12, y = -15',
        questionType: 'open',
      })
    ).toMatchObject({ isCorrect: true, status: 'correct' });
  });

  it('still rejects genuinely different values', () => {
    expect(
      markMathAnswer({
        studentAnswer: '3/5',
        expectedAnswer: '3/4',
        questionType: 'open',
      })
    ).toMatchObject({ isCorrect: false, status: 'incorrect' });
  });

  it('treats caret exponents and unicode superscripts as the same', () => {
    expect(
      markMathAnswer({
        studentAnswer: '3ab^6',
        expectedAnswer: '3ab⁶',
        questionType: 'expression',
      })
    ).toMatchObject({ isCorrect: true, status: 'correct' });
  });
});
