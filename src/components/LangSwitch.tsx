'use client';
import { useLocale } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { locales, type Locale } from '@/i18n/config';

const LABEL: Record<Locale, string> = { ar: 'العربية', fr: 'Français', en: 'English' };

export function LangSwitch({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  const current = useLocale();
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 text-sm">
      {locales.map((l) => (
        <Link
          key={l}
          href={pathname}
          locale={l}
          lang={l}
          aria-current={l === current ? 'true' : undefined}
          className={
            tone === 'dark'
              ? 'rounded-full px-3 py-1.5 text-plaster/70 transition-colors hover:text-plaster aria-[current]:bg-plaster aria-[current]:text-ink'
              : 'rounded-full px-3 py-1.5 text-ink-soft transition-colors hover:text-ink aria-[current]:bg-ink aria-[current]:text-plaster'
          }
        >
          {LABEL[l]}
        </Link>
      ))}
    </nav>
  );
}
