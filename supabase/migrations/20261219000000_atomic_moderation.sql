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
