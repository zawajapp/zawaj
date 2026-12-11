import 'server-only';
import sharp from 'sharp';

export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
const MAX_SIDE = 1600;
const ALLOWED = new Set(['jpeg', 'png', 'webp']);
// A small file can decode into a gigantic picture; refuse anything above 40 megapixels.
const MAX_PIXELS = 40_000_000;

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
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    meta = await sharp(input).metadata();
  } catch {
    throw new PhotoError('format');
  }
  if (!meta.format || !ALLOWED.has(meta.format)) throw new PhotoError('format');
  if ((meta.width ?? 0) * (meta.height ?? 0) > MAX_PIXELS) throw new PhotoError('size');
  const { data, info } = await sharp(input, { limitInputPixels: MAX_PIXELS })
    .rotate()
    .resize(MAX_SIDE, MAX_SIDE, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
