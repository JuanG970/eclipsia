import type { World } from '../render/world';
import { alive } from '../../shared/combat';
import story from '../../shared/content/story.json';
import { sfx } from '../audio';
import { pace } from './anim';
import { cfg, G, run, saveCfg, unit } from './app';
import * as fx from './fx';
import { floatText } from './tags';

/** How long before and after a blow a hand still counts as being there, in milliseconds. */
const BEFORE = 340, AFTER = 560;
/** What hands can do while the enemies move: hurry them along, or reach a friend just as a blow lands. */
export const foes = { on: false };
let held = 0, reached = { u: '', at: 0 }, blow = { u: '', at: 0, used: true };
const words = (own: boolean) => { const l = story.together.brace[own ? 'own' : 'friend']; return l[Math.floor(Math.random() * l.length)]; };

export function phase(on: boolean) { foes.on = on; blow.used = true; reached.u = ''; if (!on) hurry(false); }
function hurry(on: boolean) { clearTimeout(held); pace.hold = on; document.body.classList.toggle('deprisa', on); }

/** A finger lands on the board while the enemies are moving. */
export function press(w: World, x: number, y: number) {
  const r = run(); if (!foes.on || !r) return; const box = w.el.getBoundingClientRect(); let best = '', near = 48;
  for (const v of w.units.values()) { const u = unit(v.id); if (v.team || !u || !alive(u)) continue; const p = w.unitScreen(v.id, 0.8); if (!p) continue; const d = Math.hypot(p.x + box.left - x, p.y + box.top - y); if (d < near) { near = d; best = v.id; } }
  if (!best) { hurry(true); return; }
  if (!blow.used && blow.u === best && Date.now() - blow.at < AFTER) caught(best); else reached = { u: best, at: Date.now() };
}
/** Letting go, or starting to drag the map. A quick tap still hurries them a little. */
export function release(now = false) { clearTimeout(held); if (pace.hold) held = window.setTimeout(() => hurry(false), now ? 0 : 420); }

/** The director says when somebody of the party has just been hit. */
export function landed(id: string) { if (!foes.on) return; blow = { u: id, at: Date.now(), used: false }; if (reached.u === id && Date.now() - reached.at < BEFORE) caught(id); }
function caught(id: string) {
  blow.used = true; reached.u = ''; const u = unit(id); if (!u) return; const own = u.owner === G.you || G.solo;
  show(id, words(own), G.you); G.send({ a: 'brace', u: id }); navigator.vibrate?.(18); if (!cfg.seen.agarre) { cfg.seen.agarre = 1; saveCfg(); }
}
/** On both phones at once, whatever each of them is still showing. */
export function show(id: string, text: string, p: number) {
  const w = G.world, v = w.units.get(id); if (!v) return; const c = p === G.you ? 0xffc850 : 0x58d0ff;
  floatText(id, text, 'agarre', p === G.you ? '#ffe08a' : '#9ae0ff'); fx.ring(w, v, c, 1.1, 0.4); fx.sparkle(w, v, c, 12); sfx('bien');
}
