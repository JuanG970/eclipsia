import type { Action, Campaign, Unit } from '../../shared/types';
import type { World } from '../render/world';
export type View = Campaign;
export interface Settings { name: string; music: number; sfx: number; quality: number; speed: number; tilt: boolean; hints: boolean; seen: Record<string, 1>; codes: { code: string; at: number; who: string }[]; /** the last time that this phone saw a room */ last?: { code: string; at: number }; scale: number; calm: boolean; crt: number; /** square, flat buttons like the consoles of back then */ retro: boolean; /** the board seen from above instead of slanted */ above: boolean; /** they have seen how a night ends, so they know their way around */ ended?: boolean }
const DEF: Settings = { name: '', music: 0.6, sfx: 0.8, quality: -1, speed: 1, tilt: true, hints: true, seen: {}, codes: [], scale: 1, calm: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion:reduce)').matches, crt: 0.6, retro: true, above: false };
const read = (): Settings => { try { return { ...DEF, ...JSON.parse(localStorage.getItem('eclipsia') || '{}') }; } catch { return { ...DEF }; } };
export const cfg: Settings = read();
export const saveCfg = () => { try { localStorage.setItem('eclipsia', JSON.stringify(cfg)); } catch { /* private window: settings last until the tab closes */ } };
/** Shared by every part of the client. `s` is what is on screen; the server may already be ahead of it. */
export const G = {
  s: null as View | null, you: 0, code: '', solo: false, world: null as unknown as World, net: 'off' as 'off' | 'on' | 'lost',
  send: (_a: Action) => {}, free: () => {}, /** nobody answered: is the line still there? */ poke: () => {}, /** the sign this player has hung up before leaving the phone on the table */ sign: '', hang: (_k: string) => {}, /** and takes it down again */ unhang: undefined as (() => void) | undefined, leave: () => {}, waiting: 0, /** when the last snowball landed on this player */ hit: 0, /** something is still being shown */ busy: () => false,
  /** what the other player is looking at right now */ mate: null as { u?: string; x?: number; y?: number; /** the window they have open */ w?: string; at?: number } | null, sel: (_u?: string, _x?: number, _y?: number, _w?: string) => {},
  /** the last time a finger landed on this phone */ touched: Date.now(),
  /** something this player may answer to, for a while */ ask: null as { k: string; at: number; until?: number; text?: string; no?: number } | null,
};
export const run = () => G.s?.run || null;
export const online = (p: number) => !!G.s?.players[p]?.online;
/** Still counts for choices and votes, even if their phone is locked for a while. */
/** Have they hung up a sign? */
export const signed = (p: number) => G.s?.players[p]?.brb;
export const present = (p: number) => online(p) || (!!G.s?.players[p] && !G.s.players[p]!.gone);
/** Units you may give orders to: yours, and those of a partner who is away. */
export const mine = (u: Unit) => u.team === 0 && (u.owner === G.you || G.solo || !online(u.owner));
export const unit = (id: string | null | undefined) => run()?.units.find(u => u.id === id);
export const hero = (p = G.you) => run()?.units.find(u => u.kind === 'hero' && u.owner === p);
/** Retro screen: the picture bends and fringes in the 3D view, and the lines cover everything. */
/** Slanted or from above. In a fight the camera then frames everybody again. */
export const applyView = (now = false) => { const w = G.world; if (!w) return; w.topT = cfg.above ? 1 : 0; if (now) { w.top = w.topT; return; } w.byHand = false; const r = run(); if (r?.battle) w.fit(r.units.filter(u => !u.down)); else { const u = hero(); w.zoomT = w.fitZoom(); if (u) w.lookAt(u.x, u.y); } };
export const applyCrt = () => { const k = cfg.calm ? Math.min(cfg.crt, 0.6) : cfg.crt; if (G.world) G.world.crt = k; document.documentElement.style.setProperty('--crt', String(k)); document.body.classList.toggle('crt', k > 0); document.body.classList.toggle('retro', cfg.retro); };
