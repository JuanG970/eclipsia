import { describe, expect, it } from 'vitest';
import { ITEMS, SETS } from '../src/shared/content';
import type { Session } from '../src/shared/session';
import type { Pending, Slot } from '../src/shared/types';
import { started } from './helpers';

const heroOf = (s: Session, p: number) => s.run.units.find(u => u.kind === 'hero' && u.owner === p)!;
/** Everybody that player leads wears a whole set, so nothing new is any use to them. */
const full = (s: Session, p: number, sets = Object.keys(SETS)) => s.run.units.filter(u => u.team === 0 && u.owner === p).forEach((u, i) => { for (const k of ['weapon', 'head', 'body', 'charm'] as const) { const d = Object.values(ITEMS).find(z => z.set === sets[i % sets.length] && z.kind === k); if (d) u.gear[k as Slot] = { uid: `f${p}${i}${k}`, id: d.id }; } });
const at = (area = 1) => { const { s, c, ev } = started(3), S = s as any; s.run.area = area; s.startArea(); s.run.pending = []; s.run.prompt = null; ev.length = 0; return { s, c, ev, S, one: () => { s.run.pending = []; S.relic(0, 'Loot'); return s.run.pending[0] as Pending; } }; };

describe('when there is nothing left to want', () => {
  it('they look for something for the other one, who gets it wrapped', () => {
    const { s, S, ev, one } = at(); full(s, 0); s.run.units.filter(u => u.owner === 1).forEach(u => { u.gear = { weapon: u.gear.weapon }; }); const q = one(); expect([q.give, q.player, q.unit]).toEqual([true, 0, heroOf(s, 1).id]); const bag = s.run.bag.length;
    expect(s.handle(1, { a: 'pick', id: q.id, opt: q.options[0].id })).toBeTruthy(); expect(s.handle(0, { a: 'pick', id: q.id, opt: q.options[0].id })).toBeNull(); expect(s.run.bag.length).toBe(bag); expect(s.run.gifts).toMatchObject([{ from: 0, to: 1, item: { id: q.options[0].v } }]);
    expect(JSON.stringify(s.view().run.gifts)).not.toContain(q.options[0].v); expect(ev.flat().filter(e => e.e === 'toast').map((e: any) => e.text).join()).not.toContain(ITEMS[q.options[0].v].name); expect(one().give).toBeUndefined(); /* one at a time */
    S.enterRefuge(1); s.run.pending = []; expect(s.handle(1, { a: 'unwrap', id: s.run.gifts![0].id } as any)).toBeNull(); expect(s.run.bag.at(-1)).toMatchObject({ id: q.options[0].v, up: 1 });
  });
  it('a present is never lost when one of them has gone, whoever ends up picking it', () => {
    for (const out of [0, 1]) { const { s, c, one } = at(); full(s, 0); s.run.units.filter(u => u.owner === 1).forEach(u => { u.gear = { weapon: u.gear.weapon }; }); const q = one(), who = 1 - out; expect(q.give).toBe(true); c.players[out]!.online = false; expect(s.handle(who, { a: 'without' })).toBeNull(); expect(s.handle(who, { a: 'pick', id: q.id, opt: q.options[0].id })).toBeNull(); expect(s.run.pending).toEqual([]); expect(s.run.gifts).toMatchObject([{ from: 0, to: 1, item: { id: q.options[0].v } }]); }
  });
  it('and if neither of them needs anything, something they wear gets better', () => {
    const { s, one } = at(); full(s, 0); full(s, 1); let q = one(); for (let i = 0; i < 40 && !q.options.some(o => o.k === 'up'); i++) q = one(); const o = q.options.find(o => o.k === 'up')!; expect(o).toBeTruthy(); expect([q.give, q.options.length]).toEqual([undefined, 3]); const it_ = Object.values(heroOf(s, 0).gear).find(i => i!.uid === o.v)!; expect(s.handle(0, { a: 'pick', id: q.id, opt: o.id })).toBeNull(); expect(it_.up).toBe(1);
    Object.values(heroOf(s, 0).gear).forEach(i => { i!.up = 5; }); expect(one().options.some(z => z.k === 'up')).toBe(false);
  });
  it('the first area is for finding things out, and whoever plays alone keeps what they find', () => { const a = at(0); full(a.s, 0); expect(a.one().give).toBeUndefined(); const b = at(); full(b.s, 0); b.c.solo = true; expect(b.one().give).toBeUndefined(); });
});
