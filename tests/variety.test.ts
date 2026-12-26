import { describe, expect, it } from 'vitest';
import { act, doubles, forecast, maxHp, skillOf, stats, twistFits } from '../src/shared/combat';
import { ITEMS, SKILLS, TWISTS, VOWS } from '../src/shared/content';
import { MOODS, moody } from '../src/shared/content/bosses';
import { mend } from '../src/shared/mend';
import { MAX_ACTIVE, makeEnemy, UNLOCKS, type Session } from '../src/shared/session';
import type { Campaign, Pending, Prompt } from '../src/shared/types';
import { ctx, field, started, unit } from './helpers';

const last = (ev: any[][], k: string) => ev.flat().filter(e => e.e === k).pop();
const options = (s: Session, u: any) => { return (s as any).levelOptions(u) as Pending['options']; };
/** The same group after a run, back at the table. */
function lobby(c: Campaign, wins = 1) { c.stage = 'lobby'; c.run = null; c.end = null; c.meta.wins = wins; c.players.forEach(p => { p!.ready = false; }); }
const go = (s: Session) => { s.handle(0, { a: 'ready', v: true }); s.handle(1, { a: 'ready', v: true }); };

describe('twists', () => {
  it('only touch the skill they were learned for', () => {
    const u = unit('espadachin', 0, 1, 1), [a, b] = u.skills, was = skillOf(u, a)!, other = skillOf(u, b)!; u.mods = { [a]: ['far', 'heavy', 'shove'] }; const now = skillOf(u, a)!;
    expect(now.max).toBe(was.max + 1); expect(now.power).toBe(was.power + 4); expect(now.push || 0).toBe((was.push || 0) + 1); expect(skillOf(u, b)).toEqual(other); expect(SKILLS[a].max).toBe(was.max);
  });
  it('fit something, and everybody has one waiting', () => { for (const t of Object.values(TWISTS)) expect(Object.values(SKILLS).some(d => twistFits(d, t)), t.id).toBe(true); });
  it('one more bite is one more hit', () => {
    const c = ctx(field(), [unit('espadachin', 0, 2, 2), unit('guardian', 1, 3, 2)]), [u, t] = c.units, id = Object.keys(SKILLS).find(k => twistFits(SKILLS[k], TWISTS.again) && SKILLS[k].min <= 1)!; u.skills = [id]; u.mp = 99; u.base.skl = 200; t.hp = t.base.hp = 400; const d = skillOf(u, id)!; u.mods = { [id]: ['again'] }; expect(skillOf(u, id)!.bites).toBe(1); expect(skillOf(u, id)!.hits).toBe(d.hits); u.base.spd = t.base.spd; expect(forecast(c, u, t, skillOf(u, id)!).hits).toBe(2); u.base.spd += 9; expect(forecast(c, u, t, skillOf(u, id)!).hits).toBe(doubles(d) ? 3 : 2);
    act(c, u, id, 3, 2); expect(c.ev.filter(e => e.e === 'dmg' && e.u === t.id).length).toBeGreaterThanOrEqual(2);
  });
  it('are offered once the four places are taken, one at a time, and are learned', () => {
    const { c, s } = started(3), u = c.run!.units.find(q => q.owner === 0 && q.kind === 'hero')!; expect(options(s, u).some(o => o.k === 'twist')).toBe(false); u.skills = ['a', 'b', 'c', 'd'].map((_, i) => Object.keys(SKILLS).filter(k => twistFits(SKILLS[k], TWISTS.heavy))[i]); u.known = [...u.skills]; expect(u.skills.length).toBe(MAX_ACTIVE);
    const o = options(s, u), t = o.filter(q => q.k === 'twist'); expect(o).toHaveLength(3); expect(t).toHaveLength(1);
    c.run!.pending = [{ id: 'z', player: 0, unit: u.id, kind: 'level', title: 'x', options: o }]; expect(s.handle(0, { a: 'pick', id: 'z', opt: t[0].id } as any)).toBeNull(); const [sk, tw] = t[0].v.split(':'); expect(u.mods?.[sk]).toEqual([tw]); expect(options(s, u).some(q => q.v === t[0].v)).toBe(false);
  });
  it('from another version are forgotten', () => { const { c } = started(3), u = c.run!.units[0]; u.mods = { [u.skills[0]]: ['heavy', 'nope'], nothing: ['far'] }; mend(c); expect(u.mods).toEqual({ [u.skills[0]]: ['heavy'] }); });
});

describe('vows', () => {
  it('wait for the first win, and changing one asks the other again', () => {
    const { c, s } = started(3); lobby(c, 0); expect(s.handle(0, { a: 'vow', id: 'purse' })).toBeTruthy(); lobby(c, 1); s.handle(1, { a: 'ready', v: true }); expect(s.handle(0, { a: 'vow', id: 'purse' })).toBeNull(); expect(c.vows).toEqual(['purse']); expect(c.players[1]!.ready).toBe(false); expect(s.handle(1, { a: 'vow', id: 'purse' })).toBeNull(); expect(c.vows).toEqual([]);
  });
  it('do what they say', () => {
    const { c, s } = started(3); lobby(c); for (const id of Object.keys(VOWS)) s.handle(0, { a: 'vow', id }); go(s); const r = c.run!, S = s as any; expect(r.vows).toHaveLength(Object.keys(VOWS).length);
    const e = S.make('brote', 3, { x: 0, y: 0 }), q = makeEnemy('brote', 3, { x: 0, y: 0 }, 'x', r.diff); expect(e.base.mov).toBe(q.base.mov + 1); expect(e.base.spd).toBe(q.base.spd + 1); const g = r.gold; S.found(21); expect(r.gold).toBe(g + 11);
    const u = r.units[0]; u.hp = 3; r.units[1].down = true; r.units[1].hp = 0; S.enterRefuge(1); expect(u.hp).toBe(Math.ceil(maxHp(u) / 4)); expect(r.units[1].down).toBe(false); u.hp = 1; r.gold = 500; r.pending = []; expect(s.handle(0, { a: 'dinner' })).toBeNull(); expect(u.hp).toBeGreaterThanOrEqual(maxHp(u) / 2); expect(u.hp).toBeLessThan(maxHp(u)); u.hp = maxHp(u); S.enterRefuge(1); expect(u.hp).toBe(maxHp(u));
  });
  it('put a veteran in every fight and nobody asleep', () => {
    const { c, s } = started(3); lobby(c); for (const id of ['veterans', 'awake']) s.handle(0, { a: 'vow', id }); go(s); const S = s as any; S.startArea(); const r = c.run!, n = r.floor!.rooms.find(z => z.kind === 'fight')!; S.enterRoom(n.id, r.room); if (!r.battle) S.startBattle('fight'); const foes = r.units.filter(u => u.team === 1); expect(foes.some(u => u.elite)).toBe(true); expect(foes.every(u => !u.flags?.idle)).toBe(true);
  });
  it('leave more echoes, and a star when they are kept', () => {
    const end = (v: string[]) => { const { c, s } = started(3); lobby(c); v.forEach(id => s.handle(0, { a: 'vow', id })); go(s); const r = c.run!; r.gold = 0; r.stats.rooms = 20; r.stats.kills = 40; (s as any).finish(true, 'x'); return c; };
    const a = end([]), b = end(['purse', 'swift']); expect(b.end!.ecos).toBeCloseTo(a.end!.ecos * 1.25, -1); expect(b.meta.kept).toEqual({ purse: 1, swift: 1 }); expect(b.end!.vows).toEqual(['purse', 'swift']); expect(a.end!.vows).toBeUndefined();
  });
  it('are rewarded before setting out, two each at most, and remember whose idea they were', () => {
    const { c, s } = started(3); lobby(c); s.handle(0, { a: 'vow', id: 'purse' }); s.handle(1, { a: 'vow', id: 'swift' }); s.handle(1, { a: 'vow', id: 'awake' }); s.handle(1, { a: 'vow', id: 'down' }); s.handle(0, { a: 'vow', id: 'down' }); s.handle(1, { a: 'vow', id: 'double' }); s.handle(1, { a: 'vow', id: 'veterans' }); expect(c.vowBy).toEqual({ purse: 0, swift: 1, awake: 1, double: 1, veterans: 1 }); go(s);
    const l = c.run!.pending.filter(q => q.title.startsWith('For your promise')); expect(l.map(q => q.player).sort()).toEqual([1, 1]); expect(l.every(q => q.kind === 'relic')).toBe(true);
  });
  it('from another version are dropped', () => { const { c } = started(3); c.vows = ['purse', 'nope']; c.run!.vows = ['nope']; mend(c); expect(c.vows).toEqual(['purse']); expect(c.run!.vows).toEqual([]); });
});

describe('guardians', () => {
  it('each mood changes the fight it announces', () => {
    const b = (m: number) => { const u = unit('guardian', 1, 1, 1, { boss: true, flags: { mood: m } }); u.base.hp = 100; moody(u); return u; }, plain = b(0);
    expect(b(1).base.str).toBeGreaterThan(plain.base.str); expect(b(1).base.hp).toBeLessThan(100); expect(MOODS).toHaveLength(3); expect(b(4).st).toHaveLength(0);
  });
});

describe('the village', () => {
  it('has whatever they brought home', () => {
    const { c, s } = started(3); lobby(c); c.meta.unlocks = ['luces', 'cohetes', 'estatua']; c.meta.past = [{ name: 'Bo', look: c.players[0]!.hero!.look, prof: 'arquero', award: 'Big hit', area: 1, win: false }]; go(s); const sc = c.run!.scene; expect(sc.map.strings?.length).toBeGreaterThan(2); expect(sc.map.tiles.some(t => t.o === 'rockets')).toBe(true); const n = sc.npcs.find(q => q.id === 'statue0')!; expect(n.snow).toBe(true); expect(n.name).toContain('Bo');
    const t = sc.map.tiles[n.y * sc.map.w + n.x]; expect(t.o).toBeUndefined(); expect([...sc.npcs.filter(q => q !== n), ...sc.exits, ...sc.starts].some(q => q.x === n.x && q.y === n.y)).toBe(false);
  });
  it('lets both of them look at the plaque', () => {
    const { c, s, ev } = started(3); lobby(c); c.meta.unlocks = ['estatua']; c.meta.past = [{ name: 'Bo', look: c.players[0]!.hero!.look, prof: 'arquero', award: 'Big hit', area: 1, win: false }]; go(s); const n = c.run!.scene.npcs.find(q => q.id === 'statue0')!, h = c.run!.units[0]; h.x = n.x; h.y = n.y + 1; for (const want of ['Bo', 'Big hit']) { expect(s.handle(0, { a: 'talk', npc: 'statue0' })).toBeNull(); expect(last(ev, 'say').text).toContain(want); }
  });
  it('remembers who went out last', () => { const { c, s } = started(3); (s as any).finish(false); expect(c.meta.past).toHaveLength(2); expect(c.meta.past![1]).toMatchObject({ name: 'H1', prof: 'arquero', win: false }); });
  it('sells nothing that isn’t there', () => { expect(Object.values(UNLOCKS).filter(u => u.home)).toHaveLength(3); });
});

describe('having the last word', () => {
  it('goes to whoever loses the lantern, once', () => {
    const { c, s, ev } = started(3), S = s as any; const q = { id: 'v', kind: 'event', title: 't', text: '', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], votes: ['a', 'b'], data: {}, duel: { at: 0, ms: 3000, taps: [100, 300] } } as unknown as Prompt; S.judge(q, [0, 1]); S.flush?.(); expect(S.ev.concat(ev.flat()).find((e: any) => e.e === 'reply')).toMatchObject({ p: 1, k: 'told' });
    s.handle(0, { a: 'reply', v: 0 }); expect(c.run!.stats.by?.[0]?.told).toBeUndefined(); s.handle(1, { a: 'reply', v: 0 }); s.handle(1, { a: 'reply', v: 0 }); expect(c.run!.stats.by![1].told).toBe(1); const l = ev.flat().filter(e => e.e === 'say') as any[]; expect(l.slice(-2).map(e => !!e.late)).toEqual([false, true]);
  });
  it('also goes to whoever opens a present', () => { const { c, s, ev } = started(3), r = c.run!; r.gifts = [{ id: 'g', from: 0, to: 1, at: 'x', item: { uid: 'q', id: Object.values(ITEMS).find(d => d.kind === 'charm')!.id } } as any]; expect(s.handle(1, { a: 'unwrap', id: 'g' })).toBeNull(); expect(last(ev, 'reply')).toMatchObject({ p: 1, k: 'thanks' }); expect(s.handle(1, { a: 'reply', v: 9 })).toBeNull(); expect(s.handle(1, { a: 'reply', v: 1 })).toBeNull(); expect(last(ev, 'say').late).toBeGreaterThan(0); });
});
void stats;
