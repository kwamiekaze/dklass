-- Profile media: own files, staff/instructors, or staff/instructor photos (shown to their students)
DROP POLICY IF EXISTS "Authenticated can view profile media" ON storage.objects;
CREATE POLICY "View own or permitted profile media" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'profile-media' AND (
    (storage.foldername(name))[1] = (select auth.uid())::text
    OR public.is_staff_or_admin((select auth.uid()))
    OR public.has_role((select auth.uid()), 'instructor')
    OR EXISTS (
      SELECT 1 FROM public.user_roles r
      WHERE r.user_id::text = (storage.foldername(name))[1]
        AND r.role IN ('admin','staff','instructor')
    )
  )
);

-- Analytics sessions: visitors can only write sessions that are anonymous or their own
DROP POLICY IF EXISTS "Anyone can insert analytics sessions" ON public.analytics_sessions;
DROP POLICY IF EXISTS "Anyone can update analytics sessions" ON public.analytics_sessions;
CREATE POLICY "Visitors insert own analytics sessions" ON public.analytics_sessions
FOR INSERT TO anon, authenticated
WITH CHECK (user_id IS NULL OR user_id = auth.uid());
CREATE POLICY "Visitors update own analytics sessions" ON public.analytics_sessions
FOR UPDATE TO anon, authenticated
USING (user_id IS NULL OR user_id = auth.uid())
WITH CHECK (user_id IS NULL OR user_id = auth.uid());

-- Game scores: public leaderboard (names, scores, grades only)
DROP POLICY IF EXISTS "Signed-in users can read leaderboard" ON public.game_scores;
CREATE POLICY "Public leaderboard read" ON public.game_scores
FOR SELECT TO anon, authenticated USING (true);
GRANT SELECT ON public.game_scores TO anon;