'use client';
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { banAccount, generateCode, setNames, setUserStatus, type ActionResult } from './actions';

type Props = { id: string; status: 'pending' | 'active' | 'deactivated' | 'married'; canGenerate: boolean; canToggle: boolean; firstName?: string; lastName?: string; extra?: React.ReactNode };

const btn = 'rounded-full border border-mist px-3.5 py-1.5 text-sm text-ink transition-colors hover:border-ink disabled:opacity-50';

export function UserActions({ id, status, canGenerate, canToggle, firstName, lastName, extra }: Props) {
  const t = useTranslations('admin.users');
  const [pending, start] = useTransition();
  const [code, setCode] = useState<string | null>(null);
  const [askMove, setAskMove] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editNames, setEditNames] = useState(false);

  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res.ok) {
        setAskMove(false);
        setEditNames(false);
        if (res.code) setCode(res.code);
      } else if (res.error === 'other_city') setAskMove(true);
      else setError(res.error === 'names' ? t('namesError') : t('forbidden'));
    });

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {extra}
      {status === 'pending' && canGenerate && (
        <button className={`${btn} border-ink bg-ink text-plaster hover:bg-[#0c2622]`} disabled={pending} onClick={() => run(() => generateCode(id, false))}>
          {t('generate')}
        </button>
      )}
      {status === 'active' && canToggle && (
        <button className={btn} disabled={pending} onClick={() => run(() => setUserStatus(id, 'deactivated'))}>{t('deactivate')}</button>
      )}
      {status === 'deactivated' && canToggle && (
        <button className={btn} disabled={pending} onClick={() => run(() => setUserStatus(id, 'active'))}>{t('activate')}</button>
      )}
      {canToggle && firstName !== undefined && (
        <button className={btn} disabled={pending} onClick={() => setEditNames(true)}>{t('editNames')}</button>
      )}
      {status !== 'pending' && status !== 'married' && canToggle && (
        <button
          className={`${btn} text-henna hover:border-henna`}
          disabled={pending}
          onClick={() => confirm(t('banConfirm')) && run(() => banAccount(id))}
        >
          {t('ban')}
        </button>
      )}
      {error && <span role="alert" className="w-full text-end text-sm text-henna">{error}</span>}

      {askMove && (
        <Dialog onClose={() => setAskMove(false)}>
          <p className="text-base leading-relaxed text-ink">{t('otherCity')}</p>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <button className={btn} onClick={() => setAskMove(false)}>{t('cancel')}</button>
            <button className={`${btn} border-ink bg-ink text-plaster`} disabled={pending} onClick={() => run(() => generateCode(id, true))}>
              {t('moveAndGenerate')}
            </button>
          </div>
        </Dialog>
      )}

      {editNames && (
        <Dialog onClose={() => setEditNames(false)}>
          <form
            action={(f) => run(() => setNames(id, String(f.get('first') ?? ''), String(f.get('last') ?? '')))}
            className="space-y-4"
          >
            <p className="font-display text-xl text-ink">{t('editNames')}</p>
            <label className="block text-sm font-medium text-ink">
              {t('firstName')}
              <input name="first" defaultValue={firstName ?? ''} required minLength={2} maxLength={40} className="mt-1.5 h-12 w-full rounded-xl border border-mist bg-surface px-4 text-base text-ink focus:border-ink focus:outline-none" />
            </label>
            <label className="block text-sm font-medium text-ink">
              {t('lastName')}
              <input name="last" defaultValue={lastName ?? ''} required minLength={2} maxLength={40} className="mt-1.5 h-12 w-full rounded-xl border border-mist bg-surface px-4 text-base text-ink focus:border-ink focus:outline-none" />
            </label>
            {error && <p role="alert" className="text-sm text-henna">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className={btn} onClick={() => setEditNames(false)}>{t('cancel')}</button>
              <button className={`${btn} border-ink bg-ink text-plaster`} disabled={pending}>{t('save')}</button>
            </div>
          </form>
        </Dialog>
      )}

      {code && (
        <Dialog onClose={() => setCode(null)}>
          <p className="text-center font-display text-xl text-ink">{t('codeTitle')}</p>
          <p dir="ltr" className="mt-5 rounded-2xl border-2 border-dashed border-saffron bg-plaster py-6 text-center font-display text-5xl tracking-[0.16em] text-ink">
            {code}
          </p>
          <p className="mt-5 text-sm leading-relaxed text-ink-soft">{t('codeHelp')}</p>
          <div className="mt-6 flex justify-end">
            <button className={`${btn} border-ink bg-ink text-plaster`} onClick={() => setCode(null)}>{t('done')}</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function Dialog({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-3xl bg-surface p-7 text-start shadow-2xl" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}
