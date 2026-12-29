-- Roster management becomes Director-only (docs/decisions.md, 2026-12-29).
--
-- Admin keeps viewing the CISers roster, kids, registrations and kid photos
-- (can_read_kid() and the read policies are unchanged), but only a Director
-- may now:
--   * read, record or remove payments
--   * record or clear consent
--   * add, edit or remove kids and registrations, attach a kid to a parent
--     account, look a parent up by email, and upload or replace a kid photo
--   * stage and commit a CSV roster import
--
-- Parents' own paths are unchanged: register_kid(), reading their own kids'
-- payments, and setting their own kid's photo. Functions keep their
-- signatures, SECURITY DEFINER and grants; only the role check narrows.

ALTER POLICY "read payments" ON "public"."payments" TO "authenticated" USING ((public.has_role('director') OR (EXISTS ( SELECT 1
   FROM (registrations r
     JOIN kids k ON ((k.id = r.kid_id)))
  WHERE ((r.id = payments.registration_id) AND (k.parent_user_id = auth.uid()))))));

ALTER POLICY "admin manage kids" ON "public"."kids" TO "authenticated" USING (public.has_role('director')) WITH CHECK (public.has_role('director'));
ALTER POLICY "admin manage kids" ON "public"."kids" RENAME TO "director manage kids";

ALTER POLICY "admin manage registrations" ON "public"."registrations" TO "authenticated" USING (public.has_role('director')) WITH CHECK (public.has_role('director'));
ALTER POLICY "admin manage registrations" ON "public"."registrations" RENAME TO "director manage registrations";

ALTER POLICY "admin manage import batches" ON "public"."import_batches" TO "authenticated" USING (public.has_role('director')) WITH CHECK (public.has_role('director'));
ALTER POLICY "admin manage import batches" ON "public"."import_batches" RENAME TO "director manage import batches";

ALTER POLICY "admin manage import rows" ON "public"."import_rows" TO "authenticated" USING (public.has_role('director')) WITH CHECK (public.has_role('director'));
ALTER POLICY "admin manage import rows" ON "public"."import_rows" RENAME TO "director manage import rows";

-- Uploading a kid photo is part of editing a kid: Director or the kid's Parent.
ALTER POLICY "upload kid photos" ON "storage"."objects" TO "authenticated" WITH CHECK (((bucket_id = 'kid-photos'::text) AND (public.has_role('director') OR has_role('parent'::app_role)) AND (owner_id = (( SELECT auth.uid() AS uid))::text) AND (name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$'::text)));

ALTER POLICY "delete unreferenced kid photos" ON "storage"."objects" TO "authenticated" USING (((bucket_id = 'kid-photos'::text) AND (NOT kid_photo_attached(name)) AND (public.has_role('director') OR (owner_id = (( SELECT auth.uid() AS uid))::text))));

CREATE OR REPLACE FUNCTION public.record_payments(p_registration_ids uuid[], p_amount_cents integer, p_method text)
 RETURNS TABLE(payment_id uuid, registration_id uuid, amount_cents integer, method text, received_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- The RETURNS TABLE names double as plpgsql variables; prefer the column.
#variable_conflict use_column
declare
  v_wanted integer;
  v_found integer;
begin
  -- SECURITY DEFINER bypasses the caller's RLS, so the check has to be here.
  if not public.has_role('director') then
    raise exception 'Only a Director may record payments'
      using errcode = '42501';
  end if;

  if p_registration_ids is null or array_length(p_registration_ids, 1) is null then
    raise exception 'No registrations given'
      using errcode = '22023';
  end if;

  -- Checked before inserting rather than by comparing row counts afterwards:
  -- the FK would reject an unknown id anyway, but as a 23503 that reads like a
  -- bug. A stale screen is the realistic cause, so say that.
  select count(distinct id), (select count(distinct x) from unnest(p_registration_ids) x)
    into v_found, v_wanted
    from registrations
   where id = any(p_registration_ids);

  if v_found <> v_wanted then
    raise exception 'Some registrations no longer exist'
      using errcode = 'P0002';
  end if;

  -- The amount and method CHECKs reject bad input with 23514. Duplicate ids in
  -- the array are collapsed, so a double-tick never records a payment twice.
  return query
  insert into payments as p (registration_id, amount_cents, method, received_at, recorded_by)
  select distinct ids.id, p_amount_cents, p_method, now(), auth.uid()
    from unnest(p_registration_ids) as ids(id)
  returning p.id, p.registration_id, p.amount_cents, p.method, p.received_at;
end $function$
;

CREATE OR REPLACE FUNCTION public.delete_payment(p_payment_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_registration_id uuid;
begin
  if not public.has_role('director') then
    raise exception 'Only a Director may remove payments'
      using errcode = '42501';
  end if;

  delete from payments
   where id = p_payment_id
  returning registration_id into v_registration_id;

  if v_registration_id is null then
    raise exception 'That payment no longer exists'
      using errcode = 'P0002';
  end if;

  return v_registration_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.set_registrations_consent(p_registration_ids uuid[], p_received boolean)
 RETURNS TABLE(registration_id uuid, consent_given_at timestamp with time zone, consent_by_user_id uuid)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_updated integer;
begin
  -- SECURITY DEFINER bypasses the caller's RLS, so the check has to be here.
  if not public.has_role('director') then
    raise exception 'Only a Director may record consent'
      using errcode = '42501';
  end if;

  if p_registration_ids is null or array_length(p_registration_ids, 1) is null then
    raise exception 'No registrations given'
      using errcode = '22023';
  end if;

  return query
  update registrations r
     set consent_given_at   = case when p_received then now() else null end,
         consent_by_user_id = case when p_received then auth.uid() else null end
   where r.id = any(p_registration_ids)
  returning r.id, r.consent_given_at, r.consent_by_user_id;

  get diagnostics v_updated = row_count;

  -- Fewer rows than ids means at least one no longer exists -- a stale screen,
  -- or a registration removed between render and click. Raised rather than
  -- quietly succeeding, because the whole statement rolls back and the Admin
  -- would otherwise believe every form they just ticked had been recorded.
  if v_updated <> array_length(p_registration_ids, 1) then
    raise exception 'Some registrations no longer exist'
      using errcode = 'P0002';
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.set_kid_photo(p_kid uuid, p_path text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not (
    public.has_role('director')
    or (
      public.has_role('parent')
      and exists (
        select 1 from kids k
         where k.id = p_kid
           and k.parent_user_id = auth.uid()
      )
    )
  ) then
    raise exception 'Kid not found'
      using errcode = '42501';
  end if;

  return public.attach_kid_photo(p_kid, p_path);
end $function$
;

CREATE OR REPLACE FUNCTION public.find_parent_account(p_email text)
RETURNS TABLE(id uuid, display_name text, email text, is_parent boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role('director') THEN
    RAISE EXCEPTION 'Only a Director can look up a parent account' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT p.id, p.display_name, p.email,
           EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.id AND r.role = 'parent')
    FROM public.profiles p WHERE p.email = lower(trim(p_email));
END;
$function$;

CREATE OR REPLACE FUNCTION public.import_commit(p_batch_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_batch       import_batches;
  v_row         import_rows;
  v_kid_id      uuid;
  v_match_count integer;
  v_first       text;
  v_last        text;
  v_dob         date;
  v_inserted    integer := 0;
  v_updated     integer := 0;
  v_ambiguous   integer := 0;
begin
  if not public.has_role('director') then
    raise exception 'Only a Director may commit an import'
      using errcode = '42501';
  end if;

  update import_batches
     set status = 'committing'
   where id = p_batch_id
     and status = 'ready'
  returning * into v_batch;

  if v_batch.id is null then
    raise exception 'Import batch % is not ready to commit', p_batch_id
      using errcode = '55000';
  end if;

  for v_row in
    select *
      from import_rows
     where batch_id = p_batch_id
       and parsed is not null
     order by row_number
  loop
    v_first := v_row.parsed -> 'kid' ->> 'first_name';
    v_last  := v_row.parsed -> 'kid' ->> 'last_name';
    v_dob   := (v_row.parsed -> 'kid' ->> 'dob')::date;

    select count(*), (array_agg(k.id order by k.id))[1]
      into v_match_count, v_kid_id
      from kids k
     where lower(trim(k.first_name)) = lower(trim(v_first))
       and lower(trim(k.last_name))  = lower(trim(v_last))
       and k.dob = v_dob;

    if v_match_count > 1 then
      update import_rows
         set action = 'error',
             matched_kid_id = null,
             errors = errors || jsonb_build_array(jsonb_build_object(
               'row', v_row.row_number,
               'column', null,
               'field', null,
               'message', format(
                 'Matches %s existing kids with the same name and date of birth; resolve before importing',
                 v_match_count)))
       where id = v_row.id;

      v_ambiguous := v_ambiguous + 1;
      continue;
    end if;

    if v_kid_id is null then
      insert into kids (
        first_name, last_name, dob, gender,
        email, phone, allergies,
        home_address, emergency_contact_name, emergency_contact_phone,
        guardian_name, guardian_phone, guardian_email, skill_tags
      )
      values (
        v_first,
        v_last,
        v_dob,
        v_row.parsed -> 'kid' ->> 'gender',
        v_row.parsed -> 'kid' ->> 'email',
        v_row.parsed -> 'kid' ->> 'phone',
        v_row.parsed -> 'kid' ->> 'allergies',
        v_row.parsed -> 'kid' ->> 'home_address',
        v_row.parsed -> 'kid' ->> 'emergency_contact_name',
        v_row.parsed -> 'kid' ->> 'emergency_contact_phone',
        v_row.parsed -> 'kid' ->> 'guardian_name',
        v_row.parsed -> 'kid' ->> 'guardian_phone',
        v_row.parsed -> 'kid' ->> 'guardian_email',
        coalesce(
          array(select jsonb_array_elements_text(v_row.parsed -> 'kid' -> 'skill_tags')),
          '{}')
      )
      returning id into v_kid_id;

      v_inserted := v_inserted + 1;

      update import_rows
         set action = 'insert', matched_kid_id = v_kid_id
       where id = v_row.id;
    else
      -- Required fields overwrite outright. Optional ones (email, phone,
      -- allergies) fall back to what is already stored, because a blank cell
      -- means "not answered", not "delete this" -- which matters most for
      -- allergies.
      update kids
         set first_name              = v_first,
             last_name               = v_last,
             gender                  = v_row.parsed -> 'kid' ->> 'gender',
             home_address            = v_row.parsed -> 'kid' ->> 'home_address',
             emergency_contact_name  = v_row.parsed -> 'kid' ->> 'emergency_contact_name',
             emergency_contact_phone = v_row.parsed -> 'kid' ->> 'emergency_contact_phone',
             guardian_name           = v_row.parsed -> 'kid' ->> 'guardian_name',
             guardian_phone          = v_row.parsed -> 'kid' ->> 'guardian_phone',
             guardian_email          = v_row.parsed -> 'kid' ->> 'guardian_email',
             email     = coalesce(v_row.parsed -> 'kid' ->> 'email', kids.email),
             phone     = coalesce(v_row.parsed -> 'kid' ->> 'phone', kids.phone),
             allergies = coalesce(v_row.parsed -> 'kid' ->> 'allergies', kids.allergies)
       where id = v_kid_id;

      v_updated := v_updated + 1;

      update import_rows
         set action = 'update', matched_kid_id = v_kid_id
       where id = v_row.id;
    end if;

    insert into registrations (
      kid_id, season_id, grade, division, tshirt_size, top_sports,
      source, created_by
    )
    values (
      v_kid_id,
      v_batch.season_id,
      (v_row.parsed -> 'registration' ->> 'grade')::integer,
      v_row.parsed -> 'registration' ->> 'division',
      v_row.parsed -> 'registration' ->> 'tshirt_size',
      case
        when jsonb_typeof(v_row.parsed -> 'registration' -> 'top_sports') = 'array'
        then array(select jsonb_array_elements_text(v_row.parsed -> 'registration' -> 'top_sports'))
        else null
      end,
      'import',
      v_batch.uploaded_by
    )
    on conflict (kid_id, season_id) do update
      set grade       = excluded.grade,
          division    = excluded.division,
          tshirt_size = excluded.tshirt_size,
          top_sports  = coalesce(excluded.top_sports, registrations.top_sports),
          active      = true;
  end loop;

  update import_batches
     set status = 'committed',
         committed_at = now()
   where id = p_batch_id;

  return jsonb_build_object(
    'batch_id', p_batch_id,
    'inserted', v_inserted,
    'updated', v_updated,
    'ambiguous', v_ambiguous,
    'skipped_with_errors', v_batch.error_rows
  );
end $function$
;
