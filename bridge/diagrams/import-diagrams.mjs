import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const SOURCE = 'Bridging original diagrams';

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i < 0) continue;
    const k = t.slice(0, i);
    let v = t.slice(i + 1);
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (!process.env[k]) process.env[k] = v;
  }
}

const ROOT = path.resolve(import.meta.dirname, '../..');
for (const f of ['.env.local', '.env.bridging-target.local', '.env.vercel.local', '.env.production.local']) {
  loadEnv(path.join(ROOT, f));
}

const payload = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/diagrams/questions.json'), 'utf8'));
const questions = payload.questions || [];
if (questions.length < 1) throw new Error('No diagram questions');

const manifest = questions.map((q) => ({
  needle: q.needle,
  path: q.diagram_path,
  alt: q.alt,
}));
fs.writeFileSync(path.join(ROOT, 'static/diagrams/manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
if (!url || !key) throw new Error('Need SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');

const db = createClient(url, key, {
  db: { schema: 'bridging' },
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data: topics, error: topicErr } = await db.from('topics').select('id,code');
if (topicErr) throw new Error(topicErr.message);
const topicByCode = Object.fromEntries((topics || []).map((t) => [t.code, t.id]));

const { data: existingRows, error: existingErr } = await db
  .from('questions')
  .select('id,metadata')
  .contains('metadata', { source: SOURCE });
if (existingErr) throw new Error(existingErr.message);

const existingByTag = new Map();
for (const row of existingRows || []) {
  const tag = row.metadata?.tags;
  if (tag) existingByTag.set(tag, row);
}

const toUpsert = [];
for (const q of questions) {
  const topicId = topicByCode[q.topic_code];
  if (!topicId) throw new Error(`Unknown topic_code ${q.topic_code}`);
  const svgPath = path.join(ROOT, 'static', q.diagram_path.replace(/^\//, ''));
  if (!fs.existsSync(svgPath)) throw new Error(`Missing figure ${q.diagram_path}`);
  if (!String(q.prompt).toLowerCase().includes('the diagram')) {
    throw new Error(`Prompt must mention the diagram so it stays off the daily question: ${q.tags}`);
  }
  const found = existingByTag.get(q.tags);
  toUpsert.push({
    id: found?.id || q.id,
    topic_id: topicId,
    prompt: q.prompt,
    model_answer: q.model_answer,
    explanation: q.explanation,
    difficulty: q.difficulty || 'Medium',
    diagram_path: q.diagram_path,
    metadata: {
      tags: q.tags,
      subtopic: q.subtopic,
      question_type: q.question_type || 'numeric',
      diagram_required: true,
      source: SOURCE,
    },
    question_type: q.question_type || 'numeric',
    updated_at: new Date().toISOString(),
  });
}

const { error } = await db.from('questions').upsert(toUpsert, { onConflict: 'id' });
if (error) throw new Error(error.message);

const keepTags = new Set(toUpsert.map((row) => row.metadata.tags));
const staleIds = [...existingByTag.entries()].filter(([tag]) => !keepTags.has(tag)).map(([, row]) => row.id);
if (staleIds.length) {
  const { error: delErr } = await db.from('questions').delete().in('id', staleIds);
  if (delErr) throw new Error(delErr.message);
}

console.log(JSON.stringify({ upserted: toUpsert.length, removed: staleIds.length, source: SOURCE }));
