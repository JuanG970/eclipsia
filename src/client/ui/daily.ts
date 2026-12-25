import { SETS } from '../../shared/content';
import story from '../../shared/content/story.json';
import { setCounts } from '../../shared/combat';
import { ahead, Session } from '../../shared/session';
import type { DailyBook, Try } from '../../shared/types';
import { sfx } from '../audio';
import { cfg, G } from '../game/app';
import { askDaily } from '../net';
import { face } from './bits';
import { h, openWin, wins } from './dom';
import type { Go } from './title';

/** The fight of the day: one for each of them, on their own phone, and a book in the room where both can see how it went. */
const T = story.together.daily;
interface Page extends Partial<DailyBook> { day: string; you?: number; names?: string[] }
/** Without a line there is still a fight, only nobody to compare with. */
const alone = (): Page => ({ day: new Date(Date.now() - 12 * 3600e3).toISOString().slice(0, 10) });
const code = () => cfg.codes[0]?.code || '', done = (t: Try) => (t.t ? T.score.replace('{t}', String(t.t)).replace('{s}', t.t === 1 ? '' : 's').replace('{h}', String(t.h)) : T.none) + (t.n > 1 ? ` ${T.tries.replace('{n}', String(t.n))}` : '');
let page: Page | null = null, tried = '';

function book(p: Page): HTMLElement | null {
  if (!p.l || p.you === undefined) return null; const me = p.you, him = 1 - me, row = (i: number) => h('li' + (ahead(p.l![i], p.l![1 - i]) ? '.gana' : ''), null, h('b', null, i === me ? 'You' : p.names![i]), h('span', null, p.l![i] ? done(p.l![i]!) : T.yet)), [a, b] = [p.won![me], p.won![him]];
  return h('div.dia', null, h('ul', null, row(me), p.names![him] ? row(him) : null), a + b ? h('small', null, T.won.replace('{a}', String(a)).replace('{b}', `${p.names![him]} ${b}`)) : null);
}
/** First, who goes, against what, and what the other one has done with it. */
export async function daily(go: Go) {
  page = alone(); show(go); const p = await askDaily(code()); if (!p || !wins.some(w => w.id === 'diario')) return; const same = p.day === page.day; page = p; const q = book(p); if (!same || (p.l?.[p.you!])) show(go); else if (q) document.querySelector('.libro')?.replaceChildren(q);
}
function show(go: Go) {
  const p = page!, s = Session.daily(p.day, cfg.name || 'You', { emit() {}, save() {} }), r = s.run, us = r.units.filter(u => !u.team), n = r.units.filter(u => u.team).length;
  openWin('diario', T.title, { cls: 'chica', live: false, draw: b => b.append(h('p.desc', null, T.how), h('div.equipo', null, us.map(u => h('div', null, face(u, 3), h('b', null, u.name), h('small', null, Object.entries(setCounts(u)).filter(([, n]) => n > 1).map(([k]) => SETS[k].name).join(', '))))),
    h('p.desc', null, `${story.areas[r.area]}. ${(r.battle!.obj.k === 'seals' ? T.seals : T.rout).replace('{n}', String(n))}`), h('div.libro', null, book(p) || h('p.pista', null, T.alone)), h('div.fila', null, h('button.boton.oro', { onclick: () => { sfx('confirma'); close(); tried = p.day; go.daily(p.day); } }, p.l?.[p.you!] ? T.again : T.go))) });
}
const close = () => wins.find(w => w.id === 'diario')?.close();
/** After it: how it went, next to the other one. */
export function dailyOver(go: Go) {
  const o = G.s?.daily?.over; if (!o || wins.some(w => w.id === 'diario')) return; const mine = { t: o.win ? o.t : 0, h: o.win ? o.h : 0 }; let sent = false, bye = false;
  const pick = (l: string[]) => l[(o.t * 7 + o.h) % l.length], leave = (again: boolean) => { if (bye) return; bye = true; close(); go.out(); if (again) go.daily(tried); };
  sfx(o.win ? 'cinta' : 'fallo'); openWin('diario', o.win ? T.did : T.lost, { cls: 'chica', live: false, onClose: () => { if (sent) setTimeout(() => leave(false)); }, draw: (b, w) => { b.append(h('p.desc', null, pick(o.win ? T.good : T.bad)), h('div.libro'), h('div.fila', null, h('button.boton.gris', { onclick: () => leave(false) }, T.leave), h('button.boton.oro', { onclick: () => leave(true) }, T.again)));
    if (sent) return; sent = true; void askDaily(code(), tried, mine).then(p => { if (p) page = p; const q = p && book(p); if (q) w.el.querySelector('.libro')?.replaceChildren(q); }); } });
}
