import type { RoomNode } from '../../shared/types';
import { h, icon } from './dom';
import { KIND } from './hud';
import { plant, type Spot } from './plant';

const SVG = 'http://www.w3.org/2000/svg';
const line = (d: string, cls: string) => { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); p.setAttribute('class', cls); return p; };
/** `back` says whether they can walk back to a room from here, and `go` does it. */
export function tree(rooms: RoomNode[], here: string, back: (n: RoomNode) => boolean, go: (n: RoomNode) => void): HTMLElement {
  const t = plant(rooms), X = (s: Spot) => t.w / 2 + s.x, el = h('div.arbol', { style: `width:${t.w}px;height:${t.h}px` }), svg = document.createElementNS(SVG, 'svg'); svg.setAttribute('width', String(t.w)); svg.setAttribute('height', String(t.h)); el.append(svg);
  for (const s of t.l) {
    const f = t.l.find(q => q.n.id === s.from); if (!f) continue; const been = s.n.visited && f.n.visited, open = !been && !s.n.shut && f.n.visited && (f.n.cleared || f.n.id === here), d = s.x ? `M${X(f)} ${f.y} H${X(f) + Math.sign(s.x) * 46} V${s.y} H${X(s)}` : `M${X(f)} ${f.y} V${s.y}`;
    svg.prepend(line(d, 'rama0'), line(d, 'rama' + (s.n.shut ? ' rota' : been ? ' andada' : open ? ' abierta' : '')));
  }
  for (const s of t.l) {
    const n = s.n, can = back(n), me = n.id === here, arms = t.l.filter(q => q.x && q.from === n.id).map(q => Math.sign(q.x)), side = s.x ? '' : !arms.includes(1) ? '.der' : !arms.includes(-1) ? '.izq' : '';
    el.append(h((can ? 'button' : 'div') + '.nudo' + (me ? '.aqui' : '') + (n.kind === 'boss' ? '.jefazo' : '') + (n.cleared && !me ? '.lista' : '') + (n.visited ? '' : '.oculta') + (n.shut ? '.cerrada' : ''), { style: `left:${X(s)}px;top:${s.y}px`, 'aria-label': KIND[n.kind] + (me ? ', you are here' : ''), 'data-k': 'm' + n.id, onclick: can ? () => go(n) : undefined, tip: n.shut ? 'No way in anymore' : undefined }, icon(n.shut ? 'snow' : 'r_' + n.kind, n.kind === 'boss' ? 32 : 26), h('span' + side, null, me ? 'you are here' : n.shut ? 'closed' : KIND[n.kind]), n.cleared && !me ? h('i.hecho', null, icon('check', 14)) : null));
  }
  requestAnimationFrame(() => { const me = el.querySelector('.aqui'), c = el.closest('.cuerpo'); if (!me || !c) return; const a = me.getBoundingClientRect(), b = c.getBoundingClientRect(); if (a.bottom > b.bottom - 30) c.scrollTop += a.bottom - b.bottom + 60; }); // where they are comes first
  return el;
}
