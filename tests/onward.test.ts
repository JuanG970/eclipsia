import { describe, expect, it } from 'vitest';
import { maxHp } from '../src/shared/combat';
import { PRIZES, VOWS } from '../src/shared/content';
import { mend } from '../src/shared/mend';
import { HOME, potOf, Session } from '../src/shared/session';
import type { Campaign, Ev } from '../src/shared/types';
import { playRun } from './bot';

/** A run that somebody has won, on the last page. */
let won: Campaign | null = null; for (let seed = 1; !won && seed < 40; seed++) { let c: Campaign | undefined; const r = playRun(seed, { diff: 0, onStep: s => { c = s.c; } }); if (r.win) won = structuredClone(c!); }
function open(solo = false) { const c = structuredClone(won!), ev: Ev[][] = []; if (solo) { c.solo = true; c.players = [c.players[0]]; } const s = new Session(c, { emit: e => ev.push(e), save: () => {}, salt: 3 }); return { c, s, ev, S: s as any }; }
const on = () => { const g = open(); g.s.handle(0, { a: 'stay' }); g.s.handle(1, { a: 'stay' }); return g; };

describe('going on after a win', () => {
  it('takes both, and what they won stays won', () => {
    const { c, s } = open(), was = structuredClone(c.meta), bag = c.more!.bag.length, kit = c.more!.units.map(u => u.name + u.lvl); expect(s.view().more).toBe(true); s.handle(0, { a: 'stay' }); expect(c.stage).toBe('end'); s.handle(1, { a: 'stay' });
    expect(c.stage).toBe('run'); const r = c.run!; expect(c.more).toBeUndefined(); expect(r.deep).toBe(1); expect([r.area, r.place]).toEqual([0, 'refuge']); expect(r.units.map(u => u.name + u.lvl)).toEqual(kit); expect(r.bag.length).toBe(bag); for (const u of r.units) { expect(u.hp).toBe(maxHp(u)); expect(u.down).toBe(false); }
    expect(c.meta.wins).toBe(was.wins); expect(c.meta.ecos).toBe(was.ecos); expect(c.meta.endings).toEqual(was.endings); expect(r.stats.kills).toBe(0);
  });
  it('changing one’s mind counts, and a new run leaves them behind', () => { const { c, s } = open(); s.handle(0, { a: 'stay' }); s.handle(0, { a: 'again' }); s.handle(1, { a: 'stay' }); expect(c.stage).toBe('end'); s.handle(1, { a: 'again' }); expect(c.stage).toBe('lobby'); expect(c.more).toBeUndefined(); expect(s.handle(0, { a: 'stay' })).toBeTruthy(); });
  it('nobody can stay after losing', () => { const { c, s, S } = on(); S.finish(false); expect(c.stage).toBe('end'); expect(c.more).toBeUndefined(); expect(s.handle(0, { a: 'stay' })).toBeTruthy(); });
  it('works alone', () => { const { c, s } = open(true); s.handle(0, { a: 'stay' }); expect(c.stage).toBe('run'); expect(c.run!.deep).toBe(1); });
  it('survives being saved and closed on the last page', () => { const { c } = open(), z = JSON.parse(JSON.stringify(c)) as Campaign; z.more!.bag.push({ uid: 'q', id: 'nope' }); mend(z); expect(z.more!.bag.some(i => i.id === 'nope')).toBe(false); z.stage = 'lobby'; mend(z); expect(z.more).toBeUndefined(); });
});
describe('each hour', () => {
  it('asks for something from the second one on, and keeps it', () => {
    const { c, s, S } = on(), r = c.run!; r.pending = []; S.enterRefuge(1); r.deep = 2; r.pending = []; s.handle(0, { a: 'exit', to: 'depart' }); s.handle(1, { a: 'vote', id: r.prompt!.id, opt: 'si' }); const q = r.prompt!; expect(q.data.toll).toBe(1); expect(q.options[0].id).toBe(HOME); expect(q.options).toHaveLength(3); expect(mend(c)).toEqual([]); expect(r.prompt).toBeTruthy();
    const pick = q.options[1].id; s.handle(0, { a: 'vote', id: q.id, opt: pick }); s.handle(1, { a: 'vote', id: q.id, opt: pick }); expect(r.vows).toContain(pick); expect(VOWS[pick]).toBeTruthy(); expect(r.place).toBe('dungeon'); expect(r.floor!.rooms.filter(n => +n.id.slice(1) < 7)).toHaveLength(5);
  });
  it('can be the last one: they walk home with all of it', () => {
    const at = (deep: number, opt: number) => { const { c, s, S } = on(), r = c.run!; r.pending = []; r.deep = deep; r.vows = []; const was = c.meta.ecos; S.toll(); const q = r.prompt!, id = q.options.at(opt)!.id; s.handle(0, { a: 'vote', id: q.id, opt: id }); s.handle(1, { a: 'vote', id: q.id, opt: id }); return { c, S, r, got: () => c.meta.ecos - was }; };
    const a = at(4, 0); expect(a.c.stage).toBe('end'); expect(a.c.end!.home).toBe(true); expect(a.c.end!.deep).toBe(3); expect(a.got()).toBe(potOf({ deep: 4, diff: a.r.diff, vows: [] })); expect(a.c.meta.book!.at(-1)!.home).toBe(true); expect(a.c.meta.deep).toBe(3); expect(a.c.end!.text).not.toContain('{'); expect(a.c.end!.how).toBeUndefined();
    const b = at(4, 1); expect(b.c.stage).toBe('run'); b.r.vows = []; b.S.finish(false); expect(b.got()).toBeLessThan(a.got()); expect(b.got()).toBeGreaterThanOrEqual(Math.floor(a.got() / 2)); expect(b.c.end!.deep).toBe(4);
  });
  it('finds something in the snow every other hour, and it is only theirs if they carry it home', () => {
    const at = (home: boolean) => { const { c, S } = on(), r = c.run!; c.meta.prizes = []; r.pending = []; r.vows = []; r.deep = 2; S.toll(); expect(r.haul).toEqual([]); const k = r.lure!; expect(PRIZES[k]).toBeTruthy(); expect(r.prompt!.text.toLowerCase()).toContain(PRIZES[k].name.toLowerCase()); r.deep = 3; S.toll(); expect(r.haul).toEqual([k]); expect(r.lure).toBeUndefined(); expect(r.prompt!.options[0].tag!.toLowerCase()).toContain(PRIZES[k].name.toLowerCase()); expect(mend(c)).toEqual([]); c.meta.runs = 5; S.finish(false, undefined, home); return { c, k }; };
    const a = at(true); expect(a.c.meta.prizes).toEqual([a.k]); expect(a.c.end!.haul).toEqual([a.k]); const b = at(false); expect(b.c.meta.prizes).toEqual([]); expect(b.c.end!.haul).toBeUndefined(); expect(b.c.meta.cards![2].prize).toBe(b.k); expect(b.c.end!.news!.join(' ')).toContain(PRIZES[b.k].name);
  });
  it('still asks when there is nothing left to take', () => {
    const { c, s, S } = on(), r = c.run!; r.pending = []; r.deep = 9; r.vows = Object.keys(VOWS); S.toll(); expect(r.prompt!.options.map(o => o.id)).toEqual([HOME, 'mas']); expect(mend(c)).toEqual([]); const id = r.prompt!.id; s.handle(0, { a: 'vote', id, opt: 'mas' }); s.handle(1, { a: 'vote', id, opt: 'mas' }); expect(r.place).toBe('dungeon'); expect(r.vows).toHaveLength(Object.keys(VOWS).length);
  });
  it('is harder than the one before, and none of them ends the story again', () => {
    const { S, c } = on(), r = c.run!, boss = (deep: number, area: number) => { r.deep = deep; r.area = area; r.pending = []; r.prompt = null; S.startArea(); const n = r.floor!.rooms.find(q => q.kind === 'boss')!; S.enterRoom(n.id, null); const b = r.units.find(u => u.boss)!; return b; };
    const last: Record<string, number> = {}; for (let d = 1; d < 8; d++) { const b = boss(d, 0); expect(b.base.hp).toBeGreaterThan(last[b.prof] || 0); last[b.prof] = b.base.hp; expect(r.battle).toBeTruthy(); r.battle = null; r.units = r.units.filter(u => u.team === 0); }
    boss(3, 2); expect(r.prompt).toBeNull(); r.units = r.units.filter(u => u.team === 0); S.endBattle('win'); expect(r.prompt).toBeNull(); expect(r.scene.exits.some(e => e.to === 'refuge')).toBe(true); expect(c.stage).toBe('run');
  });
  it('counts, and the longest night is remembered', () => {
    const { c, S } = on(); c.run!.deep = 4; S.finish(false); expect(c.end!.deep).toBe(4); expect(c.end!.title).toContain('4'); expect(c.end!.text).not.toContain('{'); expect(c.meta.deep).toBe(4); expect(c.meta.book!.at(-1)!.deep).toBe(4); expect(c.end!.win).toBe(false);
  });
  it('somebody dies in the end', () => { let n = 0; for (let seed = 1; seed < 13 && n < 2; seed++) { const r = playRun(seed, { diff: 0, deep: true }); expect(r.errors).toEqual([]); if (r.deep) { n++; expect(r.deep).toBeLessThan(15); } } expect(n).toBeGreaterThan(0); }, 30_000);
});
