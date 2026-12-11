import { getLocale, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { createServerClient } from '@/lib/supabase/server';
import { getStaffContext, cityName } from '@/lib/auth/staff';
import { InviteForm } from './InviteForm';
import { RemoveButton } from './RemoveButton';

type Member = { id: string; email: string; role: 'coadmin' | 'admin' | 'super_admin'; city_id: string | null; status: string };

export default async function StaffPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await getStaffContext();
  const canCo = ctx.permissions.has('manage_coadmins');
  const canAdmin = ctx.permissions.has('manage_admins');
  if (!canCo && !canAdmin) notFound();

  const t = await getTranslations('admin');
  const loc = await getLocale();
  const supabase = await createServerClient();
  const { data } = await supabase.rpc('staff_list_team');
  const team = ((data ?? []) as Member[]).filter((m) => m.status === 'active');
  const roles = [...(canCo ? (['coadmin'] as const) : []), ...(canAdmin ? (['admin'] as const) : [])];
  const cities = ctx.cities.filter((c) => c.active).map((c) => ({ id: c.id, name: cityName(c, loc) }));

  return (
    <div className="mx-auto max-w-5xl space-y-10">
      <h1 className="font-display text-3xl text-ink lg:text-4xl">{t('staff.title')}</h1>
      <InviteForm roles={roles} cities={cities} />
      <ul className="divide-y divide-mist rounded-3xl border border-mist bg-surface">
        {team.map((m) => {
          const removable = m.role !== 'super_admin' && m.id !== ctx.userId && (m.role === 'admin' ? canAdmin : canCo);
          return (
            <li key={m.id} className="grid gap-2 px-5 py-4 md:grid-cols-[1fr_10rem_10rem_auto] md:items-center">
              <p dir="ltr" className="truncate text-start text-ink">{m.email}</p>
              <p className="text-sm text-ink">{t(`roles.${m.role}`)}</p>
              <p className="text-sm text-ink-soft">{m.role === 'coadmin' ? cityName(ctx.cities.find((c) => c.id === m.city_id), loc) : t('allCities')}</p>
              <div className="flex justify-end">
                {m.id === ctx.userId ? (
                  <span className="text-sm text-ink-soft">{t('staff.you')}</span>
                ) : removable ? (
                  <RemoveButton id={m.id} />
                ) : m.role === 'super_admin' ? (
                  <span className="text-sm text-ink-soft">{t('staff.protected')}</span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
