import { randomUUID } from 'crypto';
import { asUser, createProfile, grantRole, makePool, withTx } from './helpers';

const pool = makePool();
afterAll(async () => pool.end());

it('allows only Directors to assign serving accounts in the current season', async () => {
  await withTx(pool, async client => {
    const ids = [];
    for (let index = 0; index < 4; index++) {
      ids.push(await createProfile(client, { email: `${randomUUID()}@local.test` }));
    }
    const [director, coach, admin, parent] = ids;
    await grantRole(client, director, 'director');
    await grantRole(client, coach, 'coach');
    await grantRole(client, admin, 'admin');
    await grantRole(client, parent, 'parent');
    await client.query('update seasons set is_current=false where is_current');
    const current = randomUUID(), former = randomUUID();
    await client.query("insert into seasons (id, name, is_current) values ($1, 'Current', true), ($2, 'Former', false)", [current, former]);

    const assign = (by: string, to: string, season: string) => asUser(client, by, () =>
      client.query("insert into servant_season_assignments values ($1, $2, 'juniors')", [season, to]));
    await expect(assign(admin, coach, current)).rejects.toMatchObject({ code: '42501' });
    await expect(assign(coach, coach, current)).rejects.toMatchObject({ code: '42501' });
    await expect(assign(director, coach, former)).rejects.toMatchObject({ code: '42501' });
    await expect(assign(director, parent, current)).rejects.toMatchObject({ code: '42501' });
    expect((await assign(director, coach, current)).rowCount).toBe(1);
    expect((await asUser(client, admin, () => client.query('select * from servant_season_assignments'))).rows).toEqual([]);
    expect((await asUser(client, coach, () => client.query('select division from servant_season_assignments'))).rows)
      .toEqual([{ division: 'juniors' }]);
    const edit = (by: string, division: string | null) => asUser(client, by, () => client.query(
      'update servant_season_assignments set division=$1 where season_id=$2 and user_id=$3 returning division', [division, current, coach],
    ));
    expect((await edit(coach, 'ambassadors')).rowCount).toBe(0);
    expect((await edit(director, 'ambassadors')).rows).toEqual([{ division: 'ambassadors' }]);
    expect((await edit(director, null)).rows).toEqual([{ division: null }]);
    await client.query('delete from user_roles where user_id=$1', [coach]);
    expect((await asUser(client, coach, () => client.query('select * from servant_season_assignments'))).rows).toEqual([]);
    await grantRole(client, coach, 'coach');
    await client.query('update seasons set is_current=false where id=$1', [current]);
    expect((await edit(director, 'juniors')).rowCount).toBe(0);
    expect((await asUser(client, coach, () => client.query('select * from servant_season_assignments'))).rows).toEqual([]);
  });
});
