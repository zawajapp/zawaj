import { getLocale, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getStaffContext, cityName } from '@/lib/auth/staff';
import { CityForm } from './CityForm';

export default async function CitiesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await getStaffContext();
  if (ctx.role !== 'admin' && ctx.role !== 'super_admin') notFound();
  const t = await getTranslations('admin.cities');
  const loc = await getLocale();
  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <h1 className="mt-4 font-display text-4xl text-ink">{t('title')}</h1>
      <details className="group rounded-3xl border border-mist bg-surface p-6">
        <summary className="cursor-pointer list-none font-display text-2xl text-ink">{t('add')}</summary>
        <div className="mt-6"><CityForm /></div>
      </details>
      <ul className="space-y-3">
        {ctx.cities.map((c) => (
          <li key={c.id}>
            <details className="rounded-3xl border border-mist bg-surface p-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4">
                <span className="text-lg text-ink">{cityName(c, loc)}</span>
                <span className="flex items-center gap-3 text-sm">
                  <span className={c.active ? 'text-ink-soft' : 'text-henna'}>{c.active ? t('active') : t('inactive')}</span>
                  <span className="rounded-full border border-mist px-3 py-1 text-ink">{t('edit')}</span>
                </span>
              </summary>
              <div className="mt-6"><CityForm city={c} /></div>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}
