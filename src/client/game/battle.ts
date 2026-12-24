import { alive, area, blinkSpot, canStop, Ctx, dashPath, Forecast, forecast, healAmount, inRange, maxHp, maxMp, moveRange, skillOf, stats, targetsOf, validAct, weapon } from '../../shared/combat';
import { ITEMS, STATUS } from '../../shared/content';
import { at, BREAKABLE, DIRS, dirTo, dist, key, los, Node, pathOf } from '../../shared/grid';
import type { Item, Pt, SkillDef, Unit } from '../../shared/types';
import { sfx } from '../audio';
import { toast } from '../ui/show';
import { G, mine, run, unit } from './app';
import { setTargets } from './tags';

export interface Row { u: Unit; f?: Forecast; heal?: number; text?: string }
export interface Aim { kind: 'skill' | 'item' | 'use'; skill?: SkillDef; item?: Item; x: number; y: number; stand: Pt; stands: Pt[]; rows: Row[]; cells: Pt[]; label: string }
const THINGS: Record<string, string> = { crystal: 'crystal', crate: 'crate', barrel: 'barrel', rock: 'rock' };
const same = (a: Pt, b: Pt) => a.x === b.x && a.y === b.y;

/** Everything a player can plan during a fight. The numbers come from the same code the server runs. */
class BattleCtl {
  sel: string | null = null; mode = ''; item: Item | null = null; aim: Aim | null = null; going: Pt | null = null; look: string | null = null; danger = false;
  reach = new Map<number, Node>(); targets: Pt[] = []; onChange: () => void = () => {}; private turn = ''; private acted: string | null = null;
  get b() { return run()?.battle || null; }
  get me() { return unit(this.sel); }
  ready = false;
  /** May the player give orders right now? */
  get open() { return !!this.b && this.b.phase === 0 && !G.waiting && this.ready; }
  ctx(): Ctx { const r = run()!; return { map: r.scene.map, units: r.units, battle: r.battle, rng: null as any, ev: [] }; }
  private ghost(u: Unit, p: Pt): { c: Ctx; g: Unit } { const g: Unit = { ...u, x: p.x, y: p.y, moved: u.moved || !same(u, p), flags: { ...u.flags } }, c = this.ctx(); c.units = c.units.map(q => (q === u ? g : q)); return { c, g }; }
  todo() { return (run()?.units || []).filter(u => mine(u) && alive(u) && !u.acted); }

  // ───────── selection ─────────
  select(id: string | null, center = true) { this.sel = id; this.mode = ''; this.item = null; this.aim = null; this.going = null; this.look = null; const u = this.me; if (u && this.b) { this.reach = this.moves(u); this.targets = this.findTargets(u, 'attack'); if (center) this.see(u); } else { this.reach = new Map(); this.targets = []; } this.draw(); }
  private see(p: Pt) { const w = G.world, q = w.screen(w.wx3(p.x, p.y)), W = w.el.clientWidth, H = w.el.clientHeight; if (q.x < W * 0.1 || q.x > W * 0.9 || q.y < H * 0.14 || q.y > H * 0.67) w.lookAt(p.x, p.y); }
  private moves(u: Unit) { if (u.moved || u.acted) return new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, prev: -1 }]]); return moveRange(this.ctx(), u); }
  private stops(u: Unit): Node[] { const c = this.ctx(); return [...this.reach.values()].filter(n => canStop(c, u, n.x, n.y)); }
  next(back = false) { const l = this.todo(); if (!l.length) return; const i = l.findIndex(u => u.id === this.sel); this.select(l[(i + (back ? -1 : 1) + l.length) % l.length].id); sfx('elige'); }
  setMode(m: string, item: Item | null = null) {
    const u = this.me; if (!u || !this.open) return; if (this.mode === m && (!item || item.uid === this.item?.uid) && m !== 'item') { if (this.aim) { this.confirm(); return; } this.cancel(); return; }
    this.aim = null; this.going = null; this.mode = m; this.item = item; sfx('elige'); if (m === 'face' || m === 'bolsa') { this.targets = []; this.draw(); return; }
    this.targets = this.findTargets(u, m); const sk = m === 'item' ? null : skillOf(u, m); if (sk && sk.shape.startsWith('self')) { this.plan({ x: u.x, y: u.y }); return; } if (!this.targets.length) toast('Nobody in reach from here', 'aim'); this.draw();
  }
  /** Steps back once. Returns false when there was nothing to undo. */
  cancel(): boolean { if (this.aim || this.going) { this.aim = null; this.going = null; const s = this.me && this.mode && this.mode !== 'attack' ? skillOf(this.me, this.mode) : null; if (s?.shape.startsWith('self')) return this.cancel(); this.draw(); return true; } if (this.mode) { this.mode = ''; this.item = null; const u = this.me; this.targets = u ? this.findTargets(u, 'attack') : []; this.draw(); return true; } if (this.look) { this.look = null; this.draw(); return true; } const u = this.me; if (u?.prev && !u.acted) { this.undo(); return true; } if (this.sel) { this.select(null); return true; } return false; }

  // ───────── options ─────────
  private itemOk(c: Ctx, u: Unit, from: Pt, it: Item, p: Pt): boolean { const d = ITEMS[it.id].use!, n = dist(from, p), t = c.units.find(o => o.x === p.x && o.y === p.y); if (d.throwDmg) return n >= 1 && n <= 4 && los(c.map, from, p) && (!!(t && t.team !== u.team && alive(t)) || !!BREAKABLE[at(c.map, p.x, p.y)?.o as 'crate']); if (n > 1 || !t || t.team !== u.team) return false; if (d.revive) return t.down; if (t.down) return false; return !d.heal || !!d.mp || !!d.cure || t.hp < maxHp(t); }
  /** Tiles worth touching for this order, from any place the unit can still walk to. */
  findTargets(u: Unit, m: string): Pt[] {
    const out = new Map<number, Pt>(), r = run()!; if (u.acted) return [];
    const sk = m === 'item' ? null : skillOf(u, m); if (sk && u.mp < sk.mp) return []; const here = { x: u.x, y: u.y }, tileT = sk?.target === 'tile', stops = tileT ? [{ ...here }] : this.stops(u); const cand: Pt[] = [];
    if (tileT) for (let y = 0; y < r.scene.map.h; y++) for (let x = 0; x < r.scene.map.w; x++) cand.push({ x, y }); else { r.units.forEach(q => cand.push({ x: q.x, y: q.y })); r.scene.map.tiles.forEach((t, i) => { if (t.o && BREAKABLE[t.o] && (m === 'attack' || this.item)) cand.push({ x: i % r.scene.map.w, y: Math.floor(i / r.scene.map.w) }); }); }
    for (const s of stops) { const { c, g } = this.ghost(u, s); if (u.id === g.id) for (const p of cand) { const q = same(p, here) ? s : p; const k = key(p.x, p.y); if (out.has(k)) continue; if (this.item ? this.itemOk(c, g, s, this.item, q) : !validAct(c, g, m, q.x, q.y) && (!tileT || true)) out.set(k, p); } }
    return [...out.values()].sort((a, b) => +!unitOn(a) - +!unitOn(b));
  }
  private standsFor(u: Unit, p: Pt): Pt[] { const m = this.mode || 'attack', here = same(p, u); return this.stops(u).filter(s => { const { c, g } = this.ghost(u, s), q = here ? s : p; return this.item ? this.itemOk(c, g, s, this.item, q) : !validAct(c, g, m, q.x, q.y); }).map(s => ({ x: s.x, y: s.y })); }
  rowsFor(u: Unit, sk: SkillDef, s: Pt, p: Pt): { rows: Row[]; cells: Pt[] } {
    const { c, g } = this.ghost(u, s); if (!same(s, p)) g.f = dirTo(s, p); if (sk.special === 'dash') { const d = dashPath(c, g, g, p); if (d) { g.x = d[d.length - 1].x; g.y = d[d.length - 1].y; } } if (sk.special === 'blink') { const d = blinkSpot(c, g, p); if (d) { g.x = d.x; g.y = d.y; g.f = dirTo(g, p); } }
    const ts = targetsOf(c, g, sk, g, p), cells = area(c, sk, g, p); if (sk.special === 'leap') { g.x = p.x; g.y = p.y; }
    const rows = ts.map((t): Row => { if (sk.kind === 'attack') return { u: t, f: forecast(c, g, t, sk, g) }; if (sk.heal) return { u: t, heal: Math.min(maxHp(t) - t.hp, healAmount(c, g, sk)) }; if (sk.special === 'rewind') return { u: t, heal: Math.round((maxHp(t) - t.hp) / 2 * stats(g, c).heal) }; return { u: t, text: sk.special === 'again' ? 'Acts again' : sk.status ? STATUS[sk.status].name : sk.name }; }); return { rows, cells };
  }
  private score(u: Unit, sk: SkillDef, s: Pt, p: Pt): number {
    const r = run()!, { rows } = this.rowsFor(u, sk, s, p), t = at(r.scene.map, s.x, s.y)!; let v = -(this.reach.get(key(s.x, s.y))?.cost || 0) * 0.06; if (t.s === 'fire') v -= 6; if (t.s === 'poison' || t.o === 'shroom') v -= 3; if (t.o === 'bush') v += 0.6; if (r.battle!.tele.some(q => q.tiles.some(z => same(z, s)))) v -= 5;
    for (const w of rows) if (w.f) { const f = w.f, e = Math.min(w.u.hp, f.dmg * f.hits + (f.pincer?.dmg || 0)) * Math.min(1, f.hit / 100) * (1 + f.crit / 200), k = w.u.team === u.team ? -1.4 : 1; v += e * k + (f.lethal && k > 0 ? 6 * f.hit / 100 : 0); if (f.counter) v -= f.counter.dmg * f.counter.hit / 100 * 0.8; } return v;
  }
  // ───────── plans ─────────
  plan(p: Pt, keep?: Pt): boolean {
    const u = this.me; if (!u) return false; const stands = this.standsFor(u, p); if (!stands.length) return false; const here = same(p, u), sk = this.item ? null : skillOf(u, this.mode || 'attack')!;
    let s = keep && stands.find(q => same(q, keep)); if (!s) s = sk && sk.kind === 'attack' ? stands.map(q => ({ q, v: this.score(u, sk, q, here ? q : p) })).sort((a, b) => b.v - a.v)[0].q : stands.find(q => same(q, u)) || [...stands].sort((a, b) => (this.reach.get(key(a.x, a.y))?.cost || 0) - (this.reach.get(key(b.x, b.y))?.cost || 0))[0];
    const q = here ? s : p; let rows: Row[] = [], cells: Pt[] = [q]; if (sk) ({ rows, cells } = this.rowsFor(u, sk, s, q)); else { const d = ITEMS[this.item!.id].use!, t = unitOn(q), k = u.passives.includes('alforja') ? 1.5 : 1; if (t) rows = [{ u: t, heal: d.heal ? Math.min(maxHp(t) - t.hp, Math.round(d.heal * k)) : undefined, text: d.revive ? 'Gets up with half health' : d.throwDmg ? `${Math.round(d.throwDmg * k)} damage` : d.mp ? `+${Math.min(maxMp(t) - t.mp, Math.round(d.mp * k))} mana` : d.cure ? 'Removes bad effects' : undefined }]; else if (here) rows = [{ u, heal: d.heal ? Math.min(maxHp(u) - u.hp, Math.round(d.heal * k)) : undefined, text: d.mp ? `+${Math.min(maxMp(u) - u.mp, Math.round(d.mp * k))} mana` : undefined }]; }
    this.aim = { kind: this.item ? 'item' : 'skill', skill: sk || undefined, item: this.item || undefined, x: q.x, y: q.y, stand: s, stands, rows, cells, label: this.item ? ITEMS[this.item.id].name : !rows.length && sk!.id === 'attack' ? `Break the ${THINGS[at(run()!.scene.map, q.x, q.y)?.o || ''] || 'obstacle'}` : sk!.name }; this.going = null; sfx('elige'); this.draw(); return true;
  }
  /** Seals, chests and fallen friends. */
  usable(p: Pt): string | null { const r = run()!, t = at(r.scene.map, p.x, p.y), d = r.units.find(q => q.team === 0 && q.down && same(q, p)); return d ? `Help ${d.name} up` : t?.o === 'seal' ? 'Close the seal' : t?.o === 'chest' ? 'Open the chest' : null; }
  planUse(p: Pt): boolean { const u = this.me, l = this.usable(p); if (!u || !l || u.acted) return false; const st = this.stops(u).filter(s => dist(s, p) === 1); if (!st.length) return false; const s = st.find(q => same(q, u)) || st.sort((a, b) => a.cost - b.cost)[0]; this.aim = { kind: 'use', x: p.x, y: p.y, stand: { x: s.x, y: s.y }, stands: st.map(q => ({ x: q.x, y: q.y })), rows: [], cells: [p], label: l }; this.going = null; sfx('elige'); this.draw(); return true; }
  confirm() {
    const a = this.aim, u = this.me; if (!u || !this.open) return; if (!a) { if (this.going) this.move(this.going); return; }
    if (!same(a.stand, u)) G.send({ a: 'move', u: u.id, x: a.stand.x, y: a.stand.y });
    if (a.kind === 'use') G.send({ a: 'interact', u: u.id, x: a.x, y: a.y }); else if (a.kind === 'item') G.send({ a: 'item', u: u.id, uid: a.item!.uid, x: a.x, y: a.y }); else G.send({ a: 'act', u: u.id, skill: a.skill!.id, x: a.x, y: a.y });
    this.acted = u.id; this.lock(); this.aim = null; this.going = null; this.mode = ''; this.item = null; this.targets = []; sfx('confirma'); this.draw();
  }
  private lock() { const t = (G.waiting = Date.now()); setTimeout(() => { if (G.waiting === t) { G.waiting = 0; this.draw(); } }, 4000); }
  move(p: Pt) { const u = this.me; if (!u || !this.open) return; this.lock(); this.going = null; G.send({ a: 'move', u: u.id, x: p.x, y: p.y }); sfx('confirma'); this.draw(); }
  undo() { const u = this.me; if (!u?.prev || !this.open) return; this.lock(); G.send({ a: 'undo', u: u.id }); sfx('atras'); }
  wait(f: number) { const u = this.me; if (!u || !this.open) return; this.acted = u.id; this.lock(); G.send({ a: 'wait', u: u.id, f }); this.mode = ''; sfx('confirma'); this.draw(); }
  end() { if (!this.open) return; this.lock(); this.select(null); G.send({ a: 'end' }); }

  // ───────── touching the map ─────────
  /** Snaps a finger to the nearest thing that makes sense, so small tiles are hard to miss. */
  snap(p: { x: number; y: number; unit?: string } | null, sx: number, sy: number, touch: boolean): { x: number; y: number; unit?: string } | null {
    if (!touch) return p; const u = this.me, r = run()!, ok = (q: Pt) => this.targets.some(t => same(t, q)) || (!this.mode && (this.reach.has(key(q.x, q.y)) || !!this.usable(q) || r.units.some(z => same(z, q)))); if (p && ok(p)) return p; if (!u) { const n = this.near(r.units, sx, sy, 34); return n ? { x: n.x, y: n.y, unit: n.id } : p; }
    const c: (Pt & { unit?: string })[] = [...this.targets.map(t => ({ ...t, unit: unitOn(t)?.id }))]; if (!this.mode) { this.stops(u).forEach(s => c.push({ x: s.x, y: s.y })); r.units.forEach(q => c.push({ x: q.x, y: q.y, unit: q.id })); } return this.near(c, sx, sy, 32) || p;
  }
  private near<T extends Pt & { unit?: string; id?: string }>(l: T[], sx: number, sy: number, max: number): T | null { const w = G.world; let b: T | null = null, bd = max; for (const p of l) { const q = w.wx3(p.x, p.y); if (p.unit || p.id) q.y += 0.6; const s = w.screen(q), rect = w.el.getBoundingClientRect(), d = Math.hypot(s.x + rect.left - sx, s.y + rect.top - sy); if (d < bd) { b = p; bd = d; } } return b; }
  tap(p: { x: number; y: number; unit?: string }, touch: boolean) {
    const u = this.me, t = p.unit ? unit(p.unit) : unitOn(p);
    if (!this.open || !u) { if (t && mine(t) && alive(t) && !t.acted && this.open) { this.select(t.id); sfx('elige'); } else this.inspect(t || null); return; }
    if (this.mode === 'face') { if (!same(p, u)) this.wait(dirTo(u, p)); return; }
    if (this.aim) { const a = this.aim; if (same(p, a) || (a.kind === 'skill' && a.cells.some(q => same(q, p)) && a.skill!.target !== 'enemy' && a.skill!.shape !== 'single')) { this.confirm(); return; } if (a.stands.some(s => same(s, p)) && !this.targets.some(q => same(q, p))) { if (a.kind === 'use') { a.stand = { x: p.x, y: p.y }; this.draw(); } else this.plan(same(a, u) ? u : a, p); return; } }
    if (this.targets.some(q => same(q, p)) && this.plan(p)) return;
    if (this.mode) { const d = this.item ? null : skillOf(u, this.mode); this.aim = null; if (same(p, u) || !d) { this.cancel(); return; } toast(d.target === 'ally' ? 'Pick someone from your group' : 'Out of range', 'aim'); this.draw(); return; }
    if (this.usable(p) && this.planUse(p)) return;
    if (t) { if (t.id === u.id) { if (this.going || this.aim) { this.going = null; this.aim = null; this.draw(); } else this.inspect(t); return; } if (mine(t) && alive(t) && !t.acted) { this.select(t.id); sfx('elige'); return; } this.inspect(t); return; }
    if (this.reach.has(key(p.x, p.y)) && !u.moved) { if (touch && !(this.going && same(this.going, p))) { this.going = { x: p.x, y: p.y }; this.aim = null; this.look = null; sfx('elige'); this.draw(); return; } this.move(p); return; }
    if (this.going || this.aim || this.look) { this.going = null; this.aim = null; this.look = null; this.draw(); return; } this.select(null);
  }
  hover(p: Pt | null) { const w = G.world; w.setOverlay('cursor', p ? [p] : []); if (this.aim || this.going || !this.me || !this.open) return; if (p && !this.mode && this.reach.has(key(p.x, p.y)) && !this.me.moved) w.setOverlay('path', pathOf(this.reach, p.x, p.y).slice(1)); else w.setOverlay('path', []); }
  inspect(t: Unit | null) { this.look = t && this.look !== t.id ? t.id : null; if (t) sfx('elige'); this.aim = null; this.going = null; this.draw(); }
  threat(e: Unit): Pt[] { const c = this.ctx(), w = weapon(e), out = new Map<number, Pt>(); for (const n of moveRange(c, e).values()) { if (!canStop(c, e, n.x, n.y)) continue; for (let y = -w.max; y <= w.max; y++) for (let x = -w.max; x <= w.max; x++) { const d = Math.abs(x) + Math.abs(y), q = { x: n.x + x, y: n.y + y }; if (d < w.min || d > w.max || !at(c.map, q.x, q.y) || at(c.map, q.x, q.y)!.t === 'void') continue; out.set(key(q.x, q.y), q); } } return [...out.values()]; }

  // ───────── drawing ─────────
  draw() {
    const w = G.world, r = run(), u = this.me; if (!r || !w?.room) return; const K = ['move', 'attack', 'prop', 'heal', 'path', 'area', 'areaheal', 'select', 'dim'] as const; if (!r.battle) { w.clearOverlays([...K]); this.onChange(); return; }
    let mv: Pt[] = [], at_: Pt[] = [], hl: Pt[] = [], path: Pt[] = [], ar: Pt[] = [], ah: Pt[] = [], se: Pt[] = [], dim: Pt[] = [];
    if (u && this.open && !u.acted) {
      se = [u]; const sk = this.item ? null : skillOf(u, this.mode || 'attack'), good = this.item ? !ITEMS[this.item.id].use!.throwDmg : sk && sk.kind !== 'attack' && sk.target !== 'enemy' && sk.target !== 'tile';
      if (!this.mode) { mv = this.stops(u).filter(s => !same(s, u)); if (u.moved) mv = []; } if (good) hl = this.targets; else at_ = this.targets;
      const a = this.aim; if (a) { mv = []; dim = a.stands.filter(s => !same(s, a.stand)); if (!same(a.stand, u)) { path = pathOf(this.reach, a.stand.x, a.stand.y).slice(1); se = [u, a.stand]; } const gd = a.kind === 'use' || (a.kind === 'item' ? !ITEMS[a.item!.id].use!.throwDmg : a.skill!.kind !== 'attack' && a.skill!.target !== 'enemy'); if (gd) ah = a.cells; else ar = a.cells; hl = []; at_ = []; }
      if (this.going) path = pathOf(this.reach, this.going.x, this.going.y).slice(1);
      if (this.mode === 'face') { mv = []; at_ = []; }
    }
    const L = unit(this.look); if (L && L.team === 1) { at_ = this.threat(L); mv = []; hl = []; } else if (this.danger && !this.mode && !this.aim) { const d = new Map<number, Pt>(); r.units.filter(q => q.team === 1).forEach(e => this.threat(e).forEach(p => d.set(key(p.x, p.y), p))); at_ = [...d.values()]; }
    const thing = (p: Pt) => !L && !this.danger && !unitOn(p) && !!BREAKABLE[at(r.scene.map, p.x, p.y)?.o as 'crate']; w.setOverlay('move', mv); w.setOverlay('attack', at_.filter(p => !thing(p))); w.setOverlay('prop', at_.filter(thing)); w.setOverlay('heal', hl); w.setOverlay('path', path); w.setOverlay('area', ar); w.setOverlay('areaheal', ah); w.setOverlay('select', se); w.setOverlay('dim', dim);
    setTargets(new Set(this.aim ? this.aim.rows.map(q => q.u.id) : [])); this.onChange();
  }
  /** Called whenever a new state settles on screen. */
  settle(ready: boolean) {
    this.ready = ready; const b = this.b; if (!b) { this.sel = null; this.aim = null; this.mode = ''; this.going = null; this.look = null; this.item = null; this.turn = ''; this.draw(); return; }
    const u = this.me; if (this.look && !unit(this.look)) this.look = null; const t = run()!.scene.id + '/' + b.turn + '/' + b.phase;
    if (!this.open) { this.draw(); return; }
    if (t !== this.turn) { this.turn = t; this.acted = null; const l = this.todo(); this.select(l[0]?.id || null, G.world.byHand); return; }
    if (this.sel && (!u || !alive(u) || u.acted)) { const auto = this.acted === this.sel; this.acted = null; const l = this.todo(); this.select(auto && l.length ? l[0].id : null); return; }
    if (u) { const keep = this.aim, m = this.mode, it = this.item, g = this.going; this.reach = this.moves(u); this.targets = this.findTargets(u, m && m !== 'face' && m !== 'bolsa' ? m : 'attack'); if (keep && keep.kind !== 'use') { this.mode = m; this.item = it; if (!this.plan(same(keep, u) ? u : keep, keep.stand)) this.aim = null; } if (g && !this.reach.has(key(g.x, g.y))) this.going = null; }
    this.draw();
  }
}
export const unitOn = (p: Pt) => run()?.units.find(u => u.x === p.x && u.y === p.y);
export const B = new BattleCtl();
export { DIRS };
