import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { LangSwitch } from './LangSwitch';

type Section = { h: string; p: string[] };

/** A plain, readable page for the privacy policy or the terms of use. Open to everyone. */
export async function LegalPage({ page }: { page: 'privacy' | 'terms' }) {
  const t = await getTranslations('legal');
  const sections = t.raw(`${page}.sections`) as Section[];
  const other = page === 'privacy' ? 'terms' : 'privacy';
  return (
    <div className="min-h-dvh bg-plaster">
      <header className="flex items-center justify-between bg-ink px-5 py-4 sm:px-8">
        <Link href="/" className="font-display text-2xl text-plaster">Zawaj</Link>
        <LangSwitch tone="dark" />
      </header>
      <main className="mx-auto max-w-2xl px-5 pb-16 pt-8 sm:px-8">
        <Link href="/" className="inline-flex min-h-11 items-center text-sm text-ink-soft underline decoration-saffron decoration-2 underline-offset-4">
          {t('back')}
        </Link>
        <h1 className="mt-4 font-display text-3xl leading-tight text-ink md:text-4xl">{t(`${page}.title`)}</h1>
        <p className="mt-2 text-sm text-ink-soft">{t('updated')}</p>
        <p className="mt-6 text-base leading-relaxed text-ink">{t(`${page}.intro`)}</p>
        {sections.map((s, i) => (
          <section key={i} className="mt-8">
            <h2 className="font-display text-xl text-ink">{s.h}</h2>
            {s.p.map((line, j) => (
              <p key={j} className="mt-2 text-base leading-relaxed text-ink-soft">{line}</p>
            ))}
          </section>
        ))}
        <p className="mt-12 border-t border-mist pt-6 text-sm">
          <Link href={`/${other}`} className="text-ink underline decoration-saffron decoration-2 underline-offset-4">
            {t(`${other}Link`)}
          </Link>
        </p>
      </main>
    </div>
  );
}

/** Small links to both pages, for the foot of a screen. */
export async function LegalLinks({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  const t = await getTranslations('legal');
  const color = tone === 'dark' ? 'text-plaster/80 hover:text-plaster' : 'text-ink-soft hover:text-ink';
  return (
    <nav className={`flex justify-center gap-5 text-sm ${color}`}>
      <Link href="/privacy" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{t('privacyLink')}</Link>
      <Link href="/terms" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{t('termsLink')}</Link>
    </nav>
  );
}
