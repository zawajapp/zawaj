import { describe, expect, test } from 'vitest';
import { safeNext } from '@/lib/auth/safe-next';
import { signUpErrorToState } from '@/lib/auth/signup-errors';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// Next needs the matcher as a literal in proxy.ts, so read it from the source.
const proxySource = readFileSync(path.resolve(__dirname, '../../src/proxy.ts'), 'utf8');
const matcher = JSON.parse(`"${proxySource.match(/matcher: '([^']+)'/)![1]}"`) as string;

describe('safeNext (sin redirecciones abiertas)', () => {
  test.each([
    ['/fr/new-password', '/fr/new-password'],
    ['/ar/activate?x=1', '/ar/activate?x=1'],
    ['//evil.com', '/'],
    ['/\\evil.com', '/'],
    ['/\\/evil.com', '/'],
    ['https://evil.com', '/'],
    ['javascript:alert(1)', '/'],
    ['', '/'],
  ])('%s → %s', (input, expected) => {
    expect(safeNext(input, 'https://app.example')).toBe(expected);
  });
});

describe('errores de registro', () => {
  test('un email expulsado se trata igual que un registro correcto (no revela nada)', () => {
    expect(signUpErrorToState('Database error saving new user')).toEqual({ done: true });
  });
  test('contraseña débil', () => {
    expect(signUpErrorToState('Password should be at least 10 characters')).toEqual({ error: 'weakPassword' });
  });
  test('otro error', () => {
    expect(signUpErrorToState('network down')).toEqual({ error: 'generic' });
  });
});

describe('el proxy no intercepta los enlaces de los emails', () => {
  const re = new RegExp(`^${matcher}$`);
  test('/auth/confirm queda fuera', () => {
    expect(re.test('/auth/confirm')).toBe(false);
  });
  test('/api queda fuera', () => {
    expect(re.test('/api/cron/purge')).toBe(false);
  });
  test('las páginas sí pasan por el proxy', () => {
    expect(re.test('/fr/login')).toBe(true);
  });
});
