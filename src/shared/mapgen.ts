import { at, DIRS, dist, flood, haven, inside, key, walkable } from './grid';
import { NAMES } from './content/places';
import { Rng } from './rng';
import type { Biome, Exit, Floor, GameMap, Prop, Pt, RoomKind, RoomNode, Scene, Terrain, Tile } from './types';

const DIRNAME = ['east', 'south', 'west', 'north'];
interface Theme { base: Terrain[]; high: Terrain; pit: 'water' | 'void'; props: { w: number; v: Prop }[]; soft: { w: number; v: Prop }[]; weather: GameMap['weather']; dark: number }
const THEMES: Record<string, Theme> = {
  bosque: { base: ['grass', 'grass', 'moss'], high: 'moss', pit: 'water', props: [{ w: 5, v: 'glowtree' }, { w: 3, v: 'tree' }, { w: 2, v: 'rock' }, { w: 2, v: 'bigshroom' }, { w: 1, v: 'barrel' }], soft: [{ w: 7, v: 'bush' }, { w: 2, v: 'bloom' }, { w: 2, v: 'shroom' }], weather: 'snow', dark: 0.6 },
  ruinas: { base: ['stone', 'sand', 'stone'], high: 'stone', pit: 'void', props: [{ w: 5, v: 'crystal' }, { w: 3, v: 'pillar' }, { w: 2, v: 'statue' }, { w: 2, v: 'crate' }, { w: 2, v: 'barrel' }], soft: [{ w: 2, v: 'bloom' }, { w: 1, v: 'bush' }], weather: 'motes', dark: 0.3 },
  grieta: { base: ['rift', 'ash', 'rift'], high: 'rift', pit: 'void', props: [{ w: 4, v: 'crystal' }, { w: 3, v: 'arch' }, { w: 2, v: 'rock' }, { w: 2, v: 'pillar' }, { w: 1, v: 'pine' }], soft: [{ w: 2, v: 'bloom' }, { w: 3, v: 'shroom' }], weather: 'ash', dark: 0.7 },
};
const BIOMES: Biome[] = ['bosque', 'ruinas', 'grieta'];

function noise(r: Rng, w: number, h: number, step: number): number[] {
  const gw = Math.ceil(w / step) + 2, gh = Math.ceil(h / step) + 2, g = Array.from({ length: gw * gh }, () => r.next()), o: number[] = [];
  const sm = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = x / step, fy = y / step, ix = Math.floor(fx), iy = Math.floor(fy), tx = sm(fx - ix), ty = sm(fy - iy);
    const a = g[iy * gw + ix], b = g[iy * gw + ix + 1], c = g[(iy + 1) * gw + ix], d = g[(iy + 1) * gw + ix + 1];
    o.push((a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty);
  }
  return o;
}
/** Can a slow, low-jumping unit reach every listed tile? */
export function connected(m: GameMap, from: Pt, to: Pt[], jump = 1): boolean {
  const f = flood(m, from, { mov: 999, jump });
  return to.every(p => f.has(key(p.x, p.y)));
}
function edgeSpot(w: number, h: number, d: number, r: Rng): Pt {
  const mx = r.int(Math.floor(w * 0.35), Math.floor(w * 0.65)), my = r.int(Math.floor(h * 0.35), Math.floor(h * 0.65));
  return [{ x: w - 1, y: my }, { x: mx, y: h - 1 }, { x: 0, y: my }, { x: mx, y: 0 }][d];
}
export interface GenOpts { area: number; kind: RoomKind; exits: { to: string; dir: number; label: string }[]; name: string; id: string; entry: number }
export function genRoom(seed: number, o: GenOpts): Scene {
  for (let i = 0; i < 80; i++) { const s = tryRoom(new Rng(seed + i * 7919), o, i > 50); if (s) return s; }
  return tryRoom(new Rng(seed), o, true, true)!;
}
function tryRoom(r: Rng, o: GenOpts, simple: boolean, flat = false): Scene | null {
  const th = THEMES[BIOMES[o.area]], small = ['camp', 'treasure', 'event', 'start'].includes(o.kind);
  const base = o.kind === 'boss' && th.base.includes('sand') ? th.base.map((): Terrain => 'stone') : th.base; // where so much depends on the color of a tile, the floor keeps out of it
  const w = o.kind === 'boss' ? 14 : small ? r.int(9, 10) : r.int(11, 13), h = o.kind === 'boss' ? 14 : small ? r.int(9, 10) : r.int(10, 12);
  const n1 = noise(r, w, h, 4), n2 = noise(r, w, h, 2.3), tiles: Tile[] = [];
  const amp = flat ? 0 : simple ? 2 : o.kind === 'boss' ? 2.4 : small ? 2.2 : r.pick([3.4, 4.4, 5]);
  for (let i = 0; i < w * h; i++) { const hh = Math.max(1, Math.round(1 + (n1[i] * 0.75 + n2[i] * 0.25 - 0.22) * amp)); tiles.push({ h: hh, t: n2[i] > 0.62 ? base[2] : n1[i] > 0.7 ? th.high : base[Math.floor(n2[i] * 1.9)] }); }
  const m: GameMap = { w, h, tiles, biome: BIOMES[o.area], dark: th.dark, weather: th.weather };
  const T = (x: number, y: number) => at(m, x, y)!;
  const exits: Exit[] = o.exits.map(e => ({ ...e, ...edgeSpot(w, h, e.dir, r) }));
  const entry = exits.find(e => e.dir === o.entry) || (o.entry >= 0 ? { ...edgeSpot(w, h, o.entry, r) } : { x: Math.floor(w / 2), y: h - 2 });
  // terrain feature
  if (!flat) {
    const feat = small ? r.pick(['pond', 'none', 'cliff']) : o.kind === 'boss' ? 'ring' : r.pick(['river', 'river', 'pond', 'cliff', 'chasm', 'terraces']);
    const pit = (x: number, y: number) => { const t = T(x, y); t.t = th.pit; t.h = th.pit === 'water' ? Math.max(0, Math.min(1, t.h - 1)) : t.h; t.o = undefined; };
    if (feat === 'river' || feat === 'chasm') {
      const vert = r.chance(0.5), L = vert ? h : w; let c = Math.floor((vert ? w : h) / 2) + r.int(-1, 1); const wide = feat === 'chasm' ? 2 : r.int(1, 2); const cs: number[] = [];
      for (let i = 0; i < L; i++) { cs.push(c); for (let k = 0; k < wide; k++) vert ? pit(Math.min(w - 2, c + k), i) : pit(i, Math.min(h - 2, c + k)); if (r.chance(0.35)) c = Math.max(2, Math.min((vert ? w : h) - 4, c + r.pick([-1, 1]))); }
      const nb = L > 11 ? 2 : r.int(1, 2);
      for (let b = 0; b < nb; b++) { const i = Math.floor((b + 0.5 + (r.next() - 0.5) * 0.4) * L / nb); const lo = vert ? T(Math.max(0, cs[i] - 1), i) : T(i, Math.max(0, cs[i] - 1)); for (let k = -1; k <= wide; k++) { const x = vert ? cs[i] + k : i, y = vert ? i : cs[i] + k; if (!inside(m, x, y)) continue; const t = T(x, y); if (t.t === th.pit || k >= 0 && k < wide) { t.t = 'bridge'; } t.h = Math.max(1, lo.h); t.o = undefined; } }
    }
    if (feat === 'pond') { const cx = r.int(3, w - 4), cy = r.int(3, h - 4), rad = 1.3 + r.next() * 1.2; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.hypot(x - cx, y - cy) < rad) pit(x, y); }
    if (feat === 'cliff') { const vert = r.chance(0.5), c = r.int(4, (vert ? w : h) - 4), s = r.chance(0.5) ? 1 : -1, ramp = r.int(1, (vert ? h : w) - 2); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (vert ? x : y) - c, a = vert ? y : x; if (k * s > 0) T(x, y).h += 2; else if (Math.abs(a - ramp) <= 1 && k * s === 0) T(x, y).h += 1; } }
    if (feat === 'terraces') for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) T(x, y).h = Math.min(5, 1 + Math.floor((x + y) / 5));
    if (feat === 'ring') { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = Math.hypot(x - (w - 1) / 2, y - (h - 1) / 2); if (d > 7.6) { if (o.area > 0) pit(x, y); else { T(x, y).h = 3; } } else if (d < 5) T(x, y).h = 1 + (d < 1.8 && o.area === 2 ? 1 : 0); } if (o.area === 0) for (let i = 0; i < 2; i++) { const cx = r.int(3, w - 4), cy = r.int(3, h - 4); for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) if (r.chance(0.7)) { T(x, y).t = 'water'; T(x, y).h = 1; } } }
    // eroded corners over the void give floating silhouettes
    if (th.pit === 'void') for (const [cx, cy] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]]) { const k = r.int(1, 3); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.abs(x - cx) + Math.abs(y - cy) < k) pit(x, y); }
  }
  // clear the way at exits and entry
  const open: Pt[] = [...exits, entry];
  for (const e of open) { const base = T(e.x, e.y); if (base.t === 'void' || base.t === 'water') base.t = th.base[0]; base.o = undefined; base.h = Math.max(1, Math.min(4, base.h)); for (const d of DIRS) { const t = at(m, e.x + d.x, e.y + d.y); if (t && t.t !== 'bridge') { t.h = Math.max(base.h - 1, Math.min(base.h + 1, t.h)); if (t.t === 'void' || t.t === 'water') t.t = th.base[0]; } } }
  // soften unreachable steps
  for (let k = 0; k < 6; k++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = T(x, y); if (t.t === 'void') continue; const ns = DIRS.map(d => at(m, x + d.x, y + d.y)).filter(q => q && q.t !== 'void') as Tile[]; if (ns.length && ns.every(q => Math.abs(q.h - t.h) > 1)) t.h += t.h < ns[0].h ? 1 : -1; if (t.h < 0) t.h = 0; }
  // props
  const center = { x: Math.floor(w / 2), y: Math.floor(h / 2) }, near = (p: Pt, n: number) => open.some(e => dist(e, p) <= n);
  const count = Math.floor(w * h * (small ? 0.12 : o.kind === 'boss' ? 0.07 : 0.13));
  for (let i = 0; i < count * 3 && !flat; i++) {
    const p = { x: r.int(0, w - 1), y: r.int(0, h - 1) }, t = T(p.x, p.y), border = p.x === 0 || p.y === 0 || p.x === w - 1 || p.y === h - 1;
    if (t.o || t.t === 'void' || t.t === 'water' || t.t === 'bridge' || near(p, 1) || (small && dist(p, center) <= 1)) continue;
    if (i < count) { if (!border && r.chance(0.35)) continue; t.o = r.weighted(th.props); if (o.kind === 'boss' && !border && t.o !== 'crystal') t.o = undefined; if (t.o === 'crystal' && o.kind !== 'boss' && r.chance(0.2)) t.t = 'crystal'; }
    else if (r.chance(0.55)) { t.o = r.weighted(th.soft); }
  }
  // room centrepiece
  const put = (o2: Prop, p: Pt) => { const t = T(p.x, p.y); if (t.t === 'void' || t.t === 'water') t.t = th.base[0]; t.o = o2; for (const d of DIRS) { const q = at(m, p.x + d.x, p.y + d.y); if (q) { if (q.t === 'void' || q.t === 'water') q.t = th.base[0]; q.h = t.h; if (q.o && !['bush', 'bloom'].includes(q.o)) q.o = undefined; } } };
  if (o.kind === 'camp') { put('fire', center); const b = at(m, center.x - 1, center.y); if (b) b.o = 'bench'; }
  if (o.kind === 'treasure') put('chest', center);
  // somebody has been decorating the quiet rooms
  const deco = (o2: Prop, ...l: number[][]) => { for (const [dx, dy] of l) { const p = { x: center.x + dx, y: center.y + dy }, t = at(m, p.x, p.y); if (t && t.t !== 'void' && t.t !== 'water' && t.t !== 'bridge' && !['chest', 'fire', 'bench', 'xmas'].includes(t.o || '') && !near(p, 1) && Math.abs(t.h - T(center.x, center.y).h) <= 1) { t.o = o2; return; } } };
  if (o.kind === 'camp') for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) { const t = at(m, center.x + dx, center.y + dy); if (t?.o && TALL.includes(t.o)) delete t.o; } // nothing between them and the fire
  if (o.kind === 'camp') { deco('xmas', [1, -1], [-1, -1], [1, -2], [-2, 0], [0, -2]); deco('gifts', [2, -1], [-2, -1], [0, -2], [-1, 1]); } else if (['event', 'treasure', 'start'].includes(o.kind) && r.chance(0.45)) deco(o.area === 0 ? r.pick(['snowman', 'gifts'] as Prop[]) : 'gifts', [r.pick([-2, 2]), -1], [0, -2], [-2, 1]);
  if (o.kind === 'fight' && r.chance(0.3) || o.kind === 'elite') { for (let i = 0; i < 40; i++) { const p = { x: r.int(1, w - 2), y: r.int(1, h - 2) }, t = T(p.x, p.y); if (!t.o && t.t !== 'void' && t.t !== 'water' && t.t !== 'bridge' && !near(p, 3)) { t.o = 'chest'; break; } } }
  // validation: everything important reachable by the least agile unit
  const must: Pt[] = [...exits]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = T(x, y); if (t.o && ['chest', 'fire'].includes(t.o)) { if (!DIRS.some(d => { const q = at(m, x + d.x, y + d.y); return walkable(q) && Math.abs(q!.h - t.h) <= 2; })) return null; must.push(...DIRS.map(d => ({ x: x + d.x, y: y + d.y })).filter(p => walkable(at(m, p.x, p.y))).slice(0, 1)); } }
  if (!connected(m, entry, must)) return null;
  const f = flood(m, entry, { mov: 999, jump: 1 }); let land = 0; for (const t of tiles) if (walkable(t)) land++;
  if (f.size < land * 0.72 || f.size < (small ? 30 : 55)) return null;
  const near_ = [...flood(m, entry, { mov: 5, jump: 2 }).values()].filter(p => { const t = T(p.x, p.y); return t.t !== 'water' && t.t !== 'bridge' && !t.o && f.has(key(p.x, p.y)); }).sort((a, b) => a.cost - b.cost).map(p => ({ x: p.x, y: p.y })), first: Pt[] = []; for (const p of near_) if (first.length < 4 && first.every(q => dist(q, p) > 1 && !(p.x - q.x === p.y - q.y))) first.push(p); // never touching, nor one right behind the other from where the camera looks
  const starts = [...first, ...near_.filter(p => !first.includes(p))].slice(0, 8); if (starts.length < 5) return null;
  if (['fight', 'elite', 'boss'].includes(o.kind)) for (const p of starts.slice(0, 4)) for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) { const t = at(m, p.x + dx, p.y + dy); if (t?.o && Math.abs(dx - dy) < 2 && (TALL.includes(t.o) || (t.o === 'bush' && dx + dy < 3))) delete t.o; } // nobody starts a fight behind a tree
  return { id: o.id, map: m, exits, npcs: [], name: o.name, kind: o.kind, cleared: false, starts };
}
/** Spawn tiles for enemies: reachable, away from the entry. */
export function enemySpots(s: Scene, r: Rng, n: number, minD = 5, near = 1): Pt[] {
  const f = flood(s.map, s.starts[0], { mov: 999, jump: 1 });
  let c = [...f.values()].filter(p => { const t = at(s.map, p.x, p.y)!; return !t.o && t.t !== 'water' && !s.starts.some(q => dist(q, p) < minD); });
  if (c.length < n + 2) c = [...f.values()].filter(p => { const t = at(s.map, p.x, p.y)!; return !t.o && !s.starts.some(q => dist(q, p) < 3); });
  if (near < 1) { const d = (p: Pt) => Math.min(...s.starts.slice(0, 4).map(q => dist(p, q))); c = [...c].sort((a, b) => d(a) - d(b)).slice(0, Math.max(n * 2 + 3, Math.ceil(c.length * near))); } // the closer half, so that nobody spends the first turn only walking
  const out: Pt[] = [];
  for (const p of r.shuffle(c)) { if (out.length >= n) break; if (out.every(q => dist(p, q) >= 2)) out.push({ x: p.x, y: p.y }); }
  for (const p of r.shuffle(c)) { if (out.length >= n) break; if (!out.some(q => q.x === p.x && q.y === p.y)) out.push({ x: p.x, y: p.y }); }
  return out;
}

/** Where everybody has to get to when the point is to get across: the far side, somewhere with room for all of them around it. */
export function farSide(s: Scene, r: Rng): Pt | null {
  const f = flood(s.map, s.starts[0], { mov: 999, jump: 1 }), all = [...f.values()].filter(p => !at(s.map, p.x, p.y)!.o && at(s.map, p.x, p.y)!.t !== 'water' && haven(s.map, p).filter(q => f.has(key(q.x, q.y))).length >= 8).sort((a, b) => b.cost - a.cost), l = all.filter(p => p.cost >= 9 && p.cost >= all[0].cost * 0.8);
  if (!l.length) return null; const p = r.pick(l); return { x: p.x, y: p.y };
}
/** Spawn tiles a short walk from the party, for a fight that starts at once. */
export function closeSpots(s: Scene, r: Rng, n: number): Pt[] {
  const c = enemySpots(s, r, 40, 3), d = (p: Pt) => Math.min(...s.starts.slice(0, 4).map(q => dist(p, q))), out: Pt[] = [];
  for (const p of [...c].sort((a, b) => Math.abs(d(a) - 4.5) - Math.abs(d(b) - 4.5))) if (out.length < n && out.every(q => dist(p, q) >= 2)) out.push(p);
  return out.length >= n ? out : c.slice(0, n);
}
/** Main paths. The veteran is always on the way: its loot decides whether the guardian is beatable. A new group meets the last one: two ordinary fights before anything tough. */
const PATHS: RoomKind[][] = [['start', 'fight', 'event', 'elite', 'camp', 'fight', 'boss'], ['start', 'event', 'fight', 'camp', 'elite', 'fight', 'boss'], ['start', 'fight', 'camp', 'fight', 'event', 'elite', 'boss'], ['start', 'fight', 'elite', 'camp', 'event', 'fight', 'boss'], ['start', 'fight', 'event', 'fight', 'elite', 'camp', 'boss']];
/** Past the end of the road an hour is shorter. */
const HOURS: RoomKind[][] = [['start', 'fight', 'elite', 'camp', 'boss'], ['start', 'event', 'fight', 'elite', 'boss'], ['start', 'fight', 'camp', 'elite', 'boss']], ASIDE: RoomKind[][] = [['treasure', 'event'], ['fight', 'treasure'], ['event', 'treasure']];
/** Rooms are numbered along the main path first, so everything after that is a detour. */
export const detour = (n: RoomNode) => +n.id.slice(1) >= PATHS[0].length;
/** Side rooms, in the order they look for a place. */
const SIDES: RoomKind[][] = [['fight', 'treasure', 'event'], ['elite', 'treasure', 'event'], ['fight', 'treasure', 'event', 'event'], ['fight', 'fight', 'treasure']];
/** Floor layout: a main path on a grid with optional side rooms. */
export function genFloor(seed: number, area: number, familiar = true, hour = false, /** what the road they chose changes on the way to the guardian: the last room of one kind becomes another */ bend?: [RoomKind, RoomKind]): Floor {
  const r = new Rng(seed), main = [...(hour ? r.pick(HOURS) : familiar ? r.pick(PATHS) : PATHS[4])], sides = hour ? r.pick(ASIDE) : familiar ? r.pick(SIDES) : SIDES[0];
  if (bend) { const i = main.lastIndexOf(bend[0]); if (i > 0) main[i] = bend[1]; }
  for (let tries = 0; ; tries++) {
    const pos: Pt[] = [{ x: 0, y: 0 }], used = new Set(['0,0']); let ok = true, last = -1;
    for (let i = 1; i < main.length; i++) {
      const opts = r.shuffle([0, 1, 3]).filter(d => d !== (last + 2) % 4).map(d => ({ d, x: pos[i - 1].x + DIRS[d].x, y: pos[i - 1].y + DIRS[d].y })).filter(p => !used.has(p.x + ',' + p.y) && Math.abs(p.y) <= 1);
      if (!opts.length) { ok = false; break; } const p = opts[0]; last = p.d; pos.push({ x: p.x, y: p.y }); used.add(p.x + ',' + p.y);
    }
    if (!ok && tries < 200) continue;
    const rooms: RoomNode[] = main.map((kind, i) => ({ id: 'r' + i, gx: pos[i].x, gy: pos[i].y, kind, links: [], visited: false, cleared: false, seen: false }));
    for (let i = 1; i < rooms.length; i++) { rooms[i].links.push(rooms[i - 1].id); rooms[i - 1].links.push(rooms[i].id); }
    let n = PATHS[0].length;
    for (const kind of sides) {
      const hosts = r.shuffle(rooms.filter(q => !['boss', 'start', 'treasure'].includes(q.kind) && (kind !== 'treasure' || q.kind === 'elite' || true)));
      for (const hst of kind === 'treasure' ? [...hosts].sort((a, b) => (b.kind === 'elite' ? 1 : 0) - (a.kind === 'elite' ? 1 : 0)) : hosts) {
        const d = r.shuffle([0, 1, 2, 3]).find(q => !used.has(`${hst.gx + DIRS[q].x},${hst.gy + DIRS[q].y}`)); if (d === undefined) continue;
        const nd: RoomNode = { id: 'r' + n++, gx: hst.gx + DIRS[d].x, gy: hst.gy + DIRS[d].y, kind, links: [hst.id], visited: false, cleared: false, seen: false };
        hst.links.push(nd.id); used.add(`${nd.gx},${nd.gy}`); rooms.push(nd); break;
      }
    }
    return { area, rooms };
  }
}
export function buildRoom(seed: number, fl: Floor, node: RoomNode, from: string | null): Scene {
  const kindIdx = fl.rooms.filter(q => q.kind === node.kind).indexOf(node), ns = NAMES[fl.area][node.kind] || ['Room'];
  const exits = node.links.map(id => { const q = fl.rooms.find(z => z.id === id)!; const d = DIRS.findIndex(v => v.x === q.gx - node.gx && v.y === q.gy - node.gy); return { to: id, dir: d, label: DIRNAME[d] }; });
  const e = from ? exits.find(q => q.to === from) : undefined, back = exits[0];
  const ent = e ? e.dir : node.kind === 'start' ? (back ? (back.dir + 2) % 4 : 2) : back.dir;
  return genRoom((seed ^ (parseInt(node.id.slice(1)) + 1) * 0x9e3779b1) >>> 0, { area: fl.area, kind: node.kind, exits, name: ns[(kindIdx + (seed % 97)) % ns.length], id: node.id, entry: ent });
}

// ───────────── hand-made maps ─────────────
/** Legend: digits = height; the second grid holds props. */
export function parseMap(biome: Biome, hs: string[], ts: string[], ps: string[], tm: Record<string, Terrain>, pm: Record<string, Prop>, extra: Partial<GameMap>): GameMap {
  const h = hs.length, w = hs[0].length, tiles: Tile[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t: Tile = { h: parseInt(hs[y][x], 36), t: tm[ts[y][x]] }; const o = pm[ps[y][x]]; if (o) t.o = o; tiles.push(t); }
  return { w, h, tiles, biome, ...extra };
}
export const TM: Record<string, Terrain> = { s: 'snow', d: 'dirt', p: 'stone', w: 'wood', i: 'ice', '~': 'water', g: 'grass', m: 'moss', b: 'bridge', c: 'carpet', '.': 'void', a: 'sand' };
const TALL: Prop[] = ['pine', 'glowtree', 'bigshroom', 'pillar', 'arch', 'house'];
export const PM: Record<string, Prop> = { X: 'xmas', P: 'pine', H: 'house', F: 'fire', B: 'bench', S: 'stall', L: 'lantern', b: 'barrel', c: 'crate', W: 'well', N: 'snowman', A: 'anvil', T: 'table', G: 'gifts', f: 'fence', t: 'tent', g: 'glowtree', M: 'bigshroom', s: 'shelf', Z: 'bed', K: 'cart', u: 'bush', o: 'bloom', p: 'pillar', q: 'crystal', a: 'arch', r: 'hole' };
export { refugeScene } from './content/places';
