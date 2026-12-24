import type { GameMap, Prop, Pt, Tile, Unit } from './types';
export const DIRS: Pt[] = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
export const inside = (m: GameMap, x: number, y: number) => x >= 0 && y >= 0 && x < m.w && y < m.h;
export const at = (m: GameMap, x: number, y: number): Tile | undefined => (inside(m, x, y) ? m.tiles[y * m.w + x] : undefined);
export const dist = (a: Pt, b: Pt) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const key = (x: number, y: number) => y * 64 + x;
export const unkey = (k: number): Pt => ({ x: k % 64, y: Math.floor(k / 64) });
/** Props a unit can walk through. */
export const SOFT: Prop[] = ['bush', 'bloom', 'shroom', 'trap'];
/** Height in levels that a blocking prop adds to line of sight. */
export const SIGHT: Partial<Record<Prop, number>> = { tree: 4, pine: 4, glowtree: 4, pillar: 4, house: 6, statue: 3, arch: 4, rock: 1, crystal: 2, bigshroom: 3, tent: 3, shelf: 3, xmas: 5 };
export const BREAKABLE: Partial<Record<Prop, number>> = { crystal: 1, crate: 1, barrel: 1, rock: 2 };
export const FLAMMABLE: Prop[] = ['bush', 'tree', 'pine', 'glowtree', 'crate'];
export const walkable = (t?: Tile) => !!t && t.t !== 'void' && (!t.o || SOFT.includes(t.o));
/** The tiles around the light where a group is safe. */
export const haven = (m: GameMap, o: Pt): Pt[] => { const out: Pt[] = []; for (let y = o.y - 2; y <= o.y + 2; y++) for (let x = o.x - 2; x <= o.x + 2; x++) if (dist(o, { x, y }) <= 2 && walkable(at(m, x, y))) out.push({ x, y }); return out; };
export const dirTo = (a: Pt, b: Pt): number => {
  const dx = b.x - a.x, dy = b.y - a.y;
  return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 0 : 2) : dy >= 0 ? 1 : 3;
};
export const unitAt = (us: Unit[], x: number, y: number) => us.find(u => u.x === x && u.y === y);
export interface Node { x: number; y: number; cost: number; prev: number }
export interface MoveOpts { mov: number; jump: number; blocked?: (x: number, y: number) => boolean; avoid?: boolean }
export function flood(m: GameMap, from: Pt, o: MoveOpts): Map<number, Node> {
  const out = new Map<number, Node>();
  out.set(key(from.x, from.y), { x: from.x, y: from.y, cost: 0, prev: -1 });
  const open: Node[] = [out.get(key(from.x, from.y))!];
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].cost < open[bi].cost) bi = i;
    const c = open.splice(bi, 1)[0];
    const ct = at(m, c.x, c.y)!;
    if (out.get(key(c.x, c.y))!.cost < c.cost) continue;
    for (const d of DIRS) {
      const x = c.x + d.x, y = c.y + d.y, t = at(m, x, y);
      if (!walkable(t) || o.blocked?.(x, y)) continue;
      const dh = t!.h - ct.h;
      if (dh > o.jump || -dh > o.jump + 1) continue;
      const cost = c.cost + (t!.t === 'water' ? 2 : 1) + (o.avoid && (t!.s === 'fire' || t!.s === 'poison') ? 1.5 : 0);
      if (cost > o.mov) continue;
      const k = key(x, y), e = out.get(k);
      if (e && e.cost <= cost) continue;
      const n = { x, y, cost, prev: key(c.x, c.y) };
      out.set(k, n); open.push(n);
    }
  }
  return out;
}
export function pathOf(f: Map<number, Node>, x: number, y: number): Pt[] {
  const p: Pt[] = []; let n = f.get(key(x, y));
  while (n) { p.unshift({ x: n.x, y: n.y }); n = n.prev < 0 ? undefined : f.get(n.prev); }
  return p;
}
export function los(m: GameMap, a: Pt, b: Pt): boolean {
  if (dist(a, b) <= 1) return true;
  const ha = at(m, a.x, a.y)!.h + 1.6, hb = at(m, b.x, b.y)!.h + 1.2, n = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) * 2;
  for (let i = 1; i < n; i++) {
    const t = i / n, fx = a.x + (b.x - a.x) * t, fy = a.y + (b.y - a.y) * t;
    if (Math.abs(fx % 1 - 0.5) < 0.01 && Math.abs(fy % 1 - 0.5) < 0.01) continue; // exact corner: benefit of the doubt
    const x = Math.round(fx), y = Math.round(fy);
    if ((x === a.x && y === a.y) || (x === b.x && y === b.y)) continue;
    const c = at(m, x, y); if (!c) continue;
    if (c.h + (c.o ? SIGHT[c.o] ?? 0 : 0) > ha + (hb - ha) * t) return false;
  }
  return true;
}
