import { G, online, run } from '../game/app';
import { sfx } from '../audio';
import { other, who } from './bits';
import { h, icon } from './dom';
import { toast } from './show';

/** A hand goes up during a move for two. If both of them tap it, the gauge doesn't start again from zero. */
let el: HTMLElement | null = null, done = false, timers: number[] = [];
const close = () => { timers.forEach(clearTimeout); timers = []; el?.remove(); el = null; };
export function highFive() {
  close(); done = false; const b = h('button.choca', { 'aria-label': 'High five', onpointerdown: (e: Event) => { e.preventDefault(); hit(); }, onclick: () => hit() }, icon('hand', 62), h('b', null, 'High five!')), me = el = b;
  document.getElementById('ui')!.append(b); timers.push(window.setTimeout(() => { if (!done && el === me) close(); }, 3200));
}
function hit() {
  if (!el || done) return; done = true; el.classList.add('dada'); sfx('elige'); navigator.vibrate?.(15); G.send({ a: 'clap' });
  timers.push(window.setTimeout(() => { if (el) { close(); if (!G.solo && online(other()) && run()) toast(`${who(other())} left you hanging`, 'hand'); } }, 5000));
}
/** The two hands met. */
export function slap() { if (!el) return; const e = el; el = null; timers.forEach(clearTimeout); timers = []; e.classList.add('si'); setTimeout(() => e.remove(), 420); }
