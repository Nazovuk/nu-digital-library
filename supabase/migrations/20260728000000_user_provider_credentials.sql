-- ============================================================
-- Migration: User Provider Credentials Storage (Encrypted at Rest)
-- NU Digital Library — Secure BYOP Provider Credentials Layer
-- ============================================================

CREATE TABLE IF NOT EXISTS public.user_provider_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider_id TEXT NOT NULL,
  encrypted_key TEXT NOT NULL,
  iv TEXT NOT NULL,
  auth_tag TEXT NOT NULL,
  key_version TEXT NOT NULL DEFAULT 'v1',
  masked_key TEXT NOT NULL,
  endpoint_url TEXT,
  preferred_model TEXT,
  enabled_capabilities TEXT[] NOT NULL DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_used_at TIMESTAMPTZ,
  last_health_status TEXT DEFAULT 'untested',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT user_provider_credentials_user_provider_unique UNIQUE (user_id, provider_id)
);

-- Index for fast user/provider lookups
CREATE INDEX IF NOT EXISTS idx_user_provider_credentials_user ON public.user_provider_credentials(user_id);
CREATE INDEX IF NOT EXISTS idx_user_provider_credentials_user_prov ON public.user_provider_credentials(user_id, provider_id);

-- Enable RLS
ALTER TABLE public.user_provider_credentials ENABLE ROW LEVEL SECURITY;

-- Owner isolation RLS policies
CREATE POLICY "Users can view their own provider credentials metadata"
  ON public.user_provider_credentials
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own provider credentials"
  ON public.user_provider_credentials
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own provider credentials"
  ON public.user_provider_credentials
  FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own provider credentials"
  ON public.user_provider_credentials
  FOR DELETE
  USING (auth.uid() = user_id);

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_user_provider_credentials_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_user_provider_credentials_timestamp ON public.user_provider_credentials;
CREATE TRIGGER set_user_provider_credentials_timestamp
  BEFORE UPDATE ON public.user_provider_credentials
  FOR EACH ROW
  EXECUTE FUNCTION update_user_provider_credentials_timestamp();

-- Column-level permission restrictions
REVOKE SELECT ON public.user_provider_credentials FROM authenticated, anon;
GRANT SELECT (id, user_id, provider_id, key_version, masked_key, endpoint_url, preferred_model, enabled_capabilities, is_active, last_used_at, last_health_status, created_at, updated_at) ON public.user_provider_credentials TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.user_provider_credentials TO authenticated;
GRANT ALL ON public.user_provider_credentials TO service_role;
