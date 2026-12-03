-- Batch scheduling: many sessions for one student in one go, one summary email.

ALTER TABLE public.sessions ADD COLUMN IF NOT EXISTS batch_id uuid;
CREATE INDEX IF NOT EXISTS sessions_batch_id_idx ON public.sessions (batch_id) WHERE batch_id IS NOT NULL;

-- _items: [{ "starts_at": iso, "duration_minutes": int, "pickup_time": iso|null }, ...]
-- _details: { session_type, pickup_address, dropoff_address, note_for_student, note_for_instructor, dds_location }
CREATE OR REPLACE FUNCTION public.create_sessions_batch_admin(
  _student_id uuid,
  _instructor_id uuid,
  _items jsonb,
  _details jsonb DEFAULT '{}'::jsonb,
  _is_pending boolean DEFAULT false,
  _override_conflicts boolean DEFAULT false
)
RETURNS SETOF public.sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _batch uuid := gen_random_uuid();
  _item jsonb;
  _start timestamptz;
  _dur integer;
  _session public.sessions;
  _first_id uuid;
  _count integer := 0;
  _type text := COALESCE(NULLIF(_details->>'session_type', ''), 'driving');
  _student_name text;
  _instructor_name text;
  _first_label text;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF _is_pending THEN
    IF NOT public.is_staff_or_admin(_uid) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  ELSE
    IF NOT public.has_role(_uid, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  END IF;
  IF _override_conflicts IS TRUE AND NOT public.has_role(_uid, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Only admins can override schedule conflicts' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF _items IS NULL OR jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) = 0 THEN
    RAISE EXCEPTION 'At least one date is required';
  END IF;

  FOR _item IN SELECT value FROM jsonb_array_elements(_items) ORDER BY (value->>'starts_at')::timestamptz LOOP
    _start := date_trunc('minute', (_item->>'starts_at')::timestamptz);
    _dur := (_item->>'duration_minutes')::integer;
    IF _start IS NULL THEN RAISE EXCEPTION 'Each date needs a start time'; END IF;
    IF _dur IS NULL OR _dur <= 0 THEN RAISE EXCEPTION 'duration_minutes must be a positive integer'; END IF;

    INSERT INTO public.sessions (
      student_id, instructor_id, starts_at, ends_at, duration_minutes, status, created_by,
      conflict_override, batch_id, session_type, pickup_address, dropoff_address,
      note_for_student, note_for_instructor, dds_location, pickup_time
    ) VALUES (
      _student_id, _instructor_id, _start,
      date_trunc('minute', _start + make_interval(mins => _dur)), _dur,
      CASE WHEN _is_pending THEN 'pending' ELSE 'scheduled' END, _uid,
      COALESCE(_override_conflicts, false), _batch, _type,
      NULLIF(btrim(_details->>'pickup_address'), ''),
      NULLIF(btrim(_details->>'dropoff_address'), ''),
      NULLIF(btrim(_details->>'note_for_student'), ''),
      NULLIF(btrim(_details->>'note_for_instructor'), ''),
      CASE WHEN _type = 'testing' THEN NULLIF(_details->>'dds_location', '') END,
      CASE WHEN _type = 'testing' THEN NULLIF(_item->>'pickup_time', '')::timestamptz END
    )
    RETURNING * INTO _session;

    IF _first_id IS NULL THEN
      _first_id := _session.id;
      _first_label := to_char(_session.starts_at AT TIME ZONE 'America/New_York', 'Mon DD, YYYY');
    END IF;
    _count := _count + 1;
    RETURN NEXT _session;
  END LOOP;

  SELECT COALESCE(full_name, first_name || ' ' || last_name, email, 'Student') INTO _student_name FROM profiles WHERE id = _student_id;
  SELECT COALESCE(full_name, first_name || ' ' || last_name, email, 'Instructor') INTO _instructor_name FROM profiles WHERE id = _instructor_id;

  -- One notification each. The email dispatcher turns it into one email listing every date.
  INSERT INTO notifications (user_id, title, message, type, severity, session_id, link, dedupe_key)
  VALUES
    (_student_id,
     CASE WHEN _is_pending THEN format('%s Sessions Held', _count) ELSE format('%s Sessions Scheduled', _count) END,
     format('%s sessions with %s starting %s.', _count, _instructor_name, _first_label),
     'sessions_batch_scheduled', 'info', _first_id, '/student', 'batch:' || _batch || ':' || _student_id),
    (_instructor_id,
     format('%s Sessions Assigned', _count),
     format('%s sessions with %s starting %s.', _count, _student_name, _first_label),
     'sessions_batch_scheduled', 'info', _first_id, '/instructor', 'batch:' || _batch || ':' || _instructor_id)
  ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;

  RETURN;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_sessions_batch_admin(uuid, uuid, jsonb, jsonb, boolean, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_sessions_batch_admin(uuid, uuid, jsonb, jsonb, boolean, boolean) TO authenticated;

-- Batch sessions get the one summary notification above, not one per session.
-- Split the participants trigger so the INSERT half skips rows that carry a batch_id.
DROP TRIGGER IF EXISTS session_notifications_trigger ON public.sessions;
DROP TRIGGER IF EXISTS session_notifications_insert_trigger ON public.sessions;
DROP TRIGGER IF EXISTS session_notifications_update_trigger ON public.sessions;
CREATE TRIGGER session_notifications_insert_trigger
  AFTER INSERT ON public.sessions
  FOR EACH ROW WHEN (NEW.batch_id IS NULL)
  EXECUTE FUNCTION public.notify_session_participants();
CREATE TRIGGER session_notifications_update_trigger
  AFTER UPDATE ON public.sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_session_participants();
