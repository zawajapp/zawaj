import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { createServerClient } from '@/lib/supabase/server';
import { getStaffContext, ALL_PERMISSIONS } from '@/lib/auth/staff';
import { PermissionSwitch } from './PermissionSwitch';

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
    <div className="mx-auto max-w-4xl">
      <h1 className="font-display text-3xl text-ink lg:text-4xl">{t('permissions.title')}</h1>
      <p className="mt-3 max-w-2xl text-ink-soft">{t('permissions.lead')}</p>
      <div className="mt-8 overflow-x-auto rounded-3xl border border-mist bg-surface">
        <table className="w-full text-start">
          <thead>
            <tr className="border-b border-mist text-sm text-ink-soft">
              <th className="px-5 py-4 text-start font-normal" />
              <th className="px-5 py-4 text-start font-medium text-ink">{t('roles.coadmin')}</th>
              <th className="px-5 py-4 text-start font-medium text-ink">{t('roles.admin')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist">
            {ALL_PERMISSIONS.map((p) => (
              <tr key={p}>
                <th scope="row" className="px-5 py-4 text-start text-[0.95rem] font-normal text-ink">{t(`permissions.names.${p}`)}</th>
                {(['coadmin', 'admin'] as const).map((role) => (
                  <td key={role} className="px-5 py-4">
                    <PermissionSwitch role={role} permission={p} enabled={isOn(role, p)} label={`${t(`roles.${role}`)}: ${t(`permissions.names.${p}`)}`} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
