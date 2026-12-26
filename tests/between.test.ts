import { describe, expect, it } from 'vitest';
import { act, forecast, skillOf } from '../src/shared/combat';
import { DARES, ENEMIES, ITEMS, PROFS } from '../src/shared/content';
import events from '../src/shared/content/events.json';
import story from '../src/shared/content/story.json';
import { mend } from '../src/shared/mend';
import { PURSE } from '../src/shared/content/tricks';
import { COMPANY, type Session, WRIGGLES } from '../src/shared/session';
import type { Campaign, Ev, Unit } from '../src/shared/types';
import { ctx, field, started, tile, unit } from './helpers';

const heroOf = (s: Session, p: number) => s.run.units.find(u => u.kind === 'hero' && u.owner === p)!, said = (ev: Ev[][], k: string) => ev.flat().filter(e => e.e === k) as any[];
const at = (seed = 7) => { const { s, ev, c } = started(seed), S = s as any; s.run.pending = []; s.run.prompt = null; ev.length = 0; return { s, ev, c, S }; };
const fight = (seed = 7) => { const q = at(seed); q.S.startArea(); q.s.run.pending = []; q.s.run.prompt = null; q.S.enterRoom(q.s.run.floor!.rooms.find(z => z.kind === 'fight')!.id, null); q.s.run.pending = []; q.ev.length = 0; return q; };

describe('a story by the fire', () => {
  it('goes on where it was left, on another night too, and then starts over', () => {
    const { s, ev, c } = at(), cp = s.run.units.find(u => u.kind === 'comp' && u.owner === 0)!, l = story.companions.find(z => z.id === cp.comp)!.camp as string[]; expect(l.length).toBeGreaterThan(1);
    for (let i = 0; i <= l.length; i++) {
      s.run.pending = [{ id: 'c' + i, player: 0, unit: heroOf(s, 0).id, kind: 'camp', title: '', options: [{ id: 'historia', k: 'camp', v: 'historia', name: '', desc: '', icon: '' }] }]; s.run.tales = []; ev.length = 0;
      expect(s.handle(0, { a: 'pick', id: 'c' + i, opt: 'historia' })).toBeNull(); expect(JSON.stringify([ev, s.run.tales || []])).toContain(JSON.stringify(l[i % l.length]).slice(1, -1));
    }
    expect(c.meta.tales![cp.comp!]).toBe(l.length + 1);
  });
});

describe('a thief', () => {
  it('takes a piece from the bag along with the purse, and it comes back better', () => {
    const { s, S, ev } = fight(), id = Object.values(ENEMIES).find(e => e.area === 0 && e.cost >= 3 && !e.trick)!.id, piece = Object.values(ITEMS).find(i => i.kind === 'head')!.id; s.run.bag = [{ uid: 'x1', id: piece, up: 1 }]; S.ctx().onFlee({ prof: id } as Unit, PURSE); expect(s.run.bag).toEqual([]); expect(s.run.ran!.item).toMatchObject({ id: piece });
    s.run.battle = null; s.run.units = s.run.units.filter(u => u.team === 0); S.enterRoom(s.run.floor!.rooms.find(z => z.kind === 'fight' && !z.visited)!.id, null); const l = s.run.battle!.lead!; expect(l.it).toMatchObject({ id: piece }); expect(s.run.bag).toEqual([]); void ev;
    const t = s.run.units.find(u => u.id === l.u)!; S.ctx().onKill(heroOf(s, 0), t, ''); expect(s.run.bag).toEqual([{ uid: 'x1', id: piece, up: 2 }]);
  });
  it('that finds nothing in the bag only takes the purse', () => { const { s, S } = fight(); s.run.bag = []; S.ctx().onFlee({ prof: 'guardian' } as Unit, PURSE); expect(s.run.ran!.item).toBeUndefined(); });
});

describe('whose fault it was', () => {
  const lost = () => { const q = fight(); q.s.finish(false); return q; }, say = (s: Session, a: number, b: number) => { expect(s.handle(0, { a: 'blame', v: a })).toBeNull(); expect(s.handle(1, { a: 'blame', v: b })).toBeNull(); };
  it('stays secret until both have said', () => {
    const { s, c } = lost(); s.handle(0, { a: 'blame', v: 1 }); expect(c.end!.fault).toBeUndefined(); expect((s.view() as Campaign).end!.blame).toEqual([-1, null]); s.handle(1, { a: 'blame', v: 0 }); expect(c.end!.fault).toContain('P1'); expect(c.meta.guilty).toBe(1);
  });
  it('says something for every way of answering, with nothing left to fill in', () => {
    const all = new Set<string>(); for (const a of [0, 1, 2]) for (const b of [0, 1, 2]) { const { s, c } = lost(); say(s, a, b); expect(c.end!.fault).toBeTruthy(); expect(c.end!.fault).not.toMatch(/[{}]/); all.add(c.end!.fault!); expect(c.meta.guilty !== undefined).toBe((a === 0 && b === 1) || (a === 1 && b === 0)); } expect(all.size).toBeGreaterThan(4);
  });
  it('whoever both agree on starts the next night looking like it', () => {
    const { s, c } = lost(); say(s, 0, 1); for (const p of [0, 1]) s.handle(p, { a: 'again' }); for (const p of [0, 1]) s.handle(p, { a: 'ready', v: true }); expect(heroOf(s, 0).silly).toBe('ears'); expect(heroOf(s, 1).silly).toBeUndefined(); expect(c.meta.guilty).toBeUndefined();
  });
  it('after a win the question is who carried whom, and nobody pays for it', () => {
    const all = new Set<string>(), C = story.together.carry; for (const a of [0, 1, 2]) for (const b of [0, 1, 2]) { const { s, c } = fight(); s.finish(true, Object.keys(story.endings)[0]); say(s, a, b); expect(c.end!.fault).toBeTruthy(); expect(c.end!.fault).not.toMatch(/[{}]/); all.add(c.end!.fault!); expect(c.meta.guilty).toBeUndefined(); } expect(all.size).toBeGreaterThan(6);
    const { s, c } = fight(); s.finish(true, Object.keys(story.endings)[0]); say(s, 0, 1); const [p, q] = c.players.map(z => z!.name); expect(c.end!.fault).toBe(C.agree.replace(/\{a\}/g, p).replace(/\{b\}/g, q));
  });
  it('a lost night says what was still in the bag, and a won one doesn’t', () => {
    const end = (win: boolean, f: (s: Session) => void) => { const { s, c } = fight(); s.run.bag = []; s.run.spark = 0; f(s); s.finish(win, win ? Object.keys(story.endings)[0] : undefined); return c.end!.tip; }, drink = (n: number) => (s: Session) => { s.run.bag = Array.from({ length: n }, (_, i) => ({ uid: 'p' + i, id: 'pocion' })); };
    expect(end(false, () => {})).toBeUndefined(); expect(end(false, drink(1))).toBeUndefined(); expect(end(false, drink(3))).toContain('3'); expect(end(true, drink(3))).toBeUndefined(); expect(end(false, s => { s.run.spark = 999; })).toBe(story.together.next.spark);
  });
});

describe('held by a guardian', () => {
  it('wriggling takes a little off, a few times, and only for whoever is in there', () => {
    const { s, ev } = fight(), h = heroOf(s, 0), b = s.run.battle!; b.hold = { u: h.id, two: true, dmg: 12 }; s.handle(1, { a: 'wriggle' }); expect(b.hold.dmg).toBe(12); for (let i = 0; i < WRIGGLES + 3; i++) s.handle(0, { a: 'wriggle' }); expect(b.hold.dmg).toBe(12 - WRIGGLES); expect(said(ev, 'wriggle')).toHaveLength(WRIGGLES);
  });
  it('it never gets all of it', () => { const { s } = fight(), b = s.run.battle!; b.hold = { u: heroOf(s, 0).id, two: true, dmg: 2 }; for (let i = 0; i < WRIGGLES; i++) s.handle(0, { a: 'wriggle' }); expect(b.hold.dmg).toBe(1); });
});

describe('the guardian’s door', () => {
  const door = (solo: boolean, hurt: boolean) => { const { s, S, c } = at(); c.solo = solo; S.startArea(); const r = s.run, f = r.floor!, lair = f.rooms.find(n => n.kind === 'boss')!, by = f.rooms.find(n => n.links.includes(lair.id))!; r.pending = []; r.prompt = null; S.enterRoom(by.id, null); r.battle = null; r.units = r.units.filter(u => u.team === 0); r.pending = []; r.prompt = null; r.scene.cleared = true; by.cleared = true; if (hurt) heroOf(s, 0).hp = 1; const e = r.scene.exits.find(z => z.to === lair.id)!; Object.assign(heroOf(s, 0), { x: e.x, y: e.y }); expect(s.handle(0, { a: 'exit', to: lair.id })).toBeNull(); return s; };
  it('says how everybody is before anyone goes in', () => { for (const solo of [true, false]) { const s = door(solo, true), q = s.run.prompt!; expect(q).toMatchObject({ kind: 'travel', art: 'lair' }); expect(q.text).toContain(heroOf(s, 0).name); expect(q.votes.filter(Boolean)).toHaveLength(solo ? 0 : 1); } expect(door(false, false).run.prompt!.text).not.toContain('H0'); });
  it('alone, it takes a yes', () => { const s = door(true, false); s.handle(0, { a: 'vote', id: s.run.prompt!.id, opt: 'si' }); expect(s.run.battle?.kind || s.run.prompt?.kind).toBeTruthy(); });
});

describe('a first night', () => {
  it('nobody is offered somebody else’s trade', () => {
    const { s, c, S } = at(); c.meta.runs = 1; s.run.area = 0; for (let i = 0; i < 40; i++) for (const p of [0, 1]) { const h = heroOf(s, p); for (const o of S.levelOptions(h) as { k: string; v: string }[]) if (o.k === 'skill') expect(PROFS[h.prof].skills).toContain(o.v); }
  });
});

describe('what the numbers say', () => {
  it('the damage of a critical hit is the one it does', () => {
    const m = field(), u = unit('explorador', 0, 1, 1), e = unit('guardian', 1, 2, 1, { hp: 90 }); e.base.hp = 90; u.base.skl = 60; const c = ctx(m, [u, e]), f = forecast(c, u, e, skillOf(u, 'attack')!, u); expect(f.big).toBeGreaterThan(f.dmg);
    for (let seed = 1, seen = 0; seed < 200 && seen < 3; seed++) { const a = structuredClone(u), d = structuredClone(e), k = ctx(m, [a, d], seed); act(k, a, 'attack', d.x, d.y); const hit = k.ev.find(v => v.e === 'dmg' && v.u === d.id) as any; if (hit?.crit) { seen++; expect(hit.n).toBe(f.big); } }
  });
  it('a push says what it lands on', () => {
    const m = field(), u = unit('guardian', 0, 1, 1, { mp: 9 }), e = unit('espadachin', 1, 2, 1, { hp: 60 }), sk = skillOf({ ...u, known: ['empujon'], skills: ['empujon'] }, 'empujon')!; tile(m, 3, 1).o = 'trap'; tile(m, 4, 1).o = 'trap'; expect(forecast(ctx(m, [u, e]), u, e, sk, u).push).toMatch(/into the trap/);
  });
  it('dares that name somebody name the right one', () => { for (const d of Object.values(DARES)) expect(d.desc.replace('{b}', 'Leo')).not.toMatch(/[{}]/); });
});

describe('two people at two doors', () => {
  const room = (kind: 'any' | 'boss') => { const { s, S, c, ev } = at(); S.startArea(); const r = s.run, f = r.floor!, by = kind === 'boss' ? f.rooms.find(n => n.links.some(l => f.rooms.find(z => z.id === l)!.kind === 'boss'))! : f.rooms.find(n => n.links.length > 2)!; S.enterRoom(by.id, null); r.battle = null; r.units = r.units.filter(u => u.team === 0); r.pending = []; r.prompt = null; r.scene.cleared = true; by.cleared = true; ev.length = 0; return { s, S, c, ev, r, by, go: (p: number, to: string) => { const e = r.scene.exits.find(z => z.to === to)!; Object.assign(heroOf(s, p), { x: e.x, y: e.y }); return s.handle(p, { a: 'exit', to }); } }; };
  const settle = (s: Session, win: number) => { const q = s.run.prompt!; expect(q.duel).toBeTruthy(); s.handle(1 - win, { a: 'duel', ms: 900 }); s.handle(win, { a: 'duel', ms: 100 }); };
  it('two ways to the same kind of place never read the same, and a tough fight says who is hurt', () => {
    for (const kind of ['event', 'fight']) { const { s, r, go } = room('any'), [x, y] = r.scene.exits.map(e => e.to); for (const n of r.floor!.rooms) if (n.id === x || n.id === y) { n.kind = kind as any; n.visited = false; } go(0, x); go(1, y); const t = r.prompt!.options.map(o => o.text); expect(t[0]).not.toBe(t[1]); expect(t[0]).toMatch(/\((detour|onward|north|south|east|west)\)$/); }
    for (const hurt of [true, false]) { const { r, go } = room('any'), x = r.scene.exits[0].to, u = r.units.find(q => q.team === 0)!; const n = r.floor!.rooms.find(q => q.id === x)!; n.kind = 'elite'; n.visited = false; if (hurt) u.hp = 1; go(0, x); expect(r.prompt!.text.includes(`${u.name} isn’t in great shape. `)).toBe(hurt); }
  });
  it('settle it with the lantern, and everybody goes where the quicker one wanted', () => {
    for (const win of [0, 1]) { const { s, r, go } = room('any'), [x, y] = r.scene.exits.map(e => e.to); expect(go(0, x)).toBeNull(); expect(go(1, y)).toBeNull(); expect(r.prompt).toMatchObject({ title: 'Which way?', data: { fork: 1 } }); expect(r.prompt!.options.map(o => o.id)).toEqual([x, y]); expect(new Set(r.prompt!.options.map(o => o.text)).size).toBe(2); settle(s, win); expect(r.room === [x, y][win] || r.prompt?.kind === 'travel').toBe(true); }
  });
  it('still ask before going in to a guardian', () => { const { s, r, by, go } = room('boss'), lair = by.links.find(l => r.floor!.rooms.find(z => z.id === l)!.kind === 'boss')!, o = by.links.find(l => l !== lair)!; go(0, o); go(1, lair); settle(s, 1); expect(r.room).toBe(by.id); expect(r.prompt).toMatchObject({ kind: 'travel', art: 'lair' }); });
  it('survives being saved in the middle', () => { const { c, r, go } = room('any'), [x, y] = r.scene.exits.map(e => e.to); go(0, x); go(1, y); const z = JSON.parse(JSON.stringify(c)) as Campaign; expect(mend(z)).toEqual([]); expect(z.run!.prompt!.duel).toBeTruthy(); });
  it('the way back is announced once in each area', () => { const { S } = at(); S.startArea(); S.ev.length = 0; S.leads(0); S.leads(1); S.leads(0); expect(S.ev.filter((e: Ev) => e.e === 'toast' && /leads the way back/.test(e.text))).toHaveLength(1); });
});
describe('a wrapped present', () => {
  it('is only open once its owner has torn it', () => { const { s, S } = at(); S.relic(1, 'A gift'); const q = s.run.pending.at(-1)!; s.handle(0, { a: 'tear', id: q.id }); expect(q.open).toBeUndefined(); s.handle(1, { a: 'tear', id: q.id }); expect(q.open).toBe(true); });
});
describe('a place they have been to before', () => {
  it('only has somebody to offer a chair where there are people', () => { const T = story.back.again[0].text, seen: string[] = []; for (let seed = 1; seed < 60; seed++) { const { s, S, c } = at(seed); S.startArea(); c.meta.seen = (events as { id: string }[]).map(e => e.id); s.run.prompt = null; S.startEvent(); const q = s.run.prompt as any; if (q?.options.some((o: any) => o.text === T)) seen.push(q.data.ev); } expect(seen.length).toBeGreaterThan(0); expect(seen.filter(k => !COMPANY.includes(k))).toEqual([]); });
});
