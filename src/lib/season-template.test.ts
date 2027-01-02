import Papa from 'papaparse';
import { PLAYOFF_FORMATS, playoffGameCount } from './competition/bracket';
import { COACH_ACTIVITY } from './competition/playoffs';
import { scheduleCsv } from './season-template-export';
import { seasonPlan, seasonWeekNumber, juniorLeagueMinutes, sheet, HALF_COURTS, type SheetData } from './season-template';

const divisions = ['juniors', 'ambassadors'] as const;
const season = (division: typeof divisions[number]) => seasonPlan(division).weeks;
const minutes = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3));
const gameRows = (plan: SheetData) => plan.rows.filter(row => row.teams[0]);
const labels = (plan: SheetData) => plan.rows.flatMap(row => (row.matchLabels ?? []).filter(Boolean));
const coachSports = {
  juniors: ['Soccer', 'Chairball', 'Dodgeball'],
  ambassadors: ['Soccer', 'Dodgeball', 'Handball'],
};

it.each(divisions)('opens every scheduled %s session with prayer and warmup, and huddles at the closest break', division => {
  const { weeks } = seasonPlan(division);
  expect(weeks).toHaveLength(21);
  expect(seasonWeekNumber(1)).toBeNull();
  expect(seasonWeekNumber(2)).toBe(2);
  expect(weeks[20].date).toBe('2027-05-23');
  expect(weeks.filter(week => !week.rows.length).map(week => week.date))
    .toEqual(['2027-01-10', '2027-02-07', '2027-02-21', '2027-04-25', '2027-05-02']);
  for (const plan of weeks) {
    sheet.parse(plan);
    if (!plan.rows.length) continue;
    if (plan.date !== '2027-01-03') {
      expect(plan.rows[0]).toMatchObject({ start: '12:30', end: '12:35', activity: 'Gather and pray' });
      expect(plan.rows[1]).toMatchObject({ start: '12:35', end: '12:45', activity: 'Warmup' });
      const huddles = plan.rows.filter(row => row.activity === 'Huddle');
      expect(huddles).toHaveLength(1);
      const huddle = huddles[0];
      expect(minutes(huddle.end) - minutes(huddle.start)).toBe(15);
      expect(Math.abs(minutes(huddle.start) - minutes(plan.rows[0].start) - 45)).toBeLessThanOrEqual(10);
    }
    if (plan.sport !== 'Opening drills') expect(plan.rows.at(-1)?.activity).toBe('Pray and chant');
    expect(plan.rows.some(row => row.activity === 'Team practice')).toBe(false);
    plan.rows.slice(1).forEach((row, index) => expect(row.start).toBe(plan.rows[index].end));
    for (const row of gameRows(plan)) {
      const frisbeePlayoff = plan.sport === 'Frisbee' && row.matchLabels?.[0] !== 'League';
      expect(division === 'juniors' ? [frisbeePlayoff ? 15 : juniorLeagueMinutes(plan.sport)] : [15, 20, 25])
        .toContain(minutes(row.end) - minutes(row.start));
    }
  }
});

it('uses the Juniors opening for team activities and theme introduction', () => {
  const opening = season('juniors')[0];
  expect(opening.sport).toBe('Basketball');
  expect(opening.rows.map(({ start, end, activity }) => [start, end, activity])).toEqual([
    ['12:30', '12:35', 'Gather and pray'],
    ['12:35', '12:40', 'CIS rules'],
    ['12:40', '12:50', 'Announce teams'],
    ['12:50', '13:00', 'Choose team name, color and chant'],
    ['13:00', '13:20', 'Theme introduction'],
    ['13:20', '13:30', 'Icebreaker and get-to-know-you games'],
    ['13:30', '13:40', 'Basketball drills'],
    ['13:40', '13:45', 'Pray and chant'],
  ]);
  expect(gameRows(opening)).toEqual([]);
});

it('puts the rules and theme on opening Sunday and team introductions before Week 2 games', () => {
  const opening = season('ambassadors')[0];
  expect(opening.sport).toBe('Opening drills');
  expect(opening.rows[0].start).toBe('13:00');
  expect(opening.rows[2]).toMatchObject({ start: '13:15', end: '13:35', activity: 'CIS rules and theme introduction' });
  expect(opening.rows.at(-1)).toMatchObject({ start: '13:35', end: '14:50', activity: 'Drills' });
  expect(gameRows(opening)).toEqual([]);
  const weekTwo = season('ambassadors')[2];
  expect(weekTwo.rows[2]).toMatchObject({ start: '12:45', end: '13:00', activity: 'Get to know teams' });
  expect(gameRows(weekTwo)[0].start).toBe('13:00');
  expect(weekTwo.rows[4]).toMatchObject({ start: '13:20', end: '13:35', activity: 'Huddle' });
});

it.each(divisions)('schedules dedicated %s coach activity only for the selected sports', division => {
  const plans = season(division);
  const coachPlans = plans.filter(plan => plan.rows.some(row => row.activity.includes(COACH_ACTIVITY)));
  expect(coachPlans.map(plan => plan.sport)).toEqual(coachSports[division]);
  for (const plan of coachPlans) {
    expect(plan).toBe(plans.find(week => week.sport === plan.sport));
    const coached = plan.rows.filter(row => row.activity.includes(COACH_ACTIVITY));
    expect(coached).toHaveLength(1);
    expect(coached[0].activity).toBe(COACH_ACTIVITY);
    expect(minutes(coached[0].end) - minutes(coached[0].start)).toBe(15);
    expect(plan.rows[plan.rows.indexOf(coached[0]) - 1].activity).toBe('Huddle');
  }
});

it('schedules a complete round robin and playoffs for each Juniors sport', () => {
  const { weeks, playoffFormats, unscheduled } = seasonPlan('juniors');
  expect(unscheduled).toEqual({});
  for (const [sport, format] of Object.entries(playoffFormats)) {
    if (sport === 'Basketball') continue;
    const plans = weeks.filter(week => week.sport === sport);
    const expectedFormat = sport === 'Volleyball' ? 'placements' : 'tiers';
    expect(format).toBe(expectedFormat);
    const pairs = plans.flatMap(plan => plan.rows.flatMap(row =>
      (row.matchLabels ?? []).flatMap((label, court) => label === 'League' ? [row.teams.slice(2 * court, 2 * court + 2)] : [])));
    expect(pairs).toHaveLength(15);
    expect(new Set(pairs.map(pair => pair.sort().join('/'))).size).toBe(15);
    expect(plans.flatMap(labels)).toHaveLength(15 + playoffGameCount(expectedFormat, 6)!);
    expect(plans.at(-1)?.rows.at(-2)?.matchLabels).toEqual(['Final', '']);
  }
  const exceptions: Record<string, string> = { '2027-01-03': '13:45', '2027-03-28': '14:55' };
  for (const plan of weeks.filter(week => week.rows.length)) {
    expect(plan.rows.at(-1)?.end).toBe(exceptions[plan.date] ?? '14:45');
    if (plan.sport === 'Basketball') {
      expect(plan.courts).toEqual(HALF_COURTS);
      expect(gameRows(plan).every(game => !game.fullCourt)).toBe(true);
    }
  }
  expect(weeks.find(week => week.date === '2027-02-28')?.rows.some(row => row.activity === 'Pre-Soccer drills')).toBe(true);
  expect(weeks.find(week => week.date === '2027-04-18')?.rows.at(-2)?.matchLabels).toEqual(['Final', '']);
});

it('fits six Juniors group games and three head-to-head placements into five half-court slots', () => {
  const playoffs = season('juniors')[2];
  const games = gameRows(playoffs);
  expect(playoffs.courts).toEqual(HALF_COURTS);
  expect(games.map(row => row.teams)).toEqual([
    ['Team 1', 'Team 2', 'Team 4', 'Team 5'],
    ['Team 1', 'Team 3', 'Team 4', 'Team 6'],
    ['Team 2', 'Team 3', 'Team 5', 'Team 6'],
    ['Group 1 3rd', 'Group 2 3rd', 'Group 1 2nd', 'Group 2 2nd'],
    ['Group 1 1st', 'Group 2 1st', '', ''],
  ]);
  expect(games.slice(-2).map(row => row.matchLabels)).toEqual([['5th place', '3rd place'], ['Final', '']]);
  expect(labels(playoffs)).toHaveLength(9);
  expect(playoffs.rows.at(-1)?.end).toBe('14:45');
});

it('fits two-field Frisbee league games and five shorter playoff games around a standings reset', () => {
  const [opening, playoffs] = season('juniors').filter(week => week.sport === 'Frisbee');
  expect(opening.courts).toEqual(['Field 1', 'Field 2']);
  expect(labels(opening)).toEqual(Array(10).fill('League'));
  expect(labels(playoffs)).toEqual([
    ...Array(5).fill('League'), 'Semi-final 1', 'Semi-final 2', '5th place', '3rd place', 'Final',
  ]);
  expect(playoffs.rows.find(row => row.activity.startsWith('Finalize standings')))
    .toMatchObject({ start: '14:00', end: '14:05' });
  expect(playoffs.rows.at(-1)).toMatchObject({ start: '14:50', end: '14:55' });
});

it('fits the Ambassadors league-only schedule from the workbook', () => {
  const { weeks, playoffFormats, unscheduled } = seasonPlan('ambassadors');
  expect(playoffFormats).toEqual({});
  expect(unscheduled).toEqual({});
  const sports = {
    Basketball: [['2027-01-17', 10, '14:45'], ['2027-01-24', 11, '14:45']],
    Volleyball: [['2027-01-31', 6, '14:55'], ['2027-02-14', 7, '14:50'], ['2027-02-28', 8, '15:05']],
    Soccer: [['2027-03-07', 9, '14:40'], ['2027-03-14', 12, '14:45']],
    Dodgeball: [['2027-03-21', 10, '14:45'], ['2027-03-28', 11, '14:45']],
    Handball: [['2027-04-04', 7, '15:05'], ['2027-04-11', 7, '14:50'], ['2027-04-18', 7, '14:50']],
    Frisbee: [['2027-05-09', 10, '14:45'], ['2027-05-16', 11, '14:45']],
  };
  for (const [sport, sessions] of Object.entries(sports)) {
    const plans = weeks.filter(week => week.sport === sport);
    expect(plans.map(plan => [plan.date, labels(plan).length, plan.rows.at(-1)?.end])).toEqual(sessions);
    const league = plans.flatMap(plan => plan.rows.flatMap(row =>
      (row.matchLabels ?? []).flatMap((label, court) => {
        if (!label) return [];
        expect(label).toBe('League');
        return [row.teams.slice(2 * court, 2 * court + 2)];
      })));
    expect(new Set(league.map(pair => pair.sort().join('/'))).size).toBe(21);
    for (let team = 1; team <= 7; team++) {
      expect(league.filter(pair => pair.includes(`Team ${team}`))).toHaveLength(6);
    }
  }
  const soccer = weeks.filter(week => week.sport === 'Soccer');
  expect(soccer.every(plan => plan.courts.join() === 'Field 1,Field 2,Field 3')).toBe(true);
  expect(soccer.flatMap(gameRows).some(row => row.teams[5])).toBe(true);
  expect(weeks.filter(week => week.sport === 'Volleyball').flatMap(week => week.rows)
    .some(row => row.activity === 'Volleyball skills and team challenges')).toBe(false);
});

it('gives every Ambassadors Basketball team two longer games and 100 total minutes', () => {
  const games = season('ambassadors').filter(week => week.sport === 'Basketball').flatMap(gameRows);
  for (let team = 1; team <= 7; team++) {
    const durations = games.filter(game => game.teams.includes(`Team ${team}`))
      .map(game => minutes(game.end) - minutes(game.start));
    expect(durations.sort((a, b) => a - b)).toEqual([15, 15, 15, 15, 20, 20]);
  }
});

it.each(PLAYOFF_FORMATS)('accounts for every game in Juniors %s previews, including overflow', format => {
  const sports = Object.keys(seasonPlan('juniors').playoffFormats);
  const { weeks, unscheduled } = seasonPlan('juniors', Object.fromEntries(sports.map(sport => [sport, format])));
  for (const sport of sports) {
    const days = weeks.filter(week => week.sport === sport);
    for (const day of days) {
      sheet.parse(day);
      if (labels(day).includes('Final')) expect(day.rows.at(-2)?.matchLabels).toEqual(['Final', '']);
    }
    expect(days.flatMap(labels).length + (unscheduled[sport]?.length ?? 0)).toBe((sport === 'Basketball' ? 6 : 15) + playoffGameCount(format, 6)!);
  }
});

it('keeps two Juniors Basketball Sundays before three Volleyball Sundays', () => {
  const weeks = season('juniors');
  expect(weeks.filter(week => week.sport === 'Volleyball').map(week => week.date))
    .toEqual(['2027-01-24', '2027-01-31', '2027-02-14']);
  expect(weeks.filter(week => week.sport === 'Basketball').map(week => week.date))
    .toEqual(['2027-01-03', '2027-01-17']);
  const volleyball = season('juniors').filter(week => week.sport === 'Volleyball');
  expect(volleyball.map(week => labels(week).length)).toEqual([4, 7, 7]);
  expect(volleyball.map(week => week.rows.at(-1)?.end)).toEqual(['14:45', '14:45', '14:45']);
  const pairs = volleyball.flatMap(week => week.rows.flatMap(row =>
    (row.matchLabels ?? []).flatMap((label, court) => label === 'League' ? [row.teams.slice(court * 2, court * 2 + 2)] : [])));
  expect(new Set(pairs.map(pair => pair.sort().join('/'))).size).toBe(15);
  expect(labels(volleyball[2]).slice(-3)).toEqual(['5th place', '3rd place', 'Final']);
});

it('rejects double-booked teams and overlapping rows', () => {
  const plan = season('juniors')[2];
  const first = gameRows(plan)[0];
  first.teams[2] = ' team 1 ';
  expect(sheet.safeParse(plan).error?.issues[0].message).toContain('only play once');
  first.teams[2] = 'Team 4';
  first.start = '12:44';
  expect(sheet.safeParse(plan).error?.issues[0].message).toContain('time order and overlaps');
});

it('requires a team to sit out or take a break after two games in a row', () => {
  const plan = season('ambassadors').find(week => week.sport === 'Dodgeball')!;
  const [first, second] = gameRows(plan).slice(-2);
  const next = { ...second, start: second.end, end: '15:05' };
  plan.rows.splice(-1, 1, next);
  first.teams = ['Eagles', 'Tigers', '', ''];
  second.teams = [...first.teams];
  next.teams = [...first.teams];
  expect(sheet.safeParse(plan).error?.issues[0].message).toContain('needs a rest');
  next.teams = ['Lions', 'Falcons', '', ''];
  expect(sheet.safeParse(plan).success).toBe(true);
});

it('exports the location, third field, match labels and blank rows between weeks', () => {
  const [first, second] = season('ambassadors').filter(week => week.sport === 'Soccer');
  const firstGame = gameRows(first)[0];
  firstGame.teams[0] = '=1+1';
  const csv = scheduleCsv([first, second].map((plan, index) => ({
    division: 'ambassadors', week: index + 7, plan,
  })));
  const { data, errors } = Papa.parse<Record<string, string>>(csv, { header: true });
  expect(errors).toEqual([]);
  expect(data[first.rows.indexOf(firstGame)]).toMatchObject({
    Week: '7', Location: 'School', Activity: 'Sports games', 'Home 1': "'=1+1", 'Game 1': 'League',
  });
  expect(data.some(row => row['Area 3'] === 'Field 3' && row['Home 3'] && row['Away 3'] && row['Game 3'] === 'League')).toBe(true);
  expect(data[first.rows.length + 1]).toMatchObject({ Week: '8', Date: '2027-03-14' });
  expect(data.flatMap((row, index) => Object.values(row).every(value => value === '') ? [index] : []))
    .toEqual([first.rows.length]);
});
