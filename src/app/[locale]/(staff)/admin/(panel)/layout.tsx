import { getLocale, getTranslations } from 'next-intl/server';
import { LangSwitch } from '@/components/LangSwitch';
import { SignOut } from '@/components/SignOut';
import { LogoMark } from '@/components/Logo';
import { getStaffContext, cityName } from '@/lib/auth/staff';
import { PanelNav } from './PanelNav';

export const dynamic = 'force-dynamic';

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations('admin');
  const locale = await getLocale();
  const ctx = await getStaffContext();
  const isAdmin = ctx.role === 'admin' || ctx.role === 'super_admin';
  const items = [
    { href: '/admin', label: t('nav.users') },
    ...(ctx.permissions.has('manage_coadmins') || ctx.permissions.has('manage_admins') ? [{ href: '/admin/staff', label: t('nav.staff') }] : []),
    ...(isAdmin ? [{ href: '/admin/cities', label: t('nav.cities') }] : []),
    ...(ctx.role === 'super_admin' ? [{ href: '/admin/permissions', label: t('nav.permissions') }] : []),
    ...(isAdmin ? [{ href: '/admin/audit', label: t('nav.audit') }] : []),
    { href: '/admin/mfa', label: t('nav.security') },
  ];
  const where = ctx.role === 'coadmin' ? cityName(ctx.cities.find((c) => c.id === ctx.cityId), locale) : t('allCities');

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
      <aside className="bg-ink text-plaster lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto">
        <div className="flex items-center gap-3 px-5 pb-3 pt-5 lg:px-6 lg:pt-8">
          <LogoMark className="h-8 w-9" animate={false} />
          <span className="font-display text-2xl">Zawaj</span>
        </div>
        <div className="px-5 pb-4 text-sm lg:px-6">
          <p className="text-plaster">{t(`roles.${ctx.role as 'coadmin'}`)}</p>
          <p className="text-plaster/65">{where}</p>
        </div>
        <PanelNav items={items} />
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="flex items-center justify-end gap-4 px-5 py-3 lg:px-10">
          <LangSwitch />
        </header>
        <main className="flex-1 px-5 pb-16 lg:px-10">{children}</main>
        <div className="pb-6">
          <SignOut />
        </div>
      </div>
    </div>
  );
}
