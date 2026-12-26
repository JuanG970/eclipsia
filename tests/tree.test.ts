import { expect, test } from 'vitest';
import { detour, genFloor } from '../src/shared/mapgen';
import { plant } from '../src/client/ui/plant';

test('the map draws every room once, detours beside the trunk, and nothing on top of anything else', () => {
  for (let seed = 1; seed <= 400; seed++) for (const hour of [false, true]) {
    const f = genFloor(seed, seed % 3, seed % 2 === 0, hour); if (seed % 5 === 0) for (const n of f.rooms.filter(detour).slice(0, 2)) { n.shut = true; f.rooms.forEach(q => { q.links = q === n ? [] : q.links.filter(l => l !== n.id); }); }
    const { l, w, h } = plant(f.rooms); expect(l.map(s => s.n.id).sort()).toEqual(f.rooms.map(n => n.id).sort());
    for (const s of l) { expect(!!s.x).toBe(detour(s.n)); expect(s.y).toBeGreaterThan(20); expect(s.y).toBeLessThan(h - 20); expect(Math.abs(s.x)).toBeLessThan(w / 2 - 20); if (s.n !== f.rooms[0]) expect(l.some(q => q.n.id === s.from)).toBe(true); }
    for (const a of l) for (const b of l) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y), `seed ${seed}: ${a.n.id} and ${b.n.id}`).toBeGreaterThan(54);
  }
});
