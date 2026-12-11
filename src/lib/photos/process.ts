import 'server-only';
import sharp from 'sharp';

export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
const MAX_SIDE = 1600;
const ALLOWED = new Set(['jpeg', 'png', 'webp']);

export class PhotoError extends Error {
  constructor(public code: 'format' | 'size') {
    super(code);
  }
}

/**
 * Checks the real file type, applies the camera rotation, shrinks it to 1600 px at most
 * and re-encodes it as WebP. sharp drops all metadata (EXIF, GPS) unless asked to keep it.
 */
export async function processUpload(input: Buffer): Promise<{ data: Buffer; width: number; height: number }> {
  if (input.byteLength > MAX_UPLOAD_BYTES) throw new PhotoError('size');
  let format: string | undefined;
  try {
    format = (await sharp(input).metadata()).format;
  } catch {
    throw new PhotoError('format');
  }
  if (!format || !ALLOWED.has(format)) throw new PhotoError('format');
  const { data, info } = await sharp(input)
    .rotate()
    .resize(MAX_SIDE, MAX_SIDE, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
