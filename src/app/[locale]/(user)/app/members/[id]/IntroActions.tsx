'use client';
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { useRuleParams } from '@/components/SettingsContext';
import { useRouter, Link } from '@/i18n/navigation';
import { Flag, HeartHandshake, Hourglass, MessageCircle, Send } from 'lucide-react';
import { containsContact, INTRO_MAX, INTRO_MIN } from '@/lib/intros/rules';
import { sendIntro, withdrawIntro, type IntroResult } from '../../intro-actions';
import { ReportSheet } from '../../ReportSheet';

type Relation = 'none' | 'sent' | 'received' | 'mutual' | 'declined_wait' | 'ended_wait';

/** Bottom bar of a member's page: what you can do depends on where the two of you stand. */
export function IntroActions({ target, relation, introId, conversationId, dating = false, meDating = false }: {
  target: string; relation: Relation; introId: string | null; conversationId: string | null; dating?: boolean; meDating?: boolean;
}) {
  const t = useTranslations('member.member');
  const rules = useRuleParams();
  const tc = useTranslations('member.chat');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<IntroResult>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res.ok) {
        setOpen(false);
        router.refresh();
      } else setError(t(`errors.${res.error}`, rules));
    });

  const length = text.trim().length;
  const localError =
    length > 0 && containsContact(text) ? t('errors.message_contact') : length > INTRO_MAX ? t('errors.message_length') : null;

  const blocked = relation === 'none' && (dating || meDating);
  const floating = (relation === 'none' && !blocked) || relation === 'sent' || relation === 'received' || (relation === 'mutual' && !!conversationId);
  const bar = 'fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-mist bg-surface/95 px-4 py-3 backdrop-blur md:bottom-0 md:start-64';
  const primary = 'press inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-ink px-5 font-medium text-plaster hover:bg-[#0c2622] disabled:opacity-50';

  return (
    <>
      {/* Only an action floats over the profile; information stays in the page so it never hides the album. */}
      {floating && (
        <div className={bar}>
          <div className="mx-auto max-w-3xl">
            {relation === 'none' && (
              <button type="button" className={primary} onClick={() => setOpen(true)}>
                <Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
                {t('ask')}
              </button>
            )}
            {relation === 'sent' && (
              <div className="flex items-center gap-3">
                <Hourglass className="h-5 w-5 shrink-0 text-saffron" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-ink">{t('sent')}</p>
                  <p className="text-xs text-ink-soft">{t('sentHint')}</p>
                </div>
                {introId && (
                  <button type="button" disabled={pending} onClick={() => run(() => withdrawIntro(introId))} className="min-h-11 shrink-0 rounded-full border border-mist px-4 text-sm text-ink">
                    {t('withdraw')}
                  </button>
                )}
              </div>
            )}
            {relation === 'received' && (
              <Link href="/app/requests" className={primary}>{t('received')} · {t('seeRequest')}</Link>
            )}
            {relation === 'mutual' && conversationId && (
              <Link href={`/app/messages/${conversationId}`} className={primary}>
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                {tc('write')}
              </Link>
            )}
            {error && !open && <p role="alert" className="mt-2 text-sm text-henna">{error}</p>}
            {notice && <p role="status" className="mt-2 text-sm text-ink">{notice}</p>}
          </div>
        </div>
      )}
      {!floating && (error || notice) && (
        <p role={error ? 'alert' : 'status'} className={`text-sm ${error ? 'text-henna' : 'text-ink'}`}>{error ?? notice}</p>
      )}

      {relation === 'mutual' && (
        <div className="flex items-center gap-3 rounded-2xl border border-(--tone)/30 bg-(--tone-soft) px-4 py-3">
          <HeartHandshake className="heart-beat h-6 w-6 shrink-0 text-(--tone)" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-medium text-ink">{t('mutual')}</p>
            <p className="text-sm text-ink-soft">{t('mutualHint')}</p>
          </div>
        </div>
      )}
      {blocked && (
        <div className="rounded-2xl bg-surface px-4 py-3">
          <p className="font-medium text-ink">{meDating ? t('youDating') : t('datingOther')}</p>
          <p className="text-sm text-ink-soft">{meDating ? t('youDatingHint') : t('datingOtherHint')}</p>
        </div>
      )}
      {(relation === 'ended_wait' || relation === 'declined_wait') && (
        <div className="rounded-2xl bg-surface px-4 py-3">
          <p className="font-medium text-ink">{relation === 'ended_wait' ? t('endedWait') : t('declined')}</p>
          <p className="text-sm text-ink-soft">{relation === 'ended_wait' ? t('endedWaitHint', rules) : t('declinedHint', rules)}</p>
        </div>
      )}

      <div className="flex justify-center">
        <button type="button" onClick={() => setReporting(true)} className="inline-flex min-h-11 items-center gap-2 px-4 text-sm text-ink-soft hover:text-henna">
          <Flag className="h-4 w-4" aria-hidden="true" />
          {tc('report')}
        </button>
      </div>
      {reporting && (
        <ReportSheet target={target} intro={null} messages={[]} canEnd={false} onClose={() => setReporting(false)} onDone={(msg) => { setReporting(false); setNotice(msg); }} />
      )}

      {open && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center" onClick={() => setOpen(false)}>
          <form
            onClick={(e) => e.stopPropagation()}
            action={() => run(() => sendIntro(target, text))}
            className="sheet-in w-full max-w-lg space-y-3 rounded-t-3xl bg-surface p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-3xl"
          >
            <p className="font-display text-xl text-ink">{t('askTitle')}</p>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={5}
              maxLength={INTRO_MAX + 20}
              autoFocus
              dir="auto"
              className="block w-full rounded-xl border border-mist bg-plaster/60 px-4 py-3 text-base text-ink focus:border-ink focus:outline-none"
            />
            <div className="flex justify-between gap-3 text-xs text-ink-soft">
              <span>{t('askHint')}</span>
              <span className={`shrink-0 tabular-nums ${length > INTRO_MAX ? 'text-henna' : ''}`}>{length}/{INTRO_MAX}</span>
            </div>
            {(localError || error) && <p role="alert" className="text-sm text-henna">{localError ?? error}</p>}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setOpen(false)} className="min-h-12 rounded-full border border-mist px-4 text-ink">{t('cancel')}</button>
              <button disabled={pending || length < INTRO_MIN || !!localError} className="min-h-12 rounded-full bg-ink px-4 font-medium text-plaster disabled:opacity-40">
                {t('send')}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
