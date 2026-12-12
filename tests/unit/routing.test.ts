import { describe, expect, test } from 'vitest';
import { resolveRoute, type Session } from '@/lib/auth/routing';

const s = (role: Session['role'], status: Session['status'] = 'active', aal: Session['aal'] = 'aal1', mfaEnrolled = false): Session => ({ role, status, aal, mfaEnrolled });
const anon: Session = { role: null, status: null, aal: 'aal1', mfaEnrolled: false };

describe('resolveRoute', () => {
  test.each<[string, Session, string | null]>([
    // sin sesión
    ['/app', anon, '/login'],
    ['/admin', anon, '/login'],
    ['/activate', anon, '/login'],
    ['/login', anon, null],
    ['/register', anon, null],
    // páginas legales: abiertas para todos, con o sin sesión
    ['/fr/privacy', anon, null],
    ['/ar/terms', anon, null],
    ['/privacy', s('user', 'active'), null],
    ['/terms', s('user', 'pending'), null],
    ['/fr/terms', s('user', 'married'), null],
    ['/privacy', s('admin'), null],
    ['/fr/privacy', s('user', 'deactivated'), null],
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
    // casados: solo la pantalla de felicitación
    ['/fr/app', s('user', 'married'), '/married'],
    ['/app/messages', s('user', 'married'), '/married'],
    ['/fr/married', s('user', 'married'), null],
    ['/fr/login', s('user', 'married'), '/married'],
    ['/married', s('user', 'active'), '/app'],
    ['/married', anon, '/login'],
    ['/fr/new-password', s('user', 'married'), null],
    ['/login', s('user', 'active'), '/app'],
    // staff
    ['/app', s('coadmin', 'active', 'aal2'), '/admin'],
    ['/activate', s('admin', 'active', 'aal2'), '/admin'],
    // segundo factor opcional: sin activarlo se entra con la contraseña
    ['/admin', s('admin', 'active', 'aal1'), null],
    ['/admin/staff', s('super_admin', 'active', 'aal1'), null],
    ['/app', s('coadmin', 'active', 'aal1'), '/admin'],
    // quien lo activó tiene que usarlo
    ['/admin', s('admin', 'active', 'aal1', true), '/admin/mfa'],
    ['/admin/staff', s('super_admin', 'active', 'aal1', true), '/admin/mfa'],
    ['/admin', s('admin', 'active', 'aal2', true), null],
    // la página del segundo factor siempre está disponible para el staff (activarlo o usarlo)
    ['/admin/mfa', s('coadmin', 'active', 'aal1'), null],
    ['/admin/mfa', s('coadmin', 'active', 'aal2', true), null],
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

describe('provisional password', () => {
  const must = (role: Session['role'], extra: Partial<Session> = {}): Session =>
    ({ role, status: 'active', aal: 'aal1', mfaEnrolled: false, mustChangePassword: true, ...extra });
  test.each<[string, Session, string | null]>([
    ['/admin', must('coadmin'), '/new-password'],
    ['/admin/staff', must('admin'), '/new-password'],
    ['/fr/admin', must('coadmin'), '/new-password'],
    ['/admin/mfa', must('admin'), '/new-password'],
    ['/app', must('user'), '/new-password'],
    ['/new-password', must('coadmin'), null],
    ['/ar/new-password', must('admin'), null],
    // an expelled or deactivated account still goes to login first
    ['/admin', must('coadmin', { status: 'deactivated' }), '/login?blocked=1'],
    // once changed, normal routing
    ['/admin', { ...must('coadmin'), mustChangePassword: false }, null],
  ])('%s → %s', (path, session, expected) => {
    expect(resolveRoute(path, session)).toBe(expected);
  });
});
