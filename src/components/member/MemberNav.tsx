'use client';
import { Compass, HeartHandshake, Home, MessageCircle, Settings, UserRound, type LucideIcon } from 'lucide-react';
import { Link, usePathname } from '@/i18n/navigation';

type Item = { href: string; label: string; icon: LucideIcon; soon?: boolean; badge?: number; sideOnly?: boolean };
export type MemberNavLabels = { home: string; profile: string; discover: string; requests: string; messages: string; settings: string; soon: string };

const items = (l: MemberNavLabels, pending: number, unread: number): Item[] => [
  { href: '/app', label: l.home, icon: Home },
  { href: '/app/discover', label: l.discover, icon: Compass },
  { href: '/app/requests', label: l.requests, icon: HeartHandshake, badge: pending },
  { href: '/app/messages', label: l.messages, icon: MessageCircle, badge: unread },
  { href: '/app/profile', label: l.profile, icon: UserRound },
  { href: '/app/settings', label: l.settings, icon: Settings, sideOnly: true },
];

const isActive = (path: string, href: string) => (href === '/app' ? path === '/app' : path.startsWith(href));

/** Bottom bar on phones, side list on larger screens. "Soon" entries are shown but can't be opened. */
export function MemberNav({ labels, variant, pending = 0, unread = 0 }: { labels: MemberNavLabels; variant: 'bottom' | 'side'; pending?: number; unread?: number }) {
  const path = usePathname();
  if (variant === 'bottom') {
    return (
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-mist bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <ul className="grid grid-cols-5">
          {items(labels, pending, unread).filter((i) => !i.sideOnly).map(({ href, label, icon: Icon, soon, badge }) => (
            <li key={href}>
              {soon ? (
                <span aria-disabled="true" className="flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-ink-soft/45">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span className="text-[0.68rem] leading-none">{label}</span>
                  <span className="text-[0.6rem] leading-none text-saffron">{labels.soon}</span>
                </span>
              ) : (
                <Link
                  href={href}
                  aria-current={isActive(path, href) ? 'page' : undefined}
                  className="relative flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-ink-soft transition-colors aria-[current=page]:text-ink"
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {!!badge && (
                    <span className="absolute top-2 min-w-5 rounded-full bg-henna px-1.5 text-center text-[0.65rem] font-semibold leading-5 text-white ltr:left-1/2 ltr:ml-1.5 rtl:right-1/2 rtl:mr-1.5">{badge}</span>
                  )}
                  <span className="text-[0.68rem] leading-none">{label}</span>
                  <span className="h-1 w-5 rounded-full bg-transparent [[aria-current=page]_&]:bg-saffron" aria-hidden="true" />
                </Link>
              )}
            </li>
          ))}
        </ul>
      </nav>
    );
  }
  return (
    <nav>
      <ul className="space-y-1">
        {items(labels, pending, unread).map(({ href, label, icon: Icon, soon, badge }) => (
          <li key={href}>
            {soon ? (
              <span aria-disabled="true" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.95rem] text-plaster/35">
                <Icon className="h-5 w-5" aria-hidden="true" />
                {label}
                <span className="ms-auto rounded-full bg-white/10 px-2 py-0.5 text-[0.7rem] text-saffron/80">{labels.soon}</span>
              </span>
            ) : (
              <Link
                href={href}
                aria-current={isActive(path, href) ? 'page' : undefined}
                className="group flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.95rem] text-plaster/75 transition-colors hover:bg-white/5 hover:text-plaster aria-[current=page]:bg-plaster aria-[current=page]:text-ink"
              >
                <Icon className="h-5 w-5 group-aria-[current=page]:text-saffron" aria-hidden="true" />
                {label}
                {!!badge && <span className="ms-auto min-w-6 rounded-full bg-saffron px-2 py-0.5 text-center text-xs font-semibold text-ink">{badge}</span>}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
