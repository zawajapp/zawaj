'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createServerClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Locale } from '@/i18n/config';

export type ManageState = { ok?: boolean; error?: 'exists' | 'forbidden' | 'cityRequired' | 'password' | 'generic' };

const forbidden = (m: string) => /forbidden|42501/i.test(m);

const InviteInput = z.object({
  email: z.string().trim().email(),
  role: z.enum(['coadmin', 'admin']),
  cityId: z.string().uuid().optional().or(z.literal('').transform(() => undefined)),
  password: z.string().min(10),
});

/**
 * Creates the staff account with the service key and a provisional password (no email is sent),
 * then gives the role with the inviter's own session so SQL checks their permission.
 * The new member must replace the password on first sign-in.
 */
export async function inviteStaff(locale: Locale, _prev: ManageState, form: FormData): Promise<ManageState> {
  const parsed = InviteInput.safeParse({
    email: form.get('email'), role: form.get('role'), cityId: form.get('cityId') ?? '', password: form.get('password'),
  });
  if (!parsed.success) return { error: parsed.error.issues.some((i) => i.path[0] === 'password') ? 'password' : 'generic' };
  const { email, role, cityId, password } = parsed.data;
  if (role === 'coadmin' && !cityId) return { error: 'cityRequired' };

  const supabase = await createServerClient();
  const perm = role === 'admin' ? 'manage_admins' : 'manage_coadmins';
  const { data: allowed } = await supabase.rpc('has_permission', { p: perm });
  if (!allowed) return { error: 'forbidden' };

  const admin = createAdminClient();
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { staff_invite: true, must_change_password: true },
    user_metadata: { lang: locale },
  });
  if (createError || !created.user) return { error: /already|exists|registered/i.test(createError?.message ?? '') ? 'exists' : 'generic' };

  const { error: roleError } = await supabase.rpc('assign_staff_role', { target: created.user.id, r: role, city: cityId ?? null });
  if (roleError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return { error: forbidden(roleError.message) ? 'forbidden' : 'generic' };
  }

  revalidatePath('/[locale]/admin/staff', 'page');
  return { ok: true };
}

export async function removeStaff(target: string): Promise<ManageState> {
  const supabase = await createServerClient();
  const { error } = await supabase.rpc('remove_staff', { target });
  if (error) return { error: forbidden(error.message) ? 'forbidden' : 'generic' };
  // End their sessions too, not only their role.
  await createAdminClient().auth.admin.signOut(target).catch(() => null);
  revalidatePath('/[locale]/admin/staff', 'page');
  return { ok: true };
}

export async function saveCity(_prev: ManageState, form: FormData): Promise<ManageState> {
  const supabase = await createServerClient();
  const v = (k: string) => String(form.get(k) ?? '');
  const { error } = await supabase.rpc('upsert_city', {
    p_id: v('id') || null,
    p_name_ar: v('name_ar'), p_name_fr: v('name_fr'), p_name_en: v('name_en'),
    p_center_ar: v('center_info_ar'), p_center_fr: v('center_info_fr'), p_center_en: v('center_info_en'),
    p_active: form.get('active') === 'on',
  });
  if (error) return { error: forbidden(error.message) ? 'forbidden' : 'generic' };
  revalidatePath('/[locale]/admin/cities', 'page');
  return { ok: true };
}

export async function setPermission(role: 'coadmin' | 'admin', permission: string, enabled: boolean): Promise<ManageState> {
  const supabase = await createServerClient();
  const { error } = await supabase.rpc('set_role_permission', { r: role, p: permission, on_: enabled });
  if (error) return { error: forbidden(error.message) ? 'forbidden' : 'generic' };
  revalidatePath('/[locale]/admin', 'layout');
  return { ok: true };
}
