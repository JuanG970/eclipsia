import { describe, expect, it } from 'vitest';
import { weapon } from '../src/shared/combat';
import { ITEMS } from '../src/shared/content';
import { detour } from '../src/shared/mapgen';
import { DETOURS, Session } from '../src/shared/session';
import { started } from './helpers';

const clear = (s: Session) => { s.run.pending = []; s.run.prompt = null; if (s.run.battle) { s.run.battle = null; s.run.units = s.run.units.filter(u => u.team === 0); s.run.scene.cleared = true; s.node()!.cleared = true; } };
describe('detours', () => {
  const area = (seed: number, runs: number) => { const g = started(seed); g.c.meta.runs = runs; clear(g.s); g.s.startArea(); clear(g.s); return { ...g, f: g.s.run.floor! }; };
  it('there is time for two of them, and then the ways into the rest are gone', () => {
    for (let seed = 1; seed < 25; seed++) {
      const { s, f } = area(seed, 4), side = f.rooms.filter(detour); expect(side.length).toBeGreaterThan(DETOURS);
      let n = 0; for (const q of side) { if (q.shut || q.visited) continue; const host = q.links.find(l => f.rooms.find(z => z.id === l)!.links.includes(q.id))!; if (!host) continue; clear(s); s.enterRoom(host, null); clear(s); if (q.shut || q.visited) continue; s.enterRoom(q.id, host); clear(s); n++; }
      expect(f.rooms.filter(q => detour(q) && q.visited).length).toBe(DETOURS); const shut = f.rooms.filter(q => q.shut); expect(shut.length).toBe(side.length - DETOURS); void n;
      for (const q of shut) { expect(f.rooms.some(z => z.links.includes(q.id) || z.scene?.exits.some(e => e.to === q.id))).toBe(false); expect(s.run.scene.exits.some(e => e.to === q.id)).toBe(false); }
      const seen = new Set(['r0']), l = ['r0']; while (l.length) { const id = l.pop(); for (const z of f.rooms.find(q => q.id === id)!.links) if (!seen.has(z)) { seen.add(z); l.push(z); } } expect([...seen].some(id => f.rooms.find(q => q.id === id)!.kind === 'boss')).toBe(true);
    }
  });
  it('nobody is in a hurry on the first night', () => { const { s, f } = area(3, 1); for (const q of f.rooms.filter(detour)) { s.enterRoom(q.id, null); clear(s); } expect(f.rooms.some(q => q.shut)).toBe(false); });
});
describe('levelling up', () => {
  it('heroes choose at every level at first and at every other one later, and companions every third, once the first guardian has fallen', () => {
    const { s } = started(3); clear(s); s.run.area = 1; for (let lvl = 2; lvl <= 6; lvl++) { s.giveXp(100); const l = s.run.pending.filter(q => q.kind === 'level'), of = (k: string) => l.filter(q => s.run.units.find(u => u.id === q.unit)!.kind === k).length; expect(of('hero')).toBe(lvl > 4 && lvl % 2 ? 0 : 2); expect(of('comp')).toBe(lvl % 3 ? 0 : 2); clear(s); }
  });
  it('says what the companion went for', () => { const { s, ev } = started(3); clear(s); s.giveXp(100); s.handle(0, { a: 'emote', k: 'risa' }); const b = ev.flat().find(e => e.e === 'banner' && e.kind === 'level') as { sub: string }; expect(b.sub.split('\n').some(l => /, level \d+: .+/.test(l))).toBe(true); });
});
describe('gear', () => {
  it('a gift is never a weapon that neither of the two could fight with', () => {
    for (let seed = 1; seed < 60; seed++) { const { s } = started(seed); for (const p of [0, 1]) { const own = s.run.units.filter(u => u.owner === p).map(u => weapon(u).stat); for (const id of Array.from({ length: 12 }, () => s.rollGear(p))) if (ITEMS[id].kind === 'weapon') expect(own).toContain(ITEMS[id].stat); } }
  });
});
