import { describe, expect, test } from 'vitest';
import { createTranslator } from 'next-intl';
import fr from '@/messages/fr.json';
import ar from '@/messages/ar.json';
import en from '@/messages/en.json';
import { settingChange } from '@/lib/admin/audit-detail';

describe('settingChange', () => {
  test('a setting change reads as which setting, from and to', () => {
    expect(settingChange('set_setting', { key: 'max_pending', from: 5, to: 2 })).toEqual({ key: 'max_pending', from: 5, to: 2 });
  });
  test('anything else, or broken details, gives nothing', () => {
    expect(settingChange('ban_account', { key: 'max_pending', from: 5, to: 2 })).toBeNull();
    expect(settingChange('set_setting', { key: 'photos', from: 5, to: 2 })).toBeNull();
    expect(settingChange('set_setting', null)).toBeNull();
  });
});

describe('too_many_pending speaks about the limit, not the member own count', () => {
  for (const [locale, messages] of [['fr', fr], ['ar', ar], ['en', en]] as const) {
    test(locale, () => {
      const t = createTranslator({ locale, messages });
      const text = t('member.member.errors.too_many_pending' as never, { count: 2 } as never) as string;
      const wrong = { fr: /Vous avez déjà/, en: /You already have/, ar: /^لديك/ }[locale];
      expect(text).not.toMatch(wrong);
    });
  }
});
