import type { Ctx } from '../combat';
import type { EnemyDef } from '../content';
import type { Pt, Unit } from '../types';

// What some enemies do that no other does. Placeholder: the real ones arrive with the full game, and here nobody does anything special.
export const together = (_e: EnemyDef) => 1;
export const alone = (_e: EnemyDef) => false;
export const seasoned = (_e: EnemyDef) => true;
export const harmless = (_u: Unit) => false;
export const tollOf = (_u: Unit) => 0;
export const harmNote = (_u: Unit) => 'Sample note.';
export function opening(_c: Ctx) {}
export function mark(_u: Unit) {}
export function fallNote(_c: Ctx, _d: Unit, _from: Pt): string { return ''; }
export function fallWorth(_c: Ctx, _u: Unit, _t: Unit): number { return 0; }
export function fell(_c: Ctx, _u: Unit, _by: Unit | null, _how: string) {}
export function returning(_c: Ctx) {}
export function ownTurn(_c: Ctx, _u: Unit): boolean { return false; }
