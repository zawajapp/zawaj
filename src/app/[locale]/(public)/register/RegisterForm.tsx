'use client';
import { useActionState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { register, type FormState } from '../actions';
import { Field, Notice, Select, Submit } from '@/components/form';
import type { Locale } from '@/i18n/config';

export function RegisterForm({ cities }: { cities: { id: string; name: string }[] }) {
  const t = useTranslations('auth');
  const locale = useLocale() as Locale;
  const [state, action, pending] = useActionState<FormState, FormData>(register.bind(null, locale), {});
  if (state.done) {
    return (
      <div className="space-y-2 text-center">
        <p className="font-display text-xl text-ink">{t('checkEmailTitle')}</p>
        <p className="text-sm leading-relaxed text-ink-soft">{t('checkEmailBody')}</p>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-5">
      {state.error && <Notice tone="error">{t(`errors.${state.error}`)}</Notice>}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('firstName')} name="firstName" autoComplete="given-name" required minLength={2} maxLength={40} />
        <Field label={t('lastName')} name="lastName" autoComplete="family-name" required minLength={2} maxLength={40} />
      </div>
      <p className="-mt-3 text-xs leading-relaxed text-ink-soft">{t('namesHint')}</p>
      <Field label={t('email')} name="email" type="email" autoComplete="email" required dir="ltr" />
      <Field
        label={t('password')}
        hint={t('passwordHint')}
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={10}
        required
        dir="ltr"
      />
      <Select label={t('city')} hint={t('cityHint')} name="cityId" required defaultValue="">
        <option value="" disabled>
          {t('cityPlaceholder')}
        </option>
        {cities.map((c) => (
          <option key={c.id} value={c.id}>
            {t('cityOption', { city: c.name })}
          </option>
        ))}
      </Select>
      <Submit pending={pending}>{t('registerSubmit')}</Submit>
    </form>
  );
}
