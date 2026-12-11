import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { createServerClient } from '@/lib/supabase/server';
import { getStaffContext, ALL_PERMISSIONS } from '@/lib/auth/staff';
import { PermissionSwitch } from './PermissionSwitch';

const ROLES = ['coadmin', 'admin'] as const;

export default async function PermissionsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await getStaffContext();
  if (ctx.role !== 'super_admin') notFound();
  const t = await getTranslations('admin');
  const supabase = await createServerClient();
  const { data } = await supabase.from('role_permissions').select('role, permission, enabled');
  const isOn = (role: string, p: string) => (data ?? []).some((r) => r.role === role && r.permission === p && r.enabled);

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl text-ink lg:text-4xl">{t('permissions.title')}</h1>
      <p className="mt-2 text-sm text-ink-soft">{t('permissions.lead')}</p>

      <div className="mt-6 overflow-hidden rounded-2xl border border-mist bg-surface">
        {/* Column titles, only where the rows are laid out as columns */}
        <div className="hidden grid-cols-[1fr_6rem_6rem] items-center gap-4 border-b border-mist px-5 py-3 text-sm font-medium text-ink md:grid">
          <span />
          {ROLES.map((r) => <span key={r} className="text-center">{t(`roles.${r}`)}</span>)}
        </div>
        <ul className="divide-y divide-mist">
          {ALL_PERMISSIONS.map((p) => (
            <li key={p} className="grid gap-3 px-4 py-4 md:grid-cols-[1fr_6rem_6rem] md:items-center md:gap-4 md:px-5">
              <p className="text-[0.95rem] font-medium text-ink">{t(`permissions.names.${p}`)}</p>
              <div className="grid grid-cols-2 gap-2 md:contents">
                {ROLES.map((role) => (
                  <div key={role} className="md:flex md:justify-center">
                    <PermissionSwitch
                      role={role}
                      roleLabel={t(`roles.${role}`)}
                      permission={p}
                      enabled={isOn(role, p)}
                      label={`${t(`roles.${role}`)}: ${t(`permissions.names.${p}`)}`}
                    />
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
