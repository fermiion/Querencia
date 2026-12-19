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
