import { describe, expect, test } from 'vitest';
import { parseDeleteError } from '@/lib/profile/delete-errors';

describe('parseDeleteError', () => {
  test('wrong password is its own case, anything else is generic', () => {
    expect(parseDeleteError('Invalid login credentials')).toBe('wrong_password');
    expect(parseDeleteError('network down')).toBe('generic');
  });
});
