'use client';
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { reportMember, endConversation, type ChatMessage } from './chat-actions';

const REASONS = ['inappropriate', 'fake', 'harassment', 'money', 'other'] as const;

/**
 * Report a member. The reporter picks which messages (if any) the team will see; nothing else is sent.
 * From a conversation, they can also end it in the same step.
 */
export function ReportSheet({ target, intro, messages, canEnd, onClose, onDone }: {
  target: string; intro: string | null; messages: ChatMessage[]; canEnd: boolean; onClose: () => void; onDone: (msg: string) => void;
}) {
  const t = useTranslations('member.report');
  const [reason, setReason] = useState<string>('');
  const [note, setNote] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [alsoEnd, setAlsoEnd] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 20 ? p : [...p, id]));

  const submit = () =>
    start(async () => {
      setError(null);
      if (!reason) return setError(t('errors.reason'));
      const res = await reportMember(target, intro, reason, note, picked);
      if (!res.ok) return setError(t(`errors.${['reason', 'note_length', 'too_many_messages', 'forbidden'].includes(res.error) ? res.error : 'generic'}` as 'errors.generic'));
      if (alsoEnd && intro) await endConversation(intro);
      onDone(t('sent'));
    });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="sheet-in max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-surface p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-3xl">
        <p className="font-display text-xl text-ink">{t('title')}</p>
        <p className="mt-1 text-sm text-ink-soft">{t('lead')}</p>
        <fieldset className="mt-4">
          <legend className="text-sm font-medium text-ink">{t('reason')}</legend>
          <div className="mt-2 space-y-1.5">
            {REASONS.map((r) => (
              <label key={r} className="flex min-h-11 items-center gap-3 rounded-xl border border-mist px-3 has-[:checked]:border-ink has-[:checked]:bg-plaster/70">
                <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="h-5 w-5 accent-[#12352F]" />
                <span className="text-ink">{t(`reasons.${r}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="mt-4 block text-sm font-medium text-ink">
          {t('note')}
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} dir="auto"
            className="mt-1.5 block w-full rounded-xl border border-mist bg-plaster/60 px-4 py-3 text-base text-ink focus:border-ink focus:outline-none" />
        </label>
        {messages.length > 0 && (
          <div className="mt-4">
            <p className="text-sm font-medium text-ink">{t('messages')} · {picked.length}/20</p>
            <ul className="mt-2 max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-mist p-2">
              {messages.slice(-60).map((m) => (
                <li key={m.id}>
                  <label className="flex items-start gap-3 rounded-lg p-2 has-[:checked]:bg-saffron/15">
                    <input type="checkbox" checked={picked.includes(m.id)} onChange={() => toggle(m.id)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#12352F]" />
                    <span dir="auto" className={`text-start text-sm ${m.mine ? 'text-ink-soft' : 'text-ink'}`}>{m.body}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}
        {canEnd && intro && (
          <label className="mt-4 flex min-h-11 items-center gap-3">
            <input type="checkbox" checked={alsoEnd} onChange={(e) => setAlsoEnd(e.target.checked)} className="h-5 w-5 accent-[#12352F]" />
            <span className="text-sm text-ink">{t('alsoEnd')}</span>
          </label>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-henna">{error}</p>}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className="min-h-12 rounded-full border border-mist px-4 text-ink">{t('cancel')}</button>
          <button type="button" disabled={pending} onClick={submit} className="min-h-12 rounded-full bg-henna px-4 font-medium text-white disabled:opacity-60">{t('send')}</button>
        </div>
      </div>
    </div>
  );
}
