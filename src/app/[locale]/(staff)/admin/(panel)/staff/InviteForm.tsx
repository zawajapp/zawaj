'use client';
import { useActionState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { inviteStaff, type ManageState } from '../manage-actions';
import { Field, Notice, Select, Submit } from '@/components/form';
import type { Locale } from '@/i18n/config';

export function InviteForm({ roles, cities }: { roles: ('coadmin' | 'admin')[]; cities: { id: string; name: string }[] }) {
  const t = useTranslations('admin');
  const locale = useLocale() as Locale;
  const [state, action, pending] = useActionState<ManageState, FormData>(inviteStaff.bind(null, locale), {});
  return (
    <form action={action} className="grid gap-4 rounded-3xl border border-mist bg-surface p-6 md:grid-cols-2">
      <h2 className="font-display text-2xl text-ink md:col-span-2">{t('staff.invite')}</h2>
      {state.ok && <div className="md:col-span-2"><Notice>{t('staff.invited')}</Notice></div>}
      {state.error && <div className="md:col-span-2"><Notice tone="error">{t(`staff.errors.${state.error}`)}</Notice></div>}
      <div className="md:col-span-2"><Field label={t('staff.email')} name="email" type="email" required dir="ltr" /></div>
      <Select label={t('staff.role')} name="role" defaultValue={roles[0]}>
        {roles.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
      </Select>
      <Select label={t('staff.city')} name="cityId" defaultValue="">
        <option value="">—</option>
        {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </Select>
      <div className="md:col-span-2">
        <Field label={t('staff.tempPassword')} name="password" type="text" minLength={10} required dir="ltr" autoComplete="off" spellCheck={false} />
        <p className="mt-1.5 text-sm text-ink-soft">{t('staff.tempHint')}</p>
      </div>
      <div className="md:col-span-2 md:max-w-xs"><Submit pending={pending}>{t('staff.submit')}</Submit></div>
    </form>
  );
}
