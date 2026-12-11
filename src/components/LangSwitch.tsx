'use client';
import { useLocale } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { locales, type Locale } from '@/i18n/config';

const LABEL: Record<Locale, string> = { ar: 'العربية', fr: 'Français', en: 'English' };
const SHORT: Record<Locale, string> = { ar: 'عربي', fr: 'FR', en: 'EN' };

export function LangSwitch({ tone = 'light', compact = false }: { tone?: 'light' | 'dark'; compact?: boolean }) {
  const current = useLocale();
  const pathname = usePathname();
  return (
    <nav className={compact ? 'flex gap-0.5 rounded-full bg-black/5 p-1 text-xs font-medium' : 'flex gap-1 text-sm'} aria-label="Language">
      {locales.map((l) => (
        <Link
          key={l}
          href={pathname}
          locale={l}
          lang={l}
          aria-current={l === current ? 'true' : undefined}
          title={LABEL[l]}
          className={compact ? 'rounded-full px-2.5 py-1.5 text-ink-soft transition-colors hover:text-ink aria-[current]:bg-ink aria-[current]:text-plaster' : 
            tone === 'dark'
              ? 'rounded-full px-3 py-1.5 text-plaster/70 transition-colors hover:text-plaster aria-[current]:bg-plaster aria-[current]:text-ink'
              : 'rounded-full px-3 py-1.5 text-ink-soft transition-colors hover:text-ink aria-[current]:bg-ink aria-[current]:text-plaster'
          }
        >
          {compact ? SHORT[l] : LABEL[l]}
        </Link>
      ))}
    </nav>
  );
}
