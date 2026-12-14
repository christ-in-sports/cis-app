-- The 2027 planning workbook is independent of live sports blocks and fixtures.
create table public.season_templates (
  division text not null check (division in ('juniors','ambassadors')),
  week integer not null check (week between 1 and 21),
  plan jsonb not null check (jsonb_typeof(plan) = 'object' and octet_length(plan::text) <= 100000),
  revision uuid not null default gen_random_uuid(),
  primary key (division, week)
);
alter table public.season_templates enable row level security;
revoke all on public.season_templates from public, anon, authenticated;
grant select, insert (division, week, plan), update (plan, revision) on public.season_templates to authenticated;
create policy "Staff read templates" on public.season_templates for select to authenticated
  using (public.has_role('director') or public.has_role('program') or public.has_role('admin')
    or public.has_role('coach') or public.has_role('prayer'));
create policy "Directors and Program create templates" on public.season_templates for insert to authenticated
  with check (public.has_role('director') or public.has_role('program'));
create policy "Directors and Program edit templates" on public.season_templates for update to authenticated
  using (public.has_role('director') or public.has_role('program'))
  with check (public.has_role('director') or public.has_role('program'));
