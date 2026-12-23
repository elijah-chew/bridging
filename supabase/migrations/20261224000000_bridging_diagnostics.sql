-- Diagnostic test: optional school scores plus the latest 10-question result.
-- One row per student. Answers themselves are stored as normal bridging.attempts rows.

CREATE TABLE IF NOT EXISTS bridging.diagnostics (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  school_scores jsonb NOT NULL DEFAULT '{}'::jsonb,
  question_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  results jsonb NOT NULL DEFAULT '[]'::jsonb,
  correct_count integer NOT NULL DEFAULT 0,
  total_questions integer NOT NULL DEFAULT 0,
  completed_at timestamptz,
  -- The test a student has been given but not yet submitted.
  pending_test_id text,
  pending_question_ids jsonb,
  -- The test the saved result belongs to, so a repeated submit is not counted twice.
  last_test_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE bridging.diagnostics ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS diagnostics_own ON bridging.diagnostics;
CREATE POLICY diagnostics_own ON bridging.diagnostics
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

REVOKE ALL ON bridging.diagnostics FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON bridging.diagnostics TO authenticated;
GRANT ALL ON bridging.diagnostics TO service_role;

NOTIFY pgrst, 'reload schema';
