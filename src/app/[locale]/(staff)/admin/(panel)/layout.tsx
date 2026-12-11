import { getLocale, getTranslations } from 'next-intl/server';
import { getStaffContext, cityName } from '@/lib/auth/staff';
import { SignOut } from '@/components/SignOut';
import { createServerClient } from '@/lib/supabase/server';
import { WatermarkProvider } from '@/components/WatermarkLabel';
import { watermarkLabel } from '@/lib/photos/label';
import { viewerCode } from '@/lib/photos/watermark';
import { PanelChrome, type NavGroup } from './PanelChrome';

export const dynamic = 'force-dynamic';

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations('admin');
  const locale = await getLocale();
  const ctx = await getStaffContext();
  const isAdmin = ctx.role === 'admin' || ctx.role === 'super_admin';
  const canTeam = ctx.permissions.has('manage_coadmins') || ctx.permissions.has('manage_admins');
  const canReview = ctx.permissions.has('review_photos');
  const supabase = await createServerClient();
  const { data: queue } = canReview ? await supabase.rpc('staff_review_queue') : { data: null };
  const canReports = ctx.permissions.has('view_reports');
  const { data: openReports } = canReports ? await supabase.rpc('open_reports_count') : { data: 0 };

  const groups: NavGroup[] = [
    {
      label: t('groups.people'),
      items: [
        { href: '/admin', label: t('nav.users'), icon: 'users' },
        ...(canReview ? [{ href: '/admin/review', label: t('nav.review'), icon: 'review' as const, badge: (queue as unknown[] | null)?.length ?? 0 }] : []),
        ...(canReports ? [{ href: '/admin/reports', label: t('nav.reports'), icon: 'reports' as const, badge: typeof openReports === 'number' ? openReports : 0 }] : []),
        ...(canTeam ? [{ href: '/admin/staff', label: t('nav.staff'), icon: 'team' as const }] : []),
      ],
    },
    ...(isAdmin
      ? [{
          label: t('groups.setup'),
          items: [
            { href: '/admin/cities', label: t('nav.cities'), icon: 'centres' as const },
            ...(ctx.role === 'super_admin' ? [{ href: '/admin/permissions', label: t('nav.permissions'), icon: 'permissions' as const }] : []),
            ...(ctx.role === 'super_admin' ? [{ href: '/admin/settings', label: t('nav.settings'), icon: 'settings' as const }] : []),
          ],
        }]
      : []),
    {
      label: t('groups.account'),
      items: [
        ...(isAdmin ? [{ href: '/admin/audit', label: t('nav.audit'), icon: 'history' as const }] : []),
        { href: '/admin/mfa', label: t('nav.security'), icon: 'security' as const },
      ],
    },
  ];

  return (
    <PanelChrome
      groups={groups}
      role={t(`roles.${ctx.role as 'coadmin'}`)}
      scope={ctx.role === 'coadmin' ? cityName(ctx.cities.find((c) => c.id === ctx.cityId), locale) : t('allCities')}
      menuLabel={t('menu')}
      closeLabel={t('close')}
      signOut={<SignOut />}
    >
      <WatermarkProvider label={watermarkLabel(t('watermark'), viewerCode(ctx.userId))}>{children}</WatermarkProvider>
    </PanelChrome>
  );
}
