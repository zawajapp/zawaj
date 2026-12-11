import { getLocale, getTranslations, setRequestLocale } from 'next-intl/server';
import { MessageCircle } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { ProtectedImage } from '@/components/ProtectedImage';
import { getMySex } from '@/lib/profile/my-sex';
import { otherSex, toneClass } from '@/lib/profile/tone';
import { createServerClient } from '@/lib/supabase/server';

type Row = {
  intro_id: string; other_id: string; other_name: string | null; other_main_photo: string | null; other_visible: boolean;
  status: 'accepted' | 'ended'; last_body: string | null; last_at: string | null; unread: boolean;
};

export default async function Messages({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('member.chat');
  const loc = await getLocale();
  const supabase = await createServerClient();
  const tone = toneClass(otherSex(await getMySex(supabase)));
  const { data } = await supabase.rpc('my_conversations');
  const rows = (data ?? []) as Row[];
  const fmt = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="space-y-5">
      <h1 className="font-display text-3xl text-ink md:text-4xl">{t('title')}</h1>
      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-14 text-center">
          <MessageCircle className="h-10 w-10 text-mist" aria-hidden="true" />
          <p className="max-w-xs text-ink-soft">{t('empty')}</p>
          <Link href="/app/discover" className="inline-flex min-h-12 items-center rounded-full bg-ink px-6 text-plaster">{t('emptyCta')}</Link>
        </div>
      ) : (
        <ul className={`divide-y divide-mist overflow-hidden rounded-3xl border border-mist bg-surface ${tone}`}>
          {rows.map((r, i) => (
            <li key={r.intro_id} className="card-in" style={{ '--i': i } as React.CSSProperties}>
              <Link href={`/app/messages/${r.intro_id}`} className="flex min-h-20 items-center gap-3 px-4 py-3 transition-colors hover:bg-(--tone-soft)/60">
                {r.other_main_photo ? (
                  <ProtectedImage src={`/api/photo/${r.other_main_photo}`} alt="" className="h-14 w-14 shrink-0 rounded-full bg-mist ring-2 ring-(--tone) ring-offset-2 ring-offset-surface" />
                ) : (
                  <div className="h-14 w-14 shrink-0 rounded-full bg-mist" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className={`truncate ${r.unread ? 'font-semibold text-ink' : 'font-medium text-ink'}`}>
                      <bdi>{r.other_name ?? t('unavailable')}</bdi>
                    </p>
                    {r.last_at && <span className="shrink-0 text-xs text-ink-soft">{fmt.format(new Date(r.last_at))}</span>}
                  </div>
                  <p dir="auto" className={`truncate text-start text-sm ${r.unread ? 'text-ink' : 'text-ink-soft'}`}>
                    {r.status === 'ended' ? t('ended') : r.last_body ?? t('noMessages')}
                  </p>
                </div>
                {r.unread && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-(--tone)" aria-hidden="true" />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
