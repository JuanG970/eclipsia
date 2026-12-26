import { catchers, holder, HOPS } from '../src/shared/content/hot';
import { writeFileSync } from 'node:fs';
import { Session, newCampaign } from '../src/shared/session';
import { plan, sealTiles } from '../src/shared/ai';
import { alive, canStop, duos, forecast, moveRange, targetsOf, validAct, ATTACK } from '../src/shared/combat';
import { at, dist, flood, haven, DIRS, key, walkable } from '../src/shared/grid';
import { PROFS, ITEMS } from '../src/shared/content';
import { beacons } from '../src/shared/content/bosses';
import { Rng } from '../src/shared/rng';
import type { Campaign, Ev, Unit } from '../src/shared/types';
void ATTACK;
import story from '../src/shared/content/story.json';
const COMPS = story.companions.slice(0, 4).map(c => c.id);
export interface BotResult { win: boolean; area: number; battles: { area: number; kind: string; obj: string; turns: number; acts: number; downs: number; hp: number }[]; errors: string[]; ecos: number; /** hours past the end of the road */ deep?: number; lvl: number; steps: number; endings: string[] }
export function playRun(seed: number, o: { solo?: boolean; diff?: number; profs?: string[]; log?: boolean; vows?: string[]; /** the rule of the night */ odd?: string; /** how many of them go without a companion */ none?: number; /** nobody has played before */ first?: boolean; /** after a win, they go on until they can't */ deep?: boolean; /** who starts with the second calling */ alt?: boolean[]; onStep?: (s: Session) => void } = {}): BotResult {
  const r = new Rng(seed), camp: Campaign = newCampaign('BOT' + seed, !!o.solo), errors: string[] = []; let last: Ev[] = [];
  const s = new Session(camp, { emit: e => { last = e; }, save: () => {}, salt: seed }); void last;
  const np = o.solo ? 1 : 2, base = Object.values(PROFS).filter(p => !p.unlock).map(p => p.id);
  camp.diff = o.diff ?? 1; camp.meta.runs = o.first ? 0 : seed; if (!o.first) camp.meta.unlocks.push('callings', ...(seed % 2 ? ['cocina', 'ensenar', 'dudas'] : [])); if (o.vows?.length) camp.vows = o.vows; if (!o.first && seed % 2) camp.meta.past = Array.from({ length: o.solo ? 1 : 2 }, (_, i) => ({ name: 'H' + i, look: { species: 'virelio', skin: 1, hair: 1, hairColor: 1, c1: 1, c2: 1 }, prof: Object.keys(PROFS)[(seed + i * 4) % Object.keys(PROFS).length], area: seed % 3, win: seed % 5 === 0, kit: [Object.values(ITEMS).filter(d => d.set)[seed % 12].id] })); /* they left somebody behind */ if (o.odd) camp.meta.odd = o.odd;
  if (!o.first && seed % 3) camp.meta.said = Object.keys(story.final.last)[seed % 5]; // what they told her the last time
  for (let i = 0; i < np; i++) camp.players[i] = { name: 'P' + i, token: 't' + i, hero: null, comp: null, ready: false, online: true };
  const profs = o.profs || r.shuffle(base), comps = r.shuffle(COMPS);
  const act = (p: number, a: any) => { const e = s.handle(p, a); if (e) errors.push(`${a.a}: ${e}`); return e; };
  for (let i = 0; i < np; i++) { act(i, { a: 'hero', hero: { name: 'H' + i, pronoun: 'el', prof: profs[i], personality: 'valiente', background: 'aldea', alt: !o.first && (o.alt?.[i] ?? r.chance(0.5)), look: { species: r.pick(['aureliano', 'virelio', 'ferrano', 'aeritho', 'nocthar', 'silicario']), skin: 0, hair: 0, hairColor: 0, c1: 0, c2: 0 } } }); act(i, { a: 'comp', comp: i < (o.none || 0) ? 'none' : comps[i] }); }
  for (let i = 0; i < np; i++) act(i, { a: 'ready', v: true });
  const battles: BotResult['battles'] = []; let steps = 0, cur: any = null, acts = 0;
  while ((camp.stage === 'run' || (o.deep && camp.more)) && steps++ < (o.deep ? 20000 : 6000) && errors.length < 20) {
    if (camp.stage === 'end') { for (let i = 0; i < np; i++) act(i, { a: 'stay' }); continue; }
    const run = camp.run!; o.onStep?.(s);
    if (run.pending.length) { const q = run.pending[0], best = q.options.find(z => z.k === 'gear' && ownsSet(s, ITEMS[z.v].set)) || (q.kind === 'camp' ? q.options[run.units.some(u => u.hp < 12) ? 0 : seed % 4 === 1 && q.options[4] ? 4 : 2] : r.pick(q.options)); act(q.player, { a: 'pick', id: q.id, opt: best.id }); continue; }
    if (run.prompt?.duel) { const d = run.prompt.duel; d.taps.forEach((t, i) => { if (t === null && run.prompt?.duel === d) act(i, { a: 'duel', ms: r.int(-1, 600) }); }); continue; }
    if (run.prompt) { const q = run.prompt, op = r.pick(q.options.filter(z => !z.locked && z.id !== 'no')); for (let i = 0; i < np && run.prompt === q; i++) if (!q.votes[i]) act(i, { a: 'vote', id: q.id, opt: op.id }); continue; }
    if (run.battle) {
      const b = run.battle; if (cur !== b) { cur = b; acts = 0; battles.push({ area: run.area, kind: b.kind, obj: b.obj.k, turns: 1, acts: 0, downs: 0, hp: 0 }); }
      const rec = battles[battles.length - 1]; rec.turns = b.turn; if (b.turn > 40) { if (process.env.STALL) writeFileSync(process.env.STALL + seed + '.json', JSON.stringify(camp)); errors.push('battle too long ' + b.obj.k + ' ' + run.units.filter(u => u.team).map(u => u.prof + u.hp)); break; }
      if (relay(s, act)) continue; const u = run.units.find(z => z.team === 0 && alive(z) && !z.acted); if (!u) { if (b.hot && !b.ended.length) { act(holder(s.ctx())!.owner, { a: 'end' }); continue; } errors.push('stuck'); break; } acts++; rec.acts = acts;
      botUnit(s, u, act); rec.downs = Math.max(rec.downs, b.downs); rec.hp = Math.round(100 * run.units.filter(z => z.team === 0).reduce((q, z) => q + z.hp, 0) / run.units.filter(z => z.team === 0).reduce((q, z) => q + z.base.hp, 0)); continue;
    }
    // equip anything that completes sets, spend gold
    equipBest(s, act);
    const box = run.gifts?.find(g => (run.place === 'refuge' ? g.at !== 'refuge' + run.area : run.scene.kind === 'camp' && g.at !== run.area + '/' + run.room)); if (box) { act(box.to, { a: 'unwrap', id: box.id }); continue; }
    if (run.place === 'refuge') { const g = run.shop.shop.find(z => !z.sold && z.price <= run.gold && (ownsSet(s, ITEMS[z.item.id].set) || z.item.id === 'pocion')); if (g) { act(0, { a: 'buy', shop: 'shop', uid: g.item.uid }); continue; } act(0, { a: 'exit', to: 'depart' }); continue; }
    const n = s.node()!; const h = s.hero(0);
    for (const u of run.units) if (u.hp < 12 && u.hp < u.base.hp) { const pot = run.bag.find(i => i.id.startsWith('pocion')); if (pot) act(u.owner, { a: 'bagUse', u: u.id, uid: pot.uid }); }
    const ti = run.scene.map.tiles.findIndex(t => t.o === 'chest' || (t.o === 'fire' && n.kind === 'camp' && !run.flags['camp_' + run.area + '_' + run.room]));
    if (ti >= 0) { const x = ti % run.scene.map.w, y = Math.floor(ti / run.scene.map.w), f = flood(run.scene.map, h, { mov: 99, jump: 3 }); const d = DIRS.find(d => f.has(key(x + d.x, y + d.y)) && walkable(at(run.scene.map, x + d.x, y + d.y))); if (d) { if (h.x !== x + d.x || h.y !== y + d.y) act(0, { a: 'walk', u: h.id, x: x + d.x, y: y + d.y }); if (dist(s.hero(0), { x, y }) <= 2) act(0, { a: 'use', x, y }); else { errors.push('cannot reach chest'); break; } continue; } }
    // explore everything before the boss
    const target = nextRoom(s); if (!target) { errors.push('no next room'); break; } act(0, { a: 'exit', to: target });
  }
  return { win: !!camp.end?.win, area: camp.end?.area ?? camp.run?.area ?? -1, battles, errors, ecos: camp.end?.ecos || 0, deep: camp.end?.deep, lvl: 0, steps, endings: camp.meta.endings };
}
function ownsSet(s: Session, set?: string) { return !!set && s.run.units.some(u => Object.values(u.gear).some(g => ITEMS[g!.id].set === set)); }
function equipBest(s: Session, act: any) {
  for (const it of [...s.run.bag]) { const d = ITEMS[it.id]; if (d.kind === 'use') continue;
    const c = s.run.units.map(u => { const cur = u.gear[d.kind as 'head'], cd = cur && ITEMS[cur.id]; if (d.kind === 'weapon' && (d.stat !== PROFSTAT(u) || (d.might || 0) + (it.up || 0) * 2 <= (cd?.might || 0) + (cur?.up || 0) * 2)) return { u, v: -1 }; const same = d.set ? Object.values(u.gear).filter(g => ITEMS[g!.id].set === d.set).length : 0, cs = cd?.set ? Object.values(u.gear).filter(g => ITEMS[g!.id].set === cd.set).length : 0; return { u, v: same * 3 + 1 - (cur ? cs * 3 + 0.5 : 0) }; }).sort((a, b) => b.v - a.v)[0];
    if (c.v > 0) act(c.u.owner, { a: 'equip', u: c.u.id, uid: it.uid }); }
}
const PROFSTAT = (u: Unit) => (PROFS[u.prof].base.str! >= PROFS[u.prof].base.mag! ? 'str' : 'mag');
function nextRoom(s: Session): string | null {
  const run = s.run; const next = run.scene.exits.find(e => e.to === 'refuge'); if (next) return 'refuge';
  const cur = run.room, seen = new Map<string, string | null>([[cur, null]]), q = [cur]; let boss: string | null = null, tgt: string | null = null;
  while (q.length) { const id = q.shift()!, n = s.node(id)!; if (id !== cur && !n.visited) { if (n.kind === 'boss') boss ??= id; else { tgt = id; break; } continue; } for (const l of n.links) if (!seen.has(l)) { seen.set(l, id); q.push(l); } }
  let t = tgt || boss; if (!t) return null; while (seen.get(t) !== cur) t = seen.get(t)!; return t;
}
/** A present that ticks: once it is about to go off, it goes to whichever enemy has the most company. True when it changed hands. */
export function relay(s: Session, act: any): boolean {
  const c = s.ctx(), h = c.battle?.hot, u = holder(c); if (!h || h.n > 1 || !u || u.team || h.done?.includes(u.id)) return false; const near = (o: Unit) => c.units.filter(q => alive(q) && dist(q, o) <= 1).reduce((n, q) => n + (q.team ? 2 : -1), 0), l = catchers(c, u), foe = l.filter(o => o.team).sort((a, b) => near(b) - near(a))[0];
  const mate = l.find(o => !o.team && !h.done?.includes(o.id) && catchers(c, o).some(q => q.team && near(q) > 0)); if (foe && near(foe) > 0 && !(mate && (h.hops || 0) < HOPS)) return !act(u.owner, { a: 'hand', u: u.id, to: foe.id }); return !!mate && !act(u.owner, { a: 'hand', u: u.id, to: mate.id });
}
export function botUnit(s: Session, u: Unit, act: any) {
  const run = s.run, c = s.ctx(), b = run.battle!, p = u.owner;
  if (b.spots && !u.moved) { // one of each player's on each light
    const l = b.spots.find(q => !run.units.some(z => z.team === 0 && z.x === q.x && z.y === q.y)), other = b.spots.find(q => q !== l), mate = other && run.units.find(z => z.x === other.x && z.y === other.y); if (l && !(mate && mate.owner === u.owner && !s.c.solo) && moveRange(c, u).has(key(l.x, l.y))) { act(p, { a: 'move', u: u.id, x: l.x, y: l.y }); if (!s.c.run?.battle || !alive(u)) return; }
  }
  if (b.hold && !u.moved && b.hold.u !== u.id) { // go and pull them out
    const h = run.units.find(z => z.id === b.hold!.u)!, to = (!b.hold.two || h.owner !== u.owner) && beacons(c, u).filter(q => dist(q, h) === 1).find(q => moveRange(c, u).has(key(q.x, q.y)) && canStop(c, u, q.x, q.y)); if (to) { act(p, { a: 'move', u: u.id, x: to.x, y: to.y }); if (!s.c.run?.battle || !alive(u)) return; }
  }
  if (b.obj.k === 'seals') { const near = DIRS.map(d => ({ x: u.x + d.x, y: u.y + d.y })).find(q => at(run.scene.map, q.x, q.y)?.o === 'seal'); if (near) { act(p, { a: 'interact', u: u.id, ...near }); return; } }
  const dn = !run.vows?.includes('down') && run.units.find(z => z.team === 0 && z.down && (z.flags?.ups || 0) < 3 && dist(z, u) === 1); if (dn) { act(p, { a: 'interact', u: u.id, x: dn.x, y: dn.y }); return; }
  const pot = u.hp < u.base.hp * 0.35 && run.bag.find(i => i.id.startsWith('pocion')); if (pot) { act(p, { a: 'item', u: u.id, uid: pot.uid, x: u.x, y: u.y }); if (u.acted || !run.battle) return; }
  if ((run.spark || 0) >= 100) { // together, as soon as it is worth it
    const m = run.scene.map; let top = { v: b.kind === 'boss' ? 8 : 14, id: '', x: 0, y: 0 };
    for (const { sk } of duos(c, u)) for (let i = 0; i < m.tiles.length; i++) { const x = i % m.w, y = Math.floor(i / m.w); if (validAct(c, u, sk.id, x, y)) continue; const v = targetsOf(c, u, sk, u, { x, y }).reduce((q, t) => { const f = forecast(c, u, t, sk, u); return q + Math.min(t.hp, f.dmg) + (f.lethal ? 5 : 0); }, 0); if (v > top.v) top = { v, id: sk.id, x, y }; }
    if (top.id) { act(p, { a: 'act', u: u.id, skill: top.id, x: top.x, y: top.y }); return; }
  }
  if (b.coming && !u.moved && !run.units.some(z => z.team === 1)) { // nobody left to fight: stand in the way
    const f = moveRange(c, u), l = b.coming.find(q => f.has(key(q.x, q.y)) && !run.units.some(z => z.x === q.x && z.y === q.y)), on = b.coming.some(q => q.x === u.x && q.y === u.y); if (on) { act(p, { a: 'wait', u: u.id, f: u.f }); return; } if (l) { act(p, { a: 'move', u: u.id, x: l.x, y: l.y }); if (!s.c.run?.battle || !alive(u)) return; act(p, { a: 'wait', u: u.id, f: u.f }); return; }
  }
  if (b.obj.k === 'escape' && !u.moved && u.kind === 'hero') { // towards the light, and hit whatever is in reach from there
    const o = b.obj, f = flood(run.scene.map, o, { mov: 999, jump: 3 }), far = (q: { x: number; y: number }) => f.get(key(q.x, q.y))?.cost ?? 99, z = haven(run.scene.map, o), l = [...moveRange(c, u).values()].filter(q => canStop(c, u, q.x, q.y)).sort((q, w) => far(q) - far(w)), in_ = l.filter(q => z.some(w => w.x === q.x && w.y === q.y)), to = in_.length ? in_[Math.min(in_.length - 1, 1)] : l[0]; if (to && (to.x !== u.x || to.y !== u.y)) { act(p, { a: 'move', u: u.id, x: to.x, y: to.y }); if (!s.c.run?.battle || !alive(u) || u.acted) return; }
  }
  const pl = plan(c, u); if (!u.moved && (pl.x !== u.x || pl.y !== u.y)) act(p, { a: 'move', u: u.id, x: pl.x, y: pl.y });
  if (!s.c.run?.battle || !alive(u) || u.acted) return;
  if (pl.skill && !validAct(s.ctx(), u, pl.skill, pl.tx!, pl.ty!)) { act(p, { a: 'act', u: u.id, skill: pl.skill, x: pl.tx!, y: pl.ty! }); return; }
  if (b.obj.k === 'seals') { const near = sealTiles(s.ctx()).find(q => dist(q, u) === 1); if (near) { act(p, { a: 'interact', u: u.id, ...near }); return; } }
  act(p, { a: 'wait', u: u.id, f: u.f });
}
