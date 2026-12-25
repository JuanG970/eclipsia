import { describe, expect, it } from 'vitest';
import { buildRoom, connected, genFloor, refugeScene, enemySpots } from '../src/shared/mapgen';
import { Rng } from '../src/shared/rng';
import { at, walkable } from '../src/shared/grid';
import { ROADS } from '../src/shared/content';
describe('maps', () => {
  it('nobody starts a fight behind a tree', () => {
    let n = 0; for (let s = 0; s < 60; s++) { const fl = genFloor(s * 37 + 5, s % 3); for (const r of fl.rooms.filter(q => ['fight', 'elite', 'boss'].includes(q.kind))) { const sc = buildRoom(s, fl, r, null); for (const p of sc.starts.slice(0, 4)) for (let k = 1; k < 4; k++) { n++; const o = at(sc.map, p.x + k, p.y + k)?.o; expect(['pine', 'glowtree', 'bigshroom', 'pillar', 'arch', 'house'].includes(o || ''), `${s} ${r.id}`).toBe(false); } } } expect(n).toBeGreaterThan(1000);
  });
  it('never makes unreachable goals (300 floors)', () => {
    let rooms = 0;
    for (let s = 0; s < 300; s++) {
      const fl = genFloor(s * 131 + 7, s % 3);
      expect(fl.rooms.length).toBeGreaterThanOrEqual(8);
      // every room is linked to the start
      const seen = new Set(['r0']); const q = ['r0']; while (q.length) for (const l of fl.rooms.find(r => r.id === q[0])!.links.concat(q.shift()! && [])) if (!seen.has(l)) { seen.add(l); q.push(l); }
      expect(seen.size).toBe(fl.rooms.length);
      for (const n of fl.rooms) {
        const sc = buildRoom(s, fl, n, null); rooms++;
        expect(connected(sc.map, sc.starts[0], [...sc.exits, ...sc.starts])).toBe(true);
        expect(sc.exits.length).toBe(n.links.length);
        if (['fight', 'elite', 'boss'].includes(n.kind)) { const sp = enemySpots(sc, new Rng(s), 6); expect(sp.length).toBe(6); expect(connected(sc.map, sc.starts[0], sp, 1)).toBe(true); }
      }
    }
    expect(rooms).toBeGreaterThan(2400);
  }, 60000);
  it('every road changes one room on the way to the guardian, and nothing gets cut off', () => {
    const roads = Object.values(ROADS).filter(o => o.bend); for (const o of roads) { expect(o.way).toBeTruthy(); for (let s = 0; s < 25; s++) {
      const way = (b?: any) => genFloor(s * 77 + 3, s % 3, true, false, b).rooms.filter(n => +n.id.slice(1) < 7).map(n => n.kind), was = way(), now = way(o.bend); expect(now.filter((k, i) => k !== was[i])).toEqual([o.bend![1]]); expect(was.filter((k, i) => k !== now[i])).toEqual([o.bend![0]]);
      const fl = genFloor(s * 77 + 3, s % 3, true, false, o.bend); for (const n of fl.rooms) { const sc = buildRoom(s, fl, n, null); expect(connected(sc.map, sc.starts[0], [...sc.exits, ...sc.starts])).toBe(true); expect(sc.exits.length).toBe(n.links.length); }
    } }
  }, 60000);
  it('same seed, same map', () => { const f = genFloor(5, 1); expect(JSON.stringify(buildRoom(9, f, f.rooms[1], null))).toBe(JSON.stringify(buildRoom(9, f, f.rooms[1], null))); });
  it('refuges can be walked', () => { for (let i = 0; i < 3; i++) { const s = refugeScene(i); for (const p of [...s.starts, ...s.exits]) { expect(walkable(at(s.map, p.x, p.y)), `${i} ${p.x},${p.y}`).toBe(true); } expect(connected(s.map, s.starts[0], [...s.starts, ...s.exits], 1)).toBe(true); } });
});
