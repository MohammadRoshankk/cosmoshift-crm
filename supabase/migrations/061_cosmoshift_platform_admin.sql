-- ============================================================
-- 061_cosmoshift_platform_admin.sql
--
-- Introduces CosmoShift Platform Admin support, admin-provisioned
-- tenant workspaces & credentials, email sync, playground AI usage
-- logging, time-based automation cursor, and broadcast header URL
-- persistence.
-- ============================================================

-- 1. Platform admins (CosmoShift operators). Only readable/writable
--    via service_role (supabaseAdmin); no client policies.
CREATE TABLE IF NOT EXISTS public.platform_admins (
  user_id    UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;

-- 2. Workspace lifecycle & round-robin cursor on accounts
ALTER TABLE public.accounts
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS max_seats INTEGER,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS round_robin_cursor INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.accounts
  DROP CONSTRAINT IF EXISTS accounts_status_check;
ALTER TABLE public.accounts
  ADD CONSTRAINT accounts_status_check
  CHECK (status IN ('active', 'suspended'));

-- 3. Forced first-login password change flag on profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;

-- Guard must_change_password alongside account_role & account_id
CREATE OR REPLACE FUNCTION public.enforce_profile_privilege_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user <> 'authenticated' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    RAISE EXCEPTION
      'profiles are created by the signup trigger; they cannot be inserted directly'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.account_role IS DISTINCT FROM OLD.account_role
     OR NEW.account_id IS DISTINCT FROM OLD.account_id
     OR NEW.must_change_password IS DISTINCT FROM OLD.must_change_password
  THEN
    RAISE EXCEPTION
      'account_role, account_id, and must_change_password cannot be changed directly'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;

ALTER FUNCTION public.enforce_profile_privilege_columns() OWNER TO postgres;

-- 4. Provisioning-aware handle_new_user()
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
  v_account_id UUID;
  v_prov_account_text TEXT;
  v_prov_role_text TEXT;
  v_prov_role account_role_enum;
  v_must_change BOOLEAN;
BEGIN
  v_full_name := COALESCE(NEW.raw_user_meta_data->>'full_name', '');
  v_prov_account_text := NULLIF(NEW.raw_app_meta_data->>'provisioned_account_id', '');
  v_prov_role_text := NULLIF(NEW.raw_app_meta_data->>'provisioned_account_role', '');
  v_must_change := COALESCE((NEW.raw_app_meta_data->>'must_change_password')::boolean, false);

  IF v_prov_account_text IS NOT NULL THEN
    v_account_id := v_prov_account_text::uuid;
    v_prov_role := COALESCE(v_prov_role_text::account_role_enum, 'agent'::account_role_enum);

    INSERT INTO public.profiles (
      user_id,
      full_name,
      email,
      account_id,
      account_role,
      must_change_password
    )
    VALUES (
      NEW.id,
      v_full_name,
      NEW.email,
      v_account_id,
      v_prov_role,
      v_must_change
    );
  ELSE
    INSERT INTO public.accounts (name, owner_user_id)
    VALUES (COALESCE(NULLIF(v_full_name, ''), NEW.email, 'My workspace'), NEW.id)
    RETURNING id INTO v_account_id;

    INSERT INTO public.profiles (
      user_id,
      full_name,
      email,
      account_id,
      account_role,
      must_change_password
    )
    VALUES (
      NEW.id,
      v_full_name,
      NEW.email,
      v_account_id,
      'owner',
      v_must_change
    );
  END IF;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Failed to bootstrap account/profile for user %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;

ALTER FUNCTION public.handle_new_user() OWNER TO postgres;

-- 5. Keep profiles.email synced when auth.users.email updates
CREATE OR REPLACE FUNCTION public.sync_profile_email_on_auth_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email THEN
    UPDATE public.profiles
    SET email = NEW.email
    WHERE user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

ALTER FUNCTION public.sync_profile_email_on_auth_update() OWNER TO postgres;

DROP TRIGGER IF EXISTS on_auth_user_email_updated ON auth.users;
CREATE TRIGGER on_auth_user_email_updated
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.sync_profile_email_on_auth_update();

-- 6. Clear deals.assigned_to alongside conversations.assigned_agent_id
CREATE OR REPLACE FUNCTION public.remove_account_member(
  p_user_id UUID
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_account_id UUID;
  v_caller_role account_role_enum;
  v_target_account_id UUID;
  v_target_role account_role_enum;
  v_target_name TEXT;
  v_target_email TEXT;
  v_target_profile_id UUID;
  v_new_account_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM profiles
  WHERE user_id IN (auth.uid(), p_user_id)
  ORDER BY user_id
  FOR UPDATE;

  SELECT account_id, account_role
  INTO v_caller_account_id, v_caller_role
  FROM profiles
  WHERE user_id = auth.uid();

  IF v_caller_account_id IS NULL THEN
    RAISE EXCEPTION 'Caller has no account' USING ERRCODE = '42501';
  END IF;

  IF v_caller_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'This action requires the admin role or higher'
      USING ERRCODE = '42501';
  END IF;

  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Cannot remove yourself; transfer ownership or leave the account instead'
      USING ERRCODE = '22023';
  END IF;

  SELECT id, account_id, account_role, full_name, email
  INTO v_target_profile_id, v_target_account_id, v_target_role, v_target_name, v_target_email
  FROM profiles
  WHERE user_id = p_user_id;

  IF v_target_account_id IS NULL THEN
    RAISE EXCEPTION 'Target user not found' USING ERRCODE = '22023';
  END IF;

  IF v_target_account_id <> v_caller_account_id THEN
    RAISE EXCEPTION 'Target user is not a member of your account'
      USING ERRCODE = '42501';
  END IF;

  IF v_target_role = 'owner' THEN
    RAISE EXCEPTION 'Cannot remove the account owner; transfer ownership first'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO accounts (name, owner_user_id)
  VALUES (
    COALESCE(NULLIF(v_target_name, ''), v_target_email, 'My workspace'),
    p_user_id
  )
  RETURNING id INTO v_new_account_id;

  UPDATE profiles
  SET account_id = v_new_account_id,
      account_role = 'owner'
  WHERE user_id = p_user_id;

  UPDATE conversations
  SET assigned_agent_id = NULL
  WHERE account_id = v_target_account_id
    AND assigned_agent_id = p_user_id;

  IF v_target_profile_id IS NOT NULL THEN
    UPDATE deals
    SET assigned_to = NULL
    WHERE account_id = v_target_account_id
      AND assigned_to = v_target_profile_id;
  END IF;

  RETURN v_new_account_id;
END;
$$;

ALTER FUNCTION public.remove_account_member(UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.remove_account_member(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.remove_account_member(UUID) TO authenticated;

-- 7. Allow 'playground' mode in ai_usage_log
ALTER TABLE public.ai_usage_log
  DROP CONSTRAINT IF EXISTS ai_usage_log_mode_check;
ALTER TABLE public.ai_usage_log
  ADD CONSTRAINT ai_usage_log_mode_check
  CHECK (mode IN ('auto_reply', 'draft', 'playground'));

-- 8. Time-based automation cron idempotency + broadcast header media override
ALTER TABLE public.automations
  ADD COLUMN IF NOT EXISTS last_cron_run_at TIMESTAMPTZ;

ALTER TABLE public.broadcasts
  ADD COLUMN IF NOT EXISTS header_media_url TEXT;
