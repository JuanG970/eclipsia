import { describe, expect, it } from 'vitest';
import { alive, hurt } from '../src/shared/combat';
import story from '../src/shared/content/story.json';
import { newCampaign, Session } from '../src/shared/session';
import type { Ev, Unit } from '../src/shared/types';
import { COMPS, hero, started } from './helpers';

const clear = (s: Session) => { s.run.pending = []; s.run.prompt = null; }, who = (s: Session, p: number) => s.run.units.find(u => u.kind === 'hero' && u.owner === p)!;
const fight = (s: Session) => { clear(s); s.startArea(); const n = s.run.floor!.rooms.find(q => q.kind === 'fight')!; clear(s); s.enterRoom(n.id, null); clear(s); };
const last = (ev: Ev[][]) => ev[ev.length - 1], drop = (s: Session, u: Unit) => { hurt((s as unknown as { ctx(): Parameters<typeof hurt>[0] }).ctx(), u, 999, {}); };
const lobby = () => { const c = newCampaign('ABCDE', false), ev: Ev[][] = [], s = new Session(c, { emit: e => ev.push(e), save() {} }); for (const i of [0, 1]) { c.players[i] = { name: 'P' + i, token: 't' + i, hero: null, comp: null, ready: false, online: true }; s.handle(i, { a: 'hero', hero: hero(i ? 'arquero' : 'espadachin', 'H' + i) }); } return { c, s, ev }; };

describe('before setting out', () => {
  it('changing how hard it is asks the other one again, and tells them', () => {
    const { c, s, ev } = lobby(); s.handle(0, { a: 'comp', comp: COMPS[0] }); s.handle(1, { a: 'comp', comp: COMPS[1] }); s.handle(1, { a: 'ready', v: true }); s.handle(0, { a: 'diff', v: 2 }); expect(c.players[1]!.ready).toBe(false); const t = last(ev).find(e => e.e === 'toast')!; expect(t).toMatchObject({ text: 'P0 picked Hard' });
    s.handle(1, { a: 'ready', v: true }); s.handle(0, { a: 'diff', v: 2 }); expect(c.players[1]!.ready).toBe(true); // it already was
  });
  it('a companion goes with whoever asked first', () => { const { c, s } = lobby(); expect(s.handle(0, { a: 'comp', comp: COMPS[2] })).toBeNull(); expect(s.handle(1, { a: 'comp', comp: COMPS[2] })).toBeTruthy(); expect([c.players[0]!.comp, c.players[1]!.comp]).toEqual([COMPS[2], null]); });
});
describe('between the two of them', () => {
  it('a dare is said to the other one’s face, and both can be answered', () => {
    const { s, ev } = started(5); clear(s); (s as unknown as { askDares(): void }).askDares(); const [a, b] = [0, 1].map(p => s.run.pending.find(q => q.player === p && q.kind === 'dare')!);
    s.handle(0, { a: 'pick', id: a.id, opt: a.options[0].id }); expect(last(ev).find(e => e.e === 'reply')).toMatchObject({ p: 1, k: 'dare', text: a.options[0].desc }); s.handle(1, { a: 'pick', id: b.id, opt: b.options[0].id }); expect(last(ev).find(e => e.e === 'reply')).toMatchObject({ p: 0, k: 'dare' });
    for (const p of [1, 0]) { s.handle(p, { a: 'reply', v: 0 }); const said = last(ev).filter(e => e.e === 'say') as { u: string; text: string }[]; expect(said[0].u).toBe(who(s, p).id); expect(story.together.replies.dare.options[0].say).toContain(said[0].text); s.handle(p, { a: 'reply', v: 1 }); }
  });
  it('whoever is on the floor can call for help and cheer every turn, and has something to say once they’re up', () => {
    const { s, ev } = started(4); fight(s); const me = who(s, 1), pal = who(s, 0), b = s.run.battle!; s.handle(1, { a: 'emote', k: 'help' }); expect(last(ev).some(e => e.e === 'ping')).toBe(false); // nothing to call for
    for (const u of s.run.units) if (u.owner === 1 && u.team === 0) drop(s, u); s.run.units.forEach(u => { if (u.team === 0 && alive(u)) u.hp = u.base.hp = 500; }); s.handle(1, { a: 'emote', k: 'help' }); expect(last(ev)).toEqual(expect.arrayContaining([expect.objectContaining({ e: 'ping', x: me.x, y: me.y, p: 1 })]));
    s.handle(1, { a: 'emote', k: 'star' }); expect(b.cheered).toEqual([1]); s.handle(0, { a: 'end' }); expect(s.run.battle).toBe(b); expect(b.cheered).toEqual([]); s.handle(1, { a: 'emote', k: 'star' }); expect(b.cheered).toEqual([1]);
    me.x = 0; me.y = 0; pal.x = 1; pal.y = 0; for (const u of s.run.units) if (u !== me && u !== pal && u.x < 2 && u.y === 0) u.y = 5; pal.acted = false; expect(s.handle(0, { a: 'interact', u: pal.id, x: 0, y: 0 })).toBeNull(); expect(me.down).toBe(false); expect(last(ev).find(e => e.e === 'reply')).toMatchObject({ p: 1, k: 'up' });
  });
  it('a picture is taken on both phones at once, never in a fight, and one at a time', () => {
    const { c, s, ev } = started(6); clear(s); c.players[1]!.resting = true; expect(s.handle(1, { a: 'photo' })).toBeNull(); expect(last(ev).find(e => e.e === 'photo')).toMatchObject({ p: 1 }); expect(c.players[1]!.resting).toBe(true); expect(c.meta.keeps).toContain('photo');
    const n = () => ev.flat().filter(e => e.e === 'photo').length; s.handle(0, { a: 'photo' }); expect(n()).toBe(1); (s as unknown as { shot: number }).shot = 0; fight(s); s.handle(0, { a: 'photo' }); expect(n()).toBe(1);
  });
  it('messages about one of them read differently on each phone', () => {
    const { s, ev } = started(6), q = s.run.pending.find(z => z.kind === 'relic' && z.player === 1)!; s.handle(1, { a: 'pick', id: q.id, opt: q.options[0].id }); const t = last(ev).find(e => e.e === 'toast') as Extract<Ev, { e: 'toast' }>; expect(t.text).toContain('P1'); expect(t.own![1]).not.toContain('P1');
  });
});
