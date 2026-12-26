import { describe, expect, it } from 'vitest';
import { act, addStatus, forecast, has, skillOf, stats, twistFits, validAct } from '../src/shared/combat';
import { ITEMS, PROFS, SETS, SKILLS, TWISTS } from '../src/shared/content';
import story from '../src/shared/content/story.json';
import { Rng } from '../src/shared/rng';
import { whichLine, type Session } from '../src/shared/session';
import type { Ev } from '../src/shared/types';
import { ctx, field, started, unit } from './helpers';

const said = (ev: Ev[][], k: string) => ev.flat().filter(e => e.e === k) as any[], heroOf = (s: Session, p: number) => s.run.units.find(u => u.kind === 'hero' && u.owner === p)!;
const fight = (seed = 7) => { const { s, ev, c } = started(seed), S = s as any; S.startArea(); s.run.pending = []; s.run.prompt = null; S.enterRoom(s.run.floor!.rooms.find(z => z.kind === 'fight')!.id, null); s.run.pending = []; s.run.prompt = null; ev.length = 0; return { s, ev, c, S }; };

describe('a battle cry', () => {
  it('is written by the other player and stays a secret until it is out', () => {
    const { s, ev, c, S } = fight(), h = heroOf(s, 1), show = () => JSON.stringify(s.view()); expect(s.handle(0, { a: 'cry', text: '  For the snacks and nothing else whatsoever, ever  ' })).toBeNull();
    expect(c.meta.cry![1].t.length).toBeLessThanOrEqual(40); expect(show()).not.toContain('snacks'); expect(s.view().meta.cry[1]).toEqual({ t: '', n: 0 }); expect(JSON.stringify(ev)).not.toContain('snacks');
    S.ev = []; S.shout(h); S.shout(h); expect(S.ev.filter((e: Ev) => e.e === 'say')).toHaveLength(1); expect(S.ev.filter((e: any) => e.e === 'reply').map((e: any) => [e.p, e.k])).toEqual([[1, 'cried']]); expect(show()).toContain('snacks');
    s.run.battle!.turn++; S.ev = []; S.shout(h); expect(S.ev.map((e: Ev) => e.e)).toEqual(['say']);
    const off = story.together.replies.cried.options.findIndex(o => 'off' in o); expect(s.handle(1, { a: 'reply', v: off })).toBeNull(); expect(c.meta.cry![1]).toBeUndefined(); expect(s.handle(0, { a: 'cry', text: '   ' })).toBeTruthy(); expect(s.handle(0, { a: 'cry', text: 'Hey\u0000\u202e you 👨‍👩‍👧' })).toBeNull(); expect(c.meta.cry![1].t).toBe('Hey  you 👨‍👩‍👧');
  });
  it('comes out on a critical hit, and with the last enemy', () => {
    const { s, S } = fight(), h = heroOf(s, 0); s.handle(1, { a: 'cry', text: 'Bedtime!' }); s.run.units = s.run.units.filter(u => u.team === 0 || u === s.run.units.find(q => q.team === 1)); const foe = s.run.units.find(u => u.team === 1)!, m = s.run.scene.map;
    const free = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => ({ x: h.x + x, y: h.y + y })).find(p => m.tiles[p.y * m.w + p.x] && !s.run.units.some(u => u !== foe && u.x === p.x && u.y === p.y))!; Object.assign(foe, free, { hp: 1 }); foe.st = []; delete foe.reaction; S.ev = []; const c = S.ctx(); c.rng.next = () => 0.5; act(c, h, 'attack', foe.x, foe.y);
    expect(S.ev.filter((e: any) => e.e === 'say' && e.u === h.id).map((e: any) => e.text)).toContain('Bedtime!');
  });
  it('whoever has none is asked about by the fire, both at once and once a night', () => {
    const { s, S, ev } = fight(), h = heroOf(s, 0), r = s.run, fire = () => { for (const p of [0, 1]) r.pending.push({ id: 'c' + p + S.ev.length, player: p, unit: heroOf(s, p).id, kind: 'camp', title: '', options: [{ id: 'forjar', k: 'camp', v: 'forjar', name: '', desc: '', icon: '' }] }); }; const ask = (p: number) => ({ e: 'reply', p, k: 'quiet', text: undefined });
    S.ev = []; S.shout(h); expect(S.ev).toEqual([]); r.battle = null; S.ev = []; const pick = (p: number) => { expect(s.handle(p, { a: 'pick', id: r.pending.find(q => q.player === p)!.id, opt: 'forjar' })).toBeNull(); };
    fire(); ev.length = 0; pick(0); expect(said(ev, 'reply')).toEqual([]); pick(1); expect(said(ev, 'reply')).toEqual([ask(0), ask(1)]);
    ev.length = 0; fire(); pick(0); pick(1); expect(said(ev, 'reply')).toEqual([]);
  });
});

describe('after the night', () => {
  const over = () => { const { s, ev, c, S } = fight(); S.finish(true, Object.keys(story.endings)[0]); expect(c.stage).toBe('end'); ev.length = 0; return { s, ev, c, S }; };
  it('a snowball settles who gives in, but only if both of them say so', () => {
    const seen = new Set<string>(); for (let i = 0; i < 12; i++) { const { s, c, S } = over(); expect(!!c.more).toBe(true); for (let k = 0; k < i; k++) S.rng.next(); s.handle(0, { a: 'flip' }); expect(c.players[0]!.flip).toBeUndefined(); s.handle(0, { a: 'stay' }); s.handle(1, { a: 'again' }); expect(c.stage).toBe('end'); s.handle(0, { a: 'flip' }); expect(c.stage).toBe('end'); s.handle(1, { a: 'flip' }); expect(c.stage).not.toBe('end'); seen.add(c.stage); expect(c.players.some(q => q!.flip || q!.stay && c.stage === 'lobby')).toBe(false); } expect([...seen].sort()).toEqual(['lobby', 'run']);
  });
  it('changing your mind takes the snowball back', () => { const { s, c } = over(); s.handle(0, { a: 'stay' }); s.handle(1, { a: 'again' }); s.handle(0, { a: 'flip' }); s.handle(1, { a: 'stay' }); expect(c.stage).toBe('run'); expect(c.players[0]!.flip).toBeUndefined(); });
  it('there is somebody else to blame when something useful was never used', () => {
    const { s, c, S } = fight(); s.run.bag = [{ uid: 'f', id: Object.values(ITEMS).find(i => i.use?.revive)!.id }]; S.finish(false); expect(c.end!.idle).toBe('feather'); expect(c.end!.tip).toBeTruthy(); s.handle(0, { a: 'blame', v: 2 }); s.handle(1, { a: 'blame', v: 2 }); expect(c.end!.fault).toContain(story.together.idle.feather);
  });
});

describe('between fights', () => {
  it('nothing that was made ready in the last one is left over', () => { const { s, S } = fight(), h = heroOf(s, 0); h.flags = { ...h.flags, prep: 3, kind: 3 }; const next = s.run.floor!.rooms.find(z => z.kind === 'fight' && !z.visited)!; s.run.battle = null; S.enterRoom(next.id, null); expect([heroOf(s, 0).flags!.prep, heroOf(s, 0).flags!.kind]).toEqual([0, 0]); });
});

describe('what the forecast promises', () => {
  it('is what happens, with every twist, set and tile', () => {
    const R = new Rng(5), atk = Object.values(SKILLS).filter(k => k.kind === 'attack' && !k.enemyOnly && k.shape === 'single' && !k.special), bad: string[] = []; let n = 0, froze = 0;
    for (let i = 0; i < 6000; i++) {
      const sk = R.pick(atk), m = field(), a = unit(sk.prof && PROFS[sk.prof] ? sk.prof : 'espadachin', 0, 4, 4), d = unit(R.pick(Object.keys(PROFS)), 1, 4 + R.int(1, 3), 4); a.skills = [sk.id]; a.base.mp = a.mp = 40; a.base.spd = R.int(3, 22); d.base.spd = R.int(1, 10); a.base.str += R.int(0, 6); a.base.mag += R.int(0, 6); d.f = R.int(0, 3); d.base.hp = d.hp = R.int(8, 60); a.base.hp = a.hp = 200;
      if (R.chance(0.35)) d.st.push({ id: 'wet', n: 2 }); if (R.chance(0.2)) d.st.push({ id: 'mark', n: 2 }); if (R.chance(0.3)) { const t = R.pick(Object.values(TWISTS).filter(t => twistFits(sk, t))); if (t) a.mods = { [sk.id]: [t.id] }; }
      if (R.chance(0.3)) { const s = R.pick(Object.keys(SETS)); for (const k of ['head', 'body', 'charm'] as const) { const it = Object.values(ITEMS).find(z => z.set === s && z.kind === k); if (it) a.gear[k] = { uid: k, id: it.id }; } }
      const c = ctx(m, [a, d], i + 1); if (validAct(c, a, sk.id, d.x, d.y)) continue; const f = forecast(c, a, d, skillOf(a, sk.id)!), was = d.hp, ice = f.notes.includes('Wet: will freeze'); c.rng.next = () => 0; act(c, a, sk.id, d.x, d.y); n++;
      const want = Math.min(was, (f.crit > 0 ? f.big : f.dmg) * f.hits + (f.shove || 0)), got = was - Math.max(0, d.hp); if (got !== want) bad.push(`${sk.id} ${got} for ${want}`); if (ice && d.hp > 0) { froze++; if (!has(d, 'frozen')) bad.push(`${sk.id} ×${f.hits} did not freeze`); }
    }
    expect(bad).toEqual([]); expect(n).toBeGreaterThan(500); expect(froze).toBeGreaterThan(10);
  });
  it('ice still freezes when the other one follows it up', () => { const a = unit('guardian', 0, 2, 2), b = unit('guardian', 0, 4, 2), d = unit('guardian', 1, 3, 2), c = ctx(field(), [a, b, d]), ice = Object.values(SKILLS).find(k => k.el === 'hielo' && k.kind === 'attack' && k.shape === 'single')!; a.skills = [ice.id]; a.mp = a.base.mp = 40; d.hp = d.base.hp = 200; d.f = 1; addStatus(c, d, 'wet', 2); expect(validAct(c, a, ice.id, 3, 2)).toBeFalsy(); act(c, a, ice.id, 3, 2); expect(has(d, 'frozen')).toBeTruthy(); });
});

describe('what is worth stopping for', () => {
  it('a set that comes together says in whom, and by how much', () => {
    const { s, ev, S } = fight(), h = heroOf(s, 0), set = Object.keys(SETS)[0], own = ITEMS[PROFS[h.prof].weapon].stat!, l = (['head', 'body', 'charm'] as const).map((k, i) => ({ uid: 'z' + i, id: Object.values(ITEMS).find(z => z.set === set && z.kind === k)!.id })); s.run.battle = null; h.gear = { weapon: h.gear.weapon }; s.run.bag = [...l];
    for (const it of l) { ev.length = 0; s.handle(0, { a: 'equip', u: h.id, uid: it.uid }); if (it !== l[2]) expect(said(ev, 'banner')).toEqual([]); }
    const [b] = said(ev, 'banner'); expect([b.kind, b.u, b.set, b.text]).toEqual(['set', h.id, set, SETS[set].name]); expect(b.up.length).toBeGreaterThan(0); for (const [, was, now] of b.up) expect(now).toBeGreaterThan(was); expect(b.up[0][2]).toBe(stats(h)[own]); expect(S.run.quote).toBeUndefined();
  });
  it('the last page repeats the best thing anybody shouted, and who heard it last', () => {
    const { s, S, c, ev } = fight(), h = heroOf(s, 1); s.handle(0, { a: 'cry', text: 'For the soup!' }); const foes = s.run.units.filter(u => u.team === 1), last = foes[0]; s.run.units = s.run.units.filter(u => u.team === 0 || u === last); h.x = last.x; h.y = last.y - 1; last.hp = 1; S.rng.next = () => 0; ev.length = 0;
    const k = S.ctx(); k.map.tiles.forEach((t: any) => { t.h = 1; }); s.run.units.forEach(u => { u.acted = false; u.moved = false; }); act(k, h, 'attack', last.x, last.y); if (last.hp > 0) k.onKill(h, last); expect(s.run.quote).toMatchObject({ p: 1, t: 'For the soup!' }); S.finish(true, Object.keys(story.endings)[0]); expect(c.end!.quote!.t).toBe('For the soup!'); expect(c.end!.quote!.foe.length).toBeGreaterThan(3);
  });
  it('selling something says so on both phones', () => {
    const { s, ev, S } = fight(); s.run.battle = null; s.run.place = 'refuge'; Object.defineProperty(S, 'market', { get: () => true }); s.run.bag = [{ uid: 'q', id: Object.values(ITEMS).find(i => i.set)!.id }]; const gold = s.run.gold; ev.length = 0; s.handle(1, { a: 'sell', uid: 'q' }); expect(s.run.gold).toBeGreaterThan(gold); expect(said(ev, 'toast')[0].text).toMatch(/sold .+ for \d+ gold/);
  });
  it('nobody hears the first story again before both of the newer ones', () => {
    const heard = [0, 1, 2, 3].map(n => { const { s, c } = started(3 + n); c.meta.book = Array.from({ length: n }, (_, i) => ({ n: i + 1, at: 0, diff: 1, area: 0, who: [] })); const S = s as any; S.ev = []; S.startArea(); return JSON.stringify(S.ev.find((e: any) => e.e === 'cine').lines); });
    expect(new Set(heard.slice(0, 3)).size).toBe(3); expect(heard[3]).toBe(heard[0]);
  });
  it('the two of last night still shout what somebody wrote for them, and get told off for it', () => {
    const { s, S, c } = fight(), foe = s.run.units.find(u => u.team === 1)!; c.meta.past = [0, 1].map(p => ({ name: heroOf(s, p).name, look: heroOf(s, p).look!, prof: heroOf(s, p).prof, area: 0, win: false })) as any; (foe.flags ??= {}).past = 2; c.meta.cry = { 1: { t: 'For the soup!', n: 1 } }; S.rng.chance = () => true; S.ev = []; S.reunion();
    const l = S.ev.filter((e: any) => e.e === 'say'); expect(l.map((e: any) => e.u)).toEqual([foe.id, heroOf(s, 1).id]); expect(l[0].text).toBe('For the soup!'); expect(story.back.you.cry).toContain(l[1].text);
    c.meta.cry[1].n = 0; S.ev = []; S.reunion(); expect(JSON.stringify(S.ev)).not.toContain('For the soup!'); /* not before they have heard it themselves */
  });
});

describe('a wish', () => {
  const well = (seed = 5) => { const { s, ev, c } = started(seed); s.run.pending = []; s.run.prompt = null; s.run.scene.map.tiles[0] = { ...s.run.scene.map.tiles[0], o: 'well' }; for (const p of [0, 1]) Object.assign(heroOf(s, p), { x: 1 - p, y: p }); ev.length = 0; return { s, ev, c }; };
  it('needs a well, is one for each of them, and stays at the bottom until the night is over', () => {
    const { s, ev, c } = well(), read = () => JSON.stringify([s.view(), ev]); expect(started(5).s.handle(0, { a: 'wish', text: 'A dog' })).toBeTruthy(); expect(s.handle(0, { a: 'wish', text: '   ' })).toBeTruthy();
    s.handle(0, { a: 'wish', text: 'A dog' }); expect(read()).not.toContain('A dog'); expect((s.view() as any).run.wish).toEqual(['?', null]); expect(said(ev, 'toast')).toHaveLength(1); s.handle(0, { a: 'wish', text: 'Two dogs' }); expect(s.run.wish![0]).toBe('A dog');
    heroOf(s, 1).x = 7; expect(s.handle(1, { a: 'wish', text: 'From over here' })).toBeTruthy(); heroOf(s, 1).x = 0; s.handle(1, { a: 'wish', text: 'x'.repeat(300) }); expect(s.run.wish![1]!.length).toBeLessThanOrEqual(40); expect(said(ev, 'toast').at(-1).text).toBe(story.together.wish.both); s.handle(0, { a: 'abandon' }); s.handle(1, { a: 'abandon' }); expect(c.stage).toBe('end'); expect((s.view() as any).end.wish[0]).toBe('A dog');
  });
});
describe('the quiet places', () => {
  it('have a bench for two, and it only says so once', () => {
    const { s, ev } = started(5), r = s.run, m = r.scene.map, i = m.tiles.findIndex(t => t.o === 'bench'), b = { x: i % m.w, y: Math.floor(i / m.w) }, T = story.together.bench; expect(i).toBeGreaterThanOrEqual(0); r.pending = []; r.prompt = null; const [p, q] = [0, 1].map(k => heroOf(s, k)); ev.length = 0;
    Object.assign(p, { x: b.x, y: b.y + 1 }); Object.assign(q, { x: b.x + 6, y: b.y }); s.handle(0, { a: 'use', ...b }); expect(said(ev, 'banner')).toHaveLength(0); Object.assign(q, { x: b.x - 1, y: b.y }); s.handle(1, { a: 'use', ...b }); s.handle(0, { a: 'use', ...b }); expect(said(ev, 'banner').map(e => e.text)).toEqual([T.title]); expect(r.journal.filter(l => l === T.log)).toHaveLength(1);
  });
  it('don’t say the same thing every time they are visited', () => {
    const { s, ev } = started(5), r = s.run; r.pending = []; r.prompt = null; const n = r.scene.npcs.find(q => story.refuges[0].npcs.some(z => z.id === q.id && z.lines.length > 2))!, say = (visit: number) => { r.n = visit; r.talk = {}; Object.assign(heroOf(s, 0), { x: n.x + 1, y: n.y }); ev.length = 0; s.handle(0, { a: 'talk', npc: n.id }); return JSON.stringify(said(ev, 'say')); };
    const [a, b, c] = [1, 2, 3].map(say); expect(a.length).toBeGreaterThan(5); expect(a).toBe(b); expect(c).not.toBe(b);
  });
});
describe('completing a set', () => {
  it('fills the screen once a night, however often it is taken off and put on', () => {
    const { s, ev } = started(5), r = s.run, h = heroOf(s, 0), set = Object.keys(SETS)[0]; r.pending = []; r.prompt = null; const l = Object.values(ITEMS).filter(i => i.set === set && i.kind !== 'weapon').slice(0, 3); r.bag = l.map((i, k) => ({ uid: 'g' + k, id: i.id })); h.gear = {} as any; ev.length = 0;
    l.forEach((_, k) => s.handle(0, { a: 'equip', u: h.id, uid: 'g' + k })); const full = () => said(ev, 'banner').filter(e => e.kind === 'set' && e.u).length, first = full(); expect(first).toBeGreaterThan(0); for (let k = 0; k < 3; k++) { s.handle(0, { a: 'unequip', u: h.id, slot: l[2].kind as any }); const it = r.bag.find(q => q.id === l[2].id)!; s.handle(0, { a: 'equip', u: h.id, uid: it.uid }); } expect(full()).toBe(first); expect(said(ev, 'banner').filter(e => e.kind === 'set').length).toBeGreaterThan(first);
  });
});

describe('names that every object has', () => {
  it('aren’t the name of anything in the game', () => {
    const { s, ev, S } = fight(); S.asked[0] = 'dinner'; for (const v of ['__proto__', 'length', '0', 1.5, null, -1]) { s.handle(0, { a: 'reply', v } as any); expect(S.asked[0]).toBe('dinner'); } s.handle(0, { a: 'reply', v: 1 }); expect(S.asked[0]).toBeUndefined(); expect(said(ev, 'say').length).toBeGreaterThan(0);
    for (const a of [{ a: 'name', skill: 'constructor', text: 'x' }, { a: 'emote', k: 'toString' }, { a: 'vow', id: 'valueOf' }]) expect(s.handle(0, a as any)).toBeTruthy(); expect(s.handle(0, { a: 'chat', text: 'constructor' })).toBeNull();
  });
});
describe('what the villagers say', () => {
  it('starts with the news every evening, and then goes round the usual lines without skipping any', () => {
    for (let night = 0; night < 5; night++) { const said = Array.from({ length: 6 }, (_, i) => whichLine(i, 2, 4, night)); expect(new Set(said.slice(0, 2))).toEqual(new Set([0, 1])); expect(new Set(said.slice(2))).toEqual(new Set([2, 3, 4, 5])); }
    expect([0, 1, 2].map(night => whichLine(0, 0, 3, night))).toEqual([0, 1, 2]);
  });
});
