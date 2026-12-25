import { at, BREAKABLE, DIRS, dist, flood, key } from '../../shared/grid';
import { TOYS } from '../../shared/session';
import type { Pt } from '../../shared/types';
import { sfx } from '../audio';
import { toast } from '../ui/show';
import { busyMate, holdup } from '../ui/hud';
import { G, hero, run, unit } from './app';
/** Free movement between fights: touch something and your hero walks up to it and uses it. */
class ExploreCtl {
  private then: { at: Pt; f: () => void; t: number; near: number } | null = null; onOpen: (what: string) => void = () => {}; idle = 0;
  private me() { return hero(); }
  private flood() { const r = run()!, h = this.me()!; return flood(r.scene.map, h, { mov: 99, jump: 99, blocked: (x, y) => r.scene.npcs.some(n => n.x === x && n.y === y) }); }
  private go(p: Pt, f?: () => void, near = 0) { const h = this.me(); if (!h) return; const v = G.world.units.get(h.id); this.idle = 0; this.then = f ? { at: p, f, t: Date.now(), near } : null; if (h.x === p.x && h.y === p.y) return; G.send({ a: 'walk', u: h.id, x: p.x, y: p.y, from: v ? { x: Math.round(v.x), y: Math.round(v.y) } : undefined }); G.world.setOverlay('cursor', [p]); setTimeout(() => G.world.setOverlay('cursor', []), 500); }
  /** Closest reachable tile to `p`, at distance 1 if possible. */
  private beside(p: Pt, max = 2): Pt | null { const f = [...this.flood().values()], h = this.me()!; for (let d = 1; d <= max; d++) { const c = f.filter(n => dist(n, p) === d && !run()!.units.some(u => u !== h && u.kind === 'hero' && u.x === n.x && u.y === n.y)).sort((a, b) => a.cost - b.cost)[0]; if (c) return { x: c.x, y: c.y }; } return null; }
  approach(p: Pt, f: () => void, max = 2) { const b = this.beside(p, max); if (!b) { toast('There’s no way there'); return; } this.go(b, f); }
  /** By the fire, or wherever they are when there’s no way to it. */
  sit() { const m = run()!.scene.map, i = m.tiles.findIndex(t => t.o === 'fire'), p = { x: i % m.w, y: Math.floor(i / m.w) }; if (i < 0 || !this.me() || !this.beside(p)) this.onOpen('hearth'); else this.approach(p, () => this.onOpen('hearth')); }
  /** A fire that has already done everything it can do tonight still keeps people warm. */
  private spent = () => !run()!.floor?.rooms.find(n => n.id === run()!.room)?.lit;
  talk(id: string) { const n = run()!.scene.npcs.find(q => q.id === id); if (!n) return; this.approach(n, () => { G.send({ a: 'talk', npc: id }); if (n.role === 'shop' || n.role === 'smith') setTimeout(() => this.onOpen(n.role), 350); }, 3); }
  /** Something by the campfire that they put off. */
  owes = () => run()!.pending.some(p => p.kind === 'camp' && (p.player === G.you || G.solo));
  /** Where they were going when it turned out that somebody still had a choice to make. */ after = ''; since = 0;
  exit(to: string) {
    const e = run()!.scene.exits.find(q => q.to === to); if (!e) return; if (busyMate() && run()!.floor?.rooms.find(n => n.id === to)?.visited) { toast(holdup(), 'clock'); return; } // going back needs no agreement, but nobody is dragged out of a story
    if (to === 'depart' || to === 'refuge') { const l = run()!.pending; if (l.length) { this.after = to; this.since = Date.now(); } if (l.some(p => p.player === G.you || G.solo)) { this.onOpen('dare'); return; } } if (!this.flood().has(key(e.x, e.y))) { G.send({ a: 'exit', to }); return; } this.go(e, () => G.send({ a: 'exit', to }), 1); }
  tap(p: { x: number; y: number; unit?: string }) {
    const r = run(); if (!r || !this.me()) return; const n = r.scene.npcs.find(q => q.id === p.unit || (q.x === p.x && q.y === p.y)); if (n) { this.talk(n.id); return; }
    const u = unit(p.unit); if (u && u.kind === 'comp') { G.send({ a: 'talk', npc: 'comp:' + u.id }); return; }
    const e = r.scene.exits.find(q => q.x === p.x && q.y === p.y); if (e && r.scene.cleared) { this.exit(e.to); return; }
    const t = at(r.scene.map, p.x, p.y); if (!t || t.t === 'void') return; const o = t.o;
    if (o === 'chest' || (o && BREAKABLE[o] && o !== 'crystal') || (o === 'fire' && r.scene.kind === 'camp' && !this.owes() && !this.spent())) { this.approach(p, () => G.send({ a: 'use', x: p.x, y: p.y })); return; }
    if (o === 'hole') { this.approach(p, () => this.onOpen('fish')); return; } if (o === 'fire') { this.approach(p, () => this.onOpen(this.owes() ? 'dare' : 'hearth')); return; } if (o && TOYS.includes(o)) { this.approach(p, () => { G.send({ a: 'use', x: p.x, y: p.y }); if (o === 'well' && !r.wish?.[G.you]) this.onOpen('wish'); }); return; } if (o === 'anvil') { this.approach(p, () => this.onOpen('smith')); return; } if (o === 'stall') { this.approach(p, () => this.onOpen('shop')); return; }
    if (!this.flood().has(key(p.x, p.y))) { const b = this.beside(p, 3); if (b) this.go(b); return; } this.go(p); sfx('elige');
  }
  frame(dt: number) {
    const r = run(); if (!r || r.battle) { this.then = null; return; } const h = this.me(); if (!h) return; const v = G.world.units.get(h.id); if (!v) return; this.idle = v.moving ? 0 : this.idle + dt;
    if (this.then) { const t = this.then; if (Date.now() - t.t > 9000) this.then = null; else if (!v.moving && dist(h, t.at) <= t.near) { // an exit also counts from the tile next to it: the other hero may be standing on it
      this.then = null; t.f(); } }
    // around a fire, people sit down after a moment
    const cozy = r.scene.kind === 'refuge' || r.scene.kind === 'camp'; for (const u of r.units) { const q = G.world.units.get(u.id); if (!q) continue; if (q.moving || !cozy) { q.sitting = false; q.rest = 0; continue; } q.rest += dt; if (q.rest > 5 && !q.sitting) { const m = r.scene.map; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.abs(x) + Math.abs(y) <= 2 && at(m, u.x + x, u.y + y)?.o === 'fire') { q.sitting = true; q.f = Math.abs(x) >= Math.abs(y) ? (x > 0 ? 0 : 2) : y > 0 ? 1 : 3; } if (!q.sitting && u.kind === 'hero' && DIRS.some(d => at(m, u.x + d.x, u.y + d.y)?.o === 'bench')) q.sitting = true; } }
    if (v.moving) G.world.focusT.lerp(G.world.wx3(v.x, v.y, v.h), Math.min(1, dt * (G.world.el.clientWidth < 900 ? 3 : 0.8)));
  }
}
export const X = new ExploreCtl();
