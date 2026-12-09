'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { createBrowserClient } from '@/lib/supabase/browser';
import { Field, Notice, Submit } from '@/components/form';

export function NewPasswordForm() {
  const t = useTranslations('newPassword');
  const router = useRouter();
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);
  async function submit(form: FormData) {
    const password = String(form.get('password') ?? '');
    if (password.length < 10) return setError(true);
    setPending(true);
    const { error } = await createBrowserClient().auth.updateUser({ password });
    setPending(false);
    if (error) return setError(true);
    router.replace('/login');
    router.refresh();
  }
  return (
    <form action={submit} className="space-y-5">
      {error && <Notice tone="error">{t('error')}</Notice>}
      <Field label={t('password')} name="password" type="password" autoComplete="new-password" minLength={10} required dir="ltr" />
      <Submit pending={pending}>{t('submit')}</Submit>
    </form>
  );
}
