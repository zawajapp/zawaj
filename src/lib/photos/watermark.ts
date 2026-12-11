import 'server-only';
import { createHash } from 'node:crypto';
import sharp from 'sharp';

// The mark is "ZW" followed by the 8-character viewer code, written bit by bit into the lowest bit
// of the blue channel, and repeated over the whole picture. Reading takes a majority vote across copies.
const MAGIC = 'ZW';
const BITS = (MAGIC.length + 8) * 8;

/** Short code that identifies who viewed a photo: the first 8 hex characters of sha256(userId). */
export const viewerCode = (userId: string) => createHash('sha256').update(userId).digest('hex').slice(0, 8);

const toBits = (text: string) =>
  [...Buffer.from(text, 'ascii')].flatMap((byte) => Array.from({ length: 8 }, (_, i) => (byte >> (7 - i)) & 1));

export async function embedWatermark(image: Buffer, code: string): Promise<Buffer> {
  const { data, info } = await sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const bits = toBits(MAGIC + code);
  const pixels = info.width * info.height;
  for (let p = 0; p < pixels; p++) {
    const blue = p * info.channels + 2;
    data[blue] = (data[blue] & 0xfe) | bits[p % BITS];
  }
  // Lossless, or the hidden bits would be lost when compressing.
  return sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } })
    .webp({ lossless: true })
    .toBuffer();
}

export async function readWatermark(image: Buffer): Promise<string | null> {
  const { data, info } = await sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const pixels = info.width * info.height;
  const copies = Math.floor(pixels / BITS);
  if (copies === 0) return null;
  const votes = new Array<number>(BITS).fill(0);
  for (let p = 0; p < copies * BITS; p++) votes[p % BITS] += data[p * info.channels + 2] & 1;
  const bits = votes.map((v) => (v * 2 > copies ? 1 : 0));
  const bytes = Array.from({ length: BITS / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce<number>((acc, b) => (acc << 1) | b, 0));
  const text = Buffer.from(bytes).toString('latin1');
  if (!text.startsWith(MAGIC)) return null;
  const code = text.slice(MAGIC.length);
  return /^[0-9a-f]{8}$/.test(code) ? code : null;
}
