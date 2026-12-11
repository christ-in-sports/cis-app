-- Delete only a Director-selected day; its existing FK cascade removes its marks.
-- Closed days can also be deleted. Registrations and other days are preserved.
GRANT DELETE ON public.servant_attendance_days TO authenticated;
CREATE POLICY "director delete servant attendance days"
  ON public.servant_attendance_days FOR DELETE TO authenticated
  USING (public.has_role('director'));
