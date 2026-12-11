import { beforeAll, describe, expect, test } from 'vitest';
import { newDb, type Db } from './harness';

let db: Db;
beforeAll(async () => {
  db = await newDb();
});

const can = async (role: string, fn: string) =>
  (await db.query<{ ok: boolean }>(`select has_function_privilege($1, $2, 'execute') as ok`, [role, fn]))[0].ok;

const INTERNAL = [
  'public.in_my_scope(uuid)', 'public.require_permission(public.app_permission)', 'public.handle_new_user()',
  'public.protect_super_admin()', 'public.protect_super_admin_auth_user()', 'public.log_action(text, uuid, jsonb)',
];
const SIGNED_IN_ONLY = [
  'public.assign_staff_role(uuid, public.app_role, uuid)', 'public.ban_account(uuid)',
  'public.generate_activation_code(uuid, boolean)', 'public.redeem_activation_code(text)',
  'public.remove_staff(uuid)', 'public.set_role_permission(public.app_role, public.app_permission, boolean)',
  'public.set_user_status(uuid, public.account_status)', 'public.staff_find_pending_by_email(text)',
  'public.staff_list_accounts(public.account_status, text)', 'public.staff_list_team()',
  'public.upsert_city(uuid, text, text, text, text, text, text, boolean)', 'public.has_permission(public.app_permission)',
];

describe('quién puede llamar a cada función', () => {
  test.each(INTERNAL)('nadie de fuera ejecuta %s', async (fn) => {
    expect(await can('anon', fn)).toBe(false);
    expect(await can('authenticated', fn)).toBe(false);
  });
  test.each(SIGNED_IN_ONLY)('anon no ejecuta %s', async (fn) => {
    expect(await can('anon', fn)).toBe(false);
    expect(await can('authenticated', fn)).toBe(true);
  });
  test('las ayudantes de las reglas siguen disponibles para las políticas', async () => {
    expect(await can('authenticated', 'public.my_role()')).toBe(true);
    expect(await can('anon', 'public.is_staff()')).toBe(true);
  });
});
