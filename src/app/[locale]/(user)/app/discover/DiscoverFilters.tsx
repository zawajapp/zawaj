'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { SlidersHorizontal } from 'lucide-react';

const AGES = Array.from({ length: 63 }, (_, i) => String(18 + i));
const select =
  'h-12 w-full rounded-xl border border-mist bg-surface px-3 text-base text-ink focus:border-ink focus:outline-none';

/** Two optional filters, kept in the address so "Voir plus" and the back button keep them. */
export function DiscoverFilters({ cities, values }: { cities: { id: string; name: string }[]; values: { min: string; max: string; city: string } }) {
  const t = useTranslations('member.discover');
  const router = useRouter();
  const active = values.min || values.max || values.city;
  return (
    <form
      className="rounded-3xl border border-mist bg-surface p-4"
      action={(f) => {
        const q = new URLSearchParams();
        for (const k of ['min', 'max', 'city']) {
          const v = String(f.get(k) ?? '');
          if (v) q.set(k, v);
        }
        router.push(`/app/discover${q.size ? `?${q}` : ''}`);
      }}
    >
      <p className="mb-3 flex items-center gap-2 text-sm font-medium text-ink">
        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        {t('age')} · {t('city')}
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_2fr]">
        <label className="block text-xs text-ink-soft">
          {t('age')} {t('from')}
          <select name="min" defaultValue={values.min} className={`${select} mt-1`}>
            <option value="">{t('any')}</option>
            {AGES.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        <label className="block text-xs text-ink-soft">
          {t('to')}
          <select name="max" defaultValue={values.max} className={`${select} mt-1`}>
            <option value="">{t('any')}</option>
            {AGES.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        <label className="col-span-2 block text-xs text-ink-soft sm:col-span-1">
          {t('city')}
          <select name="city" defaultValue={values.city} className={`${select} mt-1`}>
            <option value="">{t('anyCity')}</option>
            {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      </div>
      <div className="mt-3 flex gap-2">
        <button className="min-h-11 flex-1 rounded-full bg-ink px-5 text-sm font-medium text-plaster hover:bg-[#0c2622]">{t('apply')}</button>
        {active && (
          <button type="button" onClick={() => router.push('/app/discover')} className="min-h-11 rounded-full border border-mist px-5 text-sm text-ink">
            {t('reset')}
          </button>
        )}
      </div>
    </form>
  );
}
