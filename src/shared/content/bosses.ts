import { blow, soreOf, spawn, spawnNear } from '../ai';
import { addStatus, alive, Ctx, dropStatus, hurt, maxHp, moveRange, setTile, stats } from '../combat';
import { at, DIRS, dirTo, dist, inside, key, walkable } from '../grid';
import type { Rng } from '../rng';
import type { Battle, Campaign, Ev, Pt, Run, Telegraph, Unit } from '../types';
import story from './story.json';
import { able, halfOf } from './tricks';

/** One boss per area, in order. */
export const BOSS_IDS = ['ciervo', 'custodio', 'farolera'];
/** Who may be waiting there instead, once they know the way. */
export const OTHERS: Record<string, string> = { ciervo: 'oso', custodio: 'juez' };
type Nights = Campaign['meta']['book'];
/** Which of the two stands at the end of an area on the night number `n`. They alternate from the second one on, and whoever sent them home last time is still there. */
export function outThere(book: Nights, n: number, a: number): number {
  const q = book?.at(-1); if (n < 2 || !OTHERS[BOSS_IDS[a]]) return 0;
  return q && !q.ending && !q.home && !q.deep && q.area === a ? ((q.alt || 0) >> a) & 1 : (n + 1) % 2;
}
/** How every meeting with the guardian called `name` has gone, the last one at the end. */
export const faced = (book: Nights, a: number, id: string, name: string) => (book || []).filter(q => !q.deep && !!(((q.alt || 0) >> a) & 1) === (id !== BOSS_IDS[a])).map(q => (q.ending || q.area > a ? 'won' : q.area === a && q.by && (name === q.by || name.split(',')[0] === q.by) ? 'lost' : '')).filter(Boolean) as ('won' | 'lost')[];
/** Who comes when each of them calls. */
const HELP: Record<string, string> = { ciervo: 'brote', oso: 'abeja', custodio: 'esquirla', juez: 'esquirla', farolera: 'eco' };
const WAYS = (story as any).together.ways;
/** What happened during the run changes how each boss starts. */
export function prepareBoss(r: Run, bu: Unit) {
  if (bu.prof === 'farolera' && r.flags.final_hablar) { bu.base.str -= 2; bu.base.mag -= 2; }
  if (bu.prof === 'farolera' && r.flags.final_comprar) { bu.base.def -= 2; bu.base.res -= 2; }
  if (bu.prof === 'farolera' && r.flags.final_mostrar) bu.base.hp = Math.round(bu.base.hp * 0.85);
}
/** After the first run, each guardian is in a mood of its own. It is told before the fight starts. */
export const MOODS = [
  { name: 'In a temper', desc: 'Hits harder than usual, but has less health.' },
  { name: 'Jealous', desc: 'Goes after whoever hurt it last.' },
  { name: 'Hates being alone', desc: 'Calls for company every third turn.' },
];
/** How many moods it can be in. One that already asks for turns has no time for them. */
export const moodsOf = (id: string) => (id === 'juez' ? 0 : MOODS.length);
export const moodOf = (u?: Unit) => MOODS[(u?.flags?.mood || 0) - 1];
export function moody(u: Unit) {
  const m = u.flags?.mood; if (m === 1) { u.base.str += 3; u.base.mag += 3; u.base.hp = Math.round(u.base.hp * 0.85); }
}
/** Runs once everyone else is on the map. */
export function bossGuards(r: Run, bu: Unit, ev: Ev[]) {
  if (bu.prof === 'ciervo' && r.flags.lobo) { ev.push({ e: 'banner', text: 'The wolves didn’t come', sub: 'Someone put in a good word for you.', kind: 'small' }); r.units = r.units.filter(u => u.prof !== 'lobo'); }
}
/** At half health a guardian changes, there and then: whatever it was carrying falls off, and it calls for help. */
export function change(c: Ctx, u: Unit) {
  if (u.phase2 || !alive(u) || u.hp > Math.ceil(maxHp(u) / 2)) return; const b = c.battle!, heroes = c.units.filter(o => o.team === 0 && alive(o)); if (!heroes.length) return;
  u.phase2 = true; const st = (story.bosses as any)[u.prof]; c.ev.push({ e: 'banner', text: st.phase2, kind: 'boss' }); c.ev.push({ e: 'shake', n: 10 }); u.st = []; addStatus(c, u, 'bless', 3);
    const many = heroes.length > 2 ? 3 : 2, id = HELP[u.prof];
    for (let i = 0; i < (u.prof === 'farolera' ? many - 1 : many); i++) { const p = spawnNear(c, u); if (p) (spawn(c, id, u.lvl, p).flags ??= {}).late = b.phase ? 0 : 1; } // whoever answers in the middle of the players' turn needs a moment to find their feet
    if (u.prof === 'ciervo') for (let i = 0; i < 9; i++) { const p = spawnNear(c, u, 9); if (p) setTile(c, p.x, p.y, { o: i % 3 ? 'shroom' : 'bloom', t: 'moss' }, 'grow'); }
    if (u.prof === 'oso') for (let i = 0; i < 4; i++) { const p = spawnNear(c, u, 6); if (p) setTile(c, p.x, p.y, { o: 'bloom', t: 'moss' }, 'grow'); } // its winter store, all over the floor
    if (u.prof === 'juez') addStatus(c, u, 'shield', 5, 18);
    if (u.prof === 'custodio') { for (let i = 0; i < 5; i++) { const p = spawnNear(c, u, 7); if (p) setTile(c, p.x, p.y, { o: 'crystal' }, 'grow'); } addStatus(c, u, 'shield', 5, 18); }
    if (u.prof === 'farolera') { c.map.dark = 0.9; for (let i = 0; i < 10; i++) { const p = spawnNear(c, u, 9); if (p) setTile(c, p.x, p.y, { h: Math.max(0, at(c.map, p.x, p.y)!.h + (i % 2 ? 1 : -1)) }, 'raise'); } }
}
/** With one last piece of health left, it puts everything into the end of the fight, and so can the two of them. */
export function last(c: Ctx, u: Unit) { (u.flags ??= {}).last = 1; c.ev.push({ e: 'banner', text: (story.bosses as any)[u.prof].last, kind: 'boss' }, { e: 'shake', n: 8 }); }
/** Marks the tiles that will be hit at the start of the next enemy phase. */
export function bossTurn(c: Ctx, u: Unit) {
  const b = c.battle!, heroes = c.units.filter(o => o.team === 0 && alive(o)); if (!heroes.length) return; const turn = b.turn + (u.flags?.beat || 0); // after the first run they no longer always open the same way
  const atk = Math.max(stats(u, c).str, stats(u, c).mag), tele = (name: string, tiles: Pt[], dmg: number, el?: Telegraph['el'], pu?: number, st?: Telegraph['st']) => { const seen = new Set<number>(); b.tele.push({ by: u.id, name, dmg: Math.round(dmg * (b.odd === 'coats' ? 1.25 : 1)), el, push: pu, st, tiles: tiles.filter(p => inside(c.map, p.x, p.y) && at(c.map, p.x, p.y)!.t !== 'void' && !seen.has(key(p.x, p.y)) && seen.add(key(p.x, p.y))) }); };
  const cross = (p: Pt) => [p, ...DIRS.map(d => ({ x: p.x + d.x, y: p.y + d.y }))], sq = (p: Pt, n = 1) => { const o: Pt[] = []; for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) o.push({ x: p.x + x, y: p.y + y }); return o; };
  change(c, u);
  const company = u.flags?.mood === 3 && b.turn % 3 === 0 && c.units.filter(o => o.team === 1).length < 4 ? spawnNear(c, u) : null; if (company) { spawn(c, HELP[u.prof], Math.max(1, u.lvl - 1), company); c.ev.push({ e: 'float', u: u.id, text: 'Not alone!', color: '#ffc08a' }); }
  const sore = soreOf(c, u);
  plan(turn); if (u.phase2 && u.flags?.grudge) plan(turn + 1);
  for (const t of b.tele) aim(c, t);
  c.ev.push({ e: 'tele', list: b.tele.map(t => ({ ...t })) });
  function plan(turn: number) {
  const tgt = sore || c.rng.pick(heroes), form = !!u.flags?.form; // from the third run on, one of its attacks may be a different one
  if (u.prof === 'ciervo') {
    if (turn % 2 && form) { const on = new Set(heroes.map(h => key(h.x, h.y))); tele('Breathing ring', heroes.flatMap(h => sq(h, 2).filter(p => dist(p, h) <= 2 && !on.has(key(p.x, p.y)))), atk * 0.95, 'tierra', undefined, 'poison'); }
    else if (turn % 2) heroes.length && tele('Spore rain', heroes.flatMap(cross), atk * 0.8, 'tierra', undefined, 'poison');
    else { const v = Math.abs(tgt.x - u.x) > Math.abs(tgt.y - u.y), o: Pt[] = []; for (let i = 0; i < Math.max(c.map.w, c.map.h); i++) for (let k = -1; k <= 1; k++) o.push(v ? { x: i, y: tgt.y + k } : { x: tgt.x + k, y: i }); tele('Stampede', o, atk * 1.25, undefined, 2); }
  } else if (u.prof === 'custodio') {
    if (turn % 3 === 0) { tele('Quartz rain', heroes.flatMap(h => sq(h)), atk * 0.95, 'luz'); }
    else if (form) { const o: Pt[] = []; for (const p of u.phase2 ? [u, tgt] : [tgt]) for (let i = -14; i <= 14; i++) o.push({ x: p.x + i, y: p.y + i }, { x: p.x + i, y: p.y - i }); tele('Broken beams', o, atk * 1.1, 'luz'); }
    else { const o: Pt[] = []; const cs = u.phase2 ? [u, tgt] : [tgt]; for (const p of cs) for (let i = 0; i < 16; i++) o.push({ x: i, y: p.y }, { x: p.x, y: i }); tele('Crossed beams', o, atk * 1.1, 'luz'); }
  } else if (u.prof === 'oso') {
    const k = ((u.flags ??= {}).tells = (u.flags.tells || 0) + 1) + (u.flags.beat || 0), lane = k % 2 === 0 && form, wide = u.phase2 ? 3 : 2; // it sleeps through some of its turns, so it keeps count of the others
    if (k % 2) for (const h of heroes.filter(h => h.kind === 'hero').length ? heroes.filter(h => h.kind === 'hero') : heroes) b.tele.push({ by: u.id, name: WAYS.near.name, how: 'near', on: h.id, all: true, st: 'poison', tiles: [], dmg: Math.round(atk * 1.1 * (b.odd === 'coats' ? 1.25 : 1)) });
    else b.tele.push({ by: u.id, name: lane ? WAYS.lane : WAYS.toss, tiles: [], push: 2, dmg: Math.round(atk * 1.25 * (b.odd === 'coats' ? 1.25 : 1)), ...(lane ? { how: 'lane', on: Math.abs(tgt.x - u.x) > Math.abs(tgt.y - u.y) ? 'x' : 'y', r: 1 } : { how: 'round', r: wide }) });
  } else if (u.prof === 'juez') {
    const m = turn % 3, blame = () => { const hs = heroes.filter(h => h.kind === 'hero'), h = sore && hs.includes(sore) ? sore : c.rng.pick(hs.length ? hs : heroes); b.tele.push({ by: u.id, name: WAYS.share.name, how: 'share', on: h.id, tiles: [], dmg: 0, full: Math.round(atk * (heroes.length < 2 ? 1.1 : heroes.every(h => h.owner === heroes[0].owner) ? 1.6 : 2.1) * (b.odd === 'coats' ? 1.25 : 1)), el: 'luz' }); };
    if (m === 1) blame();
    else if (m === 2) b.tele.push({ by: u.id, name: WAYS.scales.name, how: 'scales', on: c.rng.chance(0.5) ? 'x' : 'y', tiles: [], dmg: Math.round(atk * 1.05 * (b.odd === 'coats' ? 1.25 : 1)), el: 'luz' });
    else { const o: Pt[] = [], k = c.rng.int(0, 1), v = c.rng.chance(0.5); for (let y = 0; y < c.map.h; y++) for (let x = 0; x < c.map.w; x++) if (Math.floor((form ? x + y : v ? x : y) / 2) % 2 === k) o.push({ x, y }); tele(WAYS.order, o, atk, 'luz'); if (u.phase2) blame(); }
  } else {
    const m = turn % 3;
    if (m === 1 && form) { const o: Pt[] = [], k = c.rng.int(0, 1); for (let y = 0; y < c.map.h; y++) for (let x = 0; x < c.map.w; x++) if ((x + y) % 2 === k) o.push({ x, y }); tele('Every other star', o, atk * 0.95, 'sombra'); }
    else if (m === 1) tele('Harvest of light', heroes.flatMap(h => sq(h)), atk * 0.95, 'sombra');
    else if (m === 2) { const v = c.rng.chance(0.5), side = v ? tgt.x < c.map.w / 2 : tgt.y < c.map.h / 2, o: Pt[] = []; for (let y = 0; y < c.map.h; y++) for (let x = 0; x < c.map.w; x++) if (((v ? x < c.map.w / 2 : y < c.map.h / 2)) === side) o.push({ x, y }); tele('Shadow tide', o, atk * 1.1, 'sombra', 1); }
    else { const safe: Pt[] = []; for (let i = 0; i < 3; i++) { const p = spawnNear(c, c.rng.pick(heroes), 4); if (p) safe.push(...sq(p)); } const sk = new Set(safe.map(p => key(p.x, p.y))), o: Pt[] = []; for (let y = 0; y < c.map.h; y++) for (let x = 0; x < c.map.w; x++) if (!sk.has(key(x, y))) o.push({ x, y }); tele('Blackout', o, atk * 1.35, 'sombra'); }
  }
  }
}

/** What each of them asks for, and when. The first one holds on to people, the second one can't stand two lights at once, and the last one does both, in the end at the same time. */
function asks(c: Ctx, what: 'spots' | 'hold'): boolean {
  const b = c.battle!, u = c.units.find(q => q.boss && alive(q)), t = b.turn; if (!u) return false; if (u.prof === 'ciervo') return what === 'hold' && t > 1 && t - (b.once?.hold || 0) > 1; if (u.prof === 'custodio') return what === 'spots' && t % 3 === 2; if (u.prof !== 'farolera') return false;
  return u.phase2 && c.units.filter(q => q.team === 0 && alive(q)).length > 3 ? t % 2 === 0 : t % 3 === (what === 'spots' ? 2 : 0);
}
/** Two lights fall on the ground, each within reach of a different player (or of two different units when `two` is false). */
export function callSpots(c: Ctx, two: boolean, rng: Rng) {
  const b = c.battle!, us = c.units.filter(u => u.team === 0 && alive(u) && !u.acted), T = (story as any).together.lights; if (us.length < 2 || !asks(c, 'spots')) return;
  const reach = (l: Unit[]) => {
    const m = new Map<number, Pt>();
    for (const u of l) for (const n of moveRange(c, u).values()) { const t = at(c.map, n.x, n.y)!; if (n.cost > 0 && !t.o && !t.s && t.t !== 'water' && !c.units.some(q => q.x === n.x && q.y === n.y)) m.set(key(n.x, n.y), { x: n.x, y: n.y }); }
    return rng.shuffle([...m.values()]).slice(0, 24);
  };
  const A = reach(two ? us.filter(u => u.owner === 0) : [us[0]]), B = reach(two ? us.filter(u => u.owner === 1) : us.slice(1)); let best: Pt[] | null = null, far = 2;
  for (const p of A) for (const q of B) { const d = dist(p, q); if (d > far && d <= 7) { far = d; best = [p, q]; } } if (!best) return;
  b.spots = best; c.ev.push({ e: 'spots', list: best }, { e: 'banner', text: T.title, sub: two ? T.two : T.one, kind: 'battle' });
}
/** If somebody ended the turn on each light, the guardian loses its next one. Returns who was standing there. */
export function settleSpots(c: Ctx, two: boolean): number[] {
  const b = c.battle!, l = b.spots, T = (story as any).together.lights; if (!l) return []; delete b.spots; c.ev.push({ e: 'spots', list: [] });
  const on = l.map(p => c.units.find(u => u.team === 0 && alive(u) && u.x === p.x && u.y === p.y)), boss = c.units.find(u => u.boss && alive(u)); if (!boss || !on[0] || !on[1] || (two && on[0].owner === on[1].owner)) return [];
  l.forEach(p => c.ev.push({ e: 'fx', k: 'light', x: p.x, y: p.y })); c.ev.push({ e: 'banner', text: T.done, sub: T.doneSub, kind: 'set' }, { e: 'fx', k: 'light', x: boss.x, y: boss.y });
  if (b.tele.some(t => t.by === boss.id)) { b.tele = b.tele.filter(t => t.by !== boss.id); c.ev.push({ e: 'tele', list: b.tele }); }
  (boss.flags ??= {}).dazed = 1; hurt(c, boss, Math.round(boss.base.hp * 0.1), { el: 'luz' }); return on.map(u => u!.owner);
}

/** How much of its health has to go in a single turn before it lets go by itself. */
export const HOLD_BREAK = 0.25;
/** It holds on to one hero, who can't walk away. `two`: only the other player's people can pull them out. */
export function callHold(c: Ctx, two: boolean, rng: Rng) {
  const b = c.battle!, boss = c.units.find(u => u.boss && alive(u)), T = (story as any).together.hold; if (!boss || !asks(c, 'hold')) return; const us = c.units.filter(u => u.team === 0 && alive(u));
  const fits = us.filter(h => h.kind === 'hero' && !h.acted && !us.some(o => frees(o, h, two)) && us.some(o => o !== h && !o.acted && (!two || o.owner !== h.owner) && [...moveRange(c, o).values()].some(n => dist(n, h) === 1 && walkable(at(c.map, n.x, n.y)) && !us.some(q => q !== o && q.x === n.x && q.y === n.y)))); if (!fits.length) return;
  const h = rng.pick(fits), s = stats(boss, c); (b.once ??= {}).hold = b.turn; b.hold = { u: h.id, two, dmg: Math.round(Math.max(Math.max(s.str, s.mag) * 0.8, maxHp(h) * 0.3)), left: Math.round(boss.base.hp * HOLD_BREAK) }; addStatus(c, h, 'root', 1);
  c.ev.push({ e: 'hold', u: h.id }, { e: 'banner', text: T[boss.prof].replaceAll('{who}', h.name), sub: (two ? T.two : T.one).replace(/\{who\}/g, h.name), kind: 'battle' });
}
const frees = (o: Unit, h: Unit, two: boolean) => o !== h && o.team === 0 && alive(o) && dist(o, h) === 1 && (!two || o.owner !== h.owner);
/** Is somebody there to pull them out? If the turn is `over` and nobody came, it hurts, though it never finishes anybody. Returns who came. */
export function settleHold(c: Ctx, two: boolean, over: boolean): Unit | null {
  const b = c.battle!, l = b.hold; if (!l) return null; const h = c.units.find(u => u.id === l.u), T = (story as any).together.hold, boss = c.units.find(u => u.boss && alive(u)); if (!h || !alive(h) || !boss) { delete b.hold; return null; }
  if (l.left !== undefined && l.left <= 0) { delete b.hold; dropStatus(c, h, 'root'); b.tele = b.tele.filter(t => t.by !== boss.id); c.ev.push({ e: 'hold', u: h.id, end: 'free', by: h.id }, { e: 'tele', list: b.tele }, { e: 'banner', text: T.loose, sub: T.looseSub, kind: 'battle' }); return null; }
  const by = c.units.find(o => frees(o, h, l.two && two)); if (!by && !over) return null; delete b.hold;
  if (by) { dropStatus(c, h, 'root'); by.f = dirTo(by, h); by.prev = null; for (const q of [by, h]) addStatus(c, q, 'cheer', 1); c.ev.push({ e: 'hold', u: h.id, end: 'free', by: by.id }, { e: 'float', u: h.id, text: T.done, color: '#ffe08a' }); return by; }
  c.ev.push({ e: 'hold', u: h.id, end: 'hurt' }); hurt(c, h, Math.min(l.dmg, h.hp - 1), { el: 'sombra' }); return null;
}
/** Where somebody has to stand this turn: the two lights, and next to whoever is being held. With `u`, only what that one can help with. */
export function beacons(c: Ctx, u?: Unit): Pt[] {
  const b = c.battle, h = b?.hold && c.units.find(q => q.id === b.hold!.u), l = b?.spots || []; if (!h || u === h || (u && b!.hold!.two && u.owner === h.owner)) return l;
  return [...l, ...DIRS.map(d => ({ x: h.x + d.x, y: h.y + d.y })).filter(p => walkable(at(c.map, p.x, p.y)) && !c.units.some(q => q.x === p.x && q.y === p.y))];
}

/** Which side of the scales somebody stands on: -1, 1, or 0 on the line itself. */
const tilt = (t: Telegraph, by: Pt, p: Pt) => Math.sign(t.on === 'x' ? p.x - by.x : p.y - by.y);
const weigh = (c: Ctx, t: Telegraph) => { const by = c.units.find(u => u.id === t.by), l = by ? c.units.filter(u => u.team === 0 && alive(u)).map(u => tilt(t, by, u)) : []; return { by, a: l.filter(k => k < 0).length, b: l.filter(k => k > 0).length }; };
const every = (c: Ctx, f: (p: Pt) => boolean) => { const o: Pt[] = []; for (let y = 0; y < c.map.h; y++) for (let x = 0; x < c.map.w; x++) if (at(c.map, x, y)!.t !== 'void' && f({ x, y })) o.push({ x, y }); return o; };
/** Where it would land right now, for whatever depends on where people are standing. */
function aim(c: Ctx, t: Telegraph) {
  if (!t.how) return; const h = c.units.find(u => u.id === t.on), here = (p: Pt, n: number) => every(c, q => dist(p, q) <= n);
  const by = c.units.find(u => u.id === t.by); if (by && t.how === 'round') t.tiles = here(by, t.r || 2).filter(p => dist(p, by) > 0);
  if (by && t.how === 'lane') t.tiles = every(c, p => Math.abs(t.on === 'x' ? p.y - by.y : p.x - by.x) <= (t.r || 0) && dist(p, by) > 0);
  if (t.how === 'near') t.tiles = h ? here(h, 1).filter(p => dist(p, h) > 0) : [];
  if (t.how === 'share') { t.tiles = h ? here(h, 1) : []; t.dmg = Math.round((t.full || 0) / Math.max(1, c.units.filter(u => u.team === 0 && alive(u) && h && dist(u, h) <= 1).length)); }
  if (t.how === 'scales') { const { by, a, b } = weigh(c, t); t.tiles = by && a !== b ? every(c, p => tilt(t, by, p) === (a > b ? -1 : 1)) : []; }
}
/** Works all of that out again after somebody has moved, and says so if it changed. */
export function follow(c: Ctx) {
  const b = c.battle; if (!b?.tele.some(t => t.how)) return; const was = JSON.stringify(b.tele);
  b.tele = b.tele.filter(t => (t.how !== 'near' && t.how !== 'share') || c.units.some(u => u.id === t.on && alive(u))); for (const t of b.tele) aim(c, t);
  if (JSON.stringify(b.tele) !== was) c.ev.push({ e: 'tele', list: b.tele.map(t => ({ ...t })), soft: true });
}
/** Tiles that are good to stand on: next to whoever has to be helped with it, or on the line where nobody weighs anything. */
export function shelter(c: Ctx): Pt[] { return (c.battle?.tele || []).flatMap(t => { if (t.how === 'share') return t.tiles; const by = t.how === 'scales' && c.units.find(u => u.id === t.by); return by ? every(c, p => !tilt(t, by, p) && dist(p, by) > 0) : []; }); }
const names = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] || '');
/** The kind that anybody understands: get out of the way. */
export const plain = (t: Telegraph) => !['near', 'share', 'scales'].includes(t.how || '');
/** What is coming next, in words, one line for each kind. */
export function coming(c: Ctx, by: string): string[] {
  const l = (c.battle?.tele || []).filter(t => t.by === by), out = l.filter(plain).map(t => t.name), who = (k: string) => names(l.filter(t => t.how === k).map(t => c.units.find(u => u.id === t.on)?.name || '').filter(Boolean));
  if (who('near')) out.push(WAYS.near[l.filter(t => t.how === 'near').length > 1 ? 'two' : 'one'].replaceAll('{who}', who('near')));
  for (const t of l) { if (t.how === 'share') { const n = c.units.filter(u => u.team === 0 && alive(u) && t.tiles.some(p => p.x === u.x && p.y === u.y)).length; out.push(WAYS.share[n > 1 ? 'split' : 'alone'].replaceAll('{who}', c.units.find(u => u.id === t.on)?.name || '').replaceAll('{n}', String(blow(c, t, c.units.find(u => u.id === t.on)!))).replaceAll('{k}', String(n))); } if (t.how === 'scales') { const { a, b } = weigh(c, t); out.push(WAYS.scales[a !== b ? 'odd' : a ? 'even' : 'none'].replaceAll('{a}', String(Math.max(a, b))).replaceAll('{b}', String(Math.min(a, b)))); } }
  return [...new Set(out)];
}
/** Whose turn it was the last time, for the one that writes these things down. */
export const goesFirst = (id: string, was?: string): 0 | 1 | undefined => (id === 'juez' && was === 'lost' ? 0 : undefined);
/** Why it is standing there doing nothing. */
export const dazedNote = (u: Unit): string => (u.prof === 'juez' ? WAYS.says.lost : 'Blinded');
/** What is on its mind this turn, for the ones that have something on their mind. */
export function mindset(c: Ctx, u: Unit, me?: number): string {
  const b = c.battle; if (!b) return ''; if (b.hush !== undefined) return WAYS.hush.bar; if (u.flags?.asleep) return WAYS.hush.nap; if (u.prof !== 'juez') return '';
  const us = c.units.filter(o => o.team === 0), free = (k: number) => us.some(o => halfOf(c, o) === k && able(o)); if (b.fair === undefined) return free(0) && free(1) ? WAYS.turns.any : '';
  const k = 1 - b.fair; if (!free(k)) return ''; return us.every(o => o.owner === us[0].owner) ? WAYS.turns.solo[k] : me === k ? WAYS.turns.you : WAYS.turns.who.replaceAll('{who}', (us.find(o => o.owner === k && o.kind === 'hero') || us.find(o => o.owner === k))!.name);
}
/** What anybody can read on its card. */
export const habit = (u: Unit, solo = false): string => WAYS.habits[solo && u.prof === 'juez' ? 'solo' : u.prof] || '';
/** What it says once that has landed, or hasn't. */
export function remark(c: Ctx, t: Telegraph, by: Unit) {
  if (t.how !== 'share' && t.how !== 'scales') return; const n = c.units.filter(u => u.team === 0 && t.tiles.some(p => p.x === u.x && p.y === u.y)).length, k = t.how === 'scales' ? (t.tiles.length || !weigh(c, t).a ? '' : 'fine') : n > 1 ? 'both' : c.units.filter(u => u.team === 0 && alive(u)).length > 1 ? 'left' : ''; if (k) c.ev.push({ e: 'say', u: by.id, text: c.rng.pick(WAYS.says[k] as string[]) }); if (k === 'fine') (by.flags ??= {}).dazed = 1; // it had a whole speech ready
}
/** Every third turn this one can't keep its eyes open. If nobody lays a hand on it until the turn ends, it falls asleep. */
export function callHush(c: Ctx) {
  const b = c.battle!, u = c.units.find(q => q.boss && alive(q)); if (u?.prof !== 'oso' || u.flags?.asleep || b.turn % 3 !== 2) return; b.hush = b.turn;
  c.ev.push({ e: 'emote', u: u.id, k: 'moon' }, { e: 'banner', text: WAYS.hush.title, sub: WAYS.hush.sub, kind: 'battle' });
}
/** Somebody couldn't leave it alone. */
export function stirs(b: Battle, u: Unit): boolean { if (!u.boss || b.hush === undefined) return false; delete b.hush; return true; }
/** The turn is over: it has nodded off, or it wakes up from the last time. If somebody of each player is there to see it happen, they tuck it in, and this returns true. */
export function settleHush(c: Ctx, two: boolean): boolean {
  const b = c.battle!, u = c.units.find(q => q.boss && alive(q)); if (!u) return false;
  if (u.flags?.asleep) { delete u.flags.asleep; c.ev.push({ e: 'emote', u: u.id, k: 'eye' }, { e: 'float', u: u.id, text: WAYS.hush.up, color: '#ffe08a' }); }
  if (b.hush === undefined) return false; delete b.hush; const near = c.units.filter(o => o.team === 0 && alive(o) && dist(o, u) === 1), tuck = near.length > 1 && (!two || near.some(o => o.owner !== near[0].owner));
  (u.flags ??= {}).asleep = tuck ? 2 : 1; b.tele = b.tele.filter(t => t.by !== u.id); c.ev.push({ e: 'tele', list: b.tele }, { e: 'nap', u: u.id, ...(tuck ? { deep: true } : {}) }, ...(tuck ? near.map(o => ({ e: 'emote' as const, u: o.id, k: 'smile' })) : []), { e: 'banner', text: tuck ? WAYS.hush.tuck : WAYS.hush.done, sub: tuck ? WAYS.hush.tuckSub : WAYS.hush.doneSub, kind: 'set' }); return tuck;
}
