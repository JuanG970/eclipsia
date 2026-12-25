import { spawn, spawnNear } from '../ai';
import { addStatus, alive, Ctx, maxHp, stats } from '../combat';
import { at, DIRS, inside } from '../grid';
import type { Rng } from '../rng';
import type { Battle, Campaign, Ev, Pt, Run, Telegraph, Unit } from '../types';
import story from './story.json';

/** One boss per area, in order. */
export const BOSS_IDS = ['boss_a', 'boss_b', 'boss_c'];
/** Another one that may stand in for each of them. Nobody does here. */
export const OTHERS: Record<string, string> = {};
/** What happened during the run may change how a boss starts. */
export function prepareBoss(r: Run, bu: Unit) { if (r.flags.final_talk) bu.base.str -= 1; }
/** A small change of rules, announced before the fight. */
export const MOODS = [{ name: 'Mood 1', desc: 'Hits harder and has less health.' }, { name: 'Mood 2', desc: 'Starts with a shield.' }];
export const moodsOf = (_id: string) => MOODS.length;
export const moodOf = (u?: Unit) => MOODS[(u?.flags?.mood || 0) - 1];
export function moody(u: Unit) { const m = u.flags?.mood; if (m === 1) { u.base.str += 2; u.base.hp = Math.round(u.base.hp * 0.9); } if (m === 2) u.st.push({ id: 'shield', n: 99, p: Math.round(u.base.hp * 0.15) }); }
/** Runs once everyone else is on the map. */
export function bossGuards(_r: Run, _bu: Unit, _ev: Ev[]) {}
/** What happens at half health. It is also called as soon as a blow gets the guardian there. */
export function change(c: Ctx, u: Unit) {
  if (u.phase2 || u.hp > Math.ceil(maxHp(u) / 2)) return; u.phase2 = true; c.ev.push({ e: 'banner', text: (story.bosses as any)[u.prof].phase2, kind: 'boss' }); u.st = []; addStatus(c, u, 'bless', 3);
  const p = spawnNear(c, u); if (p) spawn(c, 'sample_melee', u.lvl, p);
}
/** What happens near the end of its health. */
export function last(c: Ctx, u: Unit) { (u.flags ??= {}).last = 1; c.ev.push({ e: 'banner', text: (story.bosses as any)[u.prof].last, kind: 'boss' }); }
/** Placeholder pattern: marks a cross around every hero, and calls a helper at half health. */
export function bossTurn(c: Ctx, u: Unit) {
  const b = c.battle!, heroes = c.units.filter(o => o.team === 0 && alive(o)); if (!heroes.length) return;
  change(c, u); if (b.turn % 2) return; const s = stats(u, c), tiles: Pt[] = [];
  for (const h of heroes) for (const d of [{ x: 0, y: 0 }, ...DIRS]) { const p = { x: h.x + d.x, y: h.y + d.y }; if (inside(c.map, p.x, p.y) && at(c.map, p.x, p.y)!.t !== 'void' && !tiles.some(t => t.x === p.x && t.y === p.y)) tiles.push(p); }
  b.tele.push({ by: u.id, name: 'Sample telegraph', tiles, dmg: Math.round(Math.max(s.str, s.mag) * 0.8), el: 'tierra' }); c.ev.push({ e: 'tele', list: b.tele.map(t => ({ ...t })) });
}
/** Runs at the start of each player turn of a boss fight. It may fill `c.battle.spots` with tiles that the party has to stand on (send a `spots` event too). */
export function callSpots(_c: Ctx, _two: boolean, _rng: Rng) {}
/** Runs when the party ends its turn. Clears the spots and returns the owners of the units that were standing on them. */
export function settleSpots(_c: Ctx, _two: boolean): number[] { return []; }
/** Runs at the start of each player turn of a boss fight, after `callSpots`. It may fill `c.battle.hold` with a hero that somebody has to help (send a `hold` event too). */
export function callHold(_c: Ctx, _two: boolean, _rng: Rng) {}
/** Has somebody helped? `over` says that the turn ends. Returns who did. */
export function settleHold(_c: Ctx, _two: boolean, _over: boolean): Unit | null { return null; }
/** The tiles that light up on the map this turn. */
export const beacons = (c: Ctx, _u?: Unit): Pt[] => c.battle?.spots || [];
/** Works out again where a telegraph lands when it depends on where somebody stands (`how`). None does here. */
export function follow(_c: Ctx) {}
/** Tiles that are good to stand on this turn. */
export const shelter = (_c: Ctx): Pt[] => [];
/** Telegraphs that only ask people to get out of the way. */
export const plain = (_t: Telegraph) => true;
/** What the guardian `by` is about to do, one line for each thing. */
export const coming = (c: Ctx, by: string): string[] => [...new Set((c.battle?.tele || []).filter(t => t.by === by).map(t => t.name))];
/** What a guardian has on its mind this turn, and what its card says about it. */
export const mindset = (_c: Ctx, _u: Unit, _me?: number): string => '';
export const habit = (_u: Unit, _solo = false): string => '';
/** Runs after one of its telegraphs has landed. */
export function remark(_c: Ctx, _t: Telegraph, _by: Unit) {}
/** Something that starts with the players' turn (`callHush`), that a blow can spoil (`stirs`) and that is settled when the turn ends (`settleHush`). */
export function callHush(_c: Ctx) {}
export function stirs(_b: Battle, _u: Unit): boolean { return false; }
export function settleHush(_c: Ctx, _two: boolean): boolean { return false; }
/** Which one stands at the end of area `a` on night `n` (0 or 1, see OTHERS), and how it went every time they met it. */
export const outThere = (_book: Campaign['meta']['book'], _n: number, _a: number) => 0;
export const faced = (_book: Campaign['meta']['book'], _a: number, _id: string, _name: string): ('won' | 'lost')[] => [];
/** Which player went first last time, if that matters to it, and what floats over it when it loses its turn. */
export const goesFirst = (_id: string, _was?: string): 0 | 1 | undefined => undefined;
export const dazedNote = (_u: Unit): string => 'Dazed';
