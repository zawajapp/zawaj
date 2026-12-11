import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// An effect written as `useEffect(() => el.scrollIntoView(...))` returns whatever that call returns.
// Newer browsers return a Promise from scrollIntoView, React then calls it as a cleanup and the page crashes.
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });

describe('effects', () => {
  it('never return the value of a DOM call as their cleanup', () => {
    const bad = files('src').flatMap((f) =>
      readFileSync(f, 'utf8')
        .split('\n')
        .map((line, i) => ({ line, at: `${f}:${i + 1}` }))
        .filter(({ line }) => /use(Layout)?Effect\(\(\) => (?!\{)[^;]*\.(scrollIntoView|scrollTo|focus|play|requestFullscreen)\(/.test(line))
        .map(({ at }) => at),
    );
    expect(bad).toEqual([]);
  });
});
