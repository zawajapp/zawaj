'use client';
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { closeReport } from './actions';

export function CloseReport({ id }: { id: string }) {
  const t = useTranslations('admin.reports');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="min-h-11 rounded-full bg-ink px-5 text-sm font-medium text-plaster">{t('close')}</button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center" onClick={() => setOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="sheet-in w-full max-w-lg space-y-3 rounded-t-3xl bg-surface p-6 sm:rounded-3xl">
            <p className="font-display text-xl text-ink">{t('closeTitle')}</p>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={500} dir="auto"
              className="block w-full rounded-xl border border-mist bg-plaster/60 px-4 py-3 text-base text-ink focus:border-ink focus:outline-none" />
            <p className="text-xs text-ink-soft">{t('closeHint')}</p>
            {error && <p role="alert" className="text-sm text-henna">{error}</p>}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setOpen(false)} className="min-h-12 rounded-full border border-mist text-ink">{t('cancel')}</button>
              <button type="button" disabled={pending} className="min-h-12 rounded-full bg-ink font-medium text-plaster disabled:opacity-60"
                onClick={() => start(async () => {
                  const res = await closeReport(id, note);
                  if (!res.ok) return setError(t(`errors.${res.error}`));
                  setOpen(false);
                  router.refresh();
                })}>
                {t('confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
