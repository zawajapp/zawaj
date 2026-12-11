import { PhotoError } from './process';

export type UploadError = 'format' | 'size' | 'too_many' | 'generic';

/** What the photo grid shows when an upload is refused. */
export function parseUploadError(e: unknown): UploadError {
  if (e instanceof PhotoError) return e.code;
  const message = typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : '';
  if (/too_many_photos/.test(message)) return 'too_many';
  return 'generic';
}
