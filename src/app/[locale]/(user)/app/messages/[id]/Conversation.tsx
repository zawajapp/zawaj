'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowLeft, EllipsisVertical, Flag, HeartHandshake, LogOut, Phone, SendHorizontal, Share2 } from 'lucide-react';
import { Link, useRouter } from '@/i18n/navigation';
import { ProtectedImage } from '@/components/ProtectedImage';
import { containsContact } from '@/lib/intros/rules';
import { endConversation, pollConversation, sendMessage, setDating, shareContact, stopDating, type ChatMessage, type ChatResult, type ChatState } from '../../chat-actions';
import { ReportSheet } from '../../ReportSheet';
import { useRuleParams } from '@/components/SettingsContext';
import { createBrowserClient } from '@/lib/supabase/browser';

const POLL_MS = 5000;

export function Conversation({ intro, initialState, initialMessages, myTone = '', otherTone = '' }: {
  intro: string; initialState: ChatState; initialMessages: ChatMessage[]; myTone?: string; otherTone?: string;
}) {
  const t = useTranslations('member.chat');
  const rules = useRuleParams();
  const locale = useLocale();
  const router = useRouter();
  const [state, setState] = useState(initialState);
  const [messages, setMessages] = useState(initialMessages);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [pending, start] = useTransition();
  const bottom = useRef<HTMLDivElement>(null);
  // Messages already there when the page opened don't animate; new ones pop in.
  const shownAtOpen = useRef(new Set(initialMessages.map((m) => m.id)));
  const last = messages.at(-1)?.created_at ?? null;

  // Instant: the database announces each new message on this conversation's private channel
  // (no text in the notice); we then fetch it like the poll does. The poll below stays as a fallback.
  const lastRef = useRef(last);
  lastRef.current = last;
  useEffect(() => {
    const supabase = createBrowserClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    const fetchNew = async () => {
      const res = await pollConversation(intro, lastRef.current).catch(() => null);
      if (!res || cancelled) return;
      if (res.state) setState(res.state);
      if (res.messages.length) setMessages((m) => [...m, ...res.messages.filter((n) => !m.some((x) => x.id === n.id))]);
    };
    (async () => {
      await supabase.realtime.setAuth();
      if (cancelled) return;
      channel = supabase.channel(`chat:${intro}`, { config: { private: true } }).on('broadcast', { event: 'new' }, () => void fetchNew()).subscribe();
    })().catch(() => undefined);
    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [intro]);

  // Every few seconds: new messages and the latest state (shared contacts, ended…).
  useEffect(() => {
    const id = setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      const res = await pollConversation(intro, last);
      if (res.state) setState(res.state);
      if (res.messages.length) setMessages((m) => [...m, ...res.messages.filter((n) => !m.some((x) => x.id === n.id))]);
    }, POLL_MS);
    return () => clearInterval(id);
  }, [intro, last]);

  // Braces matter: newer browsers return a Promise from scrollIntoView, and React would call it as a cleanup.
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  const errorText = (r: ChatResult) => (r.ok ? null : t(`errors.${r.error in { message_length: 1, message_contact: 1, slow_down: 1, closed: 1, no_whatsapp: 1, already_shared: 1, already_dating: 1, forbidden: 1 } ? r.error : 'generic'}` as 'errors.generic'));

  const send = () =>
    start(async () => {
      setError(null);
      const body = text.trim();
      if (!body) return;
      if (containsContact(body)) return setError(t('errors.message_contact'));
      const res = await sendMessage(intro, body);
      if (!res.ok) return setError(errorText(res));
      setText('');
      const fresh = await pollConversation(intro, last);
      if (fresh.state) setState(fresh.state);
      setMessages((m) => [...m, ...fresh.messages.filter((n) => !m.some((x) => x.id === n.id))]);
    });

  const act = (fn: () => Promise<ChatResult>) =>
    start(async () => {
      setError(null);
      setMenu(false);
      const res = await fn();
      if (!res.ok) setError(errorText(res));
      const fresh = await pollConversation(intro, last);
      if (fresh.state) setState(fresh.state);
      router.refresh();
    });

  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
  const day = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const both = state.i_shared && state.they_shared && state.other_whatsapp;
  const name = state.other_name ?? t('unavailable');

  return (
    <div className="-mt-2 pb-40">
      <div className="sticky top-16 z-10 -mx-4 flex items-center gap-3 border-b border-mist bg-plaster/95 px-4 py-2 backdrop-blur md:-mx-10 md:px-10">
        <Link href="/app/messages" aria-label={t('back')} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink hover:bg-surface">
          <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
        </Link>
        {state.other_main_photo ? (
          <ProtectedImage src={`/api/photo/${state.other_main_photo}`} alt="" className={`h-10 w-10 shrink-0 rounded-full bg-mist ring-2 ring-(--tone) ring-offset-2 ring-offset-plaster ${otherTone}`} />
        ) : (
          <div className="h-10 w-10 shrink-0 rounded-full bg-mist" />
        )}
        <div className="min-w-0 flex-1">
          {state.other_name ? (
            <Link href={`/app/members/${state.other_id}`} className="block truncate font-medium text-ink"><bdi>{name}</bdi></Link>
          ) : (
            <p className="truncate font-medium text-ink-soft">{name}</p>
          )}
        </div>
        <button type="button" onClick={() => setMenu(true)} aria-label={t('menu')} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink hover:bg-surface">
          <EllipsisVertical className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {state.i_dating_here && (
        <div className="mt-4 flex items-start gap-3 rounded-2xl border border-saffron/40 bg-saffron/10 px-4 py-3">
          <HeartHandshake className="mt-0.5 h-5 w-5 shrink-0 text-saffron" aria-hidden="true" />
          <p className="text-sm text-ink">{t('datingHere')}</p>
        </div>
      )}

      {state.open && (
        <div className="mt-4">
          {both ? (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-saffron/40 bg-saffron/10 px-4 py-3">
              <Phone className="h-5 w-5 text-saffron" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-ink-soft">{t('bothShared')}</p>
                <p dir="ltr" className="text-start font-medium tabular-nums text-ink">{state.other_whatsapp}</p>
              </div>
              <a href={`https://wa.me/${state.other_whatsapp!.replace(/^\+/, '')}`} target="_blank" rel="noopener noreferrer"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-ink px-4 text-sm font-medium text-plaster sm:w-auto">{t('openWhatsapp')}</a>
            </div>
          ) : state.i_shared ? (
            <p className="rounded-2xl bg-surface px-4 py-3 text-sm text-ink-soft">{t('sharedWaiting')}</p>
          ) : state.they_shared ? (
            <button type="button" onClick={() => act(() => shareContact(intro, true))} disabled={pending || !state.my_whatsapp_set}
              className="w-full rounded-2xl border border-saffron/50 bg-saffron/10 px-4 py-3 text-start text-sm text-ink">
              {state.my_whatsapp_set ? t('theyShared') : t('shareNeedsNumber')}
            </button>
          ) : null}
        </div>
      )}

      <ol className="mt-4 space-y-2">
        {messages.length === 0 && state.open && (
          <li className="rounded-2xl bg-surface px-4 py-3 text-center text-sm text-ink-soft">{t('firstHint')}</li>
        )}
        {messages.map((m, i) => {
          const d = new Date(m.created_at);
          const newDay = i === 0 || new Date(messages[i - 1].created_at).toDateString() !== d.toDateString();
          return (
            <li key={m.id}>
              {newDay && <p className="my-3 text-center text-xs text-ink-soft">{day.format(d)}</p>}
              <div className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] rounded-2xl px-4 py-2 ${m.mine ? `${myTone || 'bg-ink'} rounded-ee-md bg-(--tone) text-white` : `${otherTone} rounded-es-md bg-(--tone-soft) text-(--tone-ink)`} ${shownAtOpen.current.has(m.id) ? '' : `bubble-in ${m.mine ? 'bubble-mine' : 'bubble-theirs'}`}`}>
                  <p dir="auto" className="whitespace-pre-line break-words text-start text-[0.95rem] leading-relaxed">{m.body}</p>
                  <p className={`mt-0.5 text-end text-[0.65rem] ${m.mine ? 'text-white/75' : 'text-(--tone-ink)/70'}`}>{time.format(d)}</p>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <div ref={bottom} />

      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-mist bg-surface/95 px-4 py-2 backdrop-blur md:bottom-0 md:start-64">
        <div className="mx-auto max-w-3xl">
          {state.open ? (
            <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); send(); } }}
                placeholder={t('placeholder')}
                rows={1}
                maxLength={1000}
                dir="auto"
                className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl [field-sizing:content] border border-mist bg-plaster/60 px-4 py-2.5 text-base text-ink focus:border-ink focus:outline-none"
              />
              <button type="submit" disabled={pending || !text.trim()} aria-label={t('send')}
                className={`press grid h-11 w-11 shrink-0 place-items-center rounded-full bg-(--tone) text-white disabled:opacity-40 ${myTone}`}>
                <SendHorizontal className="h-5 w-5 rtl:-scale-x-100" aria-hidden="true" />
              </button>
            </form>
          ) : (
            <p className="py-2 text-center text-sm text-ink-soft">
              {state.status === 'ended' ? (state.ended_by_me ? t('endedByYou') : t('closedEnded')) : state.paused ? t('paused') : t('closedUnavailable')}
            </p>
          )}
          {(error || notice) && <p role="alert" className={`mt-1 text-sm ${error ? 'text-henna' : 'text-ink'}`}>{error ?? notice}</p>}
        </div>
      </div>

      {menu && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center" onClick={() => setMenu(false)}>
          <div onClick={(e) => e.stopPropagation()} className="sheet-in w-full max-w-sm space-y-1 rounded-t-3xl bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-3xl">
            {state.open && !both && (
              state.my_whatsapp_set ? (
                <button type="button" disabled={pending} onClick={() => act(() => shareContact(intro, !state.i_shared))}
                  className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-start text-ink hover:bg-plaster">
                  <Share2 className="h-5 w-5" aria-hidden="true" />
                  {state.i_shared ? t('unshare') : t('share')}
                </button>
              ) : (
                <div className="rounded-xl bg-plaster/70 px-3 py-3 text-sm text-ink-soft">
                  {t('shareNeedsNumber')}{' '}
                  <Link href="/app/profile" className="font-medium text-ink underline">{t('goProfile')}</Link>
                </div>
              )
            )}
            {state.i_dating_here ? (
              <button type="button" disabled={pending} onClick={() => act(() => stopDating())}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-start text-ink hover:bg-plaster">
                <HeartHandshake className="h-5 w-5" aria-hidden="true" />
                {t('datingStop')}
              </button>
            ) : state.open && (
              <button type="button" disabled={pending} onClick={() => confirm(t('datingConfirm')) && act(() => setDating(intro))}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-start text-ink hover:bg-plaster">
                <HeartHandshake className="h-5 w-5" aria-hidden="true" />
                {t('datingStart')}
              </button>
            )}
            <button type="button" onClick={() => { setMenu(false); setReporting(true); }}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-start text-ink hover:bg-plaster">
              <Flag className="h-5 w-5" aria-hidden="true" />
              {t('report')}
            </button>
            {state.status === 'accepted' && (
              <button type="button" disabled={pending} onClick={() => confirm(t('endConfirm', rules)) && act(() => endConversation(intro))}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-start text-henna hover:bg-plaster">
                <LogOut className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
                {t('end')}
              </button>
            )}
          </div>
        </div>
      )}

      {reporting && (
        <ReportSheet
          target={state.other_id}
          intro={intro}
          messages={messages}
          canEnd={state.status === 'accepted'}
          onClose={() => setReporting(false)}
          onDone={async (msg) => {
            setReporting(false);
            setNotice(msg);
            const fresh = await pollConversation(intro, last);
            if (fresh.state) setState(fresh.state);
          }}
        />
      )}
    </div>
  );
}
