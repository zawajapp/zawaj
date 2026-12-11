import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CheckCircle2, Clock3, PencilLine, Sparkles, UserRoundPlus } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { loadMe } from '@/lib/profile/load';
import { MarriageStats } from '@/components/MarriageStats';

const ICON = { none: UserRoundPlus, draft: PencilLine, in_review: Clock3, returned: PencilLine, approved: CheckCircle2 };

export default async function MemberHome({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('member.home');
  const me = await loadMe();
  const state = me?.profile?.review_status ?? 'none';
  const Icon = ICON[state];
  const name = me?.profile?.display_name ?? me?.firstName ?? '';
  const tone =
    state === 'approved' ? 'border-ink/15 bg-surface' : state === 'returned' ? 'border-henna/30 bg-henna/5' : 'border-saffron/40 bg-saffron/10';

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl text-ink md:text-4xl">{t.rich('hello', { name: () => <bdi className="inline-block px-2">{name}</bdi> })}</h1>
      <section className={`rounded-3xl border p-6 ${tone}`}>
        <Icon className={`h-8 w-8 ${state === 'returned' ? 'text-henna' : 'text-saffron'}`} aria-hidden="true" />
        <h2 className="mt-4 font-display text-2xl text-ink">{t(`${state}.title`)}</h2>
        <p className="mt-2 leading-relaxed text-ink-soft">{t(`${state}.body`)}</p>
        {state === 'returned' && me?.profile?.review_note && (
          <p className="mt-3 rounded-2xl bg-surface px-4 py-3 text-ink">{me.profile.review_note}</p>
        )}
        <Link
          href={state === 'approved' ? '/app/discover' : '/app/profile'}
          className="mt-6 inline-flex min-h-12 items-center rounded-full bg-ink px-6 text-[0.95rem] font-medium text-plaster hover:bg-[#0c2622]"
        >
          {state === 'approved' ? t('approved.discover') : t(`${state}.cta`)}
        </Link>
      </section>
      <MarriageStats />
      <p className="flex items-start gap-3 rounded-2xl border border-dashed border-mist px-5 py-4 text-sm text-ink-soft">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-saffron" aria-hidden="true" />
        {t('next')}
      </p>
    </div>
  );
}
