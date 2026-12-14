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
    plan.rows.forEach((row,i) => {
      if (i) expect(row.start).toBe(plan.rows[i-1].end);
      if (row.teams.some(Boolean)) expect(minutes(row.end)-minutes(row.start)).toBe(20);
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
