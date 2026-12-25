import { cfg, G, hero, run } from '../game/app';
import { sfx } from '../audio';
import { face, other, who } from './bits';
import { h, icon, wins } from './dom';

/** Two people who want different things: whoever taps first when the lantern lights up gets their way. */
type Phase = 'dark' | 'lit' | 'mine' | 'over';
let el: HTMLElement | null = null, id = '', phase: Phase = 'dark', timers: number[] = [], since = 0, born = 0, note = '';
const later = (f: () => void, ms: number) => { timers.push(window.setTimeout(f, ms)); }, calm = () => { timers.forEach(clearTimeout); timers = []; };
export const dueling = () => !!el;
const key = (e: KeyboardEvent) => { if ([' ', 'Enter'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) tap(); } };
export function close() { calm(); el?.remove(); el = null; removeEventListener('keydown', key, true); }

/** Opens the lantern when a vote needs it, and puts it away if the vote went on without it. */
export function duelTick() {
  const q = run()?.prompt, d = q?.duel; if (!q || !d) { if (el && phase !== 'over') close(); return; } if (el && id === q.id) { paint(); return; }
  close(); wins.find(w => w.id === 'suceso')?.close(); id = q.id; note = ''; born = Date.now(); phase = d.taps[G.you] !== null ? 'mine' : 'dark'; const text = (p: number) => q.options.find(o => o.id === q.votes[p])?.text || '';
  const side = (p: number) => { const u = hero(p); return h('div.' + (p === G.you ? 'yo' : 'tu'), null, u ? face(u, 2) : null, h('div', null, h('small', null, p === G.you ? 'You want' : `${who(p)} wants`), h('b', null, text(p)))); };
  el = h('div.velo.duelo', { role: 'dialog', 'aria-label': 'The lantern decides', onpointerdown: (e: Event) => { e.preventDefault(); tap(); } }, h('div.ventana.media', null, h('h2', null, q.art === 'bout' ? q.title : 'The lantern decides'), q.art === 'bout' ? h('small.pista', null, q.text) : null, side(G.you), side(other()), h('div.farol', null, h('i'), icon('lantern', 108)), h('p', { 'aria-live': 'assertive' })));
  document.getElementById('ui')!.append(el); addEventListener('keydown', key, true); sfx('cinta'); paint();
  if (phase === 'dark') { if (!cfg.calm) for (let t = 900 + Math.random() * 700; t < d.ms - 500; t += 700 + Math.random() * 1500) later(() => { const f = el?.querySelector('.farol'); f?.classList.remove('tiembla'); void (f as HTMLElement)?.offsetWidth; f?.classList.add('tiembla'); sfx('texto'); }, t); later(() => { since = performance.now(); phase = 'lit'; paint(); sfx('luz'); /* no buzz: an iPhone has none, and it has to be fair */ }, d.ms); }
  // whoever never taps, or has gone, must not keep the other one waiting
  later(ask, d.ms + 7500);
}
function ask() { if (!el || phase === 'over') return; G.send({ a: 'duel' }); later(ask, 3000); }
function paint() {
  if (!el) return; const d = run()?.prompt?.duel; el.dataset.f = phase; const p = el.querySelector('p')!;
  p.textContent = phase === 'dark' ? 'Tap as soon as it lights up. Not before!' : phase === 'lit' ? 'NOW!' : phase === 'mine' ? `${note}${d && d.taps[other()] === null ? ` Waiting for ${who(other())}…` : ''}`.trim() : note;
}
function tap() {
  if (!el || (phase !== 'dark' && phase !== 'lit') || Date.now() - born < 700 /* the second half of a double tap on the vote */) return; const ms = phase === 'lit' ? Math.round(performance.now() - since) : -1; if (ms < 0) calm(), later(ask, 9000);
  phase = 'mine'; note = ms < 0 ? 'Too soon! It hadn’t lit up yet.' : `${(ms / 1000).toFixed(2)} seconds.`; sfx(ms < 0 ? 'fallo' : 'elige'); G.send({ a: 'duel', ms }); paint();
}
const tally = (n: number[]) => (n[0] === n[1] ? `${n[0]} all.` : n[G.you] > n[other()] ? `${n[G.you]} to ${n[other()]} for you.` : `${n[other()]} to ${n[G.you]} for ${who(other())}.`);
/** The result, for as long as it takes to read. */
export async function verdict(e: { win: number; ms: (number | null)[]; luck?: boolean; gone?: boolean; text: string; bout?: number[] }, wait: (s: number) => Promise<void>) {
  const t = (p: number) => (e.ms[p] == null ? 'nothing' : `${(e.ms[p]! / 1000).toFixed(2)} s`); if (!el) return;
  calm(); phase = 'over'; el.querySelector('.farol')?.classList.remove('tiembla'); el.querySelector(e.win === G.you ? '.yo' : '.tu')?.classList.add('gana'); const early = e.ms[1 - e.win] != null && e.ms[1 - e.win]! < 0; note = e.gone && e.ms[1 - e.win] == null ? (e.win === G.you ? `${who(1 - e.win)}’s phone was asleep. This one’s yours.` : 'Your phone was asleep when it lit up.') : e.luck && e.ms.every(m => m === null || m < 0) ? (e.ms.every(m => m !== null) ? 'Neither of you could wait. The lantern goes out in a huff, and you both get long, soft ears.' : 'Nobody? The lantern goes out in a huff, and you both get long, soft ears.') : e.luck ? `A tie! Luck sides with ${e.win === G.you ? 'you' : who(e.win)}.` : early ? `${e.win === G.you ? who(1 - e.win) : 'You'} couldn’t wait.${e.ms[e.win] == null || e.ms[e.win]! < 0 ? '' : ` ${e.win === G.you ? 'You' : who(e.win)} could: ${t(e.win)}.`}` : `${e.win === G.you ? 'You were' : who(e.win) + ' was'} faster: ${t(e.win)} against ${t(1 - e.win)}.`; if (e.bout) note += ` ${tally(e.bout)}`; paint(); sfx(e.win === G.you ? 'bien' : 'fallo'); await wait(2.4); close();
}
