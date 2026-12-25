import type { World } from '../render/world';
import { buzz, sfx, unlockAudio } from '../audio';
import { closeTop, winOpen } from '../ui/dom';
import { cineOpen } from '../ui/show';
import { G, run } from './app';
import { B } from './battle';
import { press as reach, foes, release } from './brace';
import { X } from './explore';
import { TOYS } from '../../shared/session';
export const keys: Record<string, () => void> = {};
/** One finger drags the map, two fingers zoom and turn it, a tap chooses, holding marks a tile for your partner. */
export function bindInput(w: World, blocked: () => boolean) {
  const el = w.renderer.domElement, ps = new Map<number, { x: number; y: number }>(); let start = { x: 0, y: 0, t: 0 }, drag = false, pinch: { d: number; a: number; cx: number; cy: number } | null = null, multi = false, hold = 0, tw = 0, /** this finger came down while the enemies were moving */ rushed = false;
  const two = () => { const [a, b] = [...ps.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; };
  const pick = (x: number, y: number, touch: boolean) => { const p = w.pick(x, y); return B.b ? B.snap(p, x, y, touch) : touch ? nearProp(w, p, x, y) : p; };
  el.addEventListener('pointerdown', e => { unlockAudio(); if (e.pointerType === 'mouse' && e.button === 2) return; el.setPointerCapture(e.pointerId); ps.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ps.size === 1) { rushed = foes.on; if (rushed && !blocked()) reach(w, e.clientX, e.clientY); start = { x: e.clientX, y: e.clientY, t: performance.now() }; drag = false; multi = false; clearTimeout(hold); hold = window.setTimeout(() => { if (drag || multi || !ps.size || foes.on || blocked()) return; const p = w.pick(start.x, start.y); if (p) { G.send({ a: 'ping', x: p.x, y: p.y }); multi = true; buzz(15); } }, 520); } else { multi = true; clearTimeout(hold); if (ps.size === 2) { pinch = two(); tw = pinch.a; } } });
  el.addEventListener('pointermove', e => {
    const p = ps.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse' && !blocked()) { const q = w.pick(e.clientX, e.clientY); el.style.cursor = q ? 'pointer' : ''; if (B.b) B.hover(q); } return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ps.size === 2 && pinch) { const n = two(); if (pinch.d > 10 && n.d > 10) w.zoomBy(pinch.d / n.d); w.pan(n.cx - pinch.cx, n.cy - pinch.cy); const t = ((n.a - tw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; if (Math.abs(t) > 0.75) { w.rotate(t > 0 ? -1 : 1); tw = n.a; sfx('gira'); } pinch = n; return; }
    if (ps.size === 1 && !multi) { if (!drag && Math.hypot(e.clientX - start.x, e.clientY - start.y) > (e.pointerType === 'mouse' ? 5 : 11)) { drag = true; clearTimeout(hold); release(true); } if (drag) w.pan(dx, dy); }
  });
  const up = (e: PointerEvent) => { const had = ps.delete(e.pointerId); clearTimeout(hold); if (!ps.size) release(); if (ps.size < 2) pinch = null; if (rushed) return; if (!had || ps.size || drag || multi || e.type === 'pointercancel' || blocked()) return; const touch = e.pointerType !== 'mouse', p = pick(e.clientX, e.clientY, touch); if (B.b) { if (touch && B.twice(e.clientX, e.clientY, p)) return; if (p) { const a = B.aim; B.tap(p, touch); if (B.aim !== a) B.press(e.clientX, e.clientY); } } else if (p) X.tap(p); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', () => { if (B.b) B.hover(null); });
  el.addEventListener('contextmenu', e => { e.preventDefault(); if (!blocked() && B.b) B.cancel(); }); el.addEventListener('wheel', e => { e.preventDefault(); w.zoomBy(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022)); }, { passive: false });
  for (const g of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(g, e => e.preventDefault(), { passive: false } as any);
  const down = new Set<string>(); addEventListener('keyup', e => down.delete(e.key.toLowerCase())); addEventListener('blur', () => down.clear());
  addEventListener('keydown', e => {
    const t = e.target as HTMLElement; if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) { if (e.key === 'Escape') t.blur(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return; unlockAudio(); const k = e.key.toLowerCase();
    if (document.body.classList.contains('hogar')) { e.preventDefault(); document.getElementById('hogar')!.click(); return; } // any key wakes the clock up, and does nothing else
    if (k === 'escape') { if (closeTop()) return; if (B.b && B.cancel()) return; keys.menu?.(); return; } if (cineOpen()) return; if (winOpen()) { if (keys['w:' + k]) keys['w:' + k](); return; } if (!run()) return;
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { if (B.b && B.mode === 'face') { const s = ({ w: 0, arrowup: 0, d: 1, arrowright: 1, s: 2, arrowdown: 2, a: 3, arrowleft: 3 } as Record<string, number>)[k]; const yaw = Math.round(w.yawT / (Math.PI / 2)); B.wait((((3 + s - yaw) % 4) + 4) % 4); return; } if (k === 'a' && B.b && B.me) { B.setMode('attack'); return; } down.add(k); return; }
    const n = +k; if (B.b && B.me && n >= 1 && n <= 4) { const id = B.me.skills[n - 1]; if (id) B.setMode(id); return; }
    switch (k) { case 'q': w.rotate(-1); return; case 'r': w.rotate(1); return; case 'enter': if (B.b && (B.aim || B.going)) { B.confirm(); return; } keys.chat?.(); e.preventDefault(); return; case ' ': case 'e': e.preventDefault(); if (B.b) { if (B.aim || B.going) B.confirm(); else if (B.mode === 'face') B.wait(B.me!.f); else B.rest(); } return; case 'z': B.undo(); return; case 'tab': e.preventDefault(); B.next(e.shiftKey); return; case '5': keys.bag?.(); return; case 'x': keys.danger?.(); return; case 'f': keys.end?.(); return; case 'i': keys.sheet?.(); return; case 'm': keys.map?.(); return; case 'j': keys.journal?.(); return; case 'h': case '?': keys.help?.(); return; }
  });
  return (dt: number) => { const g = (a: string, b: string) => (down.has(a) || down.has(b) ? 1 : 0), x = g('a', 'arrowleft') - g('d', 'arrowright'), y = g('w', 'arrowup') - g('s', 'arrowdown'); if (x || y) w.pan(x * dt * 620, y * dt * 620); };
}
/** Outside fights a finger also snaps to people, chests and exits. */
function nearProp(w: World, p: ReturnType<World['pick']>, sx: number, sy: number) {
  const r = run(); if (!r || p?.unit) return p; const c: { x: number; y: number; unit?: string; up: number }[] = [...r.scene.npcs.map(n => ({ x: n.x, y: n.y, unit: n.id, up: 0.7 })), ...r.units.filter(u => u.kind === 'comp').map(u => ({ x: u.x, y: u.y, unit: u.id, up: 0.7 })), ...(r.scene.cleared ? r.scene.exits.map(e => ({ x: e.x, y: e.y, up: 0 })) : [])]; r.scene.map.tiles.forEach((t, i) => { const x = i % r.scene.map.w, y = Math.floor(i / r.scene.map.w); if (t.o === 'chest' || t.o === 'fire') c.push({ x, y, up: 0.4 }); else if (r.place === 'refuge' && t.o && (TOYS.includes(t.o) || t.o === 'stall' || t.o === 'anvil' || t.o === 'hole')) for (const up of ['xmas', 'house', 'lantern'].includes(t.o) ? [0.4, 1.2, 2] : [0.4]) c.push({ x, y, up }); });
  let b = p, bd = 30; const rect = w.el.getBoundingClientRect(); for (const q of c) { const v = w.wx3(q.x, q.y); v.y += q.up; const s = w.screen(v), d = Math.hypot(s.x + rect.left - sx, s.y + rect.top - sy); if (d < bd) { bd = d; b = { x: q.x, y: q.y, unit: q.unit }; } } return b;
}
