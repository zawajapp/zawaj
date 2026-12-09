'use client';
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { banAccount, generateCode, setUserStatus, type ActionResult } from './actions';

type Props = { id: string; status: 'pending' | 'active' | 'deactivated'; canGenerate: boolean; canToggle: boolean };

const btn = 'rounded-full border border-mist px-3.5 py-1.5 text-sm text-ink transition-colors hover:border-ink disabled:opacity-50';

export function UserActions({ id, status, canGenerate, canToggle }: Props) {
  const t = useTranslations('admin.users');
  const [pending, start] = useTransition();
  const [code, setCode] = useState<string | null>(null);
  const [askMove, setAskMove] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res.ok) {
        setAskMove(false);
        if (res.code) setCode(res.code);
      } else if (res.error === 'other_city') setAskMove(true);
      else setError(res.error === 'forbidden' ? t('forbidden') : t('forbidden'));
    });

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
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
      {status !== 'pending' && canToggle && (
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
