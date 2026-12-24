import * as THREE from 'three';
import { Pix } from './pix';
import { person, FRAMES, FW, FH, FOOT, CX, Dress, Frame } from './people';
import { beast, beastSize } from './beasts';
import { TOPS, TS, tileSide, tileTop } from './scenery';
import { ITEMS, SETS } from '../../shared/content';
import type { Npc, Unit } from '../../shared/types';
export function canvasOf(p: Pix, glow = false): HTMLCanvasElement { const c = document.createElement('canvas'); c.width = p.w; c.height = p.h; c.getContext('2d')!.putImageData(new ImageData((glow ? p.glowRgba() : p.rgba()) as any, p.w, p.h), 0, 0); return c; }
export function texOf(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture { const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
export interface Sheet { map: THREE.Texture; glow: THREE.Texture; w: number; h: number; foot: number; cx: number; alpha: Uint8Array; tw: number; th: number; canvas: HTMLCanvasElement }
const sheets = new Map<string, Sheet>();
const ENEMY_WEAPON: Record<string, string> = { espadachin: 'sword', arquero: 'bow', guardian: 'spear', hechicero: 'staff', sanador: 'scepter', explorador: 'machete', picaro: 'dagger', alquimista: 'flask', geomante: 'staff', cronoguardian: 'sword', armonista: 'lute' };
/** Describes how a unit or villager should be drawn. */
export function dressOf(u: Partial<Unit> & Partial<Npc>): { key: string; dress?: Dress; beast?: string } {
  if (u.sprite?.startsWith('h:')) { const [, pr, sp, c] = u.sprite.split(':'), n = +c; const d: Dress = { look: { species: sp, skin: n % 5, hair: (n * 3) % 8, hairColor: n % 8, c1: 7, c2: n % 10 }, prof: pr, weapon: ENEMY_WEAPON[pr], metal: '#c87a6a' }; return { key: u.sprite, dress: d }; }
  if (u.sprite) return { key: u.sprite, beast: u.sprite };
  const L = u.look!, w = u.gear?.weapon ? ITEMS[u.gear.weapon.id] : null, wi = w ? w.icon : u.gear ? 'dagger' : '', metal = w?.set ? SETS[w.set].color : undefined;
  return { key: ['p', u.prof, L.species, L.skin, L.hair, L.hairColor, L.c1, L.c2, wi, metal || '', L.hat || ''].join('|'), dress: { look: L, prof: u.prof!, weapon: wi, metal } };
}
export function sheetOf(u: Partial<Unit> & Partial<Npc>): Sheet {
  const d = dressOf(u); let s = sheets.get(d.key); if (s) return s;
  const sz = d.beast ? beastSize(d.beast) : { w: FW, h: FH, foot: FOOT }, all = new Pix(sz.w * FRAMES.length, sz.h * 2);
  FRAMES.forEach((f, i) => { for (const b of [false, true]) all.blit(d.beast ? beast(d.beast, f, b) : person(d.dress!, f, b), i * sz.w, b ? sz.h : 0); });
  const rg = all.rgba(), alpha = new Uint8Array(all.w * all.h); for (let i = 0; i < alpha.length; i++) alpha[i] = rg[i * 4 + 3]; const canvas = canvasOf(all);
  s = { map: texOf(canvas), glow: texOf(canvasOf(all, true)), w: sz.w, h: sz.h, foot: sz.foot, cx: d.beast ? Math.floor(sz.w / 2) - 1 : CX, alpha, tw: all.w, th: all.h, canvas }; sheets.set(d.key, s); return s;
}
/** Portrait for the interface: a crop of the idle frame. */
export function portrait(u: Partial<Unit> & Partial<Npc>, scale = 3, full = false): HTMLCanvasElement {
  const s = sheetOf(u), c = document.createElement('canvas'), pw = full ? s.w : Math.min(s.w, 30), ph = full ? s.h : Math.min(s.h, 28); c.width = pw * scale; c.height = ph * scale; const g = c.getContext('2d')!; g.imageSmoothingEnabled = false;
  const b = s.alpha; let top = s.h; for (let y = 0; y < s.h && top === s.h; y++) for (let x = 0; x < s.w; x++) if (b[y * s.tw + x]) { top = y; break; }
  const sy = full ? 0 : Math.max(0, Math.min(s.h - ph, top)), sx = full ? 0 : Math.max(0, Math.min(s.w - pw, s.cx + (u.sprite && !u.sprite.startsWith('h:') ? 4 : 1) - pw / 2)); g.drawImage(s.canvas, sx, sy, pw, ph, 0, 0, c.width, c.height); return c;
}
export const frameIx = (f: Frame) => FRAMES.indexOf(f);
export interface Atlas { map: THREE.Texture; glow: THREE.Texture; top(t: string, v: number): number[]; side(t: string, lip: boolean): number[] }
let atlas: Atlas | null = null;
export function terrainAtlas(): Atlas {
  if (atlas) return atlas; const W = TS * 16, H = TS * 4, p = new Pix(W, H);
  TOPS.forEach((t, i) => { for (let v = 0; v < 3; v++) p.blit(tileTop(t, v), i * TS, v * TS); p.blit(tileSide(t, true), i * TS, 3 * TS); p.blit(tileSide(t, false), i * TS, 3 * TS + 12); });
  const e = 0.02, uv = (x: number, y: number, w: number, h: number) => [(x + e) / W, 1 - (y + h - e) / H, (x + w - e) / W, 1 - (y + e) / H];
  atlas = { map: texOf(canvasOf(p)), glow: texOf(canvasOf(p, true)), top: (t, v) => uv(TOPS.indexOf(t as any) * TS, v * TS, TS, TS), side: (t, l) => uv(TOPS.indexOf(t as any) * TS, 3 * TS + (l ? 0 : 12), TS, 12) }; return atlas;
}
