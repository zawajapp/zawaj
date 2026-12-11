import { describe, expect, test } from 'vitest';
import { marriageFail } from '@/lib/admin/marriage-errors';

describe('marriage errors', () => {
  test('known codes', () => {
    expect(marriageFail('not_partner')).toEqual({ ok: false, error: 'not_partner' });
    expect(marriageFail('already_married')).toEqual({ ok: false, error: 'already_married' });
    expect(marriageFail('not_married')).toEqual({ ok: false, error: 'not_married' });
    expect(marriageFail('forbidden')).toEqual({ ok: false, error: 'forbidden' });
    expect(marriageFail('permission denied (42501)')).toEqual({ ok: false, error: 'forbidden' });
    expect(marriageFail('boom')).toEqual({ ok: false, error: 'generic' });
  });
});
