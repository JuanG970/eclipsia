import { refugeScene } from '../../shared/mapgen';
import story from '../../shared/content/story.json';
import type { Npc, Pt } from '../../shared/types';
import { LIGHTS } from '../art/scenery';
import { buzz, duck, music, sfx } from '../audio';
import { hop, wait } from '../game/anim';
import { cfg, G, online } from '../game/app';
import * as fx from '../game/fx';
import { clearTags, hush, say } from '../game/tags';
import { btn, other, who } from './bits';
import { h, icon } from './dom';
import { curtain } from './show';

/** Before the last page of a won night, the village is dark and there is one light left. Both of them have to hold it up at the same time. */
const T = story.dawn, FIRE = { x: 5, y: 6 }, SPOTS: Pt[] = [{ x: 4, y: 7 }, { x: 6, y: 7 }], DARK = 1.6;
let el: HTMLElement | null = null, playing = false, down = false, said = 0, since = 0, late = 0, turn = 0;

/** Puts everything away, wherever it was. */
export function dusk() { turn++; if (el) duck(1, 0.1); el?.remove(); el = null; playing = down = false; clearInterval(late); }
/** True while there is something to do or to see before the last page. */
export function dawn(over: () => void): boolean {
  const e = G.s!.end!; if (playing) return true; if (!e.win || (e.lit && !el)) return false;
  if (e.lit) { void shine(over); return true; }
  if (!el) stage(); update(); return true;
}
const hold = (on: boolean) => { if (down === on || !el || playing) return; down = on; said = Date.now(); G.send({ a: 'glow', on }); if (on) { sfx('elige'); buzz(20); } update(); };
function stage() {
  const t = ++turn; since = Date.now(); down = false; for (const k of ['portada', 'sala', 'final']) document.getElementById(k)!.hidden = true;
  const b = h('button.vela', { 'aria-label': T.hold, onpointerdown: (e: PointerEvent) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* a finger that has already left */ } hold(true); }, onpointerup: () => hold(false), onpointercancel: () => hold(false), oncontextmenu: (e: Event) => e.preventDefault(), onkeydown: (e: KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) hold(true); } }, onkeyup: (e: KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') hold(false); } }, icon('lantern', 74)) as HTMLElement;
  el = h('div.velada', { role: 'dialog', 'aria-label': T.title }, h('h2', null, T.title), h('p', null, G.solo ? T.solo : T.both), b, h('b.quien'), h('div.sin')); document.getElementById('ui')!.append(el);
  late = window.setInterval(() => { /* the line may have blinked with the finger still on the lantern: the village has forgotten it, the phone hasn't */ if (down && !playing && G.s?.end && !G.s.end.glow?.[G.you] && Date.now() - said > 1200) { said = Date.now(); G.send({ a: 'glow', on: true }); } if (Date.now() - since > 20_000) update(); }, 700);
  void curtain(() => { if (t !== turn) return; const w = G.world, sc = refugeScene(0, [...G.s!.meta.unlocks, ...(G.s!.meta.prizes || [])]); sc.map.dark = DARK; sc.map.strings = undefined; sc.exits = []; clearTags(); w.setRoom(sc as any); w.snuff(o => !!LIGHTS[o] && o !== 'fire'); crowd(); w.yaw = w.yawT = 0; w.lookAt(FIRE.x, FIRE.y - 0.5); w.focus.copy(w.focusT); w.zoomT = w.fitZoom() * 0.72; w.zoom = w.zoomT * 1.15; music('nieve'); duck(0.35, 600); });
}
/** The two who have just come back, next to what is left of the fire. */
function crowd() { G.s!.meta.past?.forEach((q, i) => { G.world.addUnit({ id: 'past' + i, name: q.name, look: q.look, prof: q.prof, role: 'talk', ...SPOTS[i % 2], f: i ? 2 : 0 } as Npc, true); }); }
function update() {
  if (!el) return; const g = G.s!.end!.glow || [], his = !G.solo && !!g[other()] && online(other()); el.querySelector('.vela')!.className = ['vela', down && 'mia', his && 'suya'].filter(Boolean).join(' ');
  el.querySelector('.quien')!.textContent = down ? (G.solo ? '' : T.mine.replaceAll('{b}', who(other()))) : his ? T.theirs.replaceAll('{b}', who(other())) : T.hold; G.world.setDark(DARK - (down ? 0.12 : 0) - (his ? 0.12 : 0));
  const s = el.querySelector('.sin')!; if (Date.now() - since > 20_000 && !s.childElementCount) s.append(btn(T.skip, () => G.send({ a: 'glow', now: true }), 'gris'));
}
/** What gets lit, and in which order, depends on what they did with the light. */
function plan(): { steps: number[][]; dark: number; pause: number } {
  const w = G.world, all = [...w.out], X = (i: number) => i % w.map.w, Y = (i: number) => Math.floor(i / w.map.w), of = (k: string) => all.filter(i => w.map.tiles[i].o === k), far = (p: Pt) => (a: number, b: number) => Math.hypot(X(a) - p.x, Y(a) - p.y) - Math.hypot(X(b) - p.x, Y(b) - p.y), gate = { x: 13, y: 8 }, tree = of('xmas'), rest = all.filter(i => !tree.includes(i)).sort(far(gate));
  switch (G.s!.end!.ending) {
    case 'encender': return { steps: [all], dark: 0.18, pause: 1.4 };
    case 'devolver': return { steps: of('house').sort(far(FIRE)).map(i => [i]), dark: 0.8, pause: 0.9 };
    case 'quedarse': return { steps: [[rest[0]], [], ...rest.slice(1).map(i => [i]), tree], dark: 0.5, pause: 0.5 };
    default: return { steps: [...rest.map(i => [i]), tree], dark: 0.4, pause: 0.55 };
  }
}
async function shine(over: () => void) {
  playing = true; const t = turn, w = G.world, gone = () => t !== turn, box = el!; clearInterval(late); box.classList.add('fuera'); duck(1, 0.1); sfx('nivel'); buzz([30, 60, 90]); w.zoomT = w.fitZoom() * 0.98; w.lookAt(w.map.w / 2, w.map.h / 2);
  const { steps, dark, pause } = plan(), n = steps.length, at = (i: number) => ({ x: i % w.map.w, y: Math.floor(i / w.map.w) }); for (const v of w.units.values()) v.hold = 'cast';
  await wait(0.9); if (gone()) return;
  for (const [k, l] of steps.entries()) { w.kindle(l); w.setDark(DARK + (dark - DARK) * ((k + 1) / n)); l.forEach(i => { fx.beam(w, at(i), 0xffdc90, 0.8, 0.7); fx.sparkle(w, at(i), 0xffdc90, 12); }); if (l.length) sfx(k === n - 1 ? 'set' : 'cura', 0.8 + k * 0.05); await wait(Math.max(0.22, Math.min(pause, 5 / n))); if (gone()) return; }
  for (const v of w.units.values()) { v.hold = null; void hop(v, 3); } if (!cfg.calm) w.flashScreen(0xfff0c0, 0.35); music('victoria'); await wait(0.6); if (gone()) return;
  // and then the doors open
  const all = (story.refuges as any[])[0].npcs as Npc[], cheers = Object.entries(T.cheer), loud: [string, string][] = [['pipa', T.pipa[G.s!.end!.ending as keyof typeof T.pipa] || T.pipa.compartir], cheers[G.s!.meta.wins % cheers.length]]; for (const q of all) { const v = w.addUnit(q, true); fx.puff(w, q, 0xffffff, 8); void hop(v, 3); }
  for (const [id, text] of loud) { hush(); say(id, text); sfx('voz'); await wait(2); if (gone()) return; } playing = false; el = null; box.remove(); clearTags(); over();
}
