import Papa from 'papaparse';
import { PLAYOFF_FORMATS } from './competition/bracket';
import { COACH_ACTIVITY, twoSundaySlots } from './competition/playoffs';
import { scheduleCsv } from './season-template-export';
import { seasonPlan, sheet } from './season-template';

const season = (group: 'juniors' | 'ambassadors') => seasonPlan(group).weeks;

it.each(['juniors','ambassadors'] as const)('covers the full 2027 %s calendar without conflicts', group => {
  const weeks = season(group);
  expect(weeks).toHaveLength(21);
  expect(weeks[20].date).toBe('2027-05-23');
  expect(weeks.filter(w => !w.rows.length).map(w => w.date)).toEqual(['2027-01-10','2027-02-07','2027-02-21','2027-04-25','2027-05-02']);
  for (const plan of weeks) {
    sheet.parse(plan);
    if (!plan.rows.length) continue;
    expect(plan.rows[0].start).toBe('12:30');
    expect(plan.rows.at(-1)?.end).toBe('14:45');
    const minutes = (v: string) => +v.slice(0,2)*60 + +v.slice(3);
    let gameMinutes = 20;
    if (plan.sport === 'Frisbee') gameMinutes = 12;
    if (group === 'ambassadors' && plan.sport === 'Basketball') gameMinutes = 10;
    plan.rows.forEach((row,i) => {
      if (i) expect(row.start).toBe(plan.rows[i-1].end);
      if (row.teams.some(Boolean)) expect(minutes(row.end)-minutes(row.start)).toBe(gameMinutes);
    });
    expect(plan.courts).toHaveLength(group === 'juniors' ? plan.sport === 'Frisbee' ? 1 : 2 : plan.sport === 'Dodgeball' ? 2 : 1);
  }
});
it('matches opening day, preseason and cross-division sport changes', () => {
  const j = season('juniors'), a = season('ambassadors');
  expect(j[0].rows.slice(3,5).map(r => r.teams.map(t => t.at(-1)).join(''))).toEqual(['1245','2346']);
  expect(j.filter(w => w.sport.startsWith('Pre')).map(w => w.sport)).toEqual(['Pre-Volleyball','Pre-Soccer']);
  expect(a.some(w => w.sport.startsWith('Pre'))).toBe(false);
  expect([j[11].sport,j[13].sport,j[18].sport]).toEqual(['Frisbee','Chairball','Dodgeball']);
  expect([a[11].sport,a[13].sport,a[18].sport]).toEqual(['Dodgeball','Handball','Frisbee']);
});
it('refuses conflicting courts and overlapping times', () => {
  const p = season('juniors')[0];
  p.rows[3].teams[2] = 'team 1';
  expect(sheet.safeParse(p).success).toBe(false);
  p.rows[3].teams[2] = 'Team 3';
  p.rows[3].start = '13:39';
  expect(sheet.safeParse(p).success).toBe(false);
});

it('rejects a third consecutive game across courts even with different capitalization', () => {
  const plan = season('juniors')[0];
  plan.rows[5].activity = '';
  plan.rows[5].teams = [' team 4 ', 'Team 5', '', ''];
  expect(sheet.safeParse(plan).error?.issues[0].message).toMatch(/Row 6.*team 4.*rest/);
});

it('allows a team to return after sitting out or taking a break', () => {
  const plan = season('ambassadors')[2];
  const games = plan.rows.slice(3, 8);
  for (const game of games) game.teams = ['Eagles', 'Tigers', '', ''];
  expect(sheet.safeParse(plan).success).toBe(false);
  games[2].teams = ['Lions', 'Falcons', '', ''];
  expect(sheet.safeParse(plan).success).toBe(true);
  games[2].teams = ['', '', '', ''];
  games[2].activity = 'Water break';
  expect(sheet.safeParse(plan).success).toBe(true);
});

it.each(['juniors', 'ambassadors'] as const)('uses the same two-Sunday sequence for every %s sport', division => {
  const calendar = season(division);
  const sports = new Set(calendar.filter(w => w.rows.some(r => r.teams[0])).map(w => w.sport));
  expect(sports.size).toBe(6);
  for (const sport of sports) {
    const [opening, final, ...extraWeeks] = calendar.filter(w => w.sport === sport);
    const gameRows = [opening, final].map(week => week.rows.filter(row => row.teams[0]));
    const pairs = gameRows.map(rows => rows.flatMap(row =>
      [row.teams.slice(0, 2), row.teams.slice(2, 4)].filter(([home]) => home)));
    expect(pairs).toEqual([
      [['Team 1', 'Team 2'], ['Team 4', 'Team 5'], ['Team 2', 'Team 3'], ['Team 4', 'Team 6']],
      [['Team 1', 'Team 3'], ['Team 5', 'Team 6'], ['Group A 3rd', 'Group B 3rd'],
        ['Group A 2nd', 'Group B 2nd'], ['Group A 1st', 'Group B 1st']],
    ]);
    expect(gameRows.map(rows => rows.length)).toEqual([
      twoSundaySlots(opening.courts.length, true), twoSundaySlots(final.courts.length, false),
    ]);
    expect(opening.rows.at(-2)?.activity).toBe(COACH_ACTIVITY);
    if (final.courts.length === 2) expect(final.rows.at(-2)?.activity).toBe(COACH_ACTIVITY);
    for (const extra of extraWeeks) {
      expect(extra.rows.map(r => r.activity)).toEqual(['Gather and pray', COACH_ACTIVITY, 'Pray and chant']);
    }
  }
});

it.each(PLAYOFF_FORMATS)('accounts for every game in %s templates, including overflow', format => {
  const gameCount = { traditional: 7, placements: 3, tiers: 5 }[format];
  for (const division of ['juniors', 'ambassadors'] as const) {
    const { weeks, unscheduled } = seasonPlan(division, format);
    const scheduled = new Map<string, number>();
    for (const week of weeks) {
      sheet.parse(week);
      for (const row of week.rows) {
        const count = row.teams.filter(Boolean).length / 2;
        if (count) scheduled.set(week.sport, (scheduled.get(week.sport) ?? 0) + count);
      }
    }
    expect(scheduled.size).toBe(6);
    for (const [sport, count] of scheduled) expect(count + (unscheduled[sport]?.length ?? 0)).toBe(6 + gameCount);
    if (format === 'placements') expect(unscheduled).toEqual({});
  }
});

it('exports sports games, separates weeks, and preserves activities and literal spreadsheet text', () => {
  const [first, off, second] = season('juniors');
  first.rows[3].teams[0] = '=1+1';
  const csv = scheduleCsv([first, off, second].map((plan, index) => ({
    division: 'juniors', week: index + 1, plan,
  })));
  const { data, errors } = Papa.parse<Record<string, string>>(csv, { header: true });
  expect(errors).toEqual([]);
  expect(data[3]).toMatchObject({
    Division: 'Juniors', Week: '1', Activity: 'Sports games',
    'Home 1': "'=1+1", 'Game 2': 'Group B league', 'Away 2': 'Team 5',
  });
  expect(data.some(row => row.Activity === COACH_ACTIVITY)).toBe(true);
  expect(data.find(row => row['Game 1'] === 'Final')).toMatchObject({ Week: '3', Activity: 'Sports games' });
  expect(data[first.rows.length + 1]).toMatchObject({ Week: '2', 'Sport or event': 'Off', Start: '' });
  expect(data.flatMap((row, index) => Object.values(row).every(value => value === '') ? [index] : []))
    .toEqual([first.rows.length, first.rows.length + 2]);

  const weeklyCsv = scheduleCsv([{ division: 'juniors', week: 3, plan: second }]);
  const weekly = Papa.parse<Record<string, string>>(weeklyCsv, { header: true }).data;
  expect(weekly).toHaveLength(second.rows.length);
  expect(weekly.find(row => row['Game 1'] === 'Final')?.Activity).toBe('Sports games');
});
