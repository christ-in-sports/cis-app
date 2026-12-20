import { z } from 'zod';
import { generateBracket, playoffShape, type PlanGame, type PlayoffFormat } from './competition/bracket';
import { OPENING_GROUP_GAME_COUNT, roundRobin, twoSundayFixtures, type LeagueFixture } from './competition/fixtures';
import { COACH_ACTIVITY, playingAreas } from './competition/playoffs';
import { scheduleDay, type SchedulableGame } from './competition/scheduler';

export const division = z.enum(['juniors', 'ambassadors']);
export type Division = z.infer<typeof division>;
const text = z.string().max(80);
const clock = z.iso.time({ precision: -1 });
export const TEMPLATE_VERSION = 6;
const slot = z.object({
  start: clock, end: clock, activity: text,
  teams: z.tuple([text, text, text, text]),
  matchLabels: z.tuple([text, text]).optional(),
});
export type Slot = z.infer<typeof slot>;
export const storedSheet = z.object({
  templateVersion: z.number().int().optional(),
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

export const templateTeamCount: Record<Division, number> = { juniors: 6, ambassadors: 8 };
const minimumCoachMinutes = 10;
const gameMinutes = 20;
const teamPractice = 'Team practice';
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

function tournamentGames(division: Division, sport: string, format: PlayoffFormat): PlannedGame[] {
  const groupSize = templateTeamCount[division] / 2;
  const teams = Array.from({ length: groupSize * 2 }, (_, index) => `Team ${index + 1}`);
  if (isAmbassadorsBasketball(division, sport)) {
    const bracket = generateBracket({
      seeds: teams.map((_, index) => `Draw seed ${index + 1}`), shape: 'full',
    }).filter(game => game.stage === 'knockout');
    // Friendlies use the scheduler's first stage, ahead of the draw and all playoff games.
    const friendlies = Array.from({ length: groupSize }, (_, index): PlannedGame => {
      const home = teams[index * 2];
      const away = teams[index * 2 + 1];
      return { id: `F${index + 1}`, stage: 'league', round: 1, label: 'Friendly', home, away, displayTeams: [home, away] };
    });
    return [...friendlies, ...templateBracket(bracket)];
  }
  const groups = { A: teams.slice(0, groupSize), B: teams.slice(groupSize) };
  let groupFixtures: LeagueFixture[];
  if (groupSize === 3) {
    groupFixtures = twoSundayFixtures(groups);
  } else {
    const groupA = roundRobin(groups.A);
    const groupB = roundRobin(groups.B);
    // Two complete rounds give every Frisbee team the same number of opponents.
    const gamesPerGroup = sport === 'Frisbee' ? 4 : groupA.length;
    groupFixtures = groupA.slice(0, gamesPerGroup).flatMap((fixture, index) => [
      { ...fixture, group: 'A' }, { ...groupB[index], group: 'B' },
    ]);
  }
  const seeds = ['1st', '2nd', '3rd', '4th'].slice(0, groupSize)
    .flatMap(place => [`Group A ${place}`, `Group B ${place}`]);
  return [
    ...groupFixtures.map((g, index): PlannedGame => ({
      ...g, id: `L${index + 1}`, stage: 'league', label: `Group ${g.group} league`,
      displayTeams: [g.home, g.away],
    })),
    ...templateBracket(generateBracket({ seeds, shape: playoffShape(format) })),
  ];
}

export function seasonPlan(group: Division, overrides: Readonly<Partial<Record<string, PlayoffFormat>>> = {}) {
  const remaining = new Map<string, PlannedGame[]>();
  const playoffFormats: Partial<Record<string, PlayoffFormat>> = {};
  const weeks = calendar.map(([both, junior], i) => {
    const sport = group === 'juniors' && junior ? junior : both;
    const date = new Date(Date.UTC(2027, 0, 3 + i * 7)).toISOString().slice(0, 10);
    const courtCount = playingAreas(group, sport);
    const venue = /Soccer|Frisbee/.test(sport) ? 'Field' : 'Court';
    const courts = Array.from({ length: courtCount }, (_, court) => `${venue} ${court + 1}`);
    const rows: Slot[] = [];
    const plan = { date, sport, courts, rows, templateVersion: TEMPLATE_VERSION };
    if (sport === 'Off') return plan;
    rows.push(activity(750, 760, 'Gather and pray'));
    if (i === 20) {
      rows.push(activity(760, 880, sport));
    } else if (sport.startsWith('Pre-')) {
      rows.push(activity(760, 775, 'Team huddle'), activity(775, 825, 'Drills'),
        activity(825, 830, 'Water break'), activity(830, 880, teamPractice));
    } else {
      const ambassadorsBasketball = isAmbassadorsBasketball(group, sport);
      const format = ambassadorsBasketball ? 'traditional' :
        overrides[sport] ?? (group === 'juniors' && sport !== 'Frisbee' ? 'tiers' : 'placements');
      if (!ambassadorsBasketball) playoffFormats[sport] = format;
      const opening = !remaining.has(sport);
      const games = remaining.get(sport) ?? tournamentGames(group, sport, format);
      const earlyStart = group === 'ambassadors' && courtCount === 1 && (sport === 'Frisbee' || games.length > 5);
      const gameStart = ambassadorsBasketball || earlyStart ? 760 : i === 0 ? 820 : 780;
      const hasCoachBlock = opening && sport !== 'Frisbee';
      if (!games.length) {
        rows.push(activity(760, 880, teamPractice));
      } else {
        if (gameStart === 820) rows.push(activity(760, 790, 'Get to know teams'), activity(790, gameStart, 'Drills / huddle'));
        else if (gameStart === 780) rows.push(activity(760, 775, 'Team huddle'), activity(775, 780, 'Setup'));
        const slots = Math.floor((880 - gameStart - (hasCoachBlock ? minimumCoachMinutes : 0)) / gameMinutes);
        const groupGames = games.filter(g => g.stage === 'league');
        const matches = scheduleDay({
          slots, courts: courtCount,
          games: opening && group === 'juniors' ? groupGames.slice(0, OPENING_GROUP_GAME_COUNT) : groupGames,
          inOrder: true,
        }).assignments;
        const lastLeagueSlot = Math.max(0, ...matches.map(a => a.slot));
        if ((!opening || ambassadorsBasketball) && matches.length === groupGames.length) {
          const final = games.find(g => g.label === 'Final');
          const playoffs = scheduleDay({
            slots, courts: courtCount, games: games.filter(g => g.stage !== 'league' && g !== final),
            firstPlayoffSlot: lastLeagueSlot + 1, inOrder: format === 'placements',
          });
          matches.push(...playoffs.assignments);
          // Make the championship the only game in the last slot, once all other games fit.
          if (final && slots > 0 && !playoffs.unplaced.length && matches.every(match => match.slot < slots)) {
            matches.push({ gameId: final.id, slot: slots, court: 1 });
          }
        }
        const byId = new Map(games.map(g => [g.id, g]));
        const scheduled = new Set(matches.map(a => a.gameId));
        remaining.set(sport, games.filter(g => !scheduled.has(g.id)));
        let next = gameStart;
        for (let slot = 1; slot <= Math.max(0, ...matches.map(a => a.slot)); slot++) {
          const slotMatches = matches.filter(a => a.slot === slot);
          const previous = rows.at(-1);
          if (!slotMatches.length && previous?.activity === teamPractice) {
            next += gameMinutes;
            previous.end = time(next);
            continue;
          }
          const row = activity(next, next + gameMinutes, teamPractice);
          for (const match of slotMatches) {
            const game = byId.get(match.gameId)!;
            const position = (match.court - 1) * 2;
            row.teams[position] = game.displayTeams[0];
            row.teams[position + 1] = game.displayTeams[1];
            row.matchLabels ??= ['', ''];
            row.matchLabels[match.court - 1] = game.label;
            row.activity = '';
          }
          rows.push(row);
          next += gameMinutes;
        }
        if (next < 880) rows.push(activity(next, 880, hasCoachBlock ? COACH_ACTIVITY : teamPractice));
      }
    }
    rows.push(activity(880, 885, 'Pray and chant'));
    return plan;
  });
  return {
    weeks,
    playoffFormats,
    unscheduled: Object.fromEntries([...remaining].filter(([, games]) => games.length)
      .map(([sport, games]) => [sport, games.map(g => g.label)])),
  };
}
