import { beforeEach, describe, expect, test } from 'vitest';
import { newDb, type Db } from './harness';

let db: Db;
let nador: string, superA: string, admin: string, admin2: string, coNador: string, user: string;

const hasPerm = (id: string, p: string) =>
  db.as(id, (q) => q<{ ok: boolean }>(`select public.has_permission($1::app_permission) as ok`, [p])).then((r) => r[0].ok);
const fails = (p: Promise<unknown>) => p.then(() => false, () => true);

beforeEach(async () => {
  db = await newDb();
  nador = await db.seedCity('Nador');
  superA = await db.seedAccount({ role: 'super_admin' });
  admin = await db.seedAccount({ role: 'admin' });
  admin2 = await db.seedAccount({ role: 'admin' });
  coNador = await db.seedAccount({ role: 'coadmin', cityId: nador });
  user = await db.seedAccount({ role: 'user', cityId: nador });
});

describe('permisos por rol', () => {
  test('super_admin siempre tiene todos los permisos', async () => {
    await db.as(superA, (q) => q(`select set_role_permission('admin', 'manage_admins', false)`));
    expect(await hasPerm(superA, 'manage_admins')).toBe(true);
    expect(await hasPerm(superA, 'generate_codes')).toBe(true);
  });

  test('desactivar generate_codes para coadmin lo quita', async () => {
    expect(await hasPerm(coNador, 'generate_codes')).toBe(true);
    await db.as(superA, (q) => q(`select set_role_permission('coadmin', 'generate_codes', false)`));
    expect(await hasPerm(coNador, 'generate_codes')).toBe(false);
  });

  test('coadmin no tiene permisos de gestión por defecto', async () => {
    expect(await hasPerm(coNador, 'manage_coadmins')).toBe(false);
    expect(await hasPerm(coNador, 'manage_admins')).toBe(false);
  });

  test('un usuario no tiene ningún permiso', async () => {
    expect(await hasPerm(user, 'generate_codes')).toBe(false);
  });

  test('admin no puede cambiar permisos', async () => {
    expect(await fails(db.as(admin, (q) => q(`select set_role_permission('coadmin', 'generate_codes', false)`)))).toBe(true);
  });

  test('nadie puede cambiar permisos del super_admin', async () => {
    expect(await fails(db.as(superA, (q) => q(`select set_role_permission('super_admin', 'generate_codes', false)`)))).toBe(true);
  });

  test('nadie escribe en role_permissions directamente', async () => {
    await db.as(admin, (q) => q(`update role_permissions set enabled = false`)).catch(() => null);
    expect(await hasPerm(admin, 'manage_admins')).toBe(true);
  });
});

describe('gestión del staff', () => {
  test('coadmin no puede nombrar admins', async () => {
    expect(await fails(db.as(coNador, (q) => q(`select assign_staff_role($1, 'admin')`, [user])))).toBe(true);
  });

  test('admin nombra un coadmin con su ciudad', async () => {
    const target = await db.seedAccount({ role: 'user', cityId: null, status: 'pending' });
    await db.as(admin, (q) => q(`select assign_staff_role($1, 'coadmin', $2)`, [target, nador]));
    const [row] = await db.query<{ role: string; city_id: string; status: string }>(
      `select role, city_id, status from accounts where id = $1`, [target]);
    expect(row).toEqual({ role: 'coadmin', city_id: nador, status: 'active' });
  });

  test('un coadmin necesita ciudad', async () => {
    const target = await db.seedAccount({ role: 'user', cityId: null, status: 'pending' });
    expect(await fails(db.as(admin, (q) => q(`select assign_staff_role($1, 'coadmin', null)`, [target])))).toBe(true);
  });

  test('nadie puede nombrar otro super_admin', async () => {
    expect(await fails(db.as(superA, (q) => q(`select assign_staff_role($1, 'super_admin')`, [admin])))).toBe(true);
  });

  test('admin con manage_admins borra a otro admin', async () => {
    await db.as(admin, (q) => q(`select remove_staff($1)`, [admin2]));
    const [row] = await db.query<{ role: string; status: string }>(`select role, status from accounts where id = $1`, [admin2]);
    expect(row).toEqual({ role: 'user', status: 'deactivated' });
  });

  test('admin sin manage_admins no puede borrar admins', async () => {
    await db.as(superA, (q) => q(`select set_role_permission('admin', 'manage_admins', false)`));
    expect(await fails(db.as(admin, (q) => q(`select remove_staff($1)`, [admin2])))).toBe(true);
  });
});

describe('el super_admin es intocable', () => {
  test('remove_staff falla', async () => {
    expect(await fails(db.as(admin, (q) => q(`select remove_staff($1)`, [superA])))).toBe(true);
  });
  test('update directo de rol falla incluso con la clave de servicio', async () => {
    expect(await fails(db.asService((q) => q(`update accounts set role = 'admin' where id = $1`, [superA])))).toBe(true);
  });
  test('desactivarlo falla', async () => {
    expect(await fails(db.asService((q) => q(`update accounts set status = 'deactivated' where id = $1`, [superA])))).toBe(true);
  });
  test('borrar su cuenta falla', async () => {
    expect(await fails(db.asService((q) => q(`delete from accounts where id = $1`, [superA])))).toBe(true);
  });
  test('borrar su usuario de auth falla', async () => {
    expect(await fails(db.query(`delete from auth.users where id = $1`, [superA]))).toBe(true);
  });
  test('no puede haber dos super_admin', async () => {
    expect(await fails(db.seedAccount({ role: 'super_admin' }))).toBe(true);
  });
});

test('cada acción queda en audit_log sin email', async () => {
  await db.as(admin, (q) => q(`select remove_staff($1)`, [admin2]));
  const rows = await db.query<{ actor_id: string; action: string; target_id: string; details: object }>(
    `select actor_id, action, target_id, details from audit_log`);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ actor_id: admin, action: 'remove_staff', target_id: admin2 });
  expect(JSON.stringify(rows[0].details)).not.toContain('@');
});

describe('ciudades', () => {
  const upsert = (id: string | null) =>
    `select upsert_city(${id ? `'${id}'` : 'null'}, 'الحسيمة', 'Al Hoceïma', 'Al Hoceima', 'مركز', 'Centre', 'Centre', true) as id`;

  test('coadmin no puede crear ciudades', async () => {
    expect(await fails(db.as(coNador, (q) => q(upsert(null))))).toBe(true);
  });

  test('admin crea y edita una ciudad', async () => {
    const [{ id }] = await db.as(admin, (q) => q<{ id: string }>(upsert(null)));
    await db.as(admin, (q) => q(`select upsert_city($1, 'الحسيمة', 'Al Hoceïma', 'Al Hoceima', 'مركز', 'Centre ville', 'Centre', false)`, [id]));
    const [row] = await db.query<{ center_info_fr: string; active: boolean }>(`select center_info_fr, active from cities where id = $1`, [id]);
    expect(row).toEqual({ center_info_fr: 'Centre ville', active: false });
  });
});

describe('lista del equipo', () => {
  test('coadmin no puede ver la lista del equipo', async () => {
    expect(await fails(db.as(coNador, (q) => q(`select * from staff_list_team()`)))).toBe(true);
  });
  test('admin ve al equipo pero no a los usuarios', async () => {
    const rows = await db.as(admin, (q) => q<{ id: string }>(`select id from staff_list_team()`));
    expect(rows.map((r) => r.id).sort()).toEqual([superA, admin, admin2, coNador].sort());
  });
});
