-- ====================================================================
-- Querencia — PostgreSQL Database Schema for Supabase
-- A place for everything left unsaid.
-- ====================================================================

-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. THOUGHTS TABLE
CREATE TABLE IF NOT EXISTS public.thoughts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    content TEXT NOT NULL CHECK (char_length(trim(content)) >= 3 AND char_length(content) <= 100000),
    content_hash TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'querencia',
    status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'held', 'removed')),
    deletion_token_hash TEXT NOT NULL,
    is_duplicate_acknowledged BOOLEAN NOT NULL DEFAULT false,
    reactions_count JSONB NOT NULL DEFAULT '{"hear_you": 0, "not_alone": 0, "warmth": 0, "understand": 0}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    published_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Indexes for fast feed queries and duplicate detection
CREATE INDEX IF NOT EXISTS idx_thoughts_status_created ON public.thoughts(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_thoughts_category ON public.thoughts(category, created_at DESC) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS idx_thoughts_content_hash ON public.thoughts(content_hash);

-- 2. REACTIONS TABLE
CREATE TABLE IF NOT EXISTS public.reactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    thought_id UUID NOT NULL REFERENCES public.thoughts(id) ON DELETE CASCADE,
    reaction_type TEXT NOT NULL CHECK (reaction_type IN ('hear_you', 'not_alone', 'warmth', 'understand')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_reactions_thought_id ON public.reactions(thought_id);

-- 3. REPORTS TABLE
CREATE TABLE IF NOT EXISTS public.reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    thought_id UUID NOT NULL REFERENCES public.thoughts(id) ON DELETE CASCADE,
    category TEXT NOT NULL CHECK (category IN ('harassment', 'threats', 'harmful_encouragement', 'spam', 'privacy_violation', 'other')),
    description TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'dismissed', 'actioned')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_reports_status ON public.reports(status, created_at DESC);

-- 4. MODERATION EVENTS TABLE (Audit Log)
CREATE TABLE IF NOT EXISTS public.moderation_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    thought_id UUID NOT NULL,
    moderation_category TEXT NOT NULL,
    decision TEXT NOT NULL CHECK (decision IN ('approved', 'held', 'removed', 'dismissed')),
    notes TEXT,
    reviewed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_moderation_events_reviewed ON public.moderation_events(reviewed_at DESC);

-- ====================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ====================================================================

ALTER TABLE public.thoughts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.moderation_events ENABLE ROW LEVEL SECURITY;

-- Server-side service role has full access
CREATE POLICY "Service role full access on thoughts"
    ON public.thoughts FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role')
    WITH CHECK (auth.jwt() ->> 'role' = 'service_role');

CREATE POLICY "Service role full access on reports"
    ON public.reports FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role')
    WITH CHECK (auth.jwt() ->> 'role' = 'service_role');

-- Moderation Events Policies:
CREATE POLICY "Service role full access on moderation events"
    ON public.moderation_events FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role')
    WITH CHECK (auth.jwt() ->> 'role' = 'service_role');

-- ====================================================================
-- STORED FUNCTIONS: Increment reaction count safely
-- ====================================================================

CREATE OR REPLACE FUNCTION public.increment_reaction(p_thought_id UUID, p_reaction_type TEXT)
RETURNS VOID AS $$
BEGIN
    UPDATE public.thoughts
    SET reactions_count = jsonb_set(
        reactions_count,
        ARRAY[p_reaction_type],
        to_jsonb(COALESCE((reactions_count->>p_reaction_type)::int, 0) + 1)
    )
    WHERE id = p_thought_id;
END;
$$ LANGUAGE plpgsql SECURITY INVOKER;

REVOKE ALL ON public.thoughts, public.reactions, public.reports,
    public.moderation_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.thoughts, public.reactions,
    public.reports, public.moderation_events TO service_role;

REVOKE EXECUTE ON FUNCTION public.increment_reaction(uuid, text)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_reaction(uuid, text) TO service_role;
BEGIN;

-- All mutations below run as the server role and are atomic.
CREATE OR REPLACE FUNCTION public.record_supportive_reaction(p_thought_id uuid, p_reaction_type text)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE new_count integer;
BEGIN
  IF p_reaction_type NOT IN ('hear_you', 'not_alone', 'warmth', 'understand') THEN
    RAISE EXCEPTION 'Invalid reaction';
  END IF;
  UPDATE public.thoughts SET reactions_count = jsonb_set(
    reactions_count, ARRAY[p_reaction_type],
    to_jsonb(COALESCE((reactions_count->>p_reaction_type)::integer, 0) + 1)
  ) WHERE id = p_thought_id AND status = 'published'
  RETURNING (reactions_count->>p_reaction_type)::integer INTO new_count;
  IF NOT FOUND THEN RETURN NULL; END IF;
  INSERT INTO public.reactions (thought_id, reaction_type) VALUES (p_thought_id, p_reaction_type);
  RETURN new_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_thought_report(p_thought_id uuid, p_category text, p_description text)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE new_id uuid;
BEGIN
  PERFORM 1 FROM public.thoughts WHERE id = p_thought_id AND status = 'published' FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  INSERT INTO public.reports (thought_id, category, description)
    VALUES (p_thought_id, p_category, p_description) RETURNING id INTO new_id;
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.apply_thought_moderation(p_thought_id uuid, p_decision text, p_notes text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF p_decision NOT IN ('approved', 'removed', 'held') THEN RAISE EXCEPTION 'Invalid decision'; END IF;
  UPDATE public.thoughts SET
    status = CASE WHEN p_decision = 'approved' THEN 'published' ELSE p_decision END,
    published_at = CASE WHEN p_decision = 'approved' THEN now() ELSE published_at END
    WHERE id = p_thought_id;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.moderation_events (thought_id, moderation_category, decision, notes)
    VALUES (p_thought_id, 'admin_decision', p_decision, p_notes);
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.resolve_thought_report(p_report_id uuid, p_action text, p_notes text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE target_id uuid;
BEGIN
  IF p_action NOT IN ('dismiss', 'remove_content') THEN RAISE EXCEPTION 'Invalid action'; END IF;
  UPDATE public.reports SET status = CASE WHEN p_action = 'dismiss' THEN 'dismissed' ELSE 'actioned' END
    WHERE id = p_report_id AND status = 'pending' RETURNING thought_id INTO target_id;
  IF NOT FOUND THEN RETURN false; END IF;
  IF p_action = 'remove_content' THEN
    UPDATE public.thoughts SET status = 'removed' WHERE id = target_id;
  END IF;
  INSERT INTO public.moderation_events (thought_id, moderation_category, decision, notes)
    VALUES (target_id, 'report', CASE WHEN p_action = 'dismiss' THEN 'dismissed' ELSE 'removed' END, p_notes);
  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_supportive_reaction(uuid,text), public.record_thought_report(uuid,text,text),
  public.apply_thought_moderation(uuid,text,text), public.resolve_thought_report(uuid,text,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_supportive_reaction(uuid,text), public.record_thought_report(uuid,text,text),
  public.apply_thought_moderation(uuid,text,text), public.resolve_thought_report(uuid,text,text) TO service_role;

CREATE INDEX IF NOT EXISTS idx_thoughts_deletion_token_hash ON public.thoughts(deletion_token_hash);

COMMIT;
BEGIN;

CREATE TABLE IF NOT EXISTS public.request_rate_limits (
  bucket_key text PRIMARY KEY CHECK (char_length(bucket_key) <= 128),
  request_count integer NOT NULL CHECK (request_count > 0),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_request_rate_limits_expiry ON public.request_rate_limits(expires_at);
ALTER TABLE public.request_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.request_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.request_rate_limits TO service_role;

-- The counter is updated atomically across application instances. Only
-- pseudonymous, application-generated bucket keys are stored.
CREATE OR REPLACE FUNCTION public.consume_request_budget(
  p_bucket_key text, p_max_requests integer, p_window_seconds integer
)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  current_time_stamp timestamptz := clock_timestamp();
  current_count integer;
  expiration timestamptz;
BEGIN
  IF p_bucket_key IS NULL OR char_length(p_bucket_key) NOT BETWEEN 1 AND 128
     OR p_max_requests IS NULL OR p_max_requests NOT BETWEEN 1 AND 1000
     OR p_window_seconds IS NULL OR p_window_seconds NOT BETWEEN 1 AND 3600 THEN
    RAISE EXCEPTION 'Invalid request budget';
  END IF;

  INSERT INTO public.request_rate_limits AS buckets (bucket_key, request_count, expires_at)
    VALUES (p_bucket_key, 1, current_time_stamp + make_interval(secs => p_window_seconds))
  ON CONFLICT (bucket_key) DO UPDATE SET
    request_count = CASE WHEN buckets.expires_at <= current_time_stamp THEN 1
      ELSE LEAST(buckets.request_count + 1, p_max_requests + 1) END,
    expires_at = CASE WHEN buckets.expires_at <= current_time_stamp
      THEN current_time_stamp + make_interval(secs => p_window_seconds)
      ELSE buckets.expires_at END
  RETURNING request_count, expires_at INTO current_count, expiration;

  -- Opportunistic, bounded cleanup of expired buckets. Also schedule regular
  -- cleanup in the hosting environment for periods with no incoming traffic.
  IF random() < 0.01 THEN
    DELETE FROM public.request_rate_limits
    WHERE expires_at < current_time_stamp - interval '1 hour' AND bucket_key IN (
      SELECT bucket_key FROM public.request_rate_limits
      WHERE expires_at < current_time_stamp - interval '1 hour'
      LIMIT 100 FOR UPDATE SKIP LOCKED
    );
  END IF;

  IF current_count <= p_max_requests THEN RETURN 0; END IF;
  RETURN GREATEST(1, CEIL(EXTRACT(EPOCH FROM expiration - current_time_stamp))::integer);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.consume_request_budget(text,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_request_budget(text,integer,integer) TO service_role;

COMMIT;
BEGIN;
ALTER TABLE public.thoughts ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS thoughts_owner ON public.thoughts(owner_id,created_at DESC);
CREATE TABLE IF NOT EXISTS public.account_drafts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 content text NOT NULL CHECK (length(content) BETWEEN 1 AND 100000),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS drafts_owner ON public.account_drafts(owner_id,created_at DESC);
CREATE TABLE IF NOT EXISTS public.account_bookmarks (
 owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 thought_id uuid NOT NULL REFERENCES public.thoughts(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner_id,thought_id)
);
ALTER TABLE public.account_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_bookmarks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_bookmarks,public.account_drafts FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,DELETE ON public.account_bookmarks,public.account_drafts TO service_role;
COMMIT;
