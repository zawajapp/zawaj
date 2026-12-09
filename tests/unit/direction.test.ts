import { test, expect } from 'vitest';
import { getDirection, locales } from '@/i18n/config';

test('ar es rtl, fr y en ltr', () => {
  expect(getDirection('ar')).toBe('rtl');
  expect(getDirection('fr')).toBe('ltr');
  expect(getDirection('en')).toBe('ltr');
  expect(locales).toEqual(['ar', 'fr', 'en']);
});
