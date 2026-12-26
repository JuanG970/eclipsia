import { describe, expect, it } from 'vitest';
import { enemyPhase } from '../src/shared/ai';
import { FUSE, hand, HOPS, HOT, holder, pressing, scorch, swell, track } from '../src/shared/content/hot';
import { mend } from '../src/shared/mend';
import type { Ev, Unit } from '../src/shared/types';
import { ctx, field, started, unit } from './helpers';

/** Two friends side by side, two enemies side by side a bit farther on, and a present in the first pair of hands. */
const table = (n = FUSE) => { const a = unit('espadachin', 0, 2, 4), b = unit('arquero', 0, 2, 5), e = unit('guardian', 1, 4, 4), f = unit('guardian', 1, 5, 4); b.owner = 1; const c = ctx(field(), [a, b, e, f]); for (const u of [e, f]) u.hp = u.base.hp = 60; c.battle!.hot = { u: a.id, x: a.x, y: a.y, n }; track(c); return { a, b, e, f, c }; };
describe('a present that ticks', () => {
  it('goes from hand to hand, but only within reach and once each per turn', () => {
    const { a, b, e, f, c } = table(); expect(hand(c, b, a)).toMatch(/hasn’t got it/); expect(hand(c, a, f)).toMatch(/too far/); expect(hand(c, a, undefined)).toMatch(/too far/); expect(hand(c, a, b)).toBeNull(); expect(holder(c)).toBe(b); expect(hand(c, b, a)).toBeNull(); expect(hand(c, a, e)).toMatch(/already/); expect(c.ev.filter((q: any) => q.e === 'gift')).toHaveLength(2);
  });
  it('marks the ground on its last turn, and follows whoever has it', () => {
    const { a, e, c } = table(1); expect(c.battle!.tele[0]).toMatchObject({ by: HOT, all: true }); expect(c.battle!.tele[0].tiles).toHaveLength(5); expect(pressing(c)).toBe(a); hand(c, a, e); expect(c.battle!.tele[0].tiles).toContainEqual({ x: 5, y: 4 }); expect(pressing(c)).toBeUndefined();
  });
  it('hurts the enemies around it in full, and its own side by half and never to the ground', () => {
    const { a, e, f, c } = table(1), t = c.battle!.tele[0]; expect(scorch(t, e)).toBe(t.dmg); a.hp = 3; expect(scorch(t, a)).toBe(2); const helped: any[] = []; c.onHelp = (k, by, n) => helped.push([k, by.id, n]); hand(c, a, e); enemyPhase(c, () => true); expect(60 - e.hp).toBe(t.dmg); expect(60 - f.hp).toBe(t.dmg); expect(helped).toEqual([['gift', a.id, 2]]); expect(c.battle!.hot).toMatchObject({ u: '', n: 0, by: a.id });
    const q = table(1); q.a.hp = 4; enemyPhase(q.c, () => true); expect(q.a.hp).toBeGreaterThan(0); expect(q.a.silly).toBe('soot'); expect(q.b.silly).toBe('soot');
  });
  it('gets bigger every time a friend catches it, but only for the others', () => {
    const { a, b, e, c } = table(1); b.x = 3; const dmg = c.battle!.tele[0].dmg, own = scorch(c.battle!.tele[0], b, c.battle!.hot); hand(c, a, b); expect(swell(c.battle!.hot)).toBe(1.25); expect(c.battle!.tele[0].dmg).toBe(Math.round(dmg * 1.25)); expect(Math.abs(scorch(c.battle!.tele[0], b, c.battle!.hot) - own)).toBeLessThanOrEqual(1); expect(hand(c, b, e)).toBeNull(); expect(c.battle!.hot!.hops).toBe(1); c.battle!.hot!.hops = 9; expect(swell(c.battle!.hot)).toBe(1 + HOPS / 4);
    enemyPhase(c, () => true); expect(c.ev.some((q: any) => q.e === 'banner' && q.text.includes(b.name))).toBe(true);
  });
  it('comes back from an enemy who still has time to get rid of it', () => {
    const { a, e, c } = table(); hand(c, a, e); enemyPhase(c, () => false); expect(c.battle!.hot!.n).toBe(1); expect(holder(c)!.team).toBe(0); expect(c.ev.some((q: any) => q.e === 'gift' && q.u === e.id)).toBe(true);
  });
  it('rolls over to somebody else when whoever has it falls', () => { const { a, b, c } = table(1); a.hp = 0; a.down = true; track(c); expect(holder(c)).toBe(b); expect(c.battle!.tele[0].tiles).toContainEqual({ x: b.x, y: b.y }); });
  it('in a room: the turn waits for whoever can still get rid of it, and then goes on', () => {
    const { s, ev } = started(3), S = s as any; S.startArea(); s.run.pending = []; s.run.prompt = null; s.run.cast = undefined; S.enterRoom(s.run.floor!.rooms.find(z => z.kind === 'fight')!.id, null); s.run.pending = []; const b = s.run.battle!, us = s.run.units.filter(u => !u.team), foe = s.run.units.find(u => u.team)!, u = us.find(q => q.owner === 0)!;
    s.run.units = [...us, foe]; foe.x = u.x; foe.y = u.y - 2; foe.hp = foe.base.hp = 300; foe.flags = {}; b.obj = { k: 'rout' }; b.tele = []; delete b.lead; delete b.coming; delete b.many; b.hot = { u: u.id, x: u.x, y: u.y, n: 1 };
    for (const q of us) s.handle(q.owner, { a: 'wait', u: q.id, f: 0 }); expect(s.run.battle!.turn).toBe(1); expect(s.handle(1, { a: 'hand', u: u.id, to: foe.id })).toMatch(/isn’t yours/); ev.length = 0; expect(s.handle(0, { a: 'hand', u: u.id, to: foe.id })).toBeNull(); expect(s.run.battle!.turn).toBe(2); expect(foe.hp).toBeLessThan(300); expect(ev.flat().some((e: Ev) => e.e === 'fx' && e.k === 'bang')).toBe(true); expect(holder(s.ctx())?.owner).toBe(1); // another one turns up on the other side
  });
  it('somebody who had already ended their turn still gets to throw it, and between two at the same distance it rolls to the enemy', () => {
    const { s } = started(3), S = s as any; S.startArea(); s.run.pending = []; s.run.prompt = null; s.run.cast = undefined; S.enterRoom(s.run.floor!.rooms.find(z => z.kind === 'fight')!.id, null); s.run.pending = []; const b = s.run.battle!, us = s.run.units.filter(u => !u.team), foe = s.run.units.find(u => u.team)!, u = us.find(q => q.owner === 1)!, v = us.find(q => q.owner === 0)!;
    s.run.units = [...us, foe]; Object.assign(v, { x: u.x, y: u.y - 1 }); Object.assign(foe, { x: u.x, y: u.y - 3, hp: 300, flags: {} }); foe.base.hp = 300; b.obj = { k: 'rout' }; b.tele = []; delete b.lead; delete b.coming; delete b.many; b.hot = { u: u.id, x: u.x, y: u.y, n: 1 };
    s.handle(0, { a: 'end' }); for (const q of us) if (q.owner === 1) s.handle(1, { a: 'wait', u: q.id, f: 0 }); expect(s.run.battle!.turn).toBe(1); expect(s.handle(1, { a: 'hand', u: u.id, to: v.id })).toBeNull(); expect(s.run.battle!.turn).toBe(1); expect(s.handle(0, { a: 'hand', u: v.id, to: foe.id })).toBeNull(); expect(s.run.battle!.turn).toBe(2); expect(foe.hp).toBeLessThan(300);
    const q = table(1); q.b.x = 0; q.a.x = 3; q.e.x = 4; q.e.y = 4; q.b.x = 2; q.b.y = 4; track(q.c); q.a.hp = 0; q.a.down = true; track(q.c); expect(holder(q.c)).toBe(q.e);
  });
  it('and nobody has to throw it: ending the turn is enough', () => {
    const { s } = started(3), S = s as any; S.startArea(); s.run.pending = []; s.run.prompt = null; s.run.cast = undefined; S.enterRoom(s.run.floor!.rooms.find(z => z.kind === 'fight')!.id, null); s.run.pending = []; const b = s.run.battle!, us = s.run.units.filter(u => !u.team), foe = s.run.units.find(u => u.team)!, u: Unit = us.find(q => q.owner === 1)!; s.run.units = [...us, foe]; foe.x = u.x; foe.y = u.y - 2; foe.hp = foe.base.hp = 300; foe.flags = {}; b.obj = { k: 'rout' }; b.tele = []; delete b.lead; delete b.coming; delete b.many; b.hot = { u: u.id, x: u.x, y: u.y, n: 1 };
    for (const p of [0, 1]) s.handle(p, { a: 'end' }); expect(s.run.battle!.turn).toBe(2); const c = structuredClone(s.c); c.run!.battle!.hot = { u: 'nobody', x: 0, y: 0, n: 1 }; mend(c); expect(c.run!.battle!.hot).toBeUndefined();
  });
});
