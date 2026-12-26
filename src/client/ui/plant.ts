import { detour } from '../../shared/mapgen';
import type { RoomNode } from '../../shared/types';

const ROW = 66, SIDE = 104;
export interface Spot { n: RoomNode; x: number; y: number; from?: string }
/** The rooms of an area as a tree: the way to the guardian goes up the middle, and every detour is a branch of the room it starts from. */
export function plant(rooms: RoomNode[]): { l: Spot[]; w: number; h: number } {
  const main = rooms.filter(n => !detour(n)), H = main.length * ROW + 34, at = new Map<string, Spot>(), full = new Map<string, number[]>(), out: Spot[] = [];
  main.forEach((n, i) => { const s = { n, x: 0, y: H - 42 - i * ROW, from: i ? main[i - 1].id : undefined }; at.set(n.id, s); out.push(s); });
  const taken: { s: number; y: number }[] = [];
  for (const n of rooms.filter(detour)) {
    const host = at.get(n.links[0]) || at.get(main.find(q => Math.abs(q.gx - n.gx) + Math.abs(q.gy - n.gy) === 1 && q.kind !== 'boss' && q.kind !== 'start')?.id || '') || out[1], used = full.get(host.n.id) || [];
    // the freer side of the trunk, and never on top of another branch
    const free = (s: number) => taken.filter(t => t.s === s).reduce((m, t) => Math.min(m, Math.abs(t.y - host.y)), 999), s = used.includes(1) ? -1 : used.includes(-1) ? 1 : free(-1) > free(1) ? -1 : free(1) > free(-1) ? 1 : n.id.charCodeAt(1) % 2 ? 1 : -1; let y = host.y - ROW * 0.42; while (taken.some(t => t.s === s && Math.abs(t.y - y) < 56)) y -= 8;
    full.set(host.n.id, [...used, s]); taken.push({ s, y }); out.push({ n, x: s * SIDE, y, from: host.n.id });
  }
  return { l: out, w: SIDE * 2 + 92, h: H };
}
