import { describe, expect, it } from 'vitest';
import { maxHp } from '../src/shared/combat';
import { SWEET } from '../src/shared/session';
import type { Campaign } from '../src/shared/types';
import { started } from './helpers';

/** Everybody by a campfire that they have already sat down at. */
const camp = (solo = false) => {
  const g = started(3), r = g.s.run; if (solo) { g.c.solo = true; g.c.players = [g.c.players[0]]; r.units = r.units.filter(u => u.owner === 0); } r.area = 1; r.pending = []; r.prompt = null; g.s.startArea(); r.pending = []; r.prompt = null; g.s.enterRoom(r.floor!.rooms.find(q => q.kind === 'camp')!.id, null); r.pending = []; r.prompt = null;
  const m = r.scene.map, i = m.tiles.findIndex(t => t.o === 'fire'), f = { x: i % m.w, y: Math.floor(i / m.w) }; r.units.filter(u => u.kind === 'hero').forEach(h => Object.assign(h, { x: f.x + 1, y: f.y })); return { ...g, r, f, sit: () => { const e = g.s.handle(0, { a: 'use', ...f }); r.pending = []; return e; } };
};
const sticks = (g: ReturnType<typeof camp>) => (g.s.view() as unknown as Campaign).run!.floor!.rooms.find(z => z.id === g.r.room)!.treat;

describe('a marshmallow for the other one', () => {
  it('needs a fire that they have sat down at, and there is one stick each', () => {
    const g = camp(); expect(sticks(g)).toBeUndefined(); expect(g.s.handle(0, { a: 'treat', v: 60 })).toBe('Not now'); expect(g.sit()).toBeNull(); expect(sticks(g)).toEqual([true, true]);
    expect(g.s.handle(0, { a: 'treat', v: 60 })).toBeNull(); expect(sticks(g)).toEqual([false, true]); expect(g.s.handle(0, { a: 'treat', v: 60 })).toMatch(/One each/); expect(g.s.handle(1, { a: 'treat', v: 10 })).toBeNull();
  });
  it('is worth some health now and a shield later when it is golden, for the other player only', () => {
    const g = camp(); g.sit(); const us = g.r.units.filter(u => u.team === 0); us.forEach(u => (u.hp = 1)); g.s.handle(0, { a: 'treat', v: 60 });
    for (const u of us) expect(u.hp).toBe(u.owner === 1 ? 1 + Math.ceil(maxHp(u) * 0.15) : 1);
    g.s.enterRoom(g.r.floor!.rooms.find(q => q.kind === 'fight')!.id, null); expect(g.r.battle).toBeTruthy(); for (const u of g.r.units.filter(q => q.team === 0)) expect(u.st.find(q => q.id === 'shield')?.p || 0).toBe(u.owner === 1 ? SWEET : 0);
  });
  it('leaves soot on whoever gets a burning one, until the next fight is over', () => {
    const g = camp(); g.sit(); g.s.handle(1, { a: 'treat', v: 100 }); const h = g.r.units.find(u => u.kind === 'hero' && u.owner === 0)!; expect(h.silly).toBe('soot');
    g.s.enterRoom(g.r.floor!.rooms.find(q => q.kind === 'fight')!.id, null); expect(h.silly).toBe('soot'); (g.s as any).endBattle('win'); expect(g.r.battle).toBeNull(); expect(h.silly).toBeUndefined();
  });
  it('doesn’t do anything with a number that makes no sense', () => { const g = camp(); g.sit(); for (const v of [NaN, -1, 'x', undefined]) g.s.handle(0, { a: 'treat', v: v as number }); expect(sticks(g)).toEqual([true, true]); });
  it('goes to the companion in a game for one', () => { const g = camp(true); g.sit(); expect(sticks(g)![0]).toBe(true); g.s.handle(0, { a: 'treat', v: 100 }); expect(g.r.units.find(u => u.kind === 'comp')!.silly).toBe('soot'); });
});
