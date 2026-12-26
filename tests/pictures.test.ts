import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
/** Firefox on a phone restarts its graphics whenever it needs the memory, and every canvas that lived there comes back empty. */
describe('pictures that survive a phone restarting its graphics', () => {
  const read = (d: string) => readdirSync(d).filter(f => f.endsWith('.ts')).map(f => ({ f: `${d}/${f}`, s: readFileSync(`${d}/${f}`, 'utf8') })), all = ['art', 'render', 'game'].flatMap(d => read(`src/client/${d}`));
  it('keeps every canvas of the scene in ordinary memory, except the one that is read back at once for a photo', () => {
    const l = all.flatMap(({ f, s }) => [...s.matchAll(/(\w+)\.getContext\('2d'(, SOFT)?\)/g)].filter(m => !m[2] && m[1] !== 'pic').map(m => `${f}: ${m[1]}`)); expect(l).toEqual([]); expect(all.some(q => q.s.includes("getContext('2d', SOFT)"))).toBe(true);
  });
  it('sends people, ground and things to the graphics chip straight from their pixels', () => { for (const { f, s } of all) expect(s.match(/texOf\((canvasOf|cell|portrait)\(/), f).toBeNull(); });
});
