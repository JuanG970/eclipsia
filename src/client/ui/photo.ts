import story from '../../shared/content/story.json';
import { sfx } from '../audio';
import { cfg, G, run } from '../game/app';
import { gestures } from '../game/tags';
import { keepPhoto, photos, type Photo } from '../net';
import { btn, other, who } from './bits';
import { h, icon, openWin } from './dom';
import { toast } from './show';

/** A picture of the group. Both phones count down at the same time, and each one takes it from where its player was looking. */
let busy = false;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
export async function shoot(p: number, ms: number) {
  if (busy) return; busy = true; const n = h('b'), el = h('div.visor', { role: 'status' }, h('i'), h('i'), h('i'), h('i'), h('p', null, p === G.you ? 'Look up!' : `${who(p)} is taking a picture. Look up!`), n); document.getElementById('ui')!.append(el); const code = G.code; document.body.classList.add('posando');
  try {
    const end = Date.now() + ms; for (let k = 3; k > 0; k--) { await wait(Math.max(0, end - k * 1000 - Date.now())); n.textContent = String(k); n.classList.remove('late'); void n.offsetWidth; n.classList.add('late'); sfx('elige'); } await wait(Math.max(0, end - Date.now()));
    const r = run(); if (!r || r.battle || G.code !== code) return; const us = r.units.filter(u => u.team === 0), w = G.world, f = w.facing(); us.forEach(u => { const v = w.units.get(u.id); if (v && !v.moving) v.f = f; }); await new Promise(requestAnimationFrame);
    const { pic, at } = w.still(us.map(u => u.id)), blob = await frame(pic, at); el.remove(); document.body.classList.remove('posando'); if (!cfg.calm) w.flashScreen(0xffffff, 1); sfx('objeto'); if (!blob) return; const o: Photo = { at: Date.now(), code, blob, title: `${names()}, ${r.scene.name}` }; void keepPhoto(o); show(o, true);
  } finally { el.remove(); document.body.classList.remove('posando'); busy = false; }
}
const names = () => { const s = G.s!; return G.solo ? s.run!.units.filter(u => u.team === 0).map(u => u.name).slice(0, 2).join(' & ') : s.players.map(q => q?.name).filter(Boolean).join(' & '); };
/** White paper around the picture, with room underneath to write something. */
async function frame(pic: HTMLCanvasElement, at: Record<string, { x: number; y: number }>): Promise<Blob | null> {
  const W = 1080, M = 44, w = W - M * 2, H = Math.round(w * pic.height / pic.width), c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = W; c.height = H + M + 190; g.fillStyle = '#f7f1e3'; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingEnabled = pic.width > w; g.drawImage(pic, M, M, w, H); for (const e of gestures()) { const q = at[e.id]; if (q && e.img.complete) g.drawImage(e.img, M + q.x * w - 45, M + q.y * H - 96, 90, 90); } g.strokeStyle = '#d8ccb4'; g.lineWidth = 3; g.strokeRect(M, M, w, H);
  const font = getComputedStyle(document.documentElement).getPropertyValue('--tit') || 'sans-serif', l = story.together.photo, him = G.solo ? run()!.units.find(u => u.kind === 'comp')?.name || 'Somebody' : who(other()), text = (t: string, y: number, size: number, col: string) => { g.fillStyle = col; let z = size; do g.font = `${z}px ${font}`; while (g.measureText(t).width > w && --z > 20); g.fillText(t, W / 2, y); }; g.textAlign = 'center';
  text(l[Math.floor(Math.random() * l.length)].replace('{who}', him), H + M + 82, 62, '#3a2c4a'); text(`${names()} · ${run()!.scene.name} · ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`, H + M + 146, 36, '#8a7a90'); return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.93));
}
/** Opens a picture. `fresh` is for one that has just been taken. */
export function show(o: Photo, fresh = false) {
  const url = URL.createObjectURL(o.blob), file = new File([o.blob], `eclipsia-${new Date(o.at).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.jpg`, { type: 'image/jpeg' }), share = !!navigator.canShare?.({ files: [file] }) && matchMedia('(pointer:coarse)').matches;
  const save = async () => { if (share) { try { await navigator.share({ files: [file] }); } catch (e) { if ((e as Error).name !== 'AbortError') toast('Hold your finger on the picture to save it'); } return; } const a = h('a', { href: url, download: file.name }) as HTMLAnchorElement; document.body.append(a); a.click(); a.remove(); };
  openWin('foto', null, { cls: 'media foto', live: false, onClose: () => setTimeout(() => URL.revokeObjectURL(url), 60000), draw: (b, w) => b.append(h('img.papel', { src: url, alt: o.title }), h('div.fila', null, fresh && run() && !run()!.battle ? btn('Another one', () => { w.close(); G.send({ a: 'photo' }); }, 'gris') : null, btn(share ? 'Save or send' : 'Save it', () => void save(), 'oro'))) });
}
/** The pictures of this room, small, the newest first. Fills itself in once they are read. */
export function album(since = 0): HTMLElement {
  const el = h('div.album', { hidden: true }), code = G.code; void photos().then(l => { const mine = l.filter(q => q.code === code && q.at >= since).reverse(); if (!mine.length) return; el.hidden = false; el.append(...mine.map(q => { const u = URL.createObjectURL(q.blob); return h('button', { onclick: () => { sfx('elige'); show(q); }, 'aria-label': q.title }, h('img', { src: u, alt: '', onload: () => URL.revokeObjectURL(u) })); })); }); return el;
}
export const cameraButton = () => h('button.redondo', { onclick: () => G.send({ a: 'photo' }), 'aria-label': 'Take a picture', tip: 'A picture of the group', 'data-k': 'photo' }, icon('camera', 26));
