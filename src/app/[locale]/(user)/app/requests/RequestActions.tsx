'use client';
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { useRuleParams } from '@/components/SettingsContext';
import { useRouter } from '@/i18n/navigation';
import { answerIntro, withdrawIntro, type IntroResult } from '../intro-actions';

export function RequestActions({ id, mode }: { id: string; mode: 'answer' | 'withdraw' | 'none' }) {
  const t = useTranslations('member.requests');
  const te = useTranslations('member.member');
  const rules = useRuleParams();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (mode === 'none') return null;

  const run = (fn: () => Promise<IntroResult>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res.ok) router.refresh();
      else setError(te(`errors.${res.error}`, rules));
    });

  return (
    <div className="ms-auto flex flex-wrap items-center justify-end gap-2">
      {mode === 'answer' ? (
        <>
          <button type="button" disabled={pending} onClick={() => confirm(t('declineConfirm')) && run(() => answerIntro(id, false))} className="min-h-11 rounded-full border border-mist px-4 text-sm text-ink-soft hover:text-ink">
            {t('decline')}
          </button>
          <button type="button" disabled={pending} onClick={() => run(() => answerIntro(id, true))} className="min-h-11 rounded-full bg-ink px-5 text-sm font-medium text-plaster hover:bg-[#0c2622]">
            {t('accept')}
          </button>
        </>
      ) : (
        <button type="button" disabled={pending} onClick={() => run(() => withdrawIntro(id))} className="min-h-11 rounded-full border border-mist px-4 text-sm text-ink">
          {t('withdraw')}
        </button>
      )}
      {error && <p role="alert" className="w-full text-end text-sm text-henna">{error}</p>}
    </div>
  );
}
