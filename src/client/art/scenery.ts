import type { Terrain } from '../../shared/types';
import { Pix, ramp } from './pix';
/** Placeholder terrain and props: flat tiles and plain shapes. The real drawings are not in this repository yet. */
export const TS = 24;
export const TOPS: Terrain[] = ['grass', 'dirt', 'stone', 'sand', 'snow', 'ice', 'wood', 'bridge', 'crystal', 'moss', 'ash', 'rift', 'carpet', 'water'];
const COL: Record<string, string> = { grass: '#4f8a4a', dirt: '#8a6a4a', stone: '#8a8a98', sand: '#d0b080', snow: '#d8e4f8', ice: '#9ad0f0', wood: '#9a6a40', bridge: '#8a5a34', crystal: '#a88af0', moss: '#3f7a50', ash: '#5a5060', rift: '#5a4a90', carpet: '#a04050', water: '#3a6ab0' };
export function tileTop(t: Terrain, v: number): Pix { const p = new Pix(TS, TS), R = ramp(COL[t]); for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) p.set(x, y, R[(x * 7 + y * 13 + v * 5) % 31 === 0 ? 1 : 2]); return p; }
export function tileSide(t: Terrain, lip: boolean): Pix { const p = new Pix(TS, 12), R = ramp(COL[t]); for (let y = 0; y < 12; y++) for (let x = 0; x < TS; x++) p.set(x, y, R[lip && y < 2 ? 2 : 1]); return p; }
export interface PropArt { pix: Pix; foot: number; sway?: number; light?: [number, number, number] }
const shape = (w: number, h: number, col: string, round = false, glow = 0) => (_v: number): PropArt => { const p = new Pix(w, h); if (round) p.ball(w / 2 - 0.5, h / 2, w / 2 - 2, h / 2 - 2, col, { glow }); else p.poly([[2, h - 2], [2, 2], [w - 3, 2], [w - 3, h - 2]], col, { glow }); return { pix: p.outline(), foot: h - 2 }; };
export const PROPS: Record<string, (v: number) => PropArt> = {
  tree: shape(34, 60, '#3f7f4e', true), pine: shape(28, 62, '#2f6a58', true), glowtree: shape(34, 60, '#3a9a8a', true), bush: shape(24, 18, '#4f9a50', true), rock: shape(24, 20, '#8a8aa0', true), bloom: shape(12, 14, '#ff9ac8', true, 60), shroom: shape(12, 14, '#c05a8a', true), bigshroom: shape(30, 40, '#7a7ac8', true),
  crystal: shape(16, 34, '#b89aff', false, 90), pillar: shape(16, 44, '#a8a0b0'), statue: shape(18, 40, '#9a98a8'), arch: shape(36, 48, '#7a6aa0'), crate: shape(20, 20, '#a87a4a'), barrel: shape(18, 22, '#8a5a3a'), chest: shape(22, 18, '#c89040'), chestOpen: shape(22, 14, '#7a5a30'), seal: shape(18, 26, '#ff5ab0', false, 120), sealOff: shape(18, 12, '#5a5068'), trap: shape(18, 8, '#9a9aa8'),
  fire: shape(20, 22, '#ff9a4a', true, 200), lantern: shape(10, 36, '#ffd080', false, 140), table: shape(28, 16, '#9a6a40'), stall: shape(36, 40, '#a05a5a'), house: shape(44, 48, '#8a5a50'), fence: shape(24, 14, '#8a6a4a'), xmas: shape(34, 64, '#2f7a50', true), well: shape(26, 24, '#8a8a98'), bench: shape(24, 12, '#8a5a34'), bed: shape(28, 18, '#6a7ab0'), anvil: shape(20, 16, '#6a6a7a'), snowman: shape(18, 30, '#e0e8f8', true), tent: shape(36, 32, '#b09060'), shelf: shape(24, 40, '#7a5030'), gifts: shape(18, 18, '#c04050'), cart: shape(32, 24, '#9a7040'), mirror: shape(20, 40, '#a8d8f0', true),
};
export const LIGHTS: Record<string, [number, number, number, number]> = { lantern: [1, 0.68, 0.32, 1.5], fire: [1, 0.55, 0.2, 2.6], crystal: [0.7, 0.55, 1, 1], glowtree: [0.3, 0.9, 0.8, 0.9], seal: [1, 0.3, 0.7, 1.2] };
