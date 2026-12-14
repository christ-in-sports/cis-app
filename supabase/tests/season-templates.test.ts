import { randomUUID } from 'crypto';
import { asUser, createProfile, grantRole, makePool, withTx } from './helpers';

const pool = makePool();
afterAll(async () => pool.end());
it.each(['director','program','admin','coach','prayer','parent','kid','none'])('%s calendar permissions', async role => {
  await withTx(pool, async c => {
    const user = await createProfile(c, { email: randomUUID() + '@local.test' });
    if (role !== 'none') await grantRole(c, user, role);
    await c.query('delete from season_templates');
    await c.query("insert into season_templates values ('juniors',1,'{}')");
    const query = (sql:string) => asUser(c,user,() => c.query(sql));
    const edit = ['director','program'].includes(role);
    expect((await query('select * from season_templates')).rowCount).toBe(edit || ['admin','coach','prayer'].includes(role) ? 1 : 0);
    expect((await query("update season_templates set plan='{}'")).rowCount).toBe(edit ? 1 : 0);
    const insert = query("insert into season_templates(division,week,plan) values ('ambassadors',2,'{}')");
    if (edit) expect((await insert).rowCount).toBe(1);
    else await expect(insert).rejects.toMatchObject({code:'42501'});
    await expect(query('delete from season_templates')).rejects.toMatchObject({code:'42501'});
  });
});
