import { addStatus, alive, blast, canStop, Ctx, has, moveRange, moveUnit, stats, weapon } from '../combat';
import { spawn, spawnNear, unstick } from '../ai';
import { ENEMIES, EnemyDef, ITEMS } from '../content';
import { at, DIRS, dirTo, dist, key } from '../grid';
import type { Item, Pt, Unit } from '../types';
import story from './story.json';

const WAYS = (story as any).together.ways;

/** What a veteran brings to a fight besides itself. Every elite fight has one of these. */
export const PURSE = 60, WALL = 5, SHADE = 3, RUNS = 1, DRUM = 3;
export const LEADS: Record<string, { name: string; icon: string; desc: string }> = {
  drum: { name: 'The drummer', icon: 'drum', desc: `From turn 2, while the veteran stands, the others move 2 tiles farther and hit for ${DRUM} more.` },
  purse: { name: 'The coward', icon: 'coin', desc: 'It has {n} gold and is about to run. You have two turns.' },
  wall: { name: 'The shield-bearer', icon: 'shield', desc: `Enemies within ${SHADE} tiles of the veteran take ${WALL} less damage.` },
  rivals: { name: 'The rivals', icon: 'sword', desc: 'Two veterans who hate each other. When one is defeated, the other gets +3 attack.' },
};
/** Who stands in for each profession when the two of last night turn up on the other side: somebody who moves the same way. */
export const STANDIN: Record<string, string> = { espadachin: 'bandido', picaro: 'bandido', cronoguardian: 'bandido', explorador: 'saqueadora', guardian: 'caballero', arquero: 'cazador', alquimista: 'cazador', hechicero: 'eco', geomante: 'eco', sanador: 'acolito', armonista: 'acolito' };
/** What they remember how to do. The rest needs somebody at the controls. */
export const KNOWS = ['estocada', 'embestida', 'danza', 'tiro_certero', 'flecha_clavadora', 'flecha_ignea', 'empujon', 'golpe_sismico', 'llamarada', 'lanza_hielo', 'rayo', 'vendaval', 'curar', 'destello', 'gancho', 'punalada', 'paso_sombra', 'frasco_fuego', 'frasco_hielo', 'acido', 'puas', 'raices', 'golpe_eco', 'crescendo', 'disonancia'];
/** Some of them wait for a later evening, so that not everything has been seen on the first one. */
export const SINCE: Record<string, number> = { rivals: 2, drum: 3 };
/** What the two of last night come with, a different one each evening. */
export const turnOf = (runs: number) => ['rivals', 'purse', 'drum'][(runs - 2) % 3];
type Lead = NonNullable<NonNullable<Ctx['battle']>['lead']>;
const loot = (l: Lead) => `${l.g || PURSE} gold${l.it ? ` and your ${called(l.it)}` : ''}`;
const called = (i: Item) => ITEMS[i.id].name + (i.up ? ` +${i.up}` : '');
/** What it does, as things stand now. */
export const leadDesc = (l: Lead) => (l.k === 'purse' && l.t ? `It’s running off with ${loot(l)}. After this turn it’s gone, unless something holds it there.` : LEADS[l.k].desc.replaceAll('{n} gold', loot(l)));
/** What everybody has to know before the turn is over. */
export const leadHurry = (l: Lead | undefined, units: Unit[]) => (l?.k === 'purse' && l.t && units.some(u => u.id === l.u && alive(u)) ? 'Last turn to catch it!' : '');
/** Which one it is this time: never one they have already seen on this run, while there are others. The first one ever is the easiest to understand. */
export const chooseLead = (seen: (k: string) => boolean, crowded: boolean, r: Ctx['rng'], first = false) => { if (first) return 'purse'; const l = Object.keys(LEADS).filter(k => !seen(k) && !(crowded && inPairs(k))); return r.pick(l.length ? l : ['wall']); };
export const inPairs = (k?: string) => k === 'rivals';
const boss = (c: Ctx) => { const l = c.battle?.lead; return l ? c.units.find(u => u.id === l.u && alive(u)) : undefined; };
/** Which of those this one is, if it is the one in charge. */
export const leads = (c: Ctx, u: Unit) => (c.battle?.lead?.u === u.id ? c.battle.lead.k : undefined);
/** What its card says about it. */
export const leadNote = (c: Ctx, u: Unit) => { const l = c.battle?.lead; return l && u.team === 1 && (l.u === u.id || (l.k === 'rivals' && u.reaction && !u.boss)) ? { ...LEADS[l.k], ...(l.k === 'rivals' && u.flags?.past ? { name: story.back.you.card[0] } : {}), desc: l.k === 'rivals' && u.flags?.past ? story.back.you.card[1] : leadDesc(l) } : undefined; };
export const leadMove = (c: Ctx, u: Unit) => (c.battle?.lead?.k === 'drum' && c.battle.turn > 1 /* nobody loses a night before their second turn */ && u.team === 1 && c.battle.lead.u !== u.id && boss(c) ? 2 : 0);
/** How much harder this one hits because of whoever is in charge. */
export const leadHit = (c: Ctx, u: Unit) => (leadMove(c, u) ? DRUM : 0);
export const leadGuard = (c: Ctx, u: Unit) => { if (c.battle?.lead?.k !== 'wall' || u.team !== 1 || c.battle.lead.u === u.id) return 0; const b = boss(c); return b && dist(b, u) <= SHADE ? WALL : 0; };
/** The one in charge has fallen, or one of two has. */
function headless(c: Ctx, u: Unit) {
  const l = c.battle?.lead; if (!l || u.team !== 1) return;
  if (l.k === 'purse' && l.u === u.id) { const n = l.g || PURSE, g = c.gold?.(n) ?? n; c.ev.push({ e: 'float', u: u.id, text: `+${g} gold`, color: '#ffd76a' }); }
  if (l.k === 'drum' && l.u === u.id) c.ev.push({ e: 'toast', text: 'No more drums. The others slow down', icon: 'note' });
  if (l.k === 'rivals' && u.reaction) { const o = c.units.find(q => q !== u && q.team === 1 && q.reaction && alive(q)); if (o) { addStatus(c, o, 'bless', 9); c.ev.push({ e: 'say', u: o.id, text: c.rng.pick(o.flags?.past ? story.back.you.angry : story.back.rival) }); } }
}
/** One turn to run, and one more to get away with it. Whoever is frozen, stunned or stuck stays where they are for now. */
function runs(c: Ctx, u: Unit) {
  const l = c.battle!.lead!, turn = c.battle!.turn, stuck = (u.moved && u.acted) || u.st.some(s => s.id === 'root'), n = l.g || PURSE;
  if (stuck) { if (l.t) l.t = turn + 1; u.moved = u.acted = true; c.ev.push({ e: 'say', u: u.id, text: 'Hey! Let go! That’s cheating!' }); return; }
  if (!l.t) { l.t = turn + 1; c.ev.push({ e: 'say', u: u.id, text: 'You’ll never see a coin of it!' }); flee(c, u); unstick(c, u, true); return; }
  if (turn < l.t) { flee(c, u); return; }
  c.ev.push({ e: 'fx', k: 'smoke', x: u.x, y: u.y }, { e: 'toast', text: `It got away with the ${n} gold`, icon: 'coin' }, { e: 'die', u: u.id }); c.units.splice(c.units.indexOf(u), 1); c.onFlee?.(u, n);
}
/** What some enemies do that no other does. The engine only knows when to ask. */
const trick = (u: Unit) => (u.team === 1 ? ENEMIES[u.prof]?.trick?.k : undefined);
/** How many of them turn up together. */
export const together = (e: EnemyDef) => (e.trick?.k === 'twin' ? 2 : 1);
/** One is plenty in a single fight. */
export const alone = (e: EnemyDef) => e.trick?.k === 'toll';
/** Can it be a veteran? */
export const seasoned = (e: EnemyDef) => !e.trick || e.trick.k === 'burst';
/** Never raises a hand against anybody on its own turn. */
export const harmless = (u: Unit) => trick(u) === 'toll';
/** What its marks take from whoever stands on them. */
export const tollOf = (u: Unit) => (harmless(u) ? stats(u).mag + weapon(u).might : 0);
/** What its card says instead of who it could hit. */
export const harmNote = (u: Unit) => `Its ringing does ${tollOf(u)} damage. Get off the marked tiles.`;
export function mark(u: Unit) { if (trick(u) === 'twin') (u.flags ??= {}).twin = 1; }
const other = (c: Ctx, u: Unit) => c.units.find(o => o !== u && o.team === 1 && alive(o) && o.flags?.twin && o.flags.twin === u.flags?.twin);

/** Which half of the party somebody belongs to: the two players, or in a solo game the hero and everybody else. */
export const halfOf = (c: Ctx, u: Unit): 0 | 1 => (c.units.every(o => o.team !== 0 || o.owner === u.owner) ? (u.kind === 'hero' ? 0 : 1) : (u.owner as 0 | 1));
/** Can they still do something this turn? Nobody has to wait for somebody who can't. */
export const able = (u: Unit) => alive(u) && !u.acted && !has(u, 'frozen') && !has(u, 'stun');
/** What some guardians have to say about who hits them, and when. */
export function manners(c: Ctx, a: Unit, d: Unit, duet = false): { mult?: number; open?: boolean; note?: string } {
  if (d.flags?.asleep) return { open: true, note: WAYS.hush.note };
  const last = c.battle?.fair, me = halfOf(c, a); if (d.prof !== 'juez' || !d.boss || a.team !== 0 || last === undefined || !c.units.some(o => o.team === 0 && alive(o) && halfOf(c, o) !== me && (last !== me || able(o)))) return {};
  return last === me && duet ? { note: WAYS.turns.both } : last === me ? { mult: 0.5, note: WAYS.turns.again } : { mult: 1.3, note: WAYS.turns.fair };
}
/** It keeps count. A move that takes the two of them starts the count again. */
export function struck(c: Ctx, u: Unit, d: Unit, both: boolean) {
  if (d.prof !== 'juez' || !d.boss || u.team !== 0 || !c.battle) return; const b = c.battle, last = b.fair, me = halfOf(c, u), k = both ? 'both' : last === undefined ? '' : last === me ? 'again' : 'fair';
  if (both) delete b.fair; else b.fair = me; if (k && alive(d)) c.ev.push({ e: 'say', u: d.id, text: c.rng.pick(WAYS.says[k] as string[]) });
}

/** How far a powder toad goes off: far enough to be worth choosing where it falls. */
const FUSE = 2;
/** What to know before finishing it off from there. */
export function fallNote(c: Ctx, u: Unit, d: Unit, from: Pt): string {
  const k = trick(d); if (k === 'burst') { const l = c.units.filter(o => o.id !== d.id && alive(o) && dist(o.id === u.id ? from : o, d) <= FUSE).sort((a, b) => a.team - b.team).map(o => (o.id === u.id && !u.team ? 'you' : o.name)); return l.length ? `Explodes when defeated, and gets ${l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]}` : 'Explodes when defeated, too far away to hurt anybody'; }
  return k === 'twin' && !d.flags?.back && other(c, d) ? 'Comes back if the other one still stands' : '';
}
/** How good or bad an idea it is, for `u`, that `t` falls where it stands. */
export function fallWorth(c: Ctx, u: Unit, t: Unit): number {
  return trick(t) !== 'burst' ? 0 : c.units.filter(o => o !== t && alive(o) && dist(o, t) <= FUSE).reduce((a, o) => a + (o.team === u.team ? -9 : 9) * (o.team ? 1 : 0.7), 0);
}
export function fell(c: Ctx, u: Unit, by: Unit | null, how: string) {
  headless(c, u); const k = trick(u); if (!k || !c.battle) return;
  if (k === 'burst' && how !== 'void') blast(c, u.x, u.y, by, FUSE);
  if (k === 'twin' && !u.flags?.back) { const o = other(c, u); if (o) { (c.battle.back ??= []).push({ id: u.prof, lvl: u.lvl, twin: u.flags!.twin }); c.ev.push({ e: 'float', u: o.id, text: 'Calls it back…', color: '#a8d8ff' }); } }
}
/** Half of a pair that fell while the other still stands steps back out of the glass, next to it. */
export function returning(c: Ctx) {
  const l = c.battle!.back; if (!l) return; delete c.battle!.back;
  for (const q of l) { const o = c.units.find(u => u.team === 1 && alive(u) && u.flags?.twin === q.twin), p = o && (spawnNear(c, o, 2) || spawnNear(c, o)); if (!o || !p) continue; spawn(c, q.id, q.lvl, p, u => { u.hp = Math.ceil(u.base.hp / 2); u.f = o.f; Object.assign((u.flags ??= {}), { twin: q.twin, back: 1 }); }); c.ev.push({ e: 'fx', k: 'burst', ...p }, { e: 'float', u: o.id, text: 'There you are', color: '#a8d8ff' }); }
}
/** Takes its whole turn here, if it is one of those that have turns of their own. */
export function ownTurn(c: Ctx, u: Unit): boolean { if (leads(c, u) === 'purse' && c.battle!.turn >= RUNS) { runs(c, u); return true; } if (trick(u) !== 'toll') return false; toll(c, u); return true; }
/** Before anybody has moved, it has already rung once. */
export function opening(c: Ctx) { for (const u of c.units) if (trick(u) === 'toll' && alive(u)) ring(c, u); }
/** After so many turns of running it has no breath left. Otherwise somebody slow and alone would never catch it. */
const BREATH = 6;
/** As far from everybody as its legs will take it. */
function flee(c: Ctx, u: Unit): boolean {
  const us = c.units.filter(o => o.team === 0 && alive(o)); if (!us.length || (u.moved && u.acted)) return false; let best = { x: u.x, y: u.y, v: -1e9 };
  for (const n of moveRange(c, u).values()) { if (!canStop(c, u, n.x, n.y)) continue; const t = at(c.map, n.x, n.y)!, d = us.map(o => dist(o, n)), v = Math.min(6, ...d) * 3 + d.reduce((a, q) => a + Math.min(q, 8), 0) / d.length - (t.s ? 5 : 0) - (t.t === 'water' ? 2 : 0) - n.cost * 0.05; if (v > best.v) best = { x: n.x, y: n.y, v }; }
  if (best.x !== u.x || best.y !== u.y) moveUnit(c, u, best.x, best.y); u.moved = u.acted = true; return true;
}
/** Runs from everybody, and marks the ground under two of them. */
function toll(c: Ctx, u: Unit) {
  if (c.battle!.turn > BREATH) { if (u.moved && u.acted) return; u.moved = u.acted = true; if (c.battle!.turn === BREATH + 1) c.ev.push({ e: 'say', u: u.id, text: 'Ding… dong. Give me… a minute.' }); } else if (!flee(c, u)) return;
  if (alive(u)) ring(c, u); unstick(c, u, true);
}
function ring(c: Ctx, u: Unit) {
  const us = c.units.filter(o => o.team === 0 && alive(o)), b = c.battle!; if (!us.length) return; const on = new Set(b.tele.flatMap(t => t.tiles.map(p => key(p.x, p.y)))), marked = (o: Unit) => (on.has(key(o.x, o.y)) ? 1 : 0), who = c.rng.shuffle(us).sort((a, z) => marked(a) - marked(z)).slice(0, 2), tiles = new Map<number, Pt>();
  for (const o of who) for (const d of [{ x: 0, y: 0 }, ...DIRS]) { const x = o.x + d.x, y = o.y + d.y, t = at(c.map, x, y); if (t && t.t !== 'void') tiles.set(key(x, y), { x, y }); }
  u.f = dirTo(u, who[0]); c.ev.push({ e: 'face', u: u.id, f: u.f }, { e: 'fx', k: 'chime', x: u.x, y: u.y }); b.tele.push({ by: u.id, tiles: [...tiles.values()], dmg: tollOf(u), el: 'sombra', name: 'Ding, dong', all: true }); c.ev.push({ e: 'tele', list: b.tele });
}
