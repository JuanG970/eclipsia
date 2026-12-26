import { describe, expect, it } from 'vitest';
import { B4, stats } from '../src/shared/combat';
import { ITEMS } from '../src/shared/content';
import story from '../src/shared/content/story.json';
import type { Ev, Unit } from '../src/shared/types';
import { started } from './helpers';

/** The third turn of a fight against everybody, with one of them left. */
const late = () => {
  const { s, ev } = started(3), S = s as any; S.startArea(); s.run.pending = []; s.run.prompt = null; s.run.cast = undefined; S.enterRoom(s.run.floor!.rooms.find(z => z.kind === 'fight')!.id, null); s.run.pending = []; const b = s.run.battle!, us = s.run.units.filter(u => !u.team), u = s.run.units.find(q => q.team && !q.elite)!;
  b.obj = { k: 'rout' }; b.turn = 3; b.tele = []; delete b.lead; delete b.coming; delete b.many; s.run.units = [...us, u]; u.flags = {}; u.hp = u.base.hp = 200; ev.length = 0; return { s, ev, b, us, u };
};
const over = (q: ReturnType<typeof late>) => { for (const p of [0, 1]) if (q.s.run.battle?.turn === 3) q.s.handle(p, { a: 'end' }); return q.ev.flat().some((e: Ev) => e.e === 'say' && story.together.enough.includes(e.text)); };
describe('the last one standing', () => {
  it('goes home from the third turn on, and that wins the fight', () => { const q = late(); expect(over(q)).toBe(true); expect(q.s.run.battle).toBeFalsy(); expect(q.s.run.units.some(u => u.team)).toBe(false); });
  it('stays while it could still win, and when it is not just anybody', () => {
    const l: ((q: ReturnType<typeof late>) => void)[] = [q => { q.b.turn = 2; }, q => { for (const u of q.us.slice(2)) { u.hp = 0; u.down = true; } }, q => { q.u.elite = true; }, q => { q.u.flags = { foe: 1 }; }, q => { q.b.obj = { k: 'survive', turns: 9 }; }];
    for (const f of l) { const q = late(); f(q); expect(over(q)).toBe(false); }
  });
  it('goes home from a tough fight too, once whoever led it has fallen', () => { const q = late(); q.b.kind = 'elite'; q.b.lead = { k: 'drum', u: 'gone' }; expect(over(q)).toBe(true); const z = late(); z.b.kind = 'elite'; z.b.lead = { k: 'drum', u: z.u.id }; expect(over(z)).toBe(false); });
});
describe('a whole set', () => {
  it('gives something more for the third and for the fourth piece', () => {
    const u: Unit = started(3).s.run.units[0]; for (const set of ['brasa', 'glaciar', 'alba']) {
      const l = Object.values(ITEMS).filter(i => i.set === set), n: number[] = []; u.gear = {};
      for (const kind of ['head', 'body', 'charm', 'weapon'] as const) { u.gear[kind] = { uid: kind, id: l.find(i => i.kind === kind)!.id }; const q = stats(u); n.push(q.str + q.mag); } expect(n[2]).toBeGreaterThan(n[1]); expect(n[3]).toBeGreaterThan(n[2]);
    } expect(B4.text).toContain('×1.15');
  });
});
