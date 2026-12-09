import { getTranslations } from 'next-intl/server';
import { LangSwitch } from './LangSwitch';
import { Star } from './Star';

/** Shell for every entry screen: the form sits inside a riad doorway. */
export async function Doorway({ title, lead, children }: { title: string; lead?: string; children: React.ReactNode }) {
  const t = await getTranslations('app');
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-5 py-4 sm:px-8">
        <span className="font-display text-2xl text-ink">{t('name')}</span>
        <LangSwitch />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pb-12 pt-6 sm:items-center">
        <section className="doorway-in arch relative w-full max-w-[27rem] border-[7px] border-ink bg-surface px-7 pb-8 pt-24 shadow-[0_30px_60px_-30px_rgba(18,53,47,0.55)] sm:px-10">
          <div>
            <Star className="absolute left-1/2 top-9 h-10 w-10 -translate-x-1/2 text-saffron" />
            <h1 className="text-center font-display text-[2rem] leading-tight text-ink">{title}</h1>
            {lead && <p className="mx-auto mt-3 max-w-[22rem] text-center text-[0.95rem] leading-relaxed text-ink-soft">{lead}</p>}
            <div className="mt-8">{children}</div>
          </div>
        </section>
      </main>
    </div>
  );
}
