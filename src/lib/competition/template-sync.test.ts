import { seasonPlan, sheet, templateTeamCount, type Division } from '../season-template';
import { generateLeague } from './fixtures';
import { generateBracket, playoffShape } from './bracket';
import { bracketToRpc, leagueToRpc, type RpcGame } from './plan';
import { seededRng } from './rng';
import { effectiveWeek, templateDraw, showFixtures, templateSchedule, templateFormat, type Fixture } from './template-sync';

const windowDates = { starts_on: null, ends_on: null };
const fixture = (game: RpcGame): Fixture => ({
  ...game, id: game.key, status: 'scheduled', scheduled_date: null, scheduled_time: null,
  court: null, winner_to_game_id: game.winner_to?.key ?? null, loser_to_game_id: game.loser_to?.key ?? null,
  group_label: game.group_label ?? null,
});

function setup(division: Division, sport: string) {
  const ids = Array.from({ length: templateTeamCount[division] }, (_, i) => 'id' + i);
  const leagueStructure = division === 'juniors' && sport === 'basketball' ? 'groups' : 'round_robin';
  const league = generateLeague(ids, leagueStructure, seededRng(15), division === 'juniors');
  const bracket = division === 'ambassadors' ? [] : generateBracket({ seeds: ids, shape: playoffShape(templateFormat(division, sport)) });
  const games = [...leagueToRpc(league.fixtures), ...bracketToRpc(bracket)].map(fixture);
  const block = { sport, division, league_structure: leagueStructure,
    format: division === 'ambassadors' ? 'league' : 'league_knockout' } as const;
  const draw = templateDraw(block, games)!;
  const names = new Map(ids.map(id => [id, 'Club ' + id]));
  const weeks = seasonPlan(division).weeks.filter(w => w.sport === draw.sport);
  return { draw, block, names, weeks, games };
}

for (const division of ['juniors', 'ambassadors'] as const) {
  const sports = [...new Set(seasonPlan(division).weeks.filter(w => w.rows.some(row => row.teams.some(Boolean))).map(w => w.sport))];
  it.each(sports)('matches ' + division + ' %s dates, times, courts and teams', sport => {
    const { draw, names, weeks, games } = setup(division, sport.toLowerCase());
    const scheduled = templateSchedule(draw, new Map(), windowDates, []);
    expect(scheduled).toHaveLength(games.length);
    for (const plan of weeks) {
      const displayed = showFixtures(plan, draw, names);
      sheet.parse(displayed);
      for (const row of displayed.rows) {
        for (const [court, label] of (row.matchLabels ?? []).entries()) {
          if (!label) continue;
          const item = scheduled.find(i => i.scheduled_date === plan.date && i.scheduled_time === row.start && i.court === court + 1);
          const game = games.find(g => g.id === item?.game_id)!;
          expect(game).toBeDefined();
          if (game.home_team_id) expect(row.teams[court * 2]).toBe(names.get(game.home_team_id));
          if (game.away_team_id) expect(row.teams[court * 2 + 1]).toBe(names.get(game.away_team_id));
        }
      }
    }
  });
}

it('uses current names and restores numbered slots after either kind of reset', () => {
  const { draw, names, weeks, block, games } = setup('juniors', 'soccer');
  const first = weeks[0];
  const before = showFixtures(first, draw, names);
  expect(before.rows[2].teams[0]).toMatch(/^Club /);
  const renamed = new Map([...names].map(([id, name]) => [id, 'New ' + name]));
  expect(showFixtures(first, templateDraw(block, [...games].reverse())!, renamed).rows[2].teams[0])
    .toBe('New ' + before.rows[2].teams[0]);
  expect(templateDraw(block, [])).toBeNull();
  expect(showFixtures(first, undefined, names).rows[2].teams[0]).toBe('Team 1');
  const reset = { ...first, resetDraw: draw.generation };
  expect(showFixtures(reset, draw, names).rows[2].teams[0]).toBe('Team 1');
  expect(showFixtures(reset, { ...draw, generation: 'new' }, names).rows).toEqual(before.rows);
});

it('respects saved times, occupied courts, block bounds and previously played games', () => {
  const { draw, weeks } = setup('ambassadors', 'dodgeball');
  const first = weeks[0];
  first.rows[2].start = '12:51';
  const saved = new Map([[12, first]]);
  const bounds = { ...windowDates, ends_on: first.date };
  const items = templateSchedule(draw, saved, bounds, []);
  expect(items).toHaveLength(10);
  expect(items[0].scheduled_time).toBe('12:51');
  draw.games.find(g => g.id === items[1].game_id)!.status = 'completed';
  Object.assign(draw.games.find(g => g.id === items[2].game_id)!, items[2]);
  expect(templateSchedule(draw, saved, bounds, [items[0]])).toEqual(items.slice(3));
});

it('leaves a legacy one-court Basketball bracket to the manual scheduler', () => {
  const seeds = Array.from({ length: 8 }, (_, i) => 'id' + i);
  const games = bracketToRpc(generateBracket({ seeds, shape: 'full' })).map(fixture);
  expect(templateDraw({ sport: 'basketball', division: 'ambassadors', format: 'knockout', league_structure: null }, games)).toBeNull();
});

it('uses the league-only templates instead of older saved Basketball and Volleyball rotations', () => {
  for (const sport of ['basketball', 'volleyball']) {
    const { draw, weeks } = setup('ambassadors', sport);
    const [first] = weeks;
    const index = seasonPlan('ambassadors').weeks.findIndex(week => week.date === first.date);
    const saved = new Map([[index + 1, { ...first, templateVersion: 15, rows: [] }]]);
    expect(templateSchedule(draw, saved, windowDates, [])).toEqual(templateSchedule(draw, new Map(), windowDates, []));
  }
});

it('respects a manual court swap and skips an occupied time window on retry', () => {
  const { draw, names, weeks } = setup('juniors', 'basketball');
  const items = templateSchedule(draw, new Map(), windowDates, []);
  const [first, second] = items;
  const game = draw.games.find(g => g.id === second.game_id)!;
  Object.assign(game, first);
  const displayed = showFixtures(weeks[1], draw, names);
  expect(displayed.rows[2].teams[0]).toBe(names.get(game.home_team_id!));
  expect(displayed.rows[2].matchLabels?.[0]).toBe('Group 2 league');
  const occupied = [{ ...first, scheduled_time: '12:45:00', minutes: 20 }];
  const retry = templateSchedule(draw, new Map(), windowDates, occupied);
  expect(retry.map(item => item.game_id)).not.toContain(first.game_id);
  expect(retry.map(item => item.game_id)).not.toContain(second.game_id);
});

it('leaves a mismatched roster and the older grouped rotation to the manual scheduler', () => {
  const { block, games } = setup('juniors', 'soccer');
  expect(templateDraw({ ...block, division: 'ambassadors' }, games)).toBeNull();
  expect(templateDraw({ ...block, league_structure: 'groups' }, games)).toBeNull();
});

it('does not try to fit an eight-team draw into the seven-team Ambassadors template', () => {
  const { block } = setup('ambassadors', 'basketball');
  const teams = Array.from({ length: 8 }, (_, i) => 'id' + i);
  const league = generateLeague(teams, 'round_robin', seededRng(15));
  expect(templateDraw(block, leagueToRpc(league.fixtures).map(fixture))).toBeNull();
});

it('uses the current calendar for old opening weeks and keeps unaffected saved plans', () => {
  const basketball = seasonPlan('ambassadors').weeks[0];
  const earlier = { ...basketball, templateVersion: 12, sport: 'Volleyball', courts: ['Court 1'] };
  expect(effectiveWeek('ambassadors', basketball, earlier)).toBe(basketball);
  const volleyball = seasonPlan('juniors').weeks[3];
  expect(effectiveWeek('juniors', volleyball, { ...volleyball, templateVersion: 12, location: 'Gym' })).toBe(volleyball);
  const soccer = seasonPlan('juniors').weeks[8];
  const saved = { ...soccer, templateVersion: 12, location: 'Saved field' };
  expect(effectiveWeek('juniors', soccer, saved)).toBe(saved);
});

it('matches Soccer on the third field and leaves other fields available when one is occupied', () => {
  const { draw } = setup('ambassadors', 'soccer');
  const items = templateSchedule(draw, new Map(), windowDates, []);
  const thirdField = items.find(item => item.court === 3)!;
  expect(thirdField.scheduled_date).toBe('2027-03-07');
  const retry = templateSchedule(draw, new Map(), windowDates, [{ ...thirdField, minutes: 20 }]);
  expect(retry).toEqual(items.filter(item => item.game_id !== thirdField.game_id));
});
