-- ============================================================
-- 062_cosmoshift_trial_system.sql
--
-- Adds trial / paid workspace lifecycle to `accounts`:
--   - plan_type: 'trial' | 'paid' (existing rows default to 'paid')
--   - trial_started_at: when the trial began
--   - trial_ends_at: when the trial expires (enforced in API & UI)
-- ============================================================

ALTER TABLE public.accounts
  ADD COLUMN IF NOT EXISTS plan_type TEXT NOT NULL DEFAULT 'paid',
  ADD COLUMN IF NOT EXISTS trial_started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ;

ALTER TABLE public.accounts
  DROP CONSTRAINT IF EXISTS accounts_plan_type_check;
ALTER TABLE public.accounts
  ADD CONSTRAINT accounts_plan_type_check
  CHECK (plan_type IN ('trial', 'paid'));
