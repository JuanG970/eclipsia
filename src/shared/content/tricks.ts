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
export const PURSE = 60, WALL = 5, SHADE = 3, RUNS = 1, DRUM = 3;
export const LEADS: Record<string, { name: string; icon: string; desc: string }> = { sample: { name: 'Sample rule', icon: 'star', desc: 'Sample rule for an elite fight.' } };
type Lead = NonNullable<NonNullable<Ctx['battle']>['lead']>;
export const leadDesc = (l: Lead) => LEADS[l.k].desc;
export const leadHurry = (l: Lead | undefined, units: Unit[]) => (l?.k === 'purse' && l.t && units.some(u => u.id === l.u) ? 'It leaves after this turn' : '');
export const leadHit = (_c: Ctx, _u: Unit) => 0;
export const chooseLead = (_seen: (k: string) => boolean, _crowded: boolean, _r: Ctx['rng'], _first = false) => 'sample';
export const inPairs = (_k?: string) => false;
export const leadNote = (c: Ctx, u: Unit) => (c.battle?.lead?.u === u.id ? LEADS[c.battle.lead.k] : undefined);
export const leadMove = (_c: Ctx, _u: Unit) => 0;
export const leadGuard = (_c: Ctx, _u: Unit) => 0;
export function opening(_c: Ctx) {}
export function mark(_u: Unit) {}
export function fallNote(_c: Ctx, _u: Unit, _d: Unit, _from: Pt): string { return ''; }
export function fallWorth(_c: Ctx, _u: Unit, _t: Unit): number { return 0; }
export function fell(_c: Ctx, _u: Unit, _by: Unit | null, _how: string) {}
export function returning(_c: Ctx) {}
export function ownTurn(_c: Ctx, _u: Unit): boolean { return false; }
export const STANDIN: Record<string, string> = {}, KNOWS: string[] = [], SINCE: Record<string, number> = {};
export const turnOf = (_runs: number) => 'sample';
export const halfOf = (_c: Ctx, u: Unit): 0 | 1 => (u.owner ? 1 : 0);
export const able = (u: Unit) => !u.down && !u.acted;
export function manners(_c: Ctx, _a: Unit, _d: Unit, _duet = false): { mult?: number; open?: boolean; note?: string } { return {}; }
export function struck(_c: Ctx, _u: Unit, _d: Unit, _both: boolean) {}
