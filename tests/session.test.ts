import { describe, expect, it } from 'vitest';
import { ITEMS } from '../src/shared/content';
import { newCampaign, Session } from '../src/shared/session';
import { playRun } from './bot';
import { COMPS, hero, started } from './helpers';

const goods = (s: Session) => [...s.run.bag, ...s.run.units.flatMap(u => Object.values(u.gear))].map(i => i!.uid);
describe('lobby', () => {
  it('needs both players ready, and nobody shares a companion', () => {
    const c = newCampaign('TESTE', false), s = new Session(c, { emit: () => {}, save: () => {} }); for (const i of [0, 1]) c.players[i] = { name: 'P' + i, token: 't' + i, hero: null, comp: null, ready: false, online: true };
    expect(s.handle(0, { a: 'ready', v: true })).toBeTruthy(); s.handle(0, { a: 'hero', hero: hero() }); s.handle(0, { a: 'comp', comp: COMPS[0] }); expect(s.handle(1, { a: 'comp', comp: COMPS[0] })).toBeTruthy(); expect(s.handle(0, { a: 'ready', v: true })).toBeNull(); expect(c.stage).toBe('lobby');
    s.handle(1, { a: 'hero', hero: hero('arquero') }); s.handle(1, { a: 'comp', comp: COMPS[1] }); s.handle(1, { a: 'ready', v: true }); expect(c.stage).toBe('run'); expect(c.run!.units.length).toBe(4);
  });
  it('gives the next free companion when both start at the same moment without choosing one', () => {
    const c = newCampaign('TESTE', false), s = new Session(c, { emit: () => {}, save: () => {} }); for (const i of [0, 1]) c.players[i] = { name: 'P' + i, token: 't' + i, hero: null, comp: null, ready: false, online: true };
    for (const i of [0, 1]) { s.handle(i, { a: 'hero', hero: hero() }); expect(s.handle(i, { a: 'comp', comp: COMPS[0], any: true })).toBeNull(); s.handle(i, { a: 'ready', v: true }); }
    expect(c.stage).toBe('run'); expect(c.players[0]!.comp).not.toBe(c.players[1]!.comp);
  });
  it('refuses locked professions and damaged heroes', () => { const c = newCampaign('TESTE', false), s = new Session(c, { emit: () => {}, save: () => {} }); c.players[0] = { name: 'P', token: 't', hero: null, comp: null, ready: false, online: true }; expect(s.handle(0, { a: 'hero', hero: hero('geomante') })).toBeTruthy(); expect(s.handle(0, { a: 'hero', hero: {} as any })).toBeTruthy(); expect(s.handle(1, { a: 'ready', v: true })).toBeTruthy(); });
});
describe('the server never trusts a client', () => {
  it('survives nonsense without changing the run', () => {
    const { s, c } = started(), before = JSON.stringify(c.run!.units);
    for (const a of [{ a: 'walk' }, { a: 'walk', u: 'nobody', x: 1, y: 1 }, { a: 'equip', u: {}, uid: 5 }, { a: 'buy', shop: '__proto__', uid: 'x' }, { a: 'exit', to: 'constructor' }, { a: 'pick', id: null }, { a: 'talk', npc: 'x' }, { a: 'loadout', u: c.run!.units[0].id, skills: ['rayo'] }, { a: 'act', u: c.run!.units[0].id, skill: 'attack', x: 0, y: 0 }, { a: 'what' }, {}]) expect(s.handle(0, a as any), JSON.stringify(a)).toBeTruthy();
    expect(JSON.stringify(c.run!.units)).toBe(before);
  });
  it('you cannot order the other player’s units while they are here', () => { const { s, c } = started(), u = c.run!.units.find(q => q.owner === 1)!; expect(s.handle(0, { a: 'walk', u: u.id, x: u.x + 1, y: u.y })).toBeTruthy(); c.players[1]!.online = false; const r = s.handle(0, { a: 'walk', u: u.id, x: u.x, y: u.y }); expect(r).not.toBe('That’s not your unit'); });
  it('never sends secrets to the client', () => { const { s } = started(), v = JSON.stringify(s.view()); for (const k of ['"token"', '"rng"', '"seed"', '"flags":{"fav"']) expect(v.includes(k), k).toBe(false); });
});
describe('gear and gold', () => {
  it('buying pays once and gives one item', () => {
    const { s, c, ev } = started(), r = c.run!; r.gold = 500; const g = r.shop.shop[0], n = r.bag.length; expect(s.handle(0, { a: 'buy', shop: 'shop', uid: g.item.uid })).toBeNull(); expect(ev[ev.length - 1].find(e => e.e === 'toast')).toMatchObject({ own: { 0: expect.stringMatching(/in the bag/) } }); expect(r.gold).toBe(500 - g.price); expect(r.bag.length).toBe(n + 1); expect(s.handle(1, { a: 'buy', shop: 'shop', uid: g.item.uid })).toBeTruthy(); expect(r.bag.length).toBe(n + 1);
    r.gold = 0; expect(s.handle(0, { a: 'buy', shop: 'shop', uid: r.shop.shop[1].item.uid })).toBeTruthy();
  });
  it('equipping back and forth never copies or loses anything', () => {
    const { s, c } = started(), r = c.run!; r.gold = 9999; for (const g of [...r.shop.shop]) s.handle(0, { a: 'buy', shop: 'shop', uid: g.item.uid }); const all = goods(s).sort(); expect(new Set(all).size).toBe(all.length);
    for (let i = 0; i < 300; i++) { const p = i % 2, us = r.units.filter(u => u.owner === p), u = us[i % us.length], it = r.bag[(i * 7) % r.bag.length]; if (i % 5 === 4) s.handle(p, { a: 'unequip', u: u.id, slot: (['head', 'body', 'charm'] as const)[i % 3] }); else if (ITEMS[it.id].kind !== 'use') s.handle(p, { a: 'equip', u: u.id, uid: it.uid }); }
    expect(goods(s).sort()).toEqual(all);
  });
});
describe('saves', () => {
  it('sending the same character again doesn’t take back being ready', () => { const { s, c } = started(); s.handle(0, { a: 'abandon' }); s.handle(1, { a: 'abandon' }); s.handle(0, { a: 'again' }); s.handle(1, { a: 'again' }); expect(c.stage).toBe('lobby'); const p = c.players[0]!, h = { ...p.hero! }; s.handle(0, { a: 'hero', hero: h }); s.handle(0, { a: 'comp', comp: p.comp! }); s.handle(0, { a: 'ready', v: true }); s.handle(0, { a: 'hero', hero: h }); expect(p.ready).toBe(true); s.handle(0, { a: 'hero', hero: { ...h, name: 'Other' } }); expect(p.ready).toBe(false); });
  it('a run continues the same after being saved and loaded', () => {
    const a = started(11), b = new Session(JSON.parse(JSON.stringify(a.c)), { emit: () => {}, save: () => {} });
    for (const s of [a.s, b]) { while (s.run.pending.length) { const p = s.run.pending[0]; s.handle(p.player, { a: 'pick', id: p.id, opt: p.options[0].id }); } s.handle(0, { a: 'exit', to: 'depart' }); const q = s.run.prompt; if (q) s.handle(1, { a: 'vote', id: q.id, opt: 'si' }); const w = s.run.prompt; if (w) [0, 1].forEach(p => s.handle(p, { a: 'vote', id: w.id, opt: w.options[0].id })); }
    expect(a.s.run.place).toBe('dungeon'); const strip = (s: Session) => JSON.stringify({ ...s.run, stats: { ...s.run.stats, time: 0, played: 0 } }); expect(strip(b)).toBe(strip(a.s));
  });
});
describe('whole runs', () => {
  it('bots finish 12 runs without a single refused action or stuck battle', () => { for (let i = 0; i < 12; i++) { const r = playRun(500 + i * 31, { diff: i % 3, solo: i % 4 === 3 }); expect(r.errors, `seed ${500 + i * 31}`).toEqual([]); expect(r.battles.length).toBeGreaterThan(0); } }, 60_000);
});
