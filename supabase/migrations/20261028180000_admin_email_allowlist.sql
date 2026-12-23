-- /admin and RLS admin privileges belong only to this account.
CREATE OR REPLACE FUNCTION bridging.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = bridging, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.id = auth.uid()
      AND lower(u.email) = '3lijahzhou@gmail.com'
  );
$$;

CREATE OR REPLACE FUNCTION bridging.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = bridging
AS $$
BEGIN
  INSERT INTO bridging.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    CASE WHEN lower(NEW.email) = '3lijahzhou@gmail.com' THEN 'admin' ELSE 'student' END
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION bridging.protect_profile_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = bridging, auth
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM auth.users u
    WHERE u.id = NEW.id AND lower(u.email) = '3lijahzhou@gmail.com'
  ) THEN
    NEW.role := 'admin';
  ELSE
    NEW.role := 'student';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_role ON bridging.profiles;
CREATE TRIGGER protect_profile_role
  BEFORE INSERT OR UPDATE ON bridging.profiles
  FOR EACH ROW EXECUTE FUNCTION bridging.protect_profile_role();

UPDATE bridging.profiles p
SET role = CASE
  WHEN EXISTS (
    SELECT 1 FROM auth.users u
    WHERE u.id = p.id AND lower(u.email) = '3lijahzhou@gmail.com'
  ) THEN 'admin'
  ELSE 'student'
END;
