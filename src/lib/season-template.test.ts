import Papa from 'papaparse';
import { PLAYOFF_FORMATS, playoffGameCount } from './competition/bracket';
import { COACH_ACTIVITY } from './competition/playoffs';
import { scheduleCsv } from './season-template-export';
import { seasonPlan, sheet, templateTeamCount } from './season-template';

const season = (group: 'juniors' | 'ambassadors') => seasonPlan(group).weeks;

it.each(['juniors','ambassadors'] as const)('covers the full 2027 %s calendar without conflicts', group => {
  const weeks = season(group);
  expect(weeks).toHaveLength(21);
  expect(weeks[20].date).toBe('2027-05-23');
  expect(weeks.filter(w => !w.rows.length).map(w => w.date)).toEqual(['2027-01-10','2027-02-07','2027-02-21','2027-04-25','2027-05-02']);
  for (const plan of weeks) {
    sheet.parse(plan);
    expect(plan.rows.some(row => row.activity === 'Open time')).toBe(false);
    if (!plan.rows.length) continue;
    expect(plan.rows[0].start).toBe('12:30');
    expect(plan.rows.at(-1)?.end).toBe('14:45');
    const minutes = (v: string) => +v.slice(0,2)*60 + +v.slice(3);
    plan.rows.forEach((row,i) => {
      if (i) expect(row.start).toBe(plan.rows[i-1].end);
      if (row.teams.some(Boolean)) expect(minutes(row.end)-minutes(row.start)).toBe(20);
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
  const games = plan.rows.filter(row => row.teams[0]).slice(0, 5);
  for (const game of games) game.teams = ['Eagles', 'Tigers', '', ''];
  expect(sheet.safeParse(plan).success).toBe(false);
  games[2].teams = ['Lions', 'Falcons', '', ''];
  expect(sheet.safeParse(plan).success).toBe(true);
  games[2].teams = ['', '', '', ''];
  games[2].activity = 'Water break';
  expect(sheet.safeParse(plan).success).toBe(true);
});

it.each(['juniors', 'ambassadors'] as const)('uses one coach block per %s sport and finishes all games that fit', division => {
  const { weeks, unscheduled, playoffFormats } = seasonPlan(division);
  const sports = Object.keys(playoffFormats);
  expect(sports).toHaveLength(division === 'juniors' ? 6 : 5);
  expect(unscheduled).toEqual({});
  for (const sport of sports) {
    const plans = weeks.filter(week => week.sport === sport);
    const games = plans.map(plan => plan.rows.flatMap(row => (row.matchLabels ?? []).flatMap((label, court) =>
      label ? [{ label, teams: row.teams.slice(court * 2, court * 2 + 2) }] : [])));
    const league = games.flat().filter(game => game.label.endsWith('league'));
    const playoffs = games.flat().filter(game => !game.label.endsWith('league'));
    const coach = plans.flatMap(plan => plan.rows.filter(row => row.activity === COACH_ACTIVITY));
    expect(coach).toHaveLength(sport === 'Frisbee' ? 0 : 1);
    if (coach.length) expect(coach[0].end).toBe('14:40');
    const finalsDay = plans.find(plan => plan.rows.some(row => row.matchLabels?.includes('Final')));
    expect(finalsDay?.rows.at(-2)).toMatchObject({ end: '14:40', matchLabels: ['Final', ''] });
    expect(finalsDay?.rows.at(-1)?.activity).toBe('Pray and chant');
    const leagueTeams = templateTeamCount[division];
    const expectedGames = division === 'ambassadors' && sport !== 'Frisbee' ? 3 : 2;
    const pairs = league.map(game => [...game.teams].sort().join('/'));
    expect(new Set(pairs).size).toBe(league.length);
    expect(league.flatMap(game => game.teams)).toHaveLength(leagueTeams * expectedGames);
    for (let team = 1; team <= leagueTeams; team++) {
      expect(league.filter(game => game.teams.includes(`Team ${team}`))).toHaveLength(expectedGames);
    }
    if (division === 'juniors') {
      expect(games.map(day => day.length)).toEqual(plans.map((_, i) => i === 0 ? 4 : i === 1 ? sport === 'Frisbee' ? 5 : 7 : 0));
      expect(playoffFormats[sport]).toBe(sport === 'Frisbee' ? 'placements' : 'tiers');
    } else {
      expect(playoffs.map(game => game.label).sort()).toEqual(['3rd place', '5th place', '7th place', 'Final']);
      if (sport === 'Frisbee') {
        expect(games.map(day => day.length)).toEqual([6, 6]);
        expect(plans.map(plan => plan.rows[1].start)).toEqual(['12:40', '12:40']);
      }
    }
  }
});

it('fits one friendly per Ambassadors Basketball team and a seven-game draw on the two existing Sundays', () => {
  const { weeks, unscheduled } = seasonPlan('ambassadors', { Basketball: 'tiers' });
  const [opening, finals] = weeks.filter(week => week.sport === 'Basketball');
  expect([opening.date, finals.date]).toEqual(['2027-01-03', '2027-01-17']);
  expect([opening.rows[1].start, finals.rows[1].start]).toEqual(['12:40', '12:40']);
  const [firstDay, secondDay] = [opening, finals].map(week => week.rows.filter(row => row.teams[0]));
  expect(firstDay.map(row => row.matchLabels?.[0])).toEqual([
    'Friendly', 'Friendly', 'Friendly', 'Friendly', 'Quarter-final 1',
  ]);
  expect(secondDay.map(row => row.matchLabels?.[0])).toEqual([
    'Quarter-final 2', 'Quarter-final 3', 'Quarter-final 4', 'Semi-final 1', 'Semi-final 2', 'Final',
  ]);
  expect(firstDay.slice(0, 4).flatMap(row => row.teams.slice(0, 2))).toEqual(
    Array.from({ length: 8 }, (_, index) => `Team ${index + 1}`),
  );
  const quarterFinalTeams = [...firstDay.slice(4), ...secondDay.slice(0, 3)].flatMap(row => row.teams.slice(0, 2));
  expect(quarterFinalTeams.sort()).toEqual(Array.from({ length: 8 }, (_, index) => `Draw seed ${index + 1}`));
  expect(opening.rows.at(-2)).toMatchObject({ start: '14:20', end: '14:40', activity: COACH_ACTIVITY });
  expect(finals.rows.at(-2)).toMatchObject({ start: '14:20', end: '14:40', matchLabels: ['Final', ''] });
  expect(unscheduled.Basketball).toBeUndefined();
});

it('uses the remaining first-session time for coaches and schedules team practice on other Sundays', () => {
  const weeks = season('juniors');
  expect(weeks.find(week => week.sport === 'Volleyball')?.rows.at(-2)).toMatchObject({
    start: '13:40', end: '14:40', activity: COACH_ACTIVITY,
  });
  expect(weeks.filter(week => week.sport === 'Chairball').at(-1)?.rows).toContainEqual({
    start: '12:40', end: '14:40', activity: 'Team practice', teams: ['', '', '', ''],
  });
  expect(weeks.find(week => week.sport === 'Frisbee')?.rows.at(-2)?.activity).toBe('Team practice');
});

it.each(PLAYOFF_FORMATS)('accounts for every game in %s templates, including overflow', format => {
  for (const division of ['juniors', 'ambassadors'] as const) {
    const formats = Object.fromEntries(Object.keys(seasonPlan(division).playoffFormats).map(sport => [sport, format]));
    const { weeks, unscheduled } = seasonPlan(division, formats);
    const playoffGames = playoffGameCount(format, templateTeamCount[division])!;
    const scheduled = new Map<string, number>();
    for (const week of weeks) {
      sheet.parse(week);
      const final = week.rows.find(row => row.matchLabels?.includes('Final'));
      if (final) {
        expect(final).toBe(week.rows.at(-2));
        expect(final.matchLabels).toEqual(['Final', '']);
      }
      for (const row of week.rows) {
        const count = row.teams.filter(Boolean).length / 2;
        if (count) scheduled.set(week.sport, (scheduled.get(week.sport) ?? 0) + count);
      }
    }
    expect(scheduled.size).toBe(6);
    for (const [sport, count] of scheduled) {
      if (division === 'ambassadors' && sport === 'Basketball') {
        expect(count).toBe(11);
        continue;
      }
      const groupGames = division === 'juniors' ? 6 : sport === 'Frisbee' ? 8 : 12;
      expect(count + (unscheduled[sport]?.length ?? 0)).toBe(groupGames + playoffGames);
    }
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
  expect(data.find(row => row['Game 1'] === 'Final' || row['Game 2'] === 'Final')).toMatchObject({ Week: '3', Activity: 'Sports games' });
  expect(data[first.rows.length + 1]).toMatchObject({ Week: '2', 'Sport or event': 'Off', Start: '' });
  expect(data.flatMap((row, index) => Object.values(row).every(value => value === '') ? [index] : []))
    .toEqual([first.rows.length, first.rows.length + 2]);

  const weeklyCsv = scheduleCsv([{ division: 'juniors', week: 3, plan: second }]);
  const weekly = Papa.parse<Record<string, string>>(weeklyCsv, { header: true }).data;
  expect(weekly).toHaveLength(second.rows.length);
  expect(weekly.find(row => row['Game 1'] === 'Final' || row['Game 2'] === 'Final')?.Activity).toBe('Sports games');
});
