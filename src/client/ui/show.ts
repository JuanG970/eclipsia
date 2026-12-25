import { calm, h, icon } from './dom';
import { cfg, G, run } from '../game/app';
import { ENEMIES } from '../../shared/content';
import { portrait } from '../art/tex';
import { sfx } from '../audio';
import type { Unit } from '../../shared/types';
const top = () => document.getElementById('avisos')!;
const waiting: HTMLElement[] = []; let due = 0, after = 0;
/** One short line. They wait for their turn: never more than fit, and never over the ribbon that announces something big. */
export function toast(text: string, ic?: string, cls = '') {
  if (!text || [...waiting, ...document.getElementById('toasts')!.children].some(e => e.textContent === text && !e.classList.contains('fuera'))) return; const e = h('div.aviso.' + (cls || 'n'), { role: 'status' }, ic ? icon(ic, 24) : null, h('span', null, text)); e.dataset.born = String(Date.now()); if (waiting.length > 7) waiting.shift(); waiting.push(e); clearTimeout(due); flow();
}
/** What was said over there has nothing to do with here. */
export function hushToasts() { waiting.length = 0; document.getElementById('toasts')!.replaceChildren(); }
function flow() {
  const box = document.getElementById('toasts')!, big = !!bn?.isConnected && (/win|set|level|boss/.test(bn.className) || !!bn.querySelector('span')); if (big) after = Date.now() + 500; const ribbon = big || Date.now() < after || document.body.classList.contains('posando') /* nor over their faces while they pose */ || (!!waiting.length && !waiting[0].classList.contains('malo') && Date.now() - +waiting[0].dataset.born! < 9000 && !!document.querySelector('.eleccion')); /* nor over a choice that has just opened */ while (!ribbon && waiting.length && box.children.length < (innerHeight < 620 ? 2 : 4)) { const e = waiting.shift()!; e.dataset.at = String(Date.now()); const ms = (2600 + e.textContent!.length * 30) * (waiting.length > 3 ? 0.6 : 1); box.append(e); setTimeout(() => e.classList.add('fuera'), ms); setTimeout(() => { e.remove(); flow(); }, ms + 400); }
  clearTimeout(due); if (ribbon && waiting.length) due = window.setTimeout(flow, 250);
}
/** Something big is about to be said: the small lines go back to the queue, or away if they have been read. */
const recall = () => { for (const e of [...document.getElementById('toasts')!.children].reverse() as HTMLElement[]) { if (Date.now() - +(e.dataset.at || 0) < 1300) waiting.unshift(e.cloneNode(true) as HTMLElement); e.remove(); } };
let bn: HTMLElement | null = null;
/** Large ribbon over the map. Returns how long it deserves to be alone on screen. */
export function banner(text: string, sub?: string, kind = 'small'): number { bn?.remove(); if (sub || /win|set|level|boss/.test(kind)) recall(); const e = h('div.cinta.' + kind, null, h('b', null, text), !sub ? null : kind === 'win' ? h('span', null, sub.split('\n').map((l, i) => h(!i ? 'i' : / level \d+/.test(l) ? 'small' : 'em', null, l))) : h('span', null, sub)); bn = e; if (kind === 'set') { e.classList.add('sobre'); document.getElementById('toasts')!.parentElement!.append(e); } /* they are looking at their bag */ else top().append(e); const d = kind === 'boss' ? 2.6 : kind === 'place' ? 2.4 : kind === 'win' ? 2.6 + Math.max(0, (sub?.length || 0) - 30) * 0.024 : kind === 'set' ? 2.8 : kind === 'turn' || kind === 'turnE' ? 1.1 : kind === 'battle' ? 2.2 + (sub ? 1 : 0) : Math.max(1.7, sub ? 0.7 + sub.length * 0.045 : 0); setTimeout(() => e.classList.add('fuera'), (d * 1000) / Math.max(1, cfg.speed * 0.8)); setTimeout(() => e.remove(), (d * 1000) / Math.max(1, cfg.speed * 0.8) + 350); return kind === 'secret' ? d * 0.9 : kind === 'turn' || kind === 'turnE' ? 0.7 : kind === 'battle' || kind === 'boss' ? 1.5 : kind === 'set' || kind === 'win' ? 1.2 : kind === 'place' ? 0.2 : 0.7; }
/** Two faces cut across the screen when they act as one. Returns how long it needs. */
export function cutin(a: Partial<Unit>, b: Partial<Unit>, name: string): number {
  bn?.remove(); const d = cfg.calm ? 0.9 : 1.25, side = (u: Partial<Unit>, c: string) => h('div.' + c, null, h('i'), portrait(u, 6)), e = h('div.corte' + (cfg.calm ? '.quieto' : ''), { role: 'status', 'aria-label': `${a.name} and ${b.name}: ${name}` }, side(a, 'uno'), side(b, 'dos'), h('b', null, h('small', null, `${a.name} & ${b.name}`), name));
  bn = e; top().append(e); const ms = (d * 1000) / Math.max(1, cfg.speed * 0.8); setTimeout(() => e.classList.add('fuera'), ms); setTimeout(() => e.remove(), ms + 260); return d;
}
/** A set has come together: the two phones stop for a moment to look at what it does. A tap is enough to go on. */
export function gleam(u: Partial<Unit>, e: { text: string; sub?: string; say?: string; up?: [string, number, number][] }, color: string): Promise<void> {
  bn?.remove(); recall(); return new Promise(ok => {
    const ups = (e.up || []).map(([k, a, b]) => ({ a, b, k, n: h('b', null, String(cfg.calm ? b : a)) })), el = h('div.momento' + (cfg.calm ? '.quieto' : ''), { role: 'status', 'aria-label': `${u.name}: ${e.text}`, style: `--c:${color}` }, h('i'), portrait(u, 7), h('small', null, u.name || ''), h('h2', null, e.text), e.say || e.sub ? h('p', null, e.say || e.sub!) : null, ups.length ? h('div.subidas', null, ups.map(q => h('div', null, h('span', null, q.k), h('em', null, String(q.a)), h('i', null, '→'), q.n))) : null);
    bn = el; document.getElementById('toasts')!.parentElement!.append(el); const t0 = Date.now(), speed = Math.max(1, cfg.speed * 0.8); let gone = false; const theirs = !G.solo && u.owner !== undefined && u.owner !== G.you;
    const count = cfg.calm ? 0 : window.setInterval(() => { const f = Math.min(1, Math.max(0, (Date.now() - t0 - 450) / 900)); for (const q of ups) q.n.textContent = String(Math.round(q.a + (q.b - q.a) * f)); if (f >= 1) { clearInterval(count); if (ups.length) sfx('confirma'); } }, 60);
    if (theirs) el.append(h('button.boton.oro', { onclick: () => { G.send({ a: 'emote', k: 'star' }); end(); } }, 'Ooh!'));
    const end = () => { if (gone) return; gone = true; clearInterval(count); el.classList.add('fuera'); setTimeout(() => el.remove(), 260); ok(); }; el.onclick = () => { if (Date.now() - t0 > 600) end(); }; setTimeout(end, (3000 + Math.max(0, (e.say || e.sub || '').length - 40) * 25) / speed);
  });
}
function faceOf(who: string): HTMLCanvasElement | null { const r = run(); const u = r?.units.find(q => q.name === who || q.name.startsWith(who)) || r?.scene.npcs.find(n => n.name.startsWith(who)); if (u) return portrait(u, 4); const all = Object.values(ENEMIES), e = all.find(q => q.name.startsWith(who + ',')) || all.find(q => q.name.startsWith(who)); return e ? portrait({ sprite: e.sprite } as Partial<Unit>, 4) : null; }
let closeNow: (() => void) | null = null;
/** Story text. Tap to complete the line, tap again for the next one. */
export function cine(lines: { who?: string; text: string }[], art?: HTMLElement, note?: string): Promise<void> {
  closeNow?.(); return new Promise(ok => {
    let i = -1, t = 0, full = true; const tx = h('p'), nm = h('b'), pic = h('div.cara'), el = h('div.cine' + (art ? '.cuadro' : ''), { role: 'dialog', 'aria-live': 'polite' }, h('div.hoja', null, art || null, pic, h('div.txt', null, nm, tx, note ? h('small.premio', null, note) : null), h('div.sig', null, '▼'), lines.length > 2 ? h('button.saltar', { onclick: (e: Event) => { e.stopPropagation(); end(); } }, 'Skip') : null));
    const end = () => { if (closeNow !== end) return; closeNow = null; calm('#abajo', 700); calm('.eleccion', 500); /* one tap too many at the end of a story */ clearInterval(t); removeEventListener('keydown', key, true); el.classList.add('fuera'); setTimeout(() => el.remove(), 220); ok(); };
    const next = () => { if (!full) { full = true; clearInterval(t); tx.textContent = lines[i].text; el.classList.add('listo'); return; } if (++i >= lines.length) return end(); const L = lines[i]; nm.textContent = L.who || ''; const f = L.who ? faceOf(L.who) : null; pic.replaceChildren(...(f ? [f] : [])); el.classList.toggle('con', !!f); el.classList.remove('listo'); full = false; let n = 0; clearInterval(t); if (cfg.calm) { full = true; tx.textContent = L.text; el.classList.add('listo'); return; } tx.textContent = ''; const ghost = L.text; t = window.setInterval(() => { n += 2; tx.replaceChildren(ghost.slice(0, n), h('i.resto', { 'aria-hidden': 'true' }, ghost.slice(n))); if (n % 6 === 0) sfx('texto'); if (n >= ghost.length) { full = true; clearInterval(t); el.classList.add('listo'); } }, 26); };
    const key = (e: KeyboardEvent) => { if ([' ', 'Enter', 'Escape', 'e', 'E'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape') end(); else next(); } };
    closeNow = end; el.addEventListener('click', next); addEventListener('keydown', key, true); document.getElementById('ui')!.append(el); next();
  });
}
export const cineOpen = () => !!closeNow; export const closeCine = () => closeNow?.();
/** Curtain between rooms. */
export async function curtain(mid: () => void) { const c = document.getElementById('telon')!; c.className = 'baja'; await new Promise(r => setTimeout(r, document.hidden || cfg.calm ? 0 : 230)); try { mid(); } finally { requestAnimationFrame(() => { c.className = 'sube'; }); setTimeout(() => { if (c.className === 'sube') c.className = ''; }, 420); } }
/** A snowball that lands while somebody has their nose in a window lands on the window. */
export function splat() {
  const R = (a: number, b: number) => a + Math.random() * (b - a), e = h('div.pegote', { 'aria-hidden': 'true', style: `left:${R(28, 72)}%;top:${R(26, 58)}%` }, [[120, 104, 0, 0], [92, 84, -34, 18], [84, 90, 36, -10], [70, 62, 14, 40], [66, 58, -16, -40]].map(([W, H, x, y]) => h('i', { style: `width:${W}px;height:${H}px;transform:translate(-50%,-50%) translate(${x}px,${y}px)` })), Array.from({ length: 9 }, () => { const a = R(0, Math.PI * 2), d = R(62, 128), s = R(14, 42); return h('i', { style: `width:${s}px;height:${s * R(0.8, 1.1)}px;transform:translate(-50%,-50%) translate(${Math.cos(a) * d}px,${Math.sin(a) * d * 0.9}px)` }); }));
  document.getElementById('toasts')!.parentElement!.append(e); setTimeout(() => e.classList.add('fuera'), 1500); setTimeout(() => e.remove(), 2700);
}
/** The partner's gesture next to their portrait, which is always in sight. */
export function wave(id: string, k: string) { const c = document.getElementById('chip-' + id)?.getBoundingClientRect(); if (!c) return; const e = h('div.saludo', null, icon(k === 'fuego' ? 'fire' : k, 40)); e.style.left = `${c.right + 4}px`; e.style.top = `${c.top + c.height / 2 - 26}px`; document.getElementById('toasts')!.parentElement!.append(e); setTimeout(() => e.remove(), 1900); }
void G;
