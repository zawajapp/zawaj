import { getLocale, getTranslations } from 'next-intl/server';
import { LangSwitch } from './LangSwitch';
import { LegalLinks } from './LegalPage';
import { Logo } from './Logo';

/** A zellige lattice of eight-pointed stars; it draws itself once when the page opens. */
function Zellige() {
  const stars = [];
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 7; col++) {
      const cx = col * 120 + (row % 2 ? 60 : 0);
      const cy = row * 104;
      stars.push(
        <g key={`${row}-${col}`} transform={`translate(${cx} ${cy})`}>
          <rect x="-26" y="-26" width="52" height="52" />
          <rect x="-26" y="-26" width="52" height="52" transform="rotate(45)" />
        </g>,
      );
    }
  }
  return (
    <svg className="zellige" viewBox="-60 -60 840 740" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      {stars}
    </svg>
  );
}

/**
 * Shell for every entry screen: a lit riad doorway in a Moroccan night.
 * One orchestrated arrival: the lattice draws, the doors part, the form rises.
 */
export async function Doorway({ title, lead, children }: { title: string; lead?: string; children: React.ReactNode }) {
  const t = await getTranslations('app');
  const locale = await getLocale();
  return (
    <div className="night relative isolate flex min-h-dvh flex-col overflow-hidden">
      <div className="aurora" aria-hidden="true">
        <span className="aurora-a" />
        <span className="aurora-b" />
        <span className="aurora-c" />
      </div>
      <Zellige />

      <header className="relative z-10 flex items-center justify-between px-5 py-4 sm:px-8">
        <span className="font-display text-2xl text-plaster">{t('name')}</span>
        <LangSwitch tone="dark" />
      </header>

      <main className="relative z-10 flex flex-1 items-start justify-center px-4 pb-14 pt-4 sm:items-center sm:pt-6">
        <div className="portal relative w-full max-w-[27rem]">
          <div className="portal-glow" aria-hidden="true" />
          <section className="arch relative overflow-hidden border-[3px] border-saffron/80 bg-surface shadow-[0_0_70px_8px_rgba(217,162,58,0.35)] px-7 pb-8 pt-14 sm:px-10">
            <div className="doors" aria-hidden="true">
              <span className="door door-start" />
              <span className="door door-end" />
            </div>
            <Logo locale={locale} />
            <div className="rise mt-6" style={{ ['--i' as string]: 0 }}>
              <h1 className="text-center font-display text-[2rem] leading-tight text-ink">{title}</h1>
              {lead && <p className="mx-auto mt-3 max-w-[22rem] text-center text-[0.95rem] leading-relaxed text-ink-soft">{lead}</p>}
            </div>
            <div className="rise mt-8" style={{ ['--i' as string]: 1 }}>
              {children}
            </div>
          </section>
        </div>
      </main>
      <footer className="relative z-10 pb-4">
        <LegalLinks tone="dark" />
      </footer>
    </div>
  );
}
