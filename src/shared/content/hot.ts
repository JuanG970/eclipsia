import { alive, breakProp, canStop, Ctx, hurt, moveRange, moveUnit } from '../combat';
import { at, DIRS, dirTo, dist, key } from '../grid';
import type { Pt, Telegraph, Unit } from '../types';
import story from './story.json';

/** A present that ticks. When the count runs out it goes off in the hands of whoever has it, and everybody next to them gets some. */
export const HOT = 'hot', FUSE = 2, REACH = 2, /** friends who catch it make it bigger, up to this many times */ HOPS = 3, HOP = 0.25;
const T = story.together.hot, pick = (c: Ctx, l: string[]) => c.rng.pick(l);
/** The night on which every fight has one, and a bigger one at that. */
export const everyFight = (odd?: string) => odd === 'mail';
/** How much bigger it has got from being thrown about. */
export const swell = (h?: { hops?: number } | null) => 1 + HOP * Math.min(HOPS, h?.hops || 0);
const power = (c: Ctx) => Math.round((9 + 3 * Math.max(1, ...c.units.filter(u => u.team === 1).map(u => u.lvl))) * (everyFight(c.battle?.odd) ? 4 / 3 : 1) * swell(c.battle?.hot));
export const holder = (c: Pick<Ctx, 'units' | 'battle'>): Unit | undefined => { const h = c.battle?.hot; return h?.u ? c.units.find(u => u.id === h.u && alive(u)) : undefined; };
/** Everybody close enough to catch it: friends, and the others too. */
export const catchers = (c: Pick<Ctx, 'units'>, u: Unit): Unit[] => c.units.filter(o => o !== u && alive(o) && !o.boss && dist(o, u) <= REACH);
/** Somebody has it, it's about to go off, and it could still end up with an enemy, straight away or by way of a friend: the turn doesn't end by itself. */
export function pressing(c: Pick<Ctx, 'units' | 'battle'>): Unit | undefined { const h = c.battle?.hot, u = holder(c); return h && u && h.n === 1 && u.team === 0 && !h.done?.includes(u.id) && catchers(c, u).some(o => o.team === 1 || (!h.done?.includes(o.id) && catchers(c, o).some(q => q.team === 1))) ? u : undefined; }
/** Keeps the marked tiles around whoever has it. If they fall, it rolls over to whoever is nearest, and between two of them to the enemy. */
export function track(c: Ctx) {
  const b = c.battle, h = b?.hot; if (!b || !h) return; let u = holder(c); const was = JSON.stringify(b.tele);
  if (h.u && !u) {
    const l = c.units.filter(o => alive(o) && !o.boss).sort((p, q) => dist(p, h) - dist(q, h) || q.team - p.team); u = l[0]; if (!u) { delete b.hot; b.tele = b.tele.filter(t => t.by !== HOT); } else { h.u = u.id; c.ev.push({ e: 'gift', from: { x: h.x, y: h.y }, to: u.id }, { e: 'float', u: u.id, text: T.roll, color: '#ffd76a' }); }
  }
  if (u) { h.x = u.x; h.y = u.y; }
  if (b.hot) b.tele = [...b.tele.filter(t => t.by !== HOT), ...(u && h.n === 1 ? [{ by: HOT, name: T.name, tiles: [{ x: 0, y: 0 }, ...DIRS].map(d => ({ x: u!.x + d.x, y: u!.y + d.y })).filter(p => { const t = at(c.map, p.x, p.y); return t && t.t !== 'void'; }), dmg: power(c), el: 'fuego' as const, all: true }] : [])];
  if (JSON.stringify(b.tele) !== was) c.ev.push({ e: 'tele', list: b.tele.map(t => ({ ...t })), soft: true });
}
/** One of them finds it in their hands. */
export function deal(c: Ctx, u: Unit, first: boolean) {
  const b = c.battle!; b.hot = { u: u.id, x: u.x, y: u.y, n: FUSE }; const fill = (t: string) => t.replaceAll('{who}', u.name);
  c.ev.push(first ? { e: 'banner', text: T.title, sub: fill(T.sub), kind: 'battle' } : { e: 'banner', text: fill(T.again), kind: 'small' }, { e: 'fx', k: 'gift', x: u.x, y: u.y }, { e: 'say', u: u.id, text: pick(c, T.friend) });
}
/** Hands it to somebody within reach. Whoever has let go of it can't do it again this turn. */
export function hand(c: Ctx, u: Unit, o: Unit | undefined): string | null {
  const h = c.battle?.hot; if (!h || h.u !== u.id) return `${u.name} hasn’t got it`; if (h.done?.includes(u.id)) return `${u.name} has already thrown it this turn`; if (!o || !catchers(c, u).includes(o)) return 'They’re too far to catch it';
  h.u = o.id; h.by = u.id; (h.done ??= []).push(u.id); u.f = dirTo(u, o); u.prev = null; c.ev.push({ e: 'face', u: u.id, f: u.f }, { e: 'gift', u: u.id, to: o.id }); if (!o.team && (h.hops || 0) < HOPS) { h.hops = (h.hops || 0) + 1; c.ev.push({ e: 'float', u: o.id, text: `${T.boomBy} ×${swell(h)}`, color: '#ffd76a' }); }
  c.ev.push({ e: 'say', u: o.id, text: pick(c, o.team ? T.foe : T.friend) }); track(c); return null;
}
/** An enemy who has it wants to be rid of it, and has better things to do than fight until then. */
export function handBack(c: Ctx, u: Unit): boolean {
  const h = c.battle?.hot; if (h?.u !== u.id || (u.moved && u.acted)) return false; const us = c.units.filter(o => o.team === 0 && alive(o)), from = { x: u.x, y: u.y }, near = (p: Pt) => us.filter(o => dist(o, p) <= REACH);
  const l = [{ ...from, cost: 0 }, ...(u.moved || u.st.some(s => s.id === 'root') ? [] : [...moveRange(c, u).values()].filter(n => canStop(c, u, n.x, n.y) && at(c.map, n.x, n.y)!.t !== 'water' && !at(c.map, n.x, n.y)!.s))].filter(n => near(n).length).sort((p, q) => p.cost - q.cost); if (!l.length) return false;
  if (l[0].x !== u.x || l[0].y !== u.y) moveUnit(c, u, l[0].x, l[0].y); if (!alive(u) || h.u !== u.id) return true; const to = near(u), o = to.length ? c.rng.pick(to) : undefined; u.moved = u.acted = true; if (!o) return true;
  h.u = o.id; u.f = dirTo(u, o); c.ev.push({ e: 'face', u: u.id, f: u.f }, { e: 'say', u: u.id, text: pick(c, T.back) }, { e: 'gift', u: u.id, to: o.id }); h.x = o.x; h.y = o.y; return true;
}
/** Their turn is over: one less, unless there was nothing left to count. */
export function count(c: Ctx) { const h = c.battle?.hot; if (h?.u && h.n > 1) h.n--; }
/** What it does to somebody. Its own side gets away with soot and a scare, however many times it has been round. */
export const scorch = (t: Telegraph, u: Unit, h?: { hops?: number } | null) => (u.team ? t.dmg : Math.max(0, Math.min(u.hp - 1, Math.round(t.dmg / swell(h) / 2))));
export function bang(c: Ctx, t: Telegraph) {
  const b = c.battle!, h = b.hot, by = c.units.find(u => u.id === h?.by && u.team === 0) || null, set = new Set(t.tiles.map(p => key(p.x, p.y))), l = c.units.filter(u => alive(u) && set.has(key(u.x, u.y))); if (!h) return;
  const has = holder(c), sent = by && has && has !== by && (has.team || h.done?.includes(by.id)); if (has && (sent || !has.team)) c.ev.push({ e: 'banner', text: (sent ? T.from : T.kept).replaceAll('{who}', sent ? by.name : has.name), kind: 'small' });
  c.ev.push({ e: 'fx', k: 'bang', x: h.x, y: h.y }, { e: 'shake', n: 8 }); b.hot = { u: '', x: h.x, y: h.y, n: 0, ...(h.by ? { by: h.by } : {}) }; let n = 0;
  for (const u of l) { const d = scorch(t, u, h); if (d) hurt(c, u, d, { src: u.team ? by : null, el: 'fuego' }); if (u.team) n++; else if (u.kind === 'hero' && !u.silly) u.silly = 'soot'; } if (n && by) c.onHelp?.('gift', by, n);
  const us = l.filter(u => !u.team && alive(u)); if (us.length) c.ev.push({ e: 'say', u: c.rng.pick(us).id, text: pick(c, T.boom) }); for (const p of t.tiles) if (at(c.map, p.x, p.y)?.o === 'crystal') breakProp(c, p.x, p.y, by);
}
