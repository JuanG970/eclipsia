import { describe, expect, it } from 'vitest';
import { setSpawner } from '../src/shared/ai';
import { alive } from '../src/shared/combat';
import { dist, haven } from '../src/shared/grid';
import { mend } from '../src/shared/mend';
import { Session } from '../src/shared/session';
import type { Campaign, Ev } from '../src/shared/types';
import { playRun } from './bot';

/** What a few whole evenings asked for, and one room saved at the start of each kind of fight. */
const asked: string[][] = [], rooms: Partial<Record<string, Campaign>> = {}, behind: number[] = []; const reach: number[] = [];
for (let seed = 1; seed <= 8; seed++) {
  const l: string[] = []; let at = '', turn = 0, seen = new Set<string>(); asked.push(l);
  playRun(seed, { diff: 0, onStep: s => {
    const r = s.c.run, b = r?.battle; if (!r || !b || b.kind !== 'fight') { at = ''; return; } const id = `${r.area}/${r.room}`, foes = r.units.filter(u => u.team === 1);
    if (id !== at) { at = id; turn = b.turn; seen = new Set(foes.map(u => u.id)); l.push(b.obj.k); if (b.obj.k === 'escape') reach.push(haven(r.scene.map, b.obj).length); if (b.phase === 0 && b.turn === 1) rooms[b.obj.k] ??= structuredClone(s.c); }
    if (b.turn !== turn) { turn = b.turn; if (b.obj.k === 'escape') for (const f of foes.filter(u => !seen.has(u.id))) behind.push(Math.min(...r.units.filter(u => u.team === 0 && alive(u)).map(u => dist(u, f)))); foes.forEach(u => seen.add(u.id)); }
  } });
}
function open(k: string) { const c = structuredClone(rooms[k]!), ev: Ev[][] = [], s = new Session(c, { emit: e => ev.push(e), save: () => {}, salt: 5 }), r = c.run!; return { c, s, r, b: r.battle!, S: s as any, us: r.units.filter(u => u.team === 0), ev }; }

describe('what a fight asks for', () => {
  it('an open seal lets somebody in every turn, or every other turn on a first evening', () => {
    const more = (runs: number) => { const { c, s, r, us } = open('seals'); c.meta.runs = runs; for (const u of us) u.hp = u.base.hp = 500; r.units = [...us, r.units.find(u => u.team === 1)!]; const old = r.units.at(-1)!; old.base.hp = old.hp = 500;
      const n: number[] = []; for (let k = 0; k < 2 && r.battle; k++) { const was = new Set(r.units.map(u => u.id)); for (const p of [0, 1]) if (r.battle?.phase === 0) s.handle(p, { a: 'end' }); const l = r.units.filter(u => u.team === 1 && !was.has(u.id)); n.push(l.length); } return n; };
    expect(more(3)).toEqual([1, 1]); expect(more(1)).toEqual([1, 0]);
  });
  it('changes from one to the next, and all four come up', () => { for (const l of asked) l.forEach((k, i) => i && !(k === 'rout' && l[i - 1] === 'rout' && i === 1) && expect(k, l.join()).not.toBe(l[i - 1])); expect(new Set(asked.flat())).toEqual(new Set(['rout', 'seals', 'survive', 'escape'])); });
  it('the light has room for everybody', () => { expect(reach.length).toBeGreaterThan(3); expect(Math.min(...reach)).toBeGreaterThanOrEqual(8); });
  it('whoever comes from behind is never right on top of anybody', () => { expect(behind.length).toBeGreaterThan(3); expect(behind.filter(d => d < 1)).toEqual([]); });
});
describe('getting everybody to the light', () => {
  it('takes both heroes, or whoever is left of them', () => {
    const { r, b, S, us } = open('escape'), z = haven(r.scene.map, b.obj as any); expect(S.verdict()).toBeNull(); us.forEach((u, i) => { u.x = z[i].x; u.y = z[i].y; }); expect(S.verdict()).toBe('win');
    const away = r.scene.starts.find(p => !z.some(q => q.x === p.x && q.y === p.y))!; const heroes = us.filter(u => u.kind === 'hero'); Object.assign(us.find(u => u.kind === 'comp')!, away); expect(S.verdict()).toBe('win'); Object.assign(heroes[1], away); expect(S.verdict()).toBeNull(); heroes[1].down = true; heroes[1].hp = 0; expect(S.verdict()).toBe('win');
  });
  it('or nobody left to run from, once the first turn is over', () => { const { r, b, S } = open('escape'); r.units = r.units.filter(u => u.team === 0); expect(S.verdict()).toBeNull(); b.turn = 2; expect(S.verdict()).toBe('win'); });
  it('a light that isn’t there any more is just a fight', () => { const { c, b } = open('escape'); Object.assign(b.obj, { x: 99, y: 99 }); mend(c); expect(c.run!.battle!.obj.k).toBe('rout'); });
});
describe('holding out', () => {
  it('ends when the time is up, or when nobody is left and nobody else gets in', () => {
    const { r, b, S } = open('survive'); expect(S.verdict()).toBeNull(); b.turn = 4; expect(S.verdict()).toBe('win'); b.turn = 1; r.units = r.units.filter(u => u.team === 0); delete b.coming; expect(S.verdict()).toBeNull(); S.bar(S.ctx()); expect(b.coming).toHaveLength(2); expect(S.verdict()).toBeNull();
    const us = r.units.slice(0, 2); us.forEach((u, i) => Object.assign(u, b.coming![i])); expect(S.verdict()).toBe('win'); us[0].x = 0; us[0].y = 0; b.turn = 3; delete b.coming; S.bar(S.ctx()); expect(b.coming).toBeUndefined(); expect(S.verdict()).toBe('win');
  });
  it('lets two in through every way that nobody is standing in, and none past anybody', () => {
    const { r, b, S } = open('survive'); r.diff = 1; b.turn = 1; delete b.coming; r.units = r.units.filter(u => u.team === 0); S.bar(S.ctx()); const [x] = b.coming!; Object.assign(r.units[0], x); const g = r.gold; setSpawner((id, l, q) => S.make(id, l, q)); S.arrive(S.ctx()); expect(r.units.filter(u => u.team === 1)).toHaveLength(2); expect(r.gold).toBeGreaterThan(g); expect(b.coming).toBeUndefined();
  });
});
describe('a message sent twice', () => {
  it('is only said once', () => { const { c, s } = open('rout'), n = c.chat.length; s.handle(0, { a: 'chat', text: 'help', k: 'abc' }); s.handle(0, { a: 'chat', text: 'help', k: 'abc' }); s.handle(1, { a: 'chat', text: 'no' }); s.handle(1, { a: 'chat', text: 'no' }); expect(c.chat.slice(n).map(m => m.text)).toEqual(['help', 'no', 'no']); });
});
describe('an ordinary door', () => {
  it('answers for itself, and the ones that matter don’t', () => {
    const easy: string[] = [], hard: string[] = []; for (let seed = 20; seed < 24; seed++) playRun(seed, { diff: 0, onStep: s => { const q = s.c.run?.prompt; if (q?.kind === 'travel' || q?.kind === 'depart') (q.easy ? easy : hard).push(q.art || q.kind); } });
    expect(easy.length).toBeGreaterThan(0); expect(easy.every(k => k === 'travel')).toBe(true); expect(hard).toContain('lair'); expect(hard).toContain('depart');
  }, 20_000);
});
