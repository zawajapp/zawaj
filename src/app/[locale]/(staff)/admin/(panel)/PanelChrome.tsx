'use client';
import { useEffect, useState } from 'react';
import { BadgeCheck, Flag, History, KeyRound, Landmark, Menu, ShieldCheck, SlidersHorizontal, UserCog, Users, X, type LucideIcon } from 'lucide-react';
import { Link, usePathname } from '@/i18n/navigation';
import { LangSwitch } from '@/components/LangSwitch';
import { LogoMark } from '@/components/Logo';

export type NavGroup = {
  label: string;
  items: { href: string; label: string; icon: 'users' | 'review' | 'reports' | 'team' | 'centres' | 'permissions' | 'history' | 'security' | 'settings'; badge?: number }[];
};

const ICONS: Record<NavGroup['items'][number]['icon'], LucideIcon> = {
  users: Users,
  review: BadgeCheck,
  reports: Flag,
  team: UserCog,
  centres: Landmark,
  permissions: KeyRound,
  history: History,
  security: ShieldCheck,
  settings: SlidersHorizontal,
};

type Props = {
  groups: NavGroup[];
  role: string;
  scope: string;
  menuLabel: string;
  closeLabel: string;
  signOut: React.ReactNode;
  children: React.ReactNode;
};

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <LogoMark className="h-9 w-10" animate={false} />
      <span className="font-display text-2xl text-plaster">Zawaj</span>
    </div>
  );
}

function Nav({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav className="space-y-6">
      {groups.map((g) => (
        <div key={g.label}>
          <p className="px-3 pb-2 text-xs font-medium text-plaster/45">{g.label}</p>
          <ul className="space-y-1">
            {g.items.map((item) => {
              const Icon = ICONS[item.icon];
              const active = item.href === '/admin' ? path === '/admin' : path.startsWith(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className="group flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.95rem] text-plaster/75 transition-colors hover:bg-white/5 hover:text-plaster aria-[current=page]:bg-plaster aria-[current=page]:text-ink"
                  >
                    <Icon className="h-5 w-5 shrink-0 opacity-80 group-aria-[current=page]:text-saffron group-aria-[current=page]:opacity-100" aria-hidden="true" />
                    {item.label}
                    {!!item.badge && (
                      <span className="ms-auto min-w-6 rounded-full bg-saffron px-2 py-0.5 text-center text-xs font-semibold text-ink">{item.badge}</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Identity({ role, scope }: { role: string; scope: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
      <p className="text-sm font-medium text-plaster">{role}</p>
      <p className="text-xs text-plaster/60">{scope}</p>
    </div>
  );
}

/** Staff panel frame: sidebar on large screens, top bar + drawer on phones. Language switch always top right. */
export function PanelChrome({ groups, role, scope, menuLabel, closeLabel, signOut, children }: Props) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="min-h-dvh bg-plaster lg:grid lg:grid-cols-[17rem_1fr]">
      {/* Sidebar (large screens) */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 overflow-y-auto bg-ink px-4 py-6 lg:flex">
        <div className="px-2"><Brand /></div>
        <Identity role={role} scope={scope} />
        <Nav groups={groups} />
        <div className="mt-auto [&_button]:text-plaster/70 [&_button:hover]:text-plaster">{signOut}</div>
      </aside>

      <div className="flex min-w-0 flex-col">
        {/* Top bar: menu (phones) + language, always top right */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-mist/70 bg-plaster/90 px-4 backdrop-blur lg:px-10">
          <div className="flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label={menuLabel}
              aria-expanded={open}
              className="grid h-11 w-11 place-items-center rounded-xl text-ink hover:bg-ink/5"
            >
              <Menu className="h-6 w-6" aria-hidden="true" />
            </button>
            <LogoMark className="h-7 w-8" animate={false} />
            <span className="font-display text-xl text-ink">Zawaj</span>
          </div>
          <div className="hidden lg:block" />
          <LangSwitch compact />
        </header>
        <main className="flex-1 px-4 pb-16 pt-6 lg:px-10 lg:pt-10">{children}</main>
      </div>

      {/* Drawer (phones) */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={menuLabel}>
          <button type="button" aria-label={closeLabel} onClick={() => setOpen(false)} className="drawer-backdrop absolute inset-0 bg-ink/50" />
          <div className="drawer-panel absolute inset-y-0 start-0 flex w-[82%] max-w-xs flex-col gap-7 overflow-y-auto bg-ink px-4 py-5">
            <div className="flex items-center justify-between px-2">
              <Brand />
              <button type="button" onClick={() => setOpen(false)} aria-label={closeLabel} className="grid h-11 w-11 place-items-center rounded-xl text-plaster hover:bg-white/10">
                <X className="h-6 w-6" aria-hidden="true" />
              </button>
            </div>
            <Identity role={role} scope={scope} />
            <Nav groups={groups} onNavigate={() => setOpen(false)} />
            <div className="mt-auto [&_button]:text-plaster/70">{signOut}</div>
          </div>
        </div>
      )}
    </div>
  );
}
