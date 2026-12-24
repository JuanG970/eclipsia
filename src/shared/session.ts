import { enemyPhase, setSpawner, spawn, tickSurfaces } from './ai';
import { act, alive, breakProp, Ctx, heal, maxHp, maxMp, moveUnit, nearestFree, rank, revive, setCounts, setTile, startPhase, stats, endPhase, stepOn, useItem, validAct } from './combat';
import { BACKGROUNDS, CHALLENGES, CONDS, ENEMIES, gender, ITEMS, PERSONALITIES, PROFS, REACTIONS, SETS, SKILLS, SPECIES, TRAITS } from './content';
import events from './content/events.json';
import { BOSS_IDS, bossGuards, prepareBoss } from './content/bosses';
import story from './content/story.json';
import unlocks from './content/unlocks.json';
import { at, BREAKABLE, dirTo, DIRS, dist, flood, key, pathOf, walkable } from './grid';
import { buildRoom, enemySpots, genFloor, refugeScene } from './mapgen';
import { hashStr, Rng } from './rng';
import type { Action, Battle, Campaign, EndInfo, Ev, HeroDef, Item, Npc, Pending, PlayerSlot, Prompt, Pt, Run, Scene, Slot, Stat, Stats, Unit } from './types';

export const SAVE_VERSION = 1;
export const UNLOCKS: Record<string, { id: string; name: string; desc: string; cost: number; prof?: string }> = Object.fromEntries((unlocks as any[]).map(u => [u.id, u]));
export const MAX_ACTIVE = 4;
const AREA_LVL = [0, 9, 18];
const COMPS = Object.fromEntries((story.companions as any[]).map(c => [c.id, c]));
const EVENTS = Object.fromEntries((events as any[]).map(e => [e.id, e]));
export const newCampaign = (code: string, solo: boolean): Campaign => ({ v: SAVE_VERSION, code, created: Date.now(), updated: Date.now(), solo, players: solo ? [null] : [null, null], diff: 1, meta: { ecos: 0, unlocks: [], runs: 0, wins: 0, endings: [] }, stage: 'lobby', run: null, end: null, chat: [], rev: 0 });
const ENEMY_BASE = [1, 5, 10];
export function makeEnemy(id: string, lvl: number, p: Pt, uid: string, diff = 1, elite = false): Unit {
  const d = ENEMIES[id], x = Math.max(0, lvl - ENEMY_BASE[d.area]), s: Stats = { ...d.stats };
  const g = d.boss ? 0 : x;
  s.hp = Math.round((s.hp + g * 3.2) * [0.8, 1, 1.18][diff] * (elite ? 1.7 : 1)); s.str += Math.floor(g * 0.95); s.mag += Math.floor(g * 0.95); s.def += Math.floor(g * 0.6); s.res += Math.floor(g * 0.6); s.spd += Math.floor(g * 0.5); s.skl += Math.floor(g * 0.3);
  if (diff === 0) { s.str -= 2; s.mag -= 2; } if (diff === 2) { s.str += 1; s.mag += 1; s.spd += 1; } if (elite) { s.str += 2; s.mag += 2; s.def += 2; s.res += 1; }
  return { id: uid, name: elite ? 'Veteran ' + d.name[0].toLowerCase() + d.name.slice(1) : d.name, team: 1, owner: -1, kind: 'enemy', prof: id, species: '', aspect: d.aspect, sprite: d.sprite, lvl, xp: 0, base: s, hp: s.hp, mp: s.mp, x: p.x, y: p.y, f: 2, gear: {}, skills: d.skills, known: [], uses: {}, passives: [], knownReactions: [], st: [], moved: false, acted: false, down: false, ai: d.ai, boss: d.boss, elite, flags: {} };
}

export interface Hooks { emit(ev: Ev[], to?: number): void; save(): void; /** fixed in tests; the clock otherwise */ salt?: number }
export class Session {
  ev: Ev[] = [];
  constructor(public c: Campaign, private hooks: Hooks) {}
  get run(): Run { return this.c.run!; }
  private rng = new Rng(1);
  ctx(): Ctx {
    const r = this.run;
    return { map: r.scene.map, units: r.units, battle: r.battle, rng: this.rng, ev: this.ev, gold: n => { r.gold += n; }, loot: (_k, u) => { const g = this.rng.int(5, 12); r.gold += g; this.ev.push({ e: 'float', u: u.id, text: `+${g} gold`, color: '#ffd76a' }); }, onHurt: (u, n) => { if (u.team === 1) { r.stats.dmg += n; r.stats.best = Math.max(r.stats.best || 0, n); } }, onKill: (_by, d) => { if (d.team === 1) r.stats.kills++; } };
  }
  online(p: number) { return !!this.c.players[p]?.online; }
  /** An absent player's units may be led by whoever is still here. */
  controls(p: number, u: Unit) { return u.team === 0 && (u.owner === p || this.c.solo || !this.online(u.owner)); }
  hero(p: number) { return this.run.units.find(u => u.kind === 'hero' && u.owner === p)!; }
  uid(pre: string) { return pre + (++this.run.uid).toString(36); }

  /** Entry point for every player action. Returns an error message, or null. */
  handle(p: number, a: Action): string | null {
    const slot = this.c.players[p]; if (!slot) return 'You’re not in this room';
    this.ev = []; if (this.c.run) this.rng = new Rng(this.run.rng);
    let err: string | null = null;
    const before = this.c.run ? this.c.run.battle : null;
    try {
      const uid = (a as any).u; const u: Unit | undefined = typeof uid === 'string' && this.c.run ? this.run.units.find(z => z.id === uid) : undefined;
      setSpawner((id, l, q) => makeEnemy(id, l, q, this.uid('e'), this.run.diff));
      err = this.dispatch(p, slot, a, u);
    } catch (e) { console.error('action failed', a, e); err = 'Something went wrong with that action'; }
    if (this.c.run) this.run.rng = this.rng.s;
    if (err && !this.ev.length) return err;
    this.c.rev++; this.c.updated = Date.now();
    this.hooks.emit(this.ev);
    void before; this.hooks.save();
    return err;
  }
  private dispatch(p: number, s: PlayerSlot, a: Action, u?: Unit): string | null {
    const c = this.c;
    switch (a.a) {
      case 'chat': { const t = String(a.text || '').slice(0, 200).trim(); if (!t) return 'Empty'; c.chat.push({ p, text: t }); c.chat = c.chat.slice(-60); if (c.run) { const h = this.hero(p); if (h) this.ev.push({ e: 'say', u: h.id, text: t }); } return null; }
      case 'rest': s.resting = !!a.v; return null;
      case 'emote': if (c.run) { const h = this.hero(p); if (h) this.ev.push({ e: 'emote', u: h.id, k: String(a.k).slice(0, 12) }); } return null;
      case 'ping': this.ev.push({ e: 'ping', x: a.x | 0, y: a.y | 0, p }); return null;
    }
    if (c.stage === 'lobby') return this.lobby(p, s, a);
    if (c.stage === 'end') { if (a.a === 'again') { c.stage = 'lobby'; c.end = null; c.run = null; c.players.forEach(q => q && (q.ready = false)); return null; } if (a.a === 'unlock') return this.unlock(a.id); return 'This run is over'; }
    if (!c.run) return 'There’s no run in progress';
    if (a.a === 'abandon') { this.finish(false); return null; }
    if (a.a === 'vote') return this.vote(p, a.id, a.opt);
    if (a.a === 'pick') return this.pick(p, a.id, a.opt);
    if (a.a === 'loadout') return this.loadout(p, a, u);
    if (this.run.battle) return this.battleAct(p, a, u);
    return this.exploreAct(p, a, u);
  }
  // ───────── lobby ─────────
  private unlock(id: string) { const d = UNLOCKS[id], m = this.c.meta; if (!d || m.unlocks.includes(id)) return 'Not available'; if (m.ecos < d.cost) return 'Not enough echoes'; m.ecos -= d.cost; m.unlocks.push(id); this.ev.push({ e: 'toast', text: `Unlocked: ${d.name}` }); return null; }
  private lobby(p: number, s: PlayerSlot, a: Action): string | null {
    const c = this.c;
    if (a.a === 'unlock') return this.unlock(a.id);
    if (a.a === 'diff') { c.diff = Math.max(0, Math.min(2, a.v | 0)); return null; }
    if (a.a === 'hero') {
      const h = a.hero, d = PROFS[h?.prof]; if (!d || !SPECIES[h.look?.species] || !PERSONALITIES[h.personality] || !BACKGROUNDS[h.background]) return 'Your character isn’t finished';
      if (d.unlock && !c.meta.unlocks.includes(d.id)) return 'That profession is still locked';
      const n = String(h.name || '').trim().slice(0, 16); if (!n) return 'A name is missing';
      const k = (v: number, m: number) => Math.max(0, Math.min(m, v | 0));
      s.hero = { name: n, pronoun: (['el', 'ella', 'elle'] as const).includes(h.pronoun) ? h.pronoun : 'el', prof: h.prof, personality: h.personality, background: h.background, look: { species: h.look.species, skin: k(h.look.skin, 7), hair: k(h.look.hair, 7), hairColor: k(h.look.hairColor, 9), c1: k(h.look.c1, 9), c2: k(h.look.c2, 9) } };
      s.ready = false; return null;
    }
    if (a.a === 'comp') { if (!COMPS[a.comp]) return 'That doesn’t exist'; const free = (id: string) => !c.players.some((q, i) => i !== p && q?.comp === id), id = free(a.comp) ? a.comp : a.any ? Object.keys(COMPS).find(free) : null; if (!id) return 'They’re already going with the other player'; s.comp = id; s.ready = false; return null; }
    if (a.a === 'ready') {
      if (a.v && (!s.hero || !s.comp)) return 'Create your character and pick a companion first'; s.ready = !!a.v;
      if (c.players.every(q => q && q.ready && q.hero && q.comp)) this.startRun();
      return null;
    }
    return 'The run hasn’t started yet';
  }
  private heroUnit(h: { name: string; prof: string; look: any; pronoun: any; personality?: string }, owner: number, kind: 'hero' | 'comp', comp?: string): Unit {
    const d = PROFS[h.prof], base = { ...d.base } as Stats, sp = SPECIES[h.look.species];
    for (const [k, v] of Object.entries(sp.mods)) (base as any)[k] += v;
    const pm: Record<string, Stat> = { valiente: 'str', prudente: 'def', compasivo: 'res', ambicioso: 'skl', curioso: 'mag' }; if (h.personality) base[pm[h.personality]]++;
    const u: Unit = { id: this.uid(kind === 'hero' ? 'h' : 'c'), name: h.name, team: 0, owner, kind, prof: h.prof, species: h.look.species, aspect: d.aspect, look: h.look, pronoun: h.pronoun, personality: h.personality, comp, lvl: 1, xp: 0, base, hp: 1, mp: 1, x: 0, y: 0, f: 0, gear: { weapon: { uid: this.uid('i'), id: d.weapon } }, skills: [...d.start], known: [...d.start], uses: {}, passives: [], knownReactions: [], st: [], moved: false, acted: false, down: false, trust: 0, flags: {} };
    u.hp = maxHp(u); u.mp = maxMp(u); return u;
  }
  private startRun() {
    const c = this.c, seed = (hashStr(c.code) ^ (c.meta.runs * 7349 + 11) ^ (this.hooks.salt ?? Date.now() & 0xffffff)) >>> 0; c.meta.runs++;
    this.rng = new Rng(seed);
    c.run = { n: c.meta.runs, seed, rng: this.rng.s, area: 0, place: 'refuge', diff: c.diff, solo: c.solo, gold: 40, bag: [], flags: {}, units: [], floor: null, room: 'refuge', scene: refugeScene(0), battle: null, prompt: null, pending: [], journal: [], shop: {}, seenEvents: [], stats: { kills: 0, dmg: 0, best: 0, turns: 0, rooms: 0, time: Date.now() }, uid: 0, talk: {} };
    const r = c.run, un = c.meta.unlocks; c.stage = 'run';
    c.players.forEach((s, i) => { if (!s) return; s.ready = false; const h = s.hero!; r.units.push(this.heroUnit(h, i, 'hero')); if (h.background === 'aldea') this.give('pocion', 2); if (h.background === 'caravana') r.gold += 40; if (h.background === 'templo') this.give('pluma'); if (h.background === 'feria') { this.give('petardo', 2); this.give('galleta'); } });
    c.players.forEach((s, i) => { if (!s) return; const d = COMPS[s.comp!]; r.units.push(this.heroUnit({ ...d }, i, 'comp', d.id)); });
    if (c.solo) { const o = this.rng.pick(Object.keys(COMPS).filter(k => k !== c.players[0]!.comp)); r.units.push(this.heroUnit({ ...COMPS[o] }, 0, 'comp', o)); }
    this.give('pocion', 2); if (un.includes('bolsa')) r.gold += 50; if (un.includes('botiquin')) { this.give('pocion', 2); this.give('pluma'); }
    r.flags.fav = this.rng.int(0, 1023);
    this.enterRefuge(0);
    c.players.forEach((s, i) => { if (s) { this.relic(i, story.texts.gift); if (un.includes('herencia')) this.relic(i, story.texts.trunk); } });
    this.ev.push({ e: 'cine', lines: story.intro as any });
    r.journal.push(story.texts.start);
  }
  // ───────── items ─────────
  give(id: string, n = 1) { for (let i = 0; i < n; i++) this.run.bag.push({ uid: this.uid('i'), id }); }
  private ownedSets(p?: number): Record<string, number> { const o: Record<string, number> = {}; const r = this.run; const add = (i?: Item) => { const s = i && ITEMS[i.id].set; if (s) o[s] = (o[s] || 0) + 1; }; r.units.forEach(u => { if (p === undefined || u.owner === p) Object.values(u.gear).forEach(add); }); r.bag.forEach(add); return o; }
  /** Gear is biased toward sets the party has already started, so combinations actually happen. */
  rollGear(p?: number, not: string[] = []): string {
    const own = this.ownedSets(p), sets = Object.keys(SETS), fav = this.run.flags.fav || 0, have = new Set([...this.run.bag.map(i => i.id), ...this.run.units.flatMap(u => Object.values(u.gear).map(g => g!.id))]);
    const pool = Object.values(ITEMS).filter(d => d.kind !== 'use' && d.tier === 1 && !not.includes(d.id)).map(d => ({ v: d.id, w: d.set ? (1 + (own[d.set] ? 3.5 : 0)) * ((fav >> sets.indexOf(d.set)) & 1 ? 1.7 : 1) * (have.has(d.id) ? 0.15 : 1) : 0.7 * (have.has(d.id) ? 0.1 : 1) }));
    return this.rng.weighted(pool);
  }
  relic(p: number, title: string) {
    const ids: string[] = []; while (ids.length < 3) ids.push(this.rollGear(p, ids));
    const h = this.hero(p); this.run.pending.push({ id: this.uid('p'), player: p, unit: h.id, kind: 'relic', title, options: ids.map(id => ({ id, k: 'gear', v: id, name: ITEMS[id].name, desc: ITEMS[id].desc, icon: ITEMS[id].icon })) });
  }
  private clampUnit(u: Unit) { u.hp = Math.min(u.hp, maxHp(u)); u.mp = Math.min(u.mp, maxMp(u)); }
  // ───────── places ─────────
  private place(sc: Scene) {
    const r = this.run; r.units = r.units.filter(u => u.team === 0);
    r.units.forEach((u, i) => { const p = sc.starts[i % sc.starts.length]; u.x = p.x; u.y = p.y; u.st = []; u.moved = u.acted = false; u.prev = null; u.flags = { ...(u.flags || {}), ultima: 0, desf: 0, esq: -1, again: 0 }; });
    r.units.forEach(u => { const o = sc.exits[0]; if (o) u.f = dirTo(u, sc.map ? { x: Math.floor(sc.map.w / 2), y: Math.floor(sc.map.h / 2) } : o); });
  }
  enterRefuge(i: number) {
    const r = this.run; r.area = i; r.place = 'refuge'; r.floor = null; r.room = 'refuge' + i; r.battle = null; r.prompt = null; r.scene = refugeScene(i);
    const ref = (story.refuges as any[])[i]; const npcs: Npc[] = ref.npcs.map((n: any) => ({ ...n }));
    for (const [f, n] of Object.entries(ref.extra || {})) if (r.flags[f]) npcs.push({ ...(n as any) });
    r.scene.npcs = npcs.map(n => ({ id: n.id, name: n.name, x: n.x, y: n.y, f: n.f, look: n.look, prof: n.prof, sprite: n.sprite, role: n.role }));
    r.units = r.units.filter(u => u.team === 0); r.units.forEach(u => { u.down = false; u.hp = maxHp(u); u.mp = maxMp(u); });
    this.place(r.scene); r.shop = {};
    const goods: string[] = ['pocion', 'pocion', 'eter', 'antidoto', 'pluma', 'galleta', 'petardo']; if (i) goods.push('pocion_g', 'pocion_g', 'petardo');
    const gear: string[] = []; for (let k = 0; k < 4; k++) gear.push(this.rollGear(undefined, gear)); if (i === 0) gear.push(...this.rng.shuffle(['gorro', 'casco', 'cuero', 'tunica', 'anillo', 'pendiente', 'bufanda']).slice(0, 4));
    r.shop.shop = [...gear, ...goods].map(id => ({ item: { uid: this.uid('i'), id }, price: Math.round(ITEMS[id].price) })) as any;
    this.ev.push({ e: 'scene' }); this.ev.push({ e: 'banner', text: r.scene.name, sub: 'A safe place. Time stands still here.', kind: 'place' });
    if (i > 0) r.journal.push(`You reached ${r.scene.name}.`);
  }
  startArea() {
    const r = this.run; r.place = 'dungeon'; r.floor = genFloor((r.seed + r.area * 9973 + 5) >>> 0, r.area);
    this.enterRoom('r0', null); this.ev.push({ e: 'cine', lines: (story.areaIntro as any)[r.area] }); r.journal.push(`You entered ${story.areas[r.area]}.`);
  }
  node(id = this.run.room) { return this.run.floor?.rooms.find(n => n.id === id); }
  enterRoom(id: string, from: string | null) {
    const r = this.run, n = this.node(id)!; const first = !n.visited;
    const old = this.node(); if (old && old !== n && r.room !== id && old.visited) old.scene = r.scene;
    n.visited = n.seen = true; n.links.forEach(l => { this.node(l)!.seen = true; });
    r.room = id; const sc = n.scene ? { ...n.scene } : buildRoom(r.seed + r.area, r.floor!, n, from); n.scene = undefined;
    if (from && !first) { const e = sc.exits.find(q => q.to === from); if (e) sc.starts = [...flood(sc.map, e, { mov: 4, jump: 3 }).values()].filter(p => p.x !== e.x || p.y !== e.y).sort((a, b) => a.cost - b.cost).slice(0, 8).map(p => ({ x: p.x, y: p.y })); }
    r.scene = sc; sc.cleared = n.cleared; this.place(sc); this.ev.push({ e: 'scene' });
    if (first) { r.stats.rooms++; if (['start', 'camp', 'treasure'].includes(n.kind)) { n.cleared = sc.cleared = true; } }
    if (n.kind === 'boss' && !n.cleared) return this.bossIntro();
    this.ev.push({ e: 'banner', text: sc.name, kind: 'place' });
    if (!n.cleared && (n.kind === 'fight' || n.kind === 'elite')) this.startBattle(n.kind);
    if (!n.cleared && n.kind === 'event') this.startEvent();
  }
  // ───────── events and votes ─────────
  private reqOk(o: any, p: number): string | null {
    const q = o.req, r = this.run; if (!q) return null; if (q.gold && r.gold < q.gold) return `Needs ${q.gold} gold`; if (q.item && !r.bag.some(i => i.id === q.item)) return `Needs: ${ITEMS[q.item].name}`;
    if (q.prof || q.pers || q.species) { const ok = r.units.some(u => u.team === 0 && (q.prof?.includes(u.prof) || q.pers?.includes(u.personality) || q.species?.includes(u.species))); void p; if (!ok) return 'Needs: ' + [...(q.pers || []).map((k: string) => PERSONALITIES[k].name), ...(q.prof || []).map((k: string) => PROFS[k].name), ...(q.species || []).map((k: string) => SPECIES[k].name)].join(' or '); }
    return null;
  }
  private startEvent() {
    const r = this.run; let pool = Object.values(EVENTS).filter((e: any) => e.area.includes(r.area) && !r.seenEvents.includes(e.id)); if (!pool.length) pool = Object.values(EVENTS).filter((e: any) => e.area.includes(r.area));
    const e = this.rng.pick(pool) as any; r.seenEvents.push(e.id);
    r.prompt = { id: this.uid('v'), kind: 'event', title: e.title, text: e.text, art: e.art, votes: this.c.players.map(() => null), data: { ev: e.id }, options: e.options.map((o: any) => { const tag = o.req && (o.req.pers?.map((k: string) => PERSONALITIES[k].name)[0] || o.req.prof?.map((k: string) => PROFS[k].name)[0]); return { id: o.id, text: o.text, locked: this.reqOk(o, 0) || undefined, tag }; }) };
  }
  private voters() { return this.c.players.map((_, i) => i).filter(i => this.c.solo || this.online(i)); }
  private vote(p: number, id: string, opt: string): string | null {
    const r = this.run, q = r.prompt; if (!q || q.id !== id) return 'That vote is closed';
    const o = q.options.find(z => z.id === opt); if (!o || o.locked) return 'That option isn’t available';
    q.votes[p] = opt; this.tally(); return null;
  }
  /** Someone left: open votes and turns should not wait for them. */
  settle() { this.rng = new Rng(this.run.rng); setSpawner((id, l, q) => makeEnemy(id, l, q, this.uid('e'), this.run.diff)); this.tally(); if (this.c.run) this.run.rng = this.rng.s; }
  /** Called after votes and after someone disconnects. */
  tally() {
    const r = this.run, q = r?.prompt; if (!q) return; const v = this.voters(); if (!v.length || !v.every(i => q.votes[i])) { if (q.kind === 'travel' || q.kind === 'depart') { const no = v.find(i => q.votes[i] === 'no'); if (no !== undefined) { r.prompt = null; this.ev.push({ e: 'toast', text: `${this.c.players[no]!.name} needs a moment` }); } } return; }
    const picks = [...new Set(v.map(i => q.votes[i]!))]; let w = picks[0];
    if (picks.length > 1) { if (q.kind === 'travel' || q.kind === 'depart') { r.prompt = null; this.ev.push({ e: 'toast', text: 'Not yet' }); return; } w = this.rng.pick(picks); this.ev.push({ e: 'banner', text: 'You couldn’t agree', sub: 'Luck decided: ' + q.options.find(o => o.id === w)!.text, kind: 'small' }); }
    r.prompt = null; this.resolve(q, w);
  }
  private resolve(q: Prompt, w: string) {
    const r = this.run;
    if (q.kind === 'travel') { if (w === 'si') this.enterRoom(q.data.to, r.room); return; }
    if (q.kind === 'depart') { if (w !== 'si') return; if (q.data.to === 'refuge') this.enterRefuge(r.area + 1); else this.startArea(); return; }
    if (q.kind === 'event') {
      const e = EVENTS[q.data.ev] as any, o = e.options.find((z: any) => z.id === w), out = this.rng.weighted(o.out.map((z: any) => ({ w: z.w, v: z }))) as any;
      const notes: string[] = []; const n = this.node(); if (n) { n.cleared = true; r.scene.cleared = true; }
      let fight = false; for (const f of out.fx) { if (f.k === 'fight') fight = true; else notes.push(...this.fx(f)); }
      this.ev.push({ e: 'cine', lines: [{ text: out.text }, ...(notes.length ? [{ text: notes.join('  ·  ') }] : [])] }); r.journal.push(`${e.title}. ${o.text}`);
      if (fight) this.startBattle('fight', true); return;
    }
    if (q.data?.final === 'pre') { const o = story.final.options.find(z => z.id === w)!; r.flags['final_' + w] = 1; this.ev.push({ e: 'cine', lines: [{ text: o.res }] }); this.startBattle('boss'); return; }
    if (q.data?.final === 'post') { this.finish(true, w); }
  }
  private fx(f: any): string[] {
    const r = this.run, us = r.units.filter(u => u.team === 0), sg = f.v > 0 ? '+' : '';
    switch (f.k) {
      case 'gold': r.gold = Math.max(0, r.gold + f.v); return [`${sg}${f.v} gold`];
      case 'hp': us.forEach(u => { u.hp = Math.max(1, Math.min(maxHp(u), Math.round(u.hp + maxHp(u) * f.v / 100))); }); return [f.v > 0 ? `Everyone recovers ${f.v}% health` : `Everyone loses ${-f.v}% health`];
      case 'mp': us.forEach(u => { u.mp = Math.min(maxMp(u), Math.round(u.mp + maxMp(u) * f.v / 100)); }); return ['Everyone recovers mana'];
      case 'xp': this.giveXp(f.v); return [`+${f.v} experience`];
      case 'flag': r.flags[f.id] = (r.flags[f.id] || 0) + f.v; return [];
      case 'item': this.give(f.id); return [ITEMS[f.id].name];
      case 'take': { const i = r.bag.findIndex(z => z.id === f.id); if (i >= 0) r.bag.splice(i, 1); return []; }
      case 'gear': { const g = this.rollGear(); this.give(g); return ['Gear: ' + ITEMS[g].name]; }
      case 'maxhp': us.forEach(u => { u.base.hp += f.v; u.hp += f.v; }); return [`+${f.v} max health for everyone`];
      case 'stat': us.filter(u => u.kind === 'hero').forEach(u => { (u.base as any)[f.id] += f.v; }); return [`+${f.v} ${STATN[f.id]} for the heroes`];
    }
    return [];
  }
  // ───────── growth ─────────
  giveXp(n: number) {
    const r = this.run; for (const u of r.units.filter(q => q.team === 0)) { u.xp += Math.round(n * (u.species === 'aureliano' ? 1.2 : 1)); while (u.xp >= 100) { u.xp -= 100; this.levelUp(u); } }
  }
  private levelUp(u: Unit) {
    u.lvl++; const g = PROFS[u.prof].grow; const h0 = maxHp(u);
    for (const [k, v] of Object.entries(g)) { const pct = v as number; const n = k === 'hp' ? 1 + (this.rng.next() * 100 < pct ? 2 : 1) : k === 'mp' ? (this.rng.next() * 100 < pct ? 1 : 0) : this.rng.next() * 100 < pct ? 1 : 0; (u.base as any)[k] += n; }
    if (!u.down) u.hp += maxHp(u) - h0;
    this.ev.push({ e: 'float', u: u.id, text: `Level ${u.lvl}`, color: '#ffe08a' });
    this.run.pending.push({ id: this.uid('p'), player: u.owner, unit: u.id, kind: 'level', title: `${u.name} reached level ${u.lvl}`, options: this.levelOptions(u) });
  }
  private levelOptions(u: Unit): Pending['options'] {
    const un = this.c.meta.unlocks, open = (q: string) => !PROFS[q].unlock || un.includes(q), d = PROFS[u.prof];
    // choices already waiting for this unit count as taken, so two level-ups never offer the same thing
    const waiting = this.run.pending.filter(q => q.unit === u.id).flatMap(q => q.options.map(o => o.v));
    const pool: { w: number; v: Pending['options'][0] }[] = [];
    const sk = (id: string, w: number) => { const s = SKILLS[id]; if (!u.known.includes(id) && !waiting.includes(id)) pool.push({ w, v: { id: 's_' + id, k: 'skill', v: id, name: s.name, desc: s.desc, icon: s.icon } }); };
    const tr = (id: string, w: number) => { if (!u.passives.includes(id) && u.passives.length < 4 && !waiting.includes(id)) pool.push({ w, v: { id: 'p_' + id, k: 'passive', v: id, name: TRAITS[id].name, desc: TRAITS[id].desc, icon: 'passive' } }); };
    const re = (id: string, w: number) => { if (!u.knownReactions.includes(id) && !waiting.includes(id)) pool.push({ w, v: { id: 'r_' + id, k: 'reaction', v: id, name: REACTIONS[id].name, desc: REACTIONS[id].desc, icon: 'reaction' } }); };
    d.skills.forEach(s => sk(s, 5)); tr(d.passive, 4); re(d.reaction, 4);
    for (const q of Object.values(PROFS)) if (q.id !== d.id && open(q.id)) { const fit = q.base.str! > q.base.mag! === d.base.str! > d.base.mag!; q.skills.forEach(s => sk(s, fit ? 0.7 : 0.25)); tr(q.passive, 0.5); re(q.reaction, 0.5); }
    const main: Stat = d.base.str! >= d.base.mag! ? 'str' : 'mag', bs: [Stat, number][] = [[main, 2], ['hp', 6], ['spd', 2], ['def', 2], ['res', 3], ['mp', 5], ['mov', 1]];
    for (const [k, n] of bs) pool.push({ w: k === 'mov' ? 0.5 : 1.3, v: { id: 'x_' + k, k: 'stat', v: k + ':' + n, name: `+${n} ${STATN[k]}`, desc: 'A permanent boost.', icon: 'stat_' + k } });
    const out: Pending['options'] = []; while (out.length < 3 && pool.length) { const o = this.rng.weighted(pool); out.push(o); for (let i = pool.length - 1; i >= 0; i--) if (pool[i].v.id === o.id || (o.k === 'stat' && pool[i].v.k === 'stat')) pool.splice(i, 1); }
    return out;
  }
  private pick(p: number, id: string, opt: string): string | null {
    const r = this.run, i = r.pending.findIndex(q => q.id === id), q = r.pending[i]; if (!q) return 'You already chose'; if (q.player !== p && !this.c.solo && this.online(q.player)) return 'That choice isn’t yours';
    const o = q.options.find(z => z.id === opt), u = r.units.find(z => z.id === q.unit); if (!o || !u) return 'That option isn’t available';
    r.pending.splice(i, 1);
    if (o.k === 'skill') { if (!u.known.includes(o.v)) u.known.push(o.v); if (u.skills.length < MAX_ACTIVE) u.skills.push(o.v); else this.ev.push({ e: 'toast', text: `${u.name} learned ${o.name}. Swap it in on their sheet` }); }
    if (o.k === 'passive') u.passives.push(o.v);
    if (o.k === 'reaction') { u.knownReactions.push(o.v); u.reaction = o.v; }
    if (o.k === 'stat') { const [k, n] = o.v.split(':'); (u.base as any)[k] += +n; if (k === 'hp') u.hp += +n; }
    if (o.k === 'gear') { this.give(o.v); this.ev.push({ e: 'toast', text: `${ITEMS[o.v].name} goes in the bag`, icon: ITEMS[o.v].icon }); }
    if (o.k === 'camp') this.campPick(p, q, o.v);
    this.clampUnit(u); return null;
  }
  private campPick(_p: number, q: Pending, v: string) {
    const r = this.run, mine = r.units.filter(u => u.owner === q.player && u.team === 0), h = this.hero(q.player), cp = mine.find(u => u.kind === 'comp'), c = this.ctx();
    if (v === 'descansar') mine.forEach(u => { if (u.down) revive(c, u, 0.6); else heal(c, u, maxHp(u) * 0.6); u.mp = maxMp(u); });
    if (v === 'entrenar') mine.forEach(u => u.skills.forEach(s => { u.uses[s] = (u.uses[s] || 0) + 5; }));
    if (v === 'forjar') mine.forEach(u => { if (u.gear.weapon) u.gear.weapon.up = Math.min(5, (u.gear.weapon.up || 0) + 1); });
    if (v === 'historia' && cp) { cp.trust = (cp.trust || 0) + 2; mine.forEach(u => { u.base.hp += 4; u.hp += 4; }); r.flags.hermandad = (r.flags.hermandad || 0) + 1; this.ev.push({ e: 'cine', lines: [{ who: cp.name, text: COMPS[cp.comp!].camp }] }); }
    this.ev.push({ e: 'emote', u: h.id, k: 'fuego' });
  }
  private loadout(p: number, a: Extract<Action, { a: 'loadout' }>, u?: Unit) {
    if (!u || !this.controls(p, u)) return 'That’s not your unit'; if (this.run.battle) return 'Not during a fight';
    const s = [...new Set(a.skills)].filter(k => u.known.includes(k)).slice(0, MAX_ACTIVE); if (!s.length) return 'Pick at least one skill'; u.skills = s; if (a.reaction && u.knownReactions.includes(a.reaction)) u.reaction = a.reaction; return null;
  }
  // ───────── exploring ─────────
  private exploreAct(p: number, a: Action, u?: Unit): string | null {
    const r = this.run, sc = r.scene, h = this.hero(p);
    switch (a.a) {
      case 'walk': {
        if (!u || !this.controls(p, u)) return 'That’s not your unit'; if (u.down) return 'They need rest';
        const lp: Pt[] = (u as any).lp || []; if (a.from && lp.some(q => q.x === a.from!.x && q.y === a.from!.y)) { u.x = a.from.x; u.y = a.from.y; }
        const blk = (x: number, y: number) => sc.npcs.some(n => n.x === x && n.y === y), f = flood(sc.map, u, { mov: 99, jump: 99, blocked: blk, avoid: true });
        if (!f.has(key(a.x, a.y))) return 'There’s no way there'; let path = pathOf(f, a.x, a.y);
        if (r.units.some(o => o !== u && o.x === a.x && o.y === a.y && o.kind === 'hero')) { path = path.slice(0, -1); } if (path.length < 2) return null;
        const from = { x: u.x, y: u.y }, e = path[path.length - 1]; u.x = e.x; u.y = e.y; u.f = dirTo(path[path.length - 2], e); (u as any).lp = path;
        this.ev.push({ e: 'move', u: u.id, path, f: u.f }); void from;
        const c = this.ctx(); if (at(sc.map, u.x, u.y)?.o === 'bloom') stepOn(c, u);
        if (u.kind === 'hero') for (const m of r.units.filter(q => q.owner === u.owner && q.kind === 'comp' && !q.down)) { // companions trail behind
          if (dist(m, u) <= 2 && !(m.x === u.x && m.y === u.y)) continue; const g = flood(sc.map, m, { mov: 99, jump: 99, blocked: blk }); const spots = [...g.values()].filter(q => dist(q, u) <= 2 && dist(q, u) >= 1 && !r.units.some(o => o !== m && o.x === q.x && o.y === q.y) && !sc.exits.some(x => x.x === q.x && x.y === q.y)).sort((A, B) => A.cost - B.cost); const t = spots[0]; if (!t || t.cost === 0) continue; const mp = pathOf(g, t.x, t.y); m.x = t.x; m.y = t.y; m.f = dirTo(mp[mp.length - 2], t); this.ev.push({ e: 'move', u: m.id, path: mp, f: m.f }); }
        return null;
      }
      case 'use': {
        const t = at(sc.map, a.x, a.y); if (!t?.o || dist(h, a) > 2) return 'Get closer';
        if (t.o === 'chest') { setTile(this.ctx(), a.x, a.y, { o: 'chestOpen' }, 'open'); if (sc.kind === 'treasure') { this.c.players.forEach((s, i) => s && this.relic(i, 'A hidden treasure')); r.gold += 20; this.ev.push({ e: 'toast', text: '+20 gold' }); } else this.openChest(h); return null; }
        if (t.o === 'fire' && sc.kind === 'camp') { const k = 'camp_' + r.area + '_' + r.room; if (r.flags[k]) return 'The campfire has given all it had. Stay as long as you like'; r.flags[k] = 1;
          this.c.players.forEach((s, i) => { if (!s) return; const cp = r.units.find(z => z.owner === i && z.kind === 'comp'); r.pending.push({ id: this.uid('p'), player: i, unit: this.hero(i).id, kind: 'camp', title: 'By the campfire', options: [{ id: 'descansar', k: 'camp', v: 'descansar', name: 'Rest', desc: 'You and your companion recover 60% health and all your mana.', icon: 'heal' }, { id: 'entrenar', k: 'camp', v: 'entrenar', name: 'Train', desc: 'All of your equipped skills go up a rank, or nearly.', icon: 'sword' }, { id: 'forjar', k: 'camp', v: 'forjar', name: 'Sharpen', desc: 'Your weapons improve by +1.', icon: 'anvil' }, { id: 'historia', k: 'camp', v: 'historia', name: 'Listen to a story', desc: `${cp?.name || 'Someone'} has something to tell you. +4 max health.`, icon: 'hymn' }] }); }); return null; }
        if (BREAKABLE[t.o] && t.o !== 'crystal') { breakProp(this.ctx(), a.x, a.y, h); return null; }
        return 'Nothing to do here';
      }
      case 'talk': {
        if (a.npc.startsWith('comp:')) { const m = r.units.find(q => q.id === a.npc.slice(5) && q.kind === 'comp'); if (!m) return 'They’re not here'; const L = COMPS[m.comp!].talk; const k = 'talk_' + m.id + r.area; if (!r.flags[k]) { r.flags[k] = 1; m.trust = (m.trust || 0) + 1; } this.ev.push({ e: 'say', u: m.id, text: L[Math.min(L.length - 1, r.area)] }); return null; }
        const n = sc.npcs.find(q => q.id === a.npc); if (!n) return 'They’re not here'; if (dist(n, h) > 3) return 'Get closer';
        const ref = (story.refuges as any[])[r.area], d = ref.npcs.find((q: any) => q.id === n.id) || Object.values(ref.extra || {}).find((q: any) => q.id === n.id) as any;
        const i = r.talk[n.id] || 0; r.talk[n.id] = i + 1; n.f = dirTo(n, h); this.ev.push({ e: 'face', u: n.id, f: n.f }); this.ev.push({ e: 'say', u: n.id, text: gender(d.lines[i % d.lines.length], h.pronoun) });
        if (n.role === 'gift' && i === 0) { this.give(d.item); this.ev.push({ e: 'toast', text: `You received: ${ITEMS[d.item].name}`, icon: ITEMS[d.item].icon }); } return null;
      }
      case 'exit': {
        const e = sc.exits.find(q => q.to === a.to); if (!e) return 'There’s no exit there'; if (r.prompt) return 'There’s a vote going on'; if (!sc.cleared && !r.scene.cleared) return 'Not yet';
        const dep = e.to === 'depart' || e.to === 'refuge'; if (dep && r.pending.length) { const w = r.pending[0]; return `Choose first: ${w.title}`; }
        const v = this.c.players.map((_, i) => (i === p ? 'si' : null)); const t = dep ? null : this.node(e.to);
        r.prompt = { id: this.uid('v'), kind: dep ? 'depart' : 'travel', by: p, title: dep ? (e.to === 'refuge' ? 'The road goes on' : 'Leave the refuge') : `Head ${e.label}`, text: dep ? (e.to === 'refuge' ? 'There are lit windows up ahead.' : `Next stop: ${e.label}. There’s no rush.`) : t?.visited ? 'You’ve been here before.' : 'Shall we?', options: [{ id: 'si', text: 'Let’s go' }, { id: 'no', text: 'One moment' }], votes: v, data: { to: e.to } };
        this.tally(); return null;
      }
      case 'equip': {
        if (!u || !this.controls(p, u)) return 'That’s not your unit'; const i = r.bag.findIndex(q => q.uid === a.uid), it = r.bag[i]; if (!it) return 'It’s not in the bag anymore'; const d = ITEMS[it.id]; if (d.kind === 'use') return 'That can’t be equipped';
        const full = u.hp >= maxHp(u), fm = u.mp >= maxMp(u), sl = d.kind as Slot, old = u.gear[sl], b3 = Object.values(setCounts(u)).some(n => n >= 3); r.bag.splice(i, 1); if (old) r.bag.push(old); u.gear[sl] = it; this.clampUnit(u); if (full) u.hp = maxHp(u); if (fm) u.mp = maxMp(u);
        const sc2 = setCounts(u); if (d.set && sc2[d.set] === 3 && !b3) { this.ev.push({ e: 'banner', text: SETS[d.set].name, sub: SETS[d.set].b3.text, kind: 'set' }); this.ev.push({ e: 'fx', k: 'set:' + d.set, x: u.x, y: u.y }); } return null;
      }
      case 'unequip': { if (!u || !this.controls(p, u)) return 'That’s not your unit'; const it = u.gear[a.slot]; if (!it || a.slot === 'weapon') return 'That can’t be taken off'; delete u.gear[a.slot]; r.bag.push(it); this.clampUnit(u); return null; }
      case 'buy': { if (r.place !== 'refuge') return 'There’s no shop here'; const g = r.shop[a.shop]?.find(q => q.item.uid === a.uid); if (!g || g.sold) return 'It’s already sold'; if (r.gold < g.price) return 'Not enough gold'; r.gold -= g.price; g.sold = true; r.bag.push(g.item); this.ev.push({ e: 'toast', text: `${this.c.players[p]!.name} bought ${ITEMS[g.item.id].name}`, icon: ITEMS[g.item.id].icon }); return null; }
      case 'sell': { if (r.place !== 'refuge') return 'There’s no shop here'; const i = r.bag.findIndex(q => q.uid === a.uid); if (i < 0) return 'It’s gone'; const it = r.bag[i]; r.bag.splice(i, 1); r.gold += Math.floor(ITEMS[it.id].price * 0.5); return null; }
      case 'upgrade': { if (r.place !== 'refuge') return 'You need a forge'; const it = [...r.bag, ...r.units.flatMap(q => Object.values(q.gear))].find(q => q && q.uid === a.uid); if (!it || ITEMS[it.id].kind === 'use') return 'That can’t be upgraded'; const n = it.up || 0; if (n >= 5) return 'It’s already at its best'; const cost = upgradeCost(it); if (r.gold < cost) return 'Not enough gold'; r.gold -= cost; it.up = n + 1; return null; }
      case 'bagUse': { if (!u || u.team) return 'Pick someone'; const i = r.bag.findIndex(q => q.uid === a.uid), it = r.bag[i]; if (!it) return 'It’s gone'; const d = ITEMS[it.id].use; if (!d || d.throwDmg) return 'It’s no use here'; const c = this.ctx(); if (d.revive) { if (!u.down) return 'They’re on their feet'; revive(c, u, 0.5); } else { if (u.down) return 'They’re down'; if (d.heal && !d.mp && u.hp >= maxHp(u)) return 'They’re already healthy'; if (d.heal) heal(c, u, d.heal); if (d.mp) u.mp = Math.min(maxMp(u), u.mp + d.mp); } r.bag.splice(i, 1); return null; }
    }
    return 'Not now';
  }
  private openChest(u: Unit) { const r = this.run, g = this.rng.int(18, 32) + r.area * 8; r.gold += g; this.ev.push({ e: 'float', u: u.id, text: `+${g} gold`, color: '#ffd76a' }); const id = this.rng.chance(0.45) ? this.rollGear() : this.rng.pick(['pocion', 'eter', 'galleta', 'petardo', 'pluma', 'pocion_g']); this.give(id); this.ev.push({ e: 'toast', text: `In the chest: ${ITEMS[id].name}`, icon: ITEMS[id].icon }); }
  // ───────── battle ─────────
  startBattle(kind: Battle['kind'], ambush = false) {
    const r = this.run, sc = r.scene, n = this.node(), R = this.rng, done = r.floor!.rooms.filter(q => q.cleared && ['fight', 'elite'].includes(q.kind)).length, size = r.units.filter(u => u.team === 0).length;
    const lvl = AREA_LVL[r.area] + 1 + done + (ambush ? 0 : 0); sc.cleared = false;
    let budget = ((r.area === 0 && done === 0 ? (this.c.meta.runs > 1 ? 8 : 6) : 12 + r.area * 2 + done * 0.8) * (size / 4)) * (ambush ? 0.8 : 1);
    const b: Battle = { turn: 1, phase: 0, obj: { k: 'rout' }, ended: [], tele: [], reward: { gold: 0, xp: 0 }, kind, downs: 0 };
    if (kind === 'fight') { const o = R.next(); if (!ambush && !(r.area === 0 && done === 0)) { if (o < 0.25) b.obj = { k: 'seals', total: 3 }; else if (o < 0.45) { b.obj = { k: 'survive', turns: 4 }; budget *= 0.75; } } if (R.chance(r.area === 0 && done === 0 ? 0 : 0.45)) b.cond = R.pick(Object.keys(CONDS)); }
    r.battle = b; const c = this.ctx(); r.units.forEach(u => { u.st = []; u.moved = u.acted = false; if (u.down) { u.down = false; u.hp = Math.max(1, Math.round(maxHp(u) * 0.3)); } });
    if (kind === 'boss') {
      const id = BOSS_IDS[r.area], mid = { x: Math.floor(sc.map.w / 2), y: Math.floor(sc.map.h / 2) }; const p = nearestFree(c, mid)!; const bu = makeEnemy(id, lvl, p, this.uid('e'), r.diff); const k = size / 4; bu.base.hp = Math.round(bu.base.hp * (0.35 + 0.65 * k)); prepareBoss(r, bu); bu.hp = bu.base.hp; bu.f = dirTo(bu, r.units[0]); r.units.push(bu); b.obj = { k: 'boss', id: bu.id };
      const extra = size >= 4 ? 2 : 1; const pool = Object.values(ENEMIES).filter(e => e.area === r.area && e.w > 0 && e.cost <= 3); for (const q of enemySpots(sc, R, extra)) if (!r.units.some(u => u.x === q.x && u.y === q.y)) r.units.push(makeEnemy(R.pick(pool).id, Math.max(1, lvl - 1), q, this.uid('e'), r.diff));
      bossGuards(r, bu, this.ev);
    } else {
      const pool = Object.values(ENEMIES).filter(e => e.area === r.area && e.w > 0), picks: string[] = [], cnt = (id: string) => picks.filter(q => q === id).length; let el = 0;
      if (kind === 'elite') { const e = R.pick(pool.filter(q => q.cost >= 3)); picks.push('*' + e.id); budget -= e.cost * 1.7; el = 1; }
      while (budget >= 2 && picks.length < 7) { const o = pool.filter(e => e.cost <= budget + 0.5 && cnt(e.id) < 2 && !(e.ai === 'healer' && cnt(e.id)) && !(done === 0 && r.area === 0 && e.cost > 3)); if (!o.length) break; const e = R.weighted(o.map(v => ({ w: v.w, v }))); picks.push(e.id); budget -= e.cost; }
      const sp = enemySpots(sc, R, picks.length); picks.forEach((id, i) => { const e = makeEnemy(id.replace('*', ''), lvl, sp[i] || nearestFree(c, sp[0])!, this.uid('e'), r.diff, id[0] === '*'); e.flags!.idle = R.chance(0.45) && b.obj.k !== 'survive' ? 1 : 0; e.f = dirTo(e, r.units[0]); r.units.push(e); }); void el;
      if (b.obj.k === 'seals') { const o = enemySpots({ ...sc, starts: sc.starts }, R, 12, 4).filter(q => !r.units.some(u => u.x === q.x && u.y === q.y)); const ch: Pt[] = []; for (const q of o) if (ch.length < 3 && ch.every(z => dist(z, q) >= 3)) ch.push(q); for (const q of o) if (ch.length < 3 && !ch.includes(q)) ch.push(q); for (const q of ch) at(sc.map, q.x, q.y)!.o = 'seal'; b.obj.total = ch.length; if (!this.sealsOk()) { ch.forEach(q => { delete at(sc.map, q.x, q.y)!.o; }); b.obj = { k: 'rout' }; } }
      const cs = Object.keys(CHALLENGES).filter(k => (k !== 'empuje' || sc.map.tiles.some(t => t.t === 'void') || sc.map.tiles.some(t => t.h >= 4)) && !(k === 'rapido' && b.obj.k === 'survive')); b.challenge = { id: R.pick(cs), ok: false };
    }
    b.reward = { gold: (kind === 'boss' ? 60 : kind === 'elite' ? 38 : 20) + r.area * 8 + R.int(0, 8), xp: kind === 'boss' ? 150 : kind === 'elite' ? 130 : ambush ? 60 : 100 }; void n;
    this.ev.push({ e: 'scene' }); this.ev.push({ e: 'banner', text: kind === 'boss' ? ENEMIES[BOSS_IDS[r.area]].name : this.objText(b), sub: b.cond ? `${CONDS[b.cond].name}: ${CONDS[b.cond].desc}` : undefined, kind: kind === 'boss' ? 'boss' : 'battle' }); this.ev.push({ e: 'phase', p: 0, turn: 1 });
  }
  /** Every seal must have a free neighbour the party can reach. */
  private sealsOk() { const sc = this.run.scene, f = flood(sc.map, sc.starts[0], { mov: 999, jump: 1 }); let ok = true; sc.map.tiles.forEach((t, i) => { if (t.o === 'seal') { const x = i % sc.map.w, y = Math.floor(i / sc.map.w); if (!DIRS.some(d => f.has(key(x + d.x, y + d.y)))) ok = false; } }); return ok && this.run.battle!.obj.k === 'seals' && (this.run.battle!.obj as any).total > 0; }
  /** A burnt bridge must never make the objective impossible. */
  private freeSeals() { const r = this.run, m = r.scene.map; if (r.battle?.obj.k !== 'seals') return; const f = new Set(r.units.filter(q => q.team === 0 && alive(q)).flatMap(u => [...flood(m, u, { mov: 999, jump: stats(u, this.ctx()).jump }).keys()])); if (!f.size) return; m.tiles.forEach((t, i) => { if (t.o !== 'seal') return; const x = i % m.w, y = Math.floor(i / m.w); if (!DIRS.some(d => f.has(key(x + d.x, y + d.y)))) { setTile(this.ctx(), x, y, { o: 'sealOff' }, 'seal'); this.ev.push({ e: 'banner', text: 'A seal broke on its own', kind: 'small' }); } }); }
  objText(b: Battle) { return b.obj.k === 'rout' ? 'Defeat everyone' : b.obj.k === 'boss' ? 'Defeat the guardian' : b.obj.k === 'survive' ? `Hold out for ${b.obj.turns} turns` : b.obj.k === 'seals' ? `Close the ${(b.obj as any).total} seals` : 'Reach the exit'; }
  private battleAct(p: number, a: Action, u?: Unit): string | null {
    const r = this.run, b = r.battle!, c = this.ctx(); if (b.phase !== 0) return 'It’s the enemy’s turn';
    if (a.a === 'end') { if (!b.ended.includes(p)) b.ended.push(p); r.units.forEach(q => { if (q.team === 0 && this.controls(p, q)) q.moved = q.acted = true; }); this.afterAct(c); return null; }
    if (['equip', 'unequip', 'bagUse', 'buy', 'sell', 'exit', 'walk'].includes(a.a)) return 'Not during a fight';
    if (!u || !this.controls(p, u)) return 'That’s not your unit'; if (!alive(u)) return 'They’re down';
    let e: string | null = null;
    switch (a.a) {
      case 'move': e = moveUnit(c, u, a.x, a.y); break;
      case 'undo': { if (!u.prev || u.acted) return 'That can’t be undone anymore'; if (r.units.some(o => o !== u && o.x === u.prev!.x && o.y === u.prev!.y)) return 'Someone took that tile'; const v = u.prev; u.x = v.x; u.y = v.y; u.f = v.f; u.prev = null; u.moved = false; this.ev.push({ e: 'move', u: u.id, path: [{ x: u.x, y: u.y }], f: u.f }); break; }
      case 'act': e = validAct(c, u, a.skill, a.x, a.y); if (!e) act(c, u, a.skill, a.x, a.y); break;
      case 'item': { if (u.acted) return 'Already acted'; const i = r.bag.findIndex(q => q.uid === a.uid); if (i < 0) return 'None left'; const id = r.bag[i].id; e = useItem(c, u, id, a.x, a.y); if (!e) r.bag.splice(i, 1); break; }
      case 'interact': {
        if (u.acted) return 'Already acted'; if (dist(u, a) !== 1) return 'Get closer'; const t = at(c.map, a.x, a.y), d = r.units.find(q => q.team === 0 && q.down && q.x === a.x && q.y === a.y); u.f = dirTo(u, a);
        if (d) { revive(c, d, 0.35); this.ev.push({ e: 'float', u: d.id, text: 'Up you get!', color: '#9fe8c0' }); } else if (t?.o === 'seal') { setTile(c, a.x, a.y, { o: 'sealOff' }, 'seal'); } else if (t?.o === 'chest') { setTile(c, a.x, a.y, { o: 'chestOpen' }, 'open'); this.openChest(u); } else return 'Nothing to do there'; u.acted = u.moved = true; u.prev = null; break;
      }
      case 'wait': if (u.acted) return 'Already acted'; u.f = Math.max(0, Math.min(3, a.f | 0)); u.acted = u.moved = true; u.prev = null; this.ev.push({ e: 'face', u: u.id, f: u.f }); break;
      default: return 'Not now';
    }
    if (e) return e; this.afterAct(c); return null;
  }
  /** Win or lose? */
  private verdict(): 'win' | 'lose' | null {
    const r = this.run, b = r.battle!, foes = r.units.filter(u => u.team === 1), us = r.units.filter(u => u.team === 0);
    const heroes = us.filter(u => u.kind === 'hero'); if (r.solo ? us.every(u => !alive(u)) : heroes.every(u => !alive(u))) return 'lose';
    if (b.obj.k === 'boss') return foes.some(u => u.id === (b.obj as any).id) ? null : 'win';
    if (b.obj.k === 'seals') { if (!r.scene.map.tiles.some(t => t.o === 'seal')) return 'win'; return null; }
    if (b.obj.k === 'survive') return b.turn > b.obj.turns || !foes.length ? 'win' : null;
    return foes.length ? null : 'win';
  }
  private afterAct(c: Ctx) {
    const r = this.run, b = r.battle!; let v = this.verdict(); if (v) return this.endBattle(v);
    if (r.units.some(u => u.team === 0 && alive(u) && !u.acted)) return;
    // enemy phase
    endPhase(c, 0); b.phase = 1; this.ev.push({ e: 'phase', p: 1, turn: b.turn }); enemyPhase(c, () => !!this.verdict()); v = this.verdict(); if (v) return this.endBattle(v);
    tickSurfaces(c); this.freeSeals(); b.turn++; r.stats.turns++; v = this.verdict(); if (v) return this.endBattle(v);
    if (b.obj.k === 'survive' && b.turn <= b.obj.turns) this.reinforce(c, 2); else if (b.obj.k === 'seals' && b.turn % 3 === 0 && b.turn < 10 && r.units.filter(u => u.team === 1).length < 4) this.reinforce(c, 1);
    b.phase = 0; b.ended = []; this.ev.push({ e: 'phase', p: 0, turn: b.turn }); startPhase(c, 0); v = this.verdict(); if (v) return this.endBattle(v);
    if (r.units.every(u => u.team === 1 || !alive(u) || u.acted)) this.afterAct(c); // everyone is frozen
  }
  private reinforce(c: Ctx, n: number) { const r = this.run, pool = Object.values(ENEMIES).filter(e => e.area === r.area && e.w > 0 && e.cost <= 3); if (r.units.filter(u => u.team === 1).length > 6) return; for (const p of enemySpots(r.scene, this.rng, n + 3).filter(q => !r.units.some(u => u.x === q.x && u.y === q.y) && walkable(at(r.scene.map, q.x, q.y))).slice(0, n)) spawn(c, this.rng.pick(pool).id, AREA_LVL[r.area] + 1 + r.floor!.rooms.filter(q => q.cleared && ['fight', 'elite'].includes(q.kind)).length, p); this.ev.push({ e: 'banner', text: 'More are coming', kind: 'small' }); }
  private endBattle(v: 'win' | 'lose') {
    const r = this.run, b = r.battle!; if (v === 'lose') { this.finish(false); return; }
    const n = this.node(); if (n) n.cleared = true; r.scene.cleared = true; r.scene.map.tiles.forEach(t => { if (t.o === 'seal') t.o = 'sealOff'; if (t.s) { delete t.s; delete t.st; } if (t.o === 'trap') delete t.o; if (t.br) { t.t = 'bridge'; delete t.br; } });
    const c = this.ctx(); r.units = r.units.filter(u => u.team === 0); c.units = r.units; for (const u of r.units) { u.st = []; u.moved = u.acted = false; u.prev = null; if (u.down) { u.down = false; u.hp = Math.max(1, Math.round(maxHp(u) * 0.25)); this.ev.push({ e: 'up', u: u.id, hp: u.hp }); } u.mp = Math.min(maxMp(u), u.mp + Math.ceil(maxMp(u) * 0.4)); heal(c, u, maxHp(u) * 0.12); }
    const ch = b.challenge; let bonus = 0; if (ch) { if (ch.id === 'rapido') ch.ok = b.turn <= 5; if (ch.id === 'intacto') ch.ok = b.downs === 0; if (ch.ok) bonus = 15 + r.area * 6; }
    r.gold += b.reward.gold + bonus; this.ev.push({ e: 'banner', text: 'Victory', sub: `+${b.reward.gold} gold${bonus ? `  ·  Challenge “${CHALLENGES[ch!.id].name}” complete: +${bonus} gold` : ''}`, kind: 'win' });
    if (this.rng.chance(0.55)) { const id = this.rng.pick(['pocion', 'pocion', 'eter', 'galleta', 'petardo', 'antidoto']); this.give(id); this.ev.push({ e: 'toast', text: `You found: ${ITEMS[id].name}`, icon: ITEMS[id].icon }); }
    const kind = b.kind; r.battle = null; this.giveXp(b.reward.xp);
    if (kind !== 'fight') this.c.players.forEach((s, i) => s && this.relic(i, kind === 'boss' ? story.texts.bossLoot : 'The veteran’s loot'));
    if (kind === 'boss') { const id = BOSS_IDS[r.area]; this.ev.push({ e: 'cine', lines: (story.bosses as any)[id].win }); r.journal.push(`${ENEMIES[id].name} is behind you now.`);
      if (r.area < 2) { const f = nearestFree(c, { x: Math.floor(r.scene.map.w / 2), y: Math.floor(r.scene.map.h / 2) })!; r.scene.exits.push({ x: f.x, y: f.y, to: 'refuge', dir: 0, label: 'Refuge' }); }
      else { const E = story.ending as any; r.pending = []; r.prompt = this.storyPrompt(E, 'post'); } }
  }
  private storyPrompt(E: any, when: string): Prompt { const r = this.run; return { id: this.uid('v'), kind: 'final', title: E.title, text: E.text, art: 'lantern', votes: this.c.players.map(() => null), data: { final: when }, options: E.options.map((o: any) => ({ id: o.id, text: o.text, locked: o.need && Object.entries(o.need).some(([k, v]) => (r.flags[k] || 0) < (v as number)) ? 'There’s something you don’t understand yet' : undefined })) }; }
  private bossIntro() { const r = this.run, id = BOSS_IDS[r.area]; this.ev.push({ e: 'cine', lines: (story.bosses as any)[id].intro }); if (r.area === 2) r.prompt = this.storyPrompt(story.final, 'pre'); else this.startBattle('boss'); }
  finish(win: boolean, ending?: string) {
    const r = this.run, m = this.c.meta, st = { ...r.stats, time: Date.now() - r.stats.time }, ecos = Math.round(r.stats.rooms * 1.5 + r.stats.kills * 0.6 + r.area * 10 + (win ? 45 : 0)); m.ecos += ecos; const E = ending && (story.endings as any)[ending]; if (win) { m.wins++; if (ending && !m.endings.includes(ending)) m.endings.push(ending); }
    this.c.end = { win, ending, title: E?.title || story.texts.lost, text: E?.text || story.defeat[(m.runs - 1) % story.defeat.length], ecos, stats: st, area: r.area } as EndInfo; r.battle = null; r.prompt = null; r.pending = []; this.c.stage = 'end'; this.c.run = null;
  }
  /** What a client is allowed to see. */
  view(): any {
    const c = this.c, r = c.run; return { ...c, players: c.players.map(p => p && { ...p, token: undefined }), run: r && { ...r, rng: undefined, seed: undefined, flags: undefined, seenEvents: undefined, talk: undefined, units: r.units.map(u => ({ ...u, lp: undefined })), floor: r.floor && { area: r.floor.area, rooms: r.floor.rooms.filter(n => n.seen).map(n => ({ ...n, scene: undefined, kind: n.visited || ['boss', 'camp', 'elite', 'treasure'].includes(n.kind) ? n.kind : 'unknown', links: n.visited ? n.links : n.links.filter(l => r.floor!.rooms.find(z => z.id === l)!.visited) })) }, prompt: r.prompt && { ...r.prompt, data: undefined } } };
  }
}
export const upgradeCost = (i: Item) => 25 + (i.up || 0) * 25 + ITEMS[i.id].tier * 10;
export const STATN: Record<string, string> = { hp: 'health', mp: 'mana', str: 'strength', mag: 'magic', def: 'defense', res: 'resistance', spd: 'speed', skl: 'skill', mov: 'movement', jump: 'jump', crit: 'crit', eva: 'evasion' };
export { COMPS, EVENTS, rank };
export type { HeroDef };
