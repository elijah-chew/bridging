import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { markMathAnswer } from '../../src/markMathAnswer.js';
import { MARK_COLUMNS, markQuestion, type MarkableQuestion } from '../../src/markQuestion.js';
import { FALLBACK_DAILY } from './dailyBank.js';
import { currentUser } from '../lib/bridging.js';

type MarkBody = {
  studentAnswer?: string;
  questionId?: string;
};

type MarkPayload = Record<string, unknown>;

function sendJson(res: VercelResponse, status: number, body: unknown): void {
  res.status(status).setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

export async function runMark(
  questionId: string,
  studentAnswer: string,
  authHeader?: string | string[],
): Promise<{ status: number; body: MarkPayload }> {
  if (!studentAnswer || !questionId) {
    return { status: 400, body: { error: 'studentAnswer and questionId are required' } };
  }

  const fallback = FALLBACK_DAILY.find((item) => item.id === questionId);
  if (fallback) {
    const mark = markMathAnswer({
      studentAnswer,
      expectedAnswer: fallback.model_answer,
      questionType: fallback.question_type,
      options: { requireSimplifiedForm: true },
    });
    return {
      status: 200,
      body: {
        isCorrect: mark.isCorrect,
        verdict: mark.status,
        questionId,
        feedback: mark.feedback,
        method: mark.method,
        normalizedStudentAnswer: mark.normalizedStudentAnswer,
        attemptId: null,
      },
    };
  }

  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !anonKey) {
    return { status: 500, body: { error: 'Supabase env not configured on API' } };
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    db: { schema: 'bridging' },
    auth: { persistSession: false },
  });

  const header = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  const bearer = header?.startsWith('Bearer ') ? header : '';
  const questionPromise = supabase
    .from('questions')
    .select(MARK_COLUMNS)
    .eq('id', questionId)
    .maybeSingle();
  const userPromise = bearer
    ? createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: bearer } },
        db: { schema: 'bridging' },
        auth: { persistSession: false },
      }).auth.getUser(bearer.replace('Bearer ', '')).then((result) => result.data.user ?? null)
    : Promise.resolve(null);

  const [{ data: question, error }, bearerUser] = await Promise.all([questionPromise, userPromise]);

  if (error) {
    return { status: 500, body: { error: error.message } };
  }

  if (!question) {
    return { status: 404, body: { error: 'Question not found' } };
  }

  const mark = markQuestion(question as unknown as MarkableQuestion, studentAnswer);

  let attemptId: string | null = null;
  const user = bearerUser;

  if (user) {
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: bearer } },
      db: { schema: 'bridging' },
    });
    const { data: inserted } = await userClient
      .from('attempts')
      .insert({
        user_id: user.id,
        question_id: questionId,
        student_answer: studentAnswer,
        normalized_submitted_answer: mark.normalizedStudentAnswer,
        is_correct: mark.isCorrect,
        status: mark.status,
        marking_method: mark.method,
      })
      .select('id')
      .maybeSingle();
    attemptId = inserted?.id ?? null;
  }

  return {
    status: 200,
    body: {
      isCorrect: mark.isCorrect,
      verdict: mark.status,
      questionId,
      feedback: mark.feedback,
      method: mark.method,
      normalizedStudentAnswer: mark.normalizedStudentAnswer,
      attemptId,
    },
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as MarkBody;
  const existing = req.headers.authorization;
  const session = existing ? null : await currentUser(req);
  const authHeader = existing || (session ? 'Bearer ' + session.token : undefined);
  const result = await runMark(String(body?.questionId ?? ''), String(body?.studentAnswer ?? ''), authHeader);
  sendJson(res, result.status, result.body);
}
