import { beforeEach, describe, expect, test } from 'vitest';
import { newDb, type Db } from './harness';

let db: Db;
let nador: string, fes: string, superA: string, admin: string, coNador: string, uNador: string;
const fails = (p: Promise<unknown>) => p.then(() => false, () => true);
const aal1 = { aal: 'aal1' as const };

beforeEach(async () => {
  db = await newDb();
  nador = await db.seedCity('Nador');
  fes = await db.seedCity('Fès');
  superA = await db.seedAccount({ role: 'super_admin' });
  admin = await db.seedAccount({ role: 'admin' });
  coNador = await db.seedAccount({ role: 'coadmin', cityId: nador });
  uNador = await db.seedAccount({ role: 'user', cityId: nador, status: 'active', email: 'u@x.ma' });
});

const enroll = (userId: string) => db.query(`insert into auth.mfa_factors (user_id, status) values ($1, 'verified')`, [userId]);

describe('el segundo factor es opcional para el staff', () => {
  test('un coadmin sin segundo factor activado trabaja con su contraseña (aal1)', async () => {
    const rows = await db.as(coNador, (q) => q<{ id: string }>(`select id from accounts where role = 'user'`), aal1);
    expect(rows.map((r) => r.id)).toEqual([uNador]);
  });
  test('un admin sin segundo factor puede gestionar (aal1)', async () => {
    const rows = await db.as(admin, (q) => q(`select * from audit_log`), aal1);
    expect(Array.isArray(rows)).toBe(true);
    expect(await fails(db.as(admin, (q) => q(`select * from staff_list_team()`), aal1))).toBe(false);
  });
});

describe('quien activó el segundo factor no tiene ningún poder sin usarlo', () => {
  beforeEach(async () => {
    await enroll(coNador);
    await enroll(admin);
    await enroll(superA);
  });
  test('coadmin aal1 no ve a los usuarios de su ciudad', async () => {
    const rows = await db.as(coNador, (q) => q<{ id: string }>(`select id from accounts where role = 'user'`), aal1);
    expect(rows).toEqual([]);
  });
  test('coadmin aal1 no puede listar cuentas', async () => {
    expect(await fails(db.as(coNador, (q) => q(`select * from staff_list_accounts()`), aal1))).toBe(true);
  });
  test('coadmin aal1 no puede generar códigos', async () => {
    const p = await db.seedAccount({ role: 'user', cityId: nador, status: 'pending' });
    expect(await fails(db.as(coNador, (q) => q(`select generate_activation_code($1)`, [p]), aal1))).toBe(true);
  });
  test('admin aal1 no puede nombrar staff ni leer el historial', async () => {
    expect(await fails(db.as(admin, (q) => q(`select assign_staff_role($1, 'coadmin', $2)`, [uNador, nador]), aal1))).toBe(true);
    const rows = await db.as(admin, (q) => q(`select * from audit_log`), aal1);
    expect(rows).toEqual([]);
  });
  test('super_admin aal1 no puede cambiar permisos', async () => {
    expect(await fails(db.as(superA, (q) => q(`select set_role_permission('coadmin', 'generate_codes', false)`), aal1))).toBe(true);
  });
  test('el staff aal1 sí puede leer su propia fila (para saber a dónde ir)', async () => {
    const rows = await db.as(coNador, (q) => q<{ role: string }>(`select role from accounts where id = $1`, [coNador]), aal1);
    expect(rows).toEqual([{ role: 'coadmin' }]);
  });
  test('un usuario normal no necesita segundo factor', async () => {
    const rows = await db.as(uNador, (q) => q<{ id: string }>(`select id from accounts`), aal1);
    expect(rows.map((r) => r.id)).toEqual([uNador]);
  });
});

describe('buscar una cuenta pendiente de otra ciudad por email exacto', () => {
  test('coadmin encuentra la cuenta pendiente de otra ciudad con el email exacto', async () => {
    const p = await db.seedAccount({ role: 'user', cityId: fes, status: 'pending', email: 'ana@x.ma' });
    const rows = await db.as(coNador, (q) => q<{ id: string; city_id: string }>(`select id, city_id from staff_find_pending_by_email(' ANA@x.ma ')`));
    expect(rows).toEqual([{ id: p, city_id: fes }]);
  });
  test('un trozo del email no basta', async () => {
    await db.seedAccount({ role: 'user', cityId: fes, status: 'pending', email: 'ana@x.ma' });
    const rows = await db.as(coNador, (q) => q(`select id from staff_find_pending_by_email('ana')`));
    expect(rows).toEqual([]);
  });
  test('no devuelve cuentas activas de otra ciudad', async () => {
    await db.seedAccount({ role: 'user', cityId: fes, status: 'active', email: 'b@x.ma' });
    const rows = await db.as(coNador, (q) => q(`select id from staff_find_pending_by_email('b@x.ma')`));
    expect(rows).toEqual([]);
  });
  test('sin permiso generate_codes no busca', async () => {
    await db.as(superA, (q) => q(`select set_role_permission('coadmin', 'generate_codes', false)`));
    expect(await fails(db.as(coNador, (q) => q(`select * from staff_find_pending_by_email('a@x.ma')`)))).toBe(true);
  });
  test('un usuario no puede buscar', async () => {
    expect(await fails(db.as(uNador, (q) => q(`select * from staff_find_pending_by_email('a@x.ma')`)))).toBe(true);
  });
});

describe('expulsados', () => {
  test('una cuenta expulsada no se puede reactivar', async () => {
    await db.as(coNador, (q) => q(`select ban_account($1)`, [uNador]));
    expect(await fails(db.as(coNador, (q) => q(`select set_user_status($1, 'active')`, [uNador])))).toBe(true);
    const [row] = await db.query<{ status: string }>(`select status from accounts where id = $1`, [uNador]);
    expect(row.status).toBe('deactivated');
  });
});
