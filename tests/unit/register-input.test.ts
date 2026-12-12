import { describe, expect, test } from 'vitest';
import { RegisterInput, registerError } from '@/lib/auth/register-input';

const base = { email: 'a@b.ma', password: '1234567890', cityId: '7c9e6679-7425-40de-944b-e07fc1f90ae7' };

describe('inscripción: aceptar condiciones', () => {
  test('sin la casilla marcada no se acepta', () => {
    const r = RegisterInput.safeParse({ ...base, terms: null });
    expect(r.success).toBe(false);
    if (!r.success) expect(registerError(r.error)).toBe('terms');
  });
  test('con la casilla marcada se acepta', () => {
    expect(RegisterInput.safeParse({ ...base, terms: 'on' }).success).toBe(true);
  });
  test('los otros errores siguen igual', () => {
    const r = RegisterInput.safeParse({ ...base, password: 'corta', terms: 'on' });
    expect(!r.success && registerError(r.error)).toBe('weakPassword');
    const c = RegisterInput.safeParse({ ...base, cityId: '', terms: 'on' });
    expect(!c.success && registerError(c.error)).toBe('cityRequired');
  });
});
