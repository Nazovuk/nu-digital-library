-- ============================================================
-- Migration: Fix User Provider Credentials Table Grants & Security Model
-- NU Digital Library — Secure BYOP Provider Credentials Layer
-- ============================================================

-- Ensure Row Level Security remains enabled
ALTER TABLE public.user_provider_credentials ENABLE ROW LEVEL SECURITY;

-- Revoke direct write access from authenticated and anon roles
-- All credential writes/upserts must execute server-side via service_role admin client
REVOKE INSERT, UPDATE, DELETE ON public.user_provider_credentials FROM authenticated, anon;

-- Ensure service_role has complete access for server-side operations
GRANT ALL ON public.user_provider_credentials TO service_role;

-- Ensure authenticated users retain column-level SELECT on non-secret metadata
REVOKE SELECT ON public.user_provider_credentials FROM authenticated, anon;
GRANT SELECT (
  id,
  user_id,
  provider_id,
  key_version,
  masked_key,
  endpoint_url,
  preferred_model,
  enabled_capabilities,
  is_active,
  last_used_at,
  last_health_status,
  created_at,
  updated_at
) ON public.user_provider_credentials TO authenticated;
