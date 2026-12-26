import { night } from '../art/tex';
import { area, maxHp, skillOf, weapon } from '../../shared/combat';
import { DUOS, ITEMS, SETS, SKILLS, STATUS } from '../../shared/content';
import { beacons, shelter } from '../../shared/content/bosses';
import { DIRS, at, dirTo, haven } from '../../shared/grid';
import type { Ev, Pt, Telegraph, Tile, Unit } from '../../shared/types';
import story from '../../shared/content/story.json';
import { buzz, duck, music, sfx } from '../audio';
import { bite, caught, fishingOpen } from '../ui/fish';
import { pointed, posers, rattled } from '../ui/panels';
import { prank, shoot, snap, together } from '../ui/photo';
import { vignette } from '../art/vignette';
import { wins } from '../ui/dom';
import { verdict } from '../ui/duel';
import { highFive, slap } from '../ui/five';
import { moveName } from '../ui/bits';
import { struck } from '../ui/naming';
import { jolt, treatOpen } from '../ui/treat';
import { banner, cine, cineOpen, curtain, cutin, gleam, splat, toast, wave } from '../ui/show';
import { arc, freeze, hop, lunge, pace, pose, slide, tween, wait, walk } from './anim';
import { cfg, G, online, run, View } from './app';
import * as brace from './brace';
import * as fx from './fx';
import type { UnitView } from '../render/world';
import { emoteFx, floatText, hush, maxOf, say, clearTags } from './tags';

const DMG: Record<string, string> = { fuego: '#ff9a4a', hielo: '#a8e4ff', rayo: '#ffe860', viento: '#a8f0d8', tierra: '#e0b078', luz: '#fff0b0', sombra: '#c890ff', poison: '#a8e070', fall: '#f0c8a0' };
/** Plays what the server says happened, in order, and only then shows the resulting state. */
const tune = (r: NonNullable<View['run']>) => music(r.scene.map.biome, r.battle ? (r.battle.kind === 'boss' ? 'boss' : 'fight') : '');
/** The tiles that a guardian fight lights up for this turn. */
const w0 = (id: string) => run()?.units.find(u => u.id === id);
const lit = (r: NonNullable<View['run']>) => (r.battle?.obj.k === 'escape' ? haven(r.scene.map, r.battle.obj) : r.battle?.coming ? r.battle.coming : r.battle ? beacons({ map: r.scene.map, units: r.units, battle: r.battle, rng: null as any, ev: [] }) : []);
export class Director {
  q: { ev: Ev[]; s: View }[] = []; busy = false; block = false; /** a story has just closed whatever was open */ told = false; onState: () => void = () => {}; private loaded = ''; private gen = 0;
  /** The line is back. A phone that slept with it open has a pile of old news, and nobody wants to sit through it. */
  back() { this.anew = true; if (this.q.length > 3) { this.q.length = 0; this.tale = ''; } }
  private anew = false; private tale = '';
  push(ev: Ev[], s: View) {
    const told = (e: Ev) => (e.e === 'cine' ? JSON.stringify(e.lines) : ''); if (this.anew) { this.anew = false; ev = ev.filter(e => !told(e) || told(e) !== this.tale); } /* what they were reading when the line dropped comes again */ this.tale = ev.map(told).filter(Boolean).at(-1) || this.tale;
    // some things can't wait for whatever this phone is still showing: the other one is counting too
    for (const e of ev) {
      if (e.e === 'photo' && e.p >= 0) { if (e.p !== G.you && (cineOpen() || (this.busy && run()?.battle))) toast(`${G.s?.players[e.p]?.name} took a picture while you were busy`, 'camera'); else void shoot(e); }
      else if (e.e === 'brace') { if (e.p !== G.you) brace.show(e.u, story.together.brace.friend[e.u.charCodeAt(e.u.length - 1) % story.together.brace.friend.length], e.p); }
      else if (e.e === 'snap') snap(e.ms); else if (e.e === 'prank') prank(e.p, e.k, e.big);
      else if (e.e === 'emote' && (e.k === 'gift' || e.k === 'ready')) { if (w0(e.u)?.owner !== G.you) { if (e.k === 'gift') emoteFx(e.u, e.k); rattled(e.k === 'ready'); } this.early.add(e); }
      else if (e.e === 'emote' && document.body.classList.contains('posando')) { this.early.add(e); emoteFx(e.u, e.k); }
    }
    this.q.push({ ev, s }); if (!this.busy) void this.loop();
  }
  reset() { document.body.classList.remove('caido', 'ganado'); this.fallen = undefined; this.q = []; this.loaded = ''; this.gen++; clearTags(); }
  private async loop() {
    this.busy = true; const g = this.gen;
    while (this.q.length && g === this.gen) { const b = this.q.shift()!; pace.v = document.hidden ? 50 : this.q.length > 5 ? 4 : this.q.length > 2 ? 2 : 1; try { await this.play(b.ev, b.s); } catch (e) { console.error('escena', e); } if (g !== this.gen) break; try { this.apply(b.s); } catch (e) { console.error('estado', e); } }
    this.block = false; this.busy = false; brace.phase(false); pace.v = 1; if (this.q.length) { void this.loop(); return; } this.onState();
  }
  private roomKey(s: View) { const r = s.run; return r ? [r.n, r.area, r.room].join('/') : ''; }
  private async play(ev: Ev[], s: View) {
    const inBattle = !!run()?.battle || !!s.run?.battle, enemy = ev.some(e => e.e === 'phase' && e.p === 1); this.block = enemy || ev.some(e => e.e === 'cine' || e.e === 'scene' || (e.e === 'back' && e.p === G.you)); if (enemy) brace.phase(true); if (this.block) this.onState();
    let scened = false; if (!this.loaded && s.run && ev.some(e => e.e === 'cine' || (e.e === 'back' && e.p === G.you))) this.load(s); // whoever comes back in the middle of a story hears it in its place
    this.plan = ev; this.now = 0; this.end = this.closing(ev, s);
    const g = this.gen; for (const e of ev) { if (g !== this.gen) return; this.now++; if (e.e === 'scene') { if (!scened) { scened = true; if (this.roomKey(s) !== this.loaded) await curtain(() => this.load(s)); else this.syncUnits(s); } continue; } await this.one(e, s, inBattle); }
    if (enemy) brace.phase(false); this.leave(); document.body.classList.remove('caido', 'ganado');
  }
  private plan: Ev[] = []; private now = 0; /** the event in which the last enemy of a fight is hit */ private end = -1;
  /** The same blow is about to land on somebody else too. */
  private also(id: string) { for (const q of this.plan.slice(this.now)) { if (q.e === 'dmg' || q.e === 'miss') return q.u !== id; if (!['st', 'float', 'die', 'down'].includes(q.e)) return false; } return false; }
  private closing(ev: Ev[], s: View) {
    const n = ev.findIndex(e => e.e === 'banner' && e.kind === 'win'); if (n < 0 || s.run?.units.some(u => u.team === 1)) return -1; const d = ev.slice(0, n).filter(e => e.e === 'die').at(-1), v = d && G.world.units.get(d.u); if (!d || !v || (v.u as Unit).boss) return -1;
    const hit = ev.slice(0, ev.indexOf(d)).filter(e => e.e === 'dmg' && e.u === d.u).at(-1); return hit ? ev.indexOf(hit) : -1;
  }
  /** The blow that ends a fight: everything stops for an instant, and then takes its time. */
  private last(v: UnitView) {
    const w = G.world, by = this.plan.slice(0, this.now).filter(e => e.e === 'act').at(-1), u = by && w.units.get(by.u), c = !u || u.team ? 0xfff0c0 : u.owner === G.you || G.solo ? 0xffc850 : 0x58d0ff; document.body.classList.add('ganado'); duck(0.1, 3); sfx('remate');
    w.lookAt(v.x, v.y, 0.8); if (!cfg.calm) { w.zoomT = Math.max(6, w.zoomT * 0.78); w.punch = 1; w.shakeAmt = 0.4; w.flashScreen(0xfff4d0, 0.35); freeze(0.17); pace.slow = 0.35; setTimeout(() => { pace.slow = 1; }, 620); }
    fx.ring(w, v, c, 2.2, 0.5); fx.puff(w, v, c, 34, { speed: 4.2, up: 3, life: 0.8, size: 0.11 }); if (navigator.vibrate) navigator.vibrate([30, 40, 70]);
  }
  private early = new WeakSet<Ev>(); private fallen?: UnitView;
  /** The guardian stays where it fell until its story has been told. */
  private leave() { const v = this.fallen, w = G.world; if (!v) return; this.fallen = undefined; v.lying = false; v.dead = 0.9; if (w.units.get(v.id) !== v) return; sfx('muere'); fx.beam(w, v, 0xfff0b0, 1.3, 2); fx.puff(w, v, 0xffe8b0, 34, { speed: 1.4, up: 3, grav: -0.8, life: 1.1, size: 0.1 }); setTimeout(() => { if (w.units.get(v.id) === v) w.removeUnit(v.id); }, 900); }
  // ───────── state ─────────
  private load(s: View) {
    const r = s.run!; G.s = s; night.heads = r.odd === 'heads'; G.world.setRoom(r.scene as any); clearTags(); this.loaded = this.roomKey(s); G.world.map.dark = r.scene.map.dark; r.scene.npcs.forEach(n => G.world.addUnit(n, true)); this.syncUnits(s); const h = r.units.find(u => u.kind === 'hero' && u.owner === G.you) || r.units[0]; if (h && (r.battle || G.world.el.clientWidth < 700 || G.world.el.clientHeight < 500)) { if (r.battle) { this.frame(); setTimeout(() => { if (!G.world.byHand && !this.busy) this.frame(); }, 350); /* and again when the panels are up, because they take up room */ } else { const m = r.scene.map, i = m.tiles.findIndex(t => t.o === 'fire' || t.o === 'chest'), k = i < 0 ? 0 : 0.42; G.world.lookAt(h.x + (i % m.w - h.x) * k, h.y + (Math.floor(i / m.w) - h.y) * k); } G.world.focus.copy(G.world.focusT); }
    tune(r); this.lights(lit(r)); this.warn(r.battle?.tele || []); this.onState();
  }
  /** Everybody who is still standing, inside what the panels leave free. */
  private frame() { const r = run(); if (r?.battle) G.world.fit(r.units.filter(u => !u.down)); }
  /** Orange is where it hurts. Pink is where standing helps. */
  private warn(l: Telegraph[]) { const r = run(), us = [...G.world.units.values()].filter(v => !v.npc && !v.dead).map(v => ({ ...(v.u as Unit), x: Math.round(v.x), y: Math.round(v.y) })); G.world.setOverlay('tele', l.filter(t => t.how !== 'share').flatMap(t => t.tiles)); G.world.setOverlay('share', r?.battle && l.some(t => t.how) ? shelter({ map: G.world.map, units: us, battle: { ...r.battle, tele: l }, rng: null as any, ev: [] }) : []); }
  private syncUnits(s: View) {
    const w = G.world, r = s.run; if (!r) return; const ids = new Set(r.units.map(u => u.id)); r.scene.npcs.forEach(n => ids.add(n.id)); for (const [id, v] of w.units) if (!ids.has(id) && !v.dead) w.removeUnit(id);
    for (const u of r.units) { const v = w.syncUnit(u)!; v.hpShown = u.hp; v.maxShown = u.team ? Math.max(u.base.hp, maxOf(u)) : maxHp(u); v.owner = u.owner; v.nap = !!u.flags?.asleep; if (u.down || v.nap) { v.hold = (u.flags?.asleep || 0) > 1 ? 'sit' : 'down'; v.sitting = false; } else if (v.hold === 'down' || (v.hold === 'sit' && u.team)) v.hold = null; v.arm = !r.battle && u.kind === 'hero' && !G.solo && !!r.five?.by[u.owner] && !r.five.by.every(Boolean); w.snap(u.id, u.x, u.y, u.f); v.tint.setScalar(r.battle && r.battle.phase === 0 && u.team === 0 && u.acted && !u.down ? 0.55 : 1); if (u.st.some(q => q.id === 'frozen')) v.tint.setRGB(0.55, 0.85, 1.5); }
    for (const n of r.scene.npcs) { const v = w.units.get(n.id); if (!v) { const q = w.addUnit(n, true); if (n.snow) q.hold = 'idle0'; } else v.f = n.f; }
  }
  private apply(s: View) {
    G.s = s; if (!this.q.length) G.waiting = 0; /* otherwise the answer to this phone's own order is still on its way to the screen */ const r = s.run; if (!r) { this.loaded = ''; night.heads = false; this.onState(); return; } if (this.roomKey(s) !== this.loaded) { this.load(s); return; }
    const w = G.world, m = r.scene.map; w.room = r.scene; for (let i = 0; i < m.tiles.length; i++) { const a = w.map.tiles[i], b = m.tiles[i]; if (a.t !== b.t || a.h !== b.h || a.o !== b.o || a.s !== b.s) w.setTile(i % m.w, Math.floor(i / m.w), b); }
    w.map.dark = m.dark; w.setDark(m.dark ?? 0.5); this.syncUnits(s); this.warn(r.battle?.tele || []); w.setOverlay('exit', r.scene.cleared && !r.battle ? r.scene.exits : []); this.lights(lit(r)); tune(r); this.onState();
  }
  private lights(l: Pt[]) { const w = G.world, k = (a: Pt[]) => a.map(p => p.x + ',' + p.y).join(); if (k(l) === k(w.glints)) return; w.glints = l; w.setOverlay('light', l); const o = run()?.battle?.obj; (o?.k === 'escape' ? [o] : l).forEach(p => fx.pillar(w, p)); }
  // ───────── one event ─────────
  /** The last effect that was announced: one that falls on several people at once is only named over the first. */
  private said = { id: '', at: 0 };
  /** While the enemies move, the picture holds still for as long as everything can be seen: somebody may be about to put a finger on it. */
  private steady(p: Pt) { const w = G.world, W = w.el.clientWidth, H = w.el.clientHeight, J = document.getElementById('jefe')!.getBoundingClientRect(), v = w.wx3(p.x, p.y), a = w.screenT(v); v.y += 1.6; const b = w.screenT(v); return brace.foes.on && W < 900 && a.x > 70 && a.x < W - 50 && a.y < H - 58 && b.y > Math.max(84, J.height ? J.bottom + 8 : 0); }
  private follow(p: Pt, k = 0.55) { if (this.steady(p)) return; const w = G.world, q = w.screen(w.wx3(p.x, p.y)), W = w.el.clientWidth, H = w.el.clientHeight; if (W < 900 || q.x < W * 0.15 || q.x > W * 0.85 || q.y < H * 0.18 || q.y > H * 0.75) { w.lookAt(p.x, p.y, W < 900 ? Math.max(k, 0.7) : k); if (run()?.battle) this.clear(p); } }
  /** Whatever the other one does has to be seen, also behind the card this player is reading. */
  private clear(p: Pt) {
    const w = G.world, W = w.el.clientWidth, H = w.el.clientHeight, R = document.getElementById('abajo')!.getBoundingClientRect(), J = document.getElementById('jefe')!.getBoundingClientRect(), free = R.height < 64, side = !free && R.left > W * 0.3; if (!free && !side && R.top < 260) return;
    w.reveal([p], { l: side || H < 500 ? 112 : 70, t: Math.max(100, J.height ? J.bottom + 26 : 0), r: side ? R.left - 20 : W - 60, b: side ? H - 30 : free ? H - 70 : R.top - 24 });
  }
  private async one(e: Ev, s: View, inBattle: boolean): Promise<void> {
    const w = G.world, v = 'u' in e ? w.units.get((e as any).u) : undefined;
    switch (e.e) {
      case 'move': { if (!v) return; const p = e.path[e.path.length - 1];
        if (!inBattle) { void walk(w, e.u, e.path, 5.4, () => sfx('paso', 0.4)).then(() => { if (!v.moving) v.f = e.f; }); return; }
        if (e.path.length === 1) { const far = Math.abs(p.x - v.x) + Math.abs(p.y - v.y); sfx('salto'); if (far > 0) await arc(w, v, p, 0.3, far > 1 ? 1.4 : 0.4); v.f = e.f; return; }
        if (v.team === 1 || v.owner !== G.you) this.follow(p); const big = !!(v.u as Unit).boss; /* something that size takes its time, and everybody feels it */ await walk(w, e.u, e.path, big ? 4.2 : 7.5, () => { sfx('paso', big ? 1 : 0.5); if (big && !cfg.calm) w.shakeAmt = Math.max(w.shakeAmt, 0.1); }); v.f = e.f; return; }
      case 'face': if (v) v.f = e.f; return;
      case 'act': return DUOS[e.skill] && v && this.mate ? this.together(e, v, this.mate) : this.act(e, v);
      case 'duo': { const m = w.units.get(e.by); if (!v || !m) return; this.mate = m; w.clearOverlays(['move', 'attack', 'path', 'select', 'cursor', 'dim', 'heal', 'areaheal']); for (const q of [v, m]) { pose(q, 'cast', 1.6); fx.ring(w, q, q.owner !== G.you ? 0x58d0ff : 0xffc850, 1.6, 0.6); fx.sparkle(w, q, q.owner !== G.you ? 0x9ae0ff : 0xffe08a, 16); } duck(0.25, 2.2); sfx('junta'); if (navigator.vibrate) navigator.vibrate([20, 40, 20]); highFive(); if (G.solo || v.owner === G.you) struck(e.skill); /* one of them gets to name it, and the other one can change it in the journal */ await wait(cutin(v.u as Unit, m.u as Unit, moveName(e.skill))); return; }
      case 'five': { const m = w.units.get(e.by); slap(); if (!v || !m) return; sfx('palmada'); for (const q of [v, m]) { void hop(q, 1); fx.sparkle(w, q, q.owner !== G.you ? 0x9ae0ff : 0xffe08a, 18); floatText(q.id, 'High five!', 'bien'); } if (navigator.vibrate) navigator.vibrate(40); return; }
      case 'duel': await verdict(e, wait); return;
      case 'dmg': { if (!v) return; v.hpShown = e.hp; if (!e.n) return; const el = e.el as string | undefined; floatText(e.u, String(e.n), e.crit ? 'crit' : 'dano', e.crit ? undefined : v.team === 0 ? '#ff9c90' : DMG[el || ''] || '#fff6e0'); pose(v, 'hurt', 0.28); v.flash = 1; v.shake = 0.25; sfx(e.crit ? 'critico' : 'golpe'); freeze(e.crit ? 0.11 : 0.05); const p = { x: v.x, y: v.y }; if (el && !['fall', 'poison', 'fuego', 'hielo', 'rayo', 'luz', 'sombra', 'tierra', 'viento'].includes(el)) fx.puff(w, p, 0xffffff); else fx.puff(w, p, e.crit ? 0xffe070 : 0xfff0d0, e.crit ? 22 : 9, { speed: e.crit ? 4 : 2.4, up: 1.6, life: 0.35, size: 0.075 });
        if (e.crit) { w.shakeAmt = 0.35; if (!cfg.calm) { w.punch = 1; w.lookAt(p.x, p.y, 0.25); } if (!cfg.calm) w.flashScreen(0xfff4d0, 0.28); if (navigator.vibrate) navigator.vibrate(30); } if (v.team === 0) brace.landed(e.u); if (this.now - 1 === this.end) { this.last(v); await wait(0.3); return; } await wait(this.also(e.u) ? (e.crit ? 0.16 : 0.07) : e.crit ? 0.42 : 0.24); return; }
      case 'miss': { if (!v) return; floatText(e.u, 'Miss', 'falla'); sfx('fallo'); if (v.team === 0) brace.landed(e.u); const r = DIRS[(v.f + 1) % 4], x0 = v.x, y0 = v.y; await tween(0.22, k => { const a = Math.sin(k * Math.PI) * 0.35; v.x = x0 + r.x * a; v.y = y0 + r.y * a; }); v.x = x0; v.y = y0; return; }
      case 'heal': { if (!v) return; v.hpShown = e.hp; floatText(e.u, '+' + e.n, 'cura'); fx.sparkle(w, { x: v.x, y: v.y }, 0x90f0a0); sfx('cura'); if (inBattle) await wait(0.2); return; }
      case 'st': { if (!v || e.id === 'used') return; const d = STATUS[e.id]; if (!d) return; const u = v.u as Unit; u.st = [...(u.st || []).filter(q => q.id !== e.id), ...(e.on ? [{ id: e.id, n: e.n || 1, ...(e.p ? { p: e.p } : {}) }] : [])]; if (e.on) { const again = this.said.id === e.id && Date.now() - this.said.at < 900; this.said = { id: e.id, at: Date.now() }; if (!again) { floatText(e.u, d.name, d.good ? 'bien' : 'mal'); sfx(d.good ? 'bien' : 'mal'); } if (e.id === 'frozen') { v.tint.setRGB(0.55, 0.85, 1.5); fx.chunks(w, v, 0x9fe0ff, 4, 0.4); } if (d.good) fx.ring(w, v, 0xffe08a, 0.8); if (!this.also(e.u)) await wait(0.12); } else if (e.id === 'frozen') { v.tint.setScalar(1); fx.puff(w, v, 0xc8f0ff, 12); } return; }
      case 'push': { if (!v) return; sfx('empuje'); if (e.void) { await slide(w, v, { x: e.x, y: e.y }, 0.18); sfx('caida'); const h0 = v.h; await tween(0.45, k => { v.h = h0 - k * k * 14; }); if (v.team === 1) { floatText(e.u, 'Into the void', 'crit'); v.dead = 1.6; } return; } const from = { x: v.x, y: v.y }; if (from.x !== e.x || from.y !== e.y) fx.puff(w, from, 0xcfc4b0, 10, { speed: 1.4, up: 0.8, size: 0.1 }); await slide(w, v, { x: e.x, y: e.y }, e.fall >= 2 ? 0.34 : 0.2); if (e.fall < 2) { if (from.x !== e.x || from.y !== e.y) fx.puff(w, e, 0xcfc4b0, 10, { speed: 1.4, up: 0.8, size: 0.1 }); } else { fx.puff(w, e, 0xb0a090, 16, { speed: 2, up: 1, size: 0.12 }); w.shakeAmt = 0.18; sfx('caida'); } return; }
      case 'down': { if (!v) return; v.hold = 'down'; v.hits++; v.hpShown = 0; sfx('derrota'); fx.puff(w, v, 0x8a7a9a, 12); if (v.team === 0) toast(v.owner === G.you && (v.u as Unit).kind === 'hero' && !G.solo ? `You’re down. ${s.run?.vows?.includes('down') ? 'Only a feather can get you up' : 'Somebody next to you has to help you up'}` : `${v.u.name} fell. ${s.run?.vows?.includes('down') ? 'Only a feather can get them up' : 'Stand next to them and tap them to help'}`, 'heal', 'malo'); await wait(0.5); return; }
      case 'die': { if (!v) return; v.hpShown = 0; if ((v.u as Unit).boss) { for (const q of [...wins]) q.close(); document.body.classList.add('caido'); this.warn([]); await this.finale(v); this.leave(); v.hold = 'down'; v.dead = 1; v.lying = true; this.fallen = v; sfx('caida'); fx.puff(w, v, 0xc0b0a0, 26, { speed: 2.4, up: 0.9, size: 0.12 }); await wait(1); return; } if (!v.dead) { v.dead = 0.9; v.hold = 'hurt'; } fx.puff(w, v, 0xc0a0ff, 22, { speed: 1.4, up: 2.6, grav: -0.6, life: 0.9, size: 0.09 }); sfx('muere'); await wait(0.22); const id = e.u; setTimeout(() => { const q = w.units.get(id); if (q === v) w.removeUnit(id); }, 900); return; }
      case 'up': { if (!v) return; v.hold = null; v.hpShown = e.hp; fx.beam(w, v, 0xffe8a0); sfx('levanta'); if (inBattle) await wait(0.4); return; }
      case 'tile': return this.tile(e.x, e.y, e.tile, e.why);
      case 'say': if (e.late) setTimeout(() => { if (G.world.units.has(e.u)) { say(e.u, e.text); sfx('voz'); } }, e.late); else { say(e.u, e.text); sfx('voz'); } return;
      case 'reply': if (e.p === G.you) G.ask = { k: e.k, at: Date.now(), text: e.text, no: e.no }; return;
      case 'phase': { if (e.p === 0) { const r = s.run, o = r?.battle?.obj; if (r && !w.byHand) w.fit([...r.units.filter(u => !u.down), ...(o?.k === 'escape' ? [o] : [])]); banner('Your turn', undefined, 'turn'); sfx('turno'); await wait(e.turn === 1 ? 0.2 : 0.4); } else { w.clearOverlays(['move', 'attack', 'area', 'path', 'select', 'cursor', 'dim', 'heal', 'areaheal']); if (!w.byHand && w.el.clientWidth < 900) w.fit((s.run && run() ? run()!.units : []).filter(u => !u.down), true); banner('Enemy turn', undefined, 'turnE'); sfx('turnoE'); await wait(0.5); } return; }
      case 'banner': { const goal = s.run?.battle?.obj; if (e.kind === 'battle' && goal?.k === 'escape') { w.lookAt(goal.x, goal.y, 1); setTimeout(() => { if (!w.byHand && s.run) w.fit([...s.run.units.filter(q => !q.down), goal]); }, 2200); } /* first, where to */ sfx(e.kind === 'win' ? 'victoria' : e.kind === 'boss' ? 'jefe' : e.kind === 'set' ? 'set' : e.kind === 'level' || e.kind === 'secret' ? 'nivel' : e.kind === 'strike' ? 'bolos' : e.kind === 'battle' ? 'batalla' : 'cinta'); if (e.kind === 'win' || e.kind === 'set' || e.kind === 'level') duck(0.15, e.kind === 'win' ? 2.2 : 1.6); if (e.kind === 'win') { for (const q of [...wins]) q.close(); document.body.classList.add('ganado'); w.clearOverlays(['move', 'attack', 'area', 'path', 'select', 'cursor', 'dim', 'heal', 'areaheal']); if (!w.byHand) w.fit(s.run?.units.filter(q => q.team === 0) || [], innerHeight >= 520 || innerHeight > innerWidth); const f = w.facing(); let i = 0; for (const q of w.units.values()) if (q.team === 0 && !q.npc && !(q.u as Unit).down) { q.f = f; q.hold = null; q.tint.setScalar(1); setTimeout(() => void hop(q, 3), 140 * i++); } } if (e.kind === 'set' && e.u && e.set && !fishingOpen() && !treatOpen() && !document.querySelector('.duelo')) { const who = s.run?.units.find(q => q.id === e.u); if (who) { await gleam(who, e, SETS[e.set].color); return; } } const d = banner(e.text, e.sub, e.kind || 'small'); if (e.kind === 'win' && !G.solo && s.run?.five && !s.run.five.by.some(Boolean) && online(1 - G.you)) highFive(4200); await wait(d); return; }
      case 'spawn': { if (w.units.has(e.unit.id)) return; this.follow(e.unit); fx.beam(w, e.unit, 0xa070ff, 0.6); sfx('aparece'); await wait(0.2); const q = w.addUnit(e.unit); q.maxShown = Math.max(e.unit.base.hp, e.unit.hp); await wait(0.25); return; }
      case 'nap': if (v) { v.hold = e.deep ? 'sit' : 'down'; v.nap = true; fx.puff(w, v, 0xc8d8ff, 14, { speed: 0.6, up: 1.6, grav: -0.3 }); sfx('caida', 0.5); } await wait(0.6); return;
      case 'tele': this.warn(e.list); if (e.soft) return; if (e.list.length) { sfx('amenaza'); e.list.forEach(t => floatText(t.by, t.name, 'nombre')); await wait(0.5); } return;
      case 'float': floatText(e.u, e.text, 'texto', e.color); if (inBattle) await wait(0.15); return;
      case 'cast': { if (v) { v.sitting = true; v.rest = 9; } sfx('cinta'); if (v?.owner === G.you) bite(e.ms, e); return; }
      case 'catch': fx.puff(w, e, 0x9ad8ff, 18, { speed: 1, up: 3, grav: 6 }); sfx('objeto'); if (v?.owner === G.you) caught(e); return;
      case 'lob': sfx('golpe', 0.6); if (e.p === G.you) { buzz(20); splat(); jolt(); } return;
      case 'toast': if (!G.solo && e.own?.[G.you] === '') return; if (e.tip && cfg.hints && !cfg.seen[e.tip]) return; /* a tip is about to say the same */ if (e.late) { setTimeout(() => void this.one({ ...e, late: 0 }, s, inBattle), e.late); return; } if (!((!G.solo && e.own?.[G.you]) || e.text)) return; /* only for the other one */ toast((!G.solo && e.own?.[G.you]) || e.text, e.icon, e.keep ? 'logro' : ''); if (e.keep) sfx('bien'); if (e.icon) sfx('objeto'); return;
      case 'shake': w.shakeAmt = cfg.calm ? 0 : Math.min(0.5, e.n / 20); return;
      case 'fx': return this.fx(e.k, e);
      case 'back': if (e.p === G.you) await cine([{ who: 'While you were away', text: e.text }]); return;
      case 'cine': for (const q of [...wins]) q.close(); /* nobody should miss a scene behind their bag */ this.told = true; await cine(e.lines, e.pic && run() ? vignette(e.pic.art, run()!.area, posers(), e.pic.after, e.pic.mood) : undefined, e.note); try { localStorage.setItem('eclipsia_told', G.code || 'solo'); } catch { /* private window */ } if (this.fallen) { this.leave(); await wait(0.7); } return;
      case 'snow': { const t = w.units.get(e.to); if (!v || !t) return; v.f = Math.abs(t.x - v.x) >= Math.abs(t.y - v.y) ? (t.x > v.x ? 0 : 2) : t.y > v.y ? 1 : 3; v.sitting = false; if (v.hold === 'down') v.shake = 0.2; else pose(v, 'hit', 0.3); sfx('lanza', 0.7); void fx.snowball(w, v, t, e.hit).then(() => { if (!e.hit) { sfx('paso'); return; } sfx('bola'); if (t.owner === G.you && !t.npc) { G.hit = Date.now(); this.onState(); } if (t.owner === G.you && !G.solo && (wins.length || cineOpen())) splat(); w.knock(t, v); pose(t, 'hurt', 0.35); t.shake = 0.25; t.sitting = false; if (navigator.vibrate && t.owner === G.you) navigator.vibrate(20); }); return; }
      case 'hold': if (!v) return; if (!e.end) { sfx('amenaza'); w.shakeAmt = cfg.calm ? 0 : 0.2; fx.beam(w, v, 0xb890ff, 1.1, 1); fx.puff(w, v, 0xb890ff, 20, { speed: 1.6 }); await wait(0.4); return; }
        this.lights([]); { const b = run()?.battle; if (b?.hold?.u === e.u) delete b.hold; } if (e.end === 'hurt') { sfx('amenaza'); fx.puff(w, v, 0xb890ff, 26, { speed: 3 }); return; } sfx('luz'); fx.beam(w, v, 0xffe070, 1.1, 1); { const b = w.units.get(e.by!); if (b) b.f = dirTo(b, v); fx.puff(w, v, 0xffe070, 30, { speed: 3 }); await arc(w, v, { x: v.x, y: v.y }, 0.35, 0.8); } return;
      case 'gift': { const t = w.units.get(e.to), a = v || e.from; if (!t || !a) return; if (v) { v.f = Math.abs(t.x - v.x) >= Math.abs(t.y - v.y) ? (t.x > v.x ? 0 : 2) : t.y > v.y ? 1 : 3; pose(v, 'hit', 0.3); } sfx('lanza', 0.8); this.gift(''); await fx.present(w, { x: a.x, y: a.y }, t); this.gift(e.to); sfx('sonajero'); pose(t, 'hurt', 0.3); t.shake = 0.3; if (t.owner === G.you && !t.team) buzz([20, 30, 20]); return; }
      case 'wriggle': { if (!v) return; v.shake = 0.25; sfx('paso', 1.5); fx.puff(w, v, 0xb890ff, 6, { speed: 1.4 }); floatText(e.u, '−1', 'texto', '#d8b8ff'); return; }
      case 'spots': this.lights(e.list); if (e.list.length) { sfx('luz'); e.list.forEach(p => fx.beam(w, p, 0xffe070, 1.1, 1)); } return;
      case 'photo': if (e.p >= 0 || document.hidden) return; if (e.prop) { const t = at(w.map, e.prop.x, e.prop.y); if (t) w.setTile(e.prop.x, e.prop.y, { ...t, o: 'lantern' }); w.clearOverlays(['move', 'attack', 'path', 'select', 'cursor', 'dim', 'heal', 'areaheal']); this.lights([]); w.lookAt(e.prop.x, e.prop.y); } await together(e); return;
      case 'point': if (e.p !== G.you) pointed(e.id, e.opt); return;
      case 'emote': if (this.early.has(e)) return; emoteFx(e.u, e.k); if (v && v.owner !== G.you && !G.solo) wave(e.u, e.k); sfx('cinta'); return;
      case 'ping': w.setOverlay('ping', [e]); fx.beam(w, e, e.p !== G.you ? 0x58d0ff : 0xffc850, 0.7, 0.5); sfx('ping'); setTimeout(() => w.setOverlay('ping', []), 1800); return;
    }
  }
  private mate: ReturnType<typeof G.world.units.get>;
  /** The strike that takes two. Both of them move, whoever it was that spent the turn. */
  private async together(e: Extract<Ev, { e: 'act' }>, a: NonNullable<ReturnType<typeof G.world.units.get>>, b: NonNullable<ReturnType<typeof G.world.units.get>>) {
    const w = G.world, to = { x: e.x, y: e.y }, k = e.skill, sk = DUOS[k], col = fx.EL[sk.el || ''], home = { x: b.x, y: b.y }, cells = area({ map: w.map, units: [], battle: null, rng: null as any, ev: [] }, sk, { x: Math.round(a.x), y: Math.round(a.y) }, to); a.f = e.f; this.follow(to, 0.8);
    const quake = (n: number, flash = 0.38) => { if (cfg.calm) return; w.shakeAmt = n; w.flashScreen(sk.el === 'fuego' ? 0xffd0a0 : sk.el === 'rayo' ? 0xe8f4ff : 0xfff6dc, flash); if (navigator.vibrate) navigator.vibrate([30, 30, 60]); };
    if (k === 'duo_ff') { // one from each side, the second one through the air
      const back = { x: to.x * 2 - Math.round(a.x), y: to.y * 2 - Math.round(a.y) }, land = at(w.map, back.x, back.y) && at(w.map, back.x, back.y)!.t !== 'void' ? back : home; sfx('salto'); pose(b, 'wind', 0.5); await arc(w, b, { x: (land.x + to.x) / 2, y: (land.y + to.y) / 2 }, 0.32, 2.4); pose(a, 'hit', 0.4); pose(b, 'hit', 0.4); void lunge(a, to, 0.6); sfx('tajo'); fx.slash(w, to, 0xffd070, 2); await wait(0.07); sfx('tajo'); fx.slash(w, to, 0x8fe0ff, 2.2); fx.ring(w, to, 0xffffff, 2, 0.4); quake(0.45); freeze(0.14); void wait(0.3).then(() => arc(w, b, home, 0.3, 1.2)); return;
    }
    for (const q of [a, b]) pose(q, 'cast', 0.6);
    if (k === 'duo_fl') { sfx('flecha'); fx.gust(w, b, a, 0xffe0a0); await wait(0.12); pose(a, 'hit', 0.4); sfx('lanza'); fx.gust(w, a, cells[cells.length - 1] || to, 0xffffff); quake(0.3, 0.3); for (const p of cells) { fx.slash(w, p, 0xffe8b0, 1.4); fx.puff(w, p, 0xfff0d0, 10, { speed: 3, up: 1.6 }); await wait(0.05); } return; }
    if (k === 'duo_fa') { sfx('conjuro'); fx.beam(w, to, 0xffa040, 0.7, 1); const p = w.wx3(to.x, to.y); for (let i = 0; i < 26; i++) w.parts.add({ x: p.x + Math.random() * 0.3, y: p.y + 7 + i * 0.12, z: p.z + Math.random() * 0.3, vy: -17, max: 0.55, size: 0.16, r: 2, g: 1, b: 0.4, floor: p.y }); await wait(0.42); sfx('explosion'); fx.boom(w, to); quake(0.5, 0.45); cells.forEach(q => { fx.hitFx(w, q, 'fuego'); fx.flames(w, q); }); await wait(0.15); return; }
    if (k === 'duo_ll') { for (const q of [a, b]) { sfx('flecha'); fx.beam(w, q, 0xfff0c0, 0.4, 0.4); await wait(0.1); } await wait(0.2); for (let r = 0; r < 3; r++) { sfx('flecha'); for (const p of cells) for (let i = 0; i < 2; i++) void this.drop({ x: p.x + Math.random() * 0.7 - 0.35, y: p.y + Math.random() * 0.7 - 0.35 }, 5.5, Math.random() * 0.12); await wait(0.13); } quake(0.35, 0.25); cells.forEach(p => fx.hitFx(w, p)); await wait(0.1); return; }
    if (k === 'duo_la') { sfx('conjuro'); fx.puff(w, b, 0xffe860, 14, { speed: 0.8, up: 2, grav: -1 }); fx.gust(w, b, a, 0xffe860); await wait(0.16); sfx('flecha'); await fx.shoot(w, a, to, 'arrow', 0xffe860); sfx('rayo'); fx.bolt(w, to); fx.bolt(w, to, 0xffffff); quake(0.35, 0.4); await wait(0.1); return; }
    sfx('luz'); for (const q of [a, b]) fx.beam(w, q, 0xffe8b0, 0.8, 0.8); await wait(0.25); fx.beam(w, to, 0xfff0c0, 1.4, 3.4); fx.ring(w, to, 0xffe8a0, 4, 0.8); sfx('explosion', 0.6); quake(0.3, 0.8); cells.forEach(p => { fx.sparkle(w, p, 0xffe8b0, 7); fx.hitFx(w, p, 'luz'); }); await wait(0.25); void col;
  }
  /** A guardian does not simply vanish: silence, the light escaping from it, and then one last blast. */
  private async finale(v: NonNullable<ReturnType<typeof G.world.units.get>>) {
    const w = G.world; v.hold = 'hurt'; duck(0, 6); this.follow(v, 1); w.zoomT = Math.max(6, w.zoomT * 0.8); freeze(0.4); await wait(0.1); const at = () => ({ x: v.x + Math.random() * 1.6 - 0.8, y: v.y + Math.random() * 1.6 - 0.8 });
    for (let i = 0; i < 5; i++) { v.flash = 1; v.shake = 0.3; const q = at(), p = w.wx3(Math.round(v.x), Math.round(v.y)); sfx(i % 2 ? 'cristal' : 'golpe'); w.parts.burst(p.x + q.x - v.x, p.y + 0.7 + Math.random() * 1.2, p.z + q.y - v.y, 26, [0xffe070, 0xff8a50, 0xfff4d0][i % 3], { speed: 3.4, up: 2.8, life: 0.7, size: 0.13, grav: 2 }); if (!cfg.calm) w.shakeAmt = 0.16 + i * 0.05; await wait(0.3 - i * 0.03); }
    sfx('explosion'); fx.boom(w, v); fx.beam(w, v, 0xfff0b0, 1.3, 2.4); fx.ring(w, v, 0xffe8a0, 3.4, 0.7); if (!cfg.calm) { w.flashScreen(0xfff8e0, 0.75); w.shakeAmt = 0.5; if (navigator.vibrate) navigator.vibrate([40, 60, 120]); } fx.sparkle(w, v, 0xffe070, 60);
  }
  /** The label changes hands when the present lands, not when the whole turn has been told. */
  private gift(u: string) { const h = run()?.battle?.hot; if (h) h.u = u; }
  private async fx(k: string, p: Pt) { const w = G.world; if (k === 'duet') { fx.ring(w, p, 0xffc850, 1.5, 0.45); fx.ring(w, p, 0x58d0ff, 1, 0.45); fx.sparkle(w, p, 0xffe8b0, 14); sfx('duo'); return; } if (k === 'light') { fx.beam(w, p, 0xffe070, 1.1, 1.6); fx.sparkle(w, p, 0xffe070, 24); sfx('luz'); if (!cfg.calm) w.flashScreen(0xfff4d0, 0.3); await wait(0.12); return; } if (k === 'level') { fx.beam(w, p, 0xffe070, 0.8, 1); fx.sparkle(w, p, 0xffe070, 22); fx.ring(w, p, 0xffe070, 1.2, 0.5); return; }
    if (k === 'shake') { const v = [...w.units.values()].find(q => Math.round(q.x) === p.x && Math.round(q.y) === p.y); if (v) { v.shake = 0.45; pose(v, 'cast', 0.5); } sfx('sonajero'); return; }
    if (k === 'chime') { sfx('campanada'); const v = [...w.units.values()].find(q => q.team === 1 && Math.round(q.x) === p.x && Math.round(q.y) === p.y); if (v) { v.shake = 0.4; pose(v, 'cast', 0.7); } for (let i = 0; i < 3; i++) setTimeout(() => fx.ring(w, p, 0xc890ff, 1.4 + i * 0.7, 0.7), i * 170); await wait(0.45); return; }
    if (k === 'dinner') { sfx('platos'); for (const v of w.units.values()) if (v.team === 0 && !v.npc) { v.sitting = true; v.rest = 7; fx.sparkle(w, v, 0xffd0a0, 10); } return; }
    if (k === 'bye') { if (!w.byHand) w.lookAt(p.x, p.y, 1); await wait(1.7); fx.puff(w, p, 0xe8e0f0, 26, { speed: 1.2, up: 1.4, size: 0.12, grav: -0.4 }); sfx('empuje'); return; }
    if (k === 'gift') { sfx('sonajero'); fx.sparkle(w, p, 0xffd76a, 18); return; }
    if (k === 'bang') { hush(); /* nobody wants to miss the numbers */ this.gift(''); sfx('explosion'); fx.bang(w, p); if (!cfg.calm) w.flashScreen(0xffe0b0, 0.4); await wait(0.35); return; }
    if (k === 'smoke') { sfx('fuego'); fx.puff(w, p, 0x3a3440, 30, { speed: 1, up: 1.4, size: 0.13, grav: -0.6 }); fx.sparkle(w, p, 0xff8a3c, 10); return; }
    if (k.startsWith('toy:')) { const o = k.slice(4); if (o === 'snowman') { sfx('cinta'); fx.puff(w, p, 0xffffff, 26, { speed: 1.8, up: 2.2, size: 0.12, grav: 4 }); } else if (o === 'rockets') { sfx('lanza'); fx.puff(w, p, 0xc8c0d0, 14, { speed: 0.9, up: 0.8, grav: -0.4 }); void fx.firework(w, p).then(() => { sfx('explosion', 0.45); setTimeout(() => sfx('cristal', 0.5), 160); }); } else if (o === 'well') { sfx('hielo'); fx.puff(w, p, 0x9ad8ff, 18, { speed: 1, up: 3, grav: 6, size: 0.09 }); } else if (o === 'xmas') { sfx('cascabel'); for (const c of [0xff6a5a, 0xffe070, 0x7af0a0, 0x7ac8ff]) fx.sparkle(w, p, c, 9); } else { sfx('cascabel'); fx.sparkle(w, p, 0xffe070, 20); } return; }
    if (k === 'boom') { sfx('explosion'); fx.boom(w, p); await wait(0.15); } else if (k === 'bolt') { sfx('rayo'); fx.bolt(w, p); await wait(0.1); } else if (k === 'burst') { sfx('cristal'); fx.beam(w, p, 0xc8b0ff, 0.4, 1.2); fx.puff(w, p, 0xd8c0ff, 24, { speed: 3.4, up: 2.4 }); await wait(0.12); } else if (k === 'blink') { sfx('sombra'); fx.puff(w, p, 0x6a30b0, 20, { grav: -1 }); } else if (k.startsWith('tele:')) { fx.hitFx(w, p, k.slice(5) || 'tierra'); } else if (k.startsWith('set:')) { sfx('set'); await fx.setFx(w, p, parseInt(SETS[k.slice(4)].color.slice(1), 16)); } }
  private async act(e: Extract<Ev, { e: 'act' }>, v?: ReturnType<typeof G.world.units.get>) {
    const w = G.world; if (!v) return; v.f = e.f; v.sitting = false; const u = v.u as Unit, to = { x: e.x, y: e.y }, el = e.el as string | undefined, col = fx.EL[el || ''] ?? 0xffffff; if (v.team === 1 || (v.owner !== G.you && !G.solo)) this.follow(to);
    if (e.skill === 'toss') { floatText(e.u, 'Hup!', 'nombre'); pose(v, 'wind', 0.16); await wait(0.16); pose(v, 'hit', 0.4); sfx('lanza'); return; }
    if (e.skill === 'item') { pose(v, 'cast', 0.4); await wait(0.15); if (to.x !== Math.round(v.x) || to.y !== Math.round(v.y)) { sfx('lanza'); await fx.shoot(w, v, to, 'flask', col); } return; }
    if (e.name) { floatText(e.u, e.name, 'nombre'); const same = Object.keys(STATUS).find(k => STATUS[k].name === e.name); if (same) this.said = { id: same, at: Date.now() + 700 }; /* once is enough */ }
    const sk = skillOf(u, e.skill) || SKILLS[e.skill], d = Math.abs(to.x - v.x) + Math.abs(to.y - v.y), wp = weapon(u), ic = u.gear?.weapon ? ITEMS[u.gear.weapon.id].icon : '';
    let cells: Pt[] = [to]; try { cells = area({ map: w.map, units: [], battle: null, rng: null as any, ev: [] }, sk, { x: Math.round(v.x), y: Math.round(v.y) }, to); } catch { /* keep the single tile */ }
    if (sk.kind !== 'attack') { pose(v, 'cast', 0.5); sfx(sk.kind === 'terrain' ? 'tierra' : 'conjuro'); fx.ring(w, v, sk.heal ? 0x90f0a0 : 0xffe08a, 0.9); await wait(0.28); for (const p of cells) if (sk.kind === 'support') { if (cells.length < 6) fx.sparkle(w, p, sk.heal ? 0x90f0a0 : 0xffe08a, 8); } if (cells.length >= 6) fx.ring(w, to, sk.heal ? 0x90f0a0 : 0xffe08a, 2.6, 0.5); return; }
    const magic = sk.stat === 'mag' || (sk.stat === 'weapon' && wp.stat === 'mag'), single = sk.shape === 'single', arrow = !magic && (ic === 'bow' || /arc|bow|h:arquero/.test(u.sprite || '')); 
    if (single && !magic && d <= 1.1) { pose(v, 'wind', 0.12); await wait(0.1); pose(v, 'hit', 0.26); sfx('tajo'); await lunge(v, to); fx.slash(w, to, col === fx.EL[''] ? 0xffffff : col, u.boss ? 1.6 : 1); if (el) { fx.hitFx(w, to, el); sfx(el); } return; }
    pose(v, magic ? 'cast' : 'wind', 0.34); if (magic) { fx.puff(w, v, col, 8, { speed: 0.6, up: 1.6, grav: -1 }); sfx('conjuro'); } await wait(magic ? 0.24 : 0.16);
    if (sk.shape === 'line') { sfx(el || 'tajo'); fx.gust(w, v, to, col); if (!magic) await lunge(v, to, 0.5); for (const p of cells) { fx.hitFx(w, p, el); if (!el) fx.slash(w, p); await wait(0.05); } return; }
    if (sk.shape.startsWith('self')) { pose(v, 'hit', 0.3); w.shakeAmt = Math.max(w.shakeAmt, 0.15); sfx(el || 'tajo'); fx.ring(w, v, col, 1.7, 0.35); for (const p of cells) if (p.x !== to.x || p.y !== to.y) { if (el) fx.hitFx(w, p, el); else fx.slash(w, p); } await wait(0.12); return; }
    if (e.skill === 'lluvia_flechas') { sfx('flecha'); for (const p of cells) { const h = 5; for (let i = 0; i < 3; i++) { const o = { x: p.x + Math.random() * 0.6 - 0.3, y: p.y + Math.random() * 0.6 - 0.3 }; void this.drop(o, h, i * 0.05); } } await wait(0.34); cells.forEach(p => fx.hitFx(w, p)); return; }
    if (d > 1.1 || magic) { const thrown = !!SKILLS[e.skill]?.thrown; sfx(arrow || !magic ? (thrown ? 'lanza' : 'flecha') : 'lanza'); if (el === 'rayo') { sfx('rayo'); fx.bolt(w, to); await wait(0.1); } else { await fx.shoot(w, v, to, thrown ? 'flask' : magic ? 'orb' : 'arrow', col); if (el) sfx(el); for (const p of cells) fx.hitFx(w, p, el); if (thrown && SKILLS[e.skill]?.status === 'poison') for (const p of cells) fx.puff(w, p, 0xa0c050, 10, { grav: -0.3, size: 0.14 }); } if (cells.length > 1) await wait(0.1); return; }
    await lunge(v, to); fx.slash(w, to);
  }
  private async drop(o: Pt, h: number, delay: number) { await wait(delay); const w = G.world, p = w.wx3(Math.round(o.x), Math.round(o.y)); for (let i = 0; i < 5; i++) w.parts.add({ x: p.x + o.x - Math.round(o.x), y: p.y + h - i * 0.25, z: p.z + o.y - Math.round(o.y), vy: -16, max: 0.3, size: 0.06, r: 1.2, g: 1.1, b: 0.8, floor: p.y }); }
  private async tile(x: number, y: number, t: Tile, why = '') {
    const w = G.world, p = { x, y }, old = at(w.map, x, y), v = [...w.units.values()].find(q => Math.round(q.x) === x && Math.round(q.y) === y);
    if (why === 'hitprop') { fx.puff(w, p, 0xb0a090, 10); sfx('madera'); return; }
    if (why === 'raise' || why === 'sink') { const h0 = old?.h ?? 0, tl = { ...t }; sfx('tierra'); w.shakeAmt = 0.2; fx.puff(w, p, 0xa09080, 18, { speed: 1.6, up: 1.5, size: 0.12 }); await tween(0.35, k => { w.setTile(x, y, { ...tl, h: h0 + (t.h - h0) * k }); if (v) v.h = h0 + (t.h - h0) * k; }); w.setTile(x, y, t); return; }
    w.setTile(x, y, t);
    if (why.startsWith('break:')) { const o = why.slice(6); sfx(o === 'crystal' ? 'cristal' : 'madera'); fx.puff(w, p, o === 'crystal' ? 0xc8b0ff : 0xb08050, 20, { speed: 2.6, up: 2.2, size: 0.11 }); await wait(0.1); } else if (why === 'open') { sfx('cofre'); fx.sparkle(w, p, 0xffe070, 30); fx.beam(w, p, 0xffe070, 0.7); await wait(0.3); } else if (why === 'seal') { sfx('sello'); fx.beam(w, p, 0x80d0ff, 0.8, 1); await wait(0.35); }
    else if (why === 'bloom') { sfx('cura'); fx.sparkle(w, p, 0xffc0e0, 24); } else if (why === 'shroom') { sfx('mal'); fx.puff(w, p, 0xa0c050, 18, { grav: -0.3, size: 0.13 }); } else if (why === 'trap') sfx('madera'); else if (why === 'collapse') { sfx('caida'); fx.puff(w, p, 0x8a6a4a, 20, { grav: 6 }); w.shakeAmt = 0.2; } else if (why === 'grow') fx.sparkle(w, p, 0xc0a0ff, 6); else if (why === 'melt' || why === 'freeze') fx.puff(w, p, 0xc8f0ff, 8);
  }
}
