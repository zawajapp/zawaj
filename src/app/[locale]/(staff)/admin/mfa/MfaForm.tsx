'use client';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { createBrowserClient } from '@/lib/supabase/browser';
import { useRouter } from '@/i18n/navigation';
import { Field, Notice, Submit } from '@/components/form';

type Step = { kind: 'loading' } | { kind: 'enroll'; factorId: string; qr: string; secret: string } | { kind: 'verify'; factorId: string };

export function MfaForm() {
  const t = useTranslations('mfa');
  const router = useRouter();
  const [step, setStep] = useState<Step>({ kind: 'loading' });
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const supabase = createBrowserClient();
    (async () => {
      const { data } = await supabase.auth.mfa.listFactors();
      const verified = data?.totp.find((f) => f.status === 'verified');
      if (verified) return setStep({ kind: 'verify', factorId: verified.id });
      // Drop half-finished enrolments so a fresh QR can be shown.
      for (const f of data?.all ?? []) if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id });
      const { data: enrolled, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Zawaj' });
      if (error || !enrolled) return setError(true);
      setStep({ kind: 'enroll', factorId: enrolled.id, qr: enrolled.totp.qr_code, secret: enrolled.totp.secret });
    })();
  }, []);

  async function submit(form: FormData) {
    if (step.kind === 'loading') return;
    setPending(true);
    setError(false);
    const supabase = createBrowserClient();
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: step.factorId, code: String(form.get('code') ?? '').trim() });
    setPending(false);
    if (error) return setError(true);
    router.replace('/admin');
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <p className="text-center text-sm leading-relaxed text-ink-soft">{step.kind === 'enroll' ? t('leadEnroll') : t('leadVerify')}</p>
      {step.kind === 'enroll' && (
        <div className="space-y-3 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={step.qr} alt="QR" className="mx-auto h-44 w-44 rounded-xl bg-white p-2" />
          <p className="text-xs text-ink-soft">{t('secret')}</p>
          <p dir="ltr" className="break-all font-mono text-sm text-ink select-all">{step.secret}</p>
        </div>
      )}
      {error && <Notice tone="error">{t('wrong')}</Notice>}
      {step.kind !== 'loading' && (
        <form action={submit} className="space-y-5">
          <Field label={t('code')} name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required dir="ltr" />
          <Submit pending={pending}>{t('submit')}</Submit>
        </form>
      )}
    </div>
  );
}
