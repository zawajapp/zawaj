'use client';
import { useState, useTransition } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { TriangleAlert } from 'lucide-react';
import type { Locale } from '@/i18n/config';
import { deleteMyAccount } from './delete-actions';

/** «Delete my account»: a clear warning, the password again, then everything is erased. */
export function DeleteAccount() {
  const t = useTranslations('member.settings.delete');
  const locale = useLocale() as Locale;
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = () =>
    start(async () => {
      setError(null);
      const res = await deleteMyAccount(locale, password);
      if (res && !res.ok) setError(t(`errors.${res.error}`));
    });

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="min-h-11 rounded-full border border-henna/40 px-5 text-sm text-henna hover:border-henna">
        {t('button')}
      </button>
      {open && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center" onClick={() => !pending && setOpen(false)}>
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => { e.preventDefault(); submit(); }}
            className="sheet-in w-full max-w-md space-y-4 rounded-t-3xl bg-surface p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-3xl"
          >
            <div className="flex items-start gap-3">
              <TriangleAlert className="mt-0.5 h-6 w-6 shrink-0 text-henna" aria-hidden="true" />
              <div>
                <h2 className="font-display text-xl text-ink">{t('title')}</h2>
                <p className="mt-2 text-sm leading-relaxed text-ink">{t('warning')}</p>
              </div>
            </div>
            <label className="block">
              <span className="text-sm text-ink-soft">{t('password')}</span>
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 min-h-12 w-full rounded-xl border border-mist bg-plaster/60 px-4 text-base text-ink focus:border-ink focus:outline-none"
              />
            </label>
            {error && <p role="alert" className="text-sm text-henna">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" disabled={pending} onClick={() => setOpen(false)} className="min-h-11 rounded-full border border-mist px-5 text-sm text-ink">{t('cancel')}</button>
              <button type="submit" disabled={pending || !password} className="min-h-11 rounded-full bg-henna px-5 text-sm font-medium text-plaster disabled:opacity-50">
                {pending ? t('deleting') : t('confirm')}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
