'use client';
import { Link, usePathname } from '@/i18n/navigation';

export function PanelNav({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:px-3 lg:pb-8">
      {items.map((item) => {
        const active = item.href === '/admin' ? path === '/admin' : path.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className="whitespace-nowrap rounded-xl px-4 py-2.5 text-[0.95rem] text-plaster/75 transition-colors hover:bg-white/5 hover:text-plaster aria-[current=page]:bg-plaster aria-[current=page]:text-ink"
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
