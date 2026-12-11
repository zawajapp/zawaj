export type StatRow = { city_id: string; name_ar: string; name_fr: string; name_en: string; n: number };
export type Stats = { total: number; cities: { name: string; n: number }[] } | null;

/** Marriages per city in the current language, most first; null when there are none. */
export function formatStats(rows: StatRow[], locale: string): Stats {
  const cities = rows
    .filter((r) => Number(r.n) > 0)
    .map((r) => ({ name: locale === 'ar' ? r.name_ar : locale === 'en' ? r.name_en : r.name_fr, n: Number(r.n) }))
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  if (!cities.length) return null;
  return { total: cities.reduce((s, c) => s + c.n, 0), cities };
}
