import { z } from 'zod';
import { ambassadorsBasketballLeague, ambassadorsRainyBasketball, ambassadorsSession, AMBASSADORS_VOLLEYBALL_MINUTES, type AmbassadorsBasketballPlan, type SessionBlock } from './ambassadors-season';
import { generateBracket, playoffShape, type PlanGame, type PlayoffFormat } from './competition/bracket';
import { COACH_ACTIVITY } from './competition/playoffs';
import { scheduleDay, type SchedulableGame } from './competition/scheduler';

export const division = z.enum(['juniors', 'ambassadors']);
export type Division = z.infer<typeof division>;
const text = z.string().max(80);
const clock = z.iso.time({ precision: -1 });
export const TEMPLATE_VERSION = 14;
export const BASKETBALL_FIRST_TEMPLATE_VERSION = 13;
export const HALF_COURTS = ['Half court 1', 'Half court 2'];
export const FULL_COURT = 'Full court';
const slot = z.object({
  start: clock, end: clock, activity: text,
  teams: z.tuple([text, text, text, text]),
  matchLabels: z.tuple([text, text]).optional(),
  fullCourt: z.boolean().optional(),
});
export type Slot = z.infer<typeof slot>;
export const storedSheet = z.object({
  templateVersion: z.number().int().optional(),
  resetDraw: z.string().uuid().optional(),
  date: z.iso.date(), sport: text.trim().min(1, 'Enter a sport or event.'),
  location: text.optional(),
  courts: z.array(text.trim().min(1, 'Name each court.')).min(1).max(2),
  rows: z.array(slot).max(40),
});

// Keep previously saved weeks readable so staff can correct old rotations.
export const sheet = storedSheet.superRefine(({ rows, courts }, ctx) => {
  let previous = new Set<string>();
  let twoBack = new Set<string>();
  const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
  if (new Set(courts.map(c => c.toLowerCase())).size !== courts.length) issue('Use different court names.');
  rows.forEach(({ start, end, teams, activity, fullCourt }, i) => {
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
    if (fullCourt && (names[2] || names[3])) issue(prefix + 'a full-court game uses both halves.');
  });
});
export type SheetData = z.infer<typeof sheet>;
export const saveInput = z.object({
  division, week: z.number().int().min(1).max(21), revision: z.uuid().nullable(), plan: sheet,
});

const calendar = [
  ['Basketball'], ['Off'], ['Basketball'], ['Volleyball'],
  ['Volleyball'], ['Off'], ['Volleyball'], ['Off'], ['Soccer'],
  ['Soccer'], ['Soccer'], ['Dodgeball', 'Frisbee'], ['Dodgeball', 'Frisbee'],
  ['Handball', 'Chairball'], ['Handball', 'Chairball'], ['Handball', 'Chairball'],
  ['Off'], ['Off'], ['Frisbee', 'Dodgeball'], ['Frisbee', 'Dodgeball'], ['Award ceremony (tentative)'],
];

// Saved plans still use calendar positions as keys, including off Sundays.
export function seasonWeekNumber(index: number): number | null {
  const planned = calendar[index];
  if (!planned || planned[0] === 'Off') return null;
  return calendar.slice(0, index + 1).filter(([sport]) => sport !== 'Off').length;
}

export function time(minutes: number) {
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
}
export function activity(start: number, end: number, title: string): Slot {
  return { start: time(start), end: time(end), activity: title, teams: ['', '', '', ''] };
}

export const templateTeamCount: Record<Division, number> = { juniors: 6, ambassadors: 8 };
const gameMinutes = 20;
const sessionStart = 750;
const prayerMinutes = 5;
const warmupMinutes = 10;
const openingMinutes = prayerMinutes + warmupMinutes;
const huddleTarget = 45;
const huddleMinutes = 15;
const coachMinutes = 15;
const closingMinutes = 5;
const basketballMinutes = 15;
const ambassadorsOpeningStart = 13 * 60 + 45;
const juniorFinish = 14 * 60 + 45;
const standingsMinutes = 5;
const coachSports = new Set(['Soccer', 'Chairball', 'Handball', 'Dodgeball']);
type PlannedGame = SchedulableGame & { label: string; displayTeams: [string, string] };

export function isAmbassadorsBasketball(division: Division, sport: string): boolean {
  return division === 'ambassadors' && sport === 'Basketball';
}

function templateBracket(bracket: PlanGame[]): PlannedGame[] {
  const names = new Map(bracket.map(g => [g.key, {
    teams: [g.home ?? '', g.away ?? ''] as [string, string], feeders: [] as string[],
  }]));
  for (const game of bracket) {
    for (const [outcome, exit] of [['Winner', game.winnerTo], ['Loser', game.loserTo]] as const) {
      if (!exit) continue;
      const target = names.get(exit.key);
      if (!target) continue;
      target.teams[exit.slot === 'home' ? 0 : 1] = `${outcome} of ${game.label}`;
      target.feeders.push(game.key);
    }
  }
  return bracket.map(g => ({
    ...g, id: g.key, feeders: names.get(g.key)!.feeders, displayTeams: names.get(g.key)!.teams,
  }));
}

// All 15 pairs appear once, with at most two games in a row after the huddle.
const juniorVolleyballLeague = [
  [[1, 6, 2, 5], [6, 4, 2, 3]],
  [[5, 1, 6, 2], [1, 4, 5, 3], [3, 4], [5, 6, 1, 2]],
  [[4, 2, 3, 6], [3, 1, 4, 5]],
];

// Six teams play each of the 15 pairs once in eight two-court slots.
const juniorLeague = [
  [1, 4, 2, 3], [3, 4, 5, 6], [1, 5, 2, 6], [1, 3, 2, 4],
  [3, 5, 4, 6], [1, 6, 2, 5], [3, 6, 4, 5], [1, 2],
];

export const juniorRoundRobinSports = ['Basketball', 'Volleyball', 'Soccer', 'Frisbee', 'Chairball', 'Dodgeball'];

export function juniorLeagueMinutes(sport: string) {
  return ['Basketball', 'Dodgeball'].includes(sport) ? 15 : gameMinutes;
}

export const TEAM_INTRODUCTIONS = 'Get to know teams';
const teamIntroductions = { minutes: 5, activity: TEAM_INTRODUCTIONS };
const preVolleyball = { minutes: 20, activity: 'Pre-Volleyball drills' };

function leagueBlocks(pairs: number[][], minutes: number, labels = ['League', 'League']): SessionBlock[] {
  return pairs.map(([a, b, c, d]) => ({
    minutes, teams: [`Team ${a}`, `Team ${b}`, c ? `Team ${c}` : '', d ? `Team ${d}` : ''],
    matchLabels: [labels[0], c ? labels[1] : ''],
  }));
}

function sessionRow(block: SessionBlock, start: number, end: number): Slot {
  return 'activity' in block ? activity(start, end, block.activity) : {
    start: time(start), end: time(end), activity: '', teams: [...block.teams], matchLabels: [...block.matchLabels],
    ...(block.fullCourt ? { fullCourt: true } : {}),
  };
}

function sessionRows(blocks: readonly SessionBlock[], coach = false, afterHuddle?: { minutes: number; activity: string }): Slot[] {
  const rows = [
    activity(sessionStart, sessionStart + prayerMinutes, 'Gather and pray'),
    activity(sessionStart + prayerMinutes, sessionStart + openingMinutes, 'Warmup'),
  ];
  let elapsed = openingMinutes;
  let huddleAfter = 0;
  let nearest = Infinity;
  // Stop at a block boundary so a game is never interrupted. The final stays last.
  blocks.slice(0, -1).forEach((block, index) => {
    elapsed += block.minutes;
    const distance = Math.abs(elapsed - huddleTarget);
    if (distance < nearest) {
      nearest = distance;
      huddleAfter = index + 1;
    }
  });
  let start = sessionStart + openingMinutes;
  blocks.forEach((block, index) => {
    if (index === huddleAfter) {
      rows.push(activity(start, start + huddleMinutes, 'Huddle'));
      start += huddleMinutes;
      if (coach) {
        rows.push(activity(start, start + coachMinutes, COACH_ACTIVITY));
        start += coachMinutes;
      }
      if (afterHuddle?.minutes) {
        rows.push(activity(start, start + afterHuddle.minutes, afterHuddle.activity));
        start += afterHuddle.minutes;
      }
    }
    const end = start + block.minutes;
    rows.push(sessionRow(block, start, end));
    start = end;
  });
  rows.push(activity(start, start + closingMinutes, 'Pray and chant'));
  return rows;
}

function schedulePlayoffDay(
  games: PlannedGame[], courts: number, slots: number, format: PlayoffFormat, duration = gameMinutes,
) {
  const final = games.find(game => game.label === 'Final');
  const playoff = scheduleDay({ slots, courts, games: games.filter(game => game !== final), inOrder: format === 'placements' });
  const matches = playoff.assignments;
  const lastOtherSlot = Math.max(0, ...matches.map(match => match.slot));
  if (final && !playoff.unplaced.length && lastOtherSlot < slots) {
    matches.push({ gameId: final.id, slot: lastOtherSlot + 1, court: 1 });
  }
  const byId = new Map(games.map(game => [game.id, game]));
  const scheduled = new Set(matches.map(match => match.gameId));
  const blocks = Array.from({ length: Math.max(0, ...matches.map(match => match.slot)) }, (_, index): SessionBlock => {
    const inSlot = matches.filter(match => match.slot === index + 1);
    if (!inSlot.length) return { minutes: duration, activity: 'Break' };
    const teams: Slot['teams'] = ['', '', '', ''];
    const matchLabels: NonNullable<Slot['matchLabels']> = ['', ''];
    for (const match of inSlot) {
      const game = byId.get(match.gameId)!;
      const position = (match.court - 1) * 2;
      teams[position] = game.displayTeams[0];
      teams[position + 1] = game.displayTeams[1];
      matchLabels[match.court - 1] = game.label;
    }
    return { minutes: duration, teams, matchLabels };
  });
  return { blocks, remaining: games.filter(game => !scheduled.has(game.id)) };
}

function openingBasketballRows(group: Division, games: readonly SessionBlock[]) {
  const juniors = group === 'juniors';
  let start = juniors ? sessionStart : ambassadorsOpeningStart;
  const theme = { minutes: 20, activity: 'Theme introduction' };
  const blocks: SessionBlock[] = [{ minutes: prayerMinutes, activity: 'Gather and pray' }];
  if (juniors) {
    blocks.push(
      { minutes: 5, activity: 'CIS rules' },
      { minutes: 10, activity: 'Announce teams' },
      { minutes: 10, activity: 'Choose team name, color and chant' },
      theme,
      { minutes: 10, activity: 'Icebreaker and get-to-know-you games' },
      { minutes: 10, activity: 'Basketball drills' },
    );
  } else {
    blocks.push({ minutes: warmupMinutes, activity: 'Warmup' }, teamIntroductions, theme, ...games);
  }
  blocks.push({ minutes: closingMinutes, activity: 'Pray and chant' });
  return blocks.map(block => {
    const end = start + block.minutes;
    const row = sessionRow(block, start, end);
    start = end;
    return row;
  });
}

function basketballSession(group: Division, week: number, format: PlayoffFormat, rainy: boolean) {
  const juniors = group === 'juniors';
  const courts = rainy ? [FULL_COURT] : HALF_COURTS;
  const ambassadorGames = () => rainy ? ambassadorsRainyBasketball(week) : ambassadorsBasketballLeague(week, basketballMinutes);
  if (week === 0) return { rows: openingBasketballRows(group, juniors ? [] : ambassadorGames()), courts, unplaced: [] };
  const blocks = juniors
    ? leagueBlocks([[1, 2, 4, 5], [1, 3, 4, 6], [2, 3, 5, 6]], basketballMinutes, ['Group 1 league', 'Group 2 league'])
    : ambassadorGames();
  if (rainy) return { rows: sessionRows(blocks), courts, unplaced: [] };

  const seeds = juniors ? ['1st', '2nd', '3rd'].flatMap(rank => [`Group 1 ${rank}`, `Group 2 ${rank}`])
    : ['1st', '2nd', '3rd', '4th'].flatMap(rank => [`Group A ${rank}`, `Group B ${rank}`]);
  const games = templateBracket(generateBracket({ seeds, shape: playoffShape(format) }));
  const playoffSlots = juniors ? 3 : 4;
  const day = schedulePlayoffDay(games, juniors ? 2 : 1, playoffSlots, format, basketballMinutes);
  const playoffs = juniors ? day.blocks : day.blocks.map(block => ({ ...block, fullCourt: true }));
  const rows = sessionRows([...blocks, { minutes: standingsMinutes, activity: 'Finalize standings and reset playing areas' }, ...playoffs],
    false, { minutes: (juniors ? 5 : 0) + (playoffSlots - playoffs.length) * basketballMinutes, activity: 'Game review and player rest' });
  return { rows, courts, unplaced: day.remaining };
}

function juniorSession(sport: string, week: number, format: PlayoffFormat, coach: boolean) {
  const volleyball = sport === 'Volleyball';
  const leagueDays = volleyball ? juniorVolleyballLeague : sport === 'Soccer'
    ? [juniorLeague.slice(0, 3), [juniorLeague[4], juniorLeague[3], ...juniorLeague.slice(5, 7)], juniorLeague.slice(7)]
    : sport === 'Chairball' ? [juniorLeague.slice(0, 4), juniorLeague.slice(4), []]
    : [juniorLeague.slice(0, 5), juniorLeague.slice(5)];
  const league = leagueBlocks(leagueDays[week], juniorLeagueMinutes(sport));
  if (volleyball && week === 0) return { rows: sessionRows([preVolleyball, { minutes: 40, activity: 'Volleyball skills and team challenges' }, ...league]), unplaced: [] };
  if (volleyball && week === 1) return { rows: sessionRows([{ minutes: 20, activity: 'Volleyball drills' }, ...league]), unplaced: [] };

  const playoffDay = week === leagueDays.length - 1;
  const frisbeePlayoffs = sport === 'Frisbee' && playoffDay;
  const finish = juniorFinish + (frisbeePlayoffs ? 10 : 0);
  const available = finish - sessionStart - openingMinutes - huddleMinutes - closingMinutes - (coach ? coachMinutes : 0);
  const blocks = [...league];
  const used = () => blocks.reduce((total, block) => total + block.minutes, 0);
  let unplaced: PlannedGame[] = [];
  if (playoffDay) {
    if (!volleyball && league.length) blocks.push({ minutes: standingsMinutes, activity: 'Finalize standings and reset playing areas' });
    const duration = frisbeePlayoffs ? 15 : juniorLeagueMinutes(sport);
    const seeds = ['1st seed', '2nd seed', '3rd seed', '4th seed', '5th seed', '6th seed'];
    const games = templateBracket(generateBracket({ seeds, shape: playoffShape(format) }));
    const courts = volleyball && format === 'placements' ? 1 : 2;
    const day = schedulePlayoffDay(games, courts, Math.floor((available - used()) / duration), format, duration);
    blocks.push(...day.blocks);
    unplaced = day.remaining;
  }
  const activity = playoffDay && league.length ? 'Game review and player rest' :
    sport === 'Soccer' && week === 0 ? 'Pre-Soccer drills' : `${sport} skills and team challenges`;
  return { rows: sessionRows(blocks, coach, { minutes: available - used(), activity }), unplaced };
}

export function seasonPlan(
  group: Division,
  overrides: Readonly<Partial<Record<string, PlayoffFormat>>> = {},
  basketball: AmbassadorsBasketballPlan = 'standard',
) {
  const remaining = new Map<string, PlannedGame[]>();
  const sportWeeks = new Map<string, number>();
  const playoffFormats: Partial<Record<string, PlayoffFormat>> = {};
  const weeks = calendar.map<SheetData>(([both, junior], i) => {
    const sport = group === 'juniors' && junior ? junior : both;
    const date = new Date(Date.UTC(2027, 0, 3 + i * 7)).toISOString().slice(0, 10);
    const venue = /Soccer|Frisbee/.test(sport) ? 'Field' : 'Court';
    const courts = group === 'juniors' ? [`${venue} 1`, `${venue} 2`] : [`${venue} 1`];
    const templateVersion = sport === 'Basketball' ? TEMPLATE_VERSION : i <= 6 ? BASKETBALL_FIRST_TEMPLATE_VERSION : group === 'juniors' ? 12 : 11;
    const plan = { date, sport, courts, templateVersion };
    if (sport === 'Off') return { ...plan, rows: [] };
    if (i === 20) {
      return { ...plan, rows: sessionRows([{ minutes: 25, activity: sport }, { minutes: group === 'juniors' ? 75 : 70, activity: sport }]) };
    }
    const week = sportWeeks.get(sport) ?? 0;
    sportWeeks.set(sport, week + 1);
    const coach = week === 0 && coachSports.has(sport);
    if (sport === 'Basketball') {
      const rainy = group === 'ambassadors' && basketball === 'rainy';
      const format = overrides[sport] ?? 'placements';
      if (!rainy) playoffFormats[sport] = format;
      const day = basketballSession(group, week, format, rainy);
      remaining.set(sport, day.unplaced);
      return { ...plan, courts: day.courts, rows: day.rows, ...(group === 'ambassadors' ? { location: 'School' } : {}) };
    }
    if (group === 'ambassadors') {
      const session = ambassadorsSession(sport, week);
      let blocks = session.blocks;
      const format = overrides[sport] ?? 'placements';
      playoffFormats[sport] = format;
      if (format !== 'placements' && blocks.some(block => 'matchLabels' in block && block.matchLabels.includes('Final'))) {
        const beforePlayoffs = blocks.filter(block =>
          'activity' in block || block.matchLabels[0].endsWith('league'));
        const playoffMinutes = blocks.reduce((sum, block) => sum + block.minutes, 0) -
          beforePlayoffs.reduce((sum, block) => sum + block.minutes, 0);
        const seeds = ['1st', '2nd', '3rd', '4th'].flatMap(rank => [`Group A ${rank}`, `Group B ${rank}`]);
        const games = templateBracket(generateBracket({ seeds, shape: playoffShape(format) }));
        const duration = sport === 'Volleyball' ? AMBASSADORS_VOLLEYBALL_MINUTES : gameMinutes;
        const day = schedulePlayoffDay(games, session.courts.length, Math.floor(playoffMinutes / duration), format, duration);
        remaining.set(sport, day.remaining);
        blocks = [...beforePlayoffs, ...day.blocks];
      }
      if (sport === 'Volleyball' && week === 0) blocks = [{ minutes: 20, activity: 'Volleyball drills' }, { minutes: 20, activity: 'Volleyball skills and team challenges' }, ...blocks];
      return { ...plan, courts: session.courts, location: session.location, rows: sessionRows(blocks, coach) };
    }
    const format = overrides[sport] ?? (sport === 'Volleyball' ? 'placements' : 'tiers');
    playoffFormats[sport] = format;
    const { rows, unplaced } = juniorSession(sport, week, format, coach);
    remaining.set(sport, unplaced);
    return { ...plan, rows };
  });
  return {
    weeks,
    playoffFormats,
    unscheduled: Object.fromEntries([...remaining].filter(([, games]) => games.length)
      .map(([sport, games]) => [sport, games.map(g => g.label)])),
  };
}
