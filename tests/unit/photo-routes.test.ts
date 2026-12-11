import { describe, expect, test } from 'vitest';
import { PhotoError } from '@/lib/photos/process';
import { parseUploadError } from '@/lib/photos/errors';

describe('parseUploadError', () => {
  test('maps photo errors and database limits', () => {
    expect(parseUploadError(new PhotoError('format'))).toBe('format');
    expect(parseUploadError(new PhotoError('size'))).toBe('size');
    expect(parseUploadError({ message: 'too_many_photos' })).toBe('too_many');
    expect(parseUploadError(new Error('boom'))).toBe('generic');
  });
});
