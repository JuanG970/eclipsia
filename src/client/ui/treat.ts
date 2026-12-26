import { DONE } from '../../shared/session';
import story from '../../shared/content/story.json';
import { dist } from '../../shared/grid';
import { buzz, sfx } from '../audio';
import { G, hero, run } from '../game/app';
import { other, who } from './bits';
import { h, icon } from './dom';
import { inSight } from './fish';

/** A marshmallow for the other player, over a campfire that everybody has sat down at. The fire jumps, so only the color tells when it is done. */
const T = story.together.treat, W = 132, H = 56, FIRE = 50, /** seconds from white to golden over a fire that keeps still */ PACE = 5.5, /** pulled out before it has any color, it doesn’t count */ TRY = 25;
/** From raw to coal. */
const SKIN: [number, number[]][] = [[0, [255, 250, 240]], [30, [255, 236, 200]], [DONE[0], [240, 184, 96]], [DONE[1], [196, 112, 44]], [88, [84, 48, 34]], [100, [34, 26, 32]]];
let el: HTMLElement | null = null, cx: CanvasRenderingContext2D | null = null, held = false, over = 0, done = 0, heat = 0.5, aim = 0.5, turn = 0, clock = 0, last = 0, sent = 0, spot = { x: 0, y: 0 }, sparks: { x: number; y: number; v: number; t: number }[] = [];

export const treatOpen = () => !!el;
/** Whether there is still a stick for this player. In a game for one there is somebody to share with too. */
export const canTreat = () => { const r = run(); return !!r?.floor?.rooms.find(z => z.id === r.room)?.treat?.[G.you]; };
export const mate = () => (G.solo ? run()?.units.find(u => u.kind === 'comp')?.name || 'You' : who(other()));
const fill = (t: string) => t.replaceAll('{b}', mate());

export function treating() {
  const me = hero(); if (el || !me) return; spot = { x: me.x, y: me.y }; held = false; over = done = sent = clock = 0; heat = aim = 0.5; turn = 0; sparks = []; last = performance.now();
  const c = h('canvas.lumbre', { width: W, height: H, 'aria-hidden': 'true' }) as HTMLCanvasElement; cx = c.getContext('2d');
  const down = (e: Event) => { e.preventDefault(); if (!sent) { held = true; label(); } }, up = () => { if (!held) return; held = false; if (done > TRY) finish(); else { done = 0; label(); } };
  const b = h('button.boton.oro', { onpointerdown: (e: PointerEvent) => { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); down(e); }, onpointerup: up, onpointercancel: up, onlostpointercapture: up, oncontextmenu: (e: Event) => e.preventDefault(), onkeydown: (e: KeyboardEvent) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) down(e); }, onkeyup: (e: KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); up(); } }, onblur: up }, icon('treat', 24), h('span', null, T.hold));
  el = h('div.pesca.panel.convite', { role: 'dialog', 'aria-label': fill(T.title) }, h('button.cerrar', { onclick: stopTreat, 'aria-label': 'Close' }, icon('close', 22)), h('h3', null, fill(T.title)), c, h('p', null, T.how), b);
  document.getElementById('ui')!.append(el); document.body.classList.add('pescando'); paint(); b.focus({ preventScroll: true }); inSight(el, me, 'fire');
}
export function stopTreat() { held = false; const e = el; el = cx = null; e?.remove(); document.body.classList.remove('pescando'); }
const label = () => { const b = el?.querySelector('.boton span'), t = !held ? T.hold : done < DONE[0] ? T.wait : done <= DONE[1] ? T.now : T.late; if (b && b.textContent !== t) b.textContent = t; el?.classList.toggle('dentro', held); };
function finish() { held = false; sent = performance.now(); label(); G.sel(); G.send({ a: 'treat', v: Math.round(done) }); if (done > DONE[1]) { sfx('fuego'); buzz(80); } else sfx('cinta'); (el?.querySelector('.boton') as HTMLButtonElement).disabled = true; }

/** Walking off, a vote or a fight puts the stick away. */
export function treatTick() {
  if (!el) return; const now = performance.now(), dt = Math.min(0.25, (now - last) / 1000), r = run(), me = hero(); last = now;
  if (!r || !me || r.battle || dist(me, spot) > 0 || (!sent && !canTreat()) || (sent && now - sent > 1500)) { stopTreat(); return; }
  clock += dt; if (clock > turn) { turn = clock + 0.5 + Math.random() * 1.1; aim = Math.random(); } heat += (aim - heat) * Math.min(1, dt * 5);
  over += ((held ? 1 : 0) - over) * Math.min(1, dt * 9);
  if (held && over > 0.6) { const was = done; done = Math.min(100, done + (dt * DONE[0] * (0.35 + heat * 1.3)) / PACE); if (Math.floor(was / 9) !== Math.floor(done / 9)) sfx('texto'); label(); if (done >= 100) finish(); }
  const p = el.querySelector('p')!, q = r.prompt, line = q && !G.solo && q.votes[1 - G.you] && !q.votes[G.you] ? `${mate()} wants to go on. Finish this first, or close it.` : held && done >= DONE[0] ? (done <= DONE[1] ? T.now : T.late) /* the button says it too, but there is a thumb on it */ : T.how; if (!p.style.minHeight) p.style.minHeight = p.offsetHeight + 'px'; if (p.textContent !== line) p.textContent = line;
  paint();
}
/** What the other phone gets to see of it. */
export const treatNow = () => (el && !sent ? { x: Math.round(done), y: held ? 1 : 0 } : null);
/** A snowball in the back, and the fire jumps. */
export function jolt() { if (el) { heat = aim = 1.9; turn = clock + 1; } }
export function skin(done: number): number[] { const i = Math.max(1, SKIN.findIndex(([at]) => at >= done)), [a, p] = SKIN[i - 1], [b, q] = SKIN[i], t = (done - a) / (b - a); return p.map((v, k) => Math.round(v + (q[k] - v) * t)); }
function paint() {
  const c = cx; if (!c) return; const box = (x: number, y: number, w: number, ht: number, f: string) => { c.fillStyle = f; c.fillRect(Math.round(x), Math.round(y), w, ht); };
  box(0, 0, W, H, '#1a1430'); for (let i = 0; i < 4; i++) { c.fillStyle = `rgba(255,140,50,${0.05 + heat * 0.04})`; c.beginPath(); c.arc(FIRE, H - 8, 48 - i * 10, 0, 7); c.fill(); } box(0, H - 6, W, 6, '#2c2036'); box(0, H - 6, W, 1, '#4a3450');
  // the fire: columns that breathe, taller when it is hotter
  const tall = 14 + heat * 24; for (const [k, col] of [[1, '#d8481c'], [0.72, '#ff8a2c'], [0.42, '#ffd866']] as [number, string][]) for (let x = -13; x <= 13; x++) { const e = 1 - (x / (14 * (0.45 + k * 0.55))) ** 2; if (e <= 0) continue; const top = tall * k * e * (0.78 + 0.22 * Math.sin(clock * 9 + x * 1.7) + 0.12 * Math.sin(clock * 15 - x * 0.9)); box(FIRE + x, H - 7 - top, 1, Math.max(1, Math.round(top)), col); }
  box(FIRE - 16, H - 9, 32, 4, '#5a3822'); box(FIRE - 12, H - 11, 25, 3, '#7a4c2c'); box(FIRE - 12, H - 11, 25, 1, '#a86a3c');
  if (Math.random() < 0.3) sparks.push({ x: FIRE - 8 + Math.random() * 16, y: H - 14 - tall * 0.6, v: 14 + Math.random() * 22, t: 0.9 }); sparks = sparks.filter(s => (s.t -= 0.03) > 0); for (const s of sparks) { s.y -= s.v * 0.03; box(s.x + Math.sin(s.t * 9) * 2, s.y, 1, 1, s.t > 0.5 ? '#ffe28a' : '#e0682c'); }
  // the stick comes in from the right
  const mx = FIRE + 3 + (1 - over) * 34, my = H - 33 - (1 - over) * 9 + Math.sin(clock * 2.2) * (held ? 0.8 : 0.4); for (let i = 0; i < 80; i++) box(mx + 8 + i, my + 6 + i * 0.22, 1, 2, i % 9 ? '#8a5a34' : '#a87448');
  const [r, g, b] = skin(done), at = (k: number, x = 0) => `rgb(${Math.min(255, r * k + x)},${Math.min(255, g * k + x)},${Math.min(255, b * k + x)})`; box(mx - 5, my, 13, 13, '#140e22'); box(mx - 6, my + 1, 15, 11, '#140e22'); box(mx - 5, my + 1, 13, 11, at(1)); box(mx - 5, my + 8, 13, 4, at(0.82)); box(mx - 4, my + 2, 5, 2, at(1, 26)); if (done > 30) for (const [x, y] of [[0, 9], [4, 7], [-3, 6], [6, 10], [2, 5]]) box(mx + x, my + y, 2, 1, at(0.7));
  if (done > 84) for (let x = -5; x < 8; x++) { const t = 3 + 5 * Math.abs(Math.sin(clock * 11 + x * 2.1)); box(mx + x, my - t + 2, 1, Math.round(t), x % 3 ? '#ff8a2c' : '#ffd866'); }
}
