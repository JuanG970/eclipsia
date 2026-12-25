import type { Ctx } from '../combat';
import type { Telegraph, Unit } from '../types';

// Something that goes from hand to hand in some fights. Placeholder: the real one arrives with the full game, and here it never turns up.
export const HOT = 'hot', FUSE = 2, REACH = 2, HOPS = 3, HOP = 0.25;
export const everyFight = (_odd?: string) => false;
export const swell = (_h?: { hops?: number } | null) => 1;
export const holder = (_c: Pick<Ctx, 'units' | 'battle'>): Unit | undefined => undefined;
export const catchers = (_c: Pick<Ctx, 'units'>, _u: Unit): Unit[] => [];
export const pressing = (_c: Pick<Ctx, 'units' | 'battle'>): Unit | undefined => undefined;
export const track = (_c: Ctx) => {};
export const deal = (_c: Ctx, _u: Unit, _first: boolean) => {};
export const hand = (_c: Ctx, _u: Unit, _o: Unit | undefined): string | null => 'Sample: nothing to hand over';
export const handBack = (_c: Ctx, _u: Unit) => false;
export const count = (_c: Ctx) => {};
export const scorch = (_t: Telegraph, _u: Unit, _h?: { hops?: number } | null) => 0;
export const bang = (_c: Ctx, _t: Telegraph) => {};
