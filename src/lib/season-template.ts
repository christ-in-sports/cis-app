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

// On two courts the two resting teams rotate every slot. Basketball has
// eight slots for 15 distinct pairings, so one court sits out once.
const opener = ['1234', '4562', '6135'];
const basketball = [...opener, '1324', '1456', '23', '1536', '2546'];
// Across three full weeks every pair meets twice.
const doubleCourt = [
  ...opener, '1423', '2546',
  '1325', '5463', '6124', '1532', '3456',
  '2136', '6541', '4235', '2613', '1564',
];
const single = ['12','34','56','13','25','46','15','24','36','14','26','35','16','23','45'];

export function season(group: Division): SheetData[] {
  const counts = new Map<string, number>();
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
      else rows.push(activity(760, 775, 'Team huddle'), activity(775, 780, 'Water and setup'));
      const rotation = !two ? single : sport === 'Basketball' ? basketball : doubleCourt;
      const offset = week * 5 - (sport === 'Basketball' && week ? 2 : 0);
      for (let j = 0; j < (i ? 5 : 3); j++) {
        const start = (i ? 780 : 820) + j * 20;
        const game = activity(start, start + 20, '');
        const pairs = rotation[offset + j];
        [...pairs].forEach((n, k) => { game.teams[k] = 'Team ' + n; });
        rows.push(game);
      }
    }
    rows.push(activity(880, 885, 'Pray and chant'));
    return plan;
  });
}
