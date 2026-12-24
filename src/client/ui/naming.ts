import { DUOS } from '../../shared/content';
import { G, run } from '../game/app';
import { sfx } from '../audio';
import { btn, moveName } from './bits';
import { h, icon, openWin, wins } from './dom';

/** Moves for two deserve better names than the ones they come with. */
const A = ['The Double', 'The Flying', 'The Emergency', 'Operation', 'The Unnecessary', 'The Sunday', 'Grandma’s', 'The Legendary', 'The Accidental', 'The Upside-Down'], B = ['Pancake', 'Sock Drawer', 'Turkey', 'Snow Day', 'Piñata', 'Doorbell', 'Nap', 'Trombone', 'Sandwich', 'Avalanche'];
const pick = <T>(l: T[]) => l[Math.floor(Math.random() * l.length)]; let text = '';
export function nameMove(id: string) {
  const d = DUOS[id]; text = G.s!.meta.names?.[id] || ''; const had = text;
  openWin('nombre', 'That move needs a name', { cls: 'chica', patch: () => (G.s!.meta.names?.[id] || '') === had, draw: b => {
    const now = G.s!.meta.names?.[id] || ''; if (now !== had) { wins.find(w => w.id === 'nombre')?.close(); return; } // the other one got there first
    const inp = h('input', { type: 'text', maxLength: 22, value: text, placeholder: d.name, 'data-k': 'nombre', enterKeyHint: 'done', oninput: (e: Event) => { text = (e.target as HTMLInputElement).value; } }) as HTMLInputElement, close = () => wins.find(w => w.id === 'nombre')?.close();
    b.append(h('div.jugada', null, icon(d.icon, 56)), h('p.desc', null, `${d.name} is what everybody calls it. What do the two of you call it?`), h('form.fila', { onsubmit: (e: Event) => { e.preventDefault(); if (text.trim() !== had) G.send({ a: 'name', skill: id, text }); sfx('confirma'); close(); } }, inp, h('button.boton.oro', { type: 'submit' }, 'That’s it')), h('div.fila', null, btn('Surprise me', () => { text = `${pick(A)} ${pick(B)}`; inp.value = text; sfx('elige'); }, 'n'), btn('Leave it', close, 'gris')));
  } });
}
/** Once a fight is over, the first time they have used a move that still has its old name. */
let used = ''; const asked = new Set<string>();
export const struck = (id: string) => { used = id; };
export function namingTick() { if (used && G.s?.stage !== 'run') used = ''; const r = run(); if (!used || !r || r.battle || wins.length || !(r.place === 'refuge' || r.scene.kind === 'camp')) return; /* it waits for a quiet place */ const id = used; used = ''; if (asked.has(id) || G.s!.meta.names?.[id]) return; asked.add(id); nameMove(id); }
/** The list in the journal, to change one's mind. */
export const moveList = () => { const n = G.s!.meta.names || {}, l = Object.keys(DUOS).filter(k => n[k]); return l.length ? [h('h4', null, 'Your moves'), h('div.nombres', null, l.map(k => h('button.hab', { onclick: () => { wins.find(w => w.id === 'mapa')?.close(); nameMove(k); }, 'data-k': 'n' + k }, icon(DUOS[k].icon, 28), h('div', null, h('b', null, moveName(k)), h('small', null, DUOS[k].name)))))] : []; };
