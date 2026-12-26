import { describe, expect, it } from 'vitest';
import { DARES, ITEMS, SKILLS } from '../src/shared/content';
import { compOpen, CONTEST, DARE_ECHOES, parcelCost, Session } from '../src/shared/session';
import { flood } from '../src/shared/grid';
import type { Ev, Unit } from '../src/shared/types';
import story from '../src/shared/content/story.json';
import { started } from './helpers';

const all = (ev: Ev[][]) => ev.flat(), clear = (s: Session) => { s.run.pending = []; s.run.prompt = null; }, hero = (s: Session, p: number) => s.run.units.find(u => u.kind === 'hero' && u.owner === p)!;
const out = (s: Session) => { clear(s); s.handle(0, { a: 'exit', to: 'depart' }); s.handle(1, { a: 'vote', id: s.run.prompt!.id, opt: 'si' }); const q = s.run.prompt; if (q) [0, 1].forEach(p => s.handle(p, { a: 'vote', id: q.id, opt: q.options[0].id })); };
const goTo = (s: Session, kind: string) => { const n = s.run.floor!.rooms.find(q => q.kind === kind)!; clear(s); s.enterRoom(n.id, null); return n; };
/** Puts one certain dare on somebody. */
const dare = (s: Session, by: number, id: string) => { s.run.pending = [{ id: 'd1', player: by, unit: hero(s, by).id, kind: 'dare', title: '', options: [{ id, k: 'dare', v: id, name: '', desc: '', icon: '' }] }]; expect(s.handle(by, { a: 'pick', id: 'd1', opt: id })).toBeNull(); return s.run.dares!.find(d => d.by === by)!; };

describe('dares', () => {
  it('are picked by one player for the other, and each player gets three different ones to pick from', () => {
    const { s } = started(); (s as any).catchUp(); const l = s.run.pending.filter(q => q.kind === 'dare'); expect(l.map(q => q.player)).toEqual([0, 1]); const ids = l.flatMap(q => q.options.map(o => o.v)); expect(new Set(ids).size).toBe(6); s.handle(0, { a: 'pick', id: l[0].id, opt: l[0].options[0].id }); expect(s.run.dares).toMatchObject([{ by: 0, to: 1, id: l[0].options[0].v, at: 0 }]);
  });
  it('wait for the second refuge of a first run, and are few and easy then', () => { const { s } = started(0), l0 = s.run.pending.filter(q => q.kind === 'dare'); expect(l0).toEqual([]); out(s); goTo(s, 'fight'); s.run.flags.bush = 1; s.run.units = s.run.units.filter(u => u.team === 0); s.handle(0, { a: 'wait', u: s.run.units[0].id, f: 0 }); expect(s.run.battle).toBeNull(); expect(s.run.pending.filter(q => q.kind === 'dare')).toEqual([]); s.run.pending = []; goTo(s, 'camp'); const sc = s.run.scene, i = sc.map.tiles.findIndex(t => t.o === 'fire'); Object.assign(s.run.units[0], { x: i % sc.map.w - 1, y: Math.floor(i / sc.map.w) }); s.handle(0, { a: 'use', x: i % sc.map.w, y: Math.floor(i / sc.map.w) }); expect(s.run.pending.filter(q => q.kind === 'camp').length).toBe(2); expect(s.run.pending.some(q => q.kind === 'dare' || q.options.some(o => o.id === 'entrenar'))).toBe(false); s.run.pending = []; s.enterRefuge(1); const l = s.run.pending.filter(q => q.kind === 'dare'); expect(l.map(q => q.options.length)).toEqual([2, 2]); expect(l.flatMap(q => q.options).every(o => DARES[o.v].easy)).toBe(true); s.run.pending = []; s.enterRefuge(2); expect(s.run.pending.filter(q => q.kind === 'dare').at(-1)!.options.length).toBe(3); });
  it('pay out once, when the one who was dared does it', () => {
    const { s, c, ev } = started(), r = s.run; out(s); goTo(s, 'fight'); const d = dare(s, 0, 'snow'), g = r.gold, e = c.meta.ecos; for (let i = 0; i < 9; i++) s.handle(0, { a: 'snow' }); expect(d.end).toBeUndefined();
    let hits = 0; const was = Date.now; let t = was(); Date.now = () => (t += 5000); try { for (let i = 0; i < 60 && hits < 4; i++) { s.handle(1, { a: 'snow' }); if (ev.at(-1)!.some(q => q.e === 'snow' && q.hit)) hits++; } } finally { Date.now = was; }
    expect(d.end).toBe('done'); expect(r.gold).toBe(g + 25); expect(c.meta.ecos).toBe(e + DARE_ECHOES); expect(all(ev).filter(q => q.e === 'toast' && /did it/.test(q.text)).length).toBe(1); expect(r.stats.by![1].dare).toBe(1);
  });
  it('the ones about not doing something are lost at once or won at the next refuge', () => {
    const { s } = started(); out(s); goTo(s, 'fight'); const r = s.run, a = dare(s, 0, 'diet'), g = r.gold; s.give('pocion'); const h = hero(s, 1); h.hp = 3; h.x = 0; expect(s.handle(1, { a: 'item', u: h.id, uid: r.bag.at(-1)!.uid, x: h.x, y: h.y })).toBeNull(); expect(a.end).toBe('lost');
    const b = dare(s, 1, 'feet'); r.battle = null; s.enterRefuge(1); expect(b.end).toBe('done'); expect(r.gold).toBeGreaterThan(g); expect(r.dares).toEqual([]);
  });
  it('are all about something that is really counted', () => { for (const d of Object.values(DARES)) { expect(['toss', 'push', 'kills', 'snowfight', 'pinz', 'falls', 'broke', 'duo', 'cheer', 'snack', 'chest', 'beard', 'flown', 'warlost', 'named', 'drawn'], d.id).toContain(d.k); expect(d.desc.length).toBeGreaterThan(10); } });
});
describe('things to spend gold on', () => {
  it('a mystery parcel is a present that not even the giver knows', () => {
    const { s } = started(), r = s.run; clear(s); r.gold = 500; expect(s.handle(0, { a: 'parcel' })).toBeNull(); expect(r.gold).toBe(500 - parcelCost(0)); expect(s.handle(0, { a: 'parcel' })).toBeTruthy(); const g = r.gifts![0]; expect(g).toMatchObject({ from: 0, to: 1, blind: true }); expect(JSON.stringify(s.view())).not.toContain(g.item!.uid + '"'); out(s); goTo(s, 'camp'); expect(s.handle(1, { a: 'unwrap', id: g.id })).toBeNull(); expect(r.bag.some(i => i.uid === g.item!.uid && i.up === 1)).toBe(true);
  });
  it('dinner is for everyone and only once in each refuge', () => { const { s } = started(), r = s.run, hp = r.units.map(u => u.base.hp), D = story.together.dinner[0]; clear(s); r.gold = 300; expect(s.handle(1, { a: 'dinner' })).toBeNull(); expect(r.units.map(u => u.base.hp)).toEqual(hp.map(h => h + D.hp)); expect(s.handle(0, { a: 'dinner' })).toBeTruthy(); expect(r.gold).toBe(300 - D.price); });
  it('somebody sells things at the last fire, without standing in anybody’s way', () => {
    for (const seed of [3, 4, 5, 6, 7, 8]) { const { s } = started(seed), r = s.run; r.area = 2; clear(s); s.startArea(); goTo(s, 'camp'); const n = r.scene.npcs[0]; expect(n, `seed ${seed}`).toMatchObject({ id: 'peddler', role: 'shop' }); const h = hero(s, 0), m = r.scene.map, o = { mov: 99, jump: 3 }; expect(flood(m, h, { ...o, blocked: (x, y) => x === n.x && y === n.y }).size).toBeGreaterThanOrEqual(flood(m, h, o).size - 1);
      r.gold = 500; expect(s.handle(0, { a: 'buy', shop: 'shop', uid: r.shop.shop.find(g => !g.sold)!.item.uid })).toBeNull(); expect(s.handle(0, { a: 'talk', npc: 'peddler' }) === null || /closer/.test(String(s.handle(0, { a: 'talk', npc: 'peddler' })))).toBe(true); expect(s.handle(0, { a: 'dinner' })).toBeTruthy(); }
  });
});
describe('presents under the ear', () => {
  it('say something about what is inside, but only to whoever gets them', () => {
    const { s, ev } = started(); clear(s); s.give('casco'); s.handle(0, { a: 'wrap', uid: s.run.bag.at(-1)!.uid }); const id = s.run.gifts![0].id; expect(s.handle(0, { a: 'shake', id })).toBeTruthy(); const said = () => (ev.at(-1)!.find(e => e.e === 'say') as { text: string }).text; expect(s.handle(1, { a: 'shake', id })).toBeNull(); s.handle(1, { a: 'shake', id }); expect(said()).toBe((story.together.shake as unknown as Record<string, string>)[ITEMS.casco.kind]); for (let i = 0; i < 6; i++) { s.handle(1, { a: 'shake', id }); expect(said()).not.toContain('{'); }
  });
});
describe('fishing against each other', () => {
  const pond = () => { const g = started(), m = g.s.run.scene.map, i = m.tiles.findIndex(t => t.o === 'hole'), at = { x: i % m.w, y: Math.floor(i / m.w) }; clear(g.s); for (const p of [0, 1]) { const h = hero(g.s, p); h.x = at.x - 1; h.y = at.y; } return g; };
  it('two casts at the same time are a contest, and the loser wears the boot until they leave', () => {
    const { s, ev } = pond(); let won = -1; for (let i = 0; i < 20 && won < 0; i++) { s.handle(0, { a: 'fish' }); s.handle(1, { a: 'fish' }); s.handle(1, { a: 'fish', ms: -1 }); s.handle(0, { a: 'fish', ms: 200 }); const b = ev.at(-1)!.find(e => e.e === 'banner'); if (b) won = 0; } expect(won).toBe(0); expect(hero(s, 1).boot).toBe(true); expect(hero(s, 0).boot).toBeUndefined(); expect(s.run.stats.by![0].angler).toBe(1); out(s); expect(hero(s, 1).boot).toBeUndefined();
  });
  it('fishing alone, or much later, is just fishing', () => { const { s, ev } = pond(); s.handle(0, { a: 'fish' }); s.handle(0, { a: 'fish', ms: 200 }); s.handle(1, { a: 'fish' }); s.run.lines![0] = { from: Date.now() - CONTEST * 2, cm: 40 }; s.handle(1, { a: 'fish', ms: 200 }); expect(all(ev).some(e => e.e === 'banner' && e.text === story.together.boot.title)).toBe(false); });
});
describe('what echoes open', () => {
  it('two companions wait until somebody has paid for their trip', () => { const { s, c } = started(); expect(compOpen(c.meta, 'nilo')).toBe(true); expect(compOpen(c.meta, 'gerald')).toBe(false); s.handle(0, { a: 'abandon' }); s.handle(1, { a: 'abandon' }); s.handle(0, { a: 'again' }); s.handle(1, { a: 'again' }); expect(s.handle(0, { a: 'comp', comp: 'gerald' })).toBeTruthy(); c.meta.ecos = 200; s.handle(0, { a: 'unlock', id: 'gerald' }); expect(s.handle(0, { a: 'comp', comp: 'gerald' })).toBeNull(); expect(s.handle(1, { a: 'comp', comp: 'gerald' })).toBeTruthy(); s.handle(0, { a: 'ready', v: true }); s.handle(1, { a: 'ready', v: true }); const u = s.run.units.find((q: Unit) => q.comp === 'gerald')!; expect(u.name).toBe('Gerald'); });
  it('the borrowed book teaches a skill from another trade', () => { const { s, c } = started(); s.handle(0, { a: 'abandon' }); s.handle(1, { a: 'abandon' }); c.meta.ecos = 200; s.handle(0, { a: 'unlock', id: 'libro' }); for (const p of [0, 1]) s.handle(p, { a: 'again' }); for (const p of [0, 1]) s.handle(p, { a: 'ready', v: true }); expect(s.run.pending.some(z => z.title === 'Borrowed book')).toBe(false); (s as any).catchUp(); (s as any).catchUp(); const q = s.run.pending.find(z => z.title === 'Borrowed book' && z.player === 0)!, h = hero(s, 0), o = q.options[0]; expect(q.options.length).toBe(3); expect(q.options.every(z => SKILLS[z.v].prof !== h.prof)).toBe(true); s.handle(0, { a: 'pick', id: q.id, opt: o.id }); expect(h.skills).toContain(o.v); });
});
describe('names for moves', () => { it('stay with the group and can be taken back', () => { const { s, c } = started(); expect(s.handle(0, { a: 'name', skill: 'duo_ff', text: '  The Double Christmas Turkey Deluxe ' })).toBeNull(); expect(c.meta.names!.duo_ff).toBe('The Double Christmas T'); s.handle(1, { a: 'name', skill: 'duo_ff', text: '' }); expect(c.meta.names!.duo_ff).toBeUndefined(); expect(s.handle(0, { a: 'name', skill: 'nope', text: 'x' })).toBeTruthy(); }); });
