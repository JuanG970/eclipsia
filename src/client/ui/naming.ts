import { DUOS } from '../../shared/content';
import story from '../../shared/content/story.json';
import type { Unit } from '../../shared/types';
import { G, run } from '../game/app';
import { sfx } from '../audio';
import { btn, moveName, other, who } from './bits';
import { h, icon, openWin, wins } from './dom';

/** Moves for two deserve better names than the ones they come with. */
const A = ['The Double', 'The Flying', 'The Emergency', 'Operation', 'The Unnecessary', 'The Sunday', 'Grandma’s', 'The Legendary', 'The Accidental', 'The Upside-Down'], B = ['Pancake', 'Sock Drawer', 'Turkey', 'Snow Day', 'Piñata', 'Doorbell', 'Nap', 'Trombone', 'Sandwich', 'Avalanche'];
const pick = <T>(l: T[]) => l[Math.floor(Math.random() * l.length)]; let text = '';
export function nameMove(id: string) {
  const d = DUOS[id]; text = G.s!.meta.names?.[id] || ''; const had = text;
  openWin('nombre', 'That move needs a name', { cls: 'chica', patch: () => (G.s!.meta.names?.[id] || '') === had, draw: b => {
    const now = G.s!.meta.names?.[id] || ''; if (now !== had) { wins.find(w => w.id === 'nombre')?.close(); return; } // the other one got there first
    const inp = h('input', { type: 'text', maxLength: 22, value: text, placeholder: d.name, 'data-k': 'nombre', enterKeyHint: 'done', oninput: (e: Event) => { text = (e.target as HTMLInputElement).value; } }) as HTMLInputElement, close = () => wins.find(w => w.id === 'nombre')?.close();
    b.append(h('div.jugada', null, icon(d.icon, 56)), h('p.desc', null, `${d.name} is what everybody calls it. What do the two of you call it?`), h('form.fila', { onsubmit: (e: Event) => { e.preventDefault(); if (text.trim() !== had) G.send({ a: 'name', skill: id, text }); sfx('confirma'); close(); } }, inp, h('button.boton.oro', { type: 'submit' }, 'That’s it')), h('div.fila', null, btn('Surprise me', () => { do text = `${pick(A)} ${pick(B)}`; while (text.length > 22); inp.value = text; sfx('elige'); }, 'n'), btn('Leave it', close, 'gris')));
  } });
}
/** What the other one's hero shouts when it goes well. It stays a secret until it's out. */
let cry = '', last = '';
export function writeCry() {
  const T = story.together.cry, b = who(G.solo ? G.you : other()), old = G.s!.meta.cry?.[G.solo ? G.you : other()]?.t || last; cry = old;
  openWin('grito', T.title.replaceAll('{b}', b), { cls: 'chica', live: false, draw: w => {
    const inp = h('input', { type: 'text', maxLength: 40, value: cry, placeholder: T.hint, 'data-k': 'grito', enterKeyHint: 'done', oninput: (e: Event) => { cry = (e.target as HTMLInputElement).value; } }) as HTMLInputElement, give = () => { if (!cry.trim()) return; last = cry; G.send({ a: 'cry', text: cry }); sfx('confirma'); wins.find(q => q.id === 'grito')?.close(); };
    w.append(h('div.jugada', null, icon('shout', 56)), h('p.desc', null, (G.solo ? T.alone : T.how).replaceAll('{b}', b)), h('form.fila', { onsubmit: (e: Event) => { e.preventDefault(); give(); } }, inp, h('button.boton.oro', { type: 'submit' }, T.give)), h('div.fila', null, btn(T.random, () => { cry = pick(T.picks.filter(t => t !== cry)); inp.value = cry; sfx('elige'); }, 'n')));
  } });
}
/** One wish each, at the well. The other one reads it when the night is over. */
let wished = '';
export function makeWish() {
  const T = story.together.wish, b = G.solo ? '' : who(other()), picks = T.picks.filter(t => b || !t.includes('{b}')).map(t => t.replaceAll('{b}', b)).filter(t => t.length <= 40); if (run()?.wish?.[G.you]) return;
  openWin('deseo', T.title, { cls: 'chica', live: false, draw: w => {
    const inp = h('input', { type: 'text', maxLength: 40, value: wished, placeholder: T.hint, 'data-k': 'deseo', enterKeyHint: 'done', oninput: (e: Event) => { wished = (e.target as HTMLInputElement).value; } }) as HTMLInputElement, give = () => { if (!wished.trim()) return; G.send({ a: 'wish', text: wished }); wished = ''; sfx('confirma'); wins.find(q => q.id === 'deseo')?.close(); };
    w.append(h('div.jugada', null, icon('star', 56)), h('p.desc', null, (G.solo ? T.alone : T.how).replaceAll('{b}', b)), h('form.fila', { onsubmit: (e: Event) => { e.preventDefault(); give(); } }, inp, h('button.boton.oro', { type: 'submit' }, T.give)), h('div.fila', null, btn(T.random, () => { wished = pick(picks.filter(t => t !== wished)).slice(0, 40); inp.value = wished; sfx('elige'); }, 'n')));
  } });
}
/** The way in from a character's page, with what the reader's own hero has been made to shout. */
export function cryLine(u: Unit): HTMLElement | null {
  const T = story.together.cry, q = G.s!.meta.cry?.[u.owner]; if (u.kind !== 'hero') return null; const own = u.owner === G.you;
  return h('div.fila.grito', null, q?.t ? h('p', null, h('small', null, own && !G.solo ? T.mine.replaceAll('{b}', who(other())) : T.over), `“${q.t}”`) : null, own && !G.solo ? null : btn(q || (last && !own) ? T.again : G.solo ? T.own : T.write, writeCry, 'n'));
}
/** Once a fight is over, the first time they have used a move that still has its old name. */
let used = ''; const asked = new Set<string>();
export const struck = (id: string) => { used = id; };
export function namingTick() { if (used && G.s?.stage !== 'run') used = ''; const r = run(); if (!used || !r || r.battle || wins.length || !(r.place === 'refuge' || r.scene.kind === 'camp')) return; /* it waits for a quiet place */ const id = used; used = ''; if (asked.has(id) || G.s!.meta.names?.[id]) return; asked.add(id); nameMove(id); }
/** The list in the journal, to change one's mind. */
export const moveList = () => { const n = G.s!.meta.names || {}, l = Object.keys(DUOS).filter(k => n[k]); return l.length ? [h('h4', null, 'Your moves'), h('div.nombres', null, l.map(k => h('button.hab', { onclick: () => { wins.find(w => w.id === 'mapa')?.close(); nameMove(k); }, 'data-k': 'n' + k }, icon(DUOS[k].icon, 28), h('div', null, h('b', null, moveName(k)), h('small', null, DUOS[k].name)))))] : []; };
