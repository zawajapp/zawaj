import { describe, expect, test } from 'vitest';
import { ProfileInput, ageFrom } from '@/lib/profile/schema';

const base = { displayName: 'Fatima', sex: 'female', birthDate: '1995-03-01' };
const ok = (v: Record<string, unknown>) => ProfileInput.safeParse({ ...base, ...v }).success;

describe('ProfileInput', () => {
  test('display name 2–30 trimmed', () => {
    expect(ProfileInput.parse({ ...base, displayName: '  Fati  ' }).displayName).toBe('Fati');
    expect(ok({ displayName: ' F ' })).toBe(false);
    expect(ok({ displayName: 'x'.repeat(31) })).toBe(false);
  });
  test('about max 500, job max 60', () => {
    expect(ok({ about: 'x'.repeat(500) })).toBe(true);
    expect(ok({ about: 'x'.repeat(501) })).toBe(false);
    expect(ok({ job: 'x'.repeat(61) })).toBe(false);
  });
  test('children 0–20', () => {
    expect(ok({ childrenCount: '2' })).toBe(true);
    expect(ok({ childrenCount: '21' })).toBe(false);
    expect(ok({ childrenCount: '-1' })).toBe(false);
  });
  test('birth date in the future rejected', () => {
    expect(ok({ birthDate: '2999-01-01' })).toBe(false);
    expect(ok({ birthDate: 'nope' })).toBe(false);
  });
  test('optional fields accept empty → null', () => {
    const p = ProfileInput.parse({ ...base, job: '', about: '  ', maritalPast: '', childrenCount: '', wantsChildren: '', willingToMove: '', practice: '' });
    expect([p.job, p.about, p.maritalPast, p.childrenCount, p.wantsChildren, p.willingToMove, p.practice]).toEqual([null, null, null, null, null, null, null]);
  });
  test('enums only accept known values', () => {
    expect(ok({ sex: 'other' })).toBe(false);
    expect(ok({ practice: 'very' })).toBe(false);
    expect(ok({ maritalPast: 'divorced', wantsChildren: 'maybe' })).toBe(true);
  });
  test('showRealName from checkbox', () => {
    expect(ProfileInput.parse({ ...base, showRealName: 'on' }).showRealName).toBe(true);
    expect(ProfileInput.parse(base).showRealName).toBe(false);
  });
});

describe('ageFrom', () => {
  test('counts full years', () => {
    expect(ageFrom('2000-12-12', new Date('2026-12-11'))).toBe(25);
    expect(ageFrom('2000-12-11', new Date('2026-12-11'))).toBe(26);
  });
});
