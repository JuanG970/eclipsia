/** Scroll bars of our own: a thin groove with a little brass slider next to whatever doesn't fit, and an arrow while there is more below. */
const box = document.createElement('div'); box.id = 'rieles'; const pool: { el: HTMLElement; bar: HTMLElement; more: HTMLElement }[] = []; let list: HTMLElement[] = [], looked = 0;
const make = () => { const el = document.createElement('div'), bar = document.createElement('i'), more = document.createElement('b'); el.className = 'riel'; el.append(bar, more); box.append(el); const q = { el, bar, more }; pool.push(q); return q; };
const scrolls = (e: Element) => { const s = getComputedStyle(e).overflowY; return s === 'auto' || s === 'scroll'; };
/** Whatever can be scrolled right now and nothing else is covering. */
function look() {
  list = [...document.querySelectorAll<HTMLElement>('#hud *, #ui, #ui *, #portada, #sala, #sala *, #final, #final *')].filter(e => e.clientHeight > 40 && e.scrollHeight > e.clientHeight + 6 && e.getClientRects().length && scrolls(e));
}
function draw() {
  let n = 0; for (const e of list) {
    if (!e.isConnected || e.scrollHeight <= e.clientHeight + 6) continue; const r = e.getBoundingClientRect(), top = Math.max(r.top, 0) + 4, h = Math.min(r.bottom, innerHeight) - top - 4; if (h < 40) continue;
    const at = document.elementFromPoint(r.left + r.width / 2, top + h / 2); if (!at || !e.contains(at)) continue; // somebody opened something on top of it
    const q = pool[n] || make(), k = e.clientHeight / e.scrollHeight, len = Math.max(18, Math.round(h * k)), y = Math.round((h - len) * Math.min(1, Math.max(0, e.scrollTop / (e.scrollHeight - e.clientHeight)))); n++;
    q.el.hidden = false; q.el.style.cssText = `transform:translate(${Math.round(Math.min(r.right, innerWidth) - 7)}px,${Math.round(top)}px);height:${Math.round(h)}px`; q.bar.style.cssText = `height:${len}px;transform:translateY(${y}px)`; q.more.hidden = e.scrollTop + e.clientHeight > e.scrollHeight - 12;
  }
  for (let i = n; i < pool.length; i++) pool[i].el.hidden = true;
}
let asked = false;
export function rails() {
  document.body.append(box); const soon = () => { if (!asked) { asked = true; requestAnimationFrame(() => { asked = false; draw(); }); } };
  document.addEventListener('scroll', soon, { capture: true, passive: true }); addEventListener('resize', () => { looked = 0; });
  setInterval(() => { if (document.hidden) return; const now = Date.now(); if (now - looked > 600) { looked = now; look(); } if (list.length || pool.some(q => !q.el.hidden)) soon(); }, 200);
}
