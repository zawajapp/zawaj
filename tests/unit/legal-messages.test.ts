import { describe, expect, test } from 'vitest';
import ar from '@/messages/ar.json';
import en from '@/messages/en.json';
import fr from '@/messages/fr.json';

type Section = { h: string; p: string[] };
const all = { ar, en, fr } as Record<string, { legal: Record<'privacy' | 'terms', { title: string; sections: Section[] }> }>;

describe('páginas legales en los tres idiomas', () => {
  test.each(['privacy', 'terms'] as const)('%s tiene las mismas secciones en ar, en, fr', (page) => {
    const counts = Object.values(all).map((m) => m.legal[page].sections.map((s) => s.p.length));
    expect(counts[0].length).toBeGreaterThan(3);
    expect(counts[1]).toEqual(counts[0]);
    expect(counts[2]).toEqual(counts[0]);
  });
});
