import { describe, expect, it } from 'vitest';
import { watermarkLabel } from '@/lib/photos/label';

describe('watermarkLabel', () => {
  it('shows the viewer name and code', () => {
    expect(watermarkLabel('Test Deux', 'a1b2c3d4')).toBe('Test Deux · a1b2c3d4');
  });
  it('falls back to the code alone without a name', () => {
    expect(watermarkLabel(null, 'a1b2c3d4')).toBe('a1b2c3d4');
    expect(watermarkLabel('   ', 'a1b2c3d4')).toBe('a1b2c3d4');
  });
  it('trims and shortens long names so the mark stays readable', () => {
    expect(watermarkLabel('  ' + 'x'.repeat(40) + '  ', 'a1b2c3d4')).toBe('x'.repeat(24) + ' · a1b2c3d4');
  });
  it('keeps Arabic names whole', () => {
    expect(watermarkLabel('سارة', 'a1b2c3d4')).toBe('سارة · a1b2c3d4');
  });
});
