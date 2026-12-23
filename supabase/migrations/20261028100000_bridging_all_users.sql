-- Canonical user list: WeWeb legacy + current auth, unique by email.

CREATE TABLE IF NOT EXISTS bridging.all_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  display_name text,
  auth_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  legacy_user_id uuid,
  sources text[] NOT NULL DEFAULT ARRAY[]::text[],
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT all_users_email_unique UNIQUE (email)
);

CREATE INDEX IF NOT EXISTS all_users_auth_user_id_idx ON bridging.all_users (auth_user_id);
CREATE INDEX IF NOT EXISTS all_users_first_seen_at_idx ON bridging.all_users (first_seen_at);

ALTER TABLE bridging.all_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS all_users_admin ON bridging.all_users;
CREATE POLICY all_users_admin ON bridging.all_users
  FOR ALL
  USING (bridging.is_admin())
  WITH CHECK (bridging.is_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON bridging.all_users TO service_role;

CREATE OR REPLACE FUNCTION bridging.sync_all_user_from_auth()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = bridging, public
AS $$
DECLARE
  normalized_email text;
  display text;
BEGIN
  normalized_email := lower(trim(COALESCE(NEW.email, '')));
  IF normalized_email = '' THEN
    RETURN NEW;
  END IF;

  display := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data->>'name'), ''),
    split_part(normalized_email, '@', 1)
  );

  INSERT INTO bridging.all_users (
    email,
    display_name,
    auth_user_id,
    sources,
    first_seen_at,
    last_seen_at
  )
  VALUES (
    normalized_email,
    display,
    NEW.id,
    ARRAY['auth']::text[],
    COALESCE(NEW.created_at, now()),
    now()
  )
  ON CONFLICT (email) DO UPDATE SET
    auth_user_id = COALESCE(EXCLUDED.auth_user_id, bridging.all_users.auth_user_id),
    display_name = COALESCE(NULLIF(EXCLUDED.display_name, ''), bridging.all_users.display_name),
    sources = (
      SELECT ARRAY(SELECT DISTINCT x FROM unnest(bridging.all_users.sources || EXCLUDED.sources) AS x)
    ),
    last_seen_at = now(),
    updated_at = now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS all_users_on_auth_user ON auth.users;
CREATE TRIGGER all_users_on_auth_user
  AFTER INSERT OR UPDATE OF email ON auth.users
  FOR EACH ROW
  WHEN (NEW.email IS NOT NULL AND length(trim(NEW.email)) > 0)
  EXECUTE FUNCTION bridging.sync_all_user_from_auth();
