import type { UnitView, World } from '../render/world';
import type { Frame } from '../art/people';
import { dirTo } from '../../shared/grid';
import type { Pt } from '../../shared/types';
import { cfg } from './app';

interface Tw { t: number; d: number; f: (k: number) => void; ok: () => void; ui: boolean }
let list: Tw[] = [];
/** Extra speed when the client has fallen behind or the player holds the screen during the enemy turn. */
export const pace = { v: 1, stop: 0, /** a finger on the board while the enemies move */ hold: false, /** and slower, for the moment that ends a fight */ slow: 1 };
export const spd = () => (pace.stop > 0 ? 0 : cfg.speed * (pace.hold ? Math.max(2.6, pace.v) : pace.v) * pace.slow);
/** Freezes the scene for an instant so a blow lands with weight. */
export const freeze = (s: number) => { if (!cfg.calm && pace.v === 1 && !pace.hold && !document.hidden) pace.stop = Math.max(pace.stop, s / cfg.speed); };
export function tick(dt: number) { const k = dt * spd(); pace.stop = Math.max(0, pace.stop - dt); const l = list; list = []; for (const w of l) { w.t += w.ui ? dt : k; const q = Math.min(1, w.t / w.d); w.f(q); if (q < 1) list.push(w); else w.ok(); } }
export const tween = (d: number, f: (k: number) => void = () => {}, ui = false) => new Promise<void>(ok => { if (document.hidden) { f(1); ok(); } else list.push({ t: 0, d, f, ok, ui }); });
export const wait = (d: number) => tween(d);
const finish = () => { if (document.hidden) { const l = list; list = []; l.forEach(w => { w.f(1); w.ok(); }); } };
document.addEventListener('visibilitychange', finish);
export const ease = (k: number) => k * k * (3 - 2 * k), out = (k: number) => 1 - (1 - k) ** 3;

/** Walks tile by tile with little hops on height changes. A newer walk of the same unit takes over from wherever it is. */
export async function walk(w: World, id: string, path: Pt[], tps = 7, onStep?: (p: Pt) => void) {
  const v = w.units.get(id); if (!v || !path.length) return; const tk = ++v.token; v.sitting = false; let p = path;
  if (p.length > 1 && Math.abs(v.x - p[0].x) + Math.abs(v.y - p[0].y) < 1.05) p = p.slice(1);
  v.moving = true; v.hold = null;
  for (const q of p) {
    const x0 = v.x, y0 = v.y, h0 = v.h, h1 = w.heightAt(q.x, q.y), n = Math.hypot(q.x - x0, q.y - y0); if (n < 0.01) continue; if (Math.abs(q.x - x0) > 0.05 || Math.abs(q.y - y0) > 0.05) v.f = dirTo({ x: x0, y: y0 }, q); const dh = h1 - h0;
    await tween(n / tps * (Math.abs(dh) >= 1 ? 1.35 : 1), k => { if (v.token !== tk) return; v.x = x0 + (q.x - x0) * k; v.y = y0 + (q.y - y0) * k; const e = Math.abs(dh) < 0.5 ? k : dh > 0 ? Math.min(1, k * 1.6) : Math.max(0, k * 1.6 - 0.6); v.h = h0 + dh * e; v.lift = Math.abs(dh) >= 1 ? Math.sin(k * Math.PI) * 0.28 : Math.abs(Math.sin(k * Math.PI)) * 0.04; });
    if (v.token !== tk) return; onStep?.(q);
  }
  v.moving = false; v.lift = 0; v.t = 0;
}
export async function arc(w: World, v: UnitView, q: Pt, d = 0.42, up = 1.6) {
  const tk = ++v.token; const x0 = v.x, y0 = v.y, h0 = v.h, h1 = w.heightAt(q.x, q.y); v.moving = true;
  await tween(d, k => { if (v.token !== tk) return; v.x = x0 + (q.x - x0) * k; v.y = y0 + (q.y - y0) * k; v.h = h0 + (h1 - h0) * k; v.lift = Math.sin(k * Math.PI) * up; }); v.moving = false; v.lift = 0;
}
export async function slide(w: World, v: UnitView, q: Pt, d = 0.2) {
  const tk = ++v.token, x0 = v.x, y0 = v.y, h0 = v.h, h1 = w.heightAt(q.x, q.y); v.moving = false; await tween(d, k => { if (v.token !== tk) return; const e = out(k); v.x = x0 + (q.x - x0) * e; v.y = y0 + (q.y - y0) * e; v.h = h1 < h0 - 0.5 ? (k < 0.45 ? h0 : h0 + (h1 - h0) * ((k - 0.45) / 0.55) ** 2) : h0 + (h1 - h0) * e; });
}
export function pose(v: UnitView, f: Frame, s: number) { v.hold = f; const t = ++v.hits; void tween(s).then(() => { if (v.hits === t && v.hold === f) v.hold = null; }); }
/** A happy hop on the spot. */
export const hop = async (v: UnitView, n = 2, up = 0.34) => { for (let i = 0; i < n; i++) { const tk = v.token; await tween(0.28, k => { if (v.token === tk && !v.moving) v.lift = Math.sin(k * Math.PI) * up; }); } if (!v.moving) v.lift = 0; };
/** A quick step toward the target and back. */
export async function lunge(v: UnitView, q: Pt, amt = 0.38) {
  const dx = q.x - v.x, dy = q.y - v.y, n = Math.hypot(dx, dy) || 1, x0 = v.x, y0 = v.y, tk = v.token; const go = (k: number) => { if (v.token === tk) { v.x = x0 + (dx / n) * amt * k; v.y = y0 + (dy / n) * amt * k; } };
  await tween(0.09, k => go(-0.3 * k)); await tween(0.07, k => go(-0.3 + 1.3 * k)); void tween(0.2, k => go(1 - ease(k)));
}
