import { blow, dread, threat } from '../../shared/ai';
import { alive, area, has, blinkSpot, conducts, DUO_REACH, duos, SPARK, canStop, Ctx, dashPath, Forecast, ROUGH, forecast, healAmount, inRange, bursts, itemPower, maxHp, maxMp, moveRange, skillOf, stats, targetsOf, tier, validAct, TOSS, tossHits, validToss, pushPath, rough, unpushable, weapon } from '../../shared/combat';
import { ITEMS, STATUS } from '../../shared/content';
import { beacons } from '../../shared/content/bosses';
import { at, BREAKABLE, DIRS, dirTo, dist, key, los, Node, pathOf } from '../../shared/grid';
import { turnKey } from '../../shared/session';
import type { Item, Pt, SkillDef, Unit } from '../../shared/types';
import { sfx } from '../audio';
import { calm } from '../ui/dom';
import { novice } from '../ui/bits';
import { toast } from '../ui/show';
import { G, mine, run, unit } from './app';
import { setTargets } from './tags';

export interface Row { u: Unit; f?: Forecast; /** reached through the water */ zap?: boolean; heal?: number; text?: string }
export interface Aim { kind: 'skill' | 'item' | 'use' | 'toss'; skill?: SkillDef; item?: Item; x: number; y: number; stand: Pt; stands: Pt[]; rows: Row[]; cells: Pt[]; label: string; /** where the skill itself leaves the attacker */ land?: Pt; /** barrels and crystals it sets off */ bang?: ReturnType<typeof bursts>; /** which way they will look once it is done, when the player has something to say about it */ f?: number }
const THINGS: Record<string, string> = { crystal: 'crystal', crate: 'crate', barrel: 'barrel', rock: 'rock' };
const same = (a: Pt, b: Pt) => a.x === b.x && a.y === b.y;
/** What the syrup takes away. */
const ILL: string[] = ['burn', 'poison', 'frozen', 'slow', 'mark', 'stun', 'root', 'acid'];

/** Everything a player can plan during a fight. The numbers come from the same code the server runs. */
class BattleCtl {
  sel: string | null = null; mode = ''; item: Item | null = null; aim: Aim | null = null; going: Pt | null = null; look: string | null = null; danger = false;
  reach = new Map<number, Node>(); targets: Pt[] = []; onChange: () => void = () => {}; private turn = ''; private acted: string | null = null;
  get b() { return run()?.battle || null; }
  get me() { return unit(this.sel); }
  ready = false;
  /** May the player give orders right now? */
  get open() { return !!this.b && this.b.phase === 0 && !G.waiting && this.ready; }
  ctx(): Ctx { const r = run()!; return { map: r.scene.map, units: r.units, battle: r.battle, rng: null as any, ev: [], spark: r.spark || 0, rough: ROUGH[tier(r)] }; }
  private ghost(u: Unit, p: Pt): { c: Ctx; g: Unit } { const g: Unit = { ...u, x: p.x, y: p.y, moved: u.moved || !same(u, p), flags: { ...u.flags, walked: u.flags?.walked || +!same(u, p) } }, c = this.ctx(); c.units = c.units.map(q => (q === u ? g : q)); return { c, g }; }
  todo() { return (run()?.units || []).filter(u => mine(u) && alive(u) && !u.acted); }

  // ───────── selection ─────────
  select(id: string | null, center = true) { this.sel = id; this.mode = ''; this.item = null; this.aim = null; this.going = null; this.look = null; const u = this.me; if (u && this.b) { this.reach = this.moves(u); this.targets = this.findTargets(u, 'attack'); if (center) this.see(u); } else { this.reach = new Map(); this.targets = []; } this.draw(); }
  private see(p: Pt) {
    const w = G.world, W = w.el.clientWidth, H = w.el.clientHeight, R = document.getElementById('abajo')!.getBoundingClientRect(); if (H >= 500 || R.width < 40) { this.see_(p); return; }
    const l = 120, r = Math.min(R.left, W * 0.62) - 12, q = w.screen(w.wx3(p.x, p.y)); if (q.x > l + 24 && q.x < r - 24 && q.y > 90 && q.y < H - 36) return; // sideways, the panel takes the right half: the middle is the middle of what is left
    const x = (l + r) / 2, y = H * 0.56; w.reveal([p], { l: Math.max(l, x - 80), t: y - 80, r: Math.min(r, x + 80), b: y + 80 });
  }
  private see_(p: Pt) { const w = G.world, q = w.screen(w.wx3(p.x, p.y)), W = w.el.clientWidth, H = w.el.clientHeight; if (q.x < (W >= 900 && H >= 560 ? 200 : H < 500 ? 118 : 84) || q.x > W * 0.9 || q.y < H * (H < 620 && run()?.battle?.kind === 'boss' ? 0.3 /* a guardian's bar takes more room */ : 0.14) || q.y > H * 0.67) { w.lookAt(p.x, p.y); return; } const b = run()?.battle?.kind === 'boss' && run()!.units.find(u => u.boss); if (!b) return; const z = w.screen(w.wx3(b.x, b.y)); if (z.x < 90 || z.x > W - 60 || z.y < H * 0.2 || z.y > H * 0.7) w.lookAt(p.x + (b.x - p.x) * 0.4, p.y + (b.y - p.y) * 0.4); /* the guardian belongs in the picture too */ }
  private moves(u: Unit) { if (u.moved || u.acted) return new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, prev: -1 }]]); return moveRange(this.ctx(), u); }
  /** Where that one would be on the other side of an enemy from one of the other player's people. */
  duets(u: Unit): Pt[] {
    const c = this.ctx(), out: Pt[] = []; if (G.solo || this.look || this.danger) return out; const l = [{ x: u.x, y: u.y }, ...(u.moved ? [] : this.stops(u))];
    for (const e of c.units) if (e.team === 1 && alive(e)) for (const p of c.units) if (p.team === 0 && p.owner !== u.owner && alive(p) && !has(p, 'frozen') && !has(p, 'stun') && Math.abs(p.x - e.x) + Math.abs(p.y - e.y) === 1) { const t = { x: e.x * 2 - p.x, y: e.y * 2 - p.y }; if (l.some(q => same(q, t)) && !out.some(q => same(q, t))) out.push(t); }
    return out;
  }
  private stops(u: Unit): Node[] { const c = this.ctx(); return [...this.reach.values()].filter(n => canStop(c, u, n.x, n.y)); }
  next(back = false) { const l = this.todo(); if (!l.length) return; const i = l.findIndex(u => u.id === this.sel); this.select(l[(i + (back ? -1 : 1) + l.length) % l.length].id); sfx('elige'); }
  setMode(m: string, item: Item | null = null) {
    const u = this.me; if (!u || !this.open) return; if (this.mode === m && (!item || item.uid === this.item?.uid) && m !== 'item') { if (this.aim) { this.confirm(); return; } this.cancel(); return; }
    if (m === 'item' && item) { this.useItem(u, item); return; } this.aim = null; this.going = null; this.mode = m; this.item = item; sfx('elige'); if (m === 'face' || m === 'bolsa') { this.targets = []; if (m === 'face') this.see(u); this.draw(); return; }
    this.targets = this.findTargets(u, m); const sk = m === 'item' ? null : skillOf(u, m); if (sk && sk.shape.startsWith('self')) { this.plan({ x: u.x, y: u.y }); return; } if (!this.targets.length || (sk?.kind === 'attack' && sk.target !== 'tile' && !this.targets.some(p => unitOn(p)))) toast(sk?.heal ? 'Nobody in reach needs healing' : sk?.duo ? `Get within ${DUO_REACH} tiles of each other, with an enemy in range` : 'Nobody in reach from here', 'aim'); this.draw();
  }
  /** Whoever could use this right now, the one who needs it most first. */
  itemTargets(it: Item): Pt[] {
    const u = this.me, d = ITEMS[it.id].use; if (!u || !d) return []; const was = this.item; this.item = it; const l = this.findTargets(u, 'item'); this.item = was; const c = this.ctx(), P = itemPower(c, u, it.id);
    const want = (p: Pt) => { const t = unitOn(p); if (!t) return 9; if (d.throwDmg) { const n = rough(c, t, P.dmg); return n >= t.hp ? -t.hp : 1 - n / t.hp; } if (d.revive) return 0; if (d.heal) return t.hp / maxHp(t) - (d.cure && t.st.some(s => ILL.includes(s.id)) ? 1 : 0); if (d.mp) return t.mp / (maxMp(t) || 1); return t === u ? 0 : 1; };
    return l.sort((a, b) => want(a) - want(b));
  }
  /** Why nobody can use this right now, in words. */
  idle(it: Item): string {
    const d = ITEMS[it.id].use!, us = run()!.units.filter(q => q.team === 0); if (d.throwDmg) return 'No enemy within 4 tiles'; if (d.revive) return us.some(q => q.down) ? 'Too far from whoever is down' : 'Nobody is down'; const up = us.filter(alive);
    if (d.heal && !d.mp) return up.some(q => q.hp < maxHp(q) || (d.cure && q.st.some(s => ILL.includes(s.id)))) ? 'Nobody hurt is close enough' : 'Nobody is hurt'; if (d.mp && !d.heal) return up.some(q => q.mp < maxMp(q)) ? 'Nobody who needs it is close enough' : 'Nobody needs mana'; return 'Nobody close enough';
  }
  /** Something from the bag is in hand: it goes straight to whoever needs it most, and one more tap uses it. */
  private useItem(u: Unit, it: Item) {
    const l = this.itemTargets(it); this.aim = null; this.going = null; this.look = null; this.targets = []; if (!l.length) { this.item = null; this.mode = 'bolsa'; toast(this.idle(it), ITEMS[it.id].icon); this.draw(); return; }
    this.mode = 'item'; this.item = it; this.targets = l; this.plan(l[0]);
  }
  /** Steps back once. Returns false when there was nothing to undo. */
  cancel(): boolean { if (this.item) { this.setMode('bolsa'); return true; } if (this.aim || this.going) { this.aim = null; this.going = null; const s = this.me && this.mode && this.mode !== 'attack' ? skillOf(this.me, this.mode) : null; if (s?.shape.startsWith('self')) return this.cancel(); this.draw(); return true; } if (this.mode) { this.mode = ''; this.item = null; const u = this.me; this.targets = u ? this.findTargets(u, 'attack') : []; this.draw(); return true; } if (this.look) { this.look = null; this.back(); this.draw(); return true; } const u = this.me; if (u?.prev && !u.acted) { this.undo(); return true; } if (this.sel) { this.select(null); return true; } return false; }

  /** What the selected unit could do with the other player, once the gauge is full. */
  pairs() { const u = this.me; if (!u || u.acted || (run()!.spark || 0) < SPARK) return []; const c = this.ctx(), near = duos(c, u); return duos(c, u, true).map(q => { const n = near.find(n => n.sk.id === q.sk.id); return { ...(n || q), far: !n || !this.findTargets(u, q.sk.id).length }; }); }

  /** The full gauge is a button too: it picks somebody who can start and gets them ready. */
  together(): boolean {
    if (!this.open || (run()!.spark || 0) < SPARK) return false; const c = this.ctx(), l = [this.me, ...this.todo()].filter((u): u is Unit => !!u && !u.acted), go = l.map(u => ({ u, d: duos(c, u)[0] })).find(q => q.d) || l.map(u => ({ u, d: duos(c, u, true)[0] })).find(q => q.d); if (!go) return false;
    if (this.sel !== go.u.id) this.select(go.u.id); if (this.mode !== go.d.sk.id) this.setMode(go.d.sk.id); return true;
  }

  // ───────── throwing a friend ─────────
  tossed: string | null = null; /** landings that knock over more than one */ private lanes: Pt[] = [];
  tossable(): Unit[] { const u = this.me; return u && !u.acted ? run()!.units.filter(q => q !== u && q.team === 0 && alive(q) && dist(q, u) === 1 && !q.st.some(s => s.id === 'root')) : []; }
  startToss(id?: string, quiet = false) {
    const u = this.me, l = this.tossable(), t = l.find(q => q.id === id) || l.find(q => q.owner !== u?.owner) || l[0]; if (!u || !t || !this.open) return; if (this.mode === 'toss' && this.tossed === t.id && !this.aim) { this.cancel(); return; }
    this.aim = null; this.going = null; this.item = null; this.look = null; this.mode = 'toss'; this.tossed = t.id; const c = this.ctx(); this.targets = []; this.lanes = []; for (let y = u.y - TOSS; y <= u.y + TOSS; y++) for (let x = u.x - TOSS; x <= u.x + TOSS; x++) if (!validToss(c, u, t, x, y)) { this.targets.push({ x, y }); if (tossHits(c, t, { x, y }).filter(q => q.u.team && !unpushable(c, q.u)).length > 1) this.lanes.push({ x, y }); } if (!quiet) sfx('elige'); this.draw();
  }
  private planToss(p: Pt, quiet = false) { const u = this.me!, t = unit(this.tossed)!; this.aim = { kind: 'toss', x: p.x, y: p.y, stand: { x: u.x, y: u.y }, stands: [], rows: [], cells: [p], label: `Toss ${t.name}` }; if (!quiet) sfx('elige'); this.draw(); }
  /** What the landing would do, in words. */
  tossText(): string {
    const a = this.aim!, t = unit(this.tossed)!, c = this.ctx(); const l = tossHits(c, t, a).map(h => { const n = h.u.name.split(',')[0]; if (unpushable(c, h.u)) return ''; const r = pushPath({ ...c, units: c.units.map(q => (q === t ? { ...t, x: a.x, y: a.y } : q)) }, h.u, h.dir, 1); return r.void ? `${n} falls into the void` : r.fall >= 2 ? `${n} falls ${r.fall} levels` : r.bump ? `${n} slams into something (${rough(c, h.u, 3)} damage)` : `${n} is shoved back`; }).filter(Boolean);
    return `${t.name} lands here${t.acted ? '' : ' and still gets their turn'}.${l.length ? ' ' + l.join('. ') + '.' : ''}`;
  }
  // ───────── options ─────────
  private itemOk(c: Ctx, u: Unit, from: Pt, it: Item, p: Pt): boolean { const d = ITEMS[it.id].use!, n = dist(from, p), t = c.units.find(o => o.x === p.x && o.y === p.y); if (d.throwDmg) return n >= 1 && n <= 4 && los(c.map, from, p) && (!!(t && t.team !== u.team && alive(t)) || !!BREAKABLE[at(c.map, p.x, p.y)?.o as 'crate']); if (n > 1 || !t || t.team !== u.team) return false; if (d.revive) return t.down; if (t.down) return false; return !!d.status || (!!d.cure && t.st.some(s => ILL.includes(s.id))) || (!!d.heal && t.hp < maxHp(t)) || (!!d.mp && t.mp < maxMp(t)); }
  /** Tiles worth touching for this order, from any place the unit can still walk to. */
  findTargets(u: Unit, m: string): Pt[] {
    const out = new Map<number, Pt>(), r = run()!; if (u.acted) return [];
    const sk = m === 'item' ? null : skillOf(u, m); if (sk && u.mp < sk.mp) return []; const here = { x: u.x, y: u.y }, tileT = sk?.target === 'tile', stops = tileT ? [{ ...here }] : this.stops(u); const cand: Pt[] = [];
    if (tileT) for (let y = 0; y < r.scene.map.h; y++) for (let x = 0; x < r.scene.map.w; x++) cand.push({ x, y }); else { r.units.forEach(q => cand.push({ x: q.x, y: q.y })); r.scene.map.tiles.forEach((t, i) => { if (t.o && BREAKABLE[t.o] && (m === 'attack' || this.item)) cand.push({ x: i % r.scene.map.w, y: Math.floor(i / r.scene.map.w) }); }); }
    for (const s of stops) { const { c, g } = this.ghost(u, s); if (u.id === g.id) for (const p of cand) { const q = same(p, here) ? s : p; const k = key(p.x, p.y); if (out.has(k)) continue; if (this.item ? this.itemOk(c, g, s, this.item, q) : !validAct(c, g, m, q.x, q.y) && (!tileT || true)) out.set(k, p); } }
    if (tileT && sk!.kind === 'attack' && !u.moved) { const far = r.units.filter(q => q.team !== u.team && alive(q) && !out.has(key(q.x, q.y))); for (const s of far.length ? this.stops(u) : []) { const { c, g } = this.ghost(u, s); for (const q of far) if (!out.has(key(q.x, q.y)) && !validAct(c, g, m, q.x, q.y)) out.set(key(q.x, q.y), { x: q.x, y: q.y }); } } // and whoever they can get to with a walk first
    // a finger that means an enemy must never land on a friend, and nobody needs healing at full health
    const l = [...out.values()], pal = (p: Pt) => unitOn(p)?.team === u.team, whole = (p: Pt) => { const t = unitOn(p); return !!t && t.hp >= maxHp(t); };
    const cut = sk?.kind === 'attack' && !tileT ? l.filter(p => !pal(p)) : sk?.heal && sk.shape === 'single' && !sk.status && !sk.special ? l.filter(p => !whole(p)) : l; return cut.sort((a, b) => +!unitOn(a) - +!unitOn(b));
  }
  private standsFor(u: Unit, p: Pt): Pt[] { const m = this.mode || 'attack', here = same(p, u); return this.stops(u).filter(s => { const { c, g } = this.ghost(u, s), q = here ? s : p; return this.item ? this.itemOk(c, g, s, this.item, q) : !validAct(c, g, m, q.x, q.y); }).map(s => ({ x: s.x, y: s.y })); }
  rowsFor(u: Unit, sk: SkillDef, s: Pt, p: Pt): { rows: Row[]; cells: Pt[]; land?: Pt } {
    const { c, g } = this.ghost(u, s); if (!same(s, p)) g.f = dirTo(s, p); if (sk.special === 'dash') { const d = dashPath(c, g, g, p); if (d) { g.x = d[d.length - 1].x; g.y = d[d.length - 1].y; } } if (sk.special === 'blink') { const d = blinkSpot(c, g, p); if (d) { g.x = d.x; g.y = d.y; g.f = dirTo(g, p); } }
    const ts = targetsOf(c, g, sk, g, p), cells = area(c, sk, g, p); if (sk.special === 'leap') { g.x = p.x; g.y = p.y; } const land = same(g, s) ? undefined : { x: g.x, y: g.y };
    const rows = ts.map((t): Row => { if (sk.kind === 'attack') return { u: t, f: forecast(c, g, t, sk, g) }; if (sk.heal) return { u: t, heal: Math.min(maxHp(t) - t.hp, healAmount(c, g, sk)) }; if (sk.special === 'rewind') return { u: t, heal: Math.round((maxHp(t) - t.hp) / 2 * stats(g, c).heal) }; return { u: t, text: sk.special === 'again' ? 'Acts again' : sk.status ? `${STATUS[sk.status].desc}${sk.status === 'shield' && sk.sp ? ` (${sk.sp})` : ''}, ${sk.turns || 1} ${(sk.turns || 1) > 1 ? 'turns' : 'turn'}` : sk.name }; });
    if (sk.kind === 'attack') for (const t of conducts(c, sk, ts[0])) rows.push({ u: t, f: { ...forecast(c, g, t, sk, g), dmg: Math.ceil(forecast(c, g, t, sk, g).dmg / 2), hits: 1, hit: 100, crit: 0, counter: undefined, pincer: undefined, notes: ['Through the water'] }, zap: true }); return { rows, cells, land };
  }
  /** What goes off besides the blow itself. */
  private bangs(u: Unit, s: Pt, p: Pt, sk?: SkillDef | null) {
    const t = at(run()!.scene.map, p.x, p.y); if (sk ? sk.kind !== 'attack' || (sk.shape === 'single' && !BREAKABLE[t?.o as 'crate']) : !this.item || !ITEMS[this.item.id].use!.throwDmg) return undefined;
    const { c, g } = this.ghost(u, s), l = bursts(c, sk ? area(c, sk, g, p) : [p]); return l.length ? l : undefined;
  }
  private score(u: Unit, sk: SkillDef, s: Pt, p: Pt): number {
    const r = run()!, { rows } = this.rowsFor(u, sk, s, p), t = at(r.scene.map, s.x, s.y)!; let v = -(this.reach.get(key(s.x, s.y))?.cost || 0) * 0.06; if (t.s === 'fire') v -= 6; if (t.s === 'poison' || t.o === 'shroom') v -= 3; if (t.o === 'bush') v += 0.6; if (t.t === 'water' && !same(s, u)) v -= 2.5; if (r.battle!.tele.some(q => q.tiles.some(z => same(z, s)))) v -= 5;
    for (const w of rows) if (w.f) { const f = w.f, e = Math.min(w.u.hp, f.dmg * f.hits + (f.pincer?.dmg || 0) + (f.shove || 0)) * Math.min(1, f.hit / 100) * (1 + f.crit / 200), k = w.u.team === u.team ? -1.4 : 1; v += e * k + (f.lethal && k > 0 ? 6 * f.hit / 100 : 0); if (f.counter) v -= f.counter.dmg * f.counter.hit / 100 * 0.8; }
    for (const q of this.bangs(u, s, p, sk) || []) for (const h of q.hit) v += h.u.team === u.team ? -1.4 * h.dmg : Math.min(h.u.hp, h.dmg) * 0.8; return v;
  }
  // ───────── plans ─────────
  plan(p: Pt, keep?: Pt): boolean {
    const u = this.me; if (!u) return false; const stands = this.standsFor(u, p); if (!stands.length) return false; const here = same(p, u), sk = this.item ? null : skillOf(u, this.mode || 'attack')!;
    let s = keep && stands.find(q => same(q, keep)); if (!s) s = sk && sk.kind === 'attack' ? stands.map(q => ({ q, v: this.score(u, sk, q, here ? q : p) })).sort((a, b) => b.v - a.v)[0].q : stands.find(q => same(q, u)) || [...stands].sort((a, b) => (this.reach.get(key(a.x, a.y))?.cost || 0) - (this.reach.get(key(b.x, b.y))?.cost || 0))[0];
    const q = here ? s : p; let rows: Row[] = [], cells: Pt[] = [q], land: Pt | undefined; if (sk) ({ rows, cells, land } = this.rowsFor(u, sk, s, q)); else { const d = ITEMS[this.item!.id].use!, t = unitOn(q) || (here ? u : undefined), P = itemPower(this.ctx(), u, this.item!.id); if (t) rows = [{ u: t, heal: d.heal ? Math.min(maxHp(t) - t.hp, P.heal) : undefined, text: d.revive ? 'Gets up with half health' : d.throwDmg ? `${rough(this.ctx(), t, P.dmg)} damage` : d.mp ? `+${Math.min(maxMp(t) - t.mp, P.mp)} mana` : d.cure ? 'Removes bad effects' : d.status ? STATUS[d.status].desc : undefined }]; }
    const was = this.aim; this.aim = { ...(was?.f !== undefined && same(was, q) ? { f: was.f } : {}), kind: this.item ? 'item' : 'skill', skill: sk || undefined, item: this.item || undefined, x: q.x, y: q.y, stand: s, stands, rows, cells, land, bang: this.bangs(u, s, q, sk), label: this.item ? ITEMS[this.item.id].name : !rows.length && sk!.id === 'attack' ? `Break the ${THINGS[at(run()!.scene.map, q.x, q.y)?.o || ''] || 'obstacle'}` : sk!.name }; this.going = null; sfx('elige'); this.draw(); return true;
  }
  /** Seals, chests and fallen friends. */
  usable(p: Pt): string | null { const r = run()!, t = at(r.scene.map, p.x, p.y), d = r.units.find(q => q.team === 0 && q.down && same(q, p)); return d ? (r.vows?.includes('down') || (d.flags?.ups || 0) >= 3 ? null : `Help ${d.name} up`) : t?.o === 'seal' ? 'Close the seal' : t?.o === 'chest' ? 'Open' : null; }
  planUse(p: Pt): boolean { const u = this.me, l = this.usable(p); if (!u || !l || u.acted) return false; const st = this.stops(u).filter(s => dist(s, p) === 1); if (!st.length) return false; const s = st.find(q => same(q, u)) || st.sort((a, b) => a.cost - b.cost)[0]; this.aim = { kind: 'use', x: p.x, y: p.y, stand: { x: s.x, y: s.y }, stands: st.map(q => ({ x: q.x, y: q.y })), rows: [], cells: [p], label: l }; this.going = null; sfx('elige'); this.draw(); return true; }
  confirm() {
    const a = this.aim, u = this.me; if (!u || !this.open) return; if (!a) { if (this.going) this.move(this.going); return; }
    const o = { u: u.id, x: a.x, y: a.y, go: same(a.stand, u) ? undefined : a.stand, f: a.f, at: this.when }; // walking and acting travel together: if the way is blocked, nothing happens
    if (a.kind === 'toss') G.send({ a: 'toss', u: u.id, who: this.tossed!, x: a.x, y: a.y, f: a.f, at: this.when }); else if (a.kind === 'use') G.send({ a: 'interact', ...o }); else if (a.kind === 'item') G.send({ a: 'item', uid: a.item!.uid, ...o }); else G.send({ a: 'act', skill: a.skill!.id, ...o });
    this.acted = u.id; this.lock(); this.aim = null; this.going = null; this.mode = ''; this.item = null; this.targets = []; sfx('confirma'); this.draw();
  }
  /** The turn this phone is looking at. An order that arrives late must not spend the next one. */
  get when() { return turnKey(run()!); }
  /** One order at a time, until it has been seen. */
  private lock() { const t = (G.waiting = Date.now()), late = () => { if (G.waiting !== t) return; if (G.busy()) { setTimeout(late, 400); return; } G.waiting = 0; G.poke(); this.draw(); }; setTimeout(late, 4000); }
  move(p: Pt) { const u = this.me; if (!u || !this.open) return; this.lock(); this.going = null; G.send({ a: 'move', u: u.id, x: p.x, y: p.y, at: this.when }); sfx('confirma'); this.draw(); }
  undo() { const u = this.me; if (!u?.prev || !this.open) return; calm('#abajo', 450); /* “End turn” comes up right there */ this.lock(); G.send({ a: 'undo', u: u.id, at: this.when }); sfx('atras'); }
  /** Where to look so that whoever can reach this unit finds it facing them; null when nobody can. */
  best: number | null = null; /** there is still somebody this unit could hit */ could = false;
  private guess(u: Unit): number | null { const r = run()!, W = [0, 0, 0, 0]; let any = false; for (const e of r.units) if (e.team === 1 && alive(e) && this.threat(e).some(p => same(p, u))) { any = true; W[dirTo(u, e)] += 10 / Math.max(1, dist(u, e)); } return any ? W.indexOf(Math.max(...W)) : null; }
  /** Which way they will be looking once this is done: at whatever they do, unless the player says otherwise. */
  get aimF(): number { const a = this.aim!, u = this.me!, s = a.land || a.stand; return a.f ?? (same(s, a) ? (a.land ? dirTo(a.stand, a.land) : u.f) : dirTo(s, a)); }
  turnTo(f: number) { if (!this.aim) return; this.aim.f = f; sfx('elige'); this.draw(); }
  /** Ends this unit's turn. The question of which way to face only comes up when somebody could hit it. */
  rest() { const u = this.me; if (!u || !this.open) return; this.best = this.guess(u); this.could = !this.mode && this.targets.some(p => unitOn(p)?.team === 1); if (this.best !== null || this.could) { this.setMode('face'); calm('#abajo .fila', 450); return; } const near = run()!.units.filter(q => q.team === 1 && alive(q)).sort((a, b) => dist(u, a) - dist(u, b))[0]; this.wait(near ? dirTo(u, near) : u.f); }
  wait(f: number) { const u = this.me; if (!u || !this.open) return; calm('#abajo', 500); /* the next one's “Wait” is under the same finger */ this.acted = u.id; this.lock(); G.send({ a: 'wait', u: u.id, f, at: this.when }); this.mode = ''; sfx('confirma'); this.draw(); }
  /** Who is still standing over there? Every tap goes to the next one. */
  private sought = ''; seek(): boolean { if (this.b?.obj.k === 'seals') { const m = run()!.scene.map, z = m.tiles.flatMap((t, i) => (t.o === 'seal' ? [{ x: i % m.w, y: Math.floor(i / m.w) }] : [])); if (z.length) { const p = z[(z.findIndex(q => `${q.x},${q.y}` === this.sought) + 1) % z.length]; this.sought = `${p.x},${p.y}`; if (this.look) this.inspect(null); G.world.lookAt(p.x, p.y); G.world.setOverlay('cursor', [p]); return true; } } const l = run()!.units.filter(u => u.team === 1 && alive(u)); if (!this.b || !l.length) return false; const t = l[(l.findIndex(u => u.id === (this.look || this.sought)) + 1) % l.length]; this.sought = t.id; G.world.lookAt(t.x, t.y); if (this.look !== t.id) this.inspect(t); return true; }
  end() { if (!this.open) return; this.lock(); this.select(null); G.send({ a: 'end', at: this.when }); }

  // ───────── touching the map ─────────
  /** The lit tiles that are of any use to this player. */
  private golden(): Pt[] { return this.b ? beacons(this.ctx(), this.me || undefined) : []; }
  /** Snaps a finger to the nearest thing that makes sense, so small tiles are hard to miss. */
  snap(p: { x: number; y: number; unit?: string } | null, sx: number, sy: number, touch: boolean): { x: number; y: number; unit?: string } | null {
    if (!touch) return p; const u = this.me, sp = u && !this.mode && !this.aim && !u.moved ? this.near(this.golden().filter(q => this.stops(u).some(n => same(n, q))), sx, sy, 30) || this.near(this.golden().filter(q => this.stops(u).some(n => same(n, q))).map(q => ({ ...q, id: 'up' })), sx, sy, 30) : null; if (sp) return { x: sp.x, y: sp.y }; // the marked tiles come first, whatever is standing in front of them
    const r = run()!, ok = (q: Pt) => this.targets.some(t => same(t, q)) || (this.mode === 'toss' && this.tossable().some(t => same(t, q))) || (!this.mode && (this.reach.has(key(q.x, q.y)) || !!this.usable(q) || r.units.some(z => same(z, q)))); if (p && ok(p)) { const t = unitOn(p); if (!t || t.team !== 0 || !this.targets.length || this.targets.some(q => same(q, p))) return p; /* an enemy half hidden behind a friend: whichever of the two is closer to the finger */ const e = this.near([...this.targets.filter(q => unitOn(q)?.team === 1).map(q => ({ ...q, unit: unitOn(q)!.id })), { ...p, unit: t.id }], sx, sy, 26); return e || p; } if (!u) { const n = this.near(r.units, sx, sy, 34); return n ? { x: n.x, y: n.y, unit: n.id } : p; }
    const c: (Pt & { unit?: string })[] = [...this.targets.map(t => ({ ...t, unit: unitOn(t)?.id }))]; if (!this.mode) { this.stops(u).forEach(s => c.push({ x: s.x, y: s.y })); r.units.forEach(q => c.push({ x: q.x, y: q.y, unit: q.id })); } return this.near(c, sx, sy, 32) || p;
  }
  private near<T extends Pt & { unit?: string; id?: string }>(l: T[], sx: number, sy: number, max: number): T | null { const w = G.world; let b: T | null = null, bd = max; for (const p of l) { const q = w.wx3(p.x, p.y); if (p.unit || p.id) q.y += 0.6; const s = w.screen(q), rect = w.el.getBoundingClientRect(), d = Math.hypot(s.x + rect.left - sx, s.y + rect.top - sy); if (d < bd) { b = p; bd = d; } } return b; }
  /** The finger that chose the target. The map may slide right after, so a second tap in the same place still means the same thing. */
  private pressed = { x: 0, y: 0, t: 0 };
  twice(x: number, y: number, p: { x: number; y: number; unit?: string } | null): boolean {
    const q = this.pressed, n = Date.now() - q.t; if (!this.aim || !this.open || Math.hypot(q.x - x, q.y - y) > 26 || n > 5000 || (n > 1200 && p && !same(p, this.aim) && this.targets.some(t => same(t, p)))) return false; this.confirm(); return true;
  }
  press(x: number, y: number) { this.pressed = { x, y, t: this.aim ? Date.now() : 0 }; }
  /** Why an enemy that looks close enough can't be hit, when it isn't just far away. */
  private why(u: Unit, t: Unit): string {
    const w = weapon(u), c = this.ctx(), far = (p: Pt) => Math.abs(p.x - t.x) + Math.abs(p.y - t.y); if (far(u) < w.min) return `Too close for ${u.name}. Step back, or let somebody else in`;
    if (u.acted) return ''; if (w.max > 1) return this.short(u); const by = DIRS.map(d => ({ x: t.x + d.x, y: t.y + d.y })).filter(p => at(c.map, p.x, p.y)), free = by.filter(p => canStop(c, u, p.x, p.y)); if (free.length) return this.short(u); const f = by.map(p => c.units.find(q => q.team === 0 && alive(q) && same(q, p))).find(Boolean);
    return f && f.id !== u.id ? `${f.name} has the only free spot next to it. Move them first` : '';
  }
  /** On a first evening, whoever goes straight for an enemy hears what to do about it before being shown its numbers. */
  private short(u: Unit) { return novice() && !u.moved && this.reach.size > 1 ? `Too far for ${u.name} this turn. Tap a blue tile to get closer` : ''; }
  private hinted = '';
  tap(p: { x: number; y: number; unit?: string }, touch: boolean) {
    const u = this.me, t = p.unit ? unit(p.unit) : unitOn(p);
    if (!this.open || !u) { if (t && mine(t) && alive(t) && !t.acted && this.open) { this.select(t.id); sfx('elige'); } else this.inspect(t || null); return; }
    if (this.mode === 'face') { if (!same(p, u)) this.wait(dirTo(u, p)); return; }
    if (this.mode === 'toss') { const q = this.tossable().find(z => same(z, p)); if (q && q.id !== this.tossed) this.startToss(q.id); else if (this.aim && same(p, this.aim)) this.confirm(); else if (this.targets.some(z => same(z, p))) this.planToss({ x: p.x, y: p.y }); else this.cancel(); return; }
    if (this.aim) { const a = this.aim; if (same(p, a) || (a.kind === 'skill' && a.cells.some(q => same(q, p)) && a.skill!.target !== 'enemy' && a.skill!.shape !== 'single')) { this.confirm(); return; } if (a.stands.some(s => same(s, p)) && !this.targets.some(q => same(q, p))) { if (a.kind === 'use') { a.stand = { x: p.x, y: p.y }; this.draw(); } else this.plan(same(a, u) ? u : a, p); return; } }
    if ((this.targets.some(q => same(q, p)) || (!!this.mode && t?.team === 1)) /* a walk may bring them close enough */ && this.plan(p)) return;
    if (this.mode) { const d = this.item ? null : skillOf(u, this.mode); this.aim = null; if (same(p, u) || !d) { this.cancel(); return; } toast(d.target === 'ally' ? 'Pick someone from your group' : 'Out of range', 'aim'); this.draw(); return; }
    if (this.usable(p)) { if (this.planUse(p)) return; if (!u.acted && !this.reach.has(key(p.x, p.y))) { toast('Too far for this turn. Move closer first', 'aim'); if (!t) return; } }
    if (t) { if (t.id === u.id) { if (this.going || this.aim) { this.going = null; this.aim = null; this.draw(); } else this.inspect(t); return; } if (mine(t) && alive(t) && !t.acted) { this.select(t.id); sfx('elige'); return; } if (t.team === 1 && this.look !== t.id) { const y = this.why(u, t); if (y) toast(y, 'aim'); if (y && y === this.short(u) && !this.look && !this.hinted) { this.hinted = t.id; return; } } this.inspect(t); return; }
    if (this.reach.has(key(p.x, p.y)) && !u.moved) { if (touch && !(this.going && same(this.going, p))) { this.going = { x: p.x, y: p.y }; this.aim = null; this.look = null; sfx('elige'); this.draw(); return; } this.move(p); return; }
    if (this.going || this.aim || this.look) { if (this.look) this.back(); this.going = null; this.aim = null; this.look = null; this.draw(); return; } this.select(null);
  }
  /** Tells the partner what is in hand, once the finger has been still for a moment. */
  private told = ''; private telling = 0;
  private tell() { if (G.solo) return; const u = this.open && this.me && !this.me.acted ? this.me : null, a = u && (this.aim || this.going), k = u ? [u.id, a?.x, a?.y].join() : ''; if (k === this.told) return; this.told = k; clearTimeout(this.telling); this.telling = window.setTimeout(() => G.sel(u?.id, a?.x, a?.y), 180); }
  /** Where the partner's finger is. */
  mate() { const w = G.world, m = G.mate, u = unit(m?.u), on = this.b?.phase === 0 && !!u && alive(u) && !u.acted && u.owner !== G.you; w.setOverlay('mate', !on ? [] : m!.x === undefined ? [u!] : [u!, { x: m!.x, y: m!.y! }]); }
  hover(p: Pt | null) { const w = G.world; w.setOverlay('cursor', p ? [p] : []); if (this.aim || this.going || !this.me || !this.open) return; if (p && !this.mode && this.reach.has(key(p.x, p.y)) && !this.me.moved) w.setOverlay('path', pathOf(this.reach, p.x, p.y).slice(1)); else w.setOverlay('path', []); }
  /** Closing somebody's card brings the camera back to whoever is about to act. */
  private back() { if (this.me && this.open && !G.world.byHand) this.see(this.me); }
  inspect(t: Unit | null) { if (!t && this.look) this.back(); this.look = t && this.look !== t.id ? t.id : null; if (t) sfx('elige'); this.aim = null; this.going = null; this.draw(); }
  private known: { s: unknown; t: Map<string, Pt[]>; d: Map<string, ReturnType<typeof dread>> } = { s: null, t: new Map(), d: new Map() };
  private fresh() { if (this.known.s !== G.s) this.known = { s: G.s, t: new Map(), d: new Map() }; return this.known; }
  /** Where an enemy could hurt somebody on its next turn. Worked out once for each state of the fight. */
  threat(e: Unit): Pt[] { const k = this.fresh().t; if (!k.has(e.id)) k.set(e.id, [...threat(this.ctx(), e).values()]); return k.get(e.id)!; }
  /** And how badly, one line for each of ours it can reach. */
  dread(e: Unit) { const k = this.fresh().d; if (!k.has(e.id)) k.set(e.id, dread(this.ctx(), e)); return k.get(e.id)!; }

  /** Everybody on the other side who could reach one of ours, the worst of them first. */
  menace(u: Unit): Unit[] { const l = run()!.units.filter(e => e.team === 1 && alive(e)), n = (e: Unit) => this.dread(e).filter(q => q.u.id === u.id).reduce((s, q) => s + q.dmg * q.hits, 0); return l.filter(n).sort((a, b) => n(b) - n(a)); }
  /** The worst that could happen to one of ours if all of them went for the same one: a number only when it would be the end. */
  peril(u: Unit): number {
    const b = this.b; if (!b || b.phase !== 0 || u.team || !alive(u)) return 0; let n = 0;
    for (const e of run()!.units) if (e.team === 1 && alive(e)) for (const q of this.dread(e)) if (q.u.id === u.id) n += q.dmg * q.hits;
    for (const t of b.tele) if (t.tiles.some(p => p.x === u.x && p.y === u.y)) n += blow(this.ctx(), t, u);
    return n >= u.hp + (u.st.find(s => s.id === 'shield')?.p || 0) ? n : 0;
  }
  // ───────── drawing ─────────
  draw() {
    const w = G.world, r = run(), u = this.me; if (!r || !w?.room) return; const K = ['move', 'attack', 'prop', 'heal', 'path', 'area', 'areaheal', 'select', 'dim', 'gold', 'risk', 'thin', 'thick'] as const; if (!r.battle) { w.clearOverlays([...K, 'mate']); this.onChange(); return; }
    let mv: Pt[] = [], at_: Pt[] = [], hl: Pt[] = [], path: Pt[] = [], ar: Pt[] = [], ah: Pt[] = [], se: Pt[] = [], dim: Pt[] = [], gold: Pt[] = [];
    if (u && this.open && !u.acted) {
      se = [u]; const sk = this.item ? null : skillOf(u, this.mode || 'attack'), good = this.mode === 'toss' || (this.item ? !ITEMS[this.item.id].use!.throwDmg : sk && sk.kind !== 'attack' && sk.target !== 'enemy' && sk.target !== 'tile');
      if (!this.mode) { mv = this.stops(u).filter(s => !same(s, u)); if (u.moved) mv = []; } if (good) hl = this.targets; else at_ = this.targets; if (!this.mode && !this.going && weapon(u).min <= 1) { gold = this.duets(u); mv = mv.filter(p => !gold.some(q => same(p, q))); } if (this.mode === 'toss' && !this.aim) { gold = this.lanes; hl = hl.filter(p => !gold.some(q => same(p, q))); }
      const a = this.aim; if (a) { mv = []; dim = a.stands.filter(s => !same(s, a.stand)); if (!same(a.stand, u)) { path = pathOf(this.reach, a.stand.x, a.stand.y).slice(1); se = [u, a.stand]; } if (a.land) se = [...se, a.land]; const gd = a.kind === 'use' || a.kind === 'toss' || (a.kind === 'item' ? !ITEMS[a.item!.id].use!.throwDmg : a.skill!.kind !== 'attack' && a.skill!.target !== 'enemy'); if (gd) ah = a.cells; else ar = a.cells; const rest = a.kind === 'item' ? this.targets.filter(q => !a.cells.some(z => same(z, q)) && !same(q, u)) : []; hl = gd ? rest : []; at_ = gd ? [] : rest; }
      if (this.going) path = pathOf(this.reach, this.going.x, this.going.y).slice(1);
      if (this.mode === 'face') { mv = []; at_ = []; }
    }
    let thin: Pt[] = [], thick: Pt[] = []; const L = unit(this.look); if (L && L.team === 1) { at_ = this.threat(L); mv = []; hl = []; } else if (this.danger && !this.mode && !this.aim) { const d = new Map<number, Pt & { n: number }>(); r.units.filter(q => q.team === 1).forEach(e => this.threat(e).forEach(p => { const k = key(p.x, p.y), q = d.get(k); if (q) q.n++; else d.set(k, { x: p.x, y: p.y, n: 1 }); })); const l = [...d.values()], two = l.some(p => p.n < 2) && l.some(p => p.n > 1); at_ = two ? [] : l; if (two) { thin = l.filter(p => p.n < 2); thick = l.filter(p => p.n > 1); } /* paler where only one of them could get to */ }
    const thing = (p: Pt) => !L && !this.danger && !unitOn(p) && !!BREAKABLE[at(r.scene.map, p.x, p.y)?.o as 'crate']; const hot = new Set((r.battle.tele || []).flatMap(t => (t.how === 'share' || t.on === u?.id ? [] : t.tiles.map(p => key(p.x, p.y))))); w.setOverlay('move', mv.filter(p => !hot.has(key(p.x, p.y)))); w.setOverlay('risk', mv.filter(p => hot.has(key(p.x, p.y)))); if (gold.length && !this.aim) se = []; /* one golden tile at a time */ w.setOverlay('attack', at_.filter(p => !thing(p))); w.setOverlay('prop', at_.filter(thing)); w.setOverlay('thin', thin); w.setOverlay('thick', thick); w.setOverlay('heal', hl); w.setOverlay('path', path); w.setOverlay('area', ar); w.setOverlay('areaheal', ah); w.setOverlay('select', se); w.setOverlay('dim', dim); w.setOverlay('gold', gold);
    setTargets(new Set(this.aim ? this.aim.rows.map(q => q.u.id) : [])); this.tell(); this.mate(); this.onChange();
  }
  /** Called whenever a new state settles on screen. */
  settle(ready: boolean) {
    const back = ready && !this.ready; this.ready = ready; const b = this.b; if (!b) { this.sel = null; this.aim = null; this.mode = ''; this.going = null; this.look = null; this.item = null; this.turn = ''; this.draw(); return; }
    const u = this.me; if (this.look && !unit(this.look)) this.look = null; const t = run()!.scene.id + '/' + b.turn + '/' + b.phase;
    if (!this.open) { this.draw(); return; }
    if (t !== this.turn) { this.turn = t; this.acted = null; const l = this.todo(); const w = G.world, hid = l[0] && w.screen(w.wx3(l[0].x, l[0].y)).x < 84; this.select(l[0]?.id || null, w.byHand || hid); return; } // nobody starts their turn behind the portraits
    if (this.sel && (!u || !alive(u) || u.acted || !mine(u))) { const auto = this.acted === this.sel; this.acted = null; const l = this.todo(); if (auto && l.length) calm('#abajo .fila', 500); /* whoever was still tapping was not talking to the next one */ this.select(auto && l.length ? l[0].id : null); return; }
    if (u && this.mode === 'toss') { // whatever the other one was doing, this throw is still on unless its friend has gone
      const at_ = this.aim, id = this.tossed; this.mode = ''; this.aim = null; this.reach = this.moves(u); if (this.tossable().some(q => q.id === id)) { this.startToss(id!, true); if (at_ && this.targets.some(q => same(q, at_))) this.planToss(at_, true); return; } toast(`${unit(id)?.name || 'Your friend'} isn’t next to you anymore`, 'boots');
    }
    if (u && this.mode.startsWith('duo_') && !this.pairs().some(q => q.sk.id === this.mode)) { this.mode = ''; this.aim = null; toast((run()!.spark || 0) < SPARK ? 'You’ve just done that one together' : 'You can’t do that together right now', 'link'); } // the other one was faster, or fell
    if (u && this.item && !run()!.bag.some(q => q.uid === this.item!.uid)) { this.item = run()!.bag.find(q => q.id === this.item!.id) || null; if (!this.item) { this.aim = null; this.mode = ''; toast('That was the last one', 'bag'); } } // the other one got there first
    if (u) { const keep = this.aim, m = this.mode, it = this.item, g = this.going; this.reach = this.moves(u); this.targets = this.findTargets(u, m && m !== 'face' && m !== 'bolsa' ? m : 'attack'); if (keep && keep.kind !== 'use') { this.mode = m; this.item = it; if (!this.plan(same(keep, u) ? u : keep, keep.stand)) this.aim = null; } if (g && !this.reach.has(key(g.x, g.y))) this.going = null; if (back && !this.aim && !G.world.byHand) this.see(this.going || u); } // the camera went to look at somebody else's blow
    this.draw();
  }
}
export const unitOn = (p: Pt) => run()?.units.find(u => u.x === p.x && u.y === p.y);
export const B = new BattleCtl();
export { DIRS };
