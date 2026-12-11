import { describe, expect, test } from 'vitest';
import { settingFail } from '@/lib/settings/errors';

describe('settingFail', () => {
  test('known codes', () => {
    expect(settingFail('out_of_range')).toEqual({ ok: false, error: 'out_of_range' });
    expect(settingFail('forbidden')).toEqual({ ok: false, error: 'forbidden' });
    expect(settingFail('permission denied 42501')).toEqual({ ok: false, error: 'forbidden' });
    expect(settingFail('unknown_setting')).toEqual({ ok: false, error: 'generic' });
  });
});
