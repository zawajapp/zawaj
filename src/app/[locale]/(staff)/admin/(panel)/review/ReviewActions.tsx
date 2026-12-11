'use client';
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { approveProfile, returnProfile, type ReviewResult } from './actions';

/** Sticky bar at the bottom of a profile being checked: approve, or ask for a correction with a note. */
export function ReviewActions({ id }: { id: string }) {
  const t = useTranslations('admin.review');
  const router = useRouter();
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<ReviewResult>, done: 'approved' | 'returned') =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res.ok) router.push(`/admin/review?done=${done}`);
      else setError(t(`errors.${res.error}`));
    });

  return (
    <>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-mist bg-surface/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:start-[17rem]">
        <div className="mx-auto grid max-w-4xl grid-cols-2 gap-2">
          <button type="button" disabled={pending} onClick={() => setAsking(true)} className="min-h-12 rounded-full border border-henna/40 px-4 text-[0.95rem] font-medium text-henna hover:border-henna disabled:opacity-60">
            {t('return')}
          </button>
          <button type="button" disabled={pending} onClick={() => run(() => approveProfile(id), 'approved')} className="min-h-12 rounded-full bg-ink px-4 text-[0.95rem] font-medium text-plaster hover:bg-[#0c2622] disabled:opacity-60">
            {t('approve')}
          </button>
        </div>
        {error && !asking && <p role="alert" className="mx-auto mt-2 max-w-4xl text-center text-sm text-henna">{error}</p>}
      </div>

      {asking && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center" onClick={() => setAsking(false)}>
          <form
            onClick={(e) => e.stopPropagation()}
            action={(f) => run(() => returnProfile(id, String(f.get('note') ?? '')), 'returned')}
            className="sheet-in w-full max-w-lg space-y-4 rounded-t-3xl bg-surface p-6 sm:rounded-3xl"
          >
            <p className="font-display text-xl text-ink">{t('returnTitle')}</p>
            <textarea name="note" required minLength={3} maxLength={500} rows={4} autoFocus className="block w-full rounded-xl border border-mist bg-plaster/60 px-4 py-3 text-base text-ink focus:border-ink focus:outline-none" />
            <p className="text-xs text-ink-soft">{t('returnHint')}</p>
            {error && <p role="alert" className="text-sm text-henna">{error}</p>}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setAsking(false)} className="min-h-12 rounded-full border border-mist px-4 text-ink">{t('cancel')}</button>
              <button disabled={pending} className="min-h-12 rounded-full bg-henna px-4 font-medium text-white disabled:opacity-60">{t('send')}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
