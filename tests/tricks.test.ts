import { describe, expect, it } from 'vitest';
import { act, alive, forecast, hurt, push, skillOf, stats } from '../src/shared/combat';
import { dread, enemyPhase, setSpawner, threat } from '../src/shared/ai';
import { ENEMIES } from '../src/shared/content';
import { makeEnemy, PRANKS } from '../src/shared/session';
import { ctx, field, started, tile, unit } from './helpers';
import type { Unit } from '../src/shared/types';

const of = (k: string) => Object.values(ENEMIES).find(e => e.trick?.k === k)!.id;
const foe = (id: string, x: number, y: number, o: Partial<Unit> = {}) => Object.assign(makeEnemy(id, 1, { x, y }, id + x + y), o);
/** The two of them in the first fight of an area. */
const fighting = () => { const g = started(), S = g.s as any; S.startArea(); const r = g.c.run!; S.enterRoom(r.floor!.rooms.find(z => z.kind === 'fight')!.id, r.room); if (!r.battle) S.startBattle('fight'); return { ...g, r }; };
const phase = (c: ReturnType<typeof ctx>) => { let n = 0; setSpawner((id, lvl, p) => makeEnemy(id, lvl, p, 'back' + n++)); c.battle!.phase = 1; enemyPhase(c, () => false); };

describe('enemies with a trick', () => {
  it('reaches two tiles, friend or foe, and says beforehand who it gets', () => {
    const id = of('burst'), h = unit('arquero', 0, 4, 1), two = unit('guardian', 0, 2, 4), a = foe(id, 4, 4, { hp: 1 }), out = foe('lobo', 7, 4), c = ctx(field(), [h, two, a, out]), f = forecast(c, h, a, skillOf(h, 'attack')!), n = f.notes.join(); expect(n).toContain(two.name); expect(n).not.toContain(out.name); expect(n).not.toContain('you');
    const x = two.hp; hurt(c, a, 5, { src: h }); expect(two.hp).toBeLessThan(x); expect(out.hp).toBe(out.base.hp); expect(h.hp).toBe(h.base.hp);
  });
  it('goes off like a barrel when it falls, over everybody next to it, and sets off the next one', () => {
    const id = of('burst'), h = unit('arquero', 0, 4, 1), near = unit('guardian', 0, 3, 4), a = foe(id, 4, 4, { hp: 1 }), b = foe(id, 5, 4, { hp: 3 }), far = foe(id, 8, 8), c = ctx(field(), [h, near, a, b, far]), hp = near.hp, f = forecast(c, h, a, skillOf(h, 'attack')!);
    expect(f.lethal).toBe(true); expect(f.notes.join()).toContain('Explodes'); hurt(c, a, 5, { src: h });
    expect(c.units.includes(a)).toBe(false); expect(c.units.includes(b)).toBe(false); expect(near.hp).toBeLessThan(hp); expect(far.hp).toBe(far.base.hp); expect(c.ev.filter(e => e.e === 'fx' && e.k === 'boom')).toHaveLength(2);
  });
  it('makes no noise when it falls into the void', () => {
    const m = field(); tile(m, 5, 4).t = 'void'; const h = unit('guardian', 0, 3, 4), a = foe(of('burst'), 4, 4), c = ctx(m, [h, a]); push(c, a, 0, 1, h); expect(c.units.includes(a)).toBe(false); expect(c.ev.some(e => e.e === 'fx' && e.k === 'boom')).toBe(false);
  });
  it('comes back once, with half its health, only while the other one stands', () => {
    const id = of('twin'), h = unit('guardian', 0, 0, 0), a = foe(id, 4, 4, { flags: { twin: 1 } }), b = foe(id, 6, 6, { flags: { twin: 1 } }), c = ctx(field(), [h, a, b]); a.hp = 1; h.x = 3; h.y = 4;
    expect(forecast(c, h, a, skillOf(h, 'attack')!).notes.join()).toContain('Comes back'); hurt(c, a, 5, { src: h }); expect(c.battle!.back).toHaveLength(1); h.hp = 999; phase(c);
    const back = c.units.find(u => u.flags?.back)!; expect(back.hp).toBe(Math.ceil(back.base.hp / 2)); expect(c.battle!.back).toBeUndefined(); hurt(c, back, 99, { src: h }); expect(c.battle!.back).toBeUndefined();
    const d = ctx(field(), [h, foe(id, 4, 4, { flags: { twin: 1 } }), foe(id, 6, 6, { flags: { twin: 1 } })]); for (const u of d.units.slice(1)) hurt(d, u, 99, { src: h }); expect(d.units).toHaveLength(1); phase(d); expect(d.units).toHaveLength(1);
  });
  it('never attacks, runs away, and hurts whoever is still on its marks, on either side', () => {
    const h = unit('guardian', 0, 1, 1), g = unit('sanador', 0, 7, 1), b = foe(of('toll'), 3, 1), c = ctx(field(), [h, g, b]), hp = h.hp; h.reaction = g.reaction = undefined; expect(dread(c, b)).toEqual([]); expect(threat(c, b).size).toBe(0);
    phase(c); expect(h.hp).toBe(hp); expect(Math.min(...[h, g].map(u => Math.abs(u.x - b.x) + Math.abs(u.y - b.y)))).toBeGreaterThan(2); const t = c.battle!.tele[0]; expect(t.all).toBe(true); expect(t.tiles.some(p => p.x === h.x && p.y === h.y) && t.tiles.some(p => p.x === g.x && p.y === g.y)).toBe(true);
    const fool = foe('lobo', h.x, h.y + 1); c.units.push(fool); h.x = 4; h.y = 7; const g0 = g.hp, f0 = fool.hp; c.battle!.turn++; phase(c); expect(h.hp).toBeLessThanOrEqual(hp); expect(g.hp).toBeLessThan(g0); expect(fool.hp).toBeLessThan(f0);
  });
  it('gives every veteran something the numbers already show', () => {
    for (const e of Object.values(ENEMIES).filter(q => q.w > 0 && q.cost >= 3 && (!q.trick || q.trick.k === 'burst'))) expect(makeEnemy(e.id, 5, { x: 0, y: 0 }, 'v', 1, true).reaction, e.id).toBeTruthy();
    const h = unit('guardian', 0, 3, 4), v = makeEnemy('tronco', 1, { x: 4, y: 4 }, 'v', 1, true), c = ctx(field(), [h, v]); expect(v.reaction).toBe('espinas'); v.f = 0; const f = forecast(c, h, v, skillOf(h, 'attack')!), hp = h.hp; expect(f.thorns).toBeGreaterThan(0); h.base.skl = 50; expect(act(c, h, 'attack', 4, 4)).toBeFalsy(); expect(h.hp).toBeLessThanOrEqual(hp - f.thorns!);
  });
});

describe('from the ground', () => {
  it('lets a hero who is down throw one snowball a turn, that stings and turns heads', () => {
    const { s, r } = fighting(); const h = r.units.find(u => u.kind === 'hero' && u.owner === 0)!, e = r.units.find(u => u.team === 1)!; e.hp = e.base.hp = 50; e.f = 0; const other = r.units.find(u => u.team === 1 && u !== e);
    expect(alive(h)).toBe(true); s.handle(0, { a: 'snow', u: e.id }); expect(e.hp).toBe(50); h.hp = 0; h.down = true; h.acted = h.moved = true; (s as any).thrown = [0, 0];
    expect(s.handle(0, { a: 'snow', u: e.id })).toBeFalsy(); expect(e.hp).toBe(49); expect(r.battle!.once!.below0).toBe(r.battle!.turn); (s as any).thrown = [0, 0]; s.handle(0, { a: 'snow', u: (other || e).id }); expect(e.hp).toBe(49);
  });
  it('holds out for as long as it says, whether or not anybody is left', () => {
    const { s, r } = fighting(); r.battle!.obj = { k: 'survive', turns: 3 }; r.battle!.coming = undefined; r.battle!.turn = 1; r.units = r.units.filter(u => u.team === 0); const V = () => (s as any).verdict(); expect(V()).toBe(null); r.battle!.turn = 3; expect(V()).toBe('win'); void stats;
  });
});

describe('pictures of the two of them', () => {
  const shots = (ev: any[][], k: string) => ev.flat().filter(e => e.e === k);
  it('counts down only once both of them are looking, or when somebody gets tired of waiting', () => {
    const { s, ev } = started(); s.handle(0, { a: 'posed' }); s.handle(0, { a: 'posed' }); expect(shots(ev, 'snap')).toHaveLength(0); s.handle(1, { a: 'posed' }); expect(shots(ev, 'snap')).toHaveLength(1);
    s.handle(1, { a: 'posed' }); expect(shots(ev, 'snap')).toHaveLength(1); s.handle(1, { a: 'posed', now: true }); expect(shots(ev, 'snap')).toHaveLength(2);
  });
  it('doesn’t wait for a phone that is asleep', () => { const { s, c, ev } = started(); c.players[1]!.online = false; s.handle(0, { a: 'posed' }); expect(shots(ev, 'snap')).toHaveLength(1); const g = started(); g.c.players[1]!.dozing = true; g.s.handle(0, { a: 'posed' }); expect(shots(g.ev, 'snap')).toHaveLength(1); });
  it('only knows its own pranks', () => { const { s, ev } = started(); for (const k of [...PRANKS, 'x', 3 as any]) s.handle(0, { a: 'prank', k }); expect(shots(ev, 'prank').map(e => e.k)).toEqual([...PRANKS]); });
});

describe('nobody misses the end of a guardian', () => {
  const won = () => { const g = started(), S = g.s as any; S.startArea(); const r = g.c.run!; S.enterRoom(r.floor!.rooms.find(z => z.kind === 'boss')!.id, r.room); if (!r.battle) S.startBattle('boss'); r.pending = []; r.units.find(u => u.boss)!.hp = 0; r.units = r.units.filter(u => u.team === 0); return { ...g, S, r }; };
  it('answers a slow reader at once when the other one has already taken theirs', () => {
    const { s, S, ev } = won(); S.endBattle('win'); s.handle(0, { a: 'posed' }); s.handle(0, { a: 'posed', now: true }); const n = () => ev.flat().filter(e => e.e === 'snap').length; expect(n()).toBe(1); s.handle(1, { a: 'posed' }); expect(n()).toBe(2); s.handle(1, { a: 'posed' }); expect(n()).toBe(2);
  });
  it('tells the story again to a phone that was reloaded before the picture, and only to that one', () => {
    const { s, S } = won(); expect(s.missed(0)).toEqual([]); S.endBattle('win'); expect(s.missed(1).map(e => e.e)).toEqual(['cine', 'photo']); s.handle(0, { a: 'posed' }); expect(s.missed(0)).toEqual([]); expect(s.missed(1)).toHaveLength(2); s.handle(1, { a: 'posed' }); expect(s.missed(1)).toEqual([]);
  });
  it('counts as a win when everybody falls at once', () => {
    const { c, S, r } = won(); r.units.filter(u => u.kind === 'hero').forEach(u => { u.hp = 0; u.down = true; }); expect(S.verdict()).toBe('win'); S.endBattle('win'); expect(c.stage).toBe('run'); expect(r.units.every(u => !u.down && u.hp > 0)).toBe(true); expect(r.battle).toBeNull();
  });
});
