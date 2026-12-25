import { describe, expect, it } from 'vitest';
import { act, forecast, skillOf, toss, validToss } from '../src/shared/combat';
import { newCampaign, rules, Session } from '../src/shared/session';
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
    const { s } = started(); out(s); goTo(s, 'fight'); const us = s.run.units.filter(u => u.team === 0), a = us.find(u => u.owner === 0 && u.kind === 'hero')!, b = us.find(u => u.owner === 1)!; const spot = (u: Unit, x: number, y: number) => { u.x = x; u.y = y; }; s.run.battle!.obj = { k: 'rout' }; const m = s.run.scene.map; m.tiles.forEach(t => { t.t = 'stone'; t.h = 1; delete t.o; }); s.run.units.filter(u => u.team === 1).forEach((e, i) => spot(e, 0, i)); us.forEach((u, i) => spot(u, m.w - 1, i)); spot(a, 4, 4); spot(b, 4, 5);
    expect(s.handle(1, { a: 'toss', u: a.id, who: b.id, x: 6, y: 4 })).toBeTruthy(); expect(s.handle(0, { a: 'toss', u: a.id, who: b.id, x: 6, y: 4 })).toBeNull(); expect([b.x, b.y, b.acted, a.acted]).toEqual([6, 4, false, true]);
  });
});
describe('presents', () => {
  it('stay secret, wait for the next fire and come out better', () => {
    const { s } = started(), r = s.run; r.pending = []; s.give('casco'); const it = r.bag.at(-1)!, n = r.bag.length; expect(s.handle(0, { a: 'wrap', uid: it.uid, note: 'For you' })).toBeNull(); expect(r.bag.length).toBe(n - 1); const v = s.view().run.gifts[0]; expect(v).toEqual({ id: v.id, from: 0, to: 1, at: v.at }); expect(JSON.stringify(s.view())).not.toContain('For you');
    s.give('pocion'); expect(s.handle(0, { a: 'wrap', uid: r.bag.at(-1)!.uid })).toBeTruthy(); expect(s.handle(1, { a: 'unwrap', id: v.id })).toBeTruthy(); out(s); expect(s.handle(1, { a: 'unwrap', id: v.id })).toBeTruthy(); goTo(s, 'camp'); expect(s.handle(0, { a: 'unwrap', id: v.id })).toBeTruthy(); expect(s.handle(1, { a: 'unwrap', id: v.id })).toBeNull(); expect(s.run.bag.find(q => q.uid === it.uid)!.up).toBe(1); expect(s.run.gifts).toEqual([]);
  });
});
describe('best of three', () => {
  it('keeps the vote as it was, moves the ears around and ends after two wins', () => {
    const { s, ev } = started(); out(s); goTo(s, 'event'); const r = s.run, q = r.prompt!, o = q.options.filter(z => !z.locked), tap = (win: number) => { s.handle(1 - win, { a: 'duel', ms: 900 }); s.handle(win, { a: 'duel', ms: 100 }); };
    s.handle(0, { a: 'vote', id: q.id, opt: o[0].id }); s.handle(1, { a: 'vote', id: q.id, opt: o[1].id }); tap(0); r.battle = null; r.units = r.units.filter(u => u.team === 0); r.pending = []; r.prompt = null; r.scene.cleared = true;
    const hat = () => r.units.filter(u => u.kind === 'hero').sort((a, b) => a.owner - b.owner).map(u => u.silly); expect(hat()).toEqual([undefined, 'ears']); const room = r.room; s.handle(1, { a: 'reply', v: 2 });
    expect(r.prompt).toMatchObject({ art: 'bout', votes: ['0', '1'], data: { bout: [0, 0], by: 1 } }); const first = (r.prompt as any).id; tap(1); expect(r.prompt).toMatchObject({ data: { bout: [0, 1] } }); expect((r.prompt as any).id).not.toBe(first); tap(0); expect(r.prompt).toMatchObject({ data: { bout: [1, 1] } }); tap(1);
    expect(r.prompt).toBeNull(); expect(hat()).toEqual(['ears', undefined]); expect(r.room).toBe(room); expect(last(ev).find(e => e.e === 'duel')).toMatchObject({ bout: [1, 2] }); s.handle(0, { a: 'reply', v: 0 }); expect(r.prompt).toBeNull(); expect((s as any).canBout()).toBe(false); r.area = 1; expect((s as any).canBout()).toBe(true); /* once in each area */
  });
  it('two people who both tap too soon both lose something', () => { const { s } = started(); out(s); goTo(s, 'event'); const r = s.run, q = r.prompt!, o = q.options.filter(z => !z.locked); [0, 1].forEach(p => s.handle(p, { a: 'vote', id: q.id, opt: o[p].id })); [0, 1].forEach(p => s.handle(p, { a: 'duel', ms: -1 })); expect(r.units.filter(u => u.kind === 'hero').map(u => u.silly)).toEqual(['ears', 'ears']); });
  it('waits for a quiet moment', () => { const { s, S } = Object.assign(started(), {}) as any; out(s); goTo(s, 'event'); s.run.scene.cleared = false; expect((S || s as any).canBout()).toBe(false); });
});
describe('choosing together', () => {
  const event = () => { const g = started(); out(g.s); goTo(g.s, 'event'); return g; };
  it('hides what the other one picked, and rewards the same idea', () => {
    const { s, ev } = event(), q = s.run.prompt!, o = q.options.find(z => !z.locked)!; s.handle(0, { a: 'vote', id: q.id, opt: o.id }); expect(s.view().run.prompt.votes).toEqual(['?', null]); const f0 = s.run.flags.hermandad || 0; s.handle(1, { a: 'vote', id: q.id, opt: o.id }); expect(s.run.flags.hermandad).toBe(f0 + 1); expect(last(ev).some(e => e.e === 'toast' && /same idea/.test(e.text))).toBe(true);
  });
  it('lets the lantern settle a disagreement: the faster tap wins, a tap too soon loses, and nobody waits forever', () => {
    const split = () => { const g = event(), q = g.s.run.prompt!, o = q.options.filter(z => !z.locked); g.s.handle(0, { a: 'vote', id: q.id, opt: o[0].id }); g.s.handle(1, { a: 'vote', id: q.id, opt: o[1].id }); expect(g.s.run.prompt!.duel!.taps).toEqual([null, null]); return { ...g, q, o }; }, duel = (ev: any[][]) => ev.flat().find(e => e.e === 'duel');
    const a = split(); expect(a.s.view().run.prompt.votes).toEqual([a.o[0].id, a.o[1].id]); a.s.handle(0, { a: 'duel', ms: 412 }); expect(a.s.view().run.prompt.duel.taps).toEqual([0, null]); a.s.handle(0, { a: 'duel', ms: 1 }); a.s.handle(1, { a: 'duel', ms: 299.6 }); expect(duel(a.ev)).toMatchObject({ win: 1, ms: [412, 300], text: a.o[1].text }); expect(a.s.c.run!.prompt?.id).not.toBe(a.q.id); expect(a.s.run.stats.by![1].duel).toBe(1); expect(a.ev.flat().some((e: any) => e.e === 'snow' && e.hit)).toBe(true);
    const b = split(); b.s.handle(1, { a: 'duel', ms: -1 }); b.s.handle(0, { a: 'duel', ms: 2000 }); expect(duel(b.ev)).toMatchObject({ win: 0, ms: [2000, -1] });
    const c = split(); c.s.handle(0, { a: 'duel', ms: -1 }); c.s.handle(1, { a: 'duel', ms: -1 }); expect(duel(c.ev).luck).toBe(true);
    const d = split(); d.s.handle(1, { a: 'duel', ms: 900 }); d.s.handle(1, { a: 'duel' }); expect(d.s.run.prompt!.duel).toBeTruthy(); d.s.run.prompt!.duel!.at -= 60000; d.s.handle(1, { a: 'duel' }); expect(duel(d.ev)).toMatchObject({ win: 1, ms: [null, 900] });
    const e = split(); e.s.handle(0, { a: 'duel', ms: 300 }); e.c.players[1]!.online = false; e.s.handle(0, { a: 'without' }); expect(e.s.c.run!.prompt?.id).not.toBe(e.q.id);
    const f = split(); f.s.handle(1, { a: 'vote', id: f.q.id, opt: f.o[0].id }); expect(f.s.c.run!.prompt?.id).not.toBe(f.q.id); expect(duel(f.ev)).toBeUndefined();
  });
  it('a present that was never opened is still there at the end', () => { const { s, c } = started(); s.run.pending = []; s.give('casco'); s.handle(0, { a: 'wrap', uid: s.run.bag.at(-1)!.uid, note: 'For you' }); s.handle(0, { a: 'abandon' }); s.handle(1, { a: 'abandon' }); expect(c.end!.gifts).toMatchObject([{ from: 0, to: 1, note: 'For you', item: { id: 'casco' } }]); });
  it('nobody is ready for rules that they haven’t seen', () => {
    const { s, c, ev } = started(); s.finish(true); for (const p of [0, 1]) s.handle(p, { a: 'again' }); expect(c.stage).toBe('lobby'); s.handle(0, { a: 'diff', v: 0 }); (s as any).ruled = undefined; const old = rules(c);
    s.handle(1, { a: 'ready', v: true, seen: old }); expect(c.players[1]!.ready).toBe(true); s.handle(1, { a: 'ready', v: false });
    expect(s.handle(0, { a: 'diff', v: 2 })).toBeNull(); s.handle(1, { a: 'ready', v: true, seen: old }); expect(last(ev).find(e => e.e === 'toast')?.own?.[1]).toMatch(/changed the plan/); expect(c.players[1]!.ready).toBe(false); s.handle(0, { a: 'ready', v: true, seen: old }); expect(c.players[0]!.ready).toBe(true); // whoever changed them knows
    s.handle(1, { a: 'ready', v: true, seen: rules(c) }); expect(c.stage).toBe('run'); expect(c.diff).toBe(2);
  });
  it('a win makes up for wanting to give up', () => { const { s, c } = started(); out(s); goTo(s, 'fight'); expect(s.run.battle).toBeTruthy(); s.handle(0, { a: 'abandon' }); expect(c.players[0]!.quit).toBe(true); (s as any).endBattle('win'); expect(c.stage).toBe('run'); expect(c.players[0]!.quit).toBeUndefined(); });
  it('giving up takes both players', () => { const { s, c } = started(); s.handle(0, { a: 'abandon' }); expect(c.stage).toBe('run'); s.handle(1, { a: 'abandon', v: false }); expect(c.players[0]!.quit).toBeUndefined(); s.handle(0, { a: 'abandon' }); s.handle(1, { a: 'abandon' }); expect(c.stage).toBe('end'); s.handle(0, { a: 'again' }); expect(c.stage).toBe('end'); s.handle(1, { a: 'again' }); expect(c.stage).toBe('lobby'); });
  it('one player alone can still give up when the other is long gone', () => { const { s, c } = started(); c.players[1]!.online = false; c.players[1]!.gone = true; s.handle(0, { a: 'abandon' }); expect(c.stage).toBe('end'); });
});
describe('snowballs', () => {
  it('fly at any moment without changing the fight', () => { const { s, ev } = started(); out(s); goTo(s, 'fight'); const before = JSON.stringify([s.run.units.map(u => [u.id, u.hp, u.acted, u.x, u.y]), s.run.rng]); expect(s.handle(0, { a: 'snow' })).toBeNull(); expect(last(ev)[0]).toMatchObject({ e: 'snow', to: s.run.units.find(u => u.owner === 1 && u.kind === 'hero')!.id }); expect(JSON.stringify([s.run.units.map(u => [u.id, u.hp, u.acted, u.x, u.y]), s.run.rng])).toBe(before); });
});
void newCampaign; export type { Campaign };
