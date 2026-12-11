import { describe, expect, test } from 'vitest';
import { cleanName, isValidName } from '@/lib/auth/names';

describe('names', () => {
  test('trims and collapses spaces like the database', () => {
    expect(cleanName("  Ben  Ali-O'Hara ")).toBe("Ben Ali-O'Hara");
    expect(cleanName('   ')).toBe('');
  });
  test('valid between 2 and 40 characters, any script', () => {
    expect(isValidName('فاطمة')).toBe(true);
    expect(isValidName(' A ')).toBe(false);
    expect(isValidName('   ')).toBe(false);
    expect(isValidName('x'.repeat(40))).toBe(true);
    expect(isValidName('x'.repeat(41))).toBe(false);
  });
});
