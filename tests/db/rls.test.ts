import { beforeAll, describe, expect, test } from 'vitest';
import { newDb, type Db } from './harness';

let db: Db;
let nador: string, fes: string;
let coNador: string, admin: string, uNador: string, uFes: string;

beforeAll(async () => {
  db = await newDb();
  nador = await db.seedCity('Nador');
  fes = await db.seedCity('Fès');
  coNador = await db.seedAccount({ role: 'coadmin', cityId: nador });
  admin = await db.seedAccount({ role: 'admin' });
  uNador = await db.seedAccount({ role: 'user', cityId: nador });
  uFes = await db.seedAccount({ role: 'user', cityId: fes });
});

describe('RLS de accounts', () => {
  test('coadmin de Nador no ve usuarios de Fès', async () => {
    const ids = await db.as(coNador, (q) => q<{ id: string }>(`select id from accounts where role = 'user'`));
    expect(ids.map((r) => r.id)).toEqual([uNador]);
  });

  test('usuario solo se ve a sí mismo', async () => {
    const rows = await db.as(uNador, (q) => q<{ id: string }>(`select id from accounts`));
    expect(rows.map((r) => r.id)).toEqual([uNador]);
  });

  test('admin ve todas las ciudades', async () => {
    const rows = await db.as(admin, (q) => q<{ id: string }>(`select id from accounts where role = 'user'`));
    expect(rows.map((r) => r.id).sort()).toEqual([uNador, uFes].sort());
  });

  test('coadmin no puede hacer update directo', async () => {
    const run = db.as(coNador, (q) => q(`update accounts set status = 'deactivated' where id = $1 returning id`, [uNador]));
    const rows = await run.catch(() => []);
    expect(rows).toEqual([]);
    const [{ status }] = await db.query<{ status: string }>(`select status from accounts where id = $1`, [uNador]);
    expect(status).toBe('active');
  });

  test('usuario no puede cambiarse el rol a sí mismo', async () => {
    await db.as(uNador, (q) => q(`update accounts set role = 'admin' where id = $1`, [uNador])).catch(() => null);
    const [{ role }] = await db.query<{ role: string }>(`select role from accounts where id = $1`, [uNador]);
    expect(role).toBe('user');
  });

  test('anon puede leer ciudades activas', async () => {
    const rows = await db.as(null, (q) => q<{ id: string }>(`select id from cities`));
    expect(rows.map((r) => r.id)).toEqual(expect.arrayContaining([nador, fes]));
  });

  test('anon no ve cuentas', async () => {
    const rows = await db.as(null, (q) => q(`select id from accounts`)).catch(() => []);
    expect(rows).toEqual([]);
  });
});

test('las 19 ciudades de la asociación están cargadas', async () => {
  const rows = await db.query<{ name_fr: string }>(`select name_fr from cities where name_fr in ('Agadir','Tiznit','Laâyoune','Tétouan','Béni Mellal')`);
  expect(rows).toHaveLength(5);
  const [{ n }] = await db.query<{ n: number }>(`select count(*)::int as n from cities where name_ar <> name_fr`);
  expect(n).toBe(19);
});
