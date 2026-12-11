'use client';
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { markMarried, unmarkMarried } from '../../actions';

type Info = { status: string; partner_name: string | null; can_mark: boolean; can_undo: boolean };

/** Marriage of a member: who with, mark it (choosing among mutual matches) or undo it (admins only). */
export function MarriageActions({ member, info, partners }: { member: string; info: Info; partners: { user_id: string; name: string }[] }) {
  const t = useTranslations('admin.marriage');
  const router = useRouter();
  const [partner, setPartner] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => ReturnType<typeof unmarkMarried>, question: string) => {
    if (!confirm(question)) return;
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(t(`errors.${res.error}`));
      else router.refresh();
    });
  };
  const btn = 'min-h-11 rounded-full px-5 text-sm font-medium disabled:opacity-50';

  if (info.status === 'married') {
    return (
      <section className="mt-8 rounded-3xl border border-saffron/40 bg-saffron/10 px-5 py-4">
        <h2 className="font-display text-xl text-ink">{t('title')}</h2>
        <p className="mt-1 text-ink">{info.partner_name ? t('marriedWith', { name: info.partner_name }) : t('married')}</p>
        {info.can_undo && (
          <button type="button" disabled={pending} onClick={() => run(() => unmarkMarried(member), t('undoConfirm'))}
            className={`${btn} mt-3 border border-henna/40 text-henna`}>{t('undo')}</button>
        )}
        {error && <p role="alert" className="mt-2 text-sm text-henna">{error}</p>}
      </section>
    );
  }
  if (!info.can_mark) return null;
  return (
    <section className="mt-8 rounded-3xl border border-mist bg-surface px-5 py-4">
      <h2 className="font-display text-xl text-ink">{t('title')}</h2>
      {partners.length === 0 ? (
        <p className="mt-1 text-sm text-ink-soft">{t('noPartners')}</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-ink-soft">{t('hint')}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="partner">{t('partner')}</label>
            <select id="partner" value={partner} onChange={(e) => setPartner(e.target.value)}
              className="min-h-11 rounded-xl border border-mist bg-plaster/60 px-3 text-ink">
              <option value="">{t('partner')}</option>
              {partners.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}
            </select>
            <button type="button" disabled={pending || !partner}
              onClick={() => run(() => markMarried(member, partner), t('markConfirm', { name: partners.find((p) => p.user_id === partner)?.name ?? '' }))}
              className={`${btn} bg-ink text-plaster`}>{t('mark')}</button>
          </div>
        </>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-henna">{error}</p>}
    </section>
  );
}
