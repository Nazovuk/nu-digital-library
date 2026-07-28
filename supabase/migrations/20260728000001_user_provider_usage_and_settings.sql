-- ============================================================
-- Migration: User Provider Usage Audit & Bookshelf Scan Preferences
-- NU Digital Library — Usage Audit & Scan Settings
-- ============================================================

-- User Scan Preferences
CREATE TABLE IF NOT EXISTS public.user_scan_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  preferred_provider_id TEXT,
  preferred_model TEXT,
  fallback_model TEXT,
  scan_mode TEXT NOT NULL DEFAULT 'quick' CHECK (scan_mode IN ('quick', 'enhanced')),
  max_ai_requests_per_scan INTEGER NOT NULL DEFAULT 2,
  ask_before_send BOOLEAN NOT NULL DEFAULT true,
  unresolved_only BOOLEAN NOT NULL DEFAULT true,
  consent_given_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.user_scan_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their scan preferences"
  ON public.user_scan_preferences
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- User Provider Usage Audit Logs (Non-Sensitive Operational Metadata Only)
CREATE TABLE IF NOT EXISTS public.user_provider_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider_id TEXT NOT NULL,
  model TEXT NOT NULL,
  capability TEXT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 1,
  latency_ms INTEGER NOT NULL,
  success BOOLEAN NOT NULL,
  error_category TEXT,
  image_count INTEGER NOT NULL DEFAULT 0,
  tokens_used INTEGER DEFAULT 0,
  suggestions_count INTEGER DEFAULT 0,
  accepted_count INTEGER DEFAULT 0,
  rejected_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_provider_usage_logs_user ON public.user_provider_usage_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_user_provider_usage_logs_created ON public.user_provider_usage_logs(user_id, created_at DESC);

ALTER TABLE public.user_provider_usage_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own usage logs"
  ON public.user_provider_usage_logs
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own usage logs"
  ON public.user_provider_usage_logs
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);
