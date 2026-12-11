import { describe, expect, test } from 'vitest';
import sharp from 'sharp';
import { PhotoError, processUpload } from '@/lib/photos/process';
import { embedWatermark, readWatermark, viewerCode } from '@/lib/photos/watermark';

const jpeg = (w: number, h: number) =>
  sharp({ create: { width: w, height: h, channels: 3, background: { r: 200, g: 120, b: 60 } } })
    .jpeg()
    .withMetadata({ exif: { IFD0: { Artist: 'someone' } } })
    .toBuffer();

const errorCode = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => (e instanceof PhotoError ? e.code : 'other'));

describe('processUpload', () => {
  test('rejects non-image', async () => {
    expect(await errorCode(processUpload(Buffer.from('MZ\x90\x00 this is not an image')))).toBe('format');
  });
  test('rejects svg', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>');
    expect(await errorCode(processUpload(svg))).toBe('format');
  });
  test('rejects oversize', async () => {
    expect(await errorCode(processUpload(Buffer.alloc(13 * 1024 * 1024, 1)))).toBe('size');
  });
  test('rejects a small file that decodes to a huge picture', async () => {
    const bomb = await sharp({ create: { width: 9000, height: 9000, channels: 3, background: '#000' } }).png({ compressionLevel: 9 }).toBuffer();
    expect(bomb.byteLength).toBeLessThan(4 * 1024 * 1024);
    expect(await errorCode(processUpload(bomb))).toBe('size');
  });

  test('resizes and strips metadata', async () => {
    const input = await jpeg(3000, 2000);
    expect((await sharp(input).metadata()).exif).toBeDefined();
    const out = await processUpload(input);
    const meta = await sharp(out.data).metadata();
    expect(meta.format).toBe('webp');
    expect([meta.width, meta.height]).toEqual([1600, 1067]);
    expect(meta.exif).toBeUndefined();
    expect([out.width, out.height]).toEqual([1600, 1067]);
  });
  test('keeps small images at their size', async () => {
    const out = await processUpload(await jpeg(800, 600));
    expect([out.width, out.height]).toEqual([800, 600]);
  });
});

describe('watermark', () => {
  test('round-trip', async () => {
    const { data } = await processUpload(await jpeg(1200, 900));
    expect(await readWatermark(await embedWatermark(data, 'a1b2c3d4'))).toBe('a1b2c3d4');
  });
  test('no watermark reads null', async () => {
    const { data } = await processUpload(await jpeg(400, 300));
    expect(await readWatermark(data)).toBeNull();
  });
  test('viewerCode is stable and 8 hex', () => {
    const c = viewerCode('3f1c2c55-1111-4444-8888-000000000000');
    expect(c).toMatch(/^[0-9a-f]{8}$/);
    expect(viewerCode('3f1c2c55-1111-4444-8888-000000000000')).toBe(c);
    expect(viewerCode('other')).not.toBe(c);
  });
});
