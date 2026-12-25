import { SETS } from '../../shared/content';
import { setCounts } from '../../shared/combat';
import story from '../../shared/content/story.json';
import { ahead, Session } from '../../shared/session';
import type { DailyBook, Try } from '../../shared/types';
import { sfx } from '../audio';
import { cfg, G } from '../game/app';
import { askDaily, dropTry, keptTry, type Moves } from '../net';
import { face } from './bits';
import { h, openWin, wins } from './dom';
import type { Go } from './title';

/** The fight of the day: one for each of them, on their own phone, and a book in the room where both can see how it went. */
const T = story.together.daily;
interface Page extends Partial<DailyBook> { day: string; you?: number; names?: string[] }
interface Owed { code: string; day: string; s: { t: number; h: number; how?: string } }
/** Without a line there is still a fight, only nobody to compare with. */
const alone = (): Page => ({ day: new Date(Date.now() - 12 * 3600e3).toISOString().slice(0, 10) });
/** The room they share is the one where somebody else has sat down, however many were opened since. */
const code = () => (cfg.codes.find(c => c.who) || cfg.codes[0])?.code || '';
const fill = (t: string, o: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));
const done = (t: Try | { t: number; h: number; n?: number }) => (t.t ? fill(T.score, { t: t.t, s: t.t === 1 ? '' : 's', h: t.h }) : T.none) + ((t.n || 0) > 1 ? ` ${fill(T.tries, { n: t.n! })}` : '');
let page: Page | null = null, tried = '';

/** What couldn't be written down for want of a line waits on this phone. */
const OWED = 'eclipsia:owed';
const owed = (): Owed | null => { try { return JSON.parse(localStorage.getItem(OWED) || 'null'); } catch { return null; } };
const owe = (o: Owed | null) => { try { if (o) localStorage.setItem(OWED, JSON.stringify(o)); else localStorage.removeItem(OWED); } catch { /* private window */ } };
async function ask(s?: Owed): Promise<Page | null> {
  const old = owed(); if (old && !s) { const p = await askDaily(old.code, old.day, old.s); if (p) owe(null); if (p && old.code === code()) return p; }
  if (s) { const best = old && old.day === s.day && old.code === s.code && ahead({ ...old.s, n: 1 }, { ...s.s, n: 1 }) ? old : s; const p = await askDaily(best.code, best.day, best.s); owe(p ? null : best); return p; }
  return askDaily(code());
}
const played = (t?: Try | null) => !!t, moves = (t?: Try | null): Moves | null => { try { return t?.how ? JSON.parse(t.how) : null; } catch { return null; } };

function book(p: Page, go: Go): HTMLElement | null {
  if (!p.l || p.you === undefined) return null; const me = p.you, him = 1 - me, name = p.names![him], level = !!p.l[0]?.t && !!p.l[1]?.t && !ahead(p.l[0], p.l[1]) && !ahead(p.l[1], p.l[0]);
  const row = (l: (Try | null)[], i: number) => h('li' + (ahead(l[i], l[1 - i]) ? '.gana' : ''), null, h('b', null, i === me ? 'You' : p.names![i]), h('span', null, l[i] ? done(l[i]!) : T.yet)), [a, b] = [p.won![me], p.won![him]];
  const watch = (day: string, t: Try | null | undefined, text: string) => { const m = moves(t); return m ? h('button.liberar', { onclick: () => { sfx('elige'); close(); setTimeout(() => go.watch(day, name, m)); /* the window that closes also puts away the fight behind it, so that goes first */ } }, text) : null; };
  return h('div.dia', null, h('ul', null, row(p.l, me), name ? row(p.l, him) : null), level ? h('small', null, T.level) : null,
    // seeing how it is done comes after having done it
    name && p.l[me]?.t && p.l[him]?.t ? watch(p.day, p.l[him], fill(T.watch, { b: name })) : null,
    name && p.last?.l.some(t => t?.t) ? h('div.ayer', null, h('small', null, `${T.yesterday} ${[me, him].map(i => `${i === me ? 'you' : name}, ${p.last!.l[i]?.t ? fill(T.brief, { t: p.last!.l[i]!.t, s: p.last!.l[i]!.t === 1 ? '' : 's', h: p.last!.l[i]!.h }) : T.missed}`).join('; ')}.`), watch(p.last.day, p.last.l[him], fill(T.watch, { b: name }))) : null,
    a + b ? h('small', null, fill(T.won, { a, b: `${name} ${b}` })) : null);
}
/** First, who goes, against what, and what the other one has done with it. */
export async function daily(go: Go) {
  page = alone(); show(go); const p = await ask(); if (!p || !wins.some(w => w.id === 'diario')) return; const same = p.day === page.day; page = p; const q = book(p, go); if (!same || played(p.l?.[p.you!])) show(go); else if (q) document.querySelector('.libro')?.replaceChildren(q);
}
function show(go: Go) {
  const p = page!, s = Session.daily(p.day, cfg.name || 'You', { emit() {}, save() {} }), r = s.run, us = r.units.filter(u => !u.team), n = r.units.filter(u => u.team).length, half = keptTry(p.day);
  const start = (again: boolean) => { sfx('confirma'); close(); if (again) dropTry(); tried = p.day; go.daily(p.day); };
  openWin('diario', T.title, { cls: 'chica', live: false, draw: b => b.append(h('p.desc.regla-dia', null, T.how), h('div.equipo', null, us.map(u => h('div', null, face(u, 3), h('b', null, u.name), h('small', null, Object.entries(setCounts(u)).filter(([, n]) => n > 1).map(([k]) => SETS[k].name).join(', '))))),
    h('p.desc', null, `${story.areas[r.area]}. ${fill(r.battle!.obj.k === 'seals' ? T.seals : T.rout, { n })}`), h('div.libro', null, book(p, go) || h('p.pista', null, T.alone)), h('div.fila.pie', null, half ? h('button.boton.gris', { onclick: () => start(true) }, T.fresh) : null, h('button.boton.oro', { onclick: () => start(false) }, half ? T.on : played(p.l?.[p.you!]) ? T.again : T.go))) });
}
const close = () => wins.find(w => w.id === 'diario')?.close();
/** The other one has already done it: a few words for the button on the title. */
export async function dare(): Promise<string | null> {
  if (!cfg.codes.some(c => c.who)) return null; const p = await ask(); if (!p?.l || p.you === undefined) return null; page = p; const his = p.l[1 - p.you]; return his?.t && !ahead(p.l[p.you], his) ? fill(T.dare, { b: p.names![1 - p.you], t: his.t }) : null;
}
/** Whose fight it is that they are watching, and the way out of it. Called with nothing, it takes that away. */
export function watching(name?: string, stop?: () => void) {
  document.querySelector('.viendo-pie')?.remove(); document.body.classList.toggle('viendo', !!name); if (name) document.getElementById('ui')!.append(h('div.viendo-pie', null, h('b', null, fill(T.showing, { b: name })), h('button.boton.n', { onclick: () => { sfx('elige'); stop?.(); } }, T.stop)));
}
/** After it: how it went, next to the other one. */
export function dailyOver(go: Go, how?: string) {
  const d = G.s?.daily, o = d?.over; if (!o || wins.some(w => w.id === 'diario')) return; let sent = false, bye = false;
  const pick = (l: string[]) => l[(o.t * 7 + o.h) % l.length], day = d.show ? alone().day : tried, leave = (again: boolean) => { if (bye) return; bye = true; close(); go.out(); if (again) { tried = page?.day || day; go.daily(tried); } };
  const pie = (no: string, yes: string) => h('div.fila.pie', null, h('button.boton.gris', { onclick: () => leave(false) }, no), h('button.boton.oro', { onclick: () => leave(true) }, yes)), onClose = () => { if (sent) setTimeout(() => leave(false)); };
  if (d.show) { sfx('cinta'); sent = true; openWin('diario', fill(T.shown, { b: d.show }), { cls: 'chica', live: false, onClose, draw: b => b.append(h('p.desc', null, `${fill(T.brief, { t: o.t, s: o.t === 1 ? '' : 's', h: o.h })}.`), pie(T.leave, T.mine)) }); return; }
  dropTry(); sfx(o.win ? 'cinta' : 'fallo'); const mine: Owed = { code: code(), day: tried, s: { t: o.win ? o.t : 0, h: o.win ? o.h : 0, ...(o.win && how ? { how } : {}) } };
  openWin('diario', o.win ? T.did : T.lost, { cls: 'chica', live: false, onClose, draw: (b, w) => {
    b.append(h('p.desc', null, pick(o.win ? T.good : T.bad)), h('div.libro', null, h('div.dia', null, h('ul', null, h('li', null, h('b', null, 'You'), h('span', null, done(mine.s)))))), pie(T.leave, T.again)); if (sent) return; sent = true;
    void ask(mine).then(p => { const box = w.el.querySelector('.libro'); if (!p) { if (mine.code) box?.append(h('small.pista', null, T.offline)); return; } page = p; if (p.day !== mine.day) { box?.append(h('small.pista', null, T.late)); return; } const q = book(p, go); if (q) box?.replaceChildren(q); });
  } });
}
