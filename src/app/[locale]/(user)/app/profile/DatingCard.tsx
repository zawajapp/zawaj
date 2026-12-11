'use client';
import { useTransition } from 'react';
import { HeartHandshake } from 'lucide-react';
import { Link, useRouter } from '@/i18n/navigation';
import { stopDating } from '../chat-actions';

/** «Getting to know someone»: who with, and a way to stop it from the profile. */
export function DatingCard({ intro, title, hint, open, stop }: { intro: string; title: string; hint: string; open: string; stop: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="rounded-2xl border border-saffron/40 bg-saffron/10 px-4 py-3">
      <div className="flex items-start gap-3">
        <HeartHandshake className="mt-0.5 h-5 w-5 shrink-0 text-saffron" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-medium text-ink">{title}</p>
          <p className="text-sm text-ink-soft">{hint}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href={`/app/messages/${intro}`} className="inline-flex min-h-11 items-center rounded-full bg-ink px-4 text-sm font-medium text-plaster">{open}</Link>
        <button type="button" disabled={pending} onClick={() => start(async () => { await stopDating(); router.refresh(); })}
          className="min-h-11 rounded-full border border-ink/25 px-4 text-sm text-ink disabled:opacity-50">{stop}</button>
      </div>
    </div>
  );
}
