import { describe, expect, it } from 'vitest';
import { act, addStatus, brink, forecast, skillOf } from '../src/shared/combat';
import { dirTo } from '../src/shared/grid';
import { ctx, field, tile, unit } from './helpers';

/** Always hits, never crits, so the numbers can be checked to the last point. */
const sure = (c: ReturnType<typeof ctx>) => { c.rng.next = () => 0.5; return c; };
const big = { hp: 60, mp: 20, str: 6, mag: 6, def: 3, res: 3, spd: 5, skl: 40, mov: 5, jump: 2 };

describe('what you see is what you get', () => {
  it('a slam and a fall are part of the promise', () => {
    const m = field(), a = unit('guardian', 0, 4, 4, { base: big, skills: ['empujon'] }), d = unit('espadachin', 1, 5, 4, { base: big, hp: 60 }), c = sure(ctx(m, [a, d]));
    tile(m, 6, 4).h = 4; const f = forecast(c, a, d, skillOf(a, 'empujon')!); expect(f.shove).toBe(3); act(c, a, 'empujon', 5, 4); expect(d.hp).toBe(60 - f.dmg * f.hits - 3);
    const m2 = field(), a2 = unit('guardian', 0, 4, 4, { base: big, skills: ['empujon'] }), d2 = unit('espadachin', 1, 5, 4, { base: big, hp: 60 }), c2 = sure(ctx(m2, [a2, d2])); for (const t of m2.tiles) t.h = 4; tile(m2, 6, 4).h = 1;
    const g = forecast(c2, a2, d2, skillOf(a2, 'empujon')!); expect(g.shove).toBe(9); act(c2, a2, 'empujon', 5, 4); expect(d2.hp).toBe(60 - g.dmg * g.hits - 9);
  });
  it('“defeats them” counts the push and the shield', () => {
    const m = field(), a = unit('guardian', 0, 4, 4, { base: big, skills: ['empujon'] }), d = unit('espadachin', 1, 5, 4, { base: big }), c = sure(ctx(m, [a, d])); tile(m, 6, 4).h = 4;
    const f = forecast(c, a, d, skillOf(a, 'empujon')!); d.hp = f.dmg * f.hits + 3; expect(forecast(c, a, d, skillOf(a, 'empujon')!).lethal).toBe(true); d.hp++; expect(forecast(c, a, d, skillOf(a, 'empujon')!).lethal).toBe(false); d.hp--; addStatus(c, d, 'shield', 2, 1); expect(forecast(c, a, d, skillOf(a, 'empujon')!).lethal).toBe(false);
  });
  it('a shove into the other player’s people is a pass, and one of your own just gets bumped', () => {
    for (const owner of [1, 0]) {
      const m = field(), a = unit('guardian', 0, 4, 4, { base: big, skills: ['empujon'] }), p = unit('espadachin', 0, 6, 4, { base: big, hp: 60, owner }), d = unit('espadachin', 1, 5, 4, { base: big, hp: 60 }), c = sure(ctx(m, [a, p, d])); let got = 0; c.onHelp = k => { if (k === 'pass') got++; };
      const f = forecast(c, a, d, skillOf(a, 'empujon')!), blows = f.dmg * f.hits + (f.pincer?.dmg || 0); act(c, a, 'empujon', 5, 4); expect(d.hp).toBe(60 - blows - f.shove!); expect(got).toBe(owner); expect(p.hp).toBe(owner ? 60 : 57); if (owner) { expect(f.shove).toBeGreaterThan(3); expect(c.ev.some(e => e.e === 'act' && e.name === 'Pass!')).toBe(true); }
    }
  });
  it('weapon skills for one target land twice when a plain attack would', () => {
    const a = unit('picaro', 0, 4, 4, { base: { ...big, spd: 12 }, skills: ['robo', 'punalada'] }), d = unit('espadachin', 1, 5, 4, { base: big, hp: 60 }), c = ctx(field(), [a, d]);
    expect(['attack', 'robo', 'punalada'].map(k => forecast(c, a, d, skillOf(a, k)!).hits)).toEqual([2, 2, 2]); a.base.spd = 6; expect(['attack', 'robo'].map(k => forecast(c, a, d, skillOf(a, k)!).hits)).toEqual([1, 1]);
  });
  it('being marked and being hit from behind both cost three more', () => {
    const a = unit('espadachin', 0, 4, 4, { base: big }), d = unit('guardian', 1, 5, 4, { base: big, f: dirTo({ x: 5, y: 4 }, a) }), c = ctx(field(), [a, d]), s = skillOf(a, 'attack')!, n = forecast(c, a, d, s).dmg; addStatus(c, d, 'mark', 2); expect(forecast(c, a, d, s).dmg).toBe(n + 3); d.st = []; d.f = dirTo(a, d); expect(forecast(c, a, d, s).dmg).toBe(n + 3);
  });
});
describe('a guardian’s light', () => {
  it('holds at half and at a fifth until the turn is over, whatever hits it, and says so beforehand', () => {
    const a = unit('espadachin', 0, 4, 4, { base: { ...big, str: 90 } }), d = unit('guardian', 1, 5, 4, { base: { ...big, hp: 101 }, hp: 101, boss: true, flags: { whole: 1 } }), c = sure(ctx(field(), [a, d])), f = forecast(c, a, d, skillOf(a, 'attack')!);
    const hit = () => { a.acted = false; act(c, a, 'attack', 5, 4); return d.hp; }, lethal = () => forecast(c, a, d, skillOf(a, 'attack')!).lethal;
    expect(brink(d, 1)).toBe(51); expect(f.lethal).toBe(false); expect(hit()).toBe(51); expect(d.flags!.half).toBe(1); d.phase2 = true; expect(hit()).toBe(51); expect(c.ev.some(e => e.e === 'float' && e.text === 'Its light holds')).toBe(true);
    c.battle!.turn = 2; expect(brink(d, 2)).toBe(21); expect(lethal()).toBe(false); expect(hit()).toBe(21); expect(hit()).toBe(21); c.battle!.turn = 3; expect(brink(d, 3)).toBe(0); expect(lethal()).toBe(true); hit(); expect(c.units.includes(d)).toBe(false);
  });
});
