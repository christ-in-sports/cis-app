import { season, sheet } from './season-template';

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
  expect(j[0].rows.slice(3,6).map(r => r.teams.map(t => t.at(-1)).join(''))).toEqual(['1234','4562','6135']);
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
  plan.rows[5].teams[0] = ' team 4 ';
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

it.each(['juniors', 'ambassadors'] as const)('schedules every team against all five opponents once in each %s sport', group => {
  const sports = new Map<string, string[]>();
  for (const { sport, rows } of season(group)) {
    for (const { teams } of rows) {
      for (const index of [0, 2]) {
        if (!teams[index]) continue;
        const games = sports.get(sport) ?? [];
        games.push(teams.slice(index, index + 2).sort().join('/'));
        sports.set(sport, games);
      }
    }
  }
  expect(sports.size).toBe(6);
  const teams = Array.from({ length: 6 }, (_, index) => 'Team ' + (index + 1));
  const expected = teams.flatMap((home, index) => teams.slice(index + 1).map(away => home + '/' + away));
  for (const games of sports.values()) expect(games.sort()).toEqual(expected.sort());
});
