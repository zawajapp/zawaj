'use client';
import { useActionState } from 'react';
import { useTranslations } from 'next-intl';
import { saveCity, type ManageState } from '../manage-actions';
import { Field, Notice, Submit } from '@/components/form';
import type { City } from '@/lib/auth/staff';

function Area({ label, name, defaultValue, dir }: { label: string; name: string; defaultValue: string; dir: 'rtl' | 'ltr' }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-ink">{label}</span>
      <textarea
        name={name}
        defaultValue={defaultValue}
        dir={dir}
        rows={3}
        className="mt-1.5 block w-full rounded-xl border border-mist bg-plaster/60 px-4 py-3 text-sm text-ink focus:border-ink focus:bg-surface focus:outline-none"
      />
    </label>
  );
}

export function CityForm({ city }: { city?: City }) {
  const t = useTranslations('admin.cities');
  const te = useTranslations('admin.staff.errors');
  const [state, action, pending] = useActionState<ManageState, FormData>(saveCity, {});
  return (
    <form action={action} className="grid gap-4 md:grid-cols-3">
      {city && <input type="hidden" name="id" value={city.id} />}
      {state.ok && <div className="md:col-span-3"><Notice>{t('saved')}</Notice></div>}
      {state.error && <div className="md:col-span-3"><Notice tone="error">{te(state.error)}</Notice></div>}
      <Field label={t('nameAr')} name="name_ar" defaultValue={city?.name_ar} required dir="rtl" />
      <Field label={t('nameFr')} name="name_fr" defaultValue={city?.name_fr} required dir="ltr" />
      <Field label={t('nameEn')} name="name_en" defaultValue={city?.name_en} required dir="ltr" />
      <Area label={t('centerAr')} name="center_info_ar" defaultValue={city?.center_info_ar ?? ''} dir="rtl" />
      <Area label={t('centerFr')} name="center_info_fr" defaultValue={city?.center_info_fr ?? ''} dir="ltr" />
      <Area label={t('centerEn')} name="center_info_en" defaultValue={city?.center_info_en ?? ''} dir="ltr" />
      <p className="text-xs text-ink-soft md:col-span-3">{t('centerHint')}</p>
      <label className="flex items-center gap-3 text-sm text-ink md:col-span-2">
        <input type="checkbox" name="active" defaultChecked={city?.active ?? true} className="h-5 w-5 accent-[var(--color-ink)]" />
        {t('active')}
      </label>
      <div className="md:col-span-1"><Submit pending={pending}>{t('save')}</Submit></div>
    </form>
  );
}
