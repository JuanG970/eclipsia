import { describe, expect, it } from 'vitest';
import { act, doubles, forecast, readies, skillOf, startPhase } from '../src/shared/combat';
import { ENEMIES, SETS, SKILLS } from '../src/shared/content';
import story from '../src/shared/content/story.json';
import type { Session } from '../src/shared/session';
import type { Ev } from '../src/shared/types';
import { ctx, field, started, unit } from './helpers';

const heroOf = (s: Session, p: number) => s.run.units.find(u => u.kind === 'hero' && u.owner === p)!, said = (ev: Ev[][], k: string) => ev.flat().filter(e => e.e === k) as any[];
const fight = (seed = 7) => { const { s, ev, c } = started(seed), S = s as any; S.startArea(); s.run.pending = []; s.run.prompt = null; S.enterRoom(s.run.floor!.rooms.find(z => z.kind === 'fight')!.id, null); s.run.pending = []; ev.length = 0; return { s, ev, c, S }; };

describe('getting something ready', () => {
  it('leaves the hands free once per turn, and only for them', () => {
    const u = unit('guardian', 0, 2, 2), e = unit('guardian', 1, 3, 2), c = ctx(field(), [u, e]), sk = skillOf(u, 'baluarte')!; u.mp = 9; expect(readies(u, sk)).toBe(true); expect(readies(e, sk)).toBe(false);
    act(c, u, 'baluarte', 2, 2); expect([u.acted, u.moved, readies(u, sk)]).toEqual([false, false, false]); act(c, u, 'baluarte', 2, 2); expect(u.acted).toBe(true);
    startPhase(c, 0); expect(readies(u, sk)).toBe(true); act(c, e, 'baluarte', 3, 2); expect(e.acted).toBe(true);
  });
  it('says so on every one of those skills, and on no other', () => { for (const s of Object.values(SKILLS)) expect([s.id, / You can still act\.$/.test(s.desc)]).toEqual([s.id, !!s.quick]); });
  it('done for the other player’s people it fills the gauge, once per turn, and they say thanks', () => {
    const { s, ev } = fight(), a = heroOf(s, 0), b = heroOf(s, 1); s.run.units = [a, b, ...s.run.units.filter(u => u.team)]; a.skills = ['baluarte']; a.mp = 20; a.base.mp = 20; const free = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => ({ x: a.x + x, y: a.y + y })).find(p => !s.run.units.some(u => u.x === p.x && u.y === p.y) && s.run.scene.map.tiles[p.y * s.run.scene.map.w + p.x])!; b.x = free.x; b.y = free.y; const was = s.run.spark || 0;
    expect(s.handle(0, { a: 'act', u: a.id, skill: 'baluarte', x: a.x, y: a.y })).toBeNull(); expect(s.run.spark).toBe(was + 10); expect(said(ev, 'say').some(e => e.u === b.id && story.together.thanks.includes(e.text))).toBe(true); expect(a.acted).toBe(false);
    expect(s.handle(0, { a: 'act', u: a.id, skill: 'baluarte', x: a.x, y: a.y })).toBeNull(); expect(s.run.spark).toBe(was + 10);
  });
});

describe('magic', () => {
  it('lands twice too when the caster is much faster, if it is aimed at one of them', () => {
    const spells = Object.values(SKILLS).filter(s => s.kind === 'attack' && s.stat === 'mag' && !s.duo && !s.hits && !s.enemyOnly), one = spells.find(s => s.shape === 'single')!, many = spells.find(s => s.shape !== 'single')!; expect([doubles(one), doubles(many)]).toEqual([true, false]);
    const u = unit('guardian', 0, 2, 2), e = unit('guardian', 1, 3, 2), c = ctx(field(), [u, e]); u.base.spd = e.base.spd + 6; expect(forecast(c, u, e, one, u).hits).toBe(2); u.base.spd = e.base.spd; expect(forecast(c, u, e, one, u).hits).toBe(1);
  });
});

describe('another night', () => {
  it('somebody from the first two areas has come all the way down, but not on a first evening', () => {
    const cast = (n: number) => { const { s, S } = started(n) as any, z = S || s; s.run.area = 2; return (z.casting(2) as string[]).filter(id => ENEMIES[id].area < 2).length; }; expect(cast(0)).toBe(0); expect([cast(3), cast(4)]).toEqual([1, 1]);
    const { s, S } = fight(4); s.run.area = 2; s.run.battle = null; s.run.units = s.run.units.filter(u => !u.team); S.startArea(); expect(S.foes().some((e: any) => e.area < 2)).toBe(true);
    s.run.cast = s.run.cast!.filter(id => ENEMIES[id].area < 2); S.enterRoom(s.run.floor!.rooms.find(z => z.kind === 'fight')!.id, null); expect(said([S.ev], 'toast').filter(e => e.text.includes(story.back.stray.split('{x}')[1]))).toHaveLength(1);
  });
  it('Pipa has heard that ending before', () => {
    const { c, S } = (q => ({ ...q, S: q.s as any }))(started(4)), night = (n: number, ending?: string) => ({ n, at: 1, diff: 0, area: 2, who: [], ending }), first = (B: any) => B.flat().map((x: any) => x.text.slice(0, 20)); c.meta.book = [night(3, 'devolver'), night(4, 'devolver')]; const [l] = [S.prologue()]; expect(first(story.back.same)).toContain(l[0].text.slice(0, 20));
    c.meta.book = [night(3, 'compartir'), night(4, 'devolver')]; expect(first(story.back.same)).not.toContain(S.prologue()[0].text.slice(0, 20));
  });
  it('she remembers what they told her, and saying it at once is worth half a gauge', () => {
    const { s, S, c, ev } = fight(4), F = story.final, free = F.options.find(o => !('need' in o))!, go = () => { s.run.area = 2; s.run.battle = null; s.run.units = s.run.units.filter(u => !u.team); s.run.spark = 0; s.run.prompt = S.beforehand(); const p = s.run.prompt!; for (const i of [0, 1]) s.handle(i, { a: 'vote', id: p.id, opt: free.id }); return p; };
    S.startArea(); const a = go(); expect(a.text).toBe(F.text); expect([c.meta.said, s.run.battle?.kind, s.run.spark]).toEqual([free.id, 'boss', 0]);
    ev.length = 0; const b = go(); expect(b.text).toContain((F.last as any)[free.id][0]); expect(b.options.find(o => o.id === free.id)!.text).toBe(F.both.text); expect([c.meta.said, s.run.spark]).toEqual(['both', 50]); expect(JSON.stringify(said(ev, 'cine'))).toContain(JSON.stringify(F.both.res.find(t => JSON.stringify(ev).includes(JSON.stringify(t).slice(1, -1)))).slice(1, -1)); expect(go().text).not.toContain((F.last as any)[free.id][0]);
  });
  it('companions make up their own minds until the first guardian has fallen', () => {
    const { s, S } = fight(4), u = s.run.units.find(q => q.kind === 'comp')!, up = (area: number) => { s.run.pending = []; s.run.area = area; u.lvl = 5; S.levelUp(u); return s.run.pending.length; }; expect([up(0), up(1)]).toEqual([0, 1]);
  });
});

it('three pieces of Living Ember keep somebody on their feet', () => { expect(SETS.brasa.b3.mult!.hp).toBeGreaterThan(1); expect(SETS.brasa.b3.mods!.def).toBeGreaterThan(0); });
