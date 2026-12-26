import { describe, expect, it } from 'vitest';
import { forecast, maxHp, push, skillOf, stats } from '../src/shared/combat';
import { HATS, ODDS, PRIZES } from '../src/shared/content';
import story from '../src/shared/content/story.json';
import { mend } from '../src/shared/mend';
import { OTHER_NIGHT, Session } from '../src/shared/session';
import type { Campaign, Ev } from '../src/shared/types';
import { playRun } from './bot';
import { ctx, field, unit, started } from './helpers';

let won: Campaign | null = null; for (let seed = 1; !won && seed < 40; seed++) { let c: Campaign | undefined; const r = playRun(seed, { diff: 0, onStep: s => { c = s.c; } }); if (r.win) won = structuredClone(c!); }
function open(solo = false) { const c = structuredClone(won!), ev: Ev[][] = []; if (solo) { c.solo = true; c.players = [c.players[0]]; } const s = new Session(c, { emit: e => ev.push(e), save: () => {}, salt: 3 }), all = () => ev.flat(); return { c, s, ev, all, S: s as any, both: (a: any) => c.players.forEach((_, i) => s.handle(i, a)) }; }
/** On the road again, on a night of a certain kind. */
function night(odd: string | undefined, solo = false) { const g = open(solo); g.both({ a: 'again' }); delete g.c.meta.cards; if (odd) g.c.meta.odd = odd; else delete g.c.meta.odd; g.both({ a: 'ready', v: true }); expect(g.c.stage).toBe('run'); g.c.run!.pending = []; return g; }
/** The first ordinary fight of that night. */
function fight(odd: string | undefined, obj: any = { k: 'rout' }) { const g = night(odd), r = g.c.run!; g.S.startArea(); r.prompt = null; const n = r.floor!.rooms.find(q => q.kind === 'fight')!; g.S.enterRoom(n.id, null); r.battle!.obj = obj; return { ...g, r, b: r.battle! }; }

/** Back in the village, with three notes on the door. */
function door() { const g = open(); g.both({ a: 'again' }); g.S.pin(); delete g.c.meta.prizes; g.S.pin(); return { ...g, l: structuredClone(g.c.meta.cards!) }; }
describe('a first evening', () => {
  it('has one choice every other level, and the numbers come by themselves in between', () => {
    const { s, c } = started(); c.meta.runs = 1; const S = s as any, h = s.run.units.find(u => u.kind === 'hero')!; s.run.pending = []; h.xp = 99; S.giveXp(1); expect([h.lvl, s.run.pending.filter(q => q.kind === 'level' && q.unit === h.id).length]).toEqual([2, 1]); s.run.pending = []; const n = h.base.str + h.base.mag; h.xp = 99; const won: any = {}; S.giveXp(1, false, won); expect([h.lvl, s.run.pending.filter(q => q.unit === h.id).length]).toEqual([3, 0]); expect(h.base.str + h.base.mag).toBeGreaterThan(n); expect(won.sub).toContain(`${h.name}, level 3: +1`);
    h.xp = 99; S.giveXp(1); expect(s.run.pending.filter(q => q.unit === h.id)).toHaveLength(1);
  });
  it('nobody says the same thing twice while there is something else to say', () => { const { s } = started(), S = s as any, l = ['a', 'b', 'c', 'd'], o = Array.from({ length: 8 }, () => S.line(l)); expect(new Set(o.slice(0, 4)).size).toBe(4); expect(o.slice(4)).toEqual(o.slice(0, 4)); });
});
describe('the two of last night', () => {
  const meet = (solo = false) => { const g = night(undefined, solo), r = g.c.run!, us = r.units.filter(u => u.kind === 'hero'); g.c.meta.past = us.map(u => ({ name: u.name, look: { ...u.look! }, prof: u.prof, area: 0, win: false, award: 'Moral support', kit: ['brasa_h'], skills: u.skills })); delete r.flags.past; g.c.meta.runs = 2; g.S.startArea(); r.prompt = null; const n = r.floor!.rooms.find(q => q.kind === 'elite')!; g.S.enterRoom(n.id, null); return { ...g, r, us, n, them: r.units.filter(u => u.flags?.past) }; };
  it('wait in the first tough fight, look like them and are the rivals of that fight', () => {
    const { r, us, them, all, S, n } = meet(); expect(them.map(u => u.name)).toEqual(us.map(u => story.back.you.name.replace('{who}', u.name))); expect(them.map(u => u.look)).toEqual(us.map(u => u.look)); expect(r.battle!.lead!.k).toBe('rivals'); expect(all().filter(e => e.e === 'say' && them.some(u => u.id === e.u))).toHaveLength(2); expect(r.journal.at(-1)).toBe(story.back.you.log[0]);
    r.battle = null; r.units = r.units.filter(u => u.team === 0); S.enterRoom(n.id, null); expect(r.units.some(u => u.flags?.past)).toBe(false);
  });
  it('give back what they were wearing, and somebody hears about it', () => {
    const { s, r, them, all, S } = meet(), h = r.units.find(u => u.kind === 'hero' && u.owner === 0)!, n = r.bag.length; S.laid(them[0], h); S.laid(them[1], h); expect(r.bag.slice(n).map(i => i.id)).toEqual(['brasa_h', 'brasa_h']); expect(r.stats.by![0]).toMatchObject({ self: 1, twin: 1 }); expect(all().some(e => e.e === 'toast' && e.own?.[1]?.startsWith('You were carrying this'))).toBe(true); expect(s.view().run.flags).toBeUndefined();
  });
  it('turn up once a night, and one is enough for somebody who plays alone', () => {
    const { r, them, c, S } = meet(true); expect(them).toHaveLength(1); expect(r.battle!.lead).toBeTruthy(); expect(S.ghosts()).toEqual([]); delete r.flags.past; expect(S.ghosts()).toHaveLength(1); c.meta.runs = 1; expect(S.ghosts()).toEqual([]);
  });
});
describe('a rule for the night', () => {
  it('comes with a note, from the third night on, and nothing repeats until all of them have been', () => {
    const { c, S } = open(); delete c.meta.cards; c.meta.odds = []; const seen: string[] = []; c.meta.runs = 1; c.run = c.more!; c.stage = 'run'; S.finish(false); expect(c.meta.cards).toBeUndefined();
    for (let i = 0; i < Object.values(ODDS).filter(o => !o.old).length; i++) { const v = S.drawn(seen); expect(seen).not.toContain(v); expect(ODDS[v]).toBeTruthy(); seen.push(v); } c.meta.odds = seen; expect(ODDS[S.drawn(seen)]).toBeTruthy(); expect(c.meta.odds).toEqual([]);
    c.meta.runs = 2; c.run = structuredClone(won!.more!); S.finish(false); const l = c.meta.cards!; expect(l.map(k => k.far)).toEqual([1, 2, 3]); expect(new Set(l.map(k => k.odd)).size).toBe(3); expect(new Set(l.map(k => k.word)).size).toBe(3); for (const k of l) { expect(ODDS[k.odd]).toBeTruthy(); expect(PRIZES[k.prize].far).toBe(k.far); } expect(l.map(k => !!k.vow)).toEqual([false, false, true]); expect(mend(c)).toEqual([]);
  });
  it('is their choice, and the other one has to agree again', () => {
    const { c, s, l } = door(); s.handle(1, { a: 'ready', v: true }); expect(s.handle(0, { a: 'night', id: l[1].id })).toBeNull(); expect(c.meta.card).toBe(l[1].id); expect(c.meta.cardBy).toBe(0); expect(c.players[1]!.ready).toBe(false); s.handle(1, { a: 'night' }); expect(c.meta.card).toBeUndefined(); expect(s.handle(0, { a: 'night', id: 'nope' })).toBeNull(); expect(c.meta.card).toBeUndefined();
    c.meta.ecos = OTHER_NIGHT; s.handle(0, { a: 'night', id: l[0].id }); s.handle(0, { a: 'night', deal: true }); expect(c.meta.ecos).toBe(0); expect(c.meta.card).toBeUndefined(); expect(c.meta.cards!.map(k => k.odd)).not.toEqual(l.map(k => k.odd)); expect(s.handle(0, { a: 'night', deal: true })).toBeTruthy();
  });
  it('brings home what the note says, once, when that guardian falls', () => {
    const { c, s, S, l, both, all } = door(); const k = l[1]; s.handle(0, { a: 'night', id: k.id }); both({ a: 'ready', v: true }); const r = c.run!; expect([r.odd, r.word, r.card!.id]).toEqual([k.odd, k.word, k.id]); expect(c.meta.card).toBeUndefined();
    S.paid(1); expect(c.meta.prizes).toBeUndefined(); S.paid(2); expect(c.meta.prizes).toEqual([k.prize]); S.paid(3); expect(c.meta.prizes).toEqual([k.prize]); expect(r.card!.done).toBe(1); S.finish(false); expect(all().some(e => e.e === 'banner' && e.text === PRIZES[k.prize].name)).toBe(true); expect(c.end!.card!.done).toBe(1); expect(c.meta.cards!.some(q => q.id === k.id || q.prize === k.prize)).toBe(false);
  });
  it('stays on the door when it goes wrong, and a promise comes with the longest one', () => {
    const { c, s, S, l, both } = door(); const k = l[2]; s.handle(1, { a: 'night', id: k.id }); both({ a: 'ready', v: true }); expect(c.run!.vows).toContain(k.vow); S.finish(false); expect(c.end!.card!.done).toBeUndefined(); expect(c.meta.cards![2]).toEqual(k); expect(c.meta.cards![0].id).not.toBe(l[0].id); expect(c.meta.card).toBeUndefined();
  });
  it('pays in echoes once there is nothing left to win, and hats can be worn', () => {
    const { c, s, S, both } = door(); c.meta.prizes = Object.keys(PRIZES); S.pin(); expect(c.meta.cards!.every(k => k.prize === 'echoes')).toBe(true); s.handle(0, { a: 'night', id: c.meta.cards![0].id }); both({ a: 'ready', v: true }); const was = c.meta.ecos; S.paid(1); expect(c.meta.ecos).toBeGreaterThan(was); const u = c.run!.units[0]; expect(s.handle(0, { a: 'hat', u: u.id, hat: 'teapot' })).toBeNull(); expect(u.look!.hat).toBe('teapot'); c.meta.prizes = []; expect(s.handle(0, { a: 'hat', u: u.id, hat: 'globe' })).toBeTruthy();
    for (const p of Object.values(PRIZES)) if (p.hat) expect(HATS[p.id]).toBeTruthy(); else expect((story.toys as Record<string, unknown>)[p.id]).toBeTruthy();
  });
  it('from another version is taken down', () => { const { c, l } = door(); c.meta.cards = [...l, { ...l[0], id: 'x', odd: 'nope' }]; c.meta.card = 'x'; c.meta.prizes = ['sled', 'nope']; mend(c); expect(c.meta.cards).toHaveLength(3); expect(c.meta.card).toBeUndefined(); expect(c.meta.prizes).toEqual(['sled']); });
  it('counts for both sides in every fight, and the numbers know about it', () => {
    const at = (odd?: string) => { const { r, S } = fight(odd), c = S.ctx(), a = r.units.find(u => u.team === 0)!, d = r.units.find(u => u.team === 1)!; return { c, a, d, A: stats(a, c), D: stats(d, c), f: forecast(c, a, d, skillOf(a, 'attack')!), g: forecast(c, d, a, skillOf(d, 'attack')!) }; }; const p = at(), o = (k: string) => at(k);
    { const q = o('feet'); expect(q.A.mov).toBe(p.A.mov + 1); expect(q.D.mov).toBe(p.D.mov + 1); } { const q = o('heads'); expect(q.A.crit).toBe(p.A.crit + 15); expect(q.D.crit).toBe(p.D.crit + 15); }
    { const q = o('coats'); expect(q.f.dmg).toBeGreaterThanOrEqual(Math.floor(p.f.dmg * 1.25)); expect(q.g.dmg).toBeGreaterThanOrEqual(Math.floor(p.g.dmg * 1.25)); } expect(fight('step').r.spark).toBeGreaterThanOrEqual(50); expect(o('loud').d.base.hp).toBeGreaterThan(p.d.base.hp);
  });
  it('standing still, and standing together, are worth what they say', () => {
    const two = (odd?: string) => { const a = unit('espadachin', 0, 2, 2), d = unit('espadachin', 1, 3, 2, { f: 2 }), e = unit('espadachin', 1, 3, 3), c = ctx(field(), [a, d, e]); if (odd) c.battle!.odd = odd; return { a, d, c, f: () => forecast(c, a, d, skillOf(a, 'attack')!).dmg }; }, p = two();
    { const q = two('planted'); expect(q.f()).toBe(p.f() + 4); q.a.flags!.walked = 1; expect(q.f()).toBe(p.f()); } { const q = two('huddle'); expect(q.f()).toBe(Math.max(1, p.f() - 3)); q.c.units.pop(); const z = two(); z.c.units.pop(); expect(q.f()).toBe(z.f()); }
  });
  it('a friendly bet moves the ears around, and a tie leaves them where they are', () => {
    const g = fight('race'), { S, r, b } = g, by = (k: number[]) => { r.stats.by = { 0: { kills: k[0] }, 1: { kills: k[1] } }; b.from = {}; const z = { sub: '' }, was = r.gold; S.raced(b, z); return { ...z, won: r.gold - was }; }, h = [0, 1].map(i => r.units.find(u => u.kind === 'hero' && u.owner === i)!);
    const a = by([3, 1]); expect(a.won).toBe(15); expect(a.sub).not.toContain('{'); expect([h[0].silly, h[1].silly]).toEqual([undefined, 'ears']); by([0, 2]); expect([h[0].silly, h[1].silly]).toEqual(['ears', undefined]); expect(by([1, 1]).won).toBe(0); expect(h[0].silly).toBe('ears');
  });
  it('makes things cheaper, and lets them read each other’s notes', () => {
    const price = (k?: string) => { const l = night(k).c.run!.shop.shop.filter(g => g.item.id === 'pocion'); return l[0].price; }; expect(price('sale')).toBe(Math.round(price() * 2 / 3));
    const { c } = night('notes'), [a, b] = [0, 1].map(i => c.run!.units.find(u => u.kind === 'hero' && u.owner === i)!); expect(a.known.length).toBeGreaterThan(2); expect(a.known.some(k => b.known.includes(k))).toBe(true); expect(a.skills.length).toBeLessThanOrEqual(4); const alone = night('notes', true); expect(alone.c.run!.units.find(u => u.kind === 'hero')!.known).toHaveLength(2);
  });
  it('good snow heals the other one, once a turn', () => {
    const { r, S, s, c } = fight('packing'), b = r.units.find(u => u.kind === 'hero' && u.owner === 1)!; void s; void c; b.hp = 5; S.packed(0, b); expect(b.hp).toBe(8); S.packed(0, b); expect(b.hp).toBe(8); r.battle!.turn++; S.packed(0, b); expect(b.hp).toBe(11); S.packed(1, b); expect(b.hp).toBe(11);
  });
  it('a push goes one tile farther, whoever it is', () => {
    const far = (odd?: string) => { const u = unit('espadachin', 0, 3, 1), c = ctx(field(9, 3), [u]); if (odd) c.battle!.odd = odd; push(c, u, 0, 1, null); return u.x; }; expect(far()).toBe(4); expect(far('gale')).toBe(5);
  });
});

describe('a note from the other one', () => {
  const at = () => { const g = open(); g.c.meta.runs = Math.max(3, g.c.meta.runs); g.S.pin(); return g; };
  it('takes the place of one, once each, and only with what is on offer', () => {
    const { c, s } = at(), odd = Object.values(ODDS).find(o => !o.old)!.id, prize = c.meta.cards![0].prize; expect(s.handle(0, { a: 'pin', odd: 'coats', wear: 'ears' })).toBeTruthy(); expect(s.handle(0, { a: 'pin', odd, wear: '__proto__' })).toBeTruthy(); expect(s.handle(0, { a: 'pin', odd, wear: 'beard' })).toBeNull(); expect(c.meta.cards![0]).toMatchObject({ odd, from: 0, wear: 'beard', far: 1, prize });
    expect(s.handle(0, { a: 'pin', odd, wear: 'ears' })).toBeTruthy(); expect(s.handle(1, { a: 'pin', odd, wear: 'snowman' })).toBeNull(); expect(c.meta.cards!.map(k => k.from)).toEqual([0, 1, undefined]); expect(mend(c)).toEqual([]); c.meta.cards![0].wear = 'nope'; mend(c); expect(c.meta.cards).toHaveLength(2);
  });
  it('dresses up whoever it is for, until that guardian falls', () => {
    const { c, s, S, both } = at(), odd = 'feet'; s.handle(0, { a: 'pin', odd, wear: 'beard' }); const k = c.meta.cards![0]; k.far = 1; both({ a: 'again' }); s.handle(1, { a: 'night', id: k.id }); both({ a: 'ready', v: true }); const r = c.run!, h = r.units.find(u => u.kind === 'hero' && u.owner === 1)!; expect(h.silly).toBe('beard');
    r.pending = []; S.startArea(); r.prompt = null; S.enterRoom(r.floor!.rooms.find(q => q.kind === 'fight')!.id, null); S.endBattle('win'); expect(h.silly).toBe('beard'); r.pending = []; r.prompt = null; S.startBattle('boss'); S.endBattle('win'); expect(h.silly).toBeUndefined(); expect(r.card!.done).toBe(1);
  });
  it('is not for somebody on their own', () => { const g = open(true); g.c.meta.runs = 5; g.S.pin(); expect(g.s.handle(0, { a: 'pin', odd: 'feet', wear: 'ears' })).toBeTruthy(); });
});

describe('waiting for the other one', () => {
  it('is time for snowballs, and three of them make a snowman', () => {
    const { c, s, S, both } = open(); both({ a: 'again' }); const go = (p: number) => { S.thrown = [0, 0]; s.handle(p, { a: 'snow' }); }; go(0); expect(c.players[1]!.snow).toBe(1); /* nobody has to be ready for it */ s.handle(0, { a: 'ready', v: true }); for (let i = 0; i < 5; i++) go(0); expect(c.players[1]!.snow).toBe(3); go(1); expect(c.players[0]!.snow).toBe(1); expect(c.players[0]!.ready).toBe(true);
    s.handle(1, { a: 'ready', v: true }); const h = [0, 1].map(i => c.run!.units.find(u => u.kind === 'hero' && u.owner === i)!); expect(h[0].silly).toBeUndefined(); expect(h[1].silly).toBeTruthy(); expect(c.players.some(p => p!.snow)).toBe(false);
  });
});

describe('a bet', () => {
  const on = () => { const g = open(); g.both({ a: 'stay' }); return g; }, bet = (g: ReturnType<typeof on>, l: number[]) => l.forEach((v, i) => { const q = g.c.run!.pending.find(p => p.player === i && p.options[0].k === 'bet')!; g.s.handle(i, { a: 'pick', id: q.id, opt: 'bet' + v }); });
  it('is a secret until it’s over, and whoever was further off wears something for it', () => {
    const g = on(); bet(g, [0, 2]); expect(g.c.run!.bet).toEqual([0, 2]); expect(g.s.view().run.bet).toEqual([-1, -1]); expect(JSON.stringify(g.ev.at(-1))).not.toMatch(/five or more/i); g.c.run!.deep = 6; g.S.finish(false); expect(g.c.end!.bet).toContain('6'); expect(g.c.end!.bet).not.toContain('{'); expect(g.c.meta.fool).toBe(0);
    g.both({ a: 'again' }); g.both({ a: 'ready', v: true }); expect(g.c.run!.units.find(u => u.kind === 'hero' && u.owner === 0)!.silly).toBe('moustache'); expect(g.c.run!.units.find(u => u.kind === 'hero' && u.owner === 1)!.silly).toBeUndefined(); expect(g.c.meta.fool).toBeUndefined();
  });
  it('costs nobody anything when they said the same, or were just as wrong', () => { for (const [l, n] of [[[1, 1], 3], [[1, 1], 8], [[0, 2], 2]] as [number[], number][]) { const g = on(); bet(g, l); g.c.run!.deep = n; g.S.finish(false); expect(g.c.end!.bet).toBeTruthy(); expect(g.c.end!.bet).not.toContain('{'); if (n !== 2) expect(g.c.meta.fool).toBeUndefined(); else expect(g.c.meta.fool).toBe(1); } });
  it('is only for two, and nobody has to place one to be able to lose', () => { const a = open(true); a.both({ a: 'stay' }); expect(a.c.run!.bet).toBeUndefined(); const g = on(); g.S.finish(false); expect(g.c.end!.bet).toBeUndefined(); });
});

describe('a letter for tomorrow', () => {
  it('waits for the next night, and nobody can read it before', () => {
    const { c, s, both, all } = open(); s.handle(0, { a: 'post', text: '  You owe me $& a rescue  ' }); expect(JSON.stringify(s.view())).not.toContain('rescue'); expect(s.view().meta.post).toEqual({ 0: '?' }); both({ a: 'again' }); expect(s.handle(1, { a: 'post', text: 'late' })).toBeTruthy(); both({ a: 'ready', v: true });
    const cine = all().filter(e => e.e === 'cine').at(-1) as any, n = c.players.map(p => p!.name); expect(cine.lines.at(-1).text).toBe(`To ${n[1]}, from ${n[0]}: “You owe me $& a rescue”`); expect(cine.lines.at(-2).who).toBe(story.night.post.who); expect(c.meta.post).toBeUndefined();
  });
  it('is still there after staying out, and can be written again', () => { const { c, s, S, both } = open(); s.handle(1, { a: 'post', text: 'one' }); s.handle(1, { a: 'post', text: 'two' }); both({ a: 'stay' }); expect(c.meta.post).toEqual({ 1: 'two' }); S.finish(false); expect(c.meta.post).toEqual({ 1: 'two' }); expect(s.handle(0, { a: 'post', text: '   ' })).toBeTruthy(); });
});

describe('somebody heard you', () => {
  const heard = () => { const g = fight(undefined), { r, b, S } = g; b.turn = 2; b.many = 9; r.units.forEach(u => { if (u.team === 0) u.hp = maxHp(u); }); S.overheard(S.ctx()); return g; };
  it('only when half of them fall in the first turn', () => { const { r, b, S } = fight(undefined); b.turn = 2; b.many = r.units.filter(u => u.team === 1).length; S.overheard(S.ctx()); expect(b.coming).toBeUndefined(); expect(b.many).toBeUndefined(); const g = heard(); expect(g.b.coming).toHaveLength(2); expect(g.all().some(e => e.e === 'banner' && e.text === story.night.heard.title)).toBe(true); });
  it('two more come in, except where somebody is standing', () => {
    { const { r, b, S } = heard(), n = r.units.length; S.arrive(S.ctx()); expect(b.coming).toBeUndefined(); expect(r.units.length).toBe(n + 2); }
    { const { r, b, S } = heard(), n = r.units.length, g = r.gold, u = r.units.find(q => q.team === 0)!; Object.assign(u, b.coming![0]); S.arrive(S.ctx()); expect(r.units.length).toBe(n + 1); expect(r.gold).toBeGreaterThan(g); }
  });
  it('is over when everybody has fallen and both ways in are shut', () => { const { r, b, S } = heard(); r.units = r.units.filter(u => u.team === 0); expect(S.verdict()).toBeNull(); const [x, y] = r.units; Object.assign(x, b.coming![0]); expect(S.verdict()).toBeNull(); Object.assign(y, b.coming![1]); expect(S.verdict()).toBe('win'); });
  it('survives being saved, also by somebody who drew it off the map', () => { const { c, b } = heard(); expect(mend(c)).toEqual([]); expect(b.coming).toHaveLength(2); b.coming = [{ x: -5, y: 90 }]; mend(c); expect(c.run!.battle!.coming).toBeUndefined(); });
});
describe('every hour', () => {
  it('has a rule of its own and leaves something for each of them', () => {
    const { c, both, S } = open(); both({ a: 'stay' }); const r = c.run!, seen: string[] = []; for (let h = 1; h < 8; h++) { r.deep = h; r.pending = []; S.enterRefuge(h % 3); expect(ODDS[r.odd!]).toBeTruthy(); expect(ODDS[r.odd!].old).toBeUndefined(); expect(r.odd).not.toBe('notes'); expect(seen).not.toContain(r.odd); if (h > 1) seen.push(r.odd!); expect(r.pending.filter(p => p.kind === 'relic')).toHaveLength(h > 1 ? 2 : 0); }
  });
});
