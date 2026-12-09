import { describe, expect, test } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

// Nothing a person can see may hint at health or name the association (see spec §3).
const FORBIDDEN = ['sida', 'vih', 'hiv', 'aids', 'alcs', 'maladie', 'santé', 'sante', 'health', 'disease', 'virus', 'مرض', 'السيدا', 'فيروس', 'صحة', 'الصحة'];

const ROOT = path.resolve(__dirname, '../..');
function files(dir: string, ext: RegExp): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? files(full, ext) : ext.test(name) ? [full] : [];
  });
}

const targets = [
  ...files(path.join(ROOT, 'src/messages'), /\.json$/),
  ...files(path.join(ROOT, 'supabase/templates'), /\.html$/),
  path.join(ROOT, 'public/manifest.webmanifest'),
  ...files(path.join(ROOT, 'src/app'), /\.(tsx|ts)$/),
  ...files(path.join(ROOT, 'src/components'), /\.(tsx|ts)$/),
];

describe('ninguna palabra prohibida en lo que ve la gente', () => {
  test.each(targets.map((f) => [path.relative(ROOT, f), f]))('%s', (_rel, file) => {
    const text = readFileSync(file, 'utf8').toLowerCase();
    // whole-word match for Latin words (so "virus" doesn't hide in other words by accident, and "aids" ≠ "raids")
    const hits = FORBIDDEN.filter((w) =>
      /[a-zé]/.test(w) ? new RegExp(`(^|[^a-zà-ÿ])${w}([^a-zà-ÿ]|$)`, 'i').test(text) : text.includes(w),
    );
    expect(hits).toEqual([]);
  });
});
