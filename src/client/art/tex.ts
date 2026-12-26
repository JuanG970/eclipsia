import * as THREE from 'three';
import { Pix, SMALL } from './pix';
import { person, FRAMES, FW, FH, FOOT, CX, UP, Dress, Frame, ON_FACE } from './people';
import { beast, beastSize, sizeOf } from './beasts';
import { mini } from './minis';
import { TOPS, TS, tileSide, tileTop } from './scenery';
import { ITEMS, SETS } from '../../shared/content';
import story from '../../shared/content/story.json';
import type { Npc, Unit } from '../../shared/types';
/** Keeps a canvas in ordinary memory. One that lives in the graphics chip goes blank when a phone takes the chip away, and nobody says so. */
export const SOFT: CanvasRenderingContext2DSettings = { willReadFrequently: true };
export function canvasOf(p: Pix, glow = false, c = document.createElement('canvas')): HTMLCanvasElement { c.width = p.w; c.height = p.h; c.getContext('2d', SOFT)!.putImageData(new ImageData((glow ? p.glowRgba() : p.rgba()) as any, p.w, p.h), 0, 0); return c; }
export function texOf(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture { const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
/** A texture made straight from the pixels, with no canvas in between, so it can always be sent to the graphics chip again. The rows go bottom up, which is how WebGL counts them. */
export function texFrom(d: Uint8ClampedArray, w: number, h: number): THREE.DataTexture { const o = new Uint8Array(d.length), n = w * 4; for (let y = 0; y < h; y++) o.set(d.subarray(y * n, (y + 1) * n), (h - 1 - y) * n); const t = new THREE.DataTexture(o, w, h); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }
export const pixTex = (p: Pix, glow = false) => texFrom(glow ? p.glowRgba() : p.rgba(), p.w, p.h);
export interface Sheet { map: THREE.DataTexture; glow: THREE.DataTexture; w: number; h: number; foot: number; /** from the ground to the top of an average figure of this kind */ tall: number; cx: number; alpha: Uint8Array; tw: number; th: number }
/** A piece of a sheet, read back from the pixels of its texture. */
function cut(s: Sheet, x: number, y: number, w: number, h: number): ImageData { const o = new ImageData(w, h), d = s.map.image.data as Uint8Array; for (let j = 0; j < h; j++) { const i = ((s.th - 1 - y - j) * s.tw + x) * 4; o.data.set(d.subarray(i, i + w * 4), j * w * 4); } return o; }
let pad: HTMLCanvasElement | null = null;
/** One frame of a sheet, ready to be drawn somewhere else. Use it at once: the next one is painted on the same canvas. */
export function cell(s: Sheet, f: Frame = 'idle0'): HTMLCanvasElement { const c = pad ??= document.createElement('canvas'); c.width = s.w; c.height = s.h; c.getContext('2d', SOFT)!.putImageData(cut(s, FRAMES.indexOf(f) * s.w, 0, s.w, s.h), 0, 0); return c; }
/** The one used longest ago goes first. If somebody still wears it, their picture simply gets uploaded again. */
const sheets = new Map<string, Sheet>(), KEEP = 72;
const ENEMY_WEAPON: Record<string, string> = { espadachin: 'sword', arquero: 'bow', guardian: 'spear', hechicero: 'staff', sanador: 'scepter', explorador: 'machete', picaro: 'dagger', alquimista: 'flask', geomante: 'staff', cronoguardian: 'sword', armonista: 'lute' };
/** Two companions are not exactly people. They keep a person's looks in their data, for whoever doesn't know them. */
export const COMP_ART: Record<string, string> = Object.fromEntries((story.companions as { id: string; art?: string }[]).flatMap(c => c.art ? [[c.id, c.art]] : []));
/** What kind of night it is, for whatever changes how people look. */
export const night = { heads: false };
/** Describes how a unit or villager should be drawn. */
export function dressOf(u: Partial<Unit> & Partial<Npc>): { key: string; dress?: Dress; beast?: string; snow?: boolean } {
  const fl = (u as Unit).flakes || 0; if (u.snow || fl > 2) { const d = dressOf({ ...u, snow: undefined, flakes: undefined }); return { ...d, key: 'snow|' + d.key, snow: true }; }
  if (u.sprite?.startsWith('h:')) { const [, pr, sp, c] = u.sprite.split(':'), n = +c; const d: Dress = u.look ? { look: u.look, prof: pr, weapon: ENEMY_WEAPON[pr], metal: '#b8dcff', big: night.heads } /* somebody we know */ : { look: { species: sp, skin: n % 5, hair: (n * 3) % 8, hairColor: n % 8, c1: 7, c2: n % 10 }, prof: pr, weapon: ENEMY_WEAPON[pr], metal: '#c87a6a', big: night.heads }; return { key: u.sprite + (u.look ? '|' + Object.values(u.look).join() : '') + (night.heads ? '|B' : ''), dress: d }; }
  const own = u.sprite || COMP_ART[(u as Unit).comp || '']; if (own) return { key: own, beast: own };
  const on = fl > 1 ? 'snowman' : (u as Unit).boot ? 'boot' : (u as Unit).silly, L = on && ON_FACE[on] ? { ...u.look!, hat: `${u.look!.hat || ''}+${on}` } : on ? { ...u.look!, hat: on } : u.look!, w = u.gear?.weapon ? ITEMS[u.gear.weapon.id] : null, wi = w ? w.icon : u.gear ? 'dagger' : '', metal = w?.set ? SETS[w.set].color : undefined;
  return { key: ['p', u.prof, L.species, L.skin, L.hair, L.hairColor, L.c1, L.c2, wi, metal || '', L.hat || '', night.heads ? 'B' : ''].join('|'), dress: { look: L, prof: u.prof!, weapon: wi, metal, big: night.heads } };
}
/** The same person without anything on their head. Animals and those who wear nothing give nothing. */
export const bareOf = (u: Partial<Unit> & Partial<Npc>): Partial<Unit> | null => (u.look && !u.sprite && !COMP_ART[(u as Unit).comp || ''] ? { ...u, boot: undefined, silly: undefined, flakes: undefined, look: { ...u.look, hat: 'none' } } : null);
/** Only what somebody wears on their head, cut out by comparing the two drawings. */
export function hatOf(u: Partial<Unit> & Partial<Npc>): HTMLCanvasElement | null {
  const n = bareOf(u); if (!n) return null; const a = sheetOf(u), b = sheetOf(n), p = cut(a, 0, 0, a.w, a.h), q = cut(b, 0, 0, a.w, a.h); let x0 = a.w, y0 = a.h, x1 = -1, y1 = -1;
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) { const i = (y * a.w + x) * 4; if (!p.data[i + 3] || (p.data[i] === q.data[i] && p.data[i + 1] === q.data[i + 1] && p.data[i + 2] === q.data[i + 2] && q.data[i + 3])) { p.data[i + 3] = 0; continue; } x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < x0) return null; const s = document.createElement('canvas'), c = document.createElement('canvas'); s.width = a.w; s.height = a.h; s.getContext('2d', SOFT)!.putImageData(p, 0, 0); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1; c.getContext('2d', SOFT)!.drawImage(s, -x0, -y0); return c;
}
export function sheetOf(u: Partial<Unit> & Partial<Npc>): Sheet {
  const d = dressOf(u); let s = sheets.get(d.key); if (s) { sheets.delete(d.key); sheets.set(d.key, s); return s; }
  const up = d.dress?.big ? UP : 0, sz = d.beast ? beastSize(d.beast) : { w: FW, h: FH + up, foot: FOOT + up }, all = new Pix(sz.w * FRAMES.length, sz.h * 2);
  FRAMES.forEach((f, i) => { for (const b of [false, true]) all.blit(d.beast ? beast(d.beast, f, b) : (SMALL ? mini : person)(d.dress!, f, b), i * sz.w, b ? sz.h : 0); });
  if (d.snow) snowy(all);
  const rg = all.rgba(), alpha = new Uint8Array(all.w * all.h); for (let i = 0; i < alpha.length; i++) alpha[i] = rg[i * 4 + 3];
  s = { map: texFrom(rg, all.w, all.h), glow: pixTex(all, true), w: sz.w, h: sz.h, foot: sz.foot, tall: !SMALL ? sz.foot : d.beast ? sz.foot * sizeOf(d.beast) : 40 + up, cx: d.beast ? Math.floor(sz.w / 2) - 1 : CX, alpha, tw: all.w, th: all.h }; sheets.set(d.key, s);
  if (sheets.size > KEEP) { const [k, o] = sheets.entries().next().value!; o.map.dispose(); o.glow.dispose(); sheets.delete(k); } return s; // trying on clothes makes a new one each time, and phones have little room for canvases
}
/** Turns a drawing into the same thing made of snow: only the light and the shadows stay. */
const SNOW = [[52, 74, 124], [84, 112, 166], [122, 152, 200], [158, 184, 220], [196, 214, 236]];
function snowy(p: Pix) { for (let i = 0; i < p.d.length; i++) { const c = p.d[i]; if (c < 0) continue; const l = ((c >> 16) & 255) * 0.35 + ((c >> 8) & 255) * 0.5 + (c & 255) * 0.15, q = SNOW[Math.min(4, Math.floor(Math.sqrt(l / 255) * 5))]; p.d[i] = (q[0] << 16) | (q[1] << 8) | q[2]; p.glow[i] = 0; } }
/** Portrait for the interface: a crop of the idle frame. */
export function portrait(u: Partial<Unit> & Partial<Npc>, scale = 3, full = false): HTMLCanvasElement {
  const s = sheetOf(u), c = document.createElement('canvas'), pw = full ? s.w : Math.min(s.w, 30), ph = full ? s.h : Math.min(s.h, 28); c.width = pw * scale; c.height = ph * scale; const g = c.getContext('2d', SOFT)!, src = cell(s); g.imageSmoothingEnabled = false;
  if (!full && s.h > 60) { // something this size would only show its horns: step back until the head and shoulders fit
    let x0 = s.w, x1 = 0, y0 = s.h, y1 = 0; for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.alpha[y * s.tw + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const q = s.h === FH + UP ? 46 : Math.max(30, Math.min(x1 - x0 + 3, (y1 - y0) * 0.72)), k = ph / pw; g.imageSmoothingEnabled = q > pw * scale; g.drawImage(src, Math.max(0, Math.min(s.w - q, s.cx + 4 - q / 2)), Math.max(0, y0 - 1), q, q * k, 0, 0, c.width, c.height); return c;
  }
  const b = s.alpha; let top = s.h; for (let y = 0; y < s.h && top === s.h; y++) for (let x = 0; x < s.w; x++) if (b[y * s.tw + x]) { top = y; break; }
  const sy = full ? 0 : Math.max(0, Math.min(s.h - ph, top)), sx = full ? 0 : Math.max(0, Math.min(s.w - pw, s.cx + (u.sprite && !u.sprite.startsWith('h:') ? 4 : 1) - pw / 2)); g.drawImage(src, sx, sy, pw, ph, 0, 0, c.width, c.height); return c;
}
export const frameIx = (f: Frame) => FRAMES.indexOf(f);
export interface Atlas { map: THREE.Texture; glow: THREE.Texture; top(t: string, v: number): number[]; side(t: string, lip: boolean): number[] }
let atlas: Atlas | null = null;
export function terrainAtlas(): Atlas {
  if (atlas) return atlas; const W = TS * 16, H = TS * 4, p = new Pix(W, H);
  TOPS.forEach((t, i) => { for (let v = 0; v < 3; v++) p.blit(tileTop(t, v), i * TS, v * TS); p.blit(tileSide(t, true), i * TS, 3 * TS); p.blit(tileSide(t, false), i * TS, 3 * TS + 12); });
  const e = 0.02, uv = (x: number, y: number, w: number, h: number) => [(x + e) / W, 1 - (y + h - e) / H, (x + w - e) / W, 1 - (y + e) / H];
  atlas = { map: pixTex(p), glow: pixTex(p, true), top: (t, v) => uv(TOPS.indexOf(t as any) * TS, v * TS, TS, TS), side: (t, l) => uv(TOPS.indexOf(t as any) * TS, 3 * TS + (l ? 0 : 12), TS, 12) }; return atlas;
}
