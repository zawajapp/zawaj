import { describe, expect, test } from 'vitest';
import { otherSex, toneClass } from '@/lib/profile/tone';

describe('tone', () => {
  test('women are rose, men are blue, unknown stays neutral', () => {
    expect(toneClass('female')).toBe('tone-female');
    expect(toneClass('male')).toBe('tone-male');
    expect(toneClass(null)).toBe('');
  });
  test('the people a member sees are of the other sex', () => {
    expect(otherSex('female')).toBe('male');
    expect(otherSex('male')).toBe('female');
    expect(otherSex(null)).toBeNull();
  });
});
