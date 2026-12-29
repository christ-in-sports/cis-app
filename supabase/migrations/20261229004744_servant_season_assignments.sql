create table public.servant_season_assignments (
  season_id uuid not null references public.seasons(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  division text check (division in ('juniors', 'ambassadors')),
  primary key (season_id, user_id)
);

create index servant_season_assignments_user_idx on public.servant_season_assignments(user_id);

alter table public.servant_season_assignments enable row level security;
revoke all on public.servant_season_assignments from anon, authenticated;
grant select, insert on public.servant_season_assignments to authenticated;
grant update (division) on public.servant_season_assignments to authenticated;

create policy "Directors read servant divisions and servants read their own"
  on public.servant_season_assignments for select to authenticated
  using (
    (select public.has_role('director')) or
    (user_id = (select auth.uid()) and exists (
      select 1 from public.seasons s where s.id = season_id and s.is_current
    ) and exists (
      select 1 from public.user_roles r
      where r.user_id = servant_season_assignments.user_id
        and r.role in ('director', 'admin', 'program', 'coach', 'prayer')
    ))
  );

create policy "Directors assign a serving account in the current season"
  on public.servant_season_assignments for all to authenticated
  using (
    (select public.has_role('director')) and exists (
      select 1 from public.seasons s where s.id = season_id and s.is_current
    )
  )
  with check (
    (select public.has_role('director')) and exists (
      select 1 from public.seasons s where s.id = season_id and s.is_current
    ) and exists (
      select 1 from public.user_roles r
      where r.user_id = servant_season_assignments.user_id
        and r.role in ('director', 'admin', 'program', 'coach', 'prayer')
    )
  );
