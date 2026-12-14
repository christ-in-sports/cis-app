import { z } from 'zod';

export const division = z.enum(['juniors', 'ambassadors']);
export type Division = z.infer<typeof division>;
const text = z.string().max(80);
const clock = z.iso.time({ precision: -1 });
const slot = z.object({
  start: clock, end: clock, activity: text,
  teams: z.tuple([text, text, text, text]),
});
export type Slot = z.infer<typeof slot>;
export const storedSheet = z.object({
  date: z.iso.date(), sport: text.trim().min(1, 'Enter a sport or event.'),
  courts: z.array(text.trim().min(1, 'Name each court.')).min(1).max(2),
  rows: z.array(slot).max(40),
});

// Keep previously saved weeks readable so staff can correct old rotations.
export const sheet = storedSheet.superRefine(({ rows, courts }, ctx) => {
  let previous = new Set<string>();
  let twoBack = new Set<string>();
  const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
  if (new Set(courts.map(c => c.toLowerCase())).size !== courts.length) issue('Use different court names.');
  rows.forEach(({ start, end, teams, activity }, i) => {
    const prefix = 'Row ' + (i + 1) + ' — ';
    if (start >= end || (i && start < rows[i - 1].end)) issue(prefix + 'check the time order and overlaps.');
    const names = teams.map(t => t.trim().toLowerCase());
    const playing = names.filter(Boolean);
    if (playing.length && activity.trim()) issue(prefix + 'use an activity or games in a row.');
    if (!playing.length && !activity.trim()) issue(prefix + 'enter an activity or matchup.');
    if (playing.length !== new Set(playing).size) issue(prefix + 'a team can only play once at a time.');
    const third = names.findIndex(name => name && previous.has(name) && twoBack.has(name));
    if (third !== -1) issue(prefix + teams[third].trim() + ' needs a rest after two games in a row.');
    twoBack = previous;
    previous = new Set(playing);
    if (Boolean(names[0]) !== Boolean(names[1]) || Boolean(names[2]) !== Boolean(names[3])) issue(prefix + 'enter both teams for each game.');
    if (courts.length === 1 && (names[2] || names[3])) issue(prefix + 'clear the second court first.');
  });
});
export type SheetData = z.infer<typeof sheet>;
export const saveInput = z.object({
  division, week: z.number().int().min(1).max(21), revision: z.uuid().nullable(), plan: sheet,
});

const calendar = [
  ['Basketball'], ['Off'], ['Basketball'], ['Volleyball', 'Pre-Volleyball'],
  ['Volleyball'], ['Off'], ['Volleyball'], ['Off'], ['Soccer', 'Pre-Soccer'],
  ['Soccer'], ['Soccer'], ['Dodgeball', 'Frisbee'], ['Dodgeball', 'Frisbee'],
  ['Handball', 'Chairball'], ['Handball', 'Chairball'], ['Handball', 'Chairball'],
  ['Off'], ['Off'], ['Frisbee', 'Dodgeball'], ['Frisbee', 'Dodgeball'], ['Award ceremony (tentative)'],
];

export function time(minutes: number) {
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
}
export function activity(start: number, end: number, title: string): Slot {
  return { start: time(start), end: time(end), activity: title, teams: ['', '', '', ''] };
}

// Fifteen unique pairings. The first three slots match the opening basketball plan.
const doubleCourt = ['1234', '4562', '6135', '1324', '1456', '23', '1536', '2546'];
const single = ['12','34','56','13','25','46','15','24','36','14','26','35','16','23','45'];

export function season(group: Division): SheetData[] {
  const counts = new Map<string, number>();
  const gameWeeks = new Map<string, number>();
  for (const [both, junior] of calendar) {
    const sport = group === 'juniors' && junior ? junior : both;
    gameWeeks.set(sport, (gameWeeks.get(sport) ?? 0) + 1);
  }
  return calendar.map(([both, junior], i) => {
    const sport = group === 'juniors' && junior ? junior : both;
    const date = new Date(Date.UTC(2027, 0, 3 + i * 7)).toISOString().slice(0, 10);
    const two = group === 'juniors' ? sport !== 'Frisbee' : sport === 'Dodgeball';
    const venue = /Soccer|Frisbee/.test(sport) ? 'Field' : 'Court';
    const courts = two ? [venue + ' 1', venue + ' 2'] : [venue + ' 1'];
    const rows: Slot[] = [];
    const plan = { date, sport, courts, rows };
    if (sport === 'Off') return plan;
    rows.push(activity(750, 760, 'Gather and pray'));
    if (i === 20) {
      rows.push(activity(760, 880, sport));
    } else if (sport.startsWith('Pre-')) {
      rows.push(activity(760, 775, 'Team huddle'), activity(775, 825, 'Drills'),
        activity(825, 830, 'Water break'), activity(830, 880, 'Coach-led practice'));
    } else {
      const week = counts.get(sport) ?? 0;
      counts.set(sport, week + 1);
      if (!i) rows.push(activity(760, 790, 'Get to know teams'), activity(790, 820, 'Drills / huddle'));
      else rows.push(activity(760, 775, 'Team huddle'), activity(775, 780, 'Setup'));
      const rotation = two ? doubleCourt : single;
      const weeks = gameWeeks.get(sport) ?? 1;
      let offset = Math.ceil(week * rotation.length / weeks);
      let end = Math.ceil((week + 1) * rotation.length / weeks);
      let gameMinutes = 20;
      if (sport === 'Basketball') {
        // Opening day has a one-hour game window after drills.
        const openingSlots = two ? 3 : 6;
        offset = week === 0 ? 0 : openingSlots;
        end = week === 0 ? openingSlots : rotation.length;
        gameMinutes = two ? 20 : 10;
      } else if (sport === 'Frisbee') {
        gameMinutes = 12;
      }
      const matches = rotation.slice(offset, end);
      const firstGame = i === 0 ? 820 : 780;
      for (const [index, pairs] of matches.entries()) {
        const start = firstGame + index * gameMinutes;
        const game = activity(start, start + gameMinutes, '');
        [...pairs].forEach((team, position) => { game.teams[position] = 'Team ' + team; });
        rows.push(game);
      }
      const afterGames = firstGame + matches.length * gameMinutes;
      if (afterGames < 880) rows.push(activity(afterGames, 880, 'Team practice'));

    }
    rows.push(activity(880, 885, 'Pray and chant'));
    return plan;
  });
}
