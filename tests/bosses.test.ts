import { describe, expect, it } from 'vitest';
import { act, forecast, hurt, skillOf, SPARK, toss, validToss } from '../src/shared/combat';
import { spawnNear } from '../src/shared/ai';
import { beacons } from '../src/shared/content/bosses';
import { dist } from '../src/shared/grid';
import { newCampaign, Session } from '../src/shared/session';
import type { Campaign, Unit } from '../src/shared/types';
import story from '../src/shared/content/story.json';
import { ctx, field, started, tile, unit } from './helpers';

const last = (ev: any[][]) => ev[ev.length - 1];
const goTo = (s: Session, kind: string) => { const f = s.run.floor!, n = f.rooms.find(q => q.kind === kind)!; s.run.pending = []; s.run.prompt = null; s.enterRoom(n.id, null); return n; };
/** Both players vote to leave and end up in the first area. */
const out = (s: Session) => { s.run.pending = []; s.handle(0, { a: 'exit', to: 'depart' }); s.handle(1, { a: 'vote', id: s.run.prompt!.id, opt: 'si' }); const q = s.run.prompt; if (q) [0, 1].forEach(p => s.handle(p, { a: 'vote', id: q.id, opt: q.options[0].id })); };

/** Both of them in front of a guardian, too healthy to fall. */
const boss = (seed = 3, prof = '') => { const g = started(seed); out(g.s); g.s.run.pending = []; const n = g.s.run.floor!.rooms.find(q => q.kind === 'boss')!; g.s.enterRoom(n.id, null); if (g.s.run.prompt) g.s.run.prompt = null; g.s.run.units.forEach(u => { if (u.team === 0) u.hp = u.base.hp = 900; else { u.st = []; if (u.boss && prof) u.prof = prof; } }); return g; };
const pass = (s: Session, turn: number) => { for (let i = 0; i < 6 && s.run.battle!.turn < turn; i++) { s.handle(0, { a: 'end' }); s.handle(1, { a: 'end' }); } };

describe('the lights in a boss fight', () => {
  it('every third turn two lights fall, and standing on both costs the guardian its turn', () => {
    const { s } = boss(3, 'custodio'); for (let i = 0; i < 4; i++) { if (s.run.battle!.turn === 2) break; s.handle(0, { a: 'end' }); s.handle(1, { a: 'end' }); } const b = s.run.battle!; expect(b.turn).toBe(2); expect(b.spots?.length).toBe(2);
    const [p, q] = b.spots!, g = s.run.units.find(u => u.boss)!, hp = g.hp, us = [0, 1].map(o => s.run.units.find(u => u.team === 0 && u.owner === o && u.hp > 0)!); [p, q].forEach((l, i) => { us[i].x = l.x; us[i].y = l.y; }); s.handle(0, { a: 'end' }); s.handle(1, { a: 'end' }); expect(g.hp).toBeLessThanOrEqual(hp - Math.round(g.base.hp * 0.1)); expect(b.spots).toBeUndefined(); expect(g.flags!.dazed).toBe(0);
  });
  it('are never covered by what a guardian calls in', () => { const { s } = boss(3, 'custodio'), c = (s as any).ctx(), p = s.run.units.find(u => u.boss)!; const free = new Set<string>(); for (let i = 0; i < 300; i++) { const q = spawnNear(c, p)!; free.add(q.x + ',' + q.y); } const spots = [...free].slice(1).map(k => ({ x: +k.split(',')[0], y: +k.split(',')[1] })); s.run.battle!.spots = spots as any; for (let i = 0; i < 40; i++) { const q = spawnNear(c, p); if (q) expect(spots.some(z => z.x === q.x && z.y === q.y)).toBe(false); } });
  it('do nothing if the same player covers both', () => { const { s } = boss(3, 'custodio'); for (let i = 0; i < 4 && s.run.battle!.turn < 2; i++) { s.handle(0, { a: 'end' }); s.handle(1, { a: 'end' }); } const l = s.run.battle!.spots!, us = s.run.units.filter(u => u.team === 0 && u.owner === 0); us.forEach((u, i) => { u.x = l[i].x; u.y = l[i].y; }); s.handle(0, { a: 'end' }); const g = s.run.units.find(u => u.boss)!, hp = g.hp; s.handle(1, { a: 'end' }); expect(g.hp).toBe(hp); });
});

describe('being held by a guardian', () => {
  /** As soon as somebody is held and everybody else out of reach. */
  const held = () => { for (let seed = 3; seed < 40; seed++) { const g = boss(seed); for (let t = 2; t < 5 && !g.s.run.battle?.hold; t++) pass(g.s, t); const b = g.s.run.battle; if (b?.hold) return { ...g, b, h: g.s.run.units.find(u => u.id === b.hold!.u)! }; } throw new Error('nobody was ever held'); };
  const beside = (s: Session, h: Unit, owner: number) => { const u = s.run.units.find(q => q.team === 0 && q.owner === owner && q !== h)!, c = s.ctx(), p = beacons(c)[0]; u.x = p.x; u.y = p.y; return u; };
  it('they can’t walk, and only the other player gets them out', () => {
    const { s, b, h } = held(); expect(h.st.some(q => q.id === 'root')).toBe(true); expect(b.hold!.two).toBe(true); beside(s, h, h.owner); s.handle(h.owner, { a: 'wait', u: s.run.units.find(q => q.team === 0 && q.owner === h.owner && q !== h)!.id, f: 0 }); expect(b.hold).toBeTruthy();
    const mate = beside(s, h, 1 - h.owner); s.handle(1 - h.owner, { a: 'wait', u: mate.id, f: 0 }); expect(b.hold).toBeUndefined(); expect(h.st.some(q => q.id === 'root')).toBe(false); expect(s.run.stats.by![1 - h.owner].free).toBe(1); expect(mate.prev).toBeFalsy(); expect(s.handle(1 - h.owner, { a: 'undo', u: mate.id })).toBeTruthy();
  });
  it('it hurts if nobody comes, but it never finishes anybody', () => { const { s, b, h } = held(); h.hp = 2; b.tele = []; const g = s.run.units.find(u => u.boss)!; g.skills = []; s.run.units = s.run.units.filter(u => u.team === 0 || u.boss); g.st.push({ id: 'stun', n: 2 }); let low = 2; const S = s as any, e = S.pulled.bind(s); S.pulled = (c: any, over: boolean) => { e(c, over); if (over) low = h.hp; }; s.handle(0, { a: 'end' }); s.handle(1, { a: 'end' }); expect(low).toBe(1); });
  it('a hard enough turn makes it let go, and it forgets its attack', () => {
    const { s, b, h, ev } = held(), g = s.run.units.find(u => u.boss)!; b.tele = [{ by: g.id, name: 'x', dmg: 1, tiles: [] }]; const u = s.run.units.find(q => q.team === 0 && q.owner === h.owner && q !== h)!, left = b.hold!.left!; expect(left).toBe(Math.round(g.base.hp / 4)); hurt(s.ctx(), g, left - 1); (s as any).pulled(s.ctx()); expect(b.hold).toBeTruthy(); expect(b.tele).toHaveLength(1);
    hurt(s.ctx(), g, 1); s.handle(h.owner, { a: 'wait', u: u.id, f: 0 }); expect(b.hold).toBeUndefined(); expect(b.tele).toHaveLength(0); expect(h.st.some(q => q.id === 'root')).toBe(false); expect(last(ev).some(q => q.e === 'banner' && q.text === story.together.hold.loose)).toBe(true); expect(s.run.stats.by?.[1 - h.owner]?.free || 0).toBe(0);
  });
  it('anybody will do when one of them is playing alone', () => { const { s, b, h } = held(); b.hold!.two = false; const u = beside(s, h, h.owner); s.handle(h.owner, { a: 'wait', u: u.id, f: 0 }); expect(b.hold).toBeUndefined(); });
});
describe('what each guardian asks for', () => {
  const seen = (prof: string, half = false) => { const l: string[] = []; for (let seed = 3; seed < 9; seed++) { const { s } = boss(seed, prof), b = s.run.battle!; if (half) s.run.units.find(u => u.boss)!.phase2 = true; for (let t = 2; t < 8 && s.run.battle; t++) { pass(s, t); if (b.turn === t) l.push(t + (b.hold ? 'h' : '') + (b.spots ? 's' : '')); } } return l; };
  it('the first one holds on, the second one hates two lights, and the last one does both', () => {
    const a = seen('ciervo'), b = seen('custodio'), c = seen('farolera'), d = seen('farolera', true); expect(a.some(q => q.includes('h'))).toBe(true); expect(a.every(q => !q.includes('s'))).toBe(true); expect(b.some(q => q === '2s')).toBe(true); expect(b.every(q => !q.includes('h'))).toBe(true);
    expect(c.some(q => q === '2s')).toBe(true); expect(c.some(q => +q[0] % 3 === 0 && q.includes('h'))).toBe(true); expect(c.every(q => !q.includes('hs'))).toBe(true); expect(d.some(q => q.includes('hs'))).toBe(true);
  });
});
describe('the end of a guardian fight', () => {
  it('takes three turns at the very least, and leaves the two of them in step', () => {
    const { s } = boss(), g = s.run.units.find(u => u.boss)!, S = s as any, hit = () => { hurt(s.ctx(), g, 999); S.turning(s.ctx()); };
    hit(); expect(g.hp).toBe(Math.ceil(g.base.hp / 2)); expect(g.phase2).toBe(true); hit(); expect(g.hp).toBe(Math.ceil(g.base.hp / 2)); s.run.spark = 0; s.run.battle!.turn++; hit(); expect(g.hp).toBe(Math.ceil(g.base.hp / 5)); expect(s.run.spark).toBe(SPARK); s.run.battle!.turn++; hit(); expect(s.run.units.includes(g)).toBe(false);
  });
});
describe('after a guardian falls', () => {
  it('its story comes first, then a picture of everybody around the light, and only then the loot', () => {
    for (const seed of [3, 4, 5]) {
      const { s, ev } = boss(seed), g = s.run.units.find(u => u.boss)!, b = s.run.battle!, down = s.run.units.find(u => u.kind === 'comp' && u.owner === 1)!; down.hp = 0; down.down = true; s.run.units = s.run.units.filter(u => u.team === 0); void g;
      s.handle(0, { a: 'wait', u: s.run.units.find(u => u.owner === 0)!.id, f: 0 }); expect(s.run.battle).toBeNull(); expect(b.kind).toBe('boss'); const l = last(ev), at = (e: string, k?: string) => l.findIndex(q => q.e === e && (!k || q.kind === k)), shot = l[at('photo')];
      expect(at('cine')).toBeLessThan(at('up')); expect(at('up')).toBeLessThan(at('photo')); expect(at('photo')).toBeLessThan(at('banner', 'win')); expect(at('toast')).toBeGreaterThan(at('photo')); expect(shot).toMatchObject({ p: -1 });
      expect(shot.said.length).toBe(2); expect(new Set(shot.said.map((q: { who: string }) => q.who)).size).toBe(2); const us = s.run.units; us.forEach(u => { expect(dist(u, shot.prop)).toBeGreaterThan(0); expect(dist(u, shot.prop)).toBeLessThanOrEqual(4); }); expect(new Set(us.map(u => u.x + ',' + u.y)).size).toBe(us.length);
    }
  });
  it('every caption is a pair, and only names who it should', () => { for (const q of [...story.together.captions, ...story.together.trophies.flat()]) { expect(q.length).toBe(2); expect(q.join(' ').replace(/\{[ab]\}/g, '')).not.toMatch(/[{}]/); } expect(story.together.trophies.length).toBe(3); });
});
describe('the very first fight', () => {
  const first = (runs: number) => { const g = started(5); out(g.s); g.s.run.pending = []; g.s.run.prompt = null; g.s.c.meta.runs = runs; const n = g.s.run.floor!.rooms.find(q => q.kind === 'fight')!; g.s.enterRoom(n.id, null); g.s.run.pending = []; g.s.run.prompt = null; return g.s; };
  it('has one more enemy waiting for whoever has done the least', () => {
    const s = first(1), b = s.run.battle!, u = s.run.units.find(q => q.team === 0 && q.owner === 0)!; (s.run.stats.by ??= {})[0] = { dmg: 40 }; s.run.units = s.run.units.filter(q => q.team === 0); s.handle(0, { a: 'wait', u: u.id, f: 0 });
    expect(s.run.battle).toBe(b); const e = s.run.units.find(q => q.team === 1)!; expect(e).toBeTruthy(); expect(Math.min(...s.run.units.filter(q => q.owner === 1).map(q => dist(q, e)))).toBeLessThanOrEqual(2);
    s.run.units = s.run.units.filter(q => q.team === 0); s.handle(1, { a: 'wait', u: s.run.units.find(q => q.owner === 1 && !q.acted)!.id, f: 0 }); expect(s.run.battle).toBeNull();
  });
  it('is over when it’s over from the second run on', () => { const s = first(2); s.run.battle!.obj = { k: 'rout' }; s.run.units = s.run.units.filter(q => q.team === 0); s.handle(0, { a: 'wait', u: s.run.units[0].id, f: 0 }); expect(s.run.battle).toBeNull(); });
});
