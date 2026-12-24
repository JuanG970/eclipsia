import { sfx } from '../audio';
import { cfg, G, run } from '../game/app';
import { gestures } from '../game/tags';
import type { Ev } from '../../shared/types';
import { keepPhoto, photos, type Photo } from '../net';
import { btn, who } from './bits';
import { h, icon, openWin } from './dom';
import { toast } from './show';

/** A picture of the group. Both phones count down at the same time, and each one takes it from where its player was looking. */
let busy = false;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const POSES = ['smile', 'heal', 'star', 'skull'];
export async function shoot({ p, ms, said }: Extract<Ev, { e: 'photo' }>) {
  if (busy) return; busy = true; const n = h('b'), el = h('div.visor', { role: 'status' }, h('i'), h('i'), h('i'), h('i'), h('p', null, p < 0 ? 'Everybody in! Look up!' : p === G.you ? 'Look up!' : `${who(p)} is taking a picture. Look up!`), n, h('div.poses', null, h('small', null, 'Strike a pose'), h('div', null, POSES.map(k => h('button.redondo', { onclick: () => G.send({ a: 'emote', k }), 'aria-label': k }, icon(k, 28)))))); document.getElementById('ui')!.append(el); const code = G.code; document.body.classList.add('posando');
  try {
    const end = Date.now() + ms; for (let k = 3; k > 0; k--) { await wait(Math.max(0, end - k * 1000 - Date.now())); n.textContent = String(k); n.classList.remove('late'); void n.offsetWidth; n.classList.add('late'); sfx('elige'); } await wait(Math.max(0, end - Date.now()));
    const r = run(); if (!r || G.code !== code) return; if (p >= 0 && r.battle) { toast('Too late. Somebody drew a sword', 'camera'); return; } const us = r.units.filter(u => u.team === 0), w = G.world, f = w.facing(); us.forEach(u => { const v = w.units.get(u.id); if (v && !v.moving) v.f = f; if (v && p < 0) { v.hold = null; v.tint.setScalar(1); } }); await Promise.race([new Promise(requestAnimationFrame), wait(300)]);
    const { pic, at } = w.still(us.map(u => u.id)), blob = await frame(pic, at, said || []); el.remove(); document.body.classList.remove('posando'); if (!cfg.calm) w.flashScreen(0xffffff, 1); sfx('objeto'); if (!blob) { toast('The camera froze. Try another one', 'camera'); return; } const o: Photo = { at: Date.now(), code, blob, title: `${names()}, ${r.scene.name}`, run: r.n }; void keepPhoto(o); busy = false; await show(o, p < 0 ? 'auto' : 'fresh');
  } finally { el.remove(); document.body.classList.remove('posando'); busy = false; }
}
const names = () => { const s = G.s!; return G.solo ? s.run!.units.filter(u => u.team === 0).map(u => u.name).slice(0, 2).join(' & ') : s.players.map(q => q?.name).filter(Boolean).join(' & '); };
/** White paper around the picture, with room underneath to write something. */
async function frame(pic: HTMLCanvasElement, at: Record<string, { x: number; y: number }>, said: { who: string; text: string }[]): Promise<Blob | null> {
  const W = 1080, M = 44, w = W - M * 2, H = Math.round(w * pic.height / pic.width), c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = W; c.height = H + M + 238; g.fillStyle = '#f7f1e3'; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingEnabled = pic.width > w; g.drawImage(pic, M, M, w, H); for (const e of gestures()) { const q = at[e.id]; if (q && e.img.complete) g.drawImage(e.img, M + q.x * w - 45, M + q.y * H - 96, 90, 90); } g.strokeStyle = '#d8ccb4'; g.lineWidth = 3; g.strokeRect(M, M, w, H);
  const font = getComputedStyle(document.documentElement).getPropertyValue('--tit') || 'sans-serif', text = (t: string, y: number, size: number, col: string) => { g.fillStyle = col; let z = size; do g.font = `${z}px ${font}`; while (g.measureText(t).width > w && --z > 20); g.fillText(t, W / 2, y); }; g.textAlign = 'center';
  said.forEach((q, i) => { let z = 56; const n = `${q.who}  `, size = (s: number) => { g.font = `${s * 0.8}px ${font}`; const a = g.measureText(n).width; g.font = `${s}px ${font}`; return [a, g.measureText(q.text).width]; }; let [a, t] = size(z); while (a + t > w - 24 && z > 24) [a, t] = size(z -= 2); const x = i ? M + w - a - t : M, y = H + M + 66 + i * 62; g.textAlign = 'left'; g.font = `${z * 0.8}px ${font}`; g.fillStyle = i ? '#2f7f9c' : '#b0702a'; g.fillText(n, x, y); g.font = `${z}px ${font}`; g.fillStyle = '#3a2c4a'; g.fillText(q.text, x + a, y); }); g.textAlign = 'center';
  text(`${names()} · ${run()!.scene.name} · ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`, H + M + 200, 34, '#8a7a90'); return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.93));
}
/** Opens a picture. `fresh` is for one that has just been taken, and `auto` for one that nobody asked for, which leaves by itself. */
export function show(o: Photo, how?: 'fresh' | 'auto') {
  const url = URL.createObjectURL(o.blob), file = new File([o.blob], `eclipsia-${new Date(o.at).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.jpg`, { type: 'image/jpeg' }), share = !!navigator.canShare?.({ files: [file] }) && matchMedia('(pointer:coarse)').matches;
  let t = 0; const save = async () => { clearTimeout(t); if (share) { try { await navigator.share({ files: [file] }); } catch (e) { if ((e as Error).name !== 'AbortError') toast('Hold your finger on the picture to save it'); } return; } const a = h('a', { href: url, download: file.name }) as HTMLAnchorElement; document.body.append(a); a.click(); a.remove(); };
  return new Promise<void>(ok => { const win = openWin('foto', null, { cls: 'media foto', live: false, onClose: () => { clearTimeout(t); setTimeout(() => URL.revokeObjectURL(url), 60000); ok(); }, draw: (b, w) => b.append(h('img.papel', { src: url, alt: o.title }), h('div.fila', null, how === 'auto' ? btn('Go on', () => w.close(), 'gris') : how && run() && !run()!.battle ? btn('Another one', () => { w.close(); G.send({ a: 'photo' }); }, 'gris') : null, btn(share ? 'Save or send' : 'Save it', () => void save(), 'oro')), ...(how ? [h('p.desc', null, 'This phone keeps the last two dozen. Save the good ones.')] : [])) }); if (how === 'auto') t = window.setTimeout(() => win.close(), 12000); });
}
/** The pictures of this room, small, the newest first. Fills itself in once they are read. */
export function album(which: (q: Photo) => boolean): HTMLElement {
  const el = h('div.album', { hidden: true }), code = G.code; void photos().then(l => { const mine = l.filter(q => q.code === code && which(q)).reverse(); if (!mine.length) return; el.hidden = false; el.append(...mine.map(q => { const u = URL.createObjectURL(q.blob); return h('button', { onclick: () => { sfx('elige'); show(q); }, 'aria-label': q.title }, h('img', { src: u, alt: '', onload: () => URL.revokeObjectURL(u) })); })); }); return el;
}
export const cameraButton = () => h('button.redondo', { onclick: () => G.send({ a: 'photo' }), 'aria-label': 'Take a picture', tip: 'A picture of the group', 'data-k': 'photo' }, icon('camera', 26));
