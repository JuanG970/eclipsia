import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, bursts, forecast, itemPower, skillOf, useItem } from '../src/shared/combat';
import { DUOS, ENEMIES, ITEMS, SETS, SKILLS } from '../src/shared/content';
import { leadDesc, ownTurn, PURSE, RUNS } from '../src/shared/content/tricks';
import type { Session } from '../src/shared/session';
import type { Ev, Unit } from '../src/shared/types';
import story from '../src/shared/content/story.json';
import { ctx, field, started, tile, unit } from './helpers';

const heroOf = (s: Session, p: number) => s.run.units.find(u => u.kind === 'hero' && u.owner === p)!, said = (ev: Ev[][], k: string) => ev.flat().filter(e => e.e === k) as any[];
const fight = (seed = 7) => { const { s, ev, c } = started(seed), S = s as any; S.startArea(); s.run.pending = []; s.run.prompt = null; s.run.cast = undefined; S.enterRoom(s.run.floor!.rooms.find(z => z.kind === 'fight')!.id, null); s.run.pending = []; ev.length = 0; return { s, ev, c, S }; };
/** Whether a line is one of the ways there are of saying that. */
const did = (k: 'kills', line: string, n: string) => [story.together.deeds[k]].flat().some(t => line.includes(t.replace('{n}', n)));
/** Everybody on the other side is gone, and somebody makes the last move. */
const win = (s: Session) => { s.run.battle!.obj = { k: 'rout' }; delete s.run.battle!.coming; s.run.flags.bush = 1; s.run.units = s.run.units.filter(u => u.team === 0); s.handle(0, { a: 'wait', u: heroOf(s, 0).id, f: 0 }); };
afterEach(() => { vi.useRealTimers(); });

describe('what the card says is what happens', () => {
  it('a hook says when it drags somebody into the void', () => {
    const m = field(), u = unit('explorador', 0, 1, 1, { mp: 9 }), e = unit('espadachin', 1, 5, 1, { hp: 60 }), c = ctx(m, [u, e]), sk = { ...skillOf({ ...u, known: ['gancho'], skills: ['gancho'] }, 'gancho')! }; tile(m, 3, 1).t = 'void'; const f = forecast(c, u, e, sk, u); expect(f.push).toBe('Falls into the void'); expect(f.lethal).toBe(true);
    tile(m, 3, 1).t = 'stone'; expect(forecast(c, u, e, sk, u).push).toBe('Pulls closer');
  });
  it('the scenery that goes off is counted, with everybody close enough', () => {
    const m = field(), a = unit('hechicero', 0, 3, 3), e = unit('espadachin', 1, 5, 3), far = unit('espadachin', 1, 8, 8), c = { ...ctx(m, [a, e, far]), rough: 2 }; tile(m, 4, 3).o = 'crystal'; const l = bursts(c, [{ x: 4, y: 3 }]); expect(l).toHaveLength(1); expect(l[0].hit.map(h => [h.u.id, h.dmg])).toEqual([[a.id, 7], [e.id, 14]]);
    tile(m, 4, 3).o = 'barrel'; tile(m, 4, 4).o = 'barrel'; expect(bursts(c, [{ x: 4, y: 3 }])).toHaveLength(2); expect(bursts(c, [{ x: 0, y: 0 }])).toHaveLength(0);
  });
  it('things from the bag do what they say under any sky', () => {
    for (const cond of [undefined, 'claro', 'brasas']) for (const [id, own] of [['pocion', true], ['petardo', false]] as const) {
      const a = unit('espadachin', 0, 2, 2, { hp: 1 }), t = unit('espadachin', own ? 0 : 1, 3, 2, { hp: 1, base: { ...a.base, hp: 60 } }), c = ctx(field(), [a, t]); c.battle!.cond = cond; if (!own) t.hp = 60; const was = t.hp, P = itemPower(c, a, id); expect(useItem(c, a, id, 3, 2)).toBeNull(); expect(Math.abs(t.hp - was)).toBe(own ? P.heal : P.dmg);
    }
  });
  it('and a hook does pull', () => { const u = unit('explorador', 0, 1, 1, { mp: 9, skills: ['gancho'], known: ['gancho'] }), e = unit('guardian', 1, 5, 1, { hp: 60, passives: [] }), c = ctx(field(), [u, e]); c.rng.next = () => 0; act(c, u, 'gancho', 5, 1); expect([e.x, e.y]).toEqual([2, 1]); expect(SKILLS.gancho.special).toBe('pull'); });
});

describe('the coward', () => {
  const led = () => { const v = unit('guardian', 1, 4, 4), h = unit('arquero', 0, 1, 1), c = ctx(field(), [v, h]); c.battle!.lead = { k: 'purse', u: v.id }; c.battle!.phase = 1; c.battle!.turn = RUNS; return { v, h, c }; };
  it('stays as long as something holds it there', () => {
    const { v, c } = led(); v.st.push({ id: 'root', n: 1 }); ownTurn(c, v); expect([v.x, v.y]).toEqual([4, 4]); v.st = []; v.moved = v.acted = false; c.battle!.turn++; ownTurn(c, v); expect(c.battle!.lead!.t).toBe(c.battle!.turn + 1); expect(leadDesc(c.battle!.lead!)).toMatch(/running/);
    c.battle!.turn++; v.moved = v.acted = true; ownTurn(c, v); expect(c.units).toContain(v); v.moved = v.acted = false; c.battle!.turn++; ownTurn(c, v); expect(c.units).not.toContain(v);
  });
  it('comes back later in the run with what it took', () => {
    const { s, ev, S } = fight(), id = Object.values(ENEMIES).find(e => e.area === 0 && e.cost >= 3 && !e.trick)!.id; S.ctx().onFlee({ prof: id } as Unit, PURSE); expect(s.run.ran).toMatchObject({ id, gold: PURSE }); win(s); s.run.pending = [];
    S.enterRoom(s.run.floor!.rooms.find(z => z.kind === 'fight' && !z.visited)!.id, null); const b = s.run.battle!; expect(b.lead).toMatchObject({ k: 'purse', g: PURSE }); expect(s.run.units.find(u => u.id === b.lead!.u)!.prof).toBe(id); expect(s.run.ran).toBeUndefined(); expect(said(ev, 'say').length).toBeGreaterThan(0);
  });
});

describe('after a fight', () => {
  it('two people who finish it with the same move at the same moment hear about it', () => {
    vi.useFakeTimers(); const { s, ev } = fight(), r = s.run, k = Object.keys(DUOS)[0]; r.five = { at: Date.now(), by: [false, false], who: 0, sk: k }; win(s); expect(r.battle).toBeNull(); vi.advanceTimersByTime(500); ev.length = 0;
    expect(s.handle(1, { a: 'act', u: heroOf(s, 1).id, skill: k, x: 0, y: 0 })).toBeNull(); expect(said(ev, 'banner')[0]).toMatchObject({ text: 'JINX!' }); expect(r.spark).toBe(100); expect(r.stats.by![1].jinx).toBe(1);
  });
  it('nobody is remembered for the same thing as the other one', () => { const { s, ev } = fight(); s.run.stats.by = { 0: { kills: 1, falls: 1 }, 1: { kills: 1, falls: 1 } }; s.run.battle!.from = {}; delete s.run.battle!.challenge; win(s); const sub = said(ev, 'banner').find(e => e.kind === 'win').sub.split('\n'); expect(did('kills', sub[1], 'one')).toBe(true); expect(sub[2]).toContain(story.together.deeds.falls); });
  it('once the last guardian falls there is nothing left to pick up', () => {
    const { s, ev, S } = fight(), r = s.run; r.area = 2; r.battle!.kind = 'boss'; r.battle!.reward = { gold: 90, xp: 900 }; const g = r.gold; win(s); expect(r.prompt?.kind).toBe('final'); expect(r.pending).toEqual([]); expect(r.gold).toBeGreaterThan(g); expect(said(ev, 'banner')).toHaveLength(0); expect(said(ev, 'toast')).toHaveLength(0); expect(said(ev, 'cine').length).toBeGreaterThan(0); void S;
  });
  it('whoever knocked down the last hero is waiting on another night', () => {
    const { s, c, S } = fight(), id = Object.values(ENEMIES).find(e => e.area === 0 && e.cost >= 3 && !e.trick)!.id, e = unit(id in ENEMIES ? 'guardian' : 'guardian', 1, 0, 0, { prof: id }), h = heroOf(s, 0); s.run.units.push(e); S.ev = [{ e: 'act', u: e.id, skill: 'attack', x: 0, y: 0, f: 0 }, { e: 'dmg', u: h.id, n: 9, hp: 0 }]; s.finish(false); expect(c.meta.foe).toEqual({ id, who: h.name }); expect(SETS[c.meta.word!]).toBeTruthy();
    for (const p of [0, 1]) s.handle(p, { a: 'again' }); for (const p of [0, 1]) s.handle(p, { a: 'ready', v: true }); expect(s.run.word).toBe(c.meta.word); delete c.meta.past; S.startArea(); s.run.pending = []; s.run.prompt = null; S.enterRoom(s.run.floor!.rooms.find(z => z.kind === 'elite')!.id, null); const v = s.run.units.find(u => u.flags?.foe)!; expect(v?.prof).toBe(id); const gold = s.run.gold; S.ctx().onKill(h, v, ''); expect(c.meta.foe).toBeUndefined(); expect(s.run.gold).toBeGreaterThan(gold);
  });
});

describe('talking about it', () => {
  it('advice is remembered, whatever became of it', () => {
    const { s, ev } = started(), q = s.run.pending.find(z => z.player === 0 && z.kind === 'relic')!; s.handle(1, { a: 'point', id: q.id, opt: q.options[1].id }); ev.length = 0; s.handle(0, { a: 'pick', id: q.id, opt: q.options[1].id }); expect(s.run.stats.by![1].advice).toBe(1); expect(said(ev, 'say')).toHaveLength(1);
    const z = s.run.pending.find(w => w.player === 1 && w.kind === 'relic')!; s.handle(0, { a: 'point', id: z.id, opt: z.options[0].id }); s.handle(1, { a: 'pick', id: z.id, opt: z.options[2].id }); expect(s.run.stats.by![1].deaf).toBe(1);
  });
  it('people pay a little for being right about a set, once, and for a new pair of halves', () => {
    const { s, c, S } = fight(), h = heroOf(s, 0), wear = (id: string) => { const it = { uid: 'z' + id, id }; s.run.bag.push(it); S.equip(h, it); }; s.run.battle = null; s.run.word = 'brasa'; c.meta.blends = []; const e = c.meta.ecos; ['brasa_h', 'brasa_b'].forEach(wear); expect(c.meta.ecos).toBe(e); ['glaciar_w', 'glaciar_c'].forEach(wear); expect(c.meta.blends).toEqual(['steam']); expect(c.meta.mixes!.steam.p).toBe(0); expect(c.meta.ecos).toBe(e + 25); wear('brasa_c'); expect(c.meta.ecos).toBe(e + 30); expect(ITEMS.brasa_h.set).toBe('brasa');
  });
});
describe('where they stand', () => {
  const set = (o = {}) => { const m = field(), a = unit('espadachin', 0, 1, 1), b = unit('espadachin', 0, 1, 7, { owner: 1 }), e = unit('espadachin', 1, 2, 1, { hp: 60, f: 2, ...o }); return { m, a, b, e, c: ctx(m, [a, b, e]) }; }, atk = (c: any, u: Unit, e: Unit) => forecast(c, u, e, skillOf(u, 'attack')!, { x: e.x - 1, y: e.y });
  it('somebody who has been slammed is open to the other player, not to the one who did it', () => {
    const plain = set(), off = set({ flags: { off: 1 } }), n = (z: ReturnType<typeof set>, u: Unit) => atk(z.c, u, z.e); expect(n(off, off.b).notes.join()).toContain('Off balance'); expect(n(off, off.a).notes.join()).not.toContain('Off balance'); expect(n(off, off.b).dmg).toBeGreaterThan(n(plain, plain.b).dmg);
  });
  it('height and backs keep their worth as the enemies grow', () => { const near = set({ f: 0 }), far = set({ f: 0 }); far.c.rough = 2; expect(atk(far.c, far.a, far.e).dmg).toBeGreaterThan(atk(near.c, near.a, near.e).dmg); });
  it('nobody falls in the first turn of the very first fight', () => { const { a, e, c } = set(); a.hp = 3; c.battle!.soft = 1; for (let i = 0; i < 6; i++) act(c, e, 'attack', a.x, a.y); expect(a.hp).toBeGreaterThan(0); c.battle!.turn = 2; for (let i = 0; i < 9; i++) act(c, e, 'attack', a.x, a.y); expect(a.hp).toBe(0); });
});
