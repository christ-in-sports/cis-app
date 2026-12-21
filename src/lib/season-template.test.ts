import Papa from 'papaparse';
import { PLAYOFF_FORMATS, playoffGameCount } from './competition/bracket';
import { COACH_ACTIVITY } from './competition/playoffs';
import { scheduleCsv } from './season-template-export';
import { seasonPlan, sheet, type SheetData } from './season-template';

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
    expect(plan.rows[0]).toMatchObject({ start: '12:30', end: '12:40', activity: 'Gather and pray' });
    expect(plan.rows[1]).toMatchObject({ start: '12:40', end: '12:50', activity: 'Warmup' });
    const huddles = plan.rows.filter(row => row.activity === 'Huddle');
    expect(huddles).toHaveLength(1);
    const huddle = huddles[0];
    expect(minutes(huddle.end) - minutes(huddle.start)).toBe(15);
    expect(Math.abs(minutes(huddle.start) - minutes('13:15'))).toBeLessThanOrEqual(5);
    expect(plan.rows.at(-1)?.activity).toBe('Pray and chant');
    expect(plan.rows.some(row => row.activity === 'Team practice')).toBe(false);
    plan.rows.slice(1).forEach((row, index) => expect(row.start).toBe(plan.rows[index].end));
    for (const row of gameRows(plan)) {
      expect(division === 'juniors' ? [20] : [15, 20, 25]).toContain(minutes(row.end) - minutes(row.start));
    }
  }
});

it.each(divisions)('puts introductions and the huddle before week-one %s games', division => {
  const { rows } = season(division)[0];
  expect(rows.slice(0, 4).map(row => row.activity)).toEqual(['Gather and pray', 'Warmup', 'Get to know teams', 'Huddle']);
  expect(rows[3]).toMatchObject({ start: '13:15', end: '13:30' });
  expect(rows[4].teams[0]).toBe('Team 1');
  expect(rows[4].start).toBe('13:30');
  expect(season(division).slice(1).flatMap(plan => plan.rows).some(row => row.activity === 'Get to know teams')).toBe(false);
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

it('keeps the Juniors game counts and preseason dates', () => {
  const { weeks, playoffFormats, unscheduled } = seasonPlan('juniors');
  expect(unscheduled).toEqual({});
  expect(weeks.filter(week => week.sport.startsWith('Pre-')).map(week => week.sport)).toEqual(['Pre-Volleyball', 'Pre-Soccer']);
  for (const [sport, format] of Object.entries(playoffFormats)) {
    const plans = weeks.filter(week => week.sport === sport);
    expect(format).toBe(sport === 'Frisbee' ? 'placements' : 'tiers');
    expect(labels(plans[0])).toHaveLength(4);
    expect(labels(plans[1])).toHaveLength(sport === 'Frisbee' ? 5 : 7);
    expect(plans[1].rows.at(-2)?.matchLabels).toEqual(['Final', '']);
    expect(plans[1].rows.filter(row => row.activity.startsWith('Huddle'))[0].start).toBe('13:10');
  }
  expect(weeks.find(week => week.date === '2027-03-28')?.rows.at(-1)?.end).toBe('14:50');
});

it('matches the new Ambassadors workbook across all six sports', () => {
  const { weeks, playoffFormats, unscheduled } = seasonPlan('ambassadors');
  expect(unscheduled).toEqual({});
  for (const sport of ['Basketball', 'Volleyball', 'Soccer', 'Dodgeball', 'Handball', 'Frisbee']) {
    expect(playoffFormats[sport]).toBe('placements');
    const plans = weeks.filter(week => week.sport === sport);
    const twoAreas = ['Basketball', 'Dodgeball', 'Frisbee'].includes(sport);
    expect(plans.map(plan => labels(plan).length)).toEqual(twoAreas ? [8, 8] : [5, 5, 6]);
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
    expect(plans[0].rows.find(row => row.activity.startsWith('Huddle'))?.start).toBe(twoAreas ? '13:15' : '13:20');
    const extension = sport === 'Basketball' ? 25 : coachSports.ambassadors.includes(sport) ? 15 : 0;
    expect(minutes(plans[0].rows.at(-1)!.end)).toBe(minutes(twoAreas ? '14:45' : '14:50') + extension);
  }
});

it('accounts for every game when previewing alternate Ambassadors playoffs', () => {
  const { weeks, unscheduled } = seasonPlan('ambassadors', { Basketball: 'tiers' });
  const plans = weeks.filter(week => week.sport === 'Basketball');
  const matches = plans.flatMap(labels);
  expect(matches.filter(label => label.endsWith('league'))).toHaveLength(12);
  expect(unscheduled.Basketball).toContain('Final');
  expect(matches.length + unscheduled.Basketball.length).toBe(12 + playoffGameCount('tiers', 8)!);
  for (const plan of plans) sheet.parse(plan);
});

it('keeps the two-Sunday, one-court rainy Basketball bracket available', () => {
  const plans = seasonPlan('ambassadors', {}, 'rainy').weeks.filter(week => week.sport === 'Basketball');
  expect(plans.map(plan => plan.date)).toEqual(['2027-01-03', '2027-01-17']);
  expect(plans.map(plan => plan.courts)).toEqual([['Court 1'], ['Court 1']]);
  expect(plans.map(plan => labels(plan).length)).toEqual([6, 6]);
  expect(plans[0].rows[2].activity).toBe('Get to know teams');
  expect(plans[0].rows[3].activity).toBe('Huddle');
  expect(gameRows(plans[0])[0].teams.slice(0, 2)).toEqual(['Team 1', 'Team 8']);
  expect(plans.flatMap(plan => plan.rows).some(row => row.activity.includes(COACH_ACTIVITY))).toBe(false);
  expect(plans[1].rows.at(-2)?.matchLabels).toEqual(['Final', '']);
  for (const plan of plans) sheet.parse(plan);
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
    expect(days.flatMap(labels).length + (unscheduled[sport]?.length ?? 0)).toBe(6 + playoffGameCount(format, 6)!);
  }
});

it('rejects double-booked teams and overlapping rows', () => {
  const plan = season('juniors')[0];
  const first = gameRows(plan)[0];
  first.teams[2] = ' team 1 ';
  expect(sheet.safeParse(plan).error?.issues[0].message).toContain('only play once');
  first.teams[2] = 'Team 4';
  first.start = '12:49';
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
  gameRows(first)[0].teams[0] = '=1+1';
  const csv = scheduleCsv([first, off, second].map((plan, index) => ({
    division: 'ambassadors', week: index + 1, plan,
  })));
  const { data, errors } = Papa.parse<Record<string, string>>(csv, { header: true });
  expect(errors).toEqual([]);
  expect(data[4]).toMatchObject({
    Week: '1', Location: 'School', Activity: 'Sports games',
    'Home 1': "'=1+1", 'Game 2': 'Group B league', 'Away 2': 'Team 6',
  });
  expect(data.find(row => row['Game 2'] === 'Final')).toMatchObject({ Week: '3', Activity: 'Sports games' });
  expect(data[first.rows.length + 1]).toMatchObject({ Week: '2', 'Sport or event': 'Off', Start: '' });
  expect(data.flatMap((row, index) => Object.values(row).every(value => value === '') ? [index] : []))
    .toEqual([first.rows.length, first.rows.length + 2]);
});
