import { beforeEach, describe, expect, test } from 'vitest';
import { newDb, type Db } from './harness';

let db: Db;
let nador: string, fes: string, superA: string, coNador: string, coFes: string, pending: string, pending2: string;

const CODE_RE = /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;
const fails = (p: Promise<unknown>) => p.then(() => false, () => true);
const gen = (staff: string, target: string, fixCity = false) =>
  db.as(staff, (q) => q<{ code: string }>(`select generate_activation_code($1, $2) as code`, [target, fixCity])).then((r) => r[0].code);
const redeem = (user: string, code: string) =>
  db.as(user, (q) => q<{ ok: boolean }>(`select redeem_activation_code($1) as ok`, [code])).then((r) => r[0].ok);
const statusOf = (id: string) =>
  db.query<{ status: string; city_id: string }>(`select status, city_id from accounts where id = $1`, [id]).then((r) => r[0]);

beforeEach(async () => {
  db = await newDb();
  nador = await db.seedCity('Nador');
  fes = await db.seedCity('Fès');
  superA = await db.seedAccount({ role: 'super_admin' });
  coNador = await db.seedAccount({ role: 'coadmin', cityId: nador });
  coFes = await db.seedAccount({ role: 'coadmin', cityId: fes });
  pending = await db.seedAccount({ role: 'user', cityId: nador, status: 'pending', email: 'ana@x.ma' });
  pending2 = await db.seedAccount({ role: 'user', cityId: nador, status: 'pending', email: 'sara@x.ma' });
});

describe('generar códigos', () => {
  test('coadmin genera código para pendiente de su ciudad', async () => {
    expect(await gen(coNador, pending)).toMatch(CODE_RE);
  });

  test('coadmin no genera para otra ciudad', async () => {
    expect(await fails(gen(coFes, pending))).toBe(true);
  });

  test('con fix_city la cuenta pasa a su ciudad', async () => {
    expect(await gen(coFes, pending, true)).toMatch(CODE_RE);
    expect((await statusOf(pending)).city_id).toBe(fes);
  });

  test('no se genera para cuentas activas', async () => {
    const active = await db.seedAccount({ role: 'user', cityId: nador, status: 'active' });
    expect(await fails(gen(coNador, active))).toBe(true);
  });

  test('sin permiso generate_codes', async () => {
    await db.as(superA, (q) => q(`select set_role_permission('coadmin', 'generate_codes', false)`));
    expect(await fails(gen(coNador, pending))).toBe(true);
  });

  test('el código no se guarda en claro', async () => {
    const code = await gen(coNador, pending);
    const rows = await db.query<{ code_hash: string }>(`select code_hash from activation_codes`);
    expect(rows[0].code_hash).not.toContain(code.replace('-', ''));
  });

  test('un usuario no puede leer la tabla de códigos', async () => {
    await gen(coNador, pending);
    const rows = await db.as(pending, (q) => q(`select * from activation_codes`)).catch(() => []);
    expect(rows).toEqual([]);
  });
});

describe('canjear códigos', () => {
  test('canje correcto activa', async () => {
    const code = await gen(coNador, pending);
    expect(await redeem(pending, code)).toBe(true);
    expect((await statusOf(pending)).status).toBe('active');
  });

  test('canje acepta minúsculas y sin guion', async () => {
    const code = await gen(coNador, pending);
    expect(await redeem(pending, ` ${code.replace('-', '').toLowerCase()} `)).toBe(true);
  });

  test('código de otra cuenta no activa la mía', async () => {
    const code = await gen(coNador, pending);
    expect(await redeem(pending2, code)).toBe(false);
    expect((await statusOf(pending2)).status).toBe('pending');
  });

  test('código usado no vale dos veces', async () => {
    const code = await gen(coNador, pending);
    await redeem(pending, code);
    await db.query(`update accounts set status = 'pending' where id = $1`, [pending]);
    expect(await redeem(pending, code)).toBe(false);
  });

  test('código caducado no vale', async () => {
    const code = await gen(coNador, pending);
    await db.query(`update activation_codes set expires_at = now() - interval '1 minute'`);
    expect(await redeem(pending, code)).toBe(false);
  });

  test('caduca a los 7 días', async () => {
    await gen(coNador, pending);
    const [{ days }] = await db.query<{ days: number }>(
      `select round(extract(epoch from (expires_at - created_at)) / 86400) as days from activation_codes`);
    expect(Number(days)).toBe(7);
  });

  test('generar uno nuevo revoca el anterior', async () => {
    const first = await gen(coNador, pending);
    const second = await gen(coNador, pending);
    expect(await redeem(pending, first)).toBe(false);
    expect(await redeem(pending, second)).toBe(true);
  });

  test('5 fallos bloquean 1 hora', async () => {
    const code = await gen(coNador, pending);
    for (let i = 0; i < 5; i++) expect(await redeem(pending, 'AAAA-AAAA')).toBe(false);
    const err = await db.as(pending, (q) => q(`select redeem_activation_code($1)`, [code])).then(() => null, (e: Error) => e.message);
    expect(err).toContain('too_many_attempts');
    expect((await statusOf(pending)).status).toBe('pending');
  });
});

describe('listar y cambiar estado', () => {
  test('staff_list_accounts de coadmin solo devuelve su ciudad', async () => {
    await db.seedAccount({ role: 'user', cityId: fes, status: 'pending', email: 'fes@x.ma' });
    const rows = await db.as(coNador, (q) => q<{ email: string }>(`select email from staff_list_accounts()`));
    expect(rows.map((r) => r.email).sort()).toEqual(['ana@x.ma', 'sara@x.ma']);
  });

  test('staff_list_accounts busca por email', async () => {
    const rows = await db.as(coNador, (q) => q<{ email: string }>(`select email from staff_list_accounts(null, 'SARA')`));
    expect(rows.map((r) => r.email)).toEqual(['sara@x.ma']);
  });

  test('un usuario no puede listar cuentas', async () => {
    expect(await fails(db.as(pending, (q) => q(`select * from staff_list_accounts()`)))).toBe(true);
  });

  test('set_user_status dentro de su ciudad', async () => {
    const active = await db.seedAccount({ role: 'user', cityId: nador, status: 'active' });
    await db.as(coNador, (q) => q(`select set_user_status($1, 'deactivated')`, [active]));
    expect((await statusOf(active)).status).toBe('deactivated');
  });

  test('set_user_status fuera de su ciudad', async () => {
    const active = await db.seedAccount({ role: 'user', cityId: fes, status: 'active' });
    expect(await fails(db.as(coNador, (q) => q(`select set_user_status($1, 'deactivated')`, [active])))).toBe(true);
  });

  test('set_user_status no sirve para activar pendientes', async () => {
    expect(await fails(db.as(coNador, (q) => q(`select set_user_status($1, 'active')`, [pending])))).toBe(true);
  });
});
