BEGIN;

DROP POLICY IF EXISTS "Public can view published thoughts" ON public.thoughts;
DROP POLICY IF EXISTS "Public can view reactions" ON public.reactions;
DROP POLICY IF EXISTS "Public can insert reactions" ON public.reactions;
DROP POLICY IF EXISTS "Public can insert reports" ON public.reports;

REVOKE ALL ON public.thoughts, public.reactions, public.reports,
    public.moderation_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.thoughts, public.reactions,
    public.reports, public.moderation_events TO service_role;

ALTER FUNCTION public.increment_reaction(uuid, text) SECURITY INVOKER;
REVOKE EXECUTE ON FUNCTION public.increment_reaction(uuid, text)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_reaction(uuid, text) TO service_role;

COMMIT;
