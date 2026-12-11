'use client';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { createBrowserClient } from '@/lib/supabase/browser';
import { Link, useRouter } from '@/i18n/navigation';
import { Field, Notice, Submit } from '@/components/form';

type Step =
  | { kind: 'loading' }
  | { kind: 'offer' } // not turned on: optional
  | { kind: 'enroll'; factorId: string; qr: string; secret: string }
  | { kind: 'verify'; factorId: string } // turned on, this session not verified yet
  | { kind: 'on'; factorId: string }; // turned on and verified in this session

const linkClass = 'block text-center text-sm text-ink-soft underline underline-offset-4 hover:text-ink';

export function MfaForm() {
  const t = useTranslations('mfa');
  const router = useRouter();
  const [step, setStep] = useState<Step>({ kind: 'loading' });
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const supabase = createBrowserClient();
    (async () => {
      const [{ data: factors }, { data: aal }] = await Promise.all([
        supabase.auth.mfa.listFactors(),
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      ]);
      const verified = factors?.totp.find((f) => f.status === 'verified');
      if (!verified) return setStep({ kind: 'offer' });
      setStep(aal?.currentLevel === 'aal2' ? { kind: 'on', factorId: verified.id } : { kind: 'verify', factorId: verified.id });
    })();
  }, []);

  async function enroll() {
    setPending(true);
    const supabase = createBrowserClient();
    const { data: factors } = await supabase.auth.mfa.listFactors();
    // Drop half-finished enrolments so a fresh QR can be shown.
    for (const f of factors?.all ?? []) if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Zawaj' });
    setPending(false);
    if (error || !data) return setError(true);
    setStep({ kind: 'enroll', factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }

  async function verify(form: FormData) {
    if (step.kind !== 'enroll' && step.kind !== 'verify') return;
    setPending(true);
    setError(false);
    const { error } = await createBrowserClient().auth.mfa.challengeAndVerify({
      factorId: step.factorId,
      code: String(form.get('code') ?? '').trim(),
    });
    setPending(false);
    if (error) return setError(true);
    router.replace('/admin');
    router.refresh();
  }

  async function disable() {
    if (step.kind !== 'on') return;
    setPending(true);
    const supabase = createBrowserClient();
    await supabase.auth.mfa.unenroll({ factorId: step.factorId });
    await supabase.auth.refreshSession();
    setPending(false);
    setStep({ kind: 'offer' });
    router.refresh();
  }

  if (step.kind === 'loading') return null;

  if (step.kind === 'offer') {
    return (
      <div className="space-y-5">
        <p className="text-center text-sm leading-relaxed text-ink-soft">{t('optionalLead')}</p>
        {error && <Notice tone="error">{t('wrong')}</Notice>}
        <button
          type="button"
          onClick={enroll}
          disabled={pending}
          className="w-full rounded-full bg-ink px-6 py-3.5 text-base font-medium text-plaster disabled:opacity-60"
        >
          {t('enable')}
        </button>
        <Link href="/admin" className={linkClass}>{t('later')}</Link>
      </div>
    );
  }

  if (step.kind === 'on') {
    return (
      <div className="space-y-5 text-center">
        <Notice>{t('enabled')}</Notice>
        <button type="button" onClick={disable} disabled={pending} className="text-sm text-henna underline underline-offset-4">
          {t('disable')}
        </button>
        <Link href="/admin" className={linkClass}>{t('later')}</Link>
      </div>
    );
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
      <form action={verify} className="space-y-5">
        <Field label={t('code')} name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required dir="ltr" />
        <Submit pending={pending}>{t('submit')}</Submit>
      </form>
      {step.kind === 'enroll' && <Link href="/admin" className={linkClass}>{t('later')}</Link>}
    </div>
  );
}
