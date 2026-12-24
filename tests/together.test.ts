import { describe, expect, it } from 'vitest';
import { act, forecast, skillOf, toss, validToss } from '../src/shared/combat';
import { newCampaign, Session } from '../src/shared/session';
import type { Campaign, Unit } from '../src/shared/types';
import story from '../src/shared/content/story.json';
import { ctx, field, started, tile, unit } from './helpers';

const last = (ev: any[][]) => ev[ev.length - 1];
const goTo = (s: Session, kind: string) => { const f = s.run.floor!, n = f.rooms.find(q => q.kind === kind)!; s.run.pending = []; s.run.prompt = null; s.enterRoom(n.id, null); return n; };
/** Both players vote to leave and end up in the first area. */
const out = (s: Session) => { s.run.pending = []; s.handle(0, { a: 'exit', to: 'depart' }); s.handle(1, { a: 'vote', id: s.run.prompt!.id, opt: 'si' }); const q = s.run.prompt; if (q) [0, 1].forEach(p => s.handle(p, { a: 'vote', id: q.id, opt: q.options[0].id })); };

describe('duet', () => {
  it('hits at full strength only when the two players do it together, and the preview is exact', () => {
    const run = (owner: number) => { const m = field(), a = unit('espadachin', 0, 3, 4), b = unit('espadachin', 0, 5, 4, { owner }), e = unit('espadachin', 1, 4, 4); e.hp = e.base.hp = 200; const c = ctx(m, [a, b, e]); const f = forecast(c, a, e, skillOf(a, 'attack')!); act(c, a, 'attack', 4, 4); const pin = c.ev.filter(z => z.e === 'dmg' && z.u === e.id).at(-1) as any; return { f, n: pin.n }; };
    const one = run(0), two = run(1); expect(one.f.pincer!.duet).toBe(false); expect(two.f.pincer!.duet).toBe(true); expect(two.f.pincer!.dmg).toBeGreaterThan(one.f.pincer!.dmg); expect(two.n).toBe(two.f.pincer!.dmg); expect(one.n).toBe(one.f.pincer!.dmg);
  });
});
describe('toss', () => {
  it('goes over obstacles, leaves the friend their turn and shoves whoever they land next to', () => {
    const m = field(), a = unit('espadachin', 0, 2, 4), b = unit('arquero', 0, 2, 3, { owner: 1 }), e = unit('espadachin', 1, 5, 4), c = ctx(m, [a, b, e]); for (let y = 0; y < 9; y++) tile(m, 3, y).o = 'rock'; m.tiles[4 * 9 + 6].t = 'void';
    expect(validToss(c, a, b, 3, 4)).toBeTruthy(); expect(validToss(c, a, b, 6, 4)).toBeTruthy(); expect(validToss(c, a, e, 4, 4)).toBeTruthy(); expect(validToss(c, a, b, 4, 4)).toBeNull();
    toss(c, a, b, 4, 4); expect([b.x, b.y, b.acted, b.moved, a.acted]).toEqual([4, 4, false, false, true]); expect(e.hp).toBe(0);
  });
  it('is one order for the server too, and only for your own unit', () => {
    const { s } = started(); out(s); goTo(s, 'fight'); const us = s.run.units.filter(u => u.team === 0), a = us.find(u => u.owner === 0 && u.kind === 'hero')!, b = us.find(u => u.owner === 1)!; const spot = (u: Unit, x: number, y: number) => { u.x = x; u.y = y; }; const m = s.run.scene.map; m.tiles.forEach(t => { t.t = 'stone'; t.h = 1; delete t.o; }); s.run.units.filter(u => u.team === 1).forEach((e, i) => spot(e, 0, i)); us.forEach((u, i) => spot(u, m.w - 1, i)); spot(a, 4, 4); spot(b, 4, 5);
    expect(s.handle(1, { a: 'toss', u: a.id, who: b.id, x: 6, y: 4 })).toBeTruthy(); expect(s.handle(0, { a: 'toss', u: a.id, who: b.id, x: 6, y: 4 })).toBeNull(); expect([b.x, b.y, b.acted, a.acted]).toEqual([6, 4, false, true]);
  });
});
describe('presents', () => {
  it('stay secret, wait for the next fire and come out better', () => {
    const { s } = started(), r = s.run; r.pending = []; s.give('casco'); const it = r.bag.at(-1)!, n = r.bag.length; expect(s.handle(0, { a: 'wrap', uid: it.uid, note: 'For you' })).toBeNull(); expect(r.bag.length).toBe(n - 1); const v = s.view().run.gifts[0]; expect(v).toEqual({ id: v.id, from: 0, to: 1, at: v.at }); expect(JSON.stringify(s.view())).not.toContain('For you');
    s.give('pocion'); expect(s.handle(0, { a: 'wrap', uid: r.bag.at(-1)!.uid })).toBeTruthy(); expect(s.handle(1, { a: 'unwrap', id: v.id })).toBeTruthy(); out(s); expect(s.handle(1, { a: 'unwrap', id: v.id })).toBeTruthy(); goTo(s, 'camp'); expect(s.handle(0, { a: 'unwrap', id: v.id })).toBeTruthy(); expect(s.handle(1, { a: 'unwrap', id: v.id })).toBeNull(); expect(s.run.bag.find(q => q.uid === it.uid)!.up).toBe(1); expect(s.run.gifts).toEqual([]);
  });
});
describe('choosing together', () => {
  const event = () => { const g = started(); out(g.s); goTo(g.s, 'event'); return g; };
  it('hides what the other one picked, and rewards the same idea', () => {
    const { s, ev } = event(), q = s.run.prompt!, o = q.options.find(z => !z.locked)!; s.handle(0, { a: 'vote', id: q.id, opt: o.id }); expect(s.view().run.prompt.votes).toEqual(['?', null]); const f0 = s.run.flags.hermandad || 0; s.handle(1, { a: 'vote', id: q.id, opt: o.id }); expect(s.run.flags.hermandad).toBe(f0 + 1); expect(last(ev).some(e => e.e === 'toast' && /same idea/.test(e.text))).toBe(true);
  });
  it('giving up takes both players', () => { const { s, c } = started(); s.handle(0, { a: 'abandon' }); expect(c.stage).toBe('run'); s.handle(1, { a: 'abandon', v: false }); expect(c.players[0]!.quit).toBeUndefined(); s.handle(0, { a: 'abandon' }); s.handle(1, { a: 'abandon' }); expect(c.stage).toBe('end'); s.handle(0, { a: 'again' }); expect(c.stage).toBe('end'); s.handle(1, { a: 'again' }); expect(c.stage).toBe('lobby'); });
  it('one player alone can still give up when the other is long gone', () => { const { s, c } = started(); c.players[1]!.online = false; c.players[1]!.gone = true; s.handle(0, { a: 'abandon' }); expect(c.stage).toBe('end'); });
});
describe('snowballs', () => {
  it('fly at any moment without changing the fight', () => { const { s, ev } = started(); out(s); goTo(s, 'fight'); const before = JSON.stringify([s.run.units.map(u => [u.id, u.hp, u.acted, u.x, u.y]), s.run.rng]); expect(s.handle(0, { a: 'snow' })).toBeNull(); expect(last(ev)[0]).toMatchObject({ e: 'snow', to: s.run.units.find(u => u.owner === 1 && u.kind === 'hero')!.id }); expect(JSON.stringify([s.run.units.map(u => [u.id, u.hp, u.acted, u.x, u.y]), s.run.rng])).toBe(before); });
});
void newCampaign; export type { Campaign };
