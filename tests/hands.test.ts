import { describe, expect, it } from 'vitest';
import { Session } from '../src/shared/session';
import type { Campaign, Ev } from '../src/shared/types';
import { playRun } from './bot';

let mid: Campaign | null = null; playRun(5, { diff: 1, onStep: s => { const b = s.c.run?.battle; if (!mid && b && b.turn > 1 && b.phase === 0 && b.kind === 'fight' && s.c.run!.units.some(q => q.team === 1)) mid = structuredClone(s.c); } });
const at = () => { const c = structuredClone(mid!), ev: Ev[][] = [], s = new Session(c, { emit: e => ev.push(e), save: () => {}, salt: 3 }); c.players.forEach(p => { p!.online = true; }); c.run!.spark = 0; return { c, s, all: () => ev.flat(), r: c.run! }; };

describe('reaching a friend just as a blow lands', () => {
  it('fills the gauge a little, a few times a turn, and changes nothing else', () => {
    const { s, r, all } = at(), u = r.units.find(q => q.team === 0 && q.owner === 1)!, hp = r.units.map(q => q.hp).join(); for (let i = 0; i < 6; i++) expect(s.handle(0, { a: 'brace', u: u.id })).toBeNull();
    expect(r.spark).toBe(12); expect(all().filter(e => e.e === 'brace')).toHaveLength(3); expect(all().find(e => e.e === 'brace')).toMatchObject({ p: 0, u: u.id }); expect(r.units.map(q => q.hp).join()).toBe(hp); expect(r.stats.by![0].caught).toBe(3);
    s.handle(1, { a: 'brace', u: u.id }); expect(r.spark).toBe(16); r.battle!.turn++; s.handle(0, { a: 'brace', u: u.id }); expect(r.spark).toBe(20);
  });
  it('is only for friends, and only in a fight', () => {
    const { s, r, all } = at(), foe = r.units.find(q => q.team === 1)!; s.handle(0, { a: 'brace', u: foe.id }); s.handle(0, { a: 'brace', u: 'nobody' }); expect(r.spark).toBe(0); r.battle = null; expect(s.handle(0, { a: 'brace', u: r.units[0].id })).toBeNull(); expect(all().some(e => e.e === 'brace')).toBe(false);
  });
});
