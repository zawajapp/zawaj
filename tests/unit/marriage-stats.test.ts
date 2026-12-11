import { describe, expect, test } from 'vitest';
import { formatStats } from '@/lib/marriages/stats';

const row = (name: string, n: number) => ({ city_id: name, name_ar: `ع${name}`, name_fr: name, name_en: `${name}-en`, n });

describe('formatStats', () => {
  test('total and cities by count, in the current language, without empty cities', () => {
    expect(formatStats([row('Nador', 2), row('Al Hoceima', 5), row('Rabat', 0)], 'fr')).toEqual({
      total: 7,
      cities: [{ name: 'Al Hoceima', n: 5 }, { name: 'Nador', n: 2 }],
    });
    expect(formatStats([row('Nador', 1)], 'en')?.cities[0].name).toBe('Nador-en');
  });
  test('nothing when there are no marriages', () => {
    expect(formatStats([], 'fr')).toBeNull();
    expect(formatStats([row('Nador', 0)], 'ar')).toBeNull();
  });
});
