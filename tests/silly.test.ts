import { afterEach, describe, expect, it, vi } from 'vitest';
import { dist } from '../src/shared/grid';
import story from '../src/shared/content/story.json';
import { SNOW_WAR, type Session } from '../src/shared/session';
import type { Ev, Unit } from '../src/shared/types';
import { started } from './helpers';

const heroOf = (s: Session, p: number) => s.run.units.find(u => u.kind === 'hero' && u.owner === p)!;
const dungeon = () => { const g = started(), S = g.s as any; S.startArea(); g.s.run.pending = []; g.s.run.prompt = null; return { ...g, S, r: g.s.run }; };
/** In a fight against a single enemy, everybody next to each other. */
const against = (kind: 'fight' | 'elite', n = 1) => { const g = dungeon(); g.r.cast = undefined; g.S.enterRoom(g.r.floor!.rooms.find(z => z.kind === kind)!.id, null); const r = g.r; r.pending = []; r.prompt = null; r.battle!.obj = { k: 'rout' }; const foes = r.units.filter(u => u.team === 1).slice(0, n); r.units = [...r.units.filter(u => u.team === 0), ...foes]; return { ...g, foes, b: r.battle! }; };
const said = (ev: Ev[][], k: string) => ev.flat().filter(e => e.e === k) as any[];
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe('the answer to a prank', () => {
  it('waits for the picture, and whoever swears to get even gets a bigger one', () => {
    const { s, ev } = started(); s.handle(0, { a: 'photo' }); s.handle(0, { a: 'prank', k: 'ears' }); expect(said(ev, 'prank')).toEqual([{ e: 'prank', p: 0, k: 'ears' }]); expect(said(ev, 'reply')).toHaveLength(0);
    ev.length = 0; s.handle(1, { a: 'reply', v: 1 }); expect(story.together.replies.prank.options[1].say).toContain(said(ev, 'say')[0].text); ev.length = 0; s.handle(1, { a: 'prank', k: 'splat' }); expect(said(ev, 'prank')[0].big).toBe(true);
    s.handle(1, { a: 'prank', k: 'ears' }); expect(said(ev, 'prank').at(-1).big).toBe(true); s.handle(0, { a: 'reply', v: 2 }); ev.length = 0; s.handle(1, { a: 'prank', k: 'splat' }); expect(said(ev, 'prank')[0].big).toBeUndefined(); // even now
  });
});

describe('losing at something silly', () => {
  it('a snowball war takes two, and whoever loses it wears the result until the next fight is over', () => {
    vi.useFakeTimers(); vi.spyOn(Math, 'random').mockReturnValue(0.5); const { s, ev, S } = dungeon(), shoot = (p: number) => { vi.advanceTimersByTime(600); s.handle(p, { a: 'snow' }); };
    for (let i = 0; i < 9; i++) shoot(0); expect(said(ev, 'banner').some(e => /war/i.test(e.text))).toBe(false); shoot(1); expect(said(ev, 'banner').some(e => /war!/i.test(e.text))).toBe(true); for (let i = 0; i < SNOW_WAR; i++) shoot(1);
    expect(heroOf(s, 0).silly).toBe('snowman'); expect(heroOf(s, 1).silly).toBeUndefined(); expect(s.run.stats.by![1].war).toBe(1); ev.length = 0; shoot(1); expect(said(ev, 'banner')).toHaveLength(0);
    S.enterRoom(s.run.floor!.rooms.find(z => z.kind === 'fight')!.id, null); s.run.pending = []; expect(heroOf(s, 0).silly).toBe('snowman'); s.run.battle!.obj = { k: 'rout' }; delete s.run.battle!.coming; s.run.units = s.run.units.filter(u => u.team === 0); s.run.flags.bush = 1; s.handle(0, { a: 'wait', u: heroOf(s, 0).id, f: 0 }); expect(s.run.battle).toBeNull(); expect(heroOf(s, 0).silly).toBeUndefined();
  });
});

describe('a friend for a bowling ball', () => {
  it('counts when the landing knocks away two enemies or more', () => {
    const { s, r, foes, ev } = against('fight', 2), [a, b] = [heroOf(s, 0), heroOf(s, 1)], m = r.scene.map; expect(foes).toHaveLength(2); m.tiles.forEach(t => { delete t.o; delete t.s; t.t = 'stone'; t.h = 1; }); r.units.filter(u => u.kind === 'comp').forEach((u, i) => { u.x = i; u.y = m.h - 1; });
    a.x = 2; a.y = 2; b.x = 2; b.y = 1; foes.forEach((e, i) => { e.x = i ? 6 : 4; e.y = 2; e.hp = e.base.hp = 99; e.boss = false; }); expect(s.handle(0, { a: 'toss', u: a.id, who: b.id, x: 5, y: 2 })).toBeNull();
    expect(r.stats.by![0].strike).toBe(1); expect(said(ev, 'banner').some(e => e.kind === 'strike')).toBe(true); expect(foes.map(e => e.x)).toEqual([3, 7]);
  });
});

describe('secrets in a hard fight', () => {
  const end = (g: ReturnType<typeof against>, ids: [string, string], set: (h: Unit[]) => void) => { g.b.secret = ids.map(id => ({ id, k: 0, o: 0 })); set([heroOf(g.s, 0), heroOf(g.s, 1)]); g.r.units = g.r.units.filter(u => u.team === 0); const gold = g.r.gold; g.ev.length = 0; g.s.handle(0, { a: 'wait', u: heroOf(g.s, 0).id, f: 0 }); return { gold: g.r.gold - gold, b: said(g.ev, 'banner').find(e => e.kind === 'secret') }; };
  it('each phone only hears its own, and they are different', () => {
    const { ev, b } = against('elite'), t = said(ev, 'toast').find(e => e.icon === 'mask'); expect(b.secret).toHaveLength(2); expect(b.secret![0].id).not.toBe(b.secret![1].id); expect(t.own[0]).not.toBe(t.own[1]); expect(t.own[0]).toContain('P1'); expect(t.own[1]).toContain('P0'); expect(t.own[0] + t.own[1]).not.toMatch(/[{}]/);
  });
  it('come out at the end, and pay more when both of them managed', () => {
    const a = end(against('elite'), ['last', 'gift'], () => {}); expect(a.b.text).toBe(story.together.secrets.none);
    const g = against('elite'); g.b.by = 0; const c = end(g, ['last', 'gift'], () => {}); expect(c.b.text).toBe(story.together.secrets.both); expect(c.b.sub).toContain('P0 had to get the last blow. Done!'); expect(c.b.sub).toContain('P1 had to leave the last blow to P0. Done!'); expect(g.r.stats.by![1].secret).toBe(1);
    const d = end(against('elite'), ['near', 'far'], ([x, y]) => { x.x = y.x; x.y = y.y + 1; }); expect(d.b.text).toBe(story.together.secrets.one); expect(d.b.sub).toContain('It didn’t work.');
  });
  it('every one of them can be judged', () => {
    for (const w of story.together.secrets.list) { const g = against('elite'); g.b.by = w.id === 'gift' ? 1 : 0; (g.r.stats.by ??= {})[0] = { ...g.r.stats.by?.[0], snowfight: 9, toss: 9, dmg: w.id === 'soft' ? 0 : 99, taken: 99 }; g.r.stats.by[1] = { dmg: 50, taken: 50 }; const q = end(g, [w.id, 'nope'], ([x, y]) => { x.x = y.x; x.y = y.y + (w.id === 'far' ? 5 : 1); }); expect(q.b.sub, w.id).toContain('Done!'); expect(q.b.sub).not.toMatch(/[{}]/); }
  });
});

describe('a picture', () => {
  it('brings everybody closer to whoever holds the camera', () => {
    const { s } = started(), r = s.run, h = heroOf(s, 0), m = r.scene.map, far = r.units.filter(u => u.team === 0 && u !== h); const spots = m.tiles.map((t, i) => ({ t, x: i % m.w, y: Math.floor(i / m.w) })).filter(q => !q.t.o && q.t.t !== 'void' && q.t.t !== 'water' && dist(q, h) > 4 && !r.scene.npcs.some(n => n.x === q.x && n.y === q.y)); far.forEach((u, i) => { u.x = spots[i * 3].x; u.y = spots[i * 3].y; });
    s.handle(0, { a: 'photo' }); expect(far.filter(u => dist(u, h) <= 2).length).toBeGreaterThanOrEqual(2); expect(new Set(r.units.map(u => u.x + ',' + u.y)).size).toBe(r.units.length);
  });
});

describe('going back from the map', () => {
  it('takes them to any cleared room in one go, and nowhere else', () => {
    const { s, r, S, ev } = dungeon(), f = r.floor!, a = f.rooms.find(n => n.id === r.room)!, b = f.rooms.find(n => n.id === a.links[0])!, c = f.rooms.find(n => b.links.includes(n.id) && n !== a)!;
    for (const n of [b, c]) { S.enterRoom(n.id, r.room); r.battle = null; r.prompt = null; r.pending = []; r.units = r.units.filter(u => u.team === 0); n.cleared = true; r.scene.cleared = true; } expect(r.room).toBe(c.id); expect(s.handle(0, { a: 'back', to: 'nope' })).toBeTruthy(); const other = f.rooms.find(n => !n.visited)!; expect(s.handle(0, { a: 'back', to: other.id })).toBeTruthy();
    ev.length = 0; expect(s.handle(1, { a: 'back', to: a.id })).toBeNull(); expect(r.room).toBe(a.id); expect(r.prompt).toBeNull(); expect(said(ev, 'toast').some(e => e.own?.[1] === 'Back this way')).toBe(true); expect(s.handle(0, { a: 'back', to: c.id })).toBeNull(); expect(r.room).toBe(c.id);
    b.cleared = false; expect(s.handle(0, { a: 'back', to: a.id })).toBeTruthy(); expect(r.room).toBe(c.id);
  });
});
