import { describe, expect, it } from 'vitest';
import { plan } from '../src/shared/ai';
import { dirTo } from '../src/shared/grid';
import type { Session } from '../src/shared/session';
import { started, tile, unit, ctx, field } from './helpers';

/** What the first evening of play asked for. */
const out = (s: Session) => { s.run.pending = []; s.handle(0, { a: 'exit', to: 'depart' }); s.handle(1, { a: 'vote', id: s.run.prompt!.id, opt: 'si' }); const q = s.run.prompt; if (q) [0, 1].forEach(p => s.handle(p, { a: 'vote', id: q.id, opt: q.options[0].id })); };
const fight = () => { const g = started(5); out(g.s); const r = g.s.run; r.pending = []; r.prompt = null; g.s.enterRoom(r.floor!.rooms.find(q => q.kind === 'fight')!.id, null); r.prompt = null; expect(r.battle?.phase).toBe(0); return { ...g, r, me: r.units.find(u => u.kind === 'hero' && u.owner === 0)!, foe: r.units.find(u => u.team === 1)! }; };
describe('choosing where to look after doing something', () => {
  it('works with an attack, and without a choice they look at whoever they hit', () => {
    for (const f of [undefined, 0, 1, 2, 3]) { const { s, r, me, foe } = fight(); foe.hp = foe.base.hp = 500; foe.x = me.x; foe.y = me.y; const spot = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([x, y]) => ({ x: me.x + x, y: me.y + y })).find(p => { const t = tile(r.scene.map, p.x, p.y); return t && !t.o && t.t !== 'void' && t.t !== 'water' && Math.abs(t.h - tile(r.scene.map, me.x, me.y).h) < 2 && !r.units.some(u => u !== foe && u.x === p.x && u.y === p.y); })!; Object.assign(foe, spot); r.units = r.units.filter(u => u.team === 0 || u === foe); expect(s.handle(0, { a: 'act', u: me.id, skill: 'attack', x: foe.x, y: foe.y, f })).toBeNull(); expect(me.acted).toBe(true); expect(me.f).toBe(f ?? dirTo(me, foe)); }
  });
  it('works with something from the bag, and ignores nonsense', () => {
    for (const [f, want] of [[3, 3], [7, 0], [-1, 0], ['1', 0]] as [any, number][]) { const { s, r, me } = fight(); me.f = 0; me.hp = 2; r.bag = [{ uid: 'z1', id: 'pocion' }]; expect(s.handle(0, { a: 'item', u: me.id, uid: 'z1', x: me.x, y: me.y, f })).toBeNull(); expect(me.hp).toBeGreaterThan(2); expect(me.f).toBe(want); }
  });
});
describe('a guardian stands its ground', () => {
  const scene = (d: number) => { const m = field(14, 14), g = unit('guardian', 1, 6, 6, { boss: true, ai: 'boss', skills: [], name: 'Big' } as any), us = [unit('espadachin', 0, 6 - d, 6), unit('arquero', 0, 12, 12)]; g.base.mov = 5; return { c: ctx(m, [g, ...us]), g }; };
  it('hits whoever is next to it without walking', () => { const { c, g } = scene(1), p = plan(c, g); expect([p.x, p.y]).toEqual([6, 6]); expect(p.skill).toBeTruthy(); expect(g.moved).toBe(false); });
  it('walks no further than it has to when nobody is in reach', () => { const { c, g } = scene(4), p = plan(c, g); expect(p.skill).toBeTruthy(); expect(Math.abs(p.x - 6) + Math.abs(p.y - 6)).toBeLessThanOrEqual(3); });
  it('does not stay in a fire', () => { const { c, g } = scene(1); tile(c.map, 6, 6).s = 'fire'; const p = plan(c, g); expect([p.x, p.y]).not.toEqual([6, 6]); });
});
