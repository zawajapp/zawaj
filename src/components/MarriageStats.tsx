import { getLocale, getTranslations } from 'next-intl/server';
import { HeartHandshake } from 'lucide-react';
import { formatStats, type StatRow } from '@/lib/marriages/stats';
import { createServerClient } from '@/lib/supabase/server';

/** Marriages achieved, per city only: no names, no dates. Shows nothing until the first one. */
export async function MarriageStats({ className = '' }: { className?: string }) {
  const supabase = await createServerClient();
  const { data } = await supabase.rpc('marriage_stats');
  const stats = formatStats((data ?? []) as StatRow[], await getLocale());
  if (!stats) return null;
  const t = await getTranslations('marriages');
  return (
    <section className={`flex items-start gap-3 rounded-2xl border border-saffron/40 bg-saffron/10 px-4 py-3 ${className}`}>
      <HeartHandshake className="mt-0.5 h-5 w-5 shrink-0 text-saffron" aria-hidden="true" />
      <div>
        <p className="font-medium text-ink">{t('title', { count: stats.total })}</p>
        <p className="text-sm text-ink-soft">{stats.cities.map((c) => `${c.name} ${c.n}`).join(' · ')}</p>
      </div>
    </section>
  );
}
