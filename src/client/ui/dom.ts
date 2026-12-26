type Kid = Node | string | number | null | undefined | false | Kid[];
type Props = Record<string, any>;
/** Small DOM builder: h('button.oro', { onclick }, 'Text'). Text is always inserted as text, never as HTML. */
export function h(tag: string, props: Props | null = null, ...kids: Kid[]): HTMLElement {
  const id = tag.match(/#([\w-]+)/)?.[1], [t, ...cls] = tag.replace(/#[\w-]+/, '').split('.'), e = document.createElement(t || 'div'); if (cls.length) e.className = cls.join(' '); if (id) e.id = id;
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'tip') tip(e, v); else if (k === 'style') e.style.cssText = v; else if (k === 'class') e.className += ' ' + v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && !k.includes('-')) (e as any)[k] = v; else e.setAttribute(k, v === true ? '' : String(v));
  }
  add(e, kids); return e;
}
export function add(e: Element, kids: Kid[]) { for (const k of kids) { if (Array.isArray(k)) add(e, k); else if (k || k === 0) e.append(k instanceof Node ? k : String(k)); } }
export const $ = <T extends HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T | null;

const files = import.meta.glob('../../../art/iconos/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const ICONS = Object.fromEntries(Object.entries(files).map(([k, v]) => [k.split('/').pop()!.slice(0, -4), v]));
export const iconUrl = (n: string) => ICONS[n] || ICONS.star;
/** The same drawing, big, with the pixels of everything else on the screen. */
export const pixels = (n: string, size: number, px = 26) => {
  const c = h('canvas.pixelado') as HTMLCanvasElement, i = new Image(); c.width = c.height = px; c.style.width = c.style.height = size + 'px';
  i.onload = () => { const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(i, 0, 0, px, px); const d = x.getImageData(0, 0, px, px); for (let k = 3; k < d.data.length; k += 4) d.data[k] = d.data[k] > 110 ? 255 : 0; x.putImageData(d, 0, 0); };
  i.src = iconUrl(n); return c;
};
export const icon = (n: string, size = 28, cls = '') => { const i = document.createElement('img'); i.src = iconUrl(n); i.width = i.height = size; i.alt = ''; i.draggable = false; i.className = 'ico ' + cls; return i; };

// ───────── tooltips ─────────
type Tip = string | (() => Node | string | null);
let box: HTMLElement | null = null, owner: Element | null = null;
const hide = () => { box?.remove(); box = null; owner = null; };
function show(e: HTMLElement, t: Tip) {
  const c = typeof t === 'function' ? t() : t; hide(); if (!c) return; owner = e; box = h('div.tip', null, c); document.body.append(box); const r = e.getBoundingClientRect(), b = box.getBoundingClientRect();
  let x = r.left + r.width / 2 - b.width / 2, y = r.top - b.height - 8; if (y < 6) y = r.bottom + 8; if (y + b.height > innerHeight - 6) { y = Math.max(6, innerHeight - b.height - 6); x = r.right + 8; if (x + b.width > innerWidth - 6) x = r.left - b.width - 8; }
  box.style.left = Math.max(6, Math.min(innerWidth - b.width - 6, x)) + 'px'; box.style.top = y + 'px';
}
export function tip(e: HTMLElement, t: Tip) {
  let hold = 0, held = false; e.addEventListener('click', v => { if (held) { held = false; v.stopImmediatePropagation(); v.preventDefault(); } }, true); e.addEventListener('pointerenter', v => { if (v.pointerType === 'mouse') show(e, t); }); e.addEventListener('pointerleave', v => { if (v.pointerType !== 'touch') hide(); /* a finger that lifts leaves too, and the text stays a moment more */ }); e.addEventListener('focus', () => { if (e.matches(':focus-visible')) show(e, t); }); e.addEventListener('blur', hide);
  e.addEventListener('touchstart', () => { held = false; const top = e.getBoundingClientRect().top; hold = window.setTimeout(() => { if (Math.abs(e.getBoundingClientRect().top - top) > 4) return; /* it is only being scrolled past */ held = true; show(e, t); }, 380); }, { passive: true }); e.addEventListener('touchend', () => { clearTimeout(hold); setTimeout(() => { if (owner === e) hide(); }, 1800); }); e.addEventListener('touchcancel', () => { clearTimeout(hold); if (owner === e) hide(); });
}
setInterval(() => { if (owner && !owner.isConnected) hide(); }, 300);

// ───────── taps ─────────
/** While a finger is on a button, anything that would draw that button again waits, or the tap would be lost. */
let held = 0; const owed = new Map<string, () => void>();
const settle = () => { if (!held) return; clearTimeout(held); held = 0; const l = [...owed.values()]; owed.clear(); l.forEach(f => f()); };
export const wait4tap = (k: string, f: () => void) => { if (held) owed.set(k, f); return !!held; };
document.addEventListener('pointerdown', e => { if ((e.target as Element).closest?.('button')) { clearTimeout(held); held = window.setTimeout(settle, 3000); } }, { capture: true, passive: true });
for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, () => { if (held) setTimeout(settle, 120); /* on an iPhone the click comes a while after the finger */ }, { capture: true, passive: true });

/** Somebody who is still tapping at what was there a moment ago has not read what is there now: for an instant, and for as long as they go on, those taps don't count. */
const still = new Map<string, number>();
export const calm = (where: string, ms: number) => { still.set(where, Math.max(still.get(where) || 0, Date.now() + ms)); };
document.addEventListener('click', e => { if (!e.isTrusted) return; const now = Date.now() - Math.max(0, Math.min(1500, performance.now() - e.timeStamp)); /* when the finger was there, not when a busy phone got round to it */ for (const [q, t] of still) { if (now >= t) { still.delete(q); continue; } if ((e.target as Element).closest?.(q)) { still.set(q, Date.now() + 320); e.stopPropagation(); e.preventDefault(); return; } } }, true);

// ───────── windows ─────────
export interface Win { el: HTMLElement; body: HTMLElement; close(): void; id: string; redraw?: () => void }
export const wins: Win[] = [];
/** Opens a framed window. Only one per id. `redraw` runs again every time the state of the game changes. */
export function openWin(id: string, title: string | null, o: { cls?: string; draw: (body: HTMLElement, w: Win) => void; onClose?: () => void; fixed?: boolean; live?: boolean; /** updates in place; true when there is no need to draw again */ patch?: (body: HTMLElement) => boolean }): Win {
  wins.find(w => w.id === id)?.close(); hide();
  let born = Date.now(); const body = h('div.cuerpo'), w = {} as Win, prev = document.activeElement as HTMLElement | null; const el = h('div.velo', { onpointerdown: (e: PointerEvent) => { if (e.target !== el || o.fixed) return; if (Date.now() - born < 700) { born = Math.max(born, Date.now() - 350); return; } /* a tap that was meant for whatever was there before */ w.close(); } }, h('div.ventana.' + (o.cls || 'media'), { role: 'dialog', 'aria-label': title || id }, title ? h('h2', null, title) : null, o.fixed ? null : h('button.cerrar', { 'aria-label': 'Close', onclick: () => w.close() }, icon('close', 20)), body));
  w.id = id; w.el = el; w.body = body; w.close = () => { const i = wins.indexOf(w); if (i < 0) return; wins.splice(i, 1); hide(); if (el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur(); /* Safari says nothing when a field with the keyboard open just disappears */ el.classList.add('fuera'); setTimeout(() => el.remove(), 160); o.onClose?.(); prev?.isConnected && prev.focus?.({ preventScroll: true }); };
  const draw = () => { const sc = [...body.querySelectorAll('[data-sc]'), body].map(e => [(e as HTMLElement).dataset?.sc || 'b', e.scrollTop] as const); const f = (document.activeElement as HTMLElement)?.dataset?.k; hide(); body.replaceChildren(); o.draw(body, w); for (const [k, v] of sc) { const e = k === 'b' ? body : body.querySelector(`[data-sc="${k}"]`); if (e) e.scrollTop = v; } if (f) (body.querySelector(`[data-k="${CSS.escape(f)}"]`) as HTMLElement | null)?.focus({ preventScroll: true }); };
  if (o.live !== false) w.redraw = () => { if (o.patch?.(body) || wait4tap(id, () => wins.includes(w) && w.redraw!())) return; draw(); }; wins.push(w); document.getElementById('ui')!.append(el); draw(); return w;
}
/** What goes on below its edge fades out there, so that nobody takes the cut for the end. */
const more = () => { for (const e of document.querySelectorAll<HTMLElement>('.cuerpo,.panel.info')) e.classList.toggle('sigue', e.scrollHeight - e.scrollTop - e.clientHeight > 14); };
if (typeof document !== 'undefined') { setInterval(more, 300); document.addEventListener('scroll', more, true); }
export const winOpen = (id?: string) => (id ? wins.some(w => w.id === id) : wins.length > 0);
export const closeTop = () => { const w = [...wins].reverse().find(q => q.el.querySelector('.cerrar')); if (w) w.close(); return !!w; };
export const closeAll = () => [...wins].forEach(w => w.close());
