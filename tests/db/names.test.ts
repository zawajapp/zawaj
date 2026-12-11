import { beforeEach, describe, expect, test } from 'vitest';
import { randomUUID } from 'node:crypto';
import { newDb, type Db } from './harness';

let db: Db;
let nador: string, rabat: string, coNador: string, coRabat: string;

const signUp = async (meta: Record<string, unknown>) => {
  const id = randomUUID();
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3::jsonb)`, [
    id, `${id}@x.ma`, JSON.stringify({ city_id: nador, ...meta }),
  ]);
  return id;
};
const errorOf = (p: Promise<unknown>) => p.then(() => null, (e: Error) => e.message);
const names = (id: string) => db.query(`select first_name, last_name from accounts where id = $1`, [id]).then((r) => r[0]);

beforeEach(async () => {
  db = await newDb();
  nador = await db.seedCity('Nador');
  rabat = await db.seedCity('Rabat');
  coNador = await db.seedAccount({ role: 'coadmin', cityId: nador });
  coRabat = await db.seedAccount({ role: 'coadmin', cityId: rabat });
});

describe('nombre real en el registro', () => {
  test('signup stores trimmed names', async () => {
    const id = await signUp({ first_name: '  Fatima ', last_name: "Ben  Ali-O'Hara" });
    expect(await names(id)).toEqual({ first_name: 'Fatima', last_name: "Ben Ali-O'Hara" });
  });

  test('signup without names fails', async () => {
    expect(await errorOf(signUp({}))).toMatch(/names_required/);
    expect(await errorOf(signUp({ first_name: '   ', last_name: 'X Y' }))).toMatch(/names_required/);
    expect(await errorOf(signUp({ first_name: 'A', last_name: 'Bennani' }))).toMatch(/names_required/);
    expect(await errorOf(signUp({ first_name: 'x'.repeat(41), last_name: 'Bennani' }))).toMatch(/names_required/);
  });

  test('arabic names accepted', async () => {
    const id = await signUp({ first_name: 'فاطمة', last_name: 'بن علي' });
    expect(await names(id)).toEqual({ first_name: 'فاطمة', last_name: 'بن علي' });
  });

  test('staff invite needs no names', async () => {
    const id = randomUUID();
    await db.query(`insert into auth.users (id, email, raw_app_meta_data) values ($1, 's@x.ma', '{"staff_invite": true}'::jsonb)`, [id]);
    expect(await names(id)).toEqual({ first_name: null, last_name: null });
  });

  test('staff_set_names by coadmin of same city works; other city and users forbidden', async () => {
    const id = await signUp({ first_name: 'Fatma', last_name: 'Bennani' });
    await db.as(coNador, (q) => q(`select public.staff_set_names($1, ' Fatima ', 'Bennani')`, [id]));
    expect(await names(id)).toEqual({ first_name: 'Fatima', last_name: 'Bennani' });
    expect(await errorOf(db.as(coRabat, (q) => q(`select public.staff_set_names($1, 'X Y', 'Z W')`, [id])))).toMatch(/forbidden/);
    expect(await errorOf(db.as(id, (q) => q(`select public.staff_set_names($1, 'X Y', 'Z W')`, [id])))).toMatch(/forbidden|permission/);
    expect(await errorOf(db.as(coNador, (q) => q(`select public.staff_set_names($1, ' ', 'Z W')`, [id])))).toMatch(/names_required/);
    const logs = await db.query(`select 1 from audit_log where action = 'set_names'`);
    expect(logs.length).toBe(1);
  });

  test('user cannot update own names', async () => {
    const id = await signUp({ first_name: 'Fatima', last_name: 'Bennani' });
    await db.query(`update accounts set status = 'active' where id = $1`, [id]);
    await db.as(id, (q) => q(`update accounts set first_name = 'Hack' where id = $1`, [id])).catch(() => null);
    expect((await names(id)).first_name).toBe('Fatima');
  });

  test('find pending by email (other city) shows the names', async () => {
    const id = await signUp({ first_name: 'Fatima', last_name: 'Bennani' });
    const rows = await db.as(coRabat, (q) => q<{ id: string; first_name: string; last_name: string }>(`select * from public.staff_find_pending_by_email($1)`, [`${id}@x.ma`]));
    expect(rows).toEqual([expect.objectContaining({ id, first_name: 'Fatima', last_name: 'Bennani' })]);
  });

  test('staff search by name', async () => {
    const id = await signUp({ first_name: 'Fatima', last_name: 'Bennani' });
    const rows = await db.as(coNador, (q) => q<{ id: string; first_name: string }>(`select * from public.staff_list_accounts(null, 'fati')`));
    expect(rows.map((r) => r.id)).toContain(id);
    expect(rows.find((r) => r.id === id)?.first_name).toBe('Fatima');
    const none = await db.as(coNador, (q) => q(`select * from public.staff_list_accounts(null, 'zzzz')`));
    expect(none).toEqual([]);
  });
});
