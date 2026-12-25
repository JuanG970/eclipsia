import { BITE } from '../../shared/session';
import { buzz, sfx } from '../audio';
import story from '../../shared/content/story.json';
import { dist } from '../../shared/grid';
import { fishArt } from '../art/fish';
import { G, hero, run } from '../game/app';
import { other, who } from './bits';
import { h, icon } from './dom';

/** Fishing from a refuge: cast, wait for the float to go under, pull. The faster the pull, the bigger the fish. */
type Phase = 'idle' | 'wait' | 'bite' | 'done';
let el: HTMLElement | null = null, phase: Phase = 'idle', timers: number[] = [], since = 0, result: HTMLElement[] = [], spot = { x: 0, y: 0 }, catchOf: { cm: number; name: string } | null = null, seen = '';
const later = (f: () => void, ms: number) => { timers.push(window.setTimeout(f, ms)); }, calm = () => { timers.forEach(clearTimeout); timers = []; };
/** The other one has just cast: a chance to make it a contest. */
const against = () => { const l = run()?.lines?.[other()]; return !G.solo && !!l && l.cm === undefined && !run()!.lines?.[G.you]; };
const others = () => Object.entries(G.s!.meta.fish || {}) as [string, { n: number; best: number; name: string }][];

export function fishing() { if (el) return; phase = 'idle'; result = []; catchOf = null; const me = hero(); if (me) spot = { x: me.x, y: me.y }; el = h('div.pesca.panel', { role: 'dialog', 'aria-label': 'Fishing' }); document.getElementById('ui')!.append(el); document.body.classList.add('pescando'); draw(); if (me) inSight(el, me, 'hole'); }
/** Keeps whoever is busy with something in sight, and the thing too, next to the card. */
export function inSight(card: HTMLElement, me: { x: number; y: number }, what: string) { const w = G.world, R = card.getBoundingClientRect(), side = R.left > w.el.clientWidth * 0.3, m = run()!.scene.map, i = m.tiles.findIndex(t => t.o === what); w.reveal([{ x: me.x, y: me.y }, { x: i % m.w, y: Math.floor(i / m.w) }], { l: 80, t: 90, r: side ? R.left - 8 : w.el.clientWidth - 66, b: side ? w.el.clientHeight - 14 : R.top - 18 }); }
export const fishingOpen = () => !!el;
export function stopFishing() { calm(); el?.remove(); el = null; document.body.classList.remove('pescando'); }
/** Walking off, a vote or a fight puts the rod away. */
export function fishTick() { if (!el) return; const r = run(), me = hero(); if (!r || !me || r.battle || r.prompt || r.place !== 'refuge' || dist(me, spot) > 0) { stopFishing(); return; } const k = JSON.stringify([G.s!.meta.fish || 0, against()]); if (k !== seen) { seen = k; draw(); } }

function draw() {
  if (!el) return; const best = others().filter(([, f]) => f.best).sort((a, b) => b[1].best - a[1].best);
  const press = (e: Event) => { e.preventDefault(); if (phase === 'wait' || phase === 'bite') pull(); };
  const button = phase === 'idle' || phase === 'done'
    ? h('button.boton.oro', { onclick: () => G.send({ a: 'fish' }) }, icon('hook', 24), against() ? `Cast against ${who(other())}!` : phase === 'done' ? 'Cast again' : 'Cast')
    : h('button.boton.' + (phase === 'bite' ? 'oro.pulso' : 'n'), { onpointerdown: press, onclick: (e: MouseEvent) => { if (!e.detail) press(e); } }, 'Pull!');
  el.replaceChildren(...[h('button.cerrar', { onclick: stopFishing, 'aria-label': 'Close' }, icon('close', 22)), h('div.agua.' + phase, { onpointerdown: press }, h('i.corcho'), phase === 'bite' ? h('b', null, '!') : null, phase === 'done' && catchOf ? picture(catchOf) : null),
    h('div.pesca-t', { 'aria-live': 'polite' }, ...(result.length ? result : [h('p', null, phase === 'wait' ? 'Wait for the float to go under…' : phase === 'bite' ? 'Now!' : 'Cast, wait for the float to go under, and pull fast. The faster you are, the bigger the fish.'), G.solo ? null : h('small', null, `Cast at the same time as ${who(other())} and it’s a contest.`)].filter((q): q is HTMLElement => !!q))),
    button, best.length ? h('small.marcas', null, 'Biggest: ' + best.map(([p, f]) => `${G.solo ? 'you' : who(+p)}, ${f.best} cm (${f.name})`).join('. ')) : null].filter(q => !!q));
}
const picture = (c: { cm: number; name: string }) => { const f = story.fish.places.flat().find(q => q.name === c.name); if (!f) return null; const e = fishArt(f.k, f.c), s = Math.max(1.4, Math.min(3.4, 1.2 + c.cm / 45)); e.className = 'pescado'; e.style.width = `${e.width * s}px`; return e; };
/** The line is in the water: this is when something will bite. */
export function bite(ms: number, _at: { x: number; y: number }) {
  if (!el) return; calm(); result = []; catchOf = null; phase = 'wait'; draw();
  for (let t = 700 + Math.random() * 1200; t < ms - 700; t += 900 + Math.random() * 1800) later(() => { const c = el?.querySelector('.corcho'); c?.classList.remove('toque'); void (c as HTMLElement)?.offsetWidth; c?.classList.add('toque'); sfx('texto'); }, t);
  later(() => { phase = 'bite'; since = performance.now(); draw(); sfx('ping'); buzz(60); later(() => { if (phase === 'bite') pull(); }, BITE + 60); }, ms);
}
function pull() {
  const ms = phase === 'bite' ? performance.now() - since : -1; calm(); phase = 'done'; result = [h('p', null, ms < 0 ? 'Too soon. The float hadn’t gone under yet.' : ms > BITE ? 'It let go. Pull as soon as the float goes under.' : 'Something’s coming up…')]; G.send({ a: 'fish', ms: Math.round(ms) }); sfx(ms < 0 || ms > BITE ? 'fallo' : 'cinta'); draw();
}
export function caught(e: { cm: number; name: string; line: string; gold?: number }) { if (!el) return; phase = 'done'; catchOf = e; result = [h('p.pez', null, h('b', null, e.name), ` ${e.cm} cm`), h('p', null, e.line, e.gold ? h('em', null, ` +${e.gold} gold`) : null)]; draw(); }
