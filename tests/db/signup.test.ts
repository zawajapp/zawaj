import { beforeEach, describe, expect, test } from 'vitest';
import { randomUUID } from 'node:crypto';
import { newDb, type Db } from './harness';

let db: Db;
let nador: string, coNador: string;

const fails = (p: Promise<unknown>) => p.then(() => false, () => true);
const signUp = (email: string, meta: Record<string, unknown>) => {
  const id = randomUUID();
  return db
    .query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3::jsonb)`, [id, email, JSON.stringify(meta)])
    .then(() => id);
};

beforeEach(async () => {
  db = await newDb();
  nador = await db.seedCity('Nador');
  coNador = await db.seedAccount({ role: 'coadmin', cityId: nador });
});

describe('registro', () => {
  test('insertar en auth.users crea cuenta pending con su ciudad', async () => {
    const id = await signUp('nuevo@x.ma', { city_id: nador, lang: 'fr', first_name: 'Nuevo', last_name: 'Usuario' });
    const [row] = await db.query(`select role, status, city_id from accounts where id = $1`, [id]);
    expect(row).toEqual({ role: 'user', status: 'pending', city_id: nador });
  });

  test('el registro no puede pedir otro rol', async () => {
    const id = await signUp('listo@x.ma', { city_id: nador, role: 'admin', first_name: 'Listo', last_name: 'Usuario' });
    const [row] = await db.query<{ role: string }>(`select role from accounts where id = $1`, [id]);
    expect(row.role).toBe('user');
  });

  test('una invitación de staff (app_metadata) no necesita ciudad', async () => {
    const id = randomUUID();
    await db.query(`insert into auth.users (id, email, raw_app_meta_data) values ($1, 'staff@x.ma', '{"staff_invite": true}'::jsonb)`, [id]);
    const [row] = await db.query(`select role, status, city_id from accounts where id = $1`, [id]);
    expect(row).toEqual({ role: 'user', status: 'pending', city_id: null });
  });

  test('un usuario no puede saltarse la ciudad con user_metadata', async () => {
    expect(await fails(signUp('truco@x.ma', { staff_invite: true, first_name: 'Tru', last_name: 'Co' }))).toBe(true);
  });

  test('sin city_id el registro falla', async () => {
    expect(await fails(signUp('sin@x.ma', {}))).toBe(true);
  });

  test('con una ciudad inexistente el registro falla', async () => {
    expect(await fails(signUp('mal@x.ma', { city_id: randomUUID(), first_name: 'Mal', last_name: 'Ciudad' }))).toBe(true);
  });

  test('email expulsado con mayúsculas/espacios no puede registrarse', async () => {
    const ana = await db.seedAccount({ role: 'user', cityId: nador, status: 'active', email: 'ana@x.ma' });
    await db.as(coNador, (q) => q(`select ban_account($1)`, [ana]));
    expect(await fails(signUp('  ANA@X.ma ', { city_id: nador, first_name: 'Ana', last_name: 'Expulsada' }))).toBe(true);
  });

  test('ban_account desactiva y no guarda el email en claro', async () => {
    const ana = await db.seedAccount({ role: 'user', cityId: nador, status: 'active', email: 'ana@x.ma' });
    await db.as(coNador, (q) => q(`select ban_account($1)`, [ana]));
    const [acc] = await db.query<{ status: string }>(`select status from accounts where id = $1`, [ana]);
    expect(acc.status).toBe('deactivated');
    const rows = await db.query<{ email_hash: string }>(`select email_hash from banned_emails`);
    expect(rows[0].email_hash).not.toContain('ana');
  });

  test('ban_account fuera de su ciudad falla', async () => {
    const fes = await db.seedCity('Fès');
    const other = await db.seedAccount({ role: 'user', cityId: fes, status: 'active' });
    expect(await fails(db.as(coNador, (q) => q(`select ban_account($1)`, [other])))).toBe(true);
  });
});

describe('purga de pendientes', () => {
  test('stale_pending_accounts devuelve solo pendientes de más de 30 días', async () => {
    const old = await db.seedAccount({ status: 'pending', cityId: nador, createdAt: new Date(Date.now() - 31 * 864e5).toISOString() });
    await db.seedAccount({ status: 'pending', cityId: nador, createdAt: new Date(Date.now() - 29 * 864e5).toISOString() });
    await db.seedAccount({ status: 'active', cityId: nador, createdAt: new Date(Date.now() - 40 * 864e5).toISOString() });
    const rows = await db.asService((q) => q<{ id: string }>(`select id from stale_pending_accounts() as id`));
    expect(rows.map((r) => r.id)).toEqual([old]);
  });

  test('un usuario normal no puede llamar a stale_pending_accounts', async () => {
    expect(await fails(db.as(coNador, (q) => q(`select stale_pending_accounts()`)))).toBe(true);
  });
});
