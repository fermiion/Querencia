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
