import { act, alive, area, breakProp, canStop, conducts, Ctx, dropStatus, addStatus, endPhase, forecast, has, healAmount, hurt, inRange, maxHp, moveRange, moveUnit, num, push, setTile, skillOf, startPhase, stats, targetsOf, tickSurfaces, validAct, weapon } from './combat';
import { ENEMIES } from './content';
import { bossTurn, dazedNote, follow, remark } from './content/bosses';
import { bang, count, handBack, HOT, scorch } from './content/hot';
import { fallWorth, harmless, ownTurn, returning } from './content/tricks';
import { at, DIRS, dirTo, dist, flood, key, walkable } from './grid';
import type { Pt, Telegraph, Unit } from './types';

interface Plan { x: number; y: number; skill?: string; tx?: number; ty?: number; score: number }
/** Whoever a jealous guardian has its eye on: the last one that hurt it. */
export const soreOf = (c: Ctx, u: Unit) => (u.flags?.mood === 2 && u.flags.sore ? c.units.find(h => h.team === 0 && alive(h) && h.owner * 2 + (h.kind === 'hero' ? 1 : 2) === u.flags!.sore) : undefined);
/** Scores every reachable tile and every useful action from it. Shared by enemies and by the helper that plays absent heroes. */
export function plan(c: Ctx, u: Unit): Plan {
  // a guardian stands its ground: it only walks when it can't get at anybody from where it is, or when the ground itself hurts
  const heavy = !!u.boss && u.team === 1, floor = at(c.map, u.x, u.y)?.s; if (heavy && !u.moved && floor !== 'fire' && floor !== 'poison') { u.moved = true; const p = plan(c, u); u.moved = false; if (p.skill) return p; }
  const ox = u.x, oy = u.y, foes = c.units.filter(o => o.team !== u.team && alive(o)), pals = c.units.filter(o => o.team === u.team && alive(o));
  const reach = u.moved ? new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, prev: -1 }]]) : moveRange(c, u);
  const tn = has(u, 'taunt'), taunter = tn && foes.find(f => num(f) === tn.p), ai = u.ai || 'hero';
  const df = distField(c, u, foes), w = weapon(u), hurtF = 1 - u.hp / maxHp(u);
  let best: Plan = { x: ox, y: oy, score: -1e9 }; const bold = u.team === 1 || (c.battle?.turn ?? 0) > 8; // enemies never stand there out of fear

  const skills = ['attack', ...u.skills].map(id => skillOf(u, id)!).filter(s => s && u.mp >= s.mp);
  for (const n of reach.values()) {
    if (!canStop(c, u, n.x, n.y)) continue;
    const t = at(c.map, n.x, n.y)!; u.x = n.x; u.y = n.y;
    let base = 0; const near = Math.min(9, ...foes.map(f => dist(f, n)));
    base += t.h * (ai === 'sniper' || ai === 'kite' ? 0.9 : 0.35); if (t.o === 'bush') base += 1.2;
    if (t.s === 'fire') base -= 7; if (t.s === 'poison') base -= 4; if (t.o === 'shroom' && !ENEMIES[u.prof]?.spores && foes.length) base -= 3; if (t.t === 'water') base -= 1.5; if (t.o === 'trap' && u.team === 0) base -= 0;
    if (t.o === 'bloom') base += hurtF * 6;
    if (c.battle?.tele.length) for (const g of c.battle.tele) if (u.team === 0) {
      if (g.on === u.id) { if (g.how === 'near') for (const q of c.units) if (q !== u && alive(q) && dist(q, n) === 1) base += q.team === 0 ? -g.dmg * 1.6 : q.id === g.by ? 0 : g.dmg * 0.8; } // whoever they are after can't get away from them, only choose the company
      else if (g.tiles.some(p => p.x === n.x && p.y === n.y)) base += g.how === 'share' && u.hp > g.dmg ? 3 : -g.dmg * 1.6;
    }
    if (['sniper', 'kite', 'caster', 'healer'].includes(ai) || (u.team === 0 && w.max > 1)) base += Math.min(near, w.max) * 0.8; 
    if (u.team === 0 && hurtF > 0.6) base += near * 0.6;
    if (pals.some(p => p !== u && dist(p, n) === 1)) base += u.team === 0 ? 0.8 : 0.3;
    if (ai === 'tank' && pals.some(p => p !== u && p.ai !== 'tank' && dist(p, n) <= 2 && foes.some(f => dist(f, n) < dist(f, p)))) base += 1.6; // stands between the party and its own
    base -= n.cost * (heavy ? 1.2 : 0.05); // and then no further than it has to
    const idle = base - (df.get(key(n.x, n.y)) ?? 60) * (ai === 'healer' ? 0.4 : 0.9);
    if (idle - 14 > best.score) best = { x: n.x, y: n.y, score: idle - 14 };
    for (const sk of skills) {
      const cand: Pt[] = [];
      if (sk.shape.startsWith('self')) cand.push({ x: n.x, y: n.y });
      else if (sk.shape === 'line') DIRS.forEach(d => cand.push({ x: n.x + d.x, y: n.y + d.y }));
      else if (sk.kind === 'support' && sk.id !== 'nana') pals.forEach(p => cand.push(p === u ? { x: n.x, y: n.y } : p));
      else if (sk.kind === 'terrain') continue;
      else foes.forEach(f => { cand.push(f); if (sk.shape === 'cross') DIRS.forEach(d => cand.push({ x: f.x + d.x, y: f.y + d.y })); });
      for (const p of cand) {
        if (validAct(c, u, sk.id, p.x, p.y)) continue;
        if (taunter && sk.kind === 'attack' && !targetsOf(c, u, sk, u, p).includes(taunter)) continue;
        let v = evalAct(c, u, sk.id, p, ai); if (v < 1 && sk.kind === 'attack' && bold) { const ts = targetsOf(c, u, sk, u, p); if (ts.length && ts.every(t => t.team !== u.team)) v = 1; } if (v <= 0) continue;
        const s = base + v + c.rng.next() * 0.8;
        if (s > best.score) best = { x: n.x, y: n.y, skill: sk.id, tx: p.x, ty: p.y, score: s };
      }
    }
  }
  u.x = ox; u.y = oy; return best;
}
function evalAct(c: Ctx, u: Unit, id: string, p: Pt, ai: string): number {
  const sk = skillOf(u, id)!, ts = targetsOf(c, u, sk, u, p); if (!ts.length) return 0;
  let v = 0;
  if (sk.kind === 'attack') {
    for (const t of ts) {
      const f = forecast(c, u, t, sk, u), sg = t.team === u.team ? -1.6 : 1, ex = Math.min(t.hp + 2, f.dmg * f.hits * (1 + f.crit / 100) + (f.shove || 0)) * f.hit / 100;
      let s = ex + (f.lethal ? 14 * f.hit / 100 : 0) + (1 - t.hp / maxHp(t)) * 3 - (f.thorns ? Math.min(f.thorns, u.hp) * 0.6 : 0);
      if (f.lethal) s += fallWorth(c, u, t);
      if (f.pincer) s += f.pincer.dmg; if (f.pass) s += 3; if (f.push === 'Falls into the void') s += t.team === 1 ? 25 : 6; else if (f.push?.startsWith('Falls')) s += 6;
      if (sk.status && !has(t, sk.status)) s += { root: 2, slow: 2, burn: 3, poison: 3, acid: 2.5, mark: 1.5, stun: 7 }[sk.status as string] ?? 1;
      if (u.team === 0 && t.boss && c.battle?.hush !== undefined && !f.lethal) s -= 40; // not now
      if (u.boss && t === soreOf(c, u)) s += 9;
      if (ai === 'assassin') s += (t.kind === 'hero' ? 1 : 0) + (stats(t, c).def < 5 ? 3 : 0) + (f.side === 'back' ? 4 : 0);
      if (ai === 'flank') s += f.side === 'back' ? 4 : f.side === 'side' ? 1.5 : 0; // packs come round the back
      if (ai === 'caster' && weapon(t).aspect === 'arcano') s += 1.5;
      if (f.counter) s -= Math.min(u.hp, f.counter.dmg * f.counter.hits * f.counter.hit / 100) * (u.team === 0 ? 0.7 : 0.35) + (f.counter.lethal ? (u.team === 0 ? 10 : 2) : 0);
      v += s * sg;
    }
    for (const o of conducts(c, sk, ts[0])) v += Math.min(o.hp, forecast(c, u, o, sk, u).dmg / 2) * (o.team === u.team ? -1.6 : 1);
    v += 6 - sk.mp * 0.35;
  } else {
    if (sk.heal || sk.special === 'rewind') { const a = sk.heal ? healAmount(c, u, sk) : 8; for (const t of ts) { const miss = maxHp(t) - t.hp; if (miss >= Math.min(6, maxHp(t) * 0.3)) v += Math.min(a, miss) * (t.hp / maxHp(t) < 0.45 ? 1.8 : 1) + (ai === 'healer' ? 4 : 0); } }
    if (sk.special === 'again') { for (const t of ts) v += t.hp / maxHp(t) > 0.4 ? 14 : 0; }
    if (sk.special === 'cleanse') for (const t of ts) { const n = t.st.filter(s => ['burn', 'poison', 'slow', 'acid', 'root'].includes(s.id)).length; if (n) v += n * 2.5 + 2; }
    if (sk.status && !sk.heal && c.units.some(o => o.team !== u.team && alive(o) && dist(o, u) < 6)) for (const t of ts) if (!has(t, sk.status)) v += { bless: 2.6, guard: 2, shield: 4, haste: 1.5, taunt: 2.5, frozen: 6 }[sk.status as string] ?? 1;
    v -= sk.mp * 0.3;
  }
  return v;
}
/** How far everything is from whoever they are after. Only when there is no way round does it look past a step that is too high. */
function distField(c: Ctx, u: Unit, foes: Unit[], over = 0): Map<number, number> {
  const r = new Map<number, number>(), j = stats(u, c).jump + over;
  const goals: Pt[] = u.team === 0 && c.battle?.obj.k === 'seals' && u.id.length ? sealTiles(c) : foes;
  for (const g of goals.length ? goals : foes) for (const n of flood(c.map, g, { mov: 40, jump: j }).values()) { const k = key(n.x, n.y); if ((r.get(k) ?? 99) > n.cost) r.set(k, n.cost); }
  return over || r.has(key(u.x, u.y)) ? r : distField(c, u, foes, 1);
}
export const sealTiles = (c: Ctx): Pt[] => { const o: Pt[] = []; c.map.tiles.forEach((t, i) => { if (t.o === 'seal') o.push({ x: i % c.map.w, y: Math.floor(i / c.map.w) }); }); return o; };

/** Every tile an enemy could hurt on its next turn, with whatever skill it can pay for. */
export function threat(c: Ctx, e: Unit): Map<number, Pt> {
  const out = new Map<number, Pt>(); if (!alive(e) || has(e, 'stun') || has(e, 'frozen') || harmless(e)) return out;
  const ox = e.x, oy = e.y, sks = ['attack', ...e.skills].map(id => skillOf(e, id)!).filter(s => s?.kind === 'attack' && e.mp + 1 >= s.mp), W = c.map.w, H = c.map.h;
  for (const n of moveRange(c, e).values()) {
    if (!canStop(c, e, n.x, n.y)) continue; e.x = n.x; e.y = n.y;
    for (const sk of sks) {
      const R = sk.shape.startsWith('self') ? 0 : sk.shape === 'line' ? 1 : (sk.id === 'attack' ? weapon(e).max : sk.max) + 2;
      for (let y = Math.max(0, n.y - R); y <= Math.min(H - 1, n.y + R); y++) for (let x = Math.max(0, n.x - R); x <= Math.min(W - 1, n.x + R); x++) {
        const p = { x, y }, one = sk.shape === 'single' || sk.shape === 'fork'; if (dist(n, p) > R || (one && (out.has(key(x, y)) || at(c.map, x, y)!.t === 'void'))) continue;
        if (one ? !someone(c, e, sk, n, p) : !inRange(c, e, sk, n, p)) continue;
        for (const q of area(c, sk, n, p)) if (at(c.map, q.x, q.y)!.t !== 'void') out.set(key(q.x, q.y), q);
      }
    }
  }
  e.x = ox; e.y = oy; return out;
}
/** Would it reach somebody standing there? Jumping behind a person needs that person, so those are asked as if there were one. */
function someone(c: Ctx, e: Unit, sk: ReturnType<typeof skillOf> & {}, n: Pt, p: Pt): boolean {
  if (sk.special !== 'blink') return inRange(c, e, sk, n, p); const d = dist(n, p); return d >= sk.min && d <= sk.max;
}
/** What an enemy could do to each of the others on its next turn: its best blow at every one it can reach. */
export function dread(c: Ctx, e: Unit): { u: Unit; dmg: number; hits: number; hit: number; name: string }[] {
  const out = new Map<Unit, { u: Unit; dmg: number; hits: number; hit: number; name: string }>(), ox = e.x, oy = e.y, of = e.f, mp = e.mp; if (!alive(e) || has(e, 'stun') || has(e, 'frozen') || harmless(e)) return []; e.mp = mp + 1;
  const foes = c.units.filter(u => u.team !== e.team && alive(u)), sks = ['attack', ...e.skills].map(id => skillOf(e, id)!).filter(s => s?.kind === 'attack' && e.mp >= s.mp);
  for (const n of moveRange(c, e).values()) {
    if (!canStop(c, e, n.x, n.y)) continue; e.x = n.x; e.y = n.y;
    for (const sk of sks) for (const p of sk.shape.startsWith('self') ? [{ x: n.x, y: n.y }] : sk.shape === 'line' ? DIRS.map(d => ({ x: n.x + d.x, y: n.y + d.y })) : sk.shape === 'cross' ? foes.flatMap(f => [f, ...DIRS.map(d => ({ x: f.x + d.x, y: f.y + d.y }))]) : foes) {
      if (!inRange(c, e, sk, n, p)) continue;
      for (const u of targetsOf(c, e, sk, n, p)) { if (u.team === e.team) continue; const f = forecast(c, e, u, sk, n), v = f.dmg * f.hits + (f.shove || 0), o = out.get(u); if (!o || v * f.hit > o.dmg * o.hits * o.hit) out.set(u, { u, dmg: f.dmg, hits: f.hits, hit: f.hit, name: sk.id === 'attack' ? '' : sk.name }); }
    }
  }
  e.x = ox; e.y = oy; e.f = of; e.mp = mp; return [...out.values()].sort((a, b) => b.dmg * b.hits * b.hit - a.dmg * a.hits * a.hit);
}

/** Runs the plan for one unit, returns when it is done. */
export function runUnit(c: Ctx, u: Unit) {
  if (!alive(u) || (u.moved && u.acted)) return;
  const p = plan(c, u);
  if ((p.x !== u.x || p.y !== u.y) && !u.moved) { moveUnit(c, u, p.x, p.y); if (!alive(u)) return; }
  if (!u.acted && p.skill && !validAct(c, u, p.skill, p.tx!, p.ty!)) act(c, u, p.skill, p.tx!, p.ty!);
  else if (!u.acted) {
    // the plan fell through (a trap, a shove): attack whatever is at hand
    u.moved = true; const q = plan(c, u); if (q.skill && !validAct(c, u, q.skill, q.tx!, q.ty!)) act(c, u, q.skill, q.tx!, q.ty!);
    else { const foe = c.units.filter(o => o.team !== u.team && alive(o)).sort((a, b) => dist(a, u) - dist(b, u))[0]; if (foe) { u.f = dirTo(u, foe); c.ev.push({ e: 'face', u: u.id, f: u.f }); } }
  }
  u.moved = u.acted = true;
}
export function enemyPhase(c: Ctx, over: () => boolean) {
  const b = c.battle!;
  count(c); resolveTelegraphs(c); if (over()) return;
  startPhase(c, 1); if (over()) return; returning(c);
  for (const u of c.units.filter(o => o.team === 1).sort((a, z) => (a.boss ? 1 : 0) - (z.boss ? 1 : 0))) {
    if (!alive(u) || !c.units.includes(u)) continue;
    if (u.flags?.idle) { const heroes = c.units.filter(o => o.team === 0 && alive(o)); if (b.turn < 3 && !heroes.some(h => dist(h, u) <= stats(u, c).mov + weapon(u).max)) { u.moved = u.acted = true; continue; } u.flags.idle = 0; }
    if (u.flags?.late) { u.flags.late = 0; u.moved = u.acted = true; continue; }
    if (u.flags?.dazed) { u.flags.dazed = 0; u.moved = u.acted = true; c.ev.push({ e: 'float', u: u.id, text: dazedNote(u), color: '#ffe08a' }); continue; }
    if (u.flags?.asleep) { u.moved = u.acted = true; continue; }
    if (u.boss) bossTurn(c, u); if (handBack(c, u) || ownTurn(c, u)) { if (over()) return; continue; }
    const seen = c.ev.length; runUnit(c, u); if (over()) return; if (u.boss) follow(c);
    if (alive(u)) unstick(c, u, c.ev.slice(seen).some(e => e.e === 'act'));
    if (u.boss && b.turn % 2 === 0 && u.phase2 && alive(u)) { u.acted = false; u.moved = true; /* the second blow comes from where it stands */ if (!plan(c, u).skill) { u.acted = true; continue; } c.ev.push({ e: 'float', u: u.id, text: 'Again!', color: '#ffc08a' }); runUnit(c, u); if (over()) return; }
  }
  endPhase(c, 1);
}
/** Burnt bridges and raised ground can cut an enemy off. After three turns of that it leaps back in, so no fight can stall. */
export function unstick(c: Ctx, u: Unit, acted: boolean) {
  const us = c.units.filter(o => o.team === 0 && alive(o)), f = (u.flags ??= {}); if (!us.length || !stats(u, c).mov) return;
  const ground = us.map(o => flood(c.map, o, { mov: 999, jump: stats(o, c).jump })), met = ground.some(g => DIRS.some(d => g.has(key(u.x + d.x, u.y + d.y))));
  if (acted && met) { f.lost = 0; return; } f.lost = (f.lost || 0) + 1; if (f.lost < 3) return;
  const spot = ground.flatMap(g => [...g.values()]).filter(n => canStop(c, u, n.x, n.y) && at(c.map, n.x, n.y)!.t !== 'water' && !at(c.map, n.x, n.y)!.s && us.every(o => dist(o, n) > 1)).sort((a, b) => dist(a, u) + a.cost - dist(b, u) - b.cost)[0]; if (!spot) return;
  f.lost = 0; u.x = spot.x; u.y = spot.y; c.ev.push({ e: 'move', u: u.id, path: [{ x: u.x, y: u.y }], f: u.f });
}
/** What a marked tile does to somebody who is still standing on it, before any shield. */
export function blow(c: Ctx, t: Telegraph, u: Unit) { if (t.by === HOT) return scorch(t, u, c.battle?.hot); const s = stats(u, c), raw = t.dmg * (1 + 0.1 * Math.max(0, c.battle!.turn - 7)); return Math.round(Math.max(3, raw * 0.4, raw - Math.floor((t.el ? s.res : s.def) / 2))); }
function resolveTelegraphs(c: Ctx) {
  const b = c.battle!, l = b.tele; if (!l.length) return; b.tele = []; c.ev.push({ e: 'tele', list: [] });
  for (const t of l) {
    if (t.by === HOT) { bang(c, t); continue; } const by = c.units.find(u => u.id === t.by); if (!by) continue;
    c.ev.push({ e: 'banner', text: t.name, kind: 'small' }); for (const p of t.tiles) c.ev.push({ e: 'fx', k: 'tele:' + (t.el || ''), x: p.x, y: p.y }); c.ev.push({ e: 'shake', n: 6 });
    const set = new Set(t.tiles.map(p => key(p.x, p.y)));
    for (const u of [...c.units]) if ((u.team === 0 || (t.all && u !== by)) && alive(u) && set.has(key(u.x, u.y))) { hurt(c, u, blow(c, t, u), { src: by, el: t.el }); if (t.push && alive(u)) push(c, u, dirTo(by, u), t.push, by); if (t.st) addStatus(c, u, t.st, 2); }
    for (const p of t.tiles) if (at(c.map, p.x, p.y)?.o === 'crystal' && t.el) breakProp(c, p.x, p.y, by); remark(c, t, by);
  }
}
export const spawnNear = (c: Ctx, p: Pt, r = 5): Pt | null => { const f: Pt[] = []; for (let y = 0; y < c.map.h; y++) for (let x = 0; x < c.map.w; x++) { const t = at(c.map, x, y)!; if (dist(p, { x, y }) <= r && dist(p, { x, y }) > 1 && walkable(t) && !t.o && t.t !== 'water' && !c.units.some(u => u.x === x && u.y === y) && !c.battle?.spots?.some(q => q.x === x && q.y === y) /* a light has to stay free for them */) f.push({ x, y }); } return f.length ? c.rng.pick(f) : null; };
let spawner: ((id: string, lvl: number, p: Pt) => Unit) | null = null;
export const setSpawner = (f: typeof spawner) => { spawner = f; };
export function spawn(c: Ctx, id: string, lvl: number, p: Pt, fix?: (u: Unit) => void) { const u = spawner!(id, lvl, p); u.moved = u.acted = true; fix?.(u); c.units.push(u); c.ev.push({ e: 'spawn', unit: JSON.parse(JSON.stringify(u)) }); return u; }
export { ENEMIES, tickSurfaces, dropStatus, area, inRange };
