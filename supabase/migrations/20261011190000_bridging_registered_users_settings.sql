-- App tables added after initial bridging migration (WeWeb parity).

CREATE TABLE IF NOT EXISTS bridging.registered_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bridging.user_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  full_name text,
  avatar_url text,
  school text,
  level text,
  exam_track text,
  notification_daily_reminder boolean DEFAULT true,
  notification_streak_alert boolean DEFAULT true,
  notification_weekly_summary boolean DEFAULT true,
  notification_announcements boolean DEFAULT true,
  preferred_difficulty text,
  priority_topics jsonb,
  daily_question_goal double precision,
  past_exam_results text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE bridging.registered_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE bridging.user_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY registered_users_select_own ON bridging.registered_users
  FOR SELECT USING (auth.uid() = user_id OR bridging.is_admin());

CREATE POLICY registered_users_admin_write ON bridging.registered_users
  FOR ALL USING (bridging.is_admin());

CREATE POLICY user_settings_own ON bridging.user_settings
  FOR ALL USING (auth.uid() = user_id OR bridging.is_admin())
  WITH CHECK (auth.uid() = user_id OR bridging.is_admin());

GRANT ALL ON bridging.registered_users TO anon, authenticated, service_role;
GRANT ALL ON bridging.user_settings TO anon, authenticated, service_role;
