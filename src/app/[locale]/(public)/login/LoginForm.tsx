'use client';
import { useActionState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { login, type FormState } from '../actions';
import { Field, Notice, Submit } from '@/components/form';
import type { Locale } from '@/i18n/config';

export function LoginForm({ blocked }: { blocked: boolean }) {
  const t = useTranslations('auth');
  const locale = useLocale() as Locale;
  const [state, action, pending] = useActionState<FormState, FormData>(login.bind(null, locale), {});
  return (
    <form action={action} className="space-y-5">
      {blocked && <Notice tone="error">{t('blocked')}</Notice>}
      {state.error && <Notice tone="error">{t(`errors.${state.error}`)}</Notice>}
      <Field label={t('email')} name="email" type="email" autoComplete="email" required dir="ltr" />
      <Field label={t('password')} name="password" type="password" autoComplete="current-password" required dir="ltr" />
      <Submit pending={pending}>{t('loginSubmit')}</Submit>
    </form>
  );
}
