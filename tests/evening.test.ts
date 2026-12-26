import { describe, expect, it } from 'vitest';
import { alive, hurt } from '../src/shared/combat';
import { ITEMS } from '../src/shared/content';
import story from '../src/shared/content/story.json';
import { Rng } from '../src/shared/rng';
import { Session } from '../src/shared/session';
import type { Ev } from '../src/shared/types';
import { started } from './helpers';

const clear = (s: Session) => { s.run.pending = []; s.run.prompt = null; }, hero = (s: Session, p: number) => s.run.units.find(u => u.kind === 'hero' && u.owner === p)!, all = (ev: Ev[][]) => ev.flat();
/** Straight into the first fight. */
const fight = (s: Session) => { clear(s); s.startArea(); const n = s.run.floor!.rooms.find(q => q.kind === 'fight')!; clear(s); s.enterRoom(n.id, null); clear(s); };
/** Both heroes go down, in this order, and the last blow is somebody's action. */
const fall = (s: Session, order: number[]) => { const c = (s as unknown as { ctx(): Parameters<typeof hurt>[0] }).ctx(); for (const p of order) hurt(c, hero(s, p), 999, {}); s.run.units.forEach(u => { if (u.team === 0 && alive(u)) u.acted = true; }); s.run.units.filter(u => u.team === 0 && alive(u)).slice(0, 1).forEach(u => { u.acted = false; s.handle(u.owner, { a: 'wait', u: u.id, f: 0 }); }); };

describe('the first evening', () => {
  it('has one spare lantern for when both fall, and it knows who fell first', () => {
    const { s, c, ev } = started(0); fight(s); expect(s.run.battle!.challenge).toBeUndefined(); delete s.run.battle!.soft; fall(s, [1, 0]); expect(c.stage).toBe('run'); expect(all(ev).some(e => e.e === 'banner' && e.text === story.mercy.title)).toBe(true); expect(JSON.stringify(all(ev).filter(e => e.e === 'cine'))).toContain(`I bet it was ${hero(s, 1).name}`);
    expect(alive(hero(s, 0)) && alive(hero(s, 1))).toBe(true); fall(s, [0, 1]); expect(c.stage).toBe('end');
  });
  it('is the only one with a spare lantern, except on Relaxed', () => { const { s, c } = started(5); fight(s); s.run.diff = 0; fall(s, [1, 0]); expect(c.stage).toBe('run'); expect(s.run.units.filter(u => u.kind === 'hero').every(u => !u.down)).toBe(true); s.run.diff = 1; delete s.run.flags.farol; expect(s.run.battle!.challenge).toBeDefined(); fall(s, [1, 0]); expect(c.stage).toBe('end'); });
  it('goes on through a second try if the first one ended early, but not after a guardian has been met farther on', () => {
    const { s, c } = started(5), S = s as unknown as { novices(): boolean }, night = { n: 1, at: 0, diff: 0, area: 0, who: [] }; c.meta.runs = 2; c.meta.book = [night]; expect(S.novices()).toBe(true); expect((s.view() as typeof c).meta.green).toBe(true); expect((s.view() as typeof c).meta.book).toBeUndefined();
    c.meta.book = [{ ...night, area: 1 }]; expect(S.novices()).toBe(false); expect((s.view() as typeof c).meta.green).toBeUndefined(); c.meta.book = [night]; c.meta.runs = 4; expect(S.novices()).toBe(false); c.meta.runs = 2; s.run.area = 1; expect(S.novices()).toBe(false);
  });
  it('has a plain second fight', () => {
    for (let k = 0; k < 6; k++) { const { s: S } = started(0); fight(S); (S as unknown as { rng: Rng }).rng = new Rng(900 + k * 77); expect(S.run.battle!.obj.k).toBe('rout'); S.run.battle = null; S.run.units = S.run.units.filter(u => u.team === 0); S.run.scene.cleared = true; S.run.floor!.rooms.find(q => q.id === S.run.room)!.cleared = true; const n = S.run.floor!.rooms.find(q => q.kind === 'fight' && !q.cleared); if (!n) continue; S.enterRoom(n.id, null); expect(S.run.battle!.obj.k).toBe('rout'); }
  });
  it('starts with a piece of gear that somebody can put on at once', () => {
    const { s } = started(0), r = s.run, q = r.pending.find(z => z.kind === 'relic' && z.player === 0)!, o = q.options[0], h = hero(s, 0), n = r.bag.length, d = ITEMS[o.v], old = h.gear[d.kind as 'weapon']; expect(s.handle(0, { a: 'pick', id: q.id, opt: o.id, to: h.id })).toBeNull(); expect(h.gear[d.kind as 'weapon']!.id).toBe(o.v); expect(r.bag.length).toBe(n + (old ? 1 : 0));
    const q1 = r.pending.find(z => z.kind === 'relic' && z.player === 1)!; s.handle(1, { a: 'pick', id: q1.id, opt: q1.options[0].id, to: h.id }); expect(h.gear[d.kind as 'weapon']!.id).toBe(o.v); expect(r.bag.some(i => i.id === q1.options[0].v)).toBe(true); // nobody dresses the other one
  });
});
describe('while somebody is away', () => {
  it('a question about giving up does not end the run by itself later on', () => {
    const { s, c } = started(); clear(s); s.handle(0, { a: 'abandon' }); expect(c.players[0]!.quit).toBe(true); c.players[1]!.online = false; s.handle(0, { a: 'without' }); expect(c.stage).toBe('run'); expect(c.players[0]!.quit).toBeUndefined(); s.handle(0, { a: 'abandon' }); expect(c.stage).toBe('end');
  });
  it('votes wait until the other one decides to go on, and the last screen too', () => {
    const { s, c } = started(); clear(s); c.players[1]!.online = false; s.handle(0, { a: 'exit', to: 'depart' }); expect(s.run.prompt?.kind).toBe('depart'); s.handle(0, { a: 'without' }); expect(s.run.prompt?.kind).not.toBe('depart'); s.finish(false); c.players[1]!.gone = false; s.handle(0, { a: 'again' }); expect(c.stage).toBe('end'); s.handle(0, { a: 'without' }); expect(c.stage).toBe('lobby');
  });
  it('they hear what happened to them when they come back, but not after a moment', () => {
    const { s, c } = started(), was = Date.now; clear(s); c.players[1]!.online = false; s.bookmark(1); s.run.gold -= 15; s.run.stats.rooms += 2; c.players[1]!.left!.moves = 3; expect(JSON.stringify(s.view())).toContain('left'); try { Date.now = () => was() + 61_000; expect(s.welcome(1)).toEqual([{ e: 'reply', p: 1, k: 'minded' }, { e: 'back', p: 1, text: 'P0 went on to 2 more places, moved your people 3 times and spent 15 gold.' }]); } finally { Date.now = was; } expect(s.welcome(1)).toEqual([]);
    s.bookmark(1); expect(s.welcome(1)).toEqual([]); s.bookmark(1); try { Date.now = () => was() + 61_000; expect((s.welcome(1)[0] as { text: string }).text).toBe('P0 didn’t touch a thing. Probably.'); } finally { Date.now = was; }
  });
  it('orders given to their people are counted', () => { const { s, c } = started(5); fight(s); c.players[1]!.online = false; s.bookmark(1); const u = s.run.units.find(q => q.owner === 1 && q.team === 0)!; expect(s.handle(0, { a: 'wait', u: u.id, f: 1 })).toBeNull(); expect(c.players[1]!.left!.moves).toBe(1); });
});
describe('small rules', () => {
  it('nobody walks around in the middle of a vote', () => { const { s } = started(), h = hero(s, 0); clear(s); s.run.prompt = { id: 'v', kind: 'event', title: '', text: '', votes: [null, null], data: {}, options: [{ id: 'a', text: '' }] }; expect(s.handle(0, { a: 'walk', u: h.id, x: h.x + 1, y: h.y })).toBe('There’s a vote going on'); });
  it('with nobody left to stop them, closing one seal is enough', () => {
    for (let seed = 1; seed < 60; seed++) { const { s } = started(seed); clear(s); s.startArea(); for (const n of s.run.floor!.rooms.filter(q => q.kind === 'fight')) { clear(s); s.run.floor!.rooms.forEach(q => { if (q !== n) q.cleared = q.kind === 'fight'; }); s.enterRoom(n.id, null); clear(s); const b = s.run.battle; if (b?.obj.k !== 'seals') { s.run.battle = null; s.run.units = s.run.units.filter(u => u.team === 0); continue; }
      const v = () => (s as unknown as { verdict(): string | null }).verdict(), t = s.run.scene.map.tiles.find(q => q.o === 'seal')!; s.run.units = s.run.units.filter(u => u.team === 0); expect(v()).toBeNull(); t.o = 'sealOff'; expect(v()).toBe('win'); return; } } throw new Error('no fight with seals');
  });
  it('a parcel from the last camp can be opened right there', () => { const { s } = started(), r = s.run; r.area = 2; clear(s); s.startArea(); const n = r.floor!.rooms.find(q => q.kind === 'camp')!; clear(s); s.enterRoom(n.id, null); clear(s); r.gold = 500; expect(s.handle(0, { a: 'parcel' })).toBeNull(); expect(s.handle(1, { a: 'unwrap', id: r.gifts![0].id })).toBeNull(); const it = r.bag.find(i => ITEMS[i.id].kind !== 'use')!, up = it.up || 0; expect(s.handle(0, { a: 'upgrade', uid: it.uid })).toBeNull(); expect(it.up).toBe(up + 1); });
});
