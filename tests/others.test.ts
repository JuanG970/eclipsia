import { describe, expect, it } from 'vitest';
import { blow } from '../src/shared/ai';
import { act, brink, forecast, hurt, maxHp, skillOf } from '../src/shared/combat';
import { coming, follow, mindset, OTHERS, shelter } from '../src/shared/content/bosses';
import { dist } from '../src/shared/grid';
import { Session } from '../src/shared/session';
import type { Telegraph, Unit } from '../src/shared/types';
import { ctx, field, started, unit } from './helpers';

/** Both of them in front of one of the other guardians, too healthy to fall. */
const at = (area: number, seed = 3) => {
  const g = started(seed), r = g.s.run; r.pending = []; r.prompt = null; r.area = area; g.s.startArea(); r.flags['alt' + area] = 1; r.pending = []; r.prompt = null;
  g.s.enterRoom(r.floor!.rooms.find(q => q.kind === 'boss')!.id, null); r.prompt = null; r.units.forEach(u => { if (u.team === 0) u.hp = u.base.hp = 900; else u.st = []; }); return { ...g, boss: r.units.find(u => u.boss)! };
};
const pass = (s: Session, turn: number) => { for (let i = 0; i < 9 && s.run.battle!.turn < turn; i++) { s.handle(0, { a: 'end' }); s.handle(1, { a: 'end' }); } };
const judge = (o: Partial<Unit> = {}) => { const u = unit('espadachin', 1, 4, 4, o); u.prof = 'juez'; u.boss = true; u.hp = u.base.hp = 500; u.base.spd = 0; return u; };
const tele = (t: Partial<Telegraph>): Telegraph => ({ by: '', name: 'x', tiles: [], dmg: 10, ...t });

describe('who is waiting at the end of an area', () => {
  const night = (runs: number, book?: any[]) => { const g = started(runs), r = g.s.run; g.c.meta.runs = runs; if (book) g.c.meta.book = book; return [0, 1, 2].map(a => { r.area = a; g.s.startArea(); return r.flags['alt' + a]; }); };
  it('on the first night, the ones from the story', () => expect(night(1)).toEqual([0, 0, 0]));
  it('after that, the others come every second night, never the same guardian twice in a row, and never instead of the last one', () => { for (const n of [2, 3, 4, 5]) { const l = night(n), was = night(n - 1); expect([l[0] !== was[0], l[1] !== was[1], l[2]]).toEqual([true, true, 0]); } });
  it('the second night never begins like the first one, unless they never got past it', () => { expect(night(2)[0]).toBe(1); expect(night(2, [{ n: 1, at: 1, diff: 1, area: 0, who: [] }])[0]).toBe(0); });
  it('whoever sent them home last night is still there', () => {
    const lost = (area: number, alt?: number) => [{ n: 1, at: 1, diff: 1, area, who: [], ...(alt ? { alt } : {}) }];
    expect(night(2, lost(1))[1]).toBe(0); expect(night(3, lost(0))[0]).toBe(0); expect(night(4, lost(0, 1))[0]).toBe(1); expect(night(3, lost(1, 2))[1]).toBe(1);
  });
  it('after a win, the hours that follow bring the other one', () => { const g = started(1), r = g.s.run; g.c.meta.runs = 3; r.area = 0; g.s.startArea(); expect(r.flags.alt0).toBe(0); r.deep = 1; g.s.startArea(); expect(r.flags.alt0).toBe(1); });
  it('they come with their own words, and remember them apart', () => {
    for (const a of [0, 1]) { const { s, boss } = at(a); expect(Object.values(OTHERS)).toContain(boss.prof); const met = (s as any).met(boss.prof); s.c.meta.book = [{ n: 1, at: 1, diff: 1, area: 2, who: [], alt: 1 << a }]; expect(met).toBeUndefined(); expect((s as any).met(boss.prof)).toBe('won'); expect((s as any).met(Object.keys(OTHERS)[a])).toBeUndefined(); }
  });
});

describe('the one that wants everybody to take turns', () => {
  const set = () => { const a = unit('espadachin', 0, 3, 4), a2 = unit('espadachin', 0, 5, 4, { kind: 'comp' }), b = unit('espadachin', 0, 4, 3, { owner: 1 }), j = judge(), c = ctx(field(), [a, a2, b, j]); return { a, a2, b, j, c }; };
  const dmg = (c: any, u: Unit, j: Unit) => forecast(c, u, j, skillOf(u, 'attack')!, u).dmg;
  it('half for the same player twice in a row, more for the other one', () => {
    const { a, a2, b, j, c } = set(), before = [dmg(c, a2, j), dmg(c, b, j)]; act(c, a, 'attack', 4, 4); expect(c.battle!.fair).toBe(0); j.f = 2;
    expect(dmg(c, a2, j)).toBeLessThanOrEqual(Math.ceil(before[0] / 2)); expect(dmg(c, b, j)).toBeGreaterThan(before[1]); expect(mindset(c, j)).toContain(b.name); act(c, b, 'attack', 4, 4); expect(c.battle!.fair).toBe(1); expect(mindset(c, j)).toContain(a.name);
  });
  it('a blow from both sides counts for both', () => { const { a, b, j, c } = set(); b.x = 5; b.y = 4; c.units.splice(1, 1); c.battle!.fair = 0; act(c, a, 'attack', 4, 4); expect(c.battle!.fair).toBeUndefined(); });
  it('nothing of the sort when there is nobody left to take turns with', () => { const { a, a2, b, j, c } = set(); c.battle!.fair = 0; b.down = true; b.hp = 0; expect(dmg(c, a2, j)).toBe(dmg({ ...c, battle: { ...c.battle, fair: undefined } }, a2, j)); expect(mindset(c, j)).toBe(''); void a; });
  it('alone, the hero and the others take turns', () => { const a = unit('espadachin', 0, 3, 4), b = unit('espadachin', 0, 5, 4, { kind: 'comp' }), j = judge(), c = ctx(field(), [a, b, j]); act(c, a, 'attack', 4, 4); expect(c.battle!.fair).toBe(0); expect(forecast(c, b, j, skillOf(b, 'attack')!, b).notes.join()).toMatch(/30%/); });
  it('nobody waits for somebody who has already had their turn', () => { const { a, a2, b, j, c } = set(); act(c, a, 'attack', 4, 4); j.f = 2; const half = dmg(c, a2, j); b.acted = true; expect(dmg(c, a2, j)).toBeGreaterThan(half); expect(mindset(c, j)).toBe(''); });
  it('tells each phone whose turn it is', () => { const { j, c, b } = set(); c.battle!.fair = 0; expect(mindset(c, j, 1)).toMatch(/^Your turn/); expect(mindset(c, j, 0)).toBe(`${b.name}’s turn to hit it`); });
  it('hitting it from both sides is never half', () => { const { a, b, j, c } = set(); c.battle!.fair = 0; c.units.splice(1, 1); b.x = 5; b.y = 4; const f = forecast(c, a, j, skillOf(a, 'attack')!, a); expect(f.pincer?.duet).toBe(true); expect(f.notes.join()).not.toMatch(/half/i); });
  it('after losing to it, the other one goes first', () => { const g = started(5), r = g.s.run; g.c.meta.book = [{ n: 1, at: 1, diff: 1, area: 1, who: [], alt: 2, by: 'Evenhand' }]; g.c.meta.runs = 4; r.pending = []; r.prompt = null; r.area = 1; g.s.startArea(); r.pending = []; r.prompt = null; g.s.enterRoom(r.floor!.rooms.find(q => q.kind === 'boss')!.id, null); expect(r.units.find(u => u.boss)!.prof).toBe('juez'); expect(r.battle!.fair).toBe(0); });
  it('starts counting again every turn', () => { const { s } = at(1); s.run.battle!.fair = 1; pass(s, 2); expect(s.run.battle!.fair).toBeUndefined(); });
});

describe('what comes along with somebody', () => {
  it('stings whoever is next to them, and not them', () => {
    const a = unit('espadachin', 0, 2, 2), b = unit('espadachin', 0, 6, 6, { owner: 1 }), c = ctx(field(), [a, b]); c.battle!.tele = [tele({ how: 'near', on: a.id })]; follow(c); expect(c.battle!.tele[0].tiles.length).toBe(4); expect(c.battle!.tele[0].tiles.some(p => p.x === 2 && p.y === 2)).toBe(false);
    a.x = 5; follow(c); expect(c.battle!.tele[0].tiles.every(p => dist(p, a) === 1)).toBe(true); expect(c.ev.filter(e => e.e === 'tele').length).toBe(2); follow(c); expect(c.ev.filter(e => e.e === 'tele').length).toBe(2);
  });
  it('is shared out between everybody who stands together', () => {
    const a = unit('espadachin', 0, 2, 2), b = unit('espadachin', 0, 6, 6, { owner: 1 }), j = judge(), c = ctx(field(), [a, b, j]); c.battle!.tele = [tele({ by: j.id, how: 'share', on: a.id, full: 40 })]; follow(c); expect(c.battle!.tele[0].dmg).toBe(40);
    b.x = 3; b.y = 2; follow(c); expect(c.battle!.tele[0].dmg).toBe(20); expect(coming(c, j.id)[0]).toMatch(new RegExp(`${blow(c, c.battle!.tele[0], a)} each`)); expect(shelter(c).length).toBe(5);
  });
  it('falls on the side with more people, and on nobody when it is even', () => {
    const a = unit('espadachin', 0, 1, 1), b = unit('espadachin', 0, 2, 6, { owner: 1 }), j = judge(), c = ctx(field(), [a, b, j]); c.battle!.tele = [tele({ by: j.id, how: 'scales', on: 'x' })]; follow(c); expect(c.battle!.tele[0].tiles.every(p => p.x < 4)).toBe(true); expect(c.battle!.tele[0].tiles.length).toBe(36);
    b.x = 7; follow(c); expect(c.battle!.tele[0].tiles.length).toBe(0); expect(coming(c, j.id)[0]).toMatch(/nobody/i); b.x = 4; follow(c); expect(c.battle!.tele[0].tiles.length).toBe(36); expect(shelter(c).every(p => p.x === 4)).toBe(true);
  });
  it('is up to date when it lands, also after the last step of the turn', () => {
    const { s, boss } = at(1), r = s.run, us = r.units.filter(u => u.team === 0); r.battle!.tele = [tele({ by: boss.id, how: 'share', on: us[0].id, full: 100 })]; r.units = r.units.filter(u => u.team === 0 || u.boss); boss.flags!.dazed = 1; us.forEach((u, i) => { u.x = us[0].x; u.y = us[0].y; if (i) u.y = us[0].y + (i === 1 ? 1 : 0); if (i === 2) u.x++; if (i === 3) u.x--; });
    (s as any).hooks.emit = () => {}; const hp = us.map(u => u.hp); follow(s.ctx()); expect(r.battle!.tele[0].dmg).toBeLessThan(60); pass(s, 2); expect(us.some((u, i) => u.hp < hp[i])).toBe(true);
  });
});

describe('the one that is nodding off', () => {
  const yawning = (seed = 3) => { const g = at(0, seed); pass(g.s, 2); return g; };
  it('falls asleep if nobody touches it, and every blow counts double while it sleeps', () => {
    const { s, boss } = yawning(), b = s.run.battle!; expect(b.hush).toBe(2); expect(mindset(s.ctx(), boss)).toMatch(/yawn/i); pass(s, 3); expect(b.hush).toBeUndefined(); expect(boss.flags!.asleep).toBe(1); expect(b.tele.filter(t => t.by === boss.id)).toEqual([]);
    const a = s.run.units.find(u => u.team === 0)!, f = forecast(s.ctx(), a, boss, skillOf(a, 'attack')!, a); expect(f.crit).toBe(100); expect(f.counter).toBeUndefined(); pass(s, 4); expect(boss.flags!.asleep).toBeUndefined(); expect(b.tele.length).toBeGreaterThan(0);
  });
  it('is tucked in if somebody of each player is next to it', () => {
    const near = (both: boolean) => { const { s, boss } = yawning(), r = s.run, us = r.units.filter(u => u.team === 0), by = [0, 1].map(o => us.find(u => u.owner === o)!); r.battle!.tele = []; r.units = r.units.filter(u => u.team === 0 || u.boss); us.forEach((u, i) => { u.x = i; u.y = 0; }); boss.x = 6; boss.y = 6; by[0].x = 5; by[0].y = 6; if (both) { by[1].x = 7; by[1].y = 6; } r.spark = 0; pass(s, 3); return { r, boss }; };
    const a = near(true), b = near(false); expect(a.boss.flags!.asleep).toBe(2); expect(a.r.spark).toBe(50); expect(b.boss.flags!.asleep).toBe(1); expect(b.r.spark || 0).toBeLessThan(50);
  });
  it('while it sleeps, half of its health is not a wall, and it still changes when it wakes', () => {
    const { s, boss } = yawning(); pass(s, 3); expect(boss.flags!.asleep).toBeTruthy(); const c = s.ctx(), mx = maxHp(boss); boss.flags!.whole = 1; delete boss.flags!.broke; boss.hp = Math.ceil(mx * 0.6); hurt(c, boss, Math.ceil(mx * 0.3)); expect(boss.hp).toBeLessThan(mx * 0.4); expect(boss.flags!.broke).toBe(1); expect(brink(boss, s.run.battle!.turn)).toBe(Math.ceil(mx * 0.2));
    hurt(c, boss, mx); expect(boss.hp).toBe(Math.ceil(mx * 0.2)); expect(boss.flags!.broke).toBe(2);
  });
  it('a blow made together is as critical as any other', () => { const { s, boss } = yawning(); pass(s, 3); const c = s.ctx(), a = s.run.units.find(u => u.team === 0)!; expect(forecast(c, a, boss, { ...skillOf(a, 'attack')!, id: 'duo_ff', duo: ['fuerza', 'fuerza'] } as any, a).crit).toBe(100); });
  it('wakes up at the first blow, and everybody hears whose it was', () => {
    const { s, ev } = yawning(), b = s.run.battle!, c = s.ctx(), a = s.run.units.find(u => u.team === 0 && u.owner === 0)!, boss = s.run.units.find(u => u.boss)!; for (let i = 0; i < 12 && b.hush !== undefined; i++) { a.acted = false; const d = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([x, y]) => ({ x: boss.x + x, y: boss.y + y })).find(p => !s.run.units.some(u => u !== a && u.x === p.x && u.y === p.y))!; a.x = d.x; a.y = d.y; act(c, a, 'attack', boss.x, boss.y); }
    expect(b.hush).toBeUndefined(); expect(s.ev.concat(...ev).some(e => e.e === 'toast' && /woke it up/.test(e.text))).toBe(true); expect(s.run.stats.by![0].stir).toBe(1); a.acted = true; pass(s, 3); expect(boss.flags!.asleep).toBeUndefined();
  });
});
