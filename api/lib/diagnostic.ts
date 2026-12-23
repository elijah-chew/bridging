import { randomUUID } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { selectDiagnosticQuestions, type BankQuestion, type BankTopic } from '../../src/diagnosticSelect.js';
import { MARK_COLUMNS, markQuestion } from '../../src/markQuestion.js';
import { predictGrade, sanitizeSchoolScores, type PracticeAttempt, type SchoolScores } from '../../src/predictedGrade.js';
import { wrapPromptMath } from '../practice/dailyBank.js';
import { bridgingClient, currentUser, readBody } from './bridging.js';

type Db = ReturnType<typeof bridgingClient>;
type Row = Record<string, unknown>;

interface StoredResult {
  questionId: string;
  studentAnswer: string;
  isCorrect: boolean;
}

const MIN_QUESTIONS = 5;
const MAX_ANSWER_LENGTH = 300;
const BANK_TTL_MS = 5 * 60 * 1000;
const BANK_COLUMNS = `${MARK_COLUMNS}, topic_id, prompt, explanation, difficulty, diagram_path, created_at`;

let bankCache: { at: number; questions: BankQuestion[]; topics: BankTopic[] } | null = null;

function send(res: VercelResponse, status: number, body: unknown): void {
  res.status(status);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'private, no-store');
  res.end(JSON.stringify(body));
}

function fail(message: string): never {
  throw new Error(message);
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map((item) => String(item)).filter(Boolean) : [];
}

function asResults(value: unknown): StoredResult[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Row => Boolean(item) && typeof item === 'object')
    .map((item) => ({
      questionId: String(item.questionId ?? ''),
      studentAnswer: String(item.studentAnswer ?? ''),
      isCorrect: item.isCorrect === true,
    }))
    .filter((item) => item.questionId);
}

async function loadBank(db: Db): Promise<{ questions: BankQuestion[]; topics: BankTopic[] }> {
  if (bankCache && Date.now() - bankCache.at < BANK_TTL_MS) return bankCache;
  const [questions, topics] = await Promise.all([
    db.from('questions').select(BANK_COLUMNS).limit(5000),
    db.from('topics').select('id, code, name, category').limit(500),
  ]);
  if (questions.error) fail(questions.error.message);
  if (topics.error) fail(topics.error.message);
  bankCache = {
    at: Date.now(),
    questions: (questions.data ?? []) as unknown as BankQuestion[],
    topics: (topics.data ?? []) as unknown as BankTopic[],
  };
  return bankCache;
}

async function loadRow(db: Db, userId: string): Promise<Row | null> {
  const { data, error } = await db.from('diagnostics').select('*').eq('user_id', userId).maybeSingle();
  if (error) fail(error.message);
  return (data as Row | null) ?? null;
}

async function loadLevel(db: Db, userId: string): Promise<string> {
  const { data } = await db.from('user_settings').select('level').eq('user_id', userId).maybeSingle();
  return String((data as Row | null)?.level ?? '') || 'Sec 4';
}

async function loadAttempts(db: Db, userId: string): Promise<{ question_id: string; is_correct: boolean; created_at: string }[]> {
  const { data, error } = await db
    .from('attempts')
    .select('question_id, is_correct, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(2000);
  if (error) fail(error.message);
  return (data ?? []) as { question_id: string; is_correct: boolean; created_at: string }[];
}

/** Questions as the student sees them during the test: no answers. */
function presentQuestions(ids: string[], bank: { questions: BankQuestion[]; topics: BankTopic[] }) {
  const byId = new Map(bank.questions.map((question) => [question.id, question]));
  const topicById = new Map(bank.topics.map((topic) => [topic.id, topic]));
  const out = [];
  for (const id of ids) {
    const question = byId.get(id);
    if (!question) continue;
    const topic = question.topic_id ? topicById.get(question.topic_id) : undefined;
    out.push({
      id: question.id,
      prompt: wrapPromptMath(String(question.prompt ?? '')),
      difficulty: question.difficulty ?? null,
      topic: topic?.name ?? null,
      category: topic?.category ?? null,
    });
  }
  return out;
}

async function buildStatus(db: Db, userId: string, options: { summary?: boolean; row?: Row | null } = {}) {
  const [row, attempts, level, bank] = await Promise.all([
    options.row !== undefined ? Promise.resolve(options.row) : loadRow(db, userId),
    loadAttempts(db, userId),
    loadLevel(db, userId),
    loadBank(db),
  ]);

  const schoolScores: SchoolScores = sanitizeSchoolScores(row?.school_scores);
  const byId = new Map(bank.questions.map((question) => [question.id, question]));
  const topicById = new Map(bank.topics.map((topic) => [topic.id, topic]));

  const practice: PracticeAttempt[] = attempts.map((attempt) => ({
    isCorrect: attempt.is_correct === true,
    difficulty: byId.get(attempt.question_id)?.difficulty ?? null,
    createdAt: attempt.created_at,
  }));

  const completed = Boolean(row?.completed_at);
  const stored = completed ? asResults(row?.results) : [];
  let last = null;
  if (completed) {
    last = {
      completedAt: row?.completed_at ?? null,
      correctCount: Number(row?.correct_count ?? 0),
      totalQuestions: Number(row?.total_questions ?? stored.length),
      results: options.summary
        ? undefined
        : stored.map((result) => {
            const question = byId.get(result.questionId);
            const topic = question?.topic_id ? topicById.get(question.topic_id) : undefined;
            return {
              questionId: result.questionId,
              studentAnswer: result.studentAnswer,
              isCorrect: result.isCorrect,
              prompt: question ? wrapPromptMath(String(question.prompt ?? '')) : 'This question is no longer available.',
              modelAnswer: question ? String(question.model_answer ?? '') : '',
              explanation: question ? String(question.explanation ?? '') : '',
              difficulty: question?.difficulty ?? null,
              topic: topic?.name ?? null,
              category: topic?.category ?? null,
            };
          }),
    };
  }

  return {
    userId,
    level,
    completed,
    completedAt: row?.completed_at ?? null,
    schoolScores,
    pendingTestId: row?.pending_test_id ? String(row.pending_test_id) : null,
    last,
    prediction: predictGrade(practice, schoolScores),
  };
}

async function startTest(db: Db, userId: string, res: VercelResponse): Promise<void> {
  const [row, bank] = await Promise.all([loadRow(db, userId), loadBank(db)]);

  // A test that was started but not handed in is picked up again with the same questions.
  const pendingId = row?.pending_test_id ? String(row.pending_test_id) : '';
  const pendingIds = asStringArray(row?.pending_question_ids);
  if (pendingId && pendingIds.length) {
    const questions = presentQuestions(pendingIds, bank);
    if (questions.length === pendingIds.length) {
      send(res, 200, { testId: pendingId, questions, total: questions.length, resumed: true });
      return;
    }
  }

  const [attempts, level] = await Promise.all([loadAttempts(db, userId), loadLevel(db, userId)]);
  const chosen = selectDiagnosticQuestions({
    questions: bank.questions,
    topics: bank.topics,
    attemptedIds: attempts.map((attempt) => attempt.question_id),
    level,
  });
  if (chosen.length < MIN_QUESTIONS) {
    send(res, 503, { error: 'The diagnostic test is not available right now. Please try again later.' });
    return;
  }

  const testId = randomUUID();
  const ids = chosen.map((question) => question.id);
  const { error } = await db
    .from('diagnostics')
    .upsert(
      { user_id: userId, pending_test_id: testId, pending_question_ids: ids, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' },
    );
  if (error) fail(error.message);

  send(res, 200, { testId, questions: presentQuestions(ids, bank), total: ids.length, resumed: false });
}

async function saveScores(db: Db, userId: string, scores: unknown, res: VercelResponse): Promise<void> {
  const { error } = await db
    .from('diagnostics')
    .upsert(
      { user_id: userId, school_scores: sanitizeSchoolScores(scores), updated_at: new Date().toISOString() },
      { onConflict: 'user_id' },
    );
  if (error) fail(error.message);
  send(res, 200, await buildStatus(db, userId));
}

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function submitTest(db: Db, userId: string, body: Row, res: VercelResponse): Promise<void> {
  const testId = String(body.testId ?? '').trim();
  const rawAnswers = body.answers && typeof body.answers === 'object' && !Array.isArray(body.answers) ? (body.answers as Row) : null;
  if (!testId || !rawAnswers) {
    send(res, 400, { error: 'testId and answers are required' });
    return;
  }

  // Claim the test. Only one request can turn pending_test_id from this id to null,
  // so a double click or a retry can never record the answers twice.
  const claim = await db
    .from('diagnostics')
    .update({ pending_test_id: null, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('pending_test_id', testId)
    .select('pending_question_ids');
  if (claim.error) fail(claim.error.message);

  const claimed = (claim.data ?? [])[0] as Row | undefined;
  if (!claimed) {
    // Already handed in, being handed in by another request right now, or replaced by a newer test.
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const row = await loadRow(db, userId);
      if (row?.last_test_id === testId && row?.completed_at) {
        send(res, 200, { ...(await buildStatus(db, userId, { row })), duplicate: true });
        return;
      }
      if (!row || row.pending_test_id) break;
      await pause(400);
    }
    send(res, 409, { error: 'This test is no longer active. Start a new one.', code: 'stale_test' });
    return;
  }

  const release = async () => {
    await db.from('diagnostics').update({ pending_test_id: testId }).eq('user_id', userId).is('pending_test_id', null);
  };

  let attemptIds: string[] = [];
  try {
    const ids = asStringArray(claimed.pending_question_ids);
    const bank = await loadBank(db);
    const byId = new Map(bank.questions.map((question) => [question.id, question]));
    const questions = ids.map((id) => byId.get(id)).filter((question): question is BankQuestion => Boolean(question));
    if (!questions.length) fail('The questions for this test could not be loaded');

    const results: StoredResult[] = [];
    const attempts: Row[] = [];
    for (const question of questions) {
      const studentAnswer = String(rawAnswers[question.id] ?? '').trim().slice(0, MAX_ANSWER_LENGTH);
      let isCorrect = false;
      let normalized = '';
      let method: string | null = null;
      let status = 'incorrect';
      if (studentAnswer) {
        try {
          const mark = markQuestion(question, studentAnswer);
          isCorrect = mark.isCorrect === true;
          normalized = mark.normalizedStudentAnswer;
          method = mark.method;
          status = mark.status;
        } catch {
          isCorrect = false;
        }
      }
      results.push({ questionId: question.id, studentAnswer, isCorrect });
      attempts.push({
        user_id: userId,
        question_id: question.id,
        student_answer: studentAnswer,
        normalized_submitted_answer: normalized,
        is_correct: isCorrect,
        status,
        marking_method: method,
      });
    }

    const inserted = await db.from('attempts').insert(attempts).select('id');
    if (inserted.error) fail(inserted.error.message);
    attemptIds = (inserted.data ?? []).map((row) => String((row as Row).id));

    const correctCount = results.filter((result) => result.isCorrect).length;
    const completedAt = new Date().toISOString();
    const patch: Row = {
      question_ids: questions.map((question) => question.id),
      results,
      correct_count: correctCount,
      total_questions: results.length,
      completed_at: completedAt,
      last_test_id: testId,
      pending_question_ids: null,
      updated_at: completedAt,
    };
    if (body.schoolScores !== undefined) patch.school_scores = sanitizeSchoolScores(body.schoolScores);

    let saved = await db.from('diagnostics').update(patch).eq('user_id', userId).select('*');
    if (saved.error || !(saved.data ?? []).length) {
      saved = await db.from('diagnostics').update(patch).eq('user_id', userId).select('*');
    }
    if (saved.error || !(saved.data ?? []).length) fail(saved.error?.message ?? 'Could not save the test result');

    // The same entry a practice mock test leaves behind, so it shows under past tests.
    const topicIds = [...new Set(questions.map((question) => question.topic_id).filter(Boolean))];
    const mock = await db.from('mock_tests').insert({
      user_id: userId,
      title: 'Diagnostic test',
      topic_ids: topicIds,
      question_ids: patch.question_ids,
      total_questions: results.length,
      correct_count: correctCount,
      score_percent: results.length ? Math.round((correctCount / results.length) * 100) : 0,
      results,
    });
    if (mock.error) console.error('diagnostic: could not save past test entry', mock.error.message);

    send(res, 200, { ...(await buildStatus(db, userId, { row: (saved.data ?? [])[0] as Row })), justCompleted: true });
  } catch (error) {
    // Nothing half-saved: remove the attempts and hand the test back so it can be sent again.
    if (attemptIds.length) await db.from('attempts').delete().in('id', attemptIds).eq('user_id', userId);
    await release();
    throw error;
  }
}

export async function handleDiagnostic(req: VercelRequest, res: VercelResponse): Promise<void> {
  const session = await currentUser(req);
  if (!session) {
    send(res, 401, { error: 'Sign in required' });
    return;
  }
  const db = bridgingClient(session.token);
  const userId = session.user.id;

  try {
    if (req.method === 'GET') {
      if (String(req.query.start ?? '') === '1') {
        await startTest(db, userId, res);
        return;
      }
      send(res, 200, await buildStatus(db, userId, { summary: String(req.query.summary ?? '') === '1' }));
      return;
    }
    if (req.method === 'POST') {
      const body = readBody(req);
      if (body.answers !== undefined || body.testId !== undefined) {
        await submitTest(db, userId, body, res);
        return;
      }
      if (body.schoolScores !== undefined) {
        await saveScores(db, userId, body.schoolScores, res);
        return;
      }
      send(res, 400, { error: 'Nothing to save' });
      return;
    }
    send(res, 405, { error: 'Method not allowed' });
  } catch (error) {
    if (res.headersSent) return;
    send(res, 500, { error: error instanceof Error ? error.message : 'Request failed' });
  }
}

/** Clears the test result when a student resets their progress. School scores are kept. */
export async function clearDiagnosticResult(db: Db, userId: string): Promise<string | null> {
  const { error } = await db
    .from('diagnostics')
    .update({
      question_ids: [],
      results: [],
      correct_count: 0,
      total_questions: 0,
      completed_at: null,
      pending_test_id: null,
      pending_question_ids: null,
      last_test_id: null,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', userId);
  return error ? error.message : null;
}
