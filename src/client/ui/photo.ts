import { sfx } from '../audio';
import { SMALL } from '../art/pix';
import { cfg, G, run, saveCfg } from '../game/app';
import { gestures } from '../game/tags';
import story from '../../shared/content/story.json';
import { PRANKS } from '../../shared/session';
import type { Ev } from '../../shared/types';
import type { Spot } from '../render/world';
import { keepPhoto, photos, type Photo } from '../net';
import { btn, other, who } from './bits';
import { drawHud } from './hud';
import { h, icon, openWin } from './dom';
import { toast } from './show';

type Shot = Extract<Ev, { e: 'photo' }>;
/** A picture of the group. Both phones count down at the same time, and each one takes it from where its player was looking. */
let busy = false, ready: ((ms: number) => void) | null = null;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const POSES = ['smile', 'heal', 'star', 'skull'];

// ───────── behind the other one's back ─────────
const INK: Record<string, string> = { w: '#ffffff', p: '#f2a0b8', m: '#5a3420', n: '#7c4c30', s: '#c8dcf0' };
/** What to draw, and where its middle goes, in pixels away from the middle of the head. */
const PRANK: Record<string, { at: [number, number]; art: string[] }> = {
  ears: { at: [0, -11], art: ['..ww......ww..', '.wppw....wppw.', '.wppw....wppw.', '.wppw....wppw.', '.wppw....wppw.', '.wppw....wppw.', '..wpw....wpw..', '..wwww..wwww..'] },
  moustache: { at: [2, 4], art: ['..mmm...mmm..', '.mnnmmmmmnnm.', 'mm.mmm.mmm.mm', 'm...........m'] },
  splat: { at: [1, 0], art: ['....www......', '..wwwwwww.w..', '.wwwwwwwww...', '.wwwwswwwwww.', 'wwwwwwwwsww..', '.wswwwwwwww.w', '..wwwwwsww...', '...w.www..w..', '.....w.......'] },
};
/** Pixel by pixel, with a dark edge like everything else in the game. */
function stamp(k: string): HTMLCanvasElement {
  const { art } = PRANK[k], c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = art[0].length + 2; c.height = art.length + 2;
  for (const edge of [true, false]) art.forEach((l, y) => [...l].forEach((q, x) => { if (q === '.') return; g.fillStyle = edge ? '#2a1a34' : INK[q]; for (const [i, j] of edge ? [[0, 1], [1, 0], [2, 1], [1, 2]] : [[1, 1]]) g.fillRect(x + i, y + j, 1, 1); })); return c;
}
/** Who has done what. Nobody is told until the picture comes out. */
let pranks: Record<number, { k: string; big?: boolean }> = {};
export const prank = (p: number, k: string, big?: boolean) => { if (PRANK[k]) pranks[p] = { k, big }; };

/** The frame with the countdown, what to do with your face, and what to do with somebody else's. */
function visor(text: string) {
  const say = h('p', null, text), n = h('b'), row = (l: string, b: HTMLElement[]) => h('div', null, h('small', null, l), h('div', null, b)), naughty = PRANKS.map(k => h('button.redondo', { onclick: () => { G.send({ a: 'prank', k }); sfx('elige'); naughty.forEach(q => q.classList.toggle('on', q.dataset.k === k)); }, 'aria-label': k, 'data-k': k }, Object.assign(stamp(k), { className: 'broma' }))) as HTMLElement[];
  const el = h('div.visor', { role: 'status' }, h('i'), h('i'), h('i'), h('i'), say, n, h('div.poses', null, row('Strike a pose', POSES.map(k => h('button.redondo', { onclick: () => G.send({ a: 'emote', k }), 'aria-label': k }, icon(k, 28)))), G.solo ? null : row(`Behind ${who(other())}’s back`, naughty)));
  document.getElementById('ui')!.append(el); document.body.classList.add('posando'); return { el, n, say: (t: string) => { say.textContent = t; } };
}
/** Somebody has pressed the button. */
export async function shoot(e: Shot) {
  if (busy) return; busy = true; pranks = {}; const v = visor(e.p === G.you ? 'Look up!' : `${who(e.p)} is taking a picture. Look up!`); await take(v, e, e.ms);
}
/** The one after a guardian. It waits for whoever is still reading, but not forever. */
export async function together(e: Shot) {
  while (busy) await wait(200); busy = true; const v = visor('Everybody in!'), slow = setTimeout(() => { if (!G.solo) v.say(`${who(other())} is still reading. Get ready`); }, 900), last = [20000, 24000].map(t => setTimeout(() => G.send({ a: 'posed', now: true }), t));
  const ms = await Promise.race([new Promise<number>(ok => { ready = ok; G.send({ a: 'posed' }); }), wait(28000).then(() => 3200)]); ready = null; clearTimeout(slow); last.forEach(clearTimeout); v.say('Everybody in! Look up!'); await take(v, e, ms);
}
export const snap = (ms: number) => ready?.(ms);
async function take(v: ReturnType<typeof visor>, { p, said }: Shot, ms: number) {
  const { el, n } = v, code = G.code;
  try {
    const end = Date.now() + ms; for (let k = 3; k > 0; k--) { await wait(Math.max(0, end - k * 1000 - Date.now())); n.textContent = String(k); n.classList.remove('late'); void n.offsetWidth; n.classList.add('late'); sfx('elige'); } await wait(Math.max(0, end - Date.now()));
    const r = run(); if (!r || G.code !== code) return; if (p >= 0 && r.battle) { toast('Too late. Somebody drew a sword', 'camera'); return; } const us = r.units.filter(u => u.team === 0), w = G.world, f = w.facing(); us.forEach(u => { const v = w.units.get(u.id); if (v && !v.moving) v.f = f; if (v && p < 0) { v.hold = null; v.tint.setScalar(1); } }); await Promise.race([new Promise(requestAnimationFrame), wait(300)]);
    const { pic, at, px } = w.still(us.map(u => u.id)), blob = await frame(pic, at, px, said || []), his = !!pranks[other()]; pranks = {}; el.remove(); document.body.classList.remove('posando'); if (!cfg.calm) w.flashScreen(0xffffff, 1); sfx('objeto'); if (!blob) { toast('The camera froze. Try another one', 'camera'); return; }
    const o: Photo = { at: Date.now(), code, blob, title: `${names()}, ${r.scene.name}`, run: r.n }, kept = await Promise.race([keepPhoto(o), wait(1500).then(() => true)]); busy = false; await show(o, p < 0 ? 'auto' : 'fresh', kept); if (his && !G.solo && run()) { G.ask = { k: 'prank', at: Date.now() }; drawHud(); }
  } finally { el.remove(); document.body.classList.remove('posando'); busy = false; }
}
const names = () => { const s = G.s!; return G.solo ? s.run!.units.filter(u => u.team === 0).map(u => u.name).slice(0, 2).join(' & ') : s.players.map(q => q?.name).filter(Boolean).join(' & '); };
/** How much paper there is around a picture and under it. */
const PAPER = { edge: 44, foot: 238 };
/** White paper around the picture, with room underneath for what the two of them have to say. */
async function frame(pic: HTMLCanvasElement, at: Record<string, Spot>, px: number, said: { who: string; text: string }[]): Promise<Blob | null> {
  const W = 1080, M = PAPER.edge, w = W - M * 2, H = Math.round(w * pic.height / pic.width), c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = W; c.height = H + M + PAPER.foot; g.fillStyle = '#f7f1e3'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingEnabled = pic.width > w; g.drawImage(pic, M, M, w, H); g.imageSmoothingEnabled = false;
  for (const [p, { k, big }] of Object.entries(pranks)) { const u = run()!.units.find(q => q.kind === 'hero' && q.owner === 1 - +p), q = u && at[u.id]; if (!q) continue; const z = px * H, s = z * (big ? 2 : 1), a = stamp(k), [dx, dy] = PRANK[k].at; g.save(); g.translate(M + q.x * w, M + q.fy * H - (q.sat ? (SMALL ? 14 : 20) : SMALL ? 17 : 26) * z); g.scale(q.left ? -s : s, s); const k2 = big ? 2 : 1, foot = k === 'ears' ? a.height / 2 : 0; g.drawImage(a, Math.round(dx / k2 - a.width / 2), Math.round((dy + foot) / k2 - foot - a.height / 2)); g.restore(); }
  for (const e of gestures()) { const q = at[e.id]; if (q && e.img.complete) g.drawImage(e.img, M + q.x * w - 45, M + q.y * H - 96, 90, 90); } g.strokeStyle = '#d8ccb4'; g.lineWidth = 3; g.strokeRect(M, M, w, H);
  const font = getComputedStyle(document.documentElement).getPropertyValue('--tit') || 'sans-serif', text = (t: string, y: number, size: number, col: string) => { g.fillStyle = col; let z = size; do g.font = `${z}px ${font}`; while (g.measureText(t).width > w && --z > 20); g.fillText(t, W / 2, y); };
  said.forEach((q, i) => {
    const n = `${q.who}  `, size = (s: number) => { g.font = `${s * 0.8}px ${font}`; const a = g.measureText(n).width; g.font = `${s}px ${font}`; return [a, g.measureText(q.text).width]; }; let z = 56, [a, t] = size(z); while (a + t > w - 24 && z > 24) [a, t] = size(z -= 2);
    const x = i ? M + w - a - t : M, y = H + M + 66 + i * 62; g.textAlign = 'left'; g.font = `${z * 0.8}px ${font}`; g.fillStyle = i ? '#2f7f9c' : '#b0702a'; g.fillText(n, x, y); g.font = `${z}px ${font}`; g.fillStyle = '#3a2c4a'; g.fillText(q.text, x + a, y);
  });
  g.textAlign = 'center'; text(`${names()} · ${run()!.scene.name} · ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`, H + M + 200, 34, '#8a7a90'); return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.93));
}
/** Opens a picture. `fresh` is for one that has just been taken, and `auto` for one that nobody asked for, which leaves by itself. */
export function show(o: Photo, how?: 'fresh' | 'auto', kept = true) {
  const url = URL.createObjectURL(o.blob), file = new File([o.blob], `eclipsia-${new Date(o.at).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.jpg`, { type: 'image/jpeg' }), share = !!navigator.canShare?.({ files: [file] }) && matchMedia('(pointer:coarse)').matches;
  let t = 0; const save = async () => { clearTimeout(t); if (share) { try { await navigator.share({ files: [file] }); } catch (e) { if ((e as Error).name !== 'AbortError') toast('Hold your finger on the picture to save it'); } return; } const a = h('a', { href: url, download: file.name }) as HTMLAnchorElement; document.body.append(a); a.click(); a.remove(); };
  return new Promise<void>(ok => { const win = openWin('foto', null, { cls: 'media foto', live: false, onClose: () => { clearTimeout(t); setTimeout(() => URL.revokeObjectURL(url), 60000); ok(); }, draw: (b, w) => b.append(h('img.papel' + (o.long ? '.larga' : ''), { src: url, alt: o.title }), h('div.fila', null, how === 'auto' ? btn('Go on', () => w.close(), 'gris') : how && run() && !run()!.battle ? btn('Another one', () => { w.close(); G.send({ a: 'photo' }); }, 'gris') : null, btn(share ? 'Save or send' : 'Save it', () => void save(), 'oro')), ...(how ? [h('p.desc', null, kept ? 'This phone keeps the last two dozen. Save the good ones.' : 'This phone won’t keep it by itself. Save it now if you like it.')] : [])) }); if (how === 'auto') t = window.setTimeout(() => win.close(), 12000); });
}
/** Up to four pictures of one night in a single strip, like the ones from a booth, with what each of them will be remembered for. */
async function strip(l: Photo[], lines: string[]) {
  const pick = l.length > 4 ? [0, 1, 2, 3].map(i => l[Math.round(i * (l.length - 1) / 3)]) : l, imgs = await Promise.all(pick.map(q => createImageBitmap(q.blob))), W = 720, M = 34, w = W - M * 2, H = Math.round(w * 0.74), G_ = 20, foot = 150 + lines.length * 42, c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = W; c.height = M + imgs.length * (H + G_) + foot; g.fillStyle = '#f7f1e3'; g.fillRect(0, 0, W, c.height); g.imageSmoothingQuality = 'high';
  imgs.forEach((b, i) => { const m = PAPER.edge, bw = b.width - m * 2, bh = b.height - m - PAPER.foot, k = Math.min(bw / w, bh / H), sw = w * k, sh = H * k, y = M + i * (H + G_); g.drawImage(b, m + (bw - sw) / 2, m + (bh - sh) * 0.55, sw, sh, M, y, w, H); g.strokeStyle = '#d8ccb4'; g.lineWidth = 2; g.strokeRect(M, y, w, H); b.close(); });
  const font = getComputedStyle(document.documentElement).getPropertyValue('--tit') || 'sans-serif', at = M + imgs.length * (H + G_), put = (t: string, y: number, size: number, col: string) => { g.fillStyle = col; g.textAlign = 'center'; let z = size; do g.font = `${z}px ${font}`; while (g.measureText(t).width > w && --z > 18); g.fillText(t, W / 2, y); };
  put(names_(), at + 46, 48, '#3a2c4a'); lines.forEach((t, i) => put(t, at + 92 + i * 42, 34, i % 2 ? '#2f7f9c' : '#b0702a')); put(`Eclipsia · ${new Date(pick[0].at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`, at + 104 + lines.length * 42, 28, '#8a7a90');
  const blob = await new Promise<Blob | null>(ok => c.toBlob(ok, 'image/jpeg', 0.93)); if (blob) await show({ ...pick[0], blob, title: names_(), at: Date.now(), long: true });
}
const names_ = () => G.s!.players.map(q => q?.hero?.name || q?.name).filter(Boolean).join(' & ');
/** The pictures of this room, small, the newest first. Fills itself in once they are read. With `lines`, they can be joined in a strip that says that underneath. */
export function album(which: (q: Photo) => boolean, lines?: string[]): HTMLElement {
  const el = h('div.album', { hidden: true }), code = G.code; void photos().then(l => { const mine = l.filter(q => q.code === code && which(q)).reverse(); if (!mine.length) return; el.hidden = false; el.append(...mine.map(q => { const u = URL.createObjectURL(q.blob); return h('button', { onclick: () => { sfx('elige'); show(q); }, 'aria-label': q.title }, h('img', { src: u, alt: '', onload: () => URL.revokeObjectURL(u) })); })); if (lines && mine.length > 1) el.after(h('div.tira', null, btn('Make a photo strip', () => { sfx('objeto'); void strip([...mine].reverse(), lines).catch(() => toast('Those pictures won’t come out. Try again', 'camera')); }, 'n'))); }); return el;
}
/** Somebody looks a way that they won't look for long. */
export const sight = () => run()?.units.find(u => u.team === 0 && u.kind === 'hero' && !!u.silly && u.silly !== story.together.treat.high.wear);
export const cameraButton = () => h('button.redondo' + (sight() && !cfg.seen.retrato && !G.solo ? '.pulso' : ''), { onclick: () => { cfg.seen.retrato = 1; saveCfg(); G.send({ a: 'photo' }); }, 'aria-label': 'Take a picture', tip: 'A picture of the group', 'data-k': 'photo' }, icon('camera', 26));
