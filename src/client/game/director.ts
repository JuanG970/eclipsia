import { area, maxHp, skillOf, weapon } from '../../shared/combat';
import { ITEMS, SETS, SKILLS, STATUS } from '../../shared/content';
import { DIRS, at } from '../../shared/grid';
import type { Ev, Pt, Tile, Unit } from '../../shared/types';
import { music, sfx } from '../audio';
import { banner, cine, curtain, toast } from '../ui/show';
import { arc, lunge, pace, pose, slide, tween, wait, walk } from './anim';
import { cfg, G, run, View } from './app';
import * as fx from './fx';
import { emoteFx, floatText, maxOf, say, clearTags } from './tags';

const DMG: Record<string, string> = { fuego: '#ff9a4a', hielo: '#a8e4ff', rayo: '#ffe860', viento: '#a8f0d8', tierra: '#e0b078', luz: '#fff0b0', sombra: '#c890ff', poison: '#a8e070', fall: '#f0c8a0' };
/** Plays what the server says happened, in order, and only then shows the resulting state. */
const tune = (r: NonNullable<View['run']>) => music(r.scene.map.biome, r.battle ? (r.battle.kind === 'boss' ? 'boss' : 'fight') : '');
export class Director {
  q: { ev: Ev[]; s: View }[] = []; busy = false; block = false; onState: () => void = () => {}; private loaded = ''; private gen = 0;
  push(ev: Ev[], s: View) { this.q.push({ ev, s }); if (!this.busy) void this.loop(); }
  reset() { this.q = []; this.loaded = ''; this.gen++; clearTags(); }
  private async loop() {
    this.busy = true; const g = this.gen;
    while (this.q.length && g === this.gen) { const b = this.q.shift()!; pace.v = document.hidden ? 50 : this.q.length > 5 ? 4 : this.q.length > 2 ? 2 : 1; try { await this.play(b.ev, b.s); } catch (e) { console.error('escena', e); } if (g !== this.gen) break; try { this.apply(b.s); } catch (e) { console.error('estado', e); } }
    this.block = false; this.busy = false; pace.v = 1; this.onState();
  }
  private roomKey(s: View) { const r = s.run; return r ? [r.n, r.area, r.room].join('/') : ''; }
  private async play(ev: Ev[], s: View) {
    const inBattle = !!run()?.battle || !!s.run?.battle, enemy = ev.some(e => e.e === 'phase' && e.p === 1); this.block = enemy || ev.some(e => e.e === 'cine' || e.e === 'scene'); if (this.block) this.onState();
    let scened = false;
    for (const e of ev) { if (e.e === 'scene') { if (!scened) { scened = true; if (this.roomKey(s) !== this.loaded) await curtain(() => this.load(s)); else this.syncUnits(s); } continue; } await this.one(e, s, inBattle); }
  }
  // ───────── state ─────────
  private load(s: View) {
    const r = s.run!; G.s = s; G.world.setRoom(r.scene as any); clearTags(); this.loaded = this.roomKey(s); G.world.map.dark = r.scene.map.dark; r.scene.npcs.forEach(n => G.world.addUnit(n, true)); this.syncUnits(s); const h = r.units.find(u => u.kind === 'hero' && u.owner === G.you) || r.units[0]; if (h && G.world.el.clientWidth < 700) { if (r.battle) G.world.fit(r.units.filter(u => !u.down)); else G.world.lookAt(h.x, h.y); G.world.focus.copy(G.world.focusT); }
    tune(r); G.world.setOverlay('tele', r.battle ? r.battle.tele.flatMap(t => t.tiles) : []); this.onState();
  }
  private syncUnits(s: View) {
    const w = G.world, r = s.run; if (!r) return; const ids = new Set(r.units.map(u => u.id)); r.scene.npcs.forEach(n => ids.add(n.id)); for (const [id, v] of w.units) if (!ids.has(id) && !v.dead) w.removeUnit(id);
    for (const u of r.units) { const v = w.syncUnit(u)!; v.hpShown = u.hp; v.maxShown = u.team ? Math.max(u.base.hp, maxOf(u)) : maxHp(u); v.owner = u.owner; if (u.down) { v.hold = 'down'; v.sitting = false; } else if (v.hold === 'down') v.hold = null; w.snap(u.id, u.x, u.y, u.f); v.tint.setScalar(r.battle && r.battle.phase === 0 && u.team === 0 && u.acted && !u.down ? 0.55 : 1); if (u.st.some(q => q.id === 'frozen')) v.tint.setRGB(0.55, 0.85, 1.5); }
    for (const n of r.scene.npcs) { const v = w.units.get(n.id); if (!v) w.addUnit(n, true); else v.f = n.f; }
  }
  private apply(s: View) {
    G.s = s; G.waiting = 0; const r = s.run; if (!r) { this.loaded = ''; this.onState(); return; } if (this.roomKey(s) !== this.loaded) { this.load(s); return; }
    const w = G.world, m = r.scene.map; w.room = r.scene; for (let i = 0; i < m.tiles.length; i++) { const a = w.map.tiles[i], b = m.tiles[i]; if (a.t !== b.t || a.h !== b.h || a.o !== b.o || a.s !== b.s) w.setTile(i % m.w, Math.floor(i / m.w), b); }
    w.map.dark = m.dark; w.setDark(m.dark ?? 0.5); this.syncUnits(s); w.setOverlay('tele', r.battle ? r.battle.tele.flatMap(t => t.tiles) : []); w.setOverlay('exit', r.scene.cleared && !r.battle ? r.scene.exits : []); tune(r); this.onState();
  }
  // ───────── one event ─────────
  private follow(p: Pt, k = 0.55) { const w = G.world, q = w.screen(w.wx3(p.x, p.y)), W = w.el.clientWidth, H = w.el.clientHeight; if (W < 900 || q.x < W * 0.15 || q.x > W * 0.85 || q.y < H * 0.18 || q.y > H * 0.75) w.lookAt(p.x, p.y, W < 900 ? Math.max(k, 0.7) : k); }
  private async one(e: Ev, s: View, inBattle: boolean): Promise<void> {
    const w = G.world, v = 'u' in e ? w.units.get((e as any).u) : undefined;
    switch (e.e) {
      case 'move': { if (!v) return; const p = e.path[e.path.length - 1];
        if (!inBattle) { void walk(w, e.u, e.path, 5.4, () => sfx('paso', 0.4)).then(() => { if (!v.moving) v.f = e.f; }); return; }
        if (e.path.length === 1) { const far = Math.abs(p.x - v.x) + Math.abs(p.y - v.y); sfx('salto'); if (far > 0) await arc(w, v, p, 0.3, far > 1 ? 1.4 : 0.4); v.f = e.f; return; }
        if (v.team === 1 || v.owner !== G.you) this.follow(p); await walk(w, e.u, e.path, 7.5, () => sfx('paso', 0.5)); v.f = e.f; return; }
      case 'face': if (v) v.f = e.f; return;
      case 'act': return this.act(e, v);
      case 'dmg': { if (!v) return; v.hpShown = e.hp; if (!e.n) return; const el = e.el as string | undefined; floatText(e.u, String(e.n), e.crit ? 'crit' : 'dano', e.crit ? undefined : v.team === 0 ? '#ff9c90' : DMG[el || ''] || '#fff6e0'); pose(v, 'hurt', 0.28); v.flash = 1; v.shake = 0.25; sfx(e.crit ? 'critico' : 'golpe'); const p = { x: v.x, y: v.y }; if (el && !['fall', 'poison', 'fuego', 'hielo', 'rayo', 'luz', 'sombra', 'tierra', 'viento'].includes(el)) fx.puff(w, p, 0xffffff); else fx.puff(w, p, e.crit ? 0xffe070 : 0xfff0d0, e.crit ? 22 : 9, { speed: e.crit ? 4 : 2.4, up: 1.6, life: 0.35, size: 0.075 });
        if (e.crit) { w.shakeAmt = 0.35; if (!cfg.calm) w.flashScreen(0xfff4d0, 0.28); if (navigator.vibrate) navigator.vibrate(30); } await wait(e.crit ? 0.42 : 0.24); return; }
      case 'miss': { if (!v) return; floatText(e.u, 'Miss', 'falla'); sfx('fallo'); const r = DIRS[(v.f + 1) % 4], x0 = v.x, y0 = v.y; await tween(0.22, k => { const a = Math.sin(k * Math.PI) * 0.35; v.x = x0 + r.x * a; v.y = y0 + r.y * a; }); v.x = x0; v.y = y0; return; }
      case 'heal': { if (!v) return; v.hpShown = e.hp; floatText(e.u, '+' + e.n, 'cura'); fx.sparkle(w, { x: v.x, y: v.y }, 0x90f0a0); sfx('cura'); if (inBattle) await wait(0.2); return; }
      case 'st': { if (!v || e.id === 'used') return; const d = STATUS[e.id]; if (!d) return; const u = v.u as Unit; u.st = [...(u.st || []).filter(q => q.id !== e.id), ...(e.on ? [{ id: e.id, n: e.n || 1 }] : [])]; if (e.on) { floatText(e.u, d.name, d.good ? 'bien' : 'mal'); sfx(d.good ? 'bien' : 'mal'); if (e.id === 'frozen') { v.tint.setRGB(0.55, 0.85, 1.5); fx.chunks(w, v, 0x9fe0ff, 4, 0.4); } if (d.good) fx.ring(w, v, 0xffe08a, 0.8); await wait(0.12); } else if (e.id === 'frozen') { v.tint.setScalar(1); fx.puff(w, v, 0xc8f0ff, 12); } return; }
      case 'push': { if (!v) return; sfx('empuje'); if (e.void) { await slide(w, v, { x: e.x, y: e.y }, 0.18); sfx('caida'); const h0 = v.h; await tween(0.45, k => { v.h = h0 - k * k * 14; }); if (v.team === 1) { floatText(e.u, 'Into the void', 'crit'); v.dead = 1.6; } return; } const h0 = v.h; await slide(w, v, { x: e.x, y: e.y }, e.fall >= 2 ? 0.34 : 0.2); if (e.fall >= 2) { fx.puff(w, e, 0xb0a090, 16, { speed: 2, up: 1, size: 0.12 }); w.shakeAmt = 0.18; sfx('caida'); } void h0; return; }
      case 'down': { if (!v) return; v.hold = 'down'; v.hits++; v.hpShown = 0; sfx('derrota'); fx.puff(w, v, 0x8a7a9a, 12); if (v.team === 0) toast(`${v.u.name} fell. Get them up from the tile next to them`, 'heal', 'malo'); await wait(0.5); return; }
      case 'die': { if (!v) return; v.hpShown = 0; if (!v.dead) { v.dead = 0.9; v.hold = 'hurt'; } fx.puff(w, v, 0xc0a0ff, 22, { speed: 1.4, up: 2.6, grav: -0.6, life: 0.9, size: 0.09 }); sfx('muere'); await wait((v.u as Unit).boss ? 1.2 : 0.22); const id = e.u; setTimeout(() => { const q = w.units.get(id); if (q === v) w.removeUnit(id); }, 900); return; }
      case 'up': { if (!v) return; v.hold = null; v.hpShown = e.hp; fx.beam(w, v, 0xffe8a0); sfx('levanta'); if (inBattle) await wait(0.4); return; }
      case 'tile': return this.tile(e.x, e.y, e.tile, e.why);
      case 'say': say(e.u, e.text); sfx('voz'); return;
      case 'phase': { if (e.p === 0) { const r = s.run; if (r && !w.byHand) w.fit(r.units.filter(u => !u.down)); banner(e.turn === 1 ? 'Your turn' : `Turn ${e.turn}`, undefined, 'turn'); sfx('turno'); await wait(e.turn === 1 ? 0.2 : 0.55); } else { w.clearOverlays(['move', 'attack', 'area', 'path', 'select', 'cursor', 'dim', 'heal', 'areaheal']); banner('Enemy turn', undefined, 'turnE'); sfx('turnoE'); await wait(0.7); } return; }
      case 'banner': { sfx(e.kind === 'win' ? 'victoria' : e.kind === 'boss' ? 'jefe' : e.kind === 'set' ? 'set' : e.kind === 'battle' ? 'batalla' : 'cinta'); const d = banner(e.text, e.sub, e.kind || 'small'); await wait(d); return; }
      case 'spawn': { if (w.units.has(e.unit.id)) return; this.follow(e.unit); fx.beam(w, e.unit, 0xa070ff, 0.6); sfx('aparece'); await wait(0.2); const q = w.addUnit(e.unit); q.maxShown = Math.max(e.unit.base.hp, e.unit.hp); await wait(0.25); return; }
      case 'tele': w.setOverlay('tele', e.list.flatMap(t => t.tiles)); if (e.list.length) { sfx('amenaza'); e.list.forEach(t => floatText(t.by, t.name, 'nombre')); await wait(0.5); } return;
      case 'float': floatText(e.u, e.text, 'texto', e.color); if (inBattle) await wait(0.15); return;
      case 'toast': toast(e.text, e.icon); if (e.icon) sfx('objeto'); return;
      case 'shake': w.shakeAmt = cfg.calm ? 0 : Math.min(0.5, e.n / 20); return;
      case 'fx': return this.fx(e.k, e);
      case 'cine': await cine(e.lines); return;
      case 'emote': emoteFx(e.u, e.k); sfx('cinta'); return;
      case 'ping': w.setOverlay('ping', [e]); fx.beam(w, e, e.p ? 0x58d0ff : 0xffc850, 0.7, 0.5); sfx('ping'); setTimeout(() => w.setOverlay('ping', []), 1800); return;
    }
  }
  private async fx(k: string, p: Pt) { const w = G.world; if (k === 'boom') { sfx('explosion'); fx.boom(w, p); await wait(0.15); } else if (k === 'bolt') { sfx('rayo'); fx.bolt(w, p); await wait(0.1); } else if (k === 'burst') { sfx('cristal'); fx.beam(w, p, 0xc8b0ff, 0.4, 1.2); fx.puff(w, p, 0xd8c0ff, 24, { speed: 3.4, up: 2.4 }); await wait(0.12); } else if (k === 'blink') { sfx('sombra'); fx.puff(w, p, 0x6a30b0, 20, { grav: -1 }); } else if (k.startsWith('tele:')) { fx.hitFx(w, p, k.slice(5) || 'tierra'); } else if (k.startsWith('set:')) { sfx('set'); await fx.setFx(w, p, parseInt(SETS[k.slice(4)].color.slice(1), 16)); } }
  private async act(e: Extract<Ev, { e: 'act' }>, v?: ReturnType<typeof G.world.units.get>) {
    const w = G.world; if (!v) return; v.f = e.f; v.sitting = false; const u = v.u as Unit, to = { x: e.x, y: e.y }, el = e.el as string | undefined, col = fx.EL[el || ''] ?? 0xffffff; if (v.team === 1) this.follow(to);
    if (e.skill === 'item') { pose(v, 'cast', 0.4); await wait(0.15); if (to.x !== Math.round(v.x) || to.y !== Math.round(v.y)) { sfx('lanza'); await fx.shoot(w, v, to, 'flask', col); } return; }
    if (e.name) { floatText(e.u, e.name, 'nombre'); }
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
