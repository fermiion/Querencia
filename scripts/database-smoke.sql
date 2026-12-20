-- Run on a disposable PostgreSQL instance only. Emulate Supabase's built-in roles.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
\ir ../supabase/schema.sql
BEGIN;
SET LOCAL ROLE service_role;
DO $$
DECLARE
  entry uuid;
  report uuid;
BEGIN
  IF has_table_privilege('anon', 'public.thoughts', 'SELECT')
    OR has_table_privilege('authenticated', 'public.reports', 'INSERT')
    OR has_function_privilege('anon', 'public.apply_thought_moderation(uuid,text,text)', 'EXECUTE')
  THEN RAISE EXCEPTION 'Unexpected client permissions'; END IF;
  INSERT INTO public.thoughts (content, content_hash, deletion_token_hash, status)
    VALUES ('Test reflection', 'test', 'test', 'held') RETURNING id INTO entry;
  IF public.record_supportive_reaction(entry,'warmth') IS NOT NULL THEN RAISE EXCEPTION 'Held item visible'; END IF;
  IF public.apply_thought_moderation(entry,'approved',NULL) IS NOT TRUE THEN RAISE EXCEPTION 'Approval failed'; END IF;
  IF public.record_supportive_reaction(entry,'warmth') IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'Reaction failed'; END IF;
  report := public.record_thought_report(entry,'spam',NULL);
  IF public.resolve_thought_report(report,'remove_content',NULL) IS NOT TRUE THEN RAISE EXCEPTION 'Report failed'; END IF;
  IF NOT EXISTS (SELECT FROM public.thoughts WHERE id = entry AND status = 'removed') THEN RAISE EXCEPTION 'Removal failed'; END IF;
  IF public.consume_request_budget('test',1,60) IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'Initial request rejected'; END IF;
  IF public.consume_request_budget('test',1,60) <= 0 THEN RAISE EXCEPTION 'Budget not enforced'; END IF;
END;
$$;
RESET ROLE;
DO $$
DECLARE
  person uuid := gen_random_uuid();
  post uuid;
BEGIN
  IF has_table_privilege('anon','public.account_drafts','SELECT')
    OR has_table_privilege('authenticated','public.account_bookmarks','SELECT')
  THEN RAISE EXCEPTION 'Account data exposed'; END IF;
  INSERT INTO auth.users VALUES (person);
  INSERT INTO public.thoughts(content,content_hash,deletion_token_hash,status,owner_id)
    VALUES ('Owned reflection','owned','private','published',person) RETURNING id INTO post;
  INSERT INTO public.account_drafts(owner_id,content) VALUES(person,'private');
  INSERT INTO public.account_bookmarks(owner_id,thought_id) VALUES(person,post);
  DELETE FROM auth.users WHERE id=person;
  IF EXISTS(SELECT FROM public.thoughts WHERE id=post)
    OR EXISTS(SELECT FROM public.account_drafts WHERE owner_id=person)
    OR EXISTS(SELECT FROM public.account_bookmarks WHERE owner_id=person)
  THEN RAISE EXCEPTION 'Account cleanup failed'; END IF;
END $$;
ROLLBACK;
