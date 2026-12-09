import { describe, expect, test } from 'vitest';
import { resolveRoute, type Session } from '@/lib/auth/routing';

const s = (role: Session['role'], status: Session['status'] = 'active', aal: Session['aal'] = 'aal1'): Session => ({ role, status, aal });
const anon: Session = { role: null, status: null, aal: 'aal1' };

describe('resolveRoute', () => {
  test.each<[string, Session, string | null]>([
    // sin sesión
    ['/app', anon, '/login'],
    ['/admin', anon, '/login'],
    ['/activate', anon, '/login'],
    ['/login', anon, null],
    ['/register', anon, null],
    // prefijo de idioma
    ['/ar/admin', s('user'), '/app'],
    ['/fr/app', anon, '/login'],
    // usuarios
    ['/admin', s('user'), '/app'],
    ['/admin/staff', s('user'), '/app'],
    ['/app', s('user', 'pending'), '/activate'],
    ['/activate', s('user', 'active'), '/app'],
    ['/activate', s('user', 'pending'), null],
    ['/app', s('user', 'deactivated'), '/login?blocked=1'],
    ['/app', s('user', 'active'), null],
    ['/login', s('user', 'active'), '/app'],
    // staff
    ['/app', s('coadmin', 'active', 'aal2'), '/admin'],
    ['/activate', s('admin', 'active', 'aal2'), '/admin'],
    ['/admin', s('admin', 'active', 'aal1'), '/admin/mfa'],
    ['/admin/staff', s('super_admin', 'active', 'aal1'), '/admin/mfa'],
    ['/admin/mfa', s('coadmin', 'active', 'aal1'), null],
    ['/admin/mfa', s('coadmin', 'active', 'aal2'), '/admin'],
    ['/admin', s('coadmin', 'active', 'aal2'), null],
    ['/login', s('admin', 'active', 'aal2'), '/admin'],
    ['/admin', s('coadmin', 'deactivated', 'aal2'), '/login?blocked=1'],
    // una cuenta desactivada no entra en bucle de redirecciones
    ['/login', s('user', 'deactivated'), null],
    ['/login', s('coadmin', 'deactivated', 'aal2'), null],
    // nueva contraseña (enlace de invitación o recuperación)
    ['/new-password', anon, '/login'],
    ['/new-password', s('coadmin', 'active', 'aal1'), null],
    ['/new-password', s('user', 'pending'), null],
  ])('%s → %s', (path, session, expected) => {
    expect(resolveRoute(path, session)).toBe(expected);
  });
});
