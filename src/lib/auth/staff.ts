import 'server-only';
import { cache } from 'react';
import { createServerClient } from '@/lib/supabase/server';
import type { Role } from './routing';

export type Permission =
  | 'generate_codes' | 'toggle_users' | 'review_photos' | 'view_reports'
  | 'mark_marriages' | 'manage_coadmins' | 'manage_admins';

export const ALL_PERMISSIONS: Permission[] = [
  'generate_codes', 'toggle_users', 'review_photos', 'view_reports', 'mark_marriages', 'manage_coadmins', 'manage_admins',
];

export type City = { id: string; name_ar: string; name_fr: string; name_en: string; center_info_ar: string; center_info_fr: string; center_info_en: string; active: boolean };

/** Who the signed-in staff member is and what they may do. Shown buttons follow this; the database enforces it. */
export const getStaffContext = cache(async () => {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: me } = await supabase.from('accounts').select('role, city_id').eq('id', user?.id ?? '').maybeSingle();
  const role = (me?.role ?? 'user') as Role;
  const { data: perms } = await supabase.from('role_permissions').select('permission, enabled').eq('role', role);
  const permissions = new Set<Permission>(
    role === 'super_admin' ? ALL_PERMISSIONS : (perms ?? []).filter((p) => p.enabled).map((p) => p.permission as Permission),
  );
  const { data: cities } = await supabase.from('cities').select('*').order('name_fr');
  return { userId: user?.id ?? '', role, cityId: (me?.city_id ?? null) as string | null, permissions, cities: (cities ?? []) as City[] };
});

export function cityName(c: City | undefined, locale: string) {
  if (!c) return '—';
  return (c as Record<string, unknown>)[`name_${locale}`] as string ?? c.name_fr;
}
