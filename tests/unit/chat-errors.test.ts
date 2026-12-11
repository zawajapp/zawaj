import { describe, expect, test } from 'vitest';
import { chatFail, introFail } from '@/lib/intros/errors';

describe('error codes', () => {
  test('requests know about getting to know someone and inactivity', () => {
    expect(introFail('you_dating')).toEqual({ ok: false, error: 'you_dating' });
    expect(introFail('dating')).toEqual({ ok: false, error: 'dating' });
    expect(introFail('unavailable')).toEqual({ ok: false, error: 'unavailable' });
    expect(introFail('ended_wait')).toEqual({ ok: false, error: 'ended_wait' });
    expect(introFail('wait')).toEqual({ ok: false, error: 'wait' });
    expect(introFail('not_found')).toEqual({ ok: false, error: 'forbidden' });
    expect(introFail('boom')).toEqual({ ok: false, error: 'generic' });
  });
  test('chats know about already dating', () => {
    expect(chatFail('already_dating')).toEqual({ ok: false, error: 'already_dating' });
    expect(chatFail('closed')).toEqual({ ok: false, error: 'closed' });
    expect(chatFail('permission denied 42501')).toEqual({ ok: false, error: 'forbidden' });
  });
});
