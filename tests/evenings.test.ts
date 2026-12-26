import { describe, expect, it } from 'vitest';
import { ITEMS } from '../src/shared/content';
import story from '../src/shared/content/story.json';
import { SECOND, type Session, UNLOCKS } from '../src/shared/session';
import type { Ev, Pending } from '../src/shared/types';
import { started } from './helpers';

const heroOf = (s: Session, p: number) => s.run.units.find(u => u.kind === 'hero' && u.owner === p)!, said = (ev: Ev[][], k: string) => ev.flat().filter(e => e.e === k) as any[];
const mine = (s: Session, p: number, f: (q: Pending) => boolean) => s.run.pending.find(q => q.player === p && f(q))!;
const at = (seed = 7) => { const { s, ev, c } = started(seed), S = s as any; s.run.pending = []; ev.length = 0; return { s, ev, c, S }; };

describe('dinner', () => {
  it('is ordered for the other one, and a favorite counts twice', () => {
    const { s, ev, S } = at(), M = story.together.meal, h = heroOf(s, 1); S.dinner(0); const q = s.run.pending[0]; expect(q.player).toBe(0); expect(q.unit).toBe(h.id); expect(q.options).toHaveLength(4);
    for (const fan of [true, false]) {
      const d = M.dishes.find(z => (z.fan === h.personality) === fan && !z.to.startsWith('hp'))!, [k, n] = d.to.split(':'), was = (h.base as any)[k]; s.run.pending = [{ ...q, options: [{ id: d.id, k: 'stat', v: d.to, name: d.name, desc: '', icon: '' }] }]; ev.length = 0;
      expect(s.handle(0, { a: 'pick', id: q.id, opt: d.id })).toBeNull(); expect((h.base as any)[k] - was).toBe(+n * (fan ? 2 : 1)); expect(said(ev, 'say').map(e => e.u)).toEqual([h.id]); expect(said(ev, 'toast')[0].text.includes('favorite')).toBe(fan);
    }
  });
  it('has something for everybody, and two favorites each', () => { const by: Record<string, number> = {}; for (const d of story.together.meal.dishes) by[d.fan] = (by[d.fan] || 0) + 1; expect(Object.values(by)).toEqual([2, 2, 2, 2, 2]); });
});
describe('teaching by the fire', () => {
  it('gives the other one a skill of yours, and they choose', () => {
    const { s, S } = at(), a = heroOf(s, 0), b = heroOf(s, 1); expect(S.teaches(0)).toBeNull(); s.c.meta.unlocks.push('ensenar'); b.known = b.known.filter(k => !a.known.includes(k)); const l = S.teaches(0).l as string[]; expect(l.length).toBeGreaterThan(0);
    s.run.pending = [{ id: 'c0', player: 0, unit: a.id, kind: 'camp', title: '', options: [{ id: 'ensenar', k: 'camp', v: 'ensenar', name: '', desc: '', icon: '' }] }]; expect(s.handle(0, { a: 'pick', id: 'c0', opt: 'ensenar' })).toBeNull();
    const q = mine(s, 1, z => z.kind === 'level'), o = q.options[0]; expect(q.unit).toBe(b.id); expect(l).toContain(o.v); expect(s.handle(1, { a: 'pick', id: q.id, opt: o.id })).toBeNull(); expect(b.known).toContain(o.v);
    b.known.push(...a.known); expect(S.teaches(0)).toBeNull();
  });
});
describe('second thoughts', () => {
  it('show something else, twice each, and never what was just turned down', () => {
    const { s, S } = at(); S.relic(0, 'x'); S.levelUp(heroOf(s, 0)); const g = mine(s, 0, q => q.kind === 'relic'), v = mine(s, 0, q => q.kind === 'level'); expect(s.handle(0, { a: 'other', id: g.id })).toBeTruthy(); s.c.meta.unlocks.push('dudas'); expect(s.handle(1, { a: 'other', id: g.id })).toBeTruthy();
    const w = g.options.map(o => o.v); expect(s.handle(0, { a: 'other', id: g.id })).toBeNull(); expect(g.options.some(o => w.includes(o.v))).toBe(false); expect(g.options.every(o => ITEMS[o.v])).toBe(true);
    const u = v.options.map(o => o.v); expect(s.handle(0, { a: 'other', id: v.id })).toBeNull(); expect(v.options.some(o => u.includes(o.v))).toBe(false); expect(s.run.again).toEqual([SECOND, 0]); expect(s.handle(0, { a: 'other', id: v.id })).toBeTruthy();
    S.relic(1, 'y'); const z = mine(s, 1, q => q.kind === 'relic'); expect(s.handle(1, { a: 'other', id: z.id })).toBeNull();
  });
  it('do not touch a dare, a campfire or a lesson', () => { const { s, S } = at(); s.c.meta.unlocks.push('dudas'); S.askDares(); for (const q of [...s.run.pending]) expect(s.handle(q.player, { a: 'other', id: q.id })).toBeTruthy(); s.run.pending = [{ id: 'l', player: 0, unit: heroOf(s, 0).id, kind: 'level', title: UNLOCKS.ensenar.name, options: [] }]; expect(s.handle(0, { a: 'other', id: 'l' })).toBeTruthy(); });
});
