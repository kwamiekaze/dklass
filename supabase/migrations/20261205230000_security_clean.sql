-- Security scan cleanup. Keeps every feature working while tightening the rules the scanner flagged.

-- 1+2. Leaderboard: high scores stay public, but through one function that never exposes user ids
--      or guest emails. Players can still read their own rows directly.
CREATE OR REPLACE FUNCTION public.get_game_leaderboard()
RETURNS TABLE(player_key text, display_name text, level_id text, score integer, grade text, difficulty text, is_mine boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT 'u:' || md5(g.user_id::text), g.display_name, g.level_id, g.score, g.grade, g.difficulty,
         (auth.uid() IS NOT NULL AND g.user_id = auth.uid())
  FROM public.game_scores g
  UNION ALL
  SELECT * FROM (
    SELECT 'guest:' || s.id::text, s.display_name, s.level_id, s.score, s.grade, s.difficulty, false
    FROM public.guest_scores s
    ORDER BY s.score DESC
    LIMIT 500
  ) gs
$function$;
REVOKE ALL ON FUNCTION public.get_game_leaderboard() FROM public;
GRANT EXECUTE ON FUNCTION public.get_game_leaderboard() TO anon, authenticated;

DROP POLICY IF EXISTS "Public leaderboard read" ON public.game_scores;
DROP POLICY IF EXISTS "Users read own scores" ON public.game_scores;
CREATE POLICY "Users read own scores" ON public.game_scores
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Anyone can read guest scores for leaderboard" ON public.guest_scores;

-- 3. profile-media: owners see their own files. Others only when they are actually connected:
--    staff/admin, an instructor and a student who share a lesson or link, or a linked family account.
CREATE OR REPLACE FUNCTION public.can_view_profile_media(_owner uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT _owner IS NOT NULL AND auth.uid() IS NOT NULL AND (
    _owner = auth.uid()
    OR _owner = public.acting_user_id()
    OR public.is_staff_or_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.account_links al
      WHERE (al.canonical_user_id = _owner AND al.alias_user_id = auth.uid())
         OR (al.alias_user_id = _owner AND al.canonical_user_id = auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE (s.instructor_id = _owner AND s.student_id IN (auth.uid(), public.acting_user_id()))
         OR (s.student_id = _owner AND s.instructor_id = auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.instructor_students ist
      WHERE (ist.instructor_id = _owner AND ist.student_id IN (auth.uid(), public.acting_user_id()))
         OR (ist.student_id = _owner AND ist.instructor_id = auth.uid())
    )
  )
$function$;
REVOKE ALL ON FUNCTION public.can_view_profile_media(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_view_profile_media(uuid) TO authenticated;

DROP POLICY IF EXISTS "View own or permitted profile media" ON storage.objects;
CREATE POLICY "View own or permitted profile media" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'profile-media'
    AND public.can_view_profile_media(
      CASE WHEN (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           THEN ((storage.foldername(name))[1])::uuid END
    )
  );

-- 5. admin_search_leads: same results, no dynamic SQL.
CREATE OR REPLACE FUNCTION public.admin_search_leads(p_search text DEFAULT NULL::text, p_source text DEFAULT NULL::text, p_sort text DEFAULT 'default'::text, p_dir text DEFAULT 'desc'::text, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0, p_start_from date DEFAULT NULL::date, p_start_to date DEFAULT NULL::date, p_status text DEFAULT NULL::text, p_zone text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, created_at timestamp with time zone, full_name text, email text, phone text, student_first_name text, student_last_name text, guardian_name text, guardian_first_name text, guardian_last_name text, guardian_email text, guardian_phone text, start_date date, source_page integer, source_index integer, import_source text, import_key text, source_status text, source_location text, source_zone text, source_account_created_on date, lead_status text, notes text, total_count bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE
  v_q text := nullif(btrim(coalesce(p_search, '')), '');
  v_src text := nullif(btrim(coalesce(p_source, '')), '');
  v_status text := nullif(btrim(coalesce(p_status, '')), '');
  v_zone text := nullif(btrim(coalesce(p_zone, '')), '');
  v_sort text := lower(coalesce(p_sort, 'default'));
  v_asc boolean := lower(coalesce(p_dir, 'desc')) = 'asc';
  v_limit int := greatest(1, least(coalesce(p_limit, 50), 500));
  v_offset int := greatest(0, coalesce(p_offset, 0));
BEGIN
  IF NOT public.is_staff_or_admin(auth.uid()) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  IF v_sort NOT IN ('default','source_index','start_date','student_name','created_at','source_account_created_on') THEN
    v_sort := 'default';
  END IF;

  RETURN QUERY
  WITH filtered AS (
    SELECT l.* FROM public.leads l
    WHERE (v_q IS NULL OR (
            coalesce(l.full_name,'') || ' ' ||
            coalesce(l.student_first_name,'') || ' ' || coalesce(l.student_last_name,'') || ' ' ||
            coalesce(l.email,'') || ' ' || coalesce(l.phone,'') || ' ' ||
            coalesce(l.guardian_name,'') || ' ' ||
            coalesce(l.guardian_first_name,'') || ' ' || coalesce(l.guardian_last_name,'') || ' ' ||
            coalesce(l.guardian_email,'') || ' ' || coalesce(l.guardian_phone,'') || ' ' ||
            coalesce(l.source_location,'') || ' ' || coalesce(l.source_zone,'') || ' ' ||
            coalesce(l.source_status,'')
          ) ILIKE '%' || v_q || '%')
      AND (v_src IS NULL
           OR (v_src = 'imported' AND l.import_source IS NOT NULL)
           OR (v_src = 'manual' AND l.import_source IS NULL)
           OR (l.import_source = v_src))
      AND (p_start_from IS NULL OR (l.start_date IS NOT NULL AND l.start_date >= p_start_from))
      AND (p_start_to IS NULL OR (l.start_date IS NOT NULL AND l.start_date <= p_start_to))
      AND (v_status IS NULL OR lower(btrim(coalesce(l.source_status,''))) = lower(btrim(v_status)))
      AND (v_zone IS NULL OR lower(btrim(coalesce(l.source_zone,''))) = lower(btrim(v_zone)))
  ), counted AS (SELECT count(*) AS c FROM filtered)
  SELECT f.id, f.created_at, f.full_name, f.email, f.phone,
         f.student_first_name, f.student_last_name,
         f.guardian_name, f.guardian_first_name, f.guardian_last_name,
         f.guardian_email, f.guardian_phone,
         f.start_date, f.source_page, f.source_index, f.import_source, f.import_key,
         f.source_status, f.source_location, f.source_zone, f.source_account_created_on,
         f.lead_status, f.notes, counted.c
  FROM filtered f CROSS JOIN counted
  ORDER BY
    CASE WHEN v_sort IN ('default','start_date') AND v_asc THEN f.start_date END ASC NULLS LAST,
    CASE WHEN v_sort IN ('default','start_date') AND NOT v_asc THEN f.start_date END DESC NULLS LAST,
    CASE WHEN v_sort IN ('default','source_account_created_on') AND v_asc THEN f.source_account_created_on END ASC NULLS LAST,
    CASE WHEN v_sort IN ('default','source_account_created_on') AND NOT v_asc THEN f.source_account_created_on END DESC NULLS LAST,
    CASE WHEN v_sort = 'student_name' AND v_asc THEN lower(coalesce(nullif(btrim(coalesce(f.student_last_name,'') || ' ' || coalesce(f.student_first_name,'')),''), f.full_name, '')) END ASC NULLS LAST,
    CASE WHEN v_sort = 'student_name' AND NOT v_asc THEN lower(coalesce(nullif(btrim(coalesce(f.student_last_name,'') || ' ' || coalesce(f.student_first_name,'')),''), f.full_name, '')) END DESC NULLS LAST,
    CASE WHEN v_sort = 'created_at' AND v_asc THEN f.created_at END ASC NULLS LAST,
    CASE WHEN v_sort = 'created_at' AND NOT v_asc THEN f.created_at END DESC NULLS LAST,
    CASE WHEN v_sort = 'default' THEN f.source_index END ASC NULLS LAST,
    CASE WHEN v_sort = 'source_index' AND v_asc THEN f.source_index END ASC NULLS LAST,
    CASE WHEN v_sort = 'source_index' AND NOT v_asc THEN f.source_index END DESC NULLS LAST,
    f.created_at DESC
  LIMIT v_limit OFFSET v_offset;
END;
$function$;

-- 6-9. Email queue helpers: pinned search path, and only the backend (service role) may call them.
ALTER FUNCTION public.enqueue_email(text, jsonb) SET search_path = public, pgmq;
ALTER FUNCTION public.read_email_batch(text, integer, integer) SET search_path = public, pgmq;
ALTER FUNCTION public.delete_email(text, bigint) SET search_path = public, pgmq;
ALTER FUNCTION public.move_to_dlq(text, text, bigint, jsonb) SET search_path = public, pgmq;
REVOKE EXECUTE ON FUNCTION public.enqueue_email(text, jsonb) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.read_email_batch(text, integer, integer) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_email(text, bigint) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_email(text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.read_email_batch(text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.delete_email(text, bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb) TO service_role;

-- 10. Game feedback: still open to everyone, but every row is checked.
DROP POLICY IF EXISTS "Anyone can submit feedback" ON public.game_feedback;
CREATE POLICY "Anyone can submit feedback" ON public.game_feedback
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    category IN ('feature', 'bug', 'general')
    AND char_length(message) BETWEEN 1 AND 2000
    AND (rating IS NULL OR rating BETWEEN 1 AND 5)
    AND (email IS NULL OR char_length(email) <= 200)
    AND (user_id IS NULL OR user_id = auth.uid())
  );

-- 11. Contact form goes through the submit-contact backend function, so the browser never inserts directly.
DROP POLICY IF EXISTS "Anyone can submit contact form" ON public.contact_submissions;

-- 12-13. Contact and ID files are uploaded by the backend function only.
DROP POLICY IF EXISTS "Anyone can upload attachments" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can upload ID files" ON storage.objects;

-- 14. Analytics: still open to visitors, but each event is checked.
DROP POLICY IF EXISTS "Anyone can insert analytics events" ON public.analytics_events;
CREATE POLICY "Anyone can insert analytics events" ON public.analytics_events
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    char_length(event_type) BETWEEN 1 AND 50
    AND char_length(session_id) BETWEEN 1 AND 200
    AND (user_id IS NULL OR user_id = auth.uid())
    AND (path IS NULL OR char_length(path) <= 2000)
    AND (user_agent IS NULL OR char_length(user_agent) <= 1000)
    AND (metadata IS NULL OR pg_column_size(metadata) <= 8000)
  );

-- 17-20. Public buckets: files stay reachable by their public links; only listing is limited.
DROP POLICY IF EXISTS "Anyone can view attachments" ON storage.objects;
CREATE POLICY "Staff can view attachments" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'contact-attachments' AND public.is_staff_or_admin(auth.uid()));

DROP POLICY IF EXISTS "Anyone can view avatars" ON storage.objects;
CREATE POLICY "Users can view own avatar files" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (auth.uid())::text);

DROP POLICY IF EXISTS "Anyone can view question images" ON storage.objects;
CREATE POLICY "Staff can view question image files" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'permit-question-images' AND public.is_staff_or_admin(auth.uid()));

DROP POLICY IF EXISTS "Anyone can view media files" ON storage.objects;
CREATE POLICY "Admins can view media files" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'media' AND public.has_role(auth.uid(), 'admin'::public.app_role));
