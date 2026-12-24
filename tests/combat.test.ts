import { describe, expect, it } from 'vitest';
import { act, addStatus, alive, endPhase, forecast, maxHp, moveRange, moveUnit, setCounts, skillOf, stats, validAct } from '../src/shared/combat';
import { ITEMS, SETS } from '../src/shared/content';
import { key } from '../src/shared/grid';
import { ctx, field, tile, unit } from './helpers';

const atk = (u: any) => skillOf(u, 'attack')!;
describe('weapon types', () => {
  it('edge beats reach, reach beats arcane, arcane beats edge', () => {
    const wheel = ['espadachin', 'guardian', 'hechicero'];
    wheel.forEach((a, i) => { const m = field(), A = unit(a, 0, 4, 4), D = unit(wheel[(i + 1) % 3], 1, 5, 4), c = ctx(m, [A, D]); expect(forecast(c, A, D, atk(A), A).adv).toBeGreaterThan(0); expect(forecast(c, D, A, atk(D), D).adv).toBeLessThan(0); });
  });
});
describe('answers and extra hits', () => {
  it('a melee defender answers from the front but not from behind', () => {
    const A = unit('espadachin', 0, 4, 4), front = unit('guardian', 1, 5, 4, { f: 2 }), back = unit('guardian', 1, 5, 4, { f: 0 });
    expect(forecast(ctx(field(), [A, front]), A, front, atk(A), A).counter).toBeTruthy(); const f = forecast(ctx(field(), [A, back]), A, back, atk(A), A); expect(f.counter).toBeFalsy(); expect(f.side).toBe('back');
  });
  it('a lead of 4 speed strikes twice', () => {
    const A = unit('espadachin', 0, 4, 4), D = unit('guardian', 1, 5, 4), c = ctx(field(), [A, D]); A.base.spd = D.base.spd + 4; expect(forecast(c, A, D, atk(A), A).hits).toBe(2); A.base.spd = D.base.spd + 3; expect(forecast(c, A, D, atk(A), A).hits).toBe(1);
  });
  it('an archer cannot shoot someone right next to them', () => { const A = unit('arquero', 0, 4, 4), D = unit('guardian', 1, 5, 4); expect(validAct(ctx(field(), [A, D]), A, 'attack', 5, 4)).toBeTruthy(); });
  it('a friend on the opposite side joins the attack', () => { const A = unit('espadachin', 0, 4, 4), B = unit('espadachin', 0, 6, 4), D = unit('guardian', 1, 5, 4), c = ctx(field(), [A, B, D]); expect(forecast(c, A, D, atk(A), A).pincer?.by).toBe(B.id); });
});
describe('ground', () => {
  it('high ground adds damage', () => { const m = field(), A = unit('espadachin', 0, 4, 4), D = unit('guardian', 1, 5, 4), c = ctx(m, [A, D]), low = forecast(c, A, D, atk(A), A).dmg; tile(m, 4, 4).h = 3; expect(forecast(c, A, D, atk(A), A).dmg).toBeGreaterThan(low); });
  it('nobody walks up a step taller than they can jump', () => { const m = field(3, 1), u = unit('guardian', 0, 0, 0); tile(m, 1, 0).h = 4; expect(moveRange(ctx(m, [u]), u).has(key(1, 0))).toBe(false); });
  it('pushing an enemy into the void defeats them, and the forecast says so', () => {
    const m = field(), A = unit('guardian', 0, 4, 4), D = unit('hechicero', 1, 5, 4), c = ctx(m, [A, D]); tile(m, 6, 4).t = 'void'; tile(m, 7, 4).t = 'void'; D.base.hp = D.hp = 90;
    expect(forecast(c, A, D, skillOf(A, 'empujon')!, A).push).toMatch(/void/); c.rng.next = () => 0; expect(validAct(c, A, 'empujon', 5, 4)).toBeNull(); act(c, A, 'empujon', 5, 4); expect(alive(D) && c.units.includes(D)).toBe(false);
  });
  it('lightning doubles against the wet', () => { const A = unit('hechicero', 0, 2, 4), D = unit('guardian', 1, 4, 4), c = ctx(field(), [A, D]), sk = skillOf(A, 'rayo')!, dry = forecast(c, A, D, sk, A).dmg; addStatus(c, D, 'wet', 2); expect(forecast(c, A, D, sk, A).dmg).toBeGreaterThanOrEqual(dry * 2 - 1); });
});
describe('the preview tells the truth', () => {
  it('damage dealt matches the forecast for 400 random duels', () => {
    const profs = ['espadachin', 'arquero', 'guardian', 'hechicero', 'explorador', 'picaro', 'alquimista'];
    for (let i = 0; i < 400; i++) {
      const A = unit(profs[i % 7], 0, 4, 4), D = unit(profs[(i * 3 + 1) % 7], 1, 4 + (i % 2 ? 1 : 2), 4, { f: i % 4 }); D.base.hp = D.hp = 60; A.base.hp = A.hp = 60; const c = ctx(field(), [A, D], i + 1); if (validAct(c, A, 'attack', D.x, D.y)) continue;
      const f = forecast(c, A, D, atk(A), A); act(c, A, 'attack', D.x, D.y); const lost = 60 - D.hp, k = stats(A, c).critMult, ok = new Set<number>(); for (let h = 0; h <= f.hits; h++) for (let q = 0; q <= h; q++) ok.add(h - q === 0 && q === 0 ? 0 : f.dmg * (h - q) + Math.round(f.dmg * k) * q); expect([...ok], `${A.prof} vs ${D.prof}: ${lost}`).toContain(lost);
    }
  });
});
describe('turn rules', () => {
  it('one move and one action per turn', () => { const A = unit('espadachin', 0, 2, 2), c = ctx(field(), [A]); expect(moveUnit(c, A, 3, 2)).toBeNull(); expect(moveUnit(c, A, 4, 2)).toBeTruthy(); A.acted = true; expect(validAct(c, A, 'attack', 3, 2)).toBeTruthy(); });
  it('skills need enough mana', () => { const A = unit('hechicero', 0, 2, 4, { mp: 0 }), D = unit('guardian', 1, 4, 4); expect(validAct(ctx(field(), [A, D]), A, 'rayo', 4, 4)).toBeTruthy(); });
});
describe('equipment sets', () => {
  it('two and three pieces unlock their bonuses, and taking one off removes them', () => {
    for (const s of Object.values(SETS)) {
      const u = unit('espadachin', 0, 1, 1), pieces = Object.values(ITEMS).filter(i => i.set === s.id && i.kind !== 'weapon'); expect(pieces.length).toBe(3); const own = (n: number) => { u.gear = { weapon: u.gear.weapon }; pieces.slice(0, n).forEach(p => { (u.gear as any)[p.kind] = { uid: p.id, id: p.id }; }); return stats(u); };
      own(1); expect(setCounts(u)[s.id]).toBe(1); if (s.b3.flag) { expect(own(2).flags.has(s.b3.flag)).toBe(false); expect(own(3).flags.has(s.b3.flag)).toBe(true); expect(own(2).flags.has(s.b3.flag)).toBe(false); } expect(maxHp(u)).toBeGreaterThan(0);
    }
  });
});
describe('being pinned', () => {
  it('leaves everybody one turn to walk in between', () => {
    const u = unit('espadachin', 0, 1, 1), c = ctx(field(), [u]), b = c.battle!, pinned = () => u.st.some(s => s.id === 'root'); addStatus(c, u, 'root', 1); expect(pinned()).toBe(true); endPhase(c, 0); expect(pinned()).toBe(false); addStatus(c, u, 'root', 1); expect(pinned()).toBe(false); b.turn++; endPhase(c, 0); addStatus(c, u, 'root', 1); expect(pinned()).toBe(true);
    const e = unit('espadachin', 1, 3, 1); c.units.push(e); for (let i = 0; i < 2; i++) { addStatus(c, e, 'root', 1); expect(e.st.some(s => s.id === 'root')).toBe(true); endPhase(c, 1); }
  });
});
