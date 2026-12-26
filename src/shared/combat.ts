import { BEATS, BLENDS, CONDS, DUOS, ENEMIES, ITEMS, ODDS, PROFS, SETS, SKILLS, SPECIES, TWISTS } from './content';
import { at, BREAKABLE, dirTo, DIRS, dist, FLAMMABLE, flood, inside, key, los, Node, pathOf, SOFT, walkable } from './grid';
import type { Rng } from './rng';
import { fallNote, fell, harmless, leadGuard, leadHit, leadMove, manners, struck } from './content/tricks';
import type { Battle, Element, Ev, GameMap, Pt, SetBonus, SkillDef, Slot, Stat, Stats, Status, StatusId, Tile, TwistDef, Unit } from './types';

export interface Ctx { map: GameMap; units: Unit[]; battle: Battle | null; rng: Rng; ev: Ev[]; /** how full the shared gauge is */ spark?: number; /** how hard the scenery hits enemies here */ rough?: number; loot?: (kind: string, u: Unit, x: number, y: number) => void; gold?: (n: number) => number; /** somebody left with their purse */ onFlee?: (u: Unit, gold: number) => void; onHurt?: (u: Unit, n: number, src: Unit | null) => void; onHelp?: (kind: 'pass' | 'crack' | 'gift' | 'heal' | 'pinz' | 'own' | 'push' | 'up' | 'broke', by: Unit, n: number) => void; onKill?: (killer: Unit | null, dead: Unit, how: string) => void; onCrit?: (by: Unit) => void }
export type FullStats = Stats & { crit: number; eva: number; dmg: number; critMult: number; el?: Element; flags: Set<string>; heal: number };

export const has = (u: Unit, id: StatusId) => u.st.find(s => s.id === id);
export const alive = (u: Unit) => !u.down && u.hp > 0;
/** Falls, slams, barrels, crystals and traps keep up with how tough the enemies of each area are. The party always takes the plain numbers. */
export const ROUGH = [1, 1.7, 2.4];
/** How far along things are: past the end of the road, everything is worth and weighs as much as it did there. */
export const tier = (r: { area: number; deep?: number }) => (r.deep ? 2 : r.area);
export const rough = (c: Ctx, u: Unit, n: number) => (u.team === 1 && c.rough ? Math.round(n * c.rough) : n);
const cond = (c: Ctx | null, id: string) => c?.battle?.cond === id;
const odd = (c: Ctx | null, id: string) => c?.battle?.odd === id;
/** How many more tiles a push goes. */
const gust = (c: Ctx) => (cond(c, 'ligera') ? 1 : 0) + (odd(c, 'gale') ? 1 : 0);
/** Fire and healing that don't come from a skill still follow the rule of the day. */
const burnt = (c: Ctx, n: number) => (cond(c, 'brasas') ? Math.round(n * 1.5) : n), kindly = (c: Ctx, n: number) => (cond(c, 'claro') ? Math.round(n * 1.5) : n);

export function setCounts(u: Unit): Record<string, number> {
  const r: Record<string, number> = {};
  for (const g of Object.values(u.gear)) { const s = g && ITEMS[g.id].set; if (s) r[s] = (r[s] || 0) + 1; }
  if (u.fuse && SETS[u.fuse]) r[u.fuse] = Math.max(2, r[u.fuse] || 0); return r;
}
/** What two halves of different sets add up to, if anything. */
export function blendOf(u: Unit) { const l = Object.entries(setCounts(u)).filter(([, n]) => n >= 2).map(([k]) => k); if (l.length < 2) return undefined; const all = Object.values(BLENDS).filter(b => b.pair.every(k => l.includes(k))); return all.find(b => !b.pair.includes(u.fuse!)) || all[0]; }
/** A fourth piece gives what two do once more, and a bit of everything on top. */
export const B4: SetBonus = { mult: { str: 1.15, mag: 1.15 }, text: 'The bonus for 2 pieces again, and strength and magic ×1.15' };
export function activeBonuses(u: Unit): SetBonus[] {
  const out: SetBonus[] = [];
  for (const [id, n] of Object.entries(setCounts(u))) { if (n >= 2) out.push(SETS[id].b2); if (n >= 3) out.push(SETS[id].b3); if (n >= 4) out.push(SETS[id].b2, B4); }
  const bl = blendOf(u); if (bl) out.push(bl.b); return out;
}
const KEYS: Stat[] = ['hp', 'mp', 'str', 'mag', 'def', 'res', 'spd', 'skl', 'mov', 'jump'];
/** Somebody who came without a companion takes more knocking down. */
export const LONE = 1.35;
/** Final stats of a unit: base + gear, times set multipliers, plus passives and statuses. */
export function stats(u: Unit, c: Ctx | null = null): FullStats {
  const s = { ...u.base, crit: 0, eva: 0, dmg: 0, critMult: 2, flags: new Set<string>(), heal: 1 } as FullStats; if (u.flags?.lone) s.hp = Math.round(s.hp * LONE);
  for (const g of Object.values(u.gear)) {
    if (!g) continue; const d = ITEMS[g.id];
    if (d.crit) s.crit += d.crit;
    if (d.mods) for (const [k, v] of Object.entries(d.mods)) (s as any)[k] += (v as number) + (g.up && k !== 'mov' && (v as number) > 0 ? (k === 'crit' || k === 'eva' ? g.up * 4 : g.up) : 0);
  }
  const bs = activeBonuses(u);
  for (const b of bs) { if (b.mods) for (const [k, v] of Object.entries(b.mods)) (s as any)[k] += v; if (b.critMult) s.critMult = b.critMult; if (b.el) s.el = b.el; if (b.flag) s.flags.add(b.flag); }
  for (const b of bs) if (b.mult) for (const [k, v] of Object.entries(b.mult)) (s as any)[k] *= v as number;
  for (const k of KEYS) s[k] = Math.max(k === 'hp' ? 1 : 0, Math.round(s[k]));
  const p = u.passives;
  if (p.includes('pies_ligeros')) { s.mov++; s.jump++; }
  if (p.includes('piel_piedra') && !u.flags?.walked) { s.def += 3; s.res += 3; }
  if (p.includes('bendicion')) s.heal *= 1.4;
  s.crit += Math.floor(s.skl / 2);
  if (u.species === 'nocthar' && c && (c.map.dark || 0) > 0.55) s.crit += 10;
  if (c && u.team === 1) s.mov += leadMove(c, u);
  if (has(u, 'slow')) { s.mov -= 2; s.spd -= 3; }
  if (has(u, 'haste')) { s.mov += 2; s.spd += 3; }
  if (has(u, 'guard')) { s.def += 4; s.res += 4; }
  if (has(u, 'acid')) { s.def -= 4; s.res -= 4; }
  if (has(u, 'bless')) s.dmg += 3;
  if (cond(c, 'ligera')) s.jump += 2;
  if (cond(c, 'claro')) s.heal *= 1.5;
  if (odd(c, 'feet') && !u.boss) s.mov++;
  if (odd(c, 'heads')) s.crit += 15;
  if (c && c.map) {
    const t = at(c.map, u.x, u.y);
    if (t?.o === 'bush') s.eva += 15;
    if (t?.s === 'smoke') s.eva += 30;
    for (const a of c.units) if (a !== u && a.team === u.team && alive(a) && a.passives.includes('muralla') && dist(a, u) === 1) { s.def += 2; s.res += 2; break; }
  }
  s.mov = has(u, 'root') ? 0 : Math.max(1, s.mov); s.def = Math.max(0, s.def); s.res = Math.max(0, s.res); s.spd = Math.max(0, s.spd);
  return s;
}
export const maxHp = (u: Unit) => stats(u).hp;
/** What both of them get back for a Duet. */
export const DUET_MP = 2;
export const maxMp = (u: Unit) => stats(u).mp;

/** A weapon that belongs to a set works with whatever its owner is best at. */
export interface Wpn { min: number; max: number; might: number; stat: 'str' | 'mag'; hit: number; aspect: Unit['aspect'] }
export function weapon(u: Unit): Wpn {
  if (u.team === 1 || !u.gear.weapon) {
    const e = ENEMIES[u.prof];
    if (e) return { min: e.range[0], max: e.range[1], might: e.might + Math.floor(u.lvl / 3), stat: e.stat, hit: 0, aspect: u.aspect };
    return { min: 1, max: 1, might: 1, stat: 'str', hit: 0, aspect: u.aspect };
  }
  const d = ITEMS[u.gear.weapon.id];
  return { min: d.min!, max: d.max!, might: d.might! + (u.gear.weapon.up || 0) * 2, stat: d.set ? (u.base.mag > u.base.str ? 'mag' : 'str') : d.stat!, hit: d.hit || 0, aspect: d.aspect! };
}
export const rank = (u: Unit, sk: string) => { const n = u.uses[sk] || 0; return n >= 14 ? 3 : n >= 5 ? 2 : 1; };
/** What practice improves in a skill: its power, how long it lasts, or what it costs. */
export const perk = (d: SkillDef): 'power' | 'turns' | 'mp' => (d.kind === 'attack' || d.heal || d.sp ? 'power' : d.status && !['stun', 'frozen'].includes(d.status) ? 'turns' : 'mp');
export const ATTACK: SkillDef = { id: 'attack', name: 'Attack', desc: 'Attack with your weapon.', prof: '', kind: 'attack', stat: 'weapon', power: 0, min: 1, max: 1, shape: 'single', target: 'enemy', mp: 0, icon: 'sword' };
export function skillOf(u: Unit, id: string): SkillDef | null {
  if (id === 'attack') { const w = weapon(u); return { ...ATTACK, min: w.min, max: w.max }; }
  const d = SKILLS[id] || DUOS[id]; if (!d) return null;
  const r = rank(u, id), k = perk(d), own = u.team === 0 && d.kind === 'attack' && d.mp >= 3 ? Math.floor(u.lvl / 3) : 0; // what costs mana keeps being worth it
  return twist(u, { ...d, power: k === 'power' ? d.power + (r - 1) * 2 + own : d.power, turns: k === 'turns' && r > 1 ? (d.turns || 1) + 1 : d.turns, mp: Math.max(0, d.mp - (u.passives.includes('afinidad') ? 1 : 0) - (r === 3 ? 1 : 0) - (k === 'mp' && r > 1 ? 1 : 0)) });
}
/** What this unit has made of the skill. */
function twist(u: Unit, d: SkillDef): SkillDef {
  for (const id of u.mods?.[d.id] || []) { const t = TWISTS[id]; if (!t) continue; if (t.max) d.max += t.max; if (t.power) d.power += t.power; if (t.push) d.push = (d.push || 0) + t.push; if (t.status && !d.status) { d.status = t.status; d.turns = t.turns; } if (t.bites) { d.bites = (d.bites || 0) + 1; d.mult = (d.mult ?? 1) * t.bites; } }
  return d;
}
/** Does this twist do something for this skill? */
export function twistFits(d: SkillDef, t: TwistDef): boolean {
  const hits = d.kind === 'attack', own = d.shape.startsWith('self'); switch (t.needs) {
    case 'range': return !own && d.max > 0; case 'power': return perk(d) === 'power' && (hits || !!d.heal); case 'hit': return hits && d.special !== 'pull';
    case 'plain': return hits && !d.status && !(t.status === 'burn' && d.el === 'hielo') && !(t.status === 'slow' && d.el === 'fuego'); case 'single': return hits && d.shape === 'single' && !d.special && !d.hits; case 'help': return d.kind === 'support' && d.target === 'ally' && !d.status && !d.special;
  }
}
/** How near the other one has to be for the two of them to act as one, and how full the gauge. */
export const DUO_REACH = 4, SPARK = 100;
/** What this unit could do with somebody from the other player (or with anyone, when playing alone). `far` ignores the distance. */
export function duos(c: Ctx, u: Unit, far = false): { by: Unit; sk: SkillDef }[] {
  if (u.team !== 0) return []; const us = c.units.filter(q => q.team === 0), solo = us.every(q => q.owner === u.owner), out: { by: Unit; sk: SkillDef }[] = [];
  const l = us.filter(q => q !== u && alive(q) && (solo || q.owner !== u.owner) && !has(q, 'stun') && !has(q, 'frozen') && (far || dist(q, u) <= DUO_REACH)).sort((a, b) => +(b.kind === 'hero') - +(a.kind === 'hero') || dist(a, u) - dist(b, u));
  for (const by of l) { const pair = [weapon(u).aspect, weapon(by).aspect].sort().join(), sk = Object.values(DUOS).find(d => d.pair.join() === pair); if (sk && !out.some(o => o.sk.id === sk.id)) out.push({ by, sk }); }
  return out;
}
export function moveRange(c: Ctx, u: Unit, extra = 0): Map<number, Node> {
  const s = stats(u, c);
  const f = flood(c.map, u, { mov: s.mov + extra, jump: s.jump, avoid: u.team === 1, blocked: (x, y) => c.units.some(o => o !== u && o.x === x && o.y === y && (o.team !== u.team ? alive(o) : false)) });
  return f;
}
export const canStop = (c: Ctx, u: Unit, x: number, y: number) => !c.units.some(o => o !== u && o.x === x && o.y === y);

/** Range a skill reaches from a tile, counting bonuses. */
export function skillRange(c: Ctx, u: Unit, sk: SkillDef, from: Pt, to: Pt): [number, number] {
  let max = sk.max;
  const h = at(c.map, from.x, from.y)!.h, th = at(c.map, to.x, to.y)?.h ?? 0;
  if (sk.max >= 2 && sk.shape !== 'line' && u.passives.includes('halcon') && h > th) max++;
  if (cond(c, 'niebla') && sk.max >= 3) max--;
  return [sk.min, max];
}
export function inRange(c: Ctx, u: Unit, sk: SkillDef, from: Pt, to: Pt): boolean {
  if (!inside(c.map, to.x, to.y)) return false;
  if (sk.shape === 'self1' || sk.shape === 'self2') return to.x === from.x && to.y === from.y;
  const d = dist(from, to), [mn, mx] = skillRange(c, u, sk, from, to);
  if (d < mn || d > mx) return false;
  if ((sk.shape === 'line' || sk.special === 'dash') && from.x !== to.x && from.y !== to.y) return false;
  const dh = Math.abs(at(c.map, from.x, from.y)!.h - at(c.map, to.x, to.y)!.h);
  if (d === 1 && sk.max === 1 && dh > 3) return false;
  if (sk.special === 'leap') return walkable(at(c.map, to.x, to.y)) && canStop(c, u, to.x, to.y);
  if (sk.special === 'dash') return !!dashPath(c, u, from, to);
  if (sk.special === 'blink') return !!blinkSpot(c, u, to);
  if (sk.special === 'pull' && !los(c.map, from, to)) return false;
  return d <= 1 || los(c.map, from, to);
}
export function dashPath(c: Ctx, u: Unit, from: Pt, to: Pt): Pt[] | null {
  const d = dirTo(from, to), p: Pt[] = [{ x: from.x, y: from.y }]; let x = from.x, y = from.y;
  const j = stats(u, c).jump;
  while (dist({ x, y }, to) > 1) {
    const h0 = at(c.map, x, y)!.h; x += DIRS[d].x; y += DIRS[d].y; const t = at(c.map, x, y);
    if (!walkable(t) || Math.abs(t!.h - h0) > j + 1 || c.units.some(o => o !== u && o.x === x && o.y === y)) return null;
    p.push({ x, y });
  }
  return p;
}
export function blinkSpot(c: Ctx, u: Unit, to: Pt): Pt | null {
  const t = c.units.find(o => o.x === to.x && o.y === to.y && alive(o)); if (!t) return null;
  const b = (t.f + 2) % 4;
  for (const d of [b, (b + 1) % 4, (b + 3) % 4]) {
    const x = t.x + DIRS[d].x, y = t.y + DIRS[d].y, tl = at(c.map, x, y);
    if (walkable(tl) && canStop(c, u, x, y) && Math.abs(tl!.h - at(c.map, t.x, t.y)!.h) <= 3) return { x, y };
  }
  return null;
}
export function area(c: Ctx, sk: SkillDef, from: Pt, to: Pt): Pt[] {
  const r: Pt[] = [], add = (x: number, y: number) => { if (inside(c.map, x, y) && at(c.map, x, y)!.t !== undefined) r.push({ x, y }); };
  switch (sk.shape) {
    case 'single': add(to.x, to.y); break;
    case 'cross': add(to.x, to.y); DIRS.forEach(d => add(to.x + d.x, to.y + d.y)); break;
    case 'square': for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) add(to.x + x, to.y + y); break;
    case 'diamond': for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.abs(x) + Math.abs(y) <= 2) add(to.x + x, to.y + y); break;
    case 'fork': { add(to.x, to.y); const t0 = c.units.find(o => o.x === to.x && o.y === to.y && alive(o)); if (t0) c.units.filter(o => o !== t0 && o.team === t0.team && alive(o) && dist(o, to) <= 3).sort((a, b) => dist(a, to) - dist(b, to)).slice(0, 2).forEach(o => add(o.x, o.y)); break; }
    case 'line': { const d = DIRS[dirTo(from, to)]; for (let i = 1; i <= sk.max; i++) { const t = at(c.map, from.x + d.x * i, from.y + d.y * i); if (!t) break; add(from.x + d.x * i, from.y + d.y * i); if (t.h - at(c.map, from.x, from.y)!.h > 3) break; } break; }
    case 'self1': case 'self2': { const n = sk.shape === 'self1' ? 1 : 2; for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) if (sk.shape === 'self1' ? true : Math.abs(x) + Math.abs(y) <= 2) add(from.x + x, from.y + y); break; }
  }
  return r;
}
/** What standing your ground is worth on a night when it matters, what a friend at your side saves you, and what a whole set of the coldest kind does to somebody frozen. */
const PLANTED = 4, HUDDLE = 3, SHATTER = 12;
export type Side = 'front' | 'side' | 'back';
export function sideOf(att: Pt, def: Unit): Side {
  if (def.boss) return 'front';
  const dx = att.x - def.x, dy = att.y - def.y, v = DIRS[def.f], dot = dx * v.x + dy * v.y, cross = Math.abs(dx * v.y - dy * v.x);
  if (dot < 0 && -dot >= cross) return 'back';
  if (dot > 0 && dot >= cross) return 'front';
  return 'side';
}
export interface Forecast { dmg: number; hits: number; hit: number; crit: number; /** what one blow does when it is a critical hit */ big: number; side: Side; adv: -1 | 0 | 1; el?: Element; notes: string[]; counter?: Forecast; pincer?: { by: string; dmg: number; /** the two players did it together */ duet?: boolean }; /** counts everything: every blow, the push, the shield in the way */ lethal: boolean; push?: string; /** what being pushed costs on top of the blows */ shove?: number; /** a friend gets a free blow out of the push */ pass?: string; /** what the attacker gets for touching thorns */ thorns?: number }

export function forecast(c: Ctx, a: Unit, d: Unit, sk: SkillDef, from: Pt = a, isCounter = false): Forecast {
  const A = stats(a, c), D = stats(d, c), w = weapon(a), notes: string[] = [];
  const el = sk.el ?? A.el;
  const useMag = sk.stat === 'mag' || (sk.stat === 'weapon' && w.stat === 'mag');
  const might = sk.stat === 'weapon' || (sk.stat === 'mag') === (w.stat === 'mag') ? w.might : Math.floor(w.might / 2);
  const beat = leadHit(c, a); if (beat) notes.push(`Drums +${beat}`);
  let atk = (useMag ? A.mag : A.str) + might + sk.power + A.dmg + beat, hit = 82 + A.skl * 2 + w.hit - D.spd * 2 - D.eva, crit = A.crit + (sk.crit || 0) - Math.floor(D.skl / 4);
  if (sk.duo) { const m = duos(c, a).find(q => q.sk.id === sk.id)?.by; if (m) { const M = stats(m, c), mw = weapon(m); atk += Math.floor((M[mw.stat] + mw.might + M.dmg) / 2); notes.push(`With ${m.name}`); } }
  let adv: -1 | 0 | 1 = 0; const da = weapon(d).aspect;
  if (BEATS[w.aspect] === da) { adv = 1; atk += grown(c, a, 2); hit += 15; } else if (BEATS[da] === w.aspect) { adv = -1; atk -= grown(c, a, 2); hit -= 15; }
  let side = sideOf(from, d);
  if (d.boss && !isCounter && dist(from, d) === 1 && c.units.some(u => u !== a && u.team === a.team && alive(u) && u.x === d.x * 2 - from.x && u.y === d.y * 2 - from.y)) side = 'back'; // a guardian only shows its back when it has someone on each side
  const mate = !isCounter && sk.shape === 'single' && !sk.duo && dist(from, d) === 1 ? c.units.find(u => u !== a && u.team === a.team && alive(u) && u.x === d.x * 2 - from.x && u.y === d.y * 2 - from.y && !has(u, 'frozen') && !has(u, 'stun')) : undefined, duet = !!mate && a.team === 0 && mate.owner !== a.owner;
  const off = !isCounter && reeling(c, a, d), way = isCounter || (sk.duo && !d.flags?.asleep) ? {} : manners(c, a, d, duet); if (off || way.open) side = 'back';
  if (side === 'side') hit += 10; if (side === 'back') { const more = grown(c, a, odd(c, 'backs') ? BACK * 2 : BACK); atk += more; hit += 25; crit += 10; notes.push(`${off ? 'Off balance' : 'From behind'} +${more}`); if (a.passives.includes('oportunista')) crit += 30; }
  if (odd(c, 'planted') && !a.flags?.walked && !isCounter) { atk += PLANTED; notes.push(`${ODDS.planted.name} +${PLANTED}`); }
  if (has(d, 'frozen') && a.team !== d.team && c.units.some(u => u.team === a.team && alive(u) && stats(u).flags.has('chill'))) { atk += SHATTER; notes.push(`Shatters +${SHATTER}`); }
  const dh = at(c.map, from.x, from.y)!.h - at(c.map, d.x, d.y)!.h;
  if (dh > 0) { const more = grown(c, a, Math.min(3, dh)); atk += more; hit += Math.min(3, dh) * 4; notes.push(`High ground +${more}`); } else if (dh < -1) { hit -= 8; notes.push('Uphill'); }
  const allies = c.units.filter(u => u !== a && u.team === a.team && alive(u) && dist(u, from) === 1).length;
  const am = Math.min(2, allies) * (cond(c, 'hermandad') || a.passives.includes('acorde') ? 2 : 1);
  if (am) { hit += am * 5; atk += am; }
  const guards = c.units.filter(u => u !== d && u.team === d.team && alive(u) && dist(u, d) === 1).length;
  if (guards) hit -= Math.min(2, guards) * 5 * (cond(c, 'hermandad') || d.passives.includes('acorde') ? 2 : 1);
  if (has(d, 'mark')) { atk += 3; hit += 20; notes.push('Marked +3'); }
  if (has(a, 'cheer')) { hit += 15; crit += 15; notes.push('Cheered on'); }
  if (useMag) { // resonant crystals nearby
    const near = DIRS.some(v => at(c.map, from.x + v.x, from.y + v.y)?.o === 'crystal');
    if (near) { const b = a.species === 'silicario' ? 6 : 3; atk += b; notes.push(`Crystal +${b}`); }
  }
  let mult = (sk.mult ?? 1) * (odd(c, 'coats') ? 1.25 : 1);
  const wet = has(d, 'wet') || at(c.map, d.x, d.y)?.t === 'water';
  if (el === 'rayo' && wet) { mult *= 2; notes.push('Wet: lightning ×2'); }
  if (el === 'hielo' && wet) notes.push('Wet: will freeze');
  if (el === 'fuego' && wet) { mult *= 0.6; notes.push('Wet: weak fire'); }
  if (el === 'fuego' && cond(c, 'brasas')) mult *= 1.5;
  if (el === 'fuego' && ENEMIES[d.prof]?.weak === 'fuego') { mult *= 1.4; notes.push('Weak to fire'); }
  if (el === 'luz' && (c.map.biome === 'grieta') && d.team === 1 && !d.boss) { mult *= 1.3; notes.push('Weak to light'); }
  if (sk.special === 'backstab' && side === 'back') { mult *= 2; }
  if (way.mult) mult *= way.mult; if (way.note) notes.unshift(way.note);
  if (sk.special === 'crescendo') atk += 3 * c.units.filter(u => u !== a && u.team === a.team && alive(u) && dist(u, from) <= 2).length;
  let guard = useMag ? D.res : D.def; if (sk.special === 'pierce' || sk.sure) guard = Math.floor(guard / 2); const wall = leadGuard(c, d); if (wall) { guard += wall; notes.push(`Shield-bearer −${wall}`); }
  if (odd(c, 'huddle') && c.units.some(u => u !== d && u.team === d.team && alive(u) && dist(u, d) === 1)) { guard += HUDDLE; notes.push(`Huddled −${HUDDLE}`); }
  const dmg = Math.max(1, Math.round((atk - guard) * mult));
  let hits = sk.hits ?? 1;
  if (doubles(sk) && !isCounter) { const diff = A.spd - D.spd; if (diff >= (a.passives.includes('gemela') ? 2 : 4)) hits = 2; if (A.flags.has('triple') && diff >= 12) hits = 3; }
  hits += sk.bites || 0;
  if (isCounter && a.reaction === 'sombra') crit += 20; if (way.open) crit = 100;
  const f: Forecast = { dmg: dmg + (isCounter && a.reaction === 'contragolpe' ? 7 : 0), hits, hit: sk.sure ? 100 : Math.max(5, Math.min(100, hit)), crit: Math.max(0, Math.min(100, crit)), big: 0, side, adv, el, notes, lethal: false }; f.big = f.dmg * A.critMult; const sure = f.crit >= 100 ? f.big : f.dmg;
  const left = d.hp + (DUOS[sk.id] ? 0 : has(d, 'shield')?.p || 0), floor = brink(d, c.battle?.turn); f.lethal = !floor && sure * f.hits >= left;
  if (!isCounter && sk.shape === 'single' && !sk.duo) {
    if (canCounter(c, d, a, from, side) && !f.lethal) f.counter = forecast(c, d, a, skillOf(d, 'attack')!, d, true);
    if (mate) { const pf = forecast(c, mate, d, skillOf(mate, 'attack')!, mate, true), one = d.flags?.asleep ? pf.big : pf.dmg; f.pincer = { by: mate.id, dmg: Math.max(1, duet ? one : Math.ceil(one / 2)), duet }; }
  }
  if (!isCounter && a.team !== d.team && dist(from, d) === 1) {
    if (d.reaction === 'espinas') { const one = rough(c, a, THORNS), need = f.lethal ? Math.ceil(left / sure) : f.hits; f.thorns = one * need; notes.push(`Thorns: ${f.thorns} back at you`); if (f.lethal && one * (need - 1) >= a.hp + (has(a, 'shield')?.p || 0)) f.lethal = false; } // whoever falls on the first thorn doesn't get to land the second blow
    if (d.reaction === 'reflejo_acido') notes.push('Touching it poisons you');
  }
  if (f.lethal) { const n = fallNote(c, a, d, from); if (n) notes.push(n); }
  const sh = shove(c, from, d, sk);
  if (sh && !unpushable(c, d)) { const r = pushPath(c, d, sh.dir, sh.n); const mate = r.bump && !isCounter ? catcher(c, a, d, r.other) : null;
    if (r.void) f.push = 'Falls into the void'; else if (r.fall >= 2) { f.shove = rough(c, d, r.fall * 3); f.push = `Falls ${r.fall} levels (+${f.shove})`; }
    else if (mate) { f.shove = rough(c, d, 3) + freeBlow(c, mate, d); f.pass = mate.id; f.push = `Pass to ${mate.name}! (+${f.shove})`; } else if (r.bump) { f.shove = rough(c, d, 3); f.push = `Slams (+${f.shove})`; } else if (r.x !== d.x || r.y !== d.y) f.push = (sk.special === 'pull' ? 'Pulls closer' : 'Pushes') + ground(c, r);
    if (f.shove && d.species === 'aeritho' && d.team === 0 && !r.bump) f.shove = 0;
    if (!f.lethal && !floor && d.team === 1 && (r.void || (f.shove && sure * f.hits + f.shove >= left))) f.lethal = true; }
  return f;
}
/** What somebody finds where they are shoved to. */
function ground(c: Ctx, p: Pt): string { const t = at(c.map, p.x, p.y); return t?.o === 'bloom' ? ', onto a healing flower' : t?.o === 'shroom' ? ', onto a mushroom' : t?.o === 'trap' ? ', into the trap' : t?.s === 'fire' ? ', into the fire' : t?.t === 'water' ? ', into the water' : ''; }
/** Where a skill sends whoever it hits, and how many tiles. A hook brings them closer, whatever the air is like. */
function shove(c: Ctx, from: Pt, d: Unit, sk: SkillDef): { dir: number; n: number } | null {
  if (sk.special === 'pull') { const dx = Math.abs(d.x - from.x), dy = Math.abs(d.y - from.y), n = Math.max(dx, dy) - (!dx || !dy ? 1 : 0); return n > 0 ? { dir: dirTo(d, from), n } : null; }
  return sk.push ? { dir: pushDir(from, d, sk), n: sk.push + gust(c) } : null;
}
/** What thorns do to whoever touches them. */
const THORNS = 6;
/** Extra damage for hitting somebody who is looking the other way. */
const BACK = 3;
/** Slammed into something by one player, and not on its feet yet: for the rest of the turn, the other one hits it as if from behind. */
export const reeling = (c: Ctx, a: Unit, d: Unit) => { const by = d.team === 1 && a.team === 0 ? d.flags?.off : 0; return !!by && (by !== a.owner + 1 || c.units.every(u => u.team || u.owner === a.owner)); };
/** Where somebody stands is worth more as everybody gets sturdier, and more to those who can plan it together. */
const grown = (c: Ctx, a: Unit, n: number) => { const k = (c.rough || 1) - 1; return Math.round(n * (1 + (a.team ? k / 2 : k))); };
/** Skills that land twice when the attacker is much faster, like a plain attack does. */
export const doubles = (sk: SkillDef) => sk.id === 'attack' || (sk.kind === 'attack' && sk.shape === 'single' && !sk.hits && !sk.duo);
/** A guardian's light holds at each of these parts of its health until the turn is over. */
export const MARKS = [0.5, 0.2];
/** How many of those are behind it. Fast asleep, it doesn't notice the first one going by. */
const stage = (u: Unit) => u.flags?.broke ?? (u.phase2 || u.flags?.asleep ? 1 : 0);
/** The health that nothing can take from a guardian this turn; 0 for everybody else, and for a guardian on its last legs. */
export function brink(u: Unit, turn = 0): number {
  if (!u.boss || u.team !== 1 || !u.flags?.whole) return 0; const i = stage(u), m = i && u.flags.held === turn ? MARKS[i - 1] : MARKS[i];
  return m ? Math.min(u.hp, Math.ceil(maxHp(u) * m)) : 0;
}
/** Who would be there to receive an enemy shoved by `a`: somebody of the other player's, awake. */
export function catcher(c: Ctx, a: Unit | null, d: Unit, o?: Unit): Unit | null { return a && o && c.battle && a.team === 0 && d.team === 1 && o.team === 0 && o.owner !== a.owner && alive(o) && !has(o, 'frozen') && !has(o, 'stun') ? o : null; }
const freeBlow = (c: Ctx, m: Unit, d: Unit) => forecast(c, m, d, skillOf(m, 'attack')!, m, true).dmg;
/** Everyone that lightning would reach through the water, friends included. */
export function conducts(c: Ctx, sk: SkillDef, t0?: Unit): Unit[] {
  if (sk.special !== 'chain' || !t0 || at(c.map, t0.x, t0.y)?.t !== 'water') return []; const seen = new Set([key(t0.x, t0.y)]), q: Pt[] = [t0];
  while (q.length) { const p = q.shift()!; for (const d of DIRS) { const x = p.x + d.x, y = p.y + d.y; if (at(c.map, x, y)?.t === 'water' && !seen.has(key(x, y)) && dist({ x, y }, t0) <= 4) { seen.add(key(x, y)); q.push({ x, y }); } } }
  return c.units.filter(o => o !== t0 && alive(o) && seen.has(key(o.x, o.y)));
}
export function canCounter(c: Ctx, d: Unit, a: Unit, from: Pt, side: Side): boolean {
  if (!alive(d) || has(d, 'frozen') || has(d, 'stun') || harmless(d)) return false;
  if (side === 'back' && d.reaction !== 'sombra') return false;
  const w = weapon(d), n = dist(from, d);
  const mx = d.reaction === 'replica' ? 5 : w.max;
  return n >= w.min && n <= mx && (n === 1 || los(c.map, d, from));
}
const pushDir = (from: Pt, d: Pt, _sk: SkillDef) => (from.x === d.x && from.y === d.y ? 0 : dirTo(from, d));
export const unpushable = (_c: Ctx, u: Unit) => !!u.boss || u.passives.includes('muralla') || u.species === 'ferrano' && u.team === 0;
export function pushPath(c: Ctx, u: Unit, dir: number, n: number): { x: number; y: number; fall: number; bump: boolean; void: boolean; other?: Unit } {
  let x = u.x, y = u.y, fall = 0;
  for (let i = 0; i < n; i++) {
    const nx = x + DIRS[dir].x, ny = y + DIRS[dir].y, t = at(c.map, nx, ny), h = at(c.map, x, y)!.h;
    if (!t) return { x, y, fall, bump: false, void: false };
    if (t.t === 'void') return { x: nx, y: ny, fall: 9, bump: false, void: true };
    const o = c.units.find(q => q !== u && q.x === nx && q.y === ny);
    if (o || t.h > h || (t.o && !SOFT.includes(t.o))) return { x, y, fall, bump: true, void: false, other: o };
    if (h - t.h >= 2) { return { x: nx, y: ny, fall: h - t.h, bump: false, void: false }; }
    x = nx; y = ny;
  }
  return { x, y, fall, bump: false, void: false };
}

// ───────────────────────── execution ─────────────────────────
export function setTile(c: Ctx, x: number, y: number, p: Partial<Tile>, why?: string) {
  const t = at(c.map, x, y); if (!t) return;
  Object.assign(t, p); for (const k of Object.keys(p)) if ((p as any)[k] === undefined) delete (t as any)[k];
  c.ev.push({ e: 'tile', x, y, tile: { ...t }, why });
}
export function addStatus(c: Ctx, u: Unit, id: StatusId, n: number, p?: number) {
  if (!alive(u)) return;
  if (u.boss && ['stun', 'frozen', 'root', 'taunt'].includes(id)) { c.ev.push({ e: 'float', u: u.id, text: 'Resists' }); return; }
  if (id === 'root' && u.team === 0 && c.battle && !c.battle.hold && u.flags?.loose === c.battle.turn) { c.ev.push({ e: 'float', u: u.id, text: 'Not again!' }); return; } // whoever has just torn themselves loose gets one turn to walk
  if (id === 'poison' && u.species === 'virelio') return;
  if (id === 'burn' && at(c.map, u.x, u.y)?.t === 'water') return;
  const e = has(u, id); if (e) { e.n = Math.max(e.n, n); if (p) e.p = Math.max(e.p || 0, p); } else u.st.push({ id, n, p });
  if (id === 'wet') u.st = u.st.filter(s => s.id !== 'burn'); if (id === 'burn') u.st = u.st.filter(s => s.id !== 'wet');
  c.ev.push({ e: 'st', u: u.id, id, on: true, n, p: has(u, id)?.p });
}
export function dropStatus(c: Ctx, u: Unit, id: StatusId) { if (has(u, id)) { u.st = u.st.filter(s => s.id !== id); c.ev.push({ e: 'st', u: u.id, id, on: false }); } }
export function heal(c: Ctx, u: Unit, n: number, by?: Unit) {
  if (!alive(u)) return; const v = Math.min(Math.round(n), maxHp(u) - u.hp); if (v <= 0) return;
  u.hp += v; c.ev.push({ e: 'heal', u: u.id, n: v, hp: u.hp }); if (by) c.onHelp?.('heal', by, v);
}
export function hurt(c: Ctx, u: Unit, n: number, o: { src?: Unit | null; el?: Element | 'fall' | 'poison'; crit?: boolean; how?: string; /** no shield stands in its way */ through?: boolean } = {}) {
  if (!alive(u)) return 0;
  n = Math.max(0, Math.round(n));
  if (u.boss && c.battle?.hold?.left !== undefined && !c.battle.phase) c.battle.hold.left -= n; // whatever stops the blow, it has felt it
  const sh = has(u, 'shield');
  if (sh && sh.p && o.through) { dropStatus(c, u, 'shield'); c.ev.push({ e: 'float', u: u.id, text: 'Shield broken!', color: '#ffd76a' }); }
  else if (sh && sh.p) { const k = Math.min(sh.p, n); sh.p -= k; n -= k; if (sh.p <= 0) dropStatus(c, u, 'shield'); if (!n) { c.ev.push({ e: 'float', u: u.id, text: 'Absorbed', color: '#a8d8ff' }); return 0; } }
  if (u.reaction === 'escudo_mana' && u.mp > 0 && o.src) { const k = Math.min(u.mp, Math.floor(n / 3)); if (k) { u.mp -= k; n -= k; c.ev.push({ e: 'mp', u: u.id, mp: u.mp }); } }
  if (u.team === 0 && n >= u.hp && c.battle?.soft && c.battle.turn === 1) { n = u.hp - 1; c.ev.push({ e: 'float', u: u.id, text: 'That was close!', color: '#ffe08a' }); if (!n) return 0; } // nobody falls before they have understood anything
  if (u.hp - n <= 0 && u.reaction === 'ultima_luz' && !u.flags?.ultima && u.hp > 1) { (u.flags ??= {}).ultima = 1; n = u.hp - 1; c.ev.push({ e: 'float', u: u.id, text: 'Last light!', color: '#ffe08a' }); }
  const turn = c.battle?.turn, mark = brink(u, turn);
  if (mark && u.hp - n < mark) { // whatever is left of the blow is lost
    const f = u.flags!, i = stage(u); n = u.hp - mark; if (!(i && f.held === turn)) { f.broke = i + 1; f.held = turn || 0; f.half = 1; } if (o.src?.team === 0) c.onHelp?.('crack', o.src, 1); if (!n) { c.ev.push({ e: 'float', u: u.id, text: 'Its light holds', color: '#ffe08a' }); return 0; }
  }
  u.hp = Math.max(0, u.hp - n); if (u.flags?.asleep && u.flags.whole && !u.flags.broke && !u.phase2 && u.hp <= Math.ceil(maxHp(u) * MARKS[0])) { u.flags.broke = 1; u.flags.half = 1; }
  c.ev.push({ e: 'dmg', u: u.id, n, crit: o.crit, hp: u.hp, el: o.el }); c.onHurt?.(u, n, o.src || null);
  if (has(u, 'frozen')) dropStatus(c, u, 'frozen');
  if (u.flags) u.flags.idle = 0;
  if (u.hp <= 0) kill(c, u, o.src || null, o.how || 'dmg');
  else if (u.reaction === 'contrapunto' && o.src) for (const a of c.units) if (a.team === u.team && a !== u && alive(a) && dist(a, u) <= 2) heal(c, a, 4);
  return n;
}
function kill(c: Ctx, u: Unit, by: Unit | null, how: string) {
  u.hp = 0; u.st = [];
  if (u.team === 0) { u.down = true; u.acted = u.moved = true; c.ev.push({ e: 'down', u: u.id }); if (c.battle) { c.battle.downs++; if (u.kind === 'hero') c.battle.fell ??= u.id; } }
  else { c.ev.push({ e: 'die', u: u.id }); c.units.splice(c.units.indexOf(u), 1); if (c.battle) c.battle.tele = c.battle.tele.filter(t => t.by !== u.id); }
  c.onKill?.(by, u, how);
  fell(c, u, by, how);
  if (by && by.team === 0 && u.team === 1 && alive(by) && stats(by).flags.has('reap') && !has(by, 'used')) { by.st.push({ id: 'used', n: 1 }); (by.flags ??= {}).again = 1; }
}
export function push(c: Ctx, u: Unit, dir: number, n: number, src: Unit | null, exact = false) {
  if (!alive(u)) return; if (unpushable(c, u)) { c.ev.push({ e: 'float', u: u.id, text: 'Unmoved' }); return; }
  const r = pushPath(c, u, dir, n + (exact ? 0 : gust(c)));
  if (src && u.team !== src.team && (r.void || r.fall >= 2)) c.onHelp?.('push', src, 1);
  if (r.void) {
    c.ev.push({ e: 'push', u: u.id, x: r.x, y: r.y, fall: 9, void: true });
    if (u.team === 1) { u.hp = 0; if (c.battle?.challenge?.id === 'empuje') c.battle.challenge.ok = true; kill(c, u, src, 'void'); }
    else { hurt(c, u, 5, { el: 'fall', how: 'void' }); c.ev.push({ e: 'push', u: u.id, x: u.x, y: u.y, fall: 0 }); if (alive(u)) c.ev.push({ e: 'float', u: u.id, text: 'Grabs the ledge' }); }
    return;
  }
  if (r.x !== u.x || r.y !== u.y) { u.x = r.x; u.y = r.y; c.ev.push({ e: 'push', u: u.id, x: r.x, y: r.y, fall: r.fall }); }
  if (r.fall >= 2) { if (u.team === 1 && c.battle?.challenge?.id === 'empuje') c.battle.challenge.ok = true; if (u.species !== 'aeritho' || u.team === 1) hurt(c, u, rough(c, u, r.fall * 3), { src, el: 'fall', how: 'fall' }); }
  if (r.bump) {
    const m = catcher(c, src, u, r.other); hurt(c, u, rough(c, u, 3), { src, el: 'fall' }); if (r.other && !m) hurt(c, r.other, rough(c, r.other, 3), { src, el: 'fall' });
    if (m && alive(u)) { m.f = dirTo(m, u); c.ev.push({ e: 'act', u: m.id, skill: 'attack', x: u.x, y: u.y, f: m.f, name: 'Pass!' }, { e: 'fx', k: 'duet', x: u.x, y: u.y }); hurt(c, u, freeBlow(c, m, u), { src: m }); harvest(c, m); }
    if (m) c.onHelp?.('pass', src!, 1);
    if (src?.team === 0) for (const o of [u, r.other]) if (o && o.team === 1 && alive(o) && !o.boss) { (o.flags ??= {}).off = src.owner + 1; c.ev.push({ e: 'float', u: o.id, text: 'Off balance!', color: '#ffd76a' }); }
  }
  if (alive(u)) stepOn(c, u);
}
export const TOSS = 3;
/** Why `who` cannot be thrown to that tile, or null if they can. Obstacles in between do not matter: that is the point. */
export function validToss(c: Ctx, u: Unit, who: Unit, x: number, y: number): string | null {
  if (u.acted) return 'Already acted'; if (who === u || who.team !== u.team || !alive(who)) return 'Pick someone from your group'; if (dist(u, who) !== 1) return 'Get closer'; if (has(who, 'root')) return 'They’re stuck';
  const t = at(c.map, x, y), d = dist(u, { x, y }); if (d < 1 || d > TOSS) return 'Out of range'; if (!walkable(t) || c.units.some(o => o.x === x && o.y === y)) return 'There’s no room there'; if (t!.h - at(c.map, u.x, u.y)!.h > 4) return 'Too high'; return null;
}
/** Everyone the landing shoves, with the direction they go. */
export const tossHits = (c: Ctx, who: Unit, p: Pt) => c.units.filter(o => o.team !== who.team && alive(o) && dist(o, p) === 1).map(o => ({ u: o, dir: dirTo(p, o) }));
/** Throws a friend. They land wherever you like, shove whoever is next to them, and keep their own turn. */
/** Says how many enemies got knocked away by the landing. */
export function toss(c: Ctx, u: Unit, who: Unit, x: number, y: number): number {
  u.f = dirTo(u, { x, y }); c.ev.push({ e: 'act', u: u.id, skill: 'toss', x, y, f: u.f }); who.x = x; who.y = y; who.prev = null; (who.flags ??= {}).walked = 1; c.ev.push({ e: 'move', u: who.id, path: [{ x, y }], f: u.f });
  const l = tossHits(c, who, who), n = l.filter(h => h.u.team !== who.team && !unpushable(c, h.u)).length; for (const h of l) push(c, h.u, h.dir, 1, who, true); if (alive(who)) stepOn(c, who); u.acted = u.moved = true; u.prev = null; return n;
}
/** Effects of ending up on a tile. Returns true if something happened. */
export function stepOn(c: Ctx, u: Unit): boolean {
  const t = at(c.map, u.x, u.y); if (!t || !alive(u)) return false; let r = false;
  if (t.t === 'water' && !has(u, 'wet') && c.battle) { addStatus(c, u, 'wet', 2); r = true; }
  if (t.o === 'bloom') { setTile(c, u.x, u.y, { o: undefined }, 'bloom'); r = true; for (const a of c.units) if (dist(a, u) <= 1 && (a.team === u.team)) heal(c, a, kindly(c, a.species === 'virelio' ? 16 : 8)); }
  if (t.o === 'shroom') { setTile(c, u.x, u.y, { o: undefined, s: 'poison', st: 2 }, 'shroom'); r = true; if (u.species !== 'virelio' && !ENEMIES[u.prof]?.spores) addStatus(c, u, 'poison', 2); }
  if (t.o === 'trap' && u.team === 1) { setTile(c, u.x, u.y, { o: undefined }, 'trap'); addStatus(c, u, 'root', 1); hurt(c, u, rough(c, u, 8), { el: 'tierra', src: c.units.find(z => z.team === 0) }); r = true; }
  return r;
}
function ignite(c: Ctx, x: number, y: number, force = false) {
  const t = at(c.map, x, y); if (!t || t.t === 'void') return;
  if (t.t === 'ice') { setTile(c, x, y, { t: 'water' }, 'melt'); return; }
  if (t.t === 'water') return;
  if (t.o === 'barrel') { breakProp(c, x, y, null); return; }
  if (force || t.t === 'bridge' || (t.o && FLAMMABLE.includes(t.o))) if (t.s !== 'fire') setTile(c, x, y, { s: 'fire', st: 2 }, 'ignite');
}
export function elementOnTile(c: Ctx, x: number, y: number, el: Element | undefined, sk?: SkillDef) {
  const t = at(c.map, x, y); if (!t) return;
  if (el === 'fuego') ignite(c, x, y, sk?.special === 'burnground');
  if (el === 'hielo') { if (t.t === 'water') setTile(c, x, y, { t: 'ice' }, 'freeze'); else if (t.s === 'fire') setTile(c, x, y, { s: undefined, st: undefined }, 'out'); }
  if (el === 'viento' && (t.s === 'smoke' || t.s === 'poison')) setTile(c, x, y, { s: undefined, st: undefined }, 'blow');
}
/** Gunpowder: everybody next to it, whichever side they are on, and whatever burns. */
export function blast(c: Ctx, x: number, y: number, by: Unit | null, far = 1) {
  c.ev.push({ e: 'fx', k: 'boom', x, y }); if (!c.battle) return;
  for (const u of [...c.units]) if (dist(u, { x, y }) <= far) { hurt(c, u, rough(c, u, burnt(c, 7)), { src: by, el: 'fuego' }); addStatus(c, u, 'burn', 2); }
  DIRS.forEach(d => ignite(c, x + d.x, y + d.y));
}
/** Barrels and crystals that would go off if somebody hit those tiles, and everyone who is close enough to notice. A barrel sets off the barrels next to it. */
export function bursts(c: Ctx, cells: Pt[]): { o: 'barrel' | 'crystal'; hit: { u: Unit; dmg: number }[] }[] {
  const out: ReturnType<typeof bursts> = [], seen = new Set<number>(), l = [...cells];
  for (const p of l) {
    const t = at(c.map, p.x, p.y); if (seen.has(key(p.x, p.y)) || (t?.o !== 'barrel' && t?.o !== 'crystal') || (t.ohp ?? BREAKABLE[t.o] ?? 1) > 1) continue; seen.add(key(p.x, p.y)); const o = t.o;
    out.push({ o, hit: c.units.filter(u => alive(u) && (o === 'barrel' ? dist(u, p) <= 1 : Math.max(Math.abs(u.x - p.x), Math.abs(u.y - p.y)) <= 1)).map(u => ({ u, dmg: rough(c, u, o === 'barrel' ? burnt(c, 7) : 7) })) });
    if (o === 'barrel') DIRS.forEach(d => { if (at(c.map, p.x + d.x, p.y + d.y)?.o === 'barrel') l.push({ x: p.x + d.x, y: p.y + d.y }); });
  }
  return out;
}
export function breakProp(c: Ctx, x: number, y: number, by: Unit | null) {
  const t = at(c.map, x, y); if (!t?.o) return; const o = t.o;
  const hp = (t.ohp ?? BREAKABLE[o] ?? 1) - 1; if (by) c.onHelp?.('broke', by, 1);
  if (hp > 0) { setTile(c, x, y, { ohp: hp }, 'hitprop'); return; }
  setTile(c, x, y, { o: undefined, ohp: undefined }, 'break:' + o);
  if (o === 'crystal') { c.ev.push({ e: 'fx', k: 'burst', x, y }); for (const u of [...c.units]) if (c.battle && Math.max(Math.abs(u.x - x), Math.abs(u.y - y)) <= 1) hurt(c, u, rough(c, u, 7), { src: by, el: 'luz' }); }
  if (o === 'barrel') blast(c, x, y, by);
  if (o === 'crate' && by) c.loot?.('crate', by, x, y);
}
function strike(c: Ctx, a: Unit, d: Unit, sk: SkillDef, f: Forecast, melee: boolean): boolean {
  if (!alive(a) || !alive(d)) return false;
  if (d.reaction === 'esquiva' && a.team !== d.team && c.battle && d.flags?.esq !== c.battle.turn && c.battle.phase !== d.team) { (d.flags ??= {}).esq = c.battle.turn; c.ev.push({ e: 'float', u: d.id, text: 'Tumble', color: '#9fe8c0' }); f = { ...f, dmg: Math.max(1, Math.floor(f.dmg / 2)) }; }
  if (!(f.hit >= 100 || c.rng.next() * 100 < f.hit)) { c.ev.push({ e: 'miss', u: d.id }); return false; }
  if (d.reaction === 'desfase' && !d.flags?.desf) { (d.flags ??= {}).desf = 1; c.ev.push({ e: 'float', u: d.id, text: 'Out of phase', color: '#f2d98a' }); return false; }
  const crit = c.rng.next() * 100 < f.crit, S = stats(a, c);
  let n = f.dmg * (crit ? S.critMult : 1), tgt = d;
  if (a.team !== d.team) {
    const g = c.units.find(u => u !== d && u.team === d.team && alive(u) && u.reaction === 'interponer' && dist(u, d) === 1 && !has(u, 'stun') && !has(u, 'frozen'));
    if (g) { const h = Math.floor(n / 2); n -= h; c.ev.push({ e: 'float', u: g.id, text: 'Steps in', color: '#a8c8ff' }); hurt(c, g, Math.max(1, h - Math.floor(stats(g, c).def / 3)), { src: a, el: f.el }); }
  }
  const wet = has(tgt, 'wet') || at(c.map, tgt.x, tgt.y)?.t === 'water';
  if (crit) c.onCrit?.(a); const dealt = hurt(c, tgt, n, { src: a, el: f.el, crit, through: !!DUOS[sk.id] }); if (dealt && S.flags.has('sip')) heal(c, a, Math.max(1, dealt / 4));
  if (alive(tgt)) {
    if (f.el === 'hielo' && wet) { dropStatus(c, tgt, 'wet'); (tgt.flags ??= {}).chill = 1; /* once every blow has landed, or the next one would thaw it */ }
    else if (sk.status && sk.kind === 'attack') addStatus(c, tgt, sk.status, sk.turns || 1, sk.sp);
    if (S.flags.has('ignite')) addStatus(c, tgt, 'burn', 2);
    if (sk.special === 'pierce') { tgt.mp = Math.max(0, tgt.mp - 3); a.mp = Math.min(maxMp(a), a.mp + 3); c.ev.push({ e: 'mp', u: a.id, mp: a.mp }); }
  }
  if (melee && alive(a) && d.team !== a.team) {
    if (d.reaction === 'espinas') hurt(c, a, rough(c, a, THORNS), { src: d, el: 'tierra' });
    if (d.reaction === 'reflejo_acido') addStatus(c, a, 'poison', 2);
    if (stats(d).flags.has('chill') && !a.boss) (a.flags ??= {}).chill = 1;
  }
  return true;
}
export function validAct(c: Ctx, u: Unit, id: string, x: number, y: number): string | null {
  if (!alive(u)) return 'They can’t act'; if (u.acted) return 'Already acted';
  if (DUOS[id]) { if ((c.spark || 0) < SPARK) return 'The two of you aren’t ready for that yet'; if (!duos(c, u).some(d => d.sk.id === id)) return 'You’re too far from each other'; } else if (id !== 'attack' && !u.skills.includes(id)) return 'They don’t know that skill';
  const sk = skillOf(u, id); if (!sk) return 'Unknown skill';
  if (u.mp < sk.mp) return 'Not enough mana';
  if (!inRange(c, u, sk, u, { x, y })) return 'Out of range';
  if (sk.duo && !targetsOf(c, u, sk, u, { x, y }).length) return 'There’s nobody there';
  if ((sk.shape === 'single' || sk.shape === 'fork') && sk.target !== 'tile') {
    const t = c.units.find(o => o.x === x && o.y === y && alive(o)), tl = at(c.map, x, y)!;
    if (sk.target === 'enemy') { if (!t) { if (id !== 'attack' || !tl.o || !BREAKABLE[tl.o]) return 'No target'; } else if (t.team === u.team) return 'That’s an ally'; const tn = has(u, 'taunt'); if (tn && t) { const by = c.units.find(o => num(o) === tn.p); if (by && alive(by) && by !== t) return 'Taunted'; } }
    if (sk.target === 'ally' && (!t || t.team !== u.team)) return 'Pick an ally';
    if (sk.special === 'again' && (!t!.acted || t === u)) return 'That ally hasn’t acted yet';
  }
  const tn = has(u, 'taunt'), by = tn && c.units.find(o => num(o) === tn.p && alive(o)); if (by && sk.kind === 'attack' && sk.shape !== 'single' && !targetsOf(c, u, sk, u, { x, y }).includes(by)) return 'Taunted';
  if (sk.special === 'trap') { const t = at(c.map, x, y)!; if (!walkable(t) || t.o || c.units.some(o => o.x === x && o.y === y)) return 'That tile is taken'; }
  if (sk.special === 'raise' || sk.special === 'sink') { const t = at(c.map, x, y)!; if (t.t === 'void' || t.t === 'bridge' || (sk.special === 'raise' ? t.h > 8 : t.h < 1)) return 'That ground can’t be moved'; }
  return null;
}
/** Units a skill would affect if used from -> to. */
export function targetsOf(c: Ctx, u: Unit, sk: SkillDef, from: Pt, to: Pt): Unit[] {
  const cells = new Set(area(c, sk, from, to).map(p => key(p.x, p.y)));
  return c.units.filter(o => {
    if (!alive(o)) return false; const ox = o === u ? from.x : o.x, oy = o === u ? from.y : o.y;
    if (!cells.has(key(ox, oy))) return false;
    if (sk.kind === 'attack') { if (o === u) return !!sk.ff && sk.shape === 'cross'; return o.team !== u.team || !!sk.ff; }
    if (sk.id === 'nana') return o.team !== u.team;
    if (sk.target === 'enemy') return o.team !== u.team;
    if (sk.target === 'ally' || sk.target === 'self') return o.team === u.team;
    return false;
  });
}
export function healAmount(c: Ctx, u: Unit, sk: SkillDef): number {
  const s = stats(u, c), w = u.gear.weapon?.id, b = (w && ITEMS[w]?.heals) || 0;
  return Math.round((s.mag * 0.8 + sk.power + b) * s.heal);
}
export function act(c: Ctx, u: Unit, id: string, x: number, y: number) {
  const sk = skillOf(u, id)!, to = { x, y };
  if (sk.mp) { u.mp -= sk.mp; c.ev.push({ e: 'mp', u: u.id, mp: u.mp }); }
  const train = () => { if (id === 'attack' || sk.duo || u.team !== 0) return; const r0 = rank(u, id); u.uses[id] = (u.uses[id] || 0) + 1; if (rank(u, id) > r0) c.ev.push({ e: 'float', u: u.id, text: `${sk.name} is now rank ${rank(u, id)}`, color: '#ffd76a' }); }
  if (x !== u.x || y !== u.y) u.f = dirTo(u, to);
  if (sk.special === 'dash') { const p = dashPath(c, u, u, to)!; if (p.length > 1) { u.x = p[p.length - 1].x; u.y = p[p.length - 1].y; c.ev.push({ e: 'move', u: u.id, path: p, f: u.f }); } }
  if (sk.special === 'blink') { const p = blinkSpot(c, u, to)!; c.ev.push({ e: 'fx', k: 'blink', x: u.x, y: u.y }); u.x = p.x; u.y = p.y; u.f = dirTo(u, to); c.ev.push({ e: 'move', u: u.id, path: [p], f: u.f }); }
  const targets = targetsOf(c, u, sk, u, to), cells = area(c, sk, u, to), chief = sk.kind === 'attack' && targets.find(t => t.boss); if (targets.length || sk.kind === 'terrain') train(); // practising on thin air teaches nothing
  if (sk.special === 'leap') { u.x = x; u.y = y; c.ev.push({ e: 'move', u: u.id, path: [{ x, y }], f: u.f }); }
  if (sk.duo) { const by = duos(c, u).find(d => d.sk.id === id)!.by; if (by.x !== x || by.y !== y) { by.f = dirTo(by, to); c.ev.push({ e: 'face', u: by.id, f: by.f }); } c.ev.push({ e: 'duo', u: u.id, by: by.id, skill: id }); }
  c.ev.push({ e: 'act', u: u.id, skill: id, x, y, name: id === 'attack' || sk.duo ? undefined : sk.name, f: u.f, el: sk.el ?? stats(u).el });
  const melee = (t: Unit) => dist(u, t) === 1;

  if (sk.kind === 'attack') {
    const single = sk.shape === 'single';
    if (single && !targets.length) { breakProp(c, x, y, u); elementOnTile(c, x, y, sk.el ?? stats(u).el, sk); finish(c, u); return; }
    const conduct = conducts(c, sk, targets[0]); let joint = !!sk.duo;
    for (const t of targets) {
      const f = forecast(c, u, t, sk, u); let landed = false; const side = f.side; if (sk.shape === 'fork') c.ev.push({ e: 'fx', k: 'bolt', x: t.x, y: t.y });
      const pin = f.pincer && c.units.find(q => q.id === f.pincer!.by), mel = melee(t);
      for (let i = 0; i < f.hits; i++) {
        landed = strike(c, u, t, sk, f, mel) || landed;
        if (i === 0 && single && alive(t) && alive(u) && f.counter && canCounter(c, t, u, u, side)) {
          t.f = dirTo(t, u); c.ev.push({ e: 'act', u: t.id, skill: 'attack', x: u.x, y: u.y, f: t.f }); strike(c, t, u, skillOf(t, 'attack')!, f.counter, mel);
        }
        if (!alive(t) || !alive(u)) break;
        if (i + 1 < f.hits) c.ev.push({ e: 'act', u: u.id, skill: id, x, y, f: u.f, el: f.el });
      }
      if (pin && alive(pin) && alive(t)) { pin.f = dirTo(pin, t); c.ev.push({ e: 'act', u: pin.id, skill: 'attack', x: t.x, y: t.y, f: pin.f, name: f.pincer!.duet ? 'Duet!' : 'Pincer!' }); if (f.pincer!.duet) { joint = true; c.ev.push({ e: 'fx', k: 'duet', x: t.x, y: t.y }); for (const q of [u, pin]) { q.mp = Math.min(maxMp(q), q.mp + DUET_MP); c.ev.push({ e: 'mp', u: q.id, mp: q.mp }, { e: 'float', u: q.id, text: `+${DUET_MP} mana`, color: '#8fc8ff' }); } } hurt(c, t, f.pincer!.dmg, { src: pin }); harvest(c, pin); c.onHelp?.(f.pincer!.duet ? 'pinz' : 'own', pin, 1); if (c.battle && u.team === 0) { (c.battle as any).pinz = ((c.battle as any).pinz || 0) + 1; if (c.battle.challenge?.id === 'pinza' && (c.battle as any).pinz >= 2) c.battle.challenge.ok = true; } }
      for (const q of [u, t]) if (q.flags?.chill) { q.flags.chill = 0; addStatus(c, q, 'frozen', 1); } // after every blow, or the counterattack itself would thaw it
      if (landed && sk.special === 'steal') { const g = c.rng.int(4, 9) + (side === 'back' ? 10 : 0); c.gold?.(g); c.ev.push({ e: 'float', u: u.id, text: `+${g} gold`, color: '#ffd76a' }); }
      if (landed && alive(t)) {
        const sh = shove(c, u, t, sk); if (sh) push(c, t, sh.dir, sh.n, u, true);
      }
      if (alive(t) && side !== 'front' && alive(u) && t.team !== u.team && landed && !has(t, 'frozen')) { t.f = dirTo(t, u); c.ev.push({ e: 'face', u: t.id, f: t.f }); }
    }
    if (chief) struck(c, u, chief, joint);
    for (const o of conduct) { const f = forecast(c, u, o, sk, u); c.ev.push({ e: 'fx', k: 'bolt', x: o.x, y: o.y }); hurt(c, o, Math.ceil(f.dmg / 2), { src: u, el: 'rayo' }); }
    if (sk.special === 'warmth') for (const t of c.units) if (t.team === u.team && alive(t)) heal(c, t, maxHp(t) / 3, u);
    const el = sk.el ?? stats(u).el;
    for (const p of cells) { elementOnTile(c, p.x, p.y, el, sk); const t = at(c.map, p.x, p.y)!; if (sk.shape !== 'single' && t.o && (t.o === 'crystal' || t.o === 'barrel' || t.o === 'crate')) breakProp(c, p.x, p.y, u); }
  } else {
    if (sk.heal) for (const t of targets) heal(c, t, healAmount(c, u, sk), u);
    if (sk.special === 'cleanse') for (const t of targets) t.st = t.st.filter(s => { const bad = ['burn', 'poison', 'wet', 'frozen', 'slow', 'mark', 'stun', 'root', 'acid', 'taunt'].includes(s.id); if (bad) c.ev.push({ e: 'st', u: t.id, id: s.id, on: false }); return !bad; });
    if (sk.special === 'rewind') for (const t of targets) heal(c, t, (maxHp(t) - t.hp) / 2 * stats(u, c).heal, u);
    if (sk.special === 'again') for (const t of targets) { t.acted = t.moved = false; t.prev = null; c.ev.push({ e: 'float', u: t.id, text: 'Once more!', color: '#f2d98a' }); }
    if (sk.special === 'smoke') for (const p of cells) if (walkable(at(c.map, p.x, p.y))) setTile(c, p.x, p.y, { s: 'smoke', st: 2 }, 'smoke');
    if (sk.special === 'trap') setTile(c, x, y, { o: 'trap' }, 'trap');
    if (sk.special === 'raise') { const t = at(c.map, x, y)!; setTile(c, x, y, { h: Math.min(10, t.h + 2) }, 'raise'); }
    if (sk.special === 'sink') { const t = at(c.map, x, y)!, d = Math.min(3, t.h); setTile(c, x, y, { h: t.h - d }, 'sink'); const o = c.units.find(q => q.x === x && q.y === y && alive(q)); if (o && !o.boss) { c.ev.push({ e: 'push', u: o.id, x, y, fall: d }); if (o.species !== 'aeritho' || o.team === 1) hurt(c, o, rough(c, o, d * 3), { src: u, el: 'fall' }); } }
    if (sk.status) for (const t of targets) addStatus(c, t, sk.status, sk.turns || 1, sk.status === 'taunt' ? num(u) : sk.sp ? sk.sp + (rank(u, id) - 1) * 3 : undefined);
  }
  finish(c, u, sk);
}
export const num = (u: Unit) => { let h = 0; for (const ch of u.id) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h) || 1; };
/** Getting something ready leaves the hands free for something else, once per turn. */
export const readies = (u: Unit, sk?: SkillDef) => !!sk?.quick && u.team === 0 && !u.flags?.prep;
function finish(c: Ctx, u: Unit, sk?: SkillDef) {
  if (readies(u, sk)) { (u.flags ??= {}).prep = 1; u.prev = null; return; }
  u.acted = true; u.moved = true; u.prev = null; harvest(c, u);
}
/** Hands out the extra action that defeating somebody gave to a unit that has already spent its own. */
function harvest(c: Ctx, u: Unit) {
  if (u.flags?.again && alive(u) && u.acted) { u.flags.again = 0; u.acted = false; u.moved = false; c.ev.push({ e: 'float', u: u.id, text: 'Harvest!', color: '#c06cff' }); }
}
export function moveUnit(c: Ctx, u: Unit, x: number, y: number): string | null {
  if (!alive(u) || u.moved || u.acted) return 'Already moved';
  const f = moveRange(c, u); if (!f.has(key(x, y)) || !canStop(c, u, x, y)) return 'They can’t get there';
  const path = pathOf(f, x, y); if (path.length < 2) return null;
  const prev = { x: u.x, y: u.y, f: u.f };
  // traps and mushrooms on the way trigger for whoever crosses them
  let stop = path.length - 1;
  for (let i = 1; i < path.length - 1; i++) { const t = at(c.map, path[i].x, path[i].y)!; if (t.o === 'trap' && u.team === 1 && canStop(c, u, path[i].x, path[i].y)) { stop = i; break; } }
  const p = path.slice(0, stop + 1), e = p[p.length - 1];
  u.f = dirTo(p[p.length - 2], e); u.x = e.x; u.y = e.y; u.moved = true; (u.flags ??= {}).walked = 1;
  c.ev.push({ e: 'move', u: u.id, path: p, f: u.f });
  let fire = false; for (const q of p.slice(1)) if (at(c.map, q.x, q.y)!.s === 'fire') fire = true;
  if (fire) hurt(c, u, burnt(c, 3), { el: 'fuego' });
  const trig = stepOn(c, u) || fire;
  u.prev = trig ? null : prev;
  return null;
}
/** What something from the bag really does in these hands and under this sky. */
export function itemPower(c: Ctx, u: Unit, id: string) {
  const d = ITEMS[id].use!, k = u.passives.includes('alforja') ? 1.5 : 1;
  return { heal: Math.round((d.heal || 0) * k * (cond(c, 'claro') ? 1.5 : 1)), mp: Math.round((d.mp || 0) * k), dmg: Math.round((d.el === 'fuego' ? burnt(c, d.throwDmg || 0) : d.throwDmg || 0) * k) };
}
export function useItem(c: Ctx, u: Unit, id: string, x: number, y: number): string | null {
  const d = ITEMS[id]?.use; if (!d) return 'That can’t be used';
  const t = c.units.find(o => o.x === x && o.y === y), P = itemPower(c, u, id), n = dist(u, { x, y });
  if (d.throwDmg) { if (n > 4 || n < 1 || !los(c.map, u, { x, y })) return 'Out of range'; if (n) u.f = dirTo(u, { x, y }); c.ev.push({ e: 'act', u: u.id, skill: 'item', x, y, f: u.f, el: d.el }); c.ev.push({ e: 'fx', k: 'boom', x, y }); if (t && alive(t)) hurt(c, t, rough(c, t, P.dmg), { src: u, el: d.el }); elementOnTile(c, x, y, d.el); const tl = at(c.map, x, y); if (tl?.o && BREAKABLE[tl.o]) breakProp(c, x, y, u); }
  else {
    if (!t || t.team !== u.team || n > 1) return 'Pick someone next to you';
    if (d.revive) { if (!t.down) return 'Nobody is down there'; revive(c, t, 0.5); }
    else {
      if (t.down) return 'They’re down';
      c.ev.push({ e: 'act', u: u.id, skill: 'item', x, y, f: u.f });
      if (d.cure) for (const s of ['burn', 'poison', 'frozen', 'slow', 'mark', 'stun', 'root', 'acid'] as StatusId[]) dropStatus(c, t, s);
      if (P.heal) heal(c, t, P.heal); if (P.mp) { t.mp = Math.min(maxMp(t), t.mp + P.mp); c.ev.push({ e: 'mp', u: t.id, mp: t.mp }); }
      if (d.status) addStatus(c, t, d.status, d.turns || 1);
    }
  }
  if (!u.passives.includes('alforja')) { u.acted = true; u.moved = true; } u.prev = null; harvest(c, u);
  return null;
}
export function revive(c: Ctx, t: Unit, f: number) { t.down = false; t.hp = Math.max(1, Math.round(maxHp(t) * f)); t.acted = t.moved = true; c.ev.push({ e: 'up', u: t.id, hp: t.hp }); }

/** Start of a team's phase: tiles, statuses and mana. */
/** What burning and poison take every turn. */
export const ache = (c: Ctx, u: Unit, id: string) => (id === 'burn' ? rough(c, u, burnt(c, 3)) : id === 'poison' ? rough(c, u, 2) : 0);
export function startPhase(c: Ctx, team: 0 | 1) {
  for (const u of [...c.units]) {
    if (u.team !== team) continue;
    u.prev = null; if (u.flags) { u.flags.again = 0; u.flags.walked = 0; delete u.flags.off; delete u.flags.prep; delete u.flags.kind; }
    if (!alive(u)) { u.moved = u.acted = true; continue; }
    u.moved = u.acted = false;
    u.st = u.st.filter(s => s.id !== 'used');
    if (has(u, 'burn')) hurt(c, u, ache(c, u, 'burn'), { el: 'fuego' });
    if (alive(u) && has(u, 'poison')) hurt(c, u, ache(c, u, 'poison'), { el: 'poison' });
    if (alive(u) && has(u, 'regen')) heal(c, u, kindly(c, 4));
    const t = at(c.map, u.x, u.y);
    if (alive(u) && t?.s === 'fire') { hurt(c, u, ache(c, u, 'burn'), { el: 'fuego' }); if (alive(u)) addStatus(c, u, 'burn', 1); }
    if (alive(u) && t?.s === 'poison') addStatus(c, u, 'poison', 1);
    if (alive(u) && t?.t === 'water') addStatus(c, u, 'wet', 2);
    if (!alive(u)) continue;
    if (!cond(c, 'seco') || u.boss) { const m = maxMp(u), b = Math.min(m, u.mp + 1 + (u.passives.includes('pulso') ? 2 : 0)); if (b !== u.mp) { u.mp = b; c.ev.push({ e: 'mp', u: u.id, mp: b }); } }
    for (const s of [...u.st]) if (['guard', 'haste', 'bless', 'shield', 'regen'].includes(s.id)) { if (--s.n <= 0) { dropStatus(c, u, s.id); if (s.id === 'root' && c.battle) (u.flags ??= {}).loose = c.battle.turn; } }
    if (has(u, 'frozen') || has(u, 'stun')) { u.moved = u.acted = true; dropStatus(c, u, 'frozen'); dropStatus(c, u, 'stun'); c.ev.push({ e: 'float', u: u.id, text: 'Loses the turn' }); }
  }
  for (const u of c.units) if (u.team === team && alive(u) && stats(u).flags.has('radiant')) for (const a of c.units) if (a.team === team && alive(a) && dist(a, u) <= 2) { heal(c, a, kindly(c, 8)); const s = has(a, 'bless'); if (s) s.n = Math.max(s.n, 2); else addStatus(c, a, 'bless', 2); }
}
export function endPhase(c: Ctx, team: 0 | 1) {
  for (const u of c.units) if (u.team === team) for (const s of [...u.st]) if (['burn', 'poison', 'wet', 'slow', 'mark', 'taunt', 'root', 'acid', 'cheer'].includes(s.id)) { if (--s.n <= 0) { dropStatus(c, u, s.id); if (s.id === 'root' && c.battle) (u.flags ??= {}).loose = c.battle.turn; } }
}
/** Once per round: fire spreads and burns out, smoke clears. */
export function tickSurfaces(c: Ctx) {
  const m = c.map, spread: Pt[] = [];
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const t = at(m, x, y)!; if (!t.s) continue;
    const n = (t.st || 1) - 1;
    if (t.s === 'fire') DIRS.forEach(d => { const q = at(m, x + d.x, y + d.y); if (q && !q.s && q.o && FLAMMABLE.includes(q.o)) spread.push({ x: x + d.x, y: y + d.y }); });
    if (n > 0) { t.st = n; continue; }
    if (t.s === 'fire') {
      if (t.t === 'bridge') { setTile(c, x, y, { t: 'void', br: true, s: undefined, st: undefined }, 'collapse'); const u = c.units.find(q => q.x === x && q.y === y); if (u) dropInto(c, u); }
      else setTile(c, x, y, { s: undefined, st: undefined, o: t.o && FLAMMABLE.includes(t.o) ? undefined : t.o, t: t.o && FLAMMABLE.includes(t.o) ? 'ash' : t.t }, 'burnt');
    } else setTile(c, x, y, { s: undefined, st: undefined }, 'clear');
  }
  for (const p of spread) if (!at(m, p.x, p.y)!.s) setTile(c, p.x, p.y, { s: 'fire', st: 2 }, 'ignite');
}
function dropInto(c: Ctx, u: Unit) {
  // the bridge under a unit collapsed
  if (u.team === 1 && !u.boss) { c.ev.push({ e: 'push', u: u.id, x: u.x, y: u.y, fall: 9, void: true }); u.hp = 0; kill(c, u, null, 'void'); return; }
  const f = nearestFree(c, u); if (f) { u.x = f.x; u.y = f.y; c.ev.push({ e: 'push', u: u.id, x: f.x, y: f.y, fall: 2 }); } hurt(c, u, 5, { el: 'fall' });
}
export function nearestFree(c: Ctx, p: Pt): Pt | null {
  let b: Pt | null = null, bd = 99;
  for (let y = 0; y < c.map.h; y++) for (let x = 0; x < c.map.w; x++) { const d = dist(p, { x, y }); if (d < bd && walkable(at(c.map, x, y)) && !c.units.some(u => u.x === x && u.y === y)) { b = { x, y }; bd = d; } }
  return b;
}
export { CONDS, PROFS, SPECIES };
export type { Slot, Status };
