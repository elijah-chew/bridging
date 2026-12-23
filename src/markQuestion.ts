import { markMathAnswer, type MarkMathAnswerResult } from './markMathAnswer.js';

/** The columns of a question row that marking depends on. */
export interface MarkableQuestion {
  model_answer: string;
  question_type?: string | null;
  answer_tolerance?: number | null;
  accepted_answers?: string[] | null;
  case_sensitive?: boolean | null;
  require_simplified_form?: boolean | null;
  require_units?: boolean | null;
  required_unit?: string | null;
  accepted_units?: string[] | null;
  marking_notes?: string | null;
  metadata?: unknown;
}

export const MARK_COLUMNS =
  'id, model_answer, question_type, answer_tolerance, accepted_answers, case_sensitive, require_simplified_form, require_units, required_unit, accepted_units, marking_notes, metadata';

/** Marks one answer against a question row. Practice and the diagnostic both go through here. */
export function markQuestion(question: MarkableQuestion, studentAnswer: string): MarkMathAnswerResult {
  const meta = (question.metadata as Record<string, unknown> | null) || {};
  const questionType =
    question.question_type ||
    (meta.question_type as string) ||
    (meta.marking as Record<string, string> | undefined)?.questionType;

  return markMathAnswer({
    studentAnswer,
    expectedAnswer: question.model_answer,
    questionType: questionType as string | undefined,
    tolerance: question.answer_tolerance ?? undefined,
    acceptedAnswers: question.accepted_answers ?? undefined,
    options: {
      caseSensitive: question.case_sensitive ?? undefined,
      requireSimplifiedForm: question.require_simplified_form ?? undefined,
      requireUnits: question.require_units ?? undefined,
      requiredUnit: question.required_unit ?? undefined,
      acceptedUnits: question.accepted_units ?? undefined,
      markingNotes: question.marking_notes ?? undefined,
    },
  });
}
