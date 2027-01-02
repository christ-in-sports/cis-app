import Papa from 'papaparse';
import { PLAYOFF_FORMATS, playoffGameCount } from './competition/bracket';
import { COACH_ACTIVITY } from './competition/playoffs';
import { scheduleCsv } from './season-template-export';
import { seasonPlan, seasonWeekNumber, juniorLeagueMinutes, sheet, TEAM_INTRODUCTIONS, HALF_COURTS, FULL_COURT, type SheetData } from './season-template';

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
    expect(plan.rows.at(-1)?.activity).toBe('Pray and chant');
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

it('gives Ambassadors 20 minutes for the theme and two league slots before 3 p.m.', () => {
  const opening = season('ambassadors')[0];
  expect(opening.rows[0].start).toBe('13:45');
  expect(opening.rows.at(-1)?.end).toBe('15:00');
  expect(opening.rows.find(row => row.activity === 'Theme introduction')).toMatchObject({ start: '14:05', end: '14:25' });
  expect(opening.rows.some(row => row.activity === TEAM_INTRODUCTIONS)).toBe(true);
  expect(labels(opening)).toHaveLength(4);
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

it('retains Ambassadors group and placement games for the other five sports', () => {
  const { weeks, playoffFormats, unscheduled } = seasonPlan('ambassadors');
  expect(unscheduled).toEqual({});
  for (const sport of ['Volleyball', 'Soccer', 'Dodgeball', 'Handball', 'Frisbee']) {
    expect(playoffFormats[sport]).toBe('placements');
    const plans = weeks.filter(week => week.sport === sport);
    const twoAreas = ['Dodgeball', 'Frisbee'].includes(sport);
    expect(plans.map(plan => labels(plan).length)).toEqual(twoAreas ? [8, 8] : sport === 'Volleyball' ? [4, 6, 6] : [5, 5, 6]);
    expect(plans.every(plan => plan.courts.length === (twoAreas ? 2 : 1))).toBe(true);
    expect(plans.every(plan => plan.location === (['Volleyball', 'Dodgeball'].includes(sport) ? 'CYC' : 'School'))).toBe(true);
    const league = plans.flatMap(plan => plan.rows.flatMap(row =>
      (row.matchLabels ?? []).flatMap((label, court) => label.endsWith('league') ? [row.teams.slice(2 * court, 2 * court + 2)] : [])));
    expect(new Set(league.map(pair => pair.sort().join('/'))).size).toBe(12);
    for (let team = 1; team <= 8; team++) {
      expect(league.filter(pair => pair.includes(`Team ${team}`))).toHaveLength(3);
    }
    expect(plans.flatMap(labels).filter(label => !label.endsWith('league')).sort()).toEqual(['3rd place', '5th place', '7th place', 'Final']);
    expect(plans.at(-1)?.rows.at(-2)?.matchLabels).toContain('Final');
    if (sport === 'Volleyball') {
      expect(plans.map(plan => plan.rows.at(-1)?.end)).toEqual(['14:45', '14:35', '14:35']);
      for (const game of plans.flatMap(gameRows)) expect(minutes(game.end) - minutes(game.start)).toBe(15);
    }
  }
});

it('accounts for every game when previewing alternate Ambassadors playoffs', () => {
  const { weeks, unscheduled } = seasonPlan('ambassadors', { Volleyball: 'tiers' });
  const plans = weeks.filter(week => week.sport === 'Volleyball');
  const matches = plans.flatMap(labels);
  expect(matches.filter(label => label.endsWith('league'))).toHaveLength(12);
  expect(unscheduled.Volleyball).toContain('Final');
  expect(matches.length + unscheduled.Volleyball.length).toBe(12 + playoffGameCount('tiers', 8)!);
  for (const plan of plans) sheet.parse(plan);
});

it('keeps the rainy full-court bracket within the opening 75 minutes', () => {
  const plans = seasonPlan('ambassadors', {}, 'rainy').weeks.filter(week => week.sport === 'Basketball');
  expect(plans.map(plan => plan.date)).toEqual(['2027-01-03', '2027-01-17']);
  expect(plans.map(plan => plan.courts)).toEqual([[FULL_COURT], [FULL_COURT]]);
  expect(plans.map(plan => labels(plan).length)).toEqual([2, 10]);
  expect(plans.map(plan => plan.rows.at(-1)?.end)).toEqual(['15:00', '15:55']);
  expect(gameRows(plans[0])[0].teams.slice(0, 2)).toEqual(['Team 1', 'Team 8']);
  expect(plans[1].rows.at(-2)?.matchLabels).toEqual(['Final', '']);
  for (const plan of plans) sheet.parse(plan);
});

it('runs Ambassadors league games in parallel and reserves the whole court for playoffs', () => {
  const plans = season('ambassadors').filter(week => week.sport === 'Basketball');
  expect(plans.map(plan => labels(plan).length)).toEqual([4, 12]);
  expect(plans.every(plan => plan.courts.join() === HALF_COURTS.join())).toBe(true);
  expect(plans[1].rows.at(-1)?.end).toBe('15:10');
  const games = plans.flatMap(gameRows);
  expect(games.filter(row => row.fullCourt).map(row => row.matchLabels)).toEqual([
    ['7th place', ''], ['5th place', ''], ['3rd place', ''], ['Final', ''],
  ]);
  expect(games.filter(row => !row.fullCourt).every(row => row.teams[2] && row.teams[3])).toBe(true);
  const fullCourtRow = gameRows(plans[1]).find(row => row.fullCourt)!;
  fullCourtRow.teams[2] = 'Team 5';
  fullCourtRow.teams[3] = 'Team 6';
  expect(sheet.safeParse(plans[1]).error?.issues.some(issue => issue.message.includes('uses both halves'))).toBe(true);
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

it('opens both divisions with two Basketball Sundays before three Volleyball Sundays', () => {
  for (const division of divisions) {
    const weeks = season(division);
    expect(weeks.filter(week => week.sport === 'Volleyball').map(week => week.date))
      .toEqual(['2027-01-24', '2027-01-31', '2027-02-14']);
    expect(weeks.filter(week => week.sport === 'Basketball').map(week => week.date))
      .toEqual(['2027-01-03', '2027-01-17']);
  }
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

it('exports the location, match labels, activities and blank rows between weeks', () => {
  const [first, off, second] = season('ambassadors');
  const firstGame = gameRows(first)[0];
  firstGame.teams[0] = '=1+1';
  const csv = scheduleCsv([first, off, second].map((plan, index) => ({
    division: 'ambassadors', week: seasonWeekNumber(index), plan,
  })));
  const { data, errors } = Papa.parse<Record<string, string>>(csv, { header: true });
  expect(errors).toEqual([]);
  expect(data[first.rows.indexOf(firstGame)]).toMatchObject({
    Week: '1', Location: 'School', Activity: 'Sports games',
    'Home 1': "'=1+1", 'Game 1': 'Group A league', 'Away 1': 'Team 2',
  });
  expect(data.find(row => row['Game 1'] === 'Final')).toMatchObject({ 'Area 1': FULL_COURT, 'Area 2': '' });
  expect(data[first.rows.length + 1]).toMatchObject({ Week: '', 'Sport or event': 'Off', Start: '' });
  expect(data[first.rows.length + 3]).toMatchObject({ Week: '2', Date: '2027-01-17' });
  expect(data.flatMap((row, index) => Object.values(row).every(value => value === '') ? [index] : []))
    .toEqual([first.rows.length, first.rows.length + 2]);
});
