-- Servant attendance is distinct from kid attendance and Director-only.
CREATE TABLE public.servant_attendance_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id uuid NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  date date NOT NULL,
  locked boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (season_id, date)
);
CREATE TABLE public.servant_attendance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day_id uuid NOT NULL REFERENCES public.servant_attendance_days(id) ON DELETE CASCADE,
  -- Keep the saved roll call if a registration/account is later removed.
  servant_registration_id uuid REFERENCES public.servant_registrations(id) ON DELETE SET NULL,
  full_name text NOT NULL CHECK (length(trim(full_name)) > 0),
  status text NOT NULL DEFAULT 'unmarked'
    CHECK (status IN ('unmarked', 'on_time', 'late', 'absent', 'excused')),
  excuse text,
  marked_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  marked_at timestamptz,
  CONSTRAINT servant_attendance_excuse CHECK (
    CASE WHEN status = 'excused' THEN excuse IS NOT NULL AND length(trim(excuse)) BETWEEN 1 AND 1000
         ELSE excuse IS NULL END
  ),
  UNIQUE (day_id, servant_registration_id)
);
CREATE INDEX servant_attendance_registration_idx ON public.servant_attendance_records(servant_registration_id);
CREATE INDEX servant_attendance_marker_idx ON public.servant_attendance_records(marked_by);
CREATE INDEX servant_attendance_creator_idx ON public.servant_attendance_days(created_by);

ALTER TABLE public.servant_attendance_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.servant_attendance_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.servant_attendance_days, public.servant_attendance_records FROM anon, authenticated;
GRANT SELECT ON public.servant_attendance_days, public.servant_attendance_records TO authenticated;
GRANT UPDATE (locked) ON public.servant_attendance_days TO authenticated;
GRANT UPDATE (status, excuse) ON public.servant_attendance_records TO authenticated;
CREATE POLICY "director read servant attendance days" ON public.servant_attendance_days
  FOR SELECT TO authenticated USING (public.has_role('director'));
CREATE POLICY "director lock servant attendance days" ON public.servant_attendance_days
  FOR UPDATE TO authenticated USING (public.has_role('director')) WITH CHECK (public.has_role('director'));
CREATE POLICY "director read servant attendance" ON public.servant_attendance_records
  FOR SELECT TO authenticated USING (public.has_role('director'));
CREATE POLICY "director mark servant attendance" ON public.servant_attendance_records
  FOR UPDATE TO authenticated USING (public.has_role('director')) WITH CHECK (public.has_role('director'));

CREATE FUNCTION public.guard_servant_attendance_mark() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $function$
DECLARE is_locked boolean;
BEGIN
  -- Row locking serializes a mark with locking the day. A locked day never changes.
  SELECT locked INTO is_locked FROM servant_attendance_days WHERE id = old.day_id FOR SHARE;
  -- Allow FK cleanup when a registration is removed; callers cannot write identity columns.
  IF (new.day_id, new.full_name) IS DISTINCT FROM (old.day_id, old.full_name)
     OR (new.servant_registration_id IS DISTINCT FROM old.servant_registration_id
         AND new.servant_registration_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Attendance identity cannot change' USING ERRCODE = '23514';
  END IF;
  IF (new.status, new.excuse) IS DISTINCT FROM (old.status, old.excuse) THEN
    IF is_locked THEN RAISE EXCEPTION 'This attendance day is locked. Reopen it first.' USING ERRCODE = '55000'; END IF;
    new.excuse := nullif(trim(new.excuse), '');
    new.marked_by := auth.uid();
    new.marked_at := now();
  END IF;
  RETURN new;
END;
$function$;
CREATE TRIGGER servant_attendance_mark_guard BEFORE UPDATE ON public.servant_attendance_records
  FOR EACH ROW EXECUTE FUNCTION public.guard_servant_attendance_mark();
REVOKE ALL ON FUNCTION public.guard_servant_attendance_mark() FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.refresh_servant_attendance_roster(p_day uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
DECLARE d servant_attendance_days; added integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role('director') THEN
    RAISE EXCEPTION 'Only Directors can manage servant attendance' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO d FROM servant_attendance_days WHERE id = p_day FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Attendance day not found' USING ERRCODE = 'P0002'; END IF;
  IF d.locked THEN RAISE EXCEPTION 'This attendance day is locked. Reopen it first.' USING ERRCODE = '55000'; END IF;
  INSERT INTO servant_attendance_records(day_id, servant_registration_id, full_name)
    SELECT d.id, r.id, r.full_name FROM servant_registrations r
    WHERE r.season_id = d.season_id AND r.is_serving
    ON CONFLICT (day_id, servant_registration_id) DO NOTHING;
  GET DIAGNOSTICS added = ROW_COUNT;
  RETURN added;
END;
$function$;
REVOKE ALL ON FUNCTION public.refresh_servant_attendance_roster(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.refresh_servant_attendance_roster(uuid) TO authenticated;

CREATE FUNCTION public.create_servant_attendance_day(p_date date) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
DECLARE season uuid; day uuid; is_locked boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role('director') THEN
    RAISE EXCEPTION 'Only Directors can manage servant attendance' USING ERRCODE = '42501';
  END IF;
  IF p_date IS NULL THEN RAISE EXCEPTION 'Choose a date' USING ERRCODE = '22023'; END IF;
  SELECT id INTO season FROM seasons WHERE is_current FOR SHARE;
  IF season IS NULL THEN RAISE EXCEPTION 'There is no current season' USING ERRCODE = '55000'; END IF;
  INSERT INTO servant_attendance_days(season_id, date, created_by) VALUES (season, p_date, auth.uid())
    ON CONFLICT (season_id, date) DO NOTHING;
  SELECT id, locked INTO day, is_locked FROM servant_attendance_days WHERE season_id = season AND date = p_date FOR UPDATE;
  IF NOT is_locked THEN PERFORM refresh_servant_attendance_roster(day); END IF;
  RETURN day;
END;
$function$;
REVOKE ALL ON FUNCTION public.create_servant_attendance_day(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_servant_attendance_day(date) TO authenticated;
