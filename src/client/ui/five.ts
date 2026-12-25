import { G, online, run } from '../game/app';
import { buzz, sfx } from '../audio';
import { other, who } from './bits';
import { calm, h, icon } from './dom';
import { toast } from './show';

/** A hand goes up during a move for two. If both of them tap it, the gauge doesn't start again from zero. */
let el: HTMLElement | null = null, done = false, timers: number[] = [], late = 0;
/** Is there a hand in the air? Whatever opens by itself waits for it. */
let still = 0; export const fiveUp = () => !!el || Date.now() < still, five = { over: () => {} };
const close = () => { timers.forEach(clearTimeout); timers = []; const was = !!el; el?.remove(); el = null; if (was) { if (!done) calm('#abajo', 600); /* a hand that comes late doesn't press the button that was behind */ five.over(); } };
/** After a win it stays up a little longer. */
export function highFive(ms = 3200) {
  close(); clearTimeout(late); done = false; const b = h('button.choca', { 'aria-label': 'High five', onpointerdown: (e: Event) => { e.preventDefault(); hit(); }, onclick: () => hit() }, icon('hand', 62), h('b', null, 'High five!')), me = el = b;
  document.getElementById('ui')!.append(b); timers.push(window.setTimeout(() => { if (!done && el === me) close(); }, ms));
}
function hit() {
  if (!el || done) return; done = true; const b = el; b.classList.add('dada'); calm('#abajo', 1000); timers.push(window.setTimeout(() => b.classList.add('pasa'), 700)); /* it goes on waiting, but no longer in the way */ sfx('elige'); buzz(15); G.send({ a: 'clap' });
  timers.push(window.setTimeout(close, 5000)); if (!G.solo) late = window.setTimeout(() => { if (online(other()) && run()) toast(`${who(other())} left you hanging. Your hand stays up, just in case`, 'hand'); }, 12000); // the other phone may still be watching the blow
}
/** The two hands met. */
export function slap() { clearTimeout(late); if (!el) return; const e = el; el = null; timers.forEach(clearTimeout); timers = []; e.classList.add('si'); still = Date.now() + 1100; setTimeout(() => e.remove(), 420); setTimeout(() => five.over(), 1150); }
