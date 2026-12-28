'use server';

import { getMyRoles } from '@/lib/auth/roles';
import type { AttStatus } from '@/lib/attendance';
import { normalize, parseQuestion, questionInput, type Answer } from '@/lib/ci5/questions';
import { answerSports, sportsDate } from '@/lib/ci5/sports';
import { DIVISION_NAME } from '@/lib/competition/labels';
import type { Division } from '@/lib/competition/types';
import { loadSportsData } from '@/lib/competition/read';

const NO_ACCESS = 'You don’t have access to that information.';
const NO_MATCH = 'I couldn’t find a matching record you can view in the current season.';
const UNAVAILABLE = 'I couldn’t load that information right now. Please try again.';
const APP_ONLY = 'I can help with supported questions about the CIS app. Ask about sports results, team schedules, or how to use the app.';
const SERVANT_LINK = { href: '/servants', label: 'Open Servants' };
const ATTENDANCE_LINK = { href: '/attendance', label: 'Open Attendance' };

export async function askCi5(input: unknown): Promise<Answer> {
  const { supabase, userId, roles } = await getMyRoles();
  if (!userId || roles.size === 0) return { text: NO_ACCESS };

  const validated = questionInput.safeParse(input);
  if (!validated.success) return { text: 'Enter a question of up to 200 characters.' };
  const question = parseQuestion(validated.data);
  if (!question) return { text: APP_ONLY };

  const managesRoster = roles.has('director') || roles.has('admin') || roles.has('program');
  const canReadAttendance = managesRoster || roles.has('coach');

  switch (question.kind) {
    case 'help':
      return { text: 'Ask who won on a date, how a team is doing in a sport, when a team plays next, or how to use Sports, Attendance, or registration. Role permissions apply to record lookups.' };
    case 'help-sports':
      return { text: 'Open Sports. Choose a division and sport for standings, or open Schedule to see games and final scores.', link: { href: '/sports', label: 'Open Sports' } };
    case 'help-attendance':
      if (!canReadAttendance) return { text: NO_ACCESS };
      return {
        text: roles.has('coach') || roles.has('director') || roles.has('admin')
          ? 'Open Attendance or My team, then select an attendance day. On an open day, use the roster to mark kids you’re authorized to take attendance for.'
          : 'Open Attendance and choose a day to view recorded marks, or open Summary to review attendance across days.',
        link: ATTENDANCE_LINK,
      };
    case 'help-register':
      if (!roles.has('parent')) return { text: 'The parent registration form is available to linked parent accounts from More.' };
      return { text: 'Open More, then choose Register a kid. Complete the form and submit it for the current season.', link: { href: '/register', label: 'Open registration' } };
    case 'help-servant':
      if (!canReadAttendance && !roles.has('prayer')) return { text: NO_ACCESS };
      return { text: 'Open More, then choose My registration to fill out or update your own servant form.', link: { href: '/servant-registration', label: 'Open My registration' } };
    case 'results':
    case 'record':
    case 'next': {
      if (question.kind === 'results' && !sportsDate(question.date)) {
        return { text: 'For game results, ask “Who won on February 7?” or enter a date as YYYY-MM-DD.' };
      }
      try {
        const data = await loadSportsData(supabase, userId);
        const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format();
        return answerSports(question, data, today);
      } catch {
        return { text: UNAVAILABLE };
      }
    }
  }

  const servant = question.kind === 'servant' || question.kind === 'servant-count';
  if (servant && !roles.has('director')) return { text: NO_ACCESS };
  if (question.kind === 'own-kids' && !roles.has('parent')) return { text: NO_ACCESS };
  if (question.kind === 'kid-attendance' && !canReadAttendance) return { text: NO_ACCESS };
  if (question.kind === 'kid-team' && !canReadAttendance && !roles.has('parent')) return { text: NO_ACCESS };

  const { data: season, error: seasonError } = await supabase.from('seasons')
    .select('id').eq('is_current', true).maybeSingle();
  if (seasonError) return { text: UNAVAILABLE };
  if (!season) return { text: 'There is no current season.' };

  if (servant) {
    const countQuery = supabase.from('servant_registrations')
      .select('id', { head: true, count: 'exact' })
      .eq('season_id', season.id);
    if (question.kind === 'servant') countQuery.ilike('full_name', question.name);
    const { count, error } = await countQuery;
    if (error || count === null) return { text: UNAVAILABLE };
    if (question.kind === 'servant-count') {
      return { text: `${count} servant registration${count === 1 ? ' has' : 's have'} been submitted this season.`, link: SERVANT_LINK };
    }
    if (count > 1) return { text: 'More than one servant registration has that name. Open Servants to find the right record.', link: SERVANT_LINK };
    return count === 1
      ? { text: 'One servant registration with that name has been submitted this season.', link: SERVANT_LINK }
      : { text: NO_MATCH, link: SERVANT_LINK };
  }

  const seasonId = season.id;
  const name = question.kind === 'own-kids' ? null : question.name;
  // The viewer session applies RLS to every read. An additional current-team
  // filter keeps historic coach links from granting a current roster lookup.
  function rosterQuery(scope: 'staff' | 'parent' | { coachTeamIds: string[] }) {
    const query = supabase.from('registrations')
      .select('id, division, kids!inner(first_name, last_name), ministry_teams(name, active)')
      .eq('season_id', seasonId);
    // Use a literal full-name comparison after narrowing by given name.
    if (name) query.ilike('kids.first_name', `${name.split(' ')[0]}%`);
    if (scope === 'parent') query.eq('kids.parent_user_id', userId);
    if (typeof scope === 'object') query.in('team_id', scope.coachTeamIds);
    return query.limit(101).overrideTypes<Array<{
      id: string;
      division: Division;
      kids: { first_name: string; last_name: string };
      ministry_teams: { name: string; active: boolean } | null;
    }>, { merge: false }>();
  }

  const ownsKids = roles.has('parent') && question.kind !== 'kid-attendance';
  const ownOnly = question.kind === 'own-kids';
  const rosterReads = [];
  if (managesRoster && !ownOnly) {
    rosterReads.push(rosterQuery('staff'));
  } else {
    if (roles.has('coach') && !ownOnly) {
      const { data: links, error: linkError } = await supabase.from('team_coaches')
        .select('team_id').eq('user_id', userId);
      if (linkError) return { text: UNAVAILABLE };
      if (links?.length) rosterReads.push(rosterQuery({ coachTeamIds: links.map((link) => link.team_id) }));
    }
    if (ownsKids) rosterReads.push(rosterQuery('parent'));
  }

  const rosters = await Promise.all(rosterReads);
  if (rosters.some((roster) => roster.error || !roster.data)) return { text: UNAVAILABLE };
  if (rosters.some((roster) => (roster.data?.length ?? 0) > 100)) {
    return { text: 'That search is too broad. Use the relevant CIS screen to narrow it down.' };
  }
  const unique = new Map(rosters.flatMap((roster) => roster.data ?? []).map((row) => [row.id, row]));
  const kids = [...unique.values()].map((row) => ({
    ...row,
    name: `${row.kids.first_name} ${row.kids.last_name}`,
  })).filter((row) => !name || normalize(row.name) === name);
  if (!kids.length) return { text: NO_MATCH };
  if (question.kind !== 'own-kids' && kids.length > 1) {
    return { text: 'More than one visible record has that name. Open the relevant roster or attendance screen to identify the right kid.' };
  }

  if (question.kind === 'kid-attendance') {
    const { data: records, count, error } = await supabase.from('attendance_records')
      .select('status', { count: 'exact' }).eq('registration_id', kids[0].id);
    if (error || !records || count !== records.length) return { text: UNAVAILABLE };
    if (!records.length) return { text: 'I found no attendance entries you can view for that registration.', link: ATTENDANCE_LINK };
    const totals: Record<AttStatus, number> = { present: 0, late: 0, absent: 0, excused: 0, unmarked: 0 };
    for (const record of records) {
      if (Object.hasOwn(totals, record.status)) totals[record.status as AttStatus]++;
    }
    return {
      text: `${kids[0].name} · ${Object.entries(totals).map(([status, total]) => `${total} ${status}`).join(', ')}.`,
      link: ATTENDANCE_LINK,
    };
  }

  return {
    text: kids.map((kid) => {
      const division = DIVISION_NAME[kid.division];
      const team = kid.ministry_teams?.active ? kid.ministry_teams.name : 'No current team assignment';
      return `${kid.name} · ${division} · ${team}`;
    }).join('\n'),
  };
}
