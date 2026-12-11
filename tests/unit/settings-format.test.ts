import { describe, expect, test } from 'vitest';
import { createTranslator } from 'next-intl';
import fr from '@/messages/fr.json';
import ar from '@/messages/ar.json';
import en from '@/messages/en.json';
import { ruleParams, waitParts } from '@/lib/settings/format';
import { DEFAULT_SETTINGS } from '@/lib/settings/limits';

describe('waitParts', () => {
  test('whole days from 48 hours, hours otherwise', () => {
    expect(waitParts(48)).toEqual({ unit: 'days', n: 2 });
    expect(waitParts(72)).toEqual({ unit: 'days', n: 3 });
    expect(waitParts(24)).toEqual({ unit: 'hours', n: 24 });
    expect(waitParts(36)).toEqual({ unit: 'hours', n: 36 });
    expect(waitParts(0)).toEqual({ unit: 'hours', n: 0 });
  });
});

const KEYS = [
  'member.member.declinedHint',
  'member.member.errors.wait',
  'member.member.errors.too_many_pending',
  'member.member.errors.ended_wait',
  'member.member.endedWaitHint',
  'member.chat.endConfirm',
] as const;

describe('rule texts follow the settings', () => {
  const custom = { ...DEFAULT_SETTINGS, declined_wait_days: 12, max_pending: 7, end_wait_hours: 72 };
  for (const [locale, messages] of [['fr', fr], ['ar', ar], ['en', en]] as const) {
    test(`${locale}: every rule text carries the current numbers`, () => {
      const t = createTranslator({ locale, messages });
      const p = ruleParams(custom);
      for (const key of KEYS) {
        const text = t(key as never, p as never);
        expect(text).not.toMatch(/\b30\b|\b24\b|\{/);
      }
      expect(t('member.member.declinedHint' as never, p as never)).toContain('12');
      expect(t('member.member.errors.too_many_pending' as never, p as never)).toContain('7');
      expect(t('member.member.endedWaitHint' as never, p as never)).toContain('3');
    });
    test(`${locale}: zero days reads as "now", not "0 days"`, () => {
      const t = createTranslator({ locale, messages });
      const text = t('member.member.declinedHint' as never, ruleParams({ ...DEFAULT_SETTINGS, declined_wait_days: 0 }) as never);
      expect(text).not.toMatch(/\b0\b/);
    });
  }
});
