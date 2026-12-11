import { getLocale, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { MapPin } from 'lucide-react';
import { getStaffContext, cityName } from '@/lib/auth/staff';
import { CityForm } from './CityForm';
import { AddCentre } from './AddCentre';

export default async function CitiesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await getStaffContext();
  if (ctx.role !== 'admin' && ctx.role !== 'super_admin') notFound();
  const t = await getTranslations('admin.cities');
  const ta = await getTranslations('auth');
  const loc = await getLocale();
  const centres = [...ctx.cities].sort((a, b) => cityName(a, loc).localeCompare(cityName(b, loc), loc));

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl text-ink lg:text-4xl">{t('title')}</h1>
          <p className="mt-2 max-w-xl text-sm text-ink-soft">{t('lead')}</p>
        </div>
        <AddCentre label={t('add')} cancel={t('cancel')}>
          <CityForm />
        </AddCentre>
      </div>

      <ul className="mt-8 grid gap-3 md:grid-cols-2">
        {centres.map((c) => {
          const info = (c as Record<string, unknown>)[`center_info_${loc}`] as string;
          return (
            <li key={c.id}>
              <details className="group rounded-2xl border border-mist bg-surface open:md:col-span-2">
                <summary className="flex cursor-pointer list-none items-start gap-3 p-4">
                  <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ink/5 text-ink">
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-ink">{ta('cityOption', { city: cityName(c, loc) })}</span>
                    <span className={info ? 'line-clamp-2 block whitespace-pre-line text-sm text-ink-soft' : 'block text-sm text-ink-soft/70 italic'}>
                      {info || t('noAddress')}
                    </span>
                  </span>
                  {!c.active && <span className="shrink-0 rounded-full bg-henna/10 px-2.5 py-1 text-xs text-henna">{t('inactive')}</span>}
                </summary>
                <div className="border-t border-mist p-4">
                  <CityForm city={c} />
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
