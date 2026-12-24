import { describe, expect, it } from 'vitest';
import { act, duos, DUO_REACH, forecast, skillOf, targetsOf, validAct } from '../src/shared/combat';
import { DUOS, PROFS } from '../src/shared/content';
import type { Ctx } from '../src/shared/combat';
import type { Session } from '../src/shared/session';
import type { Prompt, Unit } from '../src/shared/types';
import { ctx, field, started, unit } from './helpers';

/** One profession for each kind of weapon. */
const of = (a: string) => Object.values(PROFS).find(p => p.aspect === a)!.id;
const near = (a: Unit, b: Unit) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
/** Two heroes of different players in the middle of a field, and enemies around a point. */
const scene = (pa: string, pb: string, foes: [number, number][], o: { spark?: number; owner?: number } = {}) => { const a = unit(of(pa), 0, 2, 4), b = unit(of(pb), 0, 2, 6, { owner: o.owner ?? 1 }), e = foes.map(([x, y]) => unit('espadachin', 1, x, y)); e.forEach(q => { q.hp = q.base.hp = 400; }); const c: Ctx & { ev: any[] } = ctx(field(12, 12), [a, b, ...e]); c.spark = o.spark ?? 100; return { a, b, e, c }; };

describe('acting as one', () => {
  it('has something for every pair of weapon kinds, whoever starts it', () => {
    for (const x of ['filo', 'alcance', 'arcano']) for (const y of ['filo', 'alcance', 'arcano']) { const { a, b, c } = scene(x, y, [[4, 4]]), k = duos(c, a); expect(k.length, x + y).toBe(1); expect(k[0].by).toBe(b); expect(duos(c, b)[0].sk.id).toBe(k[0].sk.id); }
  });
  it('needs a full gauge, the other player and no more than a few tiles between them', () => {
    const { a, b, c } = scene('filo', 'filo', [[3, 4]], { spark: 99 }); expect(validAct(c, a, 'duo_ff', 3, 4)).toBeTruthy(); c.spark = 100; expect(validAct(c, a, 'duo_ff', 3, 4)).toBeNull();
    b.y = 4 + DUO_REACH + 1; expect(near(a, b)).toBeGreaterThan(DUO_REACH); expect(validAct(c, a, 'duo_ff', 3, 4)).toBeTruthy(); b.y = 6; b.down = true; expect(validAct(c, a, 'duo_ff', 3, 4)).toBeTruthy(); b.down = false; expect(validAct(c, a, 'duo_fa', 3, 4)).toBeTruthy(); expect(validAct(c, a, 'duo_ff', 5, 8)).toBeTruthy();
    const own = scene('filo', 'filo', [[3, 4]]); own.c.units.push(unit('espadachin', 0, 3, 5)); expect(duos(own.c, own.a).every(d => d.by.owner === 1)).toBe(true); expect(duos(own.c, own.e[0])).toEqual([]);
    const alone = scene('filo', 'filo', [[3, 4]], { owner: 0 }); expect(duos(alone.c, alone.a)[0].by).toBe(alone.b);
  });
  it('does what the preview says, never misses, never gets hit back and never hurts a friend', () => {
    for (const [id, x, y, at] of [['duo_ff', 'filo', 'filo', [3, 4]], ['duo_fl', 'filo', 'alcance', [3, 4]], ['duo_fa', 'filo', 'arcano', [4, 4]], ['duo_ll', 'alcance', 'alcance', [4, 4]], ['duo_la', 'arcano', 'alcance', [4, 4]], ['duo_aa', 'arcano', 'arcano', [4, 4]]] as [string, string, string, [number, number]][]) {
      const { a, b, e, c } = scene(x, y, [at, [at[0] + 1, 4], [at[0], 5]]), pal = unit('espadachin', 0, 5, 5, { owner: 1 }); c.units.push(pal); const sk = skillOf(a, id)!; expect(validAct(c, a, id, at[0], at[1]), id).toBeNull();
      const t = targetsOf(c, a, sk, a, { x: at[0], y: at[1] }), want = t.map(q => [q.id, forecast(c, a, q, sk).dmg, forecast(c, a, q, sk).counter]), hp = [a.hp, b.hp, pal.hp]; act(c, a, id, at[0], at[1]);
      expect(t.every(q => q.team === 1), id).toBe(true); expect(t.length, id).toBeGreaterThan(id === 'duo_ff' ? 0 : 1); for (const [u, n, k] of want) { expect(k, id).toBeUndefined(); expect(c.ev.some(q => q.e === 'dmg' && q.u === u && (q.n === n || q.n === (n as number) * 2)), id).toBe(true); }
      expect(c.ev.some(q => q.e === 'miss')).toBe(false); expect([a.hp, b.hp, pal.hp]).toEqual(hp); expect(a.acted).toBe(true); expect(b.acted).toBe(false); expect(c.ev.some(q => q.e === 'duo' && q.u === a.id && q.by === b.id)).toBe(true); void e;
    }
  });
  it('gives health back at sunrise and hits harder than either of them alone', () => {
    const { a, b, e, c } = scene('arcano', 'arcano', [[4, 4]]); a.hp = b.hp = 5; act(c, a, 'duo_aa', 4, 4); expect(a.hp).toBeGreaterThan(5); expect(b.hp).toBeGreaterThan(5); expect(e[0].hp).toBeLessThan(400);
    const s = scene('filo', 'filo', [[3, 4]]); expect(forecast(s.c, s.a, s.e[0], skillOf(s.a, 'duo_ff')!).dmg).toBeGreaterThan(forecast(s.c, s.a, s.e[0], skillOf(s.a, 'attack')!).dmg * 2);
  });
  it('fills up by helping each other, tells both of them once, and is empty after using it', () => {
    const { s, ev } = started(), fight = (z: Session) => { z.run.pending = []; z.run.prompt = null; z.handle(0, { a: 'exit', to: 'depart' }); z.handle(1, { a: 'vote', id: z.run.prompt!.id, opt: 'si' }); const q = z.run.prompt as Prompt | null; if (q) [0, 1].forEach(p => z.handle(p, { a: 'vote', id: q.id, opt: q.options[0].id })); const n = z.run.floor!.rooms.find(q => q.kind === 'fight')!; z.run.pending = []; z.run.prompt = null; z.enterRoom(n.id, null); }; fight(s);
    s.run.battle!.obj = { k: 'rout' }; const r = s.run, us = r.units.filter(u => u.team === 0), a = us.find(u => u.owner === 0 && u.kind === 'hero')!, b = us.find(u => u.owner === 1 && u.kind === 'hero')!, foe = r.units.find(u => u.team === 1)!; r.scene.map.tiles.forEach(t => { t.t = 'stone'; t.h = 1; delete t.o; delete t.s; }); r.units.forEach((u, i) => { u.x = i % r.scene.map.w; u.y = r.scene.map.h - 1; }); [a.x, a.y, b.x, b.y, foe.x, foe.y] = [2, 2, 2, 3, 4, 2]; foe.hp = foe.base.hp = 500;
    expect(r.spark || 0).toBe(0); r.spark = 95; const id = duos(s.ctx(), a)[0].sk.id; expect(s.handle(0, { a: 'act', u: a.id, skill: id, x: 4, y: 2 })).toBeTruthy(); expect(s.handle(0, { a: 'toss', u: a.id, who: b.id, x: 3, y: 2 })).toBeNull(); expect(r.spark).toBe(100); expect(ev.at(-1)!.filter(e => e.e === 'toast' && /Together is ready/.test(e.text)).length).toBe(1);
    expect(s.handle(1, { a: 'act', u: b.id, skill: id, x: foe.x, y: foe.y })).toBeNull(); expect(r.spark).toBe(0); expect(r.stats.by![1].duo).toBe(1); expect(foe.hp).toBeLessThan(500); expect(s.view().run.spark).toBe(0);
    s.handle(0, { a: 'clap' }); s.handle(0, { a: 'clap' }); expect(r.spark).toBe(0); s.handle(1, { a: 'clap' }); expect(r.spark).toBe(30); expect(ev.at(-1)).toMatchObject([{ e: 'five' }]); s.handle(0, { a: 'clap' }); s.handle(1, { a: 'clap' }); expect(r.spark).toBe(30);
    r.spark = 0; r.five = { at: Date.now() - 60000, by: [false, false] }; s.handle(1, { a: 'clap' }); expect(r.spark).toBe(0); // nobody raised a hand in time
    r.five = { at: Date.now() - 300000, up: Date.now() - 200000, by: [true, false] }; s.handle(1, { a: 'clap' }); expect(ev.at(-1)![0]).toMatchObject({ e: 'five' }); expect(r.stats.by![0].arm).toBe(3); // but a raised hand waits
    r.five = { at: Date.now(), by: [true, false] }; s.finish(false); expect(r.stats.by![0].hang).toBe(1);
  });
  it('is described well enough to choose it', () => { for (const d of Object.values(DUOS)) { expect(d.desc.length).toBeGreaterThan(20); expect(d.sure).toBe(true); expect(d.mp).toBe(0); } });
});
