import { enemyPhase, setSpawner, spawn, spawnNear, tickSurfaces } from './ai';
import { act, addStatus, alive, area, B4, blendOf, breakProp, Ctx, heal, maxHp, maxMp, moveRange, moveUnit, nearestFree, hurt, rank, revive, ROUGH, setCounts, setTile, SPARK, startPhase, stats, tier, endPhase, stepOn, toss, twistFits, useItem, validAct, validToss, weapon } from './combat';
import { BACKGROUNDS, BLENDS, CHALLENGES, CONDS, DARES, DUOS, ENEMIES, gender, HATS, ITEMS, KEEPS, PERSONALITIES, PROFS, REACTIONS, ROADS, SETS, SKILLS, SPECIES, TRAITS, TWISTS, ODDS, PRIZES, VOWS } from './content';
import events from './content/events.json';
import { alone, chooseLead, harmless, inPairs, KNOWS, leadDesc, LEADS, SINCE, STANDIN, turnOf, mark, opening, seasoned, together } from './content/tricks';
import { deal, everyFight, hand, pressing, track } from './content/hot';
import { BOSS_IDS, bossGuards, callHold, callHush, callSpots, change, faced, follow, goesFirst, last, OTHERS, outThere, settleHold, settleHush, settleSpots, prepareBoss, moodsOf, moodOf, moody, stirs } from './content/bosses';
import story from './content/story.json';
import unlocks from './content/unlocks.json';
import { at, BREAKABLE, dirTo, DIRS, dist, flood, haven, key, pathOf, walkable } from './grid';
import { buildRoom, closeSpots, detour, enemySpots, farSide, genFloor, refugeScene } from './mapgen';
import { dropPrompt } from './mend';
import { hashStr, Rng } from './rng';
import type { Action, Battle, Card, ItemDef, Campaign, Dare, EndInfo, Ev, HeroDef, Item, Npc, Pending, PlayerSlot, Prompt, Pt, Run, Scene, Slot, Stat, Stats, Unit, Try, DailyBook } from './types';

export const SAVE_VERSION = 1;
export const UNLOCKS: Record<string, { id: string; name: string; desc: string; cost: number; prof?: string; comp?: string; /** something for the village instead of the road */ home?: boolean; /** nobody pays for it: it comes by itself after the first night that goes wrong */ gift?: boolean }> = Object.fromEntries((unlocks as any[]).map(u => [u.id, u]));
export const MAX_ACTIVE = 4;
/** A name that fits. Counted in letters, so an emoji is never cut in half. */
export const short = (s: unknown, n = 16) => [...String(s || '').replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]+/gu, ' ').trim()].slice(0, n).join('').trim();
/** Scenery that reacts when somebody touches it in a refuge. */
export const TOYS: string[] = [...Object.values(PRIZES).filter(p => p.home).map(p => p.id), 'xmas', 'snowman', 'gifts', 'well', 'bench', 'table', 'bed', 'lantern', 'shelf', 'tent', 'cart', 'house', 'rockets'];
/** As far as a piece of gear can be improved. */
const MAX_UP = 5;
const AREA_LVL = [0, 9, 18];
/** The first hour is a stroll. After that the night grows faster than anybody can. */
const lvlOf = (r: Run) => (r.deep ? 18 + Math.round(4.5 * (r.deep - 1) + 0.9 * (r.deep - 1) ** 2) : AREA_LVL[r.area]);
/** A guardian that has had hours to think about it: as big as the last one was, and then some. */
function grown(u: Unit, area: number, deep: number) { const g = 2 - area + (deep - 1) * 0.4 + (deep - 1) ** 2 * 0.1, b = u.base; b.hp = Math.round(b.hp + 80 * g); b.str += Math.round(6 * g); b.mag += Math.round(6 * g); b.def += Math.round(4.5 * g); b.res += Math.round(4.5 * g); b.spd += Math.round(2 * g); b.skl += Math.round(2 * g); }
const COMPS = Object.fromEntries((story.companions as any[]).map(c => [c.id, c]));
const EVENTS = Object.fromEntries((events as any[]).map(e => [e.id, e]));
export const newCampaign = (code: string, solo: boolean): Campaign => ({ v: SAVE_VERSION, code, created: Date.now(), updated: Date.now(), solo, players: solo ? [null] : [null, null], diff: 0, meta: { ecos: 0, unlocks: [], runs: 0, wins: 0, endings: [] }, stage: 'lobby', run: null, end: null, chat: [], rev: 0 });
const ENEMY_BASE = [1, 5, 10];
/** Enough to split up for, few enough not to drag. */
const SEALS = 2;
/** Long enough to see everything each guardian can do. */
const BOSS_HP = [0.89, 1, 0.94];
const AREA_NAMES = [0, 1, 2].map(i => refugeScene(i).exits[0].label);
/** How many side rooms there is time for in each area, once they know the way. */
export const DETOURS = 2;
/** Two detours have to teach what three used to. */
const DETOUR_XP = 1.4;
/** Where the village puts its statues. */
const STATUES: Pt[] = [{ x: 6, y: 10 }, { x: 7, y: 10 }];
/** What each good deed adds to the gauge that both players share. */
/** From this level on, heroes choose on every other level, and get more for it. */
const CHOOSY = 4;
/** How close together two orders have to be to count as the same one, in ms. */
const JINX = 2500;
/** Echoes for finding out what two halves add up to, and for wearing what people were talking about. */
const MIX_ECHOES = 10, WORD_ECHOES = 15;
const lesson = (s: string): Pending['options'][0] => ({ id: 's_' + s, k: 'skill', v: s, name: SKILLS[s].name, desc: SKILLS[s].desc, icon: SKILLS[s].icon });
/** What did it, in the middle of a sentence. */
const culprit = (n: string) => (n === 'Poison' ? 'the poison' : n === 'A long fall' ? 'the floor' : Object.values(ENEMIES).some(e => e.name.startsWith(n + ',')) ? n : n.startsWith('Last night’s ') ? `l${n.slice(1)}` : `the ${n[0].toLowerCase()}${n.slice(1)}`);
/** How much of a set somebody is wearing, up to where it starts to count and then all of it. */
const now3 = (u: Unit, set: string) => Math.min(4, setCounts(u)[set] || 0);
/** How often each of them can ask to see something else in one run. */
export const SECOND = 2;
/** How much of a squeeze can be wriggled out of. */
export const WRIGGLES = 5;
/** Echoes that it takes to have people talking about a set of your choice. */
export const RUMOR = 40, /** and to have other notes on the door */ OTHER_NIGHT = 15;
/** The first night with notes on the door, and what each of them pays once there is nothing left to win. */
const NOTES_FROM = 3, NOTE_ECHOES = [30, 60, 100];
/** How many hours each bet covers, and what it is worth to stand in somebody's way. */
const /** snowballs that it takes to cover somebody up before they have even set out */ CAPPED = 3, BETS = [[1, 2], [3, 4], [5, 99]], SHUT_GOLD = 8, /** what somebody has to wear for what happened last night, until the first guardian has seen it */ ALL_NIGHT = ['ears', 'moustache'];
/** The extra answer in an encounter that they already know. */
const AGAIN = 'otra';
/** Snowballs it takes to bury somebody who is asleep, and what a good rest is worth in the next fight. */
export const BURIED = 3, RESTED = 10;
/** From here to there, a treat is done to a turn. And the shield that comes with one. */
export const DONE = [50, 78], SWEET = 5;
/** Gold for settling things with whoever ended the last night. */
const SETTLED = 40;
/** How many times each of them can catch somebody in one enemy turn. */
const BRACES = 3;
const CHARGE: Record<string, number> = { pinz: 24, own: 10, pass: 16, push: 14, up: 20, toss: 10, light: 12, free: 12, strike: 16, kills: 5, falls: 6, caught: 4, crack: 10, gift: 8, prep: 10 };
/** What a veteran has learned, going by how it fights. All of it shows in the numbers before anybody attacks. */
const VETERAN: Record<string, string> = { tank: 'espinas', flank: 'contragolpe', assassin: 'sombra', sniper: 'replica', kite: 'replica', caster: 'reflejo_acido', healer: 'contrapunto' };
export function makeEnemy(id: string, lvl: number, p: Pt, uid: string, diff = 1, elite = false): Unit {
  const d = ENEMIES[id], x = Math.max(0, lvl - ENEMY_BASE[d.area]), s: Stats = { ...d.stats };
  const g = d.boss ? 0 : x;
  s.hp = Math.round((s.hp + g * 3.2) * [1, d.boss ? 1.1 : 1.3, d.area ? 1.3 : 1.2][diff] * (elite ? 1.7 : 1)); s.str += Math.floor(g * 0.95); s.mag += Math.floor(g * 0.95); s.def += Math.floor(g * 0.6); s.res += Math.floor(g * 0.6); s.spd += Math.floor(g * 0.5); s.skl += Math.floor(g * 0.3);
  if (diff === 0 || (diff === 1 && !d.boss)) { s.str -= 2; s.mag -= 2; } if (diff === 2) { if (d.boss) { s.str += 1; s.mag += 1; } else s.hp = Math.round(s.hp * 1.1); s.spd += 1; } if (elite) { s.str += 2; s.mag += 2; s.def += 2; s.res += 1; }
  return { id: uid, name: elite ? 'Veteran ' + d.name[0].toLowerCase() + d.name.slice(1) : d.name, team: 1, owner: -1, kind: 'enemy', prof: id, species: '', aspect: d.aspect, sprite: d.sprite, lvl, xp: 0, base: s, hp: s.hp, mp: s.mp, x: p.x, y: p.y, f: 2, gear: {}, skills: d.skills, known: [], uses: {}, passives: [], knownReactions: [], st: [], moved: false, acted: false, down: false, ai: d.ai, boss: d.boss, elite, reaction: elite ? VETERAN[d.ai] : undefined, flags: {} };
}

/** What an encounter was like for them, going by what they got out of it. Only for the painting. */
const moodAfter = (l: { k: string; v?: number; id?: string }[]) => { const has = (f: (z: typeof l[0]) => boolean) => l.some(f); return has(f => f.k === 'fight') ? 'fight' : has(f => ['gear', 'item'].includes(f.k)) ? 'gift' : has(f => f.k === 'hp' && f.v! < 0) ? 'hurt' : has(f => f.k === 'gold' && f.v! > 0) ? 'gold' : has(f => f.id === 'hermandad') ? 'close' : has(f => ['hp', 'mp', 'maxhp'].includes(f.k)) ? 'rest' : has(f => f.k === 'xp' || f.k === 'stat' || f.id === 'pista') ? 'learn' : 'plain'; };
/** What a fight is worth for four, for three and for the two of them alone, who also have more health. */
const PARTY: Record<number, number> = { 4: 1, 3: 0.75, 2: 0.46 };
export interface Hooks { emit(ev: Ev[], to?: number): void; save(): void; /** fixed in tests; the clock otherwise */ salt?: number }
/** What somebody agrees to when they say that they are ready. */
export const rules = (c: Pick<Campaign, 'diff' | 'vows' | 'meta'>) => JSON.stringify([c.diff, c.vows || [], c.meta.card || '']);
/** Which line a villager says the next time: first what there is to say about last night (`news` lines), then the usual ones. Both start somewhere else each evening, so nobody hears the same welcome every night. */
export const whichLine = (i: number, news: number, usual: number, shift: number) => (i < news ? (i + shift) % news : news + (i - news + shift) % usual);
export class Session {
  ev: Ev[] = [];
  constructor(public c: Campaign, private hooks: Hooks) {}
  get run(): Run { return this.c.run!; }
  private rng = new Rng(1);
  ctx(): Ctx {
    const r = this.run;
    return { map: r.scene.map, units: r.units, battle: r.battle, rng: this.rng, ev: this.ev, spark: r.spark || 0, rough: ROUGH[tier(r)], gold: n => this.found(n), onFlee: (u, gold) => this.robbed(u, gold), loot: (_k, u) => { const g = this.found(this.rng.int(5, 12)); this.ev.push({ e: 'float', u: u.id, text: `+${g} gold`, color: '#ffd76a' }); }, onHurt: (u, n, src) => { if (u.team === 1) { if (u.flags?.worn && src?.team === 0) u.flags['by' + (this.c.solo ? +(src.kind !== 'hero') : src.owner)] = 1; r.stats.dmg += n; r.stats.best = Math.max(r.stats.best || 0, n); if (src?.team === 0) { if (u.boss) { (u.flags ??= {}).sore = src.owner * 2 + (src.kind === 'hero' ? 1 : 2); if (r.battle && stirs(r.battle, u)) this.blamed(src); } this.count(src.owner, 'dmg', n); this.count(src.owner, 'best', n, true); } } else { this.count(u.owner, 'taken', n); if (src?.team === 0) this.count(src.owner, 'oops', n); } }, onCrit: by => this.shout(by), onKill: (by, d) => { if (d.team === 1) { if (by && !r.units.some(q => q.team === 1)) this.shout(by); if (by) this.quoted(by, d); r.stats.kills++; if (d.flags?.worn) this.undress(d); if (d.flags?.past) this.laid(d, by || undefined); if (r.battle?.lead?.u === d.id) this.returned(); if (r.battle) r.battle.by = by?.team === 0 ? by.owner : undefined; if (by?.team === 0) this.count(by.owner, 'kills', 1); if (d.flags?.foe) { delete this.c.meta.foe; const g = this.found(SETTLED); this.ev.push({ e: 'toast', text: `${story.back.foe.done} +${g} gold`, icon: 'check' }); } } else this.count(d.owner, 'falls', 1); }, onHelp: (k, by, n) => { if (by.team !== 0) return; if (k === 'own' && !this.c.solo) this.charge(CHARGE.own); else this.count(by.owner, k === 'own' ? 'pinz' : k, n); } };
  }
  /** What a hero shouts when it goes well. The other player wrote it, and this is how they find out what it says. */
  private loud: Record<number, string> = {};
  private shout(u: Unit) {
    const c = this.c, r = c.run!, p = u.owner, q = c.meta.cry?.[p], b = r.battle; if (u.kind !== 'hero' || u.team !== 0 || !b) return;
    if (!q) { if (r.area) this.wordless(); return; }
    const now = `${r.n}:${b.turn}`; if (this.loud[p] === now) return; /* once a turn is plenty */ this.loud[p] = now;
    this.ev.push({ e: 'say', u: u.id, text: q.t }); if (!q.n++ && !c.solo) this.ask(p, 'cried', `“${q.t}”`);
  }
  /** One wish each, down a well. The other one only gets to know that there is one, until the night is over. */
  private wish(p: number, text: string): string | null {
    const r = this.c.run, t = short(text, 40), T = story.together.wish; const m = r?.scene.map; if (!r || !m || r.battle || !m.tiles.some((q, i) => q.o === 'well' && dist(this.hero(p), { x: i % m.w, y: Math.floor(i / m.w) }) <= 2)) return 'There’s no well here'; if (!t) return 'Empty'; if (r.wish?.[p]) return 'One each'; (r.wish ??= [null, null])[p] = t;
    this.ev.push({ e: 'toast', text: this.c.solo ? T.made : T.told.replaceAll('{a}', this.c.players[p]!.name), own: { [p]: T.made }, icon: 'star' }); if (r.wish.every(Boolean)) this.ev.push({ e: 'toast', text: T.both, icon: 'star' }); return null;
  }
  /** The best thing that anybody shouted tonight, and the last one to hear it. Guardians count for more. */
  private quoted(u: Unit, d: Unit) { const r = this.c.run!, q = this.c.meta.cry?.[u.owner]; if (!q || u.kind !== 'hero' || u.team !== 0 || this.loud[u.owner] !== `${r.n}:${r.battle?.turn}` || (r.quote?.boss && !d.boss)) return; r.quote = { p: u.owner, t: q.t, foe: culprit(d.name.split(',')[0]), ...(d.boss ? { boss: true } : {}) }; }
  /** Neither of them has written anything for the other one yet. The first fire is a good place for it, and then both are asked at once. */
  private wordless() { const c = this.c, r = c.run!; if (c.solo || r.flags.quiet || !c.players.every(q => q?.online && !q.dozing)) return; const l = [0, 1].filter(p => !c.meta.cry?.[1 - p]); if (!l.length) return; r.flags.quiet = 1; l.forEach(p => this.ask(p, 'quiet')); }
  /** Each of them writes it for the other one's hero. */
  private cry(p: number, text: unknown): string | null {
    const c = this.c, to = c.solo ? p : 1 - p, t = short(text, 40), T = story.together.cry, n = (i: number) => c.players[i]?.name || ''; if (!t) return 'Empty'; if (!c.players[to]) return null;
    (c.meta.cry ??= {})[to] = { t, n: 0 }; delete this.loud[to]; this.ev.push({ e: 'toast', text: T.told.replaceAll('{a}', n(p)), own: { [p]: c.solo ? `“${t}”` : T.kept.replaceAll('{b}', n(to)) }, icon: 'shout' }); return null;
  }
  /** Did they promise this before setting out? */
  private vow(id: string) { return !!this.run.vows?.includes(id); }
  private make(id: string, lvl: number, p: Pt, elite = false): Unit { const e = makeEnemy(id, Math.max(1, lvl - (this.run.area === 2 && !this.run.deep && ENEMIES[id].area < 2 && !ENEMIES[id].boss ? 1 : 0)) /* a little out of its depth */, p, this.uid('e'), this.run.diff, elite); if (!e.boss && this.vow('swift')) { e.base.spd += 1; e.base.mov += 1; } if (this.run.odd === 'loud') e.hp = e.base.hp = Math.round(e.base.hp * 1.15); return e; }
  /** Gold that turns up along the way. */
  private found(n: number) { const g = this.vow('purse') ? Math.ceil(n / 2) : n; this.run.gold += g; return g; }
  /** Doing things for each other fills the gauge they share. It keeps between fights. */
  /** Something done for the other player's people, and not for one's own glory: they say thanks. */
  private prepare(c: Ctx, u: Unit, id: string, to: Pt) {
    const sk = SKILLS[id]; if (!sk?.quick || this.c.solo) return; const l = area(c, sk, u, sk.shape.startsWith('self') ? u : to), o = c.units.find(q => q.team === 0 && q.owner !== u.owner && alive(q) && l.some(p => p.x === q.x && p.y === q.y));
    if (!o || sk.target === 'enemy' || (u.flags ??= {}).kind) return; u.flags.kind = 1; this.charge(CHARGE.prep); this.ev.push({ e: 'say', u: o.id, text: this.line(story.together.thanks) });
  }
  private charge(n: number) { const r = this.run, was = r.spark || 0; if (!r.battle || was >= SPARK) return; r.spark = Math.min(SPARK, was + n); if (r.spark >= SPARK) this.ev.push({ e: 'toast', text: r.solo ? 'Together is ready: two of your people can attack as one' : 'Together is ready: the two of you can attack as one', icon: 'link', tip: 'chispa' }); }
  private count(p: number, k: string, n: number, max = false, quiet = false) { if (CHARGE[k] && !quiet) this.charge(CHARGE[k]); const b = ((this.run.stats.by ??= {})[p] ??= {}); b[k] = max ? Math.max(b[k] || 0, n) : (b[k] || 0) + n; for (const d of Object.values(KEEPS)) if (d.k === k && Object.values(this.run.stats.by).reduce((s, q) => (max ? Math.max(s, q[k] || 0) : s + (q[k] || 0)), 0) >= d.n!) this.keep(d.id); this.dared(p, k); }
  /** A keepsake belongs to the whole group and is found once. Each one leaves a few echoes, and some come with a hat. */
  private keep(id: string, late?: number) {
    const m = this.c.meta, d = KEEPS[id]; if (!d || m.keeps?.includes(id)) return; (m.keeps ??= []).push(id); (this.run.kept ??= []).push(id); m.ecos += KEEP_ECHOES;
    this.ev.push({ e: 'toast', text: `Keepsake: ${d.name}${d.hat ? `. New hat: ${HATS[d.hat].name}` : ''}`, icon: d.icon, keep: id, ...(late ? { late } : {}) });
  }
  online(p: number) { return !!this.c.players[p]?.online; }
  /** Lasting choices wait much longer than units do: a phone in a pocket is not a player who left. */
  here(p: number) { const s = this.c.players[p]; return !!s && (!!s.online || !s.gone); }
  /** Reaching somebody just as a blow lands. The phone is the judge of that, so it is worth little and never changes the blow. */
  private brace(p: number, id: string) {
    const b = this.run?.battle, u = this.run?.units.find(q => q.id === id && q.team === 0), was = b?.once?.['got' + p] || 0; if (!b || !u) return null; const n = Math.floor(was / 10) === b.turn ? was % 10 : 0; if (n >= BRACES) return null;
    (b.once ??= {})['got' + p] = b.turn * 10 + n + 1; this.count(p, 'caught', 1); this.ev.push({ e: 'brace', p, u: id }); return null;
  }
  /** Once per fight, whoever has already moved can spur the other one on. */
  private cheer(p: number) {
    const r = this.run, b = r.battle; if (!b || b.phase !== 0 || this.c.solo || b.cheered?.includes(p) || r.units.some(u => u.team === 0 && u.owner === p && alive(u) && !u.acted)) return;
    const to = r.units.filter(u => u.team === 0 && u.owner !== p && alive(u) && !u.acted).sort((x, y) => +(y.kind === 'hero') - +(x.kind === 'hero'))[0]; if (!to) return;
    (b.cheered ??= []).push(p); this.count(p, 'cheer', 1); addStatus(this.ctx(), to, 'cheer', 1); this.ev.push({ e: 'float', u: to.id, text: '+15 hit, +15 crit' });
  }
  private spoken: string[] = [];
  /** Any of these but the last one: when two people answer at once, they don't say the same. */
  private line(l: string[]) { const at = l.map(t => this.spoken.lastIndexOf(t)), m = Math.min(...at), o = l.filter((_, i) => at[i] === m), t = o[Math.floor(Math.random() * o.length)] || l[0]; this.spoken.push(t); if (this.spoken.length > 200) this.spoken.shift(); return t; }
  /** the last messages that have come in, by the number each phone gave them */ private heard: string[] = [];
  private snap = ''; private seen = 0;
  /** An absent player's units may be led by whoever is still here. */
  controls(p: number, u: Unit) { return u.team === 0 && (u.owner === p || this.c.solo || !this.online(u.owner)); }
  hero(p: number) { return this.run.units.find(u => u.kind === 'hero' && u.owner === p)!; }
  uid(pre: string) { return pre + (++this.run.uid).toString(36); }

  /** Entry point for every player action. Returns an error message, or null. */
  handle(p: number, a: Action): string | null {
    const slot = this.c.players[p]; if (!slot) return 'You’re not in this room';
    if (Object.entries(a).some(([k, v]) => k !== 'text' && typeof v === 'string' && v in Object.prototype)) return 'That doesn’t exist'; // every table here is a plain object, and “constructor” is in all of them
    this.ev = []; if (this.c.run) this.rng = new Rng(this.run.rng); if (a.a !== 'emote') this.caughtUp(p);
    let err: string | null = null;
    const before = this.c.run ? this.c.run.battle : null;
    this.snap = JSON.stringify(this.c); const now = Date.now(); if (this.c.run) { const st = this.run.stats; st.played = (st.played || 0) + Math.min(now - (this.seen || now), 300_000); } this.seen = now; // a night away is not playing time
    try {
      const uid = (a as any).u; const u: Unit | undefined = typeof uid === 'string' && this.c.run ? this.run.units.find(z => z.id === uid) : undefined;
      setSpawner((id, l, q) => this.make(id, l, q));
      err = this.dispatch(p, slot, a, u); if (this.c.run?.battle?.tele.length) follow(this.ctx()); if (this.c.run?.battle?.hot) track(this.ctx()); this.noteFalls();
    } catch (e) { console.error('action failed', a, e); this.restore(); err = this.rescue(a); }
    if (this.c.run) this.run.rng = this.rng.s;
    if (err && !this.ev.length) return err;
    this.c.rev++; this.c.updated = Date.now();
    this.hooks.emit(this.ev);
    void before; this.hooks.save();
    return err;
  }
  /** An order that breaks is undone. If it was one that everybody waits for, the game goes on without it instead of asking for it forever. */
  private rescue(a: Action): string | null {
    const r = this.c.run, b = r?.battle, oops = 'Something went wrong with that action'; if (!r) return oops; const go = (text: string) => { this.ev.push({ e: 'toast', text }); return null; };
    if (a.a === 'vote' && r.prompt?.id === a.id) { dropPrompt(r); this.resume(); return go('That choice fell through. Carry on.'); }
    if (a.a === 'pick') { r.pending = r.pending.filter(q => q.id !== a.id); return go('That choice fell through. Carry on.'); }
    if (a.a === 'end' && b) { b.phase = 0; b.turn++; b.ended = []; b.tele = []; for (const u of r.units) { u.moved = u.acted = false; u.prev = null; } this.ev.push({ e: 'phase', p: 0, turn: b.turn }); return go('The enemies lost their turn.'); }
    return oops;
  }
  /** Picks up a saved run at a point where nothing would happen by itself: a guardian who is waiting, or a story without its last question. */
  resume() {
    const r = this.c.run; if (!r || r.battle || r.prompt || r.place !== 'dungeon') return; const n = this.node(); if (n?.kind !== 'boss') return; this.rng = new Rng(r.rng); setSpawner((id, l, q) => this.make(id, l, q));
    if (!n.cleared) this.startBattle('boss'); else if (r.area === 2 && !r.deep) r.prompt = this.storyPrompt(story.ending, 'post'); r.rng = this.rng.s;
  }
  /** A half-done action would leave the fight stuck, so everything goes back to how it was before it. */
  private restore() { const c = this.c as any, o = JSON.parse(this.snap); for (const k of Object.keys(c)) if (!(k in o)) delete c[k]; Object.assign(c, o); this.ev = []; }
  private dispatch(p: number, s: PlayerSlot, a: Action, u?: Unit): string | null {
    const c = this.c; if (s.resting && !['chat', 'rest', 'emote', 'ping', 'snow', 'clap', 'shake', 'reply', 'photo', 'posed', 'prank'].includes(a.a)) s.resting = false;
    switch (a.a) {
      case 'chat': { const t = short(a.text, 200), k = String(a.k || '').slice(0, 24); if (!t) return 'Empty'; if (k) { if (this.heard.includes(k)) return null; this.heard = [...this.heard.slice(-19), k]; } /* a phone that lost its connection sends it again, just in case */ c.chat.push({ p, text: t }); c.chat = c.chat.slice(-60); if (c.run) { const h = this.hero(p); if (h) this.ev.push({ e: 'say', u: h.id, text: t }); } return null; }
      case 'rest': s.resting = !!a.v; if (c.run && !c.solo && c.players.every(q => q?.resting && q.online)) this.keep('quiet'); return null;
      case 'hat': { const u = c.run?.units.find(q => q.id === a.u); if (!u?.look || !this.controls(p, u)) return 'That one isn’t yours'; if (a.hat && !hatOpen(c.meta, a.hat)) return 'You haven’t found that hat yet'; u.look = { ...u.look, hat: a.hat || undefined }; if (u.kind === 'hero' && s.hero) s.hero.look = { ...s.hero.look, hat: a.hat || undefined }; return null; }
      case 'fish': return this.fish(p, a.ms);
      case 'treat': return this.treat(p, a.v);
      case 'photo': if (!c.run || c.run.battle || !this.hero(p) || Date.now() - this.shot < SHUTTER + 1000) return null; this.shot = Date.now(); this.lineUp(p); this.ev.push({ e: 'photo', p, ms: SHUTTER, said: this.captions(p) }); this.keep('photo', SHUTTER + 1500); return null;
      case 'posed': {
        if (!c.run) return null; if (this.told) this.told.owed[p] = false; const go = () => { this.shot = Date.now(); this.ev.push({ e: 'snap', ms: SHUTTER - 1000 }); return null; };
        if (this.late[p]) { this.late[p] = false; return go(); } // the other one got tired of waiting, so there is nobody left to wait for
        this.pose[p] = true; if (!a.now && c.players.some((q, i) => q?.online && !q.dozing && !this.pose[i])) return null; this.late = c.players.map((q, i) => !!q && !this.pose[i]); this.pose = []; return go();
      }
      case 'prank': if (c.run && !c.solo && PRANKS.includes(a.k)) { this.asked[1 - p] = 'prank'; this.count(1 - p, 'drawn', 1); this.ev.push({ e: 'prank', p, k: a.k, ...(this.sworn[p] ? { big: true } : {}) }); } return null; // their phone asks what they think of it once the picture is out
      case 'emote': if (c.run) { const h = this.hero(p), k = String(a.k).slice(0, 12); if (h && k === 'help') { if (h.down) this.ev.push({ e: 'say', u: h.id, text: this.rng.pick(story.together.help) }, { e: 'ping', x: h.x, y: h.y, p }); return null; } if (h && k === 'mine') { if (alive(h) && c.run.battle?.hot?.u) this.ev.push({ e: 'say', u: h.id, text: this.rng.pick(story.together.hot.here) }); return null; } if (h) this.ev.push({ e: 'emote', u: h.id, k }); if (k === 'star') this.cheer(p); if (k === 'clock' && h) this.hurry(p, h); } return null;
      case 'tear': { const q = c.run?.pending.find(z => z.id === a.id); if (q && (q.player === p || c.solo)) q.open = true; return null; }
      case 'point': { const q = c.run?.pending.find(z => z.id === a.id); if (!q || q.player === p || c.solo || !q.options.some(o => o.id === a.opt)) return null; q.tip = a.opt; this.ev.push({ e: 'point', p, id: q.id, opt: a.opt }); return null; } // advice, wanted or not
      case 'ping': this.ev.push({ e: 'ping', x: a.x | 0, y: a.y | 0, p }); return null;
      case 'snow': return this.snow(p, a.u);
      case 'clap': return this.clap(p);
      case 'brace': return this.brace(p, a.u);
      case 'shake': return this.shake(p, a.id);
      case 'name': { if (!DUOS[a.skill]) return 'There’s no such move'; const t = short(a.text, 22); (c.meta.names ??= {})[a.skill] = t; if (c.run && t && !c.solo) this.count(1 - p, 'named', 1); if (!t) delete c.meta.names[a.skill]; this.ev.push({ e: 'toast', text: t ? `${s.name} named it: ${t}` : `${DUOS[a.skill].name} has its old name back`, icon: 'star' }); return null; }
      case 'cry': return this.cry(p, a.text);
      case 'wish': return this.wish(p, a.text);
      case 'duel': return this.duel(p, a.ms);
      case 'reply': return this.reply(p, a.v);
    }
    if (a.a === 'without') { const o = c.players[1 - p]; if (c.solo || !o || o.online) return 'They’re here'; o.gone = true; c.players.forEach(q => q && delete q.quit); if (!this.agreed()) this.tally(); return null; } // an old question about giving up must not be answered by this
    if (c.stage === 'lobby') return this.lobby(p, s, a);
    if (c.stage === 'end') { if (a.a === 'glow') return this.glow(p, !!a.on, !!a.now); if (a.a === 'blame') return this.blame(p, a.v); if (a.a === 'sorry') return this.apologise(p, a.v); if (a.a === 'pin') return this.dictate(p, a.odd, a.wear); if (a.a === 'post') { const t = short(a.text, 120); if (!t) return 'Empty'; (c.meta.post ??= {})[p] = t; return null; } if (a.a === 'flip') return this.flip(p); if (a.a === 'stay') { if (!c.more) return 'The night is over'; s.stay = true; delete s.again; c.players.forEach(q => q && delete q.flip); if (!this.agreed()) this.ev.push({ e: 'toast', text: `${s.name} wants to stay out a little longer`, own: { [p]: '' }, icon: 'moon' }); return null; } if (a.a === 'again') { s.again = true; delete s.stay; c.players.forEach(q => q && delete q.flip); if (!this.agreed()) this.ev.push({ e: 'toast', text: `${s.name} is ready for another run`, own: { [p]: '' } }); return null; } if (a.a === 'unlock') return this.unlock(p, a.id); return 'This run is over'; }
    if (!c.run) return 'There’s no run in progress';
    if (a.a === 'abandon') { // one tap from one phone must never end the run for both
      if (a.v === false) { if (!c.players.some(q => q?.quit)) return null; c.players.forEach(q => q && delete q.quit); this.ev.push({ e: 'toast', text: `${s.name} wants to keep playing` }); return null; }
      s.quit = true; if (!this.agreed()) this.ev.push({ e: 'toast', text: `${s.name} wants to give up this run` }); return null;
    }
    if (a.a === 'act' && DUOS[a.skill] && u && this.controls(p, u) && this.jinx(u, a.skill)) return null; // also when the first of the two has just ended the turn, or the fight
    if (a.a === 'vote') return this.vote(p, a.id, a.opt, a.say);
    if (a.a === 'pick') return this.pick(p, a.id, a.opt, a.to); if (a.a === 'other') return this.other(p, a.id);
    if (a.a === 'loadout') return this.loadout(p, a, u);
    if (this.run.battle) { const l = u && u.owner !== p && !u.acted ? c.players[u.owner]?.left : null, e = this.battleAct(p, a, u); if (l && !e && u!.acted) l.moves++; return e; }
    return this.exploreAct(p, a, u);
  }
  /** What they still had up their sleeves when it all went dark: one thing to do differently next time. */
  private regret(): Pick<EndInfo, 'tip' | 'idle'> {
    const r = this.run, T = story.together.next, n = r.bag.filter(i => ITEMS[i.id]?.use?.heal && ITEMS[i.id].use!.heal! > 5).length;
    const k = r.bag.some(i => ITEMS[i.id]?.use?.revive) ? 'feather' : (r.spark || 0) >= SPARK ? 'spark' : n > 1 ? 'potion' : null; return k ? { idle: k, tip: T[k].replaceAll('{n}', String(n)) } : {};
  }
  /** After a lost run, each of them says in secret whose fault it was, and then they compare. 0 is their own, 1 the other one's, 2 nobody's in here. */
  private blame(p: number, v: number): string | null {
    const c = this.c, e = c.end, T = story.together.blame; if (!e || c.solo || e.fault || ![0, 1, 2].includes(v)) return null; (e.blame ??= c.players.map(() => null))[p] = v; const [x, y] = e.blame; if (x === null || y === null || x === undefined || y === undefined) return null;
    const foe = e.idle ? story.together.idle[e.idle] : e.by, n = c.players.map(q => q!.name), who = (i: number) => (e.blame![i] === 2 ? 2 : e.blame![i] === 0 ? i : 1 - i), [a, b] = [who(0), who(1)], out = (k: keyof typeof T, i: number) => T[k].replace(/\{a\}/g, n[i]).replace(/\{b\}/g, n[1 - i]).replace(/\{foe\}/g, foe || 'the dark').replace(/(^|[.!?…]”? )([a-z])/g, (_, z, l) => z + l.toUpperCase());
    if (e.win || e.home) { // after a good night there is something else to settle: who carried whom
      const C = story.together.carry, say = (k: keyof typeof C, i: number) => C[k].replace(/\{a\}/g, n[i]).replace(/\{b\}/g, n[1 - i]); e.fault = a === 2 && b === 2 ? C.theirs2 : a === 2 ? say(b === 1 ? 'noble' : 'sneaky', 0) : b === 2 ? say(a === 0 ? 'noble' : 'sneaky', 1) : a === b ? say('agree', a) : say(x === 0 ? 'both' : 'cross', 0); return null;
    }
    delete c.meta.guilty; if (a === 2 && b === 2) e.fault = out(foe ? 'theirs2' : 'none', 0); else if (a === 2 || b === 2) { const g = a === 2 ? b : a, by = a === 2 ? 1 : 0; e.fault = out(g === by ? 'noble' : 'sneaky', by); } else if (a === b) { e.fault = out('agree', a); c.meta.guilty = a; delete c.meta.sorry; } else e.fault = out(x === 0 ? 'both' : 'cross', 0);
    return null;
  }
  /** One last thing before the last page of a won run. It takes both of them, at the same time. */
  private glow(p: number, on: boolean, now: boolean): string | null { const e = this.c.end; if (!e?.win || e.lit) return null; if (!on && e.glow?.[p] && !this.c.solo) { (e.let ??= [0, 0])[p]++; this.ev.push({ e: 'toast', text: `${this.c.players[p]!.name} let go!`, own: { [p]: '' }, icon: 'lantern' }); } (e.glow ??= [])[p] = on; if (now || (on && this.voters().every(i => e.glow![i]))) { e.lit = true; delete e.glow; } return null; }
  /** Giving up and starting again take everybody who is still around. Somebody may also leave after the other one has asked. */
  private agreed(): boolean {
    const c = this.c, v = this.voters().map(i => c.players[i]!); if (!v.length) return false;
    if (c.stage === 'run' && c.run && v.every(q => q.quit)) { this.finish(false); return true; }
    if (c.stage === 'end' && c.more && v.every(q => q.stay)) { this.nightfall(); return true; }
    if (c.stage === 'end' && v.every(q => q.again)) { delete c.more; c.stage = 'lobby'; c.end = null; c.run = null; c.players.forEach(q => { if (q) { q.ready = false; delete q.again; delete q.stay; delete q.flip; } }); return true; }
    return false;
  }
  /** One wants to stay out and the other one wants a new night. If both of them say so, a snowball decides. */
  private flip(p: number): string | null {
    const c = this.c, [a, b] = c.players, T = story.more.split; if (c.solo || !c.more || !a || !b || !(a.stay && b.again || a.again && b.stay)) return null;
    c.players[p]!.flip = true; if (!a.flip || !b.flip) return null; const w = this.rng.int(0, 1), out = !!c.players[w]!.stay; c.players.forEach(q => { delete q!.flip; delete q!.stay; delete q!.again; if (out) q!.stay = true; else q!.again = true; });
    this.ev.push({ e: 'toast', text: T.won.replace(/\{a\}/g, c.players[w]!.name).replaceAll('{b}', c.players[1 - w]!.name), icon: 'snow' }); this.agreed(); return null;
  }
  /** Somebody's phone went quiet. When it comes back, they hear what happened to them in the meantime. */
  bookmark(p: number) { const s = this.c.players[p], r = this.c.run; if (!s || !r || s.left) return; s.left = { at: Date.now(), gold: r.gold, rooms: r.stats.rooms, taken: this.done(p, 'taken'), kills: this.done(p, 'kills'), moves: 0 }; }
  /** Real life calls, and they say so before they go. */
  off(p: number, k: unknown): Ev[] { const s = this.c.players[p]!, T = story.together.brb, d = T.signs.find(q => q.k === k); if (!d || s.brb?.k === d.k) return []; /* the phone says it again every time it finds the line */ s.brb = { k: d.k, at: Date.now() }; this.bookmark(p); return [{ e: 'toast', text: `${d.is.replaceAll('{a}', s.name)}${this.c.run?.battle ? ' ' + T.yours : ''}`, own: { [p]: '' }, icon: 'clock' }]; }
  /** And the sign comes down. */
  back(p: number): Ev[] { const s = this.c.players[p], b = s?.brb, d = b && story.together.brb.signs.find(q => q.k === b.k); if (!b) return []; delete s!.brb; const m = Math.max(0, Math.round((Date.now() - b.at) / 60_000)); if (this.c.run && m) this.count(p, 'brb', Math.min(m, 600)); const fed = b.k === 'dinner' && m >= 5 && this.c.run && !this.c.solo; if (fed) this.asked[p] = 'dinner'; return d ? [...(fed ? [{ e: 'reply', p, k: 'dinner' } as Ev] : []), { e: 'toast', text: d.back.replaceAll('{a}', s!.name).replaceAll('{t}', m < 1 ? 'a moment' : m < 60 ? `${m} ${m === 1 ? 'minute' : 'minutes'}` : `${Math.floor(m / 60)} h ${m % 60} min`), own: { [p]: '' } }] : []; }
  /** Whoever comes back shakes the snow off. */
  thaw(p: number): Ev[] { const r = this.c.run, h = r && !this.c.solo ? this.hero(p) : undefined; if (!h?.flakes) return []; const full = h.flakes === BURIED, by = this.c.players[1 - p]?.name || 'Somebody', T = story.together.sleeper; delete h.flakes; return [{ e: 'snow', u: h.id, to: h.id, hit: true }, { e: 'say', u: h.id, text: this.line(T.back) }, ...(full ? [{ e: 'toast', text: `${this.c.players[p]!.name} is awake`, own: { [p]: T.done.replaceAll('{a}', by) }, icon: 'snow' } as Ev] : [])]; }
  /** That phone was only dozing: everything has reached it by itself. */
  caughtUp(p: number) { if (this.told?.once) this.told.owed[p] = false; }
  /** What a phone that was closed or reloaded in the middle of a guardian's last words still has to see. Only for that phone. */
  missed(p: number): Ev[] { const t = this.told; if (!t || !this.c.run || this.c.run.battle || !t.owed[p] || Date.now() - t.at >= 600_000) return []; if (t.once) t.owed[p] = false; return t.ev; }
  welcome(p: number): Ev[] {
    const c = this.c, s = c.players[p], l = s?.left, r = c.run; if (!s || !l) return []; delete s.left; if (!r || c.solo || (Date.now() - l.at < AWAY && !l.moves)) return []; const who = c.players[1 - p]!.name, n = (k: number, one: string, many: string) => (k === 1 ? one : many.replace('#', String(k))), out: string[] = [];
    const rooms = r.stats.rooms - l.rooms, taken = this.done(p, 'taken') - l.taken, kills = this.done(p, 'kills') - l.kills, gold = r.gold - l.gold; if (rooms > 0) out.push(n(rooms, 'went on to the next place', 'went on to # more places')); if (l.moves) out.push(n(l.moves, 'moved your people once', 'moved your people # times')); if (taken > 0) out.push(`got them hit for ${taken}`); if (kills > 0) out.push(n(kills, 'beat an enemy in your name', 'beat # enemies in your name')); if (gold < 0) out.push(`spent ${-gold} gold`); else if (gold > 0) out.push(`made ${gold} gold`);
    if (l.moves) this.asked[p] = 'minded';
    return [...(l.moves ? [{ e: 'reply', p, k: 'minded' } as Ev] : []), { e: 'back', p, text: out.length ? `${who} ${out.length > 1 ? out.slice(0, -1).join(', ') + ' and ' + out.at(-1) : out[0]}.` : `${who} didn’t touch a thing. Probably.` }];
  }
  // ───────── lobby ─────────
  private unlock(p: number, id: string) { const d = UNLOCKS[id], m = this.c.meta; if (!d || d.gift) return 'Not available'; if (m.unlocks.includes(id)) return null; /* the other one was faster */ if (m.ecos < d.cost) return 'Not enough echoes'; m.ecos -= d.cost; m.unlocks.push(id); this.ev.push({ e: 'toast', text: this.c.solo ? `Unlocked: ${d.name}` : `${this.c.players[p]!.name} unlocked ${d.name}`, own: { [p]: `Unlocked: ${d.name}` }, icon: 'lantern' }); return null; }
  /** The plan has changed, so the other one has to agree again. */
  private ruled?: { p: number; at: number };
  private again(p: number) { this.ruled = { p, at: Date.now() }; this.c.players.forEach((q, i) => { if (q && i !== p) q.ready = false; }); }
  /** Snowballs while they get ready: nothing else to do with your hands. */
  private pelt(p: number, s: PlayerSlot): string | null {
    const o = this.c.players[1 - p], now = Date.now(), T = story.together.waiting; if (!o || this.c.solo || now - (this.thrown[p] || 0) < 450) return null; this.thrown[p] = now; this.ev.push({ e: 'lob', p: 1 - p });
    if ((o.snow = Math.min(CAPPED, (o.snow || 0) + 1)) === CAPPED && !this.capped[1 - p]) { this.capped[1 - p] = true; this.ev.push({ e: 'toast', text: T.done.replaceAll('{a}', o.name), own: { [1 - p]: T.you }, icon: 'snow' }); } return null;
  }
  private capped = [false, false];
  private lobby(p: number, s: PlayerSlot, a: Action): string | null {
    const c = this.c;
    if (a.a === 'unlock') return this.unlock(p, a.id);
    if (a.a === 'rumor') { const m = c.meta; if (!SETS[a.v] || !m.runs) return null; const note = m.cards?.find(q => q.id === m.card); if ((note || m).word === a.v) return null; if (m.ecos < RUMOR) return 'Not enough echoes'; m.ecos -= RUMOR; (note || m).word = a.v; this.ev.push({ e: 'toast', text: `${s.name} has been telling people about ${SETS[a.v].name}`, own: { [p]: `By tonight everybody will be talking about ${SETS[a.v].name}` }, icon: 'chat' }); return null; }
    if (a.a === 'night') {
      const m = c.meta, k = m.cards?.find(q => q.id === a.id), say = (text: string, own: string, icon: string) => this.ev.push({ e: 'toast', text: c.solo ? own : text, own: { [p]: '' }, icon }); /* whoever does it can see it on the door */ if (!m.cards) return 'Not yet';
      if (a.deal) { if (m.ecos < OTHER_NIGHT) return 'Not enough echoes'; m.ecos -= OTHER_NIGHT; this.pin(); this.again(p); say(`${s.name} has pinned other notes to the door`, 'There are other notes on the door', 'feather'); return null; }
      if ((a.id || undefined) === m.card || (a.id && !k)) return null; if (k) { m.card = k.id; m.cardBy = p; } else { delete m.card; delete m.cardBy; }
      this.again(p); const o = k && ODDS[k.odd], t = k ? `${o!.name}, for ${noteFor(k)}` : story.night.card.none; say(k ? `${s.name} has picked a note: ${t}` : `${s.name} wants just a night`, t, o?.icon || 'moon'); return null;
    }
    if (a.a === 'diff') { const v = Math.max(0, Math.min(2, a.v | 0)); if (v === c.diff) return null; c.diff = v; this.again(p); if (!c.solo) this.ev.push({ e: 'toast', text: `${s.name} picked ${['Relaxed', 'Normal', 'Hard'][v]}`, own: { [p]: ['Relaxed', 'Normal', 'Hard'][v] }, icon: 'star' }); return null; }
    if (a.a === 'vow') { if (!VOWS[a.id] || !c.meta.wins) return 'Not yet'; const on = !c.vows?.includes(a.id); c.vows = on ? [...(c.vows || []), a.id] : c.vows!.filter(v => v !== a.id); if (on) (c.vowBy ??= {})[a.id] = p; else delete c.vowBy?.[a.id]; this.again(p); this.ev.push({ e: 'toast', text: `${s.name} ${on ? 'adds' : 'takes back'} a vow: ${VOWS[a.id].name}`, icon: VOWS[a.id].icon }); return null; }
    if (a.a === 'hero') {
      const h = a.hero, d = PROFS[h?.prof]; if (!d || !SPECIES[h.look?.species] || !PERSONALITIES[h.personality] || !BACKGROUNDS[h.background]) return 'Your character isn’t finished';
      if (d.unlock && !c.meta.unlocks.includes(d.id)) return 'That profession is still locked';
      const n = short(h.name); if (!n) return 'Your character needs a name';
      const k = (v: number, m: number) => Math.max(0, Math.min(m, v | 0));
      const was = JSON.stringify(s.hero); s.hero = { name: n, pronoun: (['el', 'ella', 'elle'] as const).includes(h.pronoun) ? h.pronoun : 'elle', prof: h.prof, personality: h.personality, background: h.background, look: { species: h.look.species, skin: k(h.look.skin, 7), hair: k(h.look.hair, 7), hairColor: k(h.look.hairColor, 9), c1: k(h.look.c1, 9), c2: k(h.look.c2, 9), ...(h.look.hat && hatOpen(c.meta, h.look.hat) ? { hat: h.look.hat } : {}) }, ...(h.alt && c.meta.unlocks.includes('callings') ? { alt: true } : {}) };
      if (JSON.stringify(s.hero) !== was) s.ready = false; return null;
    }
    if (a.a === 'comp') { if (a.comp === 'none' && !c.solo) { s.comp = null; s.alone = true; s.ready = false; return null; } if (!COMPS[a.comp]) return 'That doesn’t exist'; if (!compOpen(c.meta, a.comp)) return 'They’re not ready to come yet'; const free = (id: string) => compOpen(c.meta, id) && !c.players.some((q, i) => i !== p && q?.comp === id), id = free(a.comp) ? a.comp : a.any ? Object.keys(COMPS).find(free) : null; if (!id) return 'They’re already going with the other player'; s.comp = id; delete s.alone; s.ready = false; return null; }
    if (a.a === 'ready') {
      if (a.v && (!s.hero || !(s.comp || s.alone))) return 'Create your character and pick a companion first'; const q = this.ruled; if (a.v && a.seen !== undefined && q && q.p !== p && Date.now() - q.at < 3000 && a.seen !== rules(c)) { this.ev.push({ e: 'toast', text: '', own: { [p]: `${c.players[q.p]?.name || 'Somebody'} has just changed the plan. Still ready?` }, icon: 'flag' }); return null; } /* the other one changed the rules while this was on its way, and nobody is ready for what they haven't seen */ s.ready = !!a.v;
      if (c.players.every(q => q && q.ready && q.hero && (q.comp || q.alone))) this.startRun();
      return null;
    }
    return 'The run hasn’t started yet';
  }
  private heroUnit(h: { name: string; prof: string; look: any; pronoun: any; personality?: string; alt?: boolean }, owner: number, kind: 'hero' | 'comp', comp?: string): Unit {
    const early = kind === 'hero' && this.c.meta.unlocks.includes('callings'), d = PROFS[h.prof], base = { ...d.base } as Stats, sp = SPECIES[h.look.species], st = h.alt ? d.alt.start : d.start;
    for (const [k, v] of Object.entries(sp.mods)) (base as any)[k] += v;
    const pm: Record<string, Stat> = { valiente: 'str', prudente: 'def', compasivo: 'res', ambicioso: 'skl', curioso: 'mag' }; if (h.personality) base[pm[h.personality]]++;
    const u: Unit = { id: this.uid(kind === 'hero' ? 'h' : 'c'), name: h.name, team: 0, owner, kind, prof: h.prof, species: h.look.species, aspect: d.aspect, look: h.look, pronoun: h.pronoun, personality: h.personality, comp, lvl: 1, xp: 0, base, hp: 1, mp: 1, x: 0, y: 0, f: 0, gear: { weapon: { uid: this.uid('i'), id: d.weapon } }, skills: [...st], known: [...st], ...(early ? { reaction: d.reaction } : {}), uses: {}, passives: [], knownReactions: early ? [d.reaction] : [], st: [], moved: false, acted: false, down: false, trust: 0, flags: {} };
    u.hp = maxHp(u); u.mp = maxMp(u); return u;
  }
  /** One fight a day, the same for whoever asks: who goes, what they carry and who is waiting for them only depend on the date. Nothing of it touches the game that they share. */
  static daily(day: string, name: string, hooks: Hooks): Session {
    const seed = hashStr('the fight of ' + day), kind = (['fight', 'elite', 'fight'] as const)[seed % 3], goal = kind === 'elite' ? 'rout' : seed % 3 ? 'seals' : 'rout';
    for (let go = 0; ; go++) {
      const c = newCampaign('DAILY', true), s = new Session(c, { ...hooks, salt: seed + go }), R = new Rng(seed + go), us = R.shuffle(Object.keys(COMPS)).slice(0, 3), [a, done] = R.pick([[0, 2], [0, 3], [1, 1], [1, 2], [2, 0], [2, 1]]);
      c.diff = 1; c.meta.runs = 6; c.players[0] = { name, token: '', hero: { ...COMPS[us[0]] }, comp: us[1], ready: true, online: true }; s.startRun(); const r = s.run; r.vows = undefined; delete r.odd; r.bag = []; r.flags = { road: 1 };
      r.units = us.map((id, i) => s.heroUnit({ ...COMPS[id] }, 0, i ? 'comp' : 'hero', id)); r.area = a; const settle = () => { for (let i = 0; r.pending.length && i < 99; i++) { const q = r.pending[0]; if (s.pick(0, q.id, R.pick(q.options).id)) r.pending.shift(); } }; r.pending = [];
      for (let i = [1, 7, 13][a] + done; i > 1; i--) { r.units.forEach(u => s.levelUp(u)); settle(); }
      const sets = R.shuffle(Object.keys(SETS)); r.units.forEach((u, i) => Object.values(ITEMS).filter(d => d.set === sets[i] && d.kind !== 'weapon').slice(0, i ? a : 3).forEach(d => { const it = { uid: s.uid('i'), id: d.id }; r.bag.push(it); s.equip(u, it); }));
      r.bag = []; for (const id of ['pocion', 'eter', R.pick(['petardo', 'galleta', 'antidoto'])]) s.give(id); s.startArea(); r.pending = []; r.prompt = null; r.spark = SPARK / 2; r.units.forEach(u => { u.hp = maxHp(u); u.mp = maxMp(u); });
      const rooms = r.floor!.rooms, there = rooms.find(q => q.kind === kind); rooms.filter(q => q !== there && ['fight', 'elite'].includes(q.kind)).slice(0, done).forEach(q => { q.cleared = q.visited = true; }); s.ev = []; if (there) s.enterRoom(there.id, null);
      if (go > 60 ? r.battle : r.battle?.obj.k === goal && !r.battle.coming && r.units.filter(u => u.team).length < 5) { c.daily = { day }; delete r.battle!.secret; delete r.battle!.challenge; s.rng = new Rng(seed); s.run.rng = s.rng.s; s.ev = s.ev.filter(e => e.e !== 'cine' && e.e !== 'toast'); return s; }
    }
  }
  private startRun() {
    const c = this.c; delete c.more; const seed = (hashStr(c.code) ^ (c.meta.runs * 7349 + 11) ^ (this.hooks.salt ?? Date.now() & 0xffffff)) >>> 0; c.meta.runs++;
    this.rng = new Rng(seed);
    c.run = { n: c.meta.runs, seed, rng: this.rng.s, area: 0, place: 'refuge', diff: c.diff, ...(c.vows?.length ? { vows: [...c.vows] } : {}), solo: c.solo, gold: 40, bag: [], flags: {}, units: [], floor: null, room: 'refuge', scene: refugeScene(0), battle: null, prompt: null, pending: [], journal: [], shop: {}, seenEvents: [], stats: { kills: 0, dmg: 0, best: 0, turns: 0, rooms: 0, time: Date.now() }, uid: 0, talk: {} };
    const r = c.run, un = c.meta.unlocks; c.stage = 'run';
    c.players.forEach((s, i) => { if (!s) return; s.ready = false; const h = s.hero!; r.units.push(this.heroUnit(h, i, 'hero')); if (h.background === 'aldea') this.give('pocion', 2); if (h.background === 'caravana') r.gold += 40; if (h.background === 'templo') this.give('pluma'); if (h.background === 'feria') { this.give('petardo', 2); this.give('galleta'); } });
    c.players.forEach((s, i) => { const d = s?.comp && COMPS[s.comp]; if (d) r.units.push(this.heroUnit({ ...d }, i, 'comp', d.id)); else if (s) { const h = this.hero(i); h.flags!.lone = 1; h.hp = maxHp(h); } });
    if (c.solo) { const o = this.rng.pick(Object.keys(COMPS).filter(k => compOpen(c.meta, k) && k !== c.players[0]!.comp)); r.units.push(this.heroUnit({ ...COMPS[o] }, 0, 'comp', o)); }
    this.give('pocion', 2); if (un.includes('bolsa')) r.gold += 50; if (un.includes('botiquin')) { this.give('pocion', 2); this.give('pluma'); }
    r.flags.fav = this.rng.int(0, 1023); if (c.meta.guilty !== undefined && !c.solo) { const g = this.hero(c.meta.guilty); if (g && !c.meta.sorry) g.silly = 'ears'; } if (c.meta.fool !== undefined && !c.solo) { const g = this.hero(c.meta.fool); if (g && !g.silly) g.silly = 'moustache'; } if (c.meta.word && SETS[c.meta.word]) r.word = c.meta.word;
    const note = c.meta.cards?.find(q => q.id === c.meta.card); if (note) { r.card = { ...note }; r.word = note.word; if (note.vow && !r.vows?.includes(note.vow)) (r.vows ??= []).push(note.vow); } const by = c.meta.cardBy;
    if (note || (!c.meta.cards && c.meta.odd && ODDS[c.meta.odd])) { r.odd = note ? note.odd : c.meta.odd!; (c.meta.odds ??= []).push(r.odd); } delete c.meta.odd; delete c.meta.card; delete c.meta.cardBy;
    this.enterRefuge(0);
    c.players.forEach((s, i) => { if (s) { this.relic(i, story.texts.gift); if (un.includes('cocina')) this.dinner(i); } }); r.flags.road = 1; this.promised(note?.vow, by);
    this.dressed(); c.players.forEach((s, i) => { if (s && (s.snow || 0) >= CAPPED && !this.hero(i).silly) this.hero(i).silly = 'snowman'; if (s) delete s.snow; }); this.swapped(); const open: Ev = { e: 'cine', lines: [...this.prologue(), ...this.letters()] }; this.ev.push(open); if (r.odd) this.ev.push({ e: 'toast', text: `Tonight: ${ODDS[r.odd].name}. ${ODDS[r.odd].desc}`, icon: ODDS[r.odd].icon }); if (r.card) this.ev.push({ e: 'toast', text: `${story.night.card.far[r.card.far - 1]}: ${noteFor(r.card)}`, icon: 'star' }); if (c.meta.runs > 1) this.told = { at: Date.now(), ev: [open], owed: c.players.map(() => true), once: true }; this.sorry();
    r.journal.push(story.texts.start);
  }
  /** The last forge before the end knows how to do something the others don’t. */
  private get forge() { const r = this.run; return r.place === 'refuge' && (r.area === 2 || !!r.deep); }
  /** What the village has by now, bought or won. */
  private treats() { const m = this.c.meta; return [...m.unlocks, ...(m.prizes || [])]; }
  /** Three ways to spend the next night, one for each guardian. The one that went wrong stays up. */
  private pin(old?: Card, lost?: string) {
    const m = this.c.meta, got = [...(m.prizes || [])], odds = [...(m.odds || [])], words = Object.keys(SETS), out: Card[] = [];
    for (const far of [1, 2, 3]) {
      if (old?.far === far) { const { done: _, ...note } = old as Card & { done?: number }; out.push({ ...note, prize: got.includes(old.prize) ? 'echoes' : old.prize }); continue; }
      const odd = this.drawn([...odds, ...out.map(q => q.odd), ...(old ? [old.odd] : [])]), word = this.rng.pick(words.filter(k => !out.some(q => q.word === k))), l = Object.values(PRIZES).filter(z => z.far === far && !got.includes(z.id)).map(z => z.id), hard = Object.values(VOWS).filter(v => !v.soft);
      out.push({ id: 'n' + this.rng.int(0, 1e9), odd, word, ...(far === 3 && m.wins ? { vow: this.rng.pick(hard).id } : {}), far, prize: far === 3 && lost ? lost : l.length ? this.rng.pick(l) : 'echoes' });
    }
    m.cards = out; delete m.card; delete m.cardBy;
  }
  /** One of the notes for the next night can be written by one of them, for the other one. It takes the place of one that was there. */
  private dictate(p: number, odd: string, wear: string): string | null {
    const c = this.c, m = c.meta, o = ODDS[odd]; if (c.solo || !m.cards || !c.players[1 - p]) return 'Not yet'; if (!Object.hasOwn(ODDS, odd) || o.old || !Object.hasOwn(story.night.card.wears, wear)) return 'That isn’t on offer'; if (m.cards.some(k => k.from === p)) return 'You’ve already left a note';
    const k = m.cards.find(q => q.far === p + 1 && q.from === undefined) || m.cards.find(q => q.from === undefined); if (!k) return 'There’s no room left on the door'; Object.assign(k, { id: 'n' + this.rng.int(0, 1e9), odd, from: p, wear }); this.ev.push({ e: 'toast', text: story.night.card.wrote.replaceAll('{a}', c.players[p]!.name), own: { [p]: '' }, icon: 'feather' }); return null;
  }
  /** Whoever got a note from the other one looks the part until that guardian falls. */
  private dressed() { const k = this.run.card; if (!k?.wear || k.done || k.from === undefined || this.c.solo || !this.c.players[1 - k.from]) return; const u = this.hero(1 - k.from); if (!u.boot) u.silly = k.wear; }
  /** The guardian that the note asked for is behind them. */
  private paid(far: number) {
    const r = this.run, k = r.card, m = this.c.meta, T = story.night.card; if (!k || k.done || r.deep || far < k.far) return; k.done = 1; const P = PRIZES[k.prize], n = NOTE_ECHOES[k.far - 1]; if (P) (m.prizes ??= []).push(P.id); else m.ecos += n;
    const name = P ? P.name : `${n} echoes`; r.journal.push(`The note on the door kept its word: ${name[0].toLowerCase() + name.slice(1)}.`); this.ev.push({ e: 'banner', text: name, sub: P ? (P.home ? T.home : T.hat) : T.echo, kind: 'set' });
  }
  /** The next rule, out of the ones they haven't had yet. Once all of them have been, they start over. */
  private drawn(not: string[]): string {
    const l = Object.values(ODDS).filter(o => !o.old && !(o.duo && this.c.solo)), left = l.filter(o => !not.includes(o.id)), m = this.c.meta; if (left.length) return this.rng.pick(left).id;
    m.odds = []; return this.rng.pick(l.filter(o => o.id !== not.at(-1))).id;
  }
  /** On some nights, each of them sets out knowing one of the other one's moves. */
  private swapped() {
    if (this.run.odd !== 'notes' || this.c.solo) return; const two = [this.hero(0), this.hero(1)], had = two.map(h => [...h.known]);
    two.forEach((h, i) => { const o = two[1 - i], l = had[1 - i].filter(k => !h.known.includes(k)), k = l.length && this.rng.pick(l); if (!k) return; this.learn(h, lesson(k)); this.ev.push({ e: 'toast', text: `${h.name} has been reading ${o.name}’s notebook: ${SKILLS[k].name}`, own: { [i]: `From ${o.name}’s notebook: ${SKILLS[k].name}` }, icon: SKILLS[k].icon }); });
  }
  /** What they wrote to each other the last time, read out before they set out. */
  private letters(): { who?: string; text: string }[] {
    const c = this.c, m = c.meta, P = story.night.post, n = (i: number) => c.players[i]?.name || '', l = Object.entries(m.post || {}).filter(([i]) => c.players[+i]); delete m.post; if (!l.length) return [];
    return [{ who: P.who, text: P.brought[m.runs % P.brought.length] }, ...l.map(([i, t]) => ({ text: (c.solo ? P.self : P.from).replace(/\{a\}/g, n(+i)).replace(/\{b\}/g, n(1 - +i)).replaceAll('{t}', () => t) }))];
  }
  /** Whoever took the blame for the last night has had time to think about it. */
  private sorry() {
    const m = this.c.meta, p = m.guilty, h = p === undefined || this.c.solo ? undefined : this.hero(p), T = story.together.sorry; if (h && m.sorry !== undefined) { if (m.sorry) this.give('galleta', 2); this.ev.push({ e: 'say', u: h.id, text: this.line(m.sorry ? T.first : T.still) }); } else if (m.fool !== undefined && !this.c.solo) this.ev.push({ e: 'say', u: this.hero(m.fool).id, text: this.line(story.night.bet.worn) }); delete m.guilty; delete m.sorry; delete m.fool;
  }
  private apologise(p: number, v: boolean): string | null { const c = this.c, m = c.meta, e = c.end, T = story.together.sorry; if (!e?.fault || m.guilty !== p || m.sorry !== undefined) return null; m.sorry = !!v; e.fault += ' ' + (v ? T.said : T.proud).replaceAll('{a}', c.players[p]!.name); return null; }
  /** Whoever makes a promise gets something for it before setting out. */
  private promised(noted?: string, by = 0) { const c = this.c, got: Record<number, number> = {}, all = [...(c.vows || [])]; if (noted && !all.includes(noted)) all.push(noted); for (const v of all) { const p = c.solo ? 0 : c.vowBy?.[v] ?? (v === noted ? by : 0); if (VOWS[v].soft || !c.players[p] || (got[p] || 0) >= VOW_GIFTS) continue; got[p] = (got[p] || 0) + 1; this.relic(p, `For your promise: ${VOWS[v].name}`); } }
  /** The names of the two of them, for texts that talk about them. Alone, it's the hero and whoever came along. */
  private named(t: string) { const c = this.c, w = c.solo ? [c.players[0]?.hero?.name, this.run.units.find(u => u.kind === 'comp')?.name] : c.players.map(p => p?.name); return t.replace(/\{a\}/g, w[0] || 'Somebody').replace(/\{b\}/g, w[1] || 'somebody else'); }
  /** How the last run went. The hours after a win don’t change that it was one. */
  private lastNight() { return this.c.meta.book?.filter(q => !q.deep).at(-1); }
  /** The first night begins with the story. After that, it begins with how the last one ended. */
  private prologue(): { who?: string; text: string }[] {
    const m = this.c.meta, B = story.back, q = this.lastNight(); if (!q) return story.intro; const l = q.ending && m.book?.at(-2)?.ending === q.ending ? B.same[m.runs % B.same.length] /* she knows how that one goes */ : q.ending ? B.won[q.ending as keyof typeof B.won] || Object.values(B.won)[0] : B.lost[Math.min(q.area, 2)][m.runs % 2];
    return l.map(x => ({ ...x, text: this.named(x.text) }));
  }
  /** What the people of the first village say depends on how the last night went. */
  private lines(id: string, usual: string[]): string[] { const q = this.lastNight(), h = q && story.back.home[id as keyof typeof story.back.home]; return h ? [...h[q.ending ? 'won' : 'lost'], ...usual] : usual; }
  // ───────── items ─────────
  give(id: string, n = 1) { for (let i = 0; i < n; i++) this.run.bag.push({ uid: this.uid('i'), id }); }
  private ownedSets(p?: number): Record<string, number> { const o: Record<string, number> = {}; const r = this.run; const add = (i?: Item) => { const s = i && ITEMS[i.id].set; if (s) o[s] = (o[s] || 0) + 1; }; r.units.forEach(u => { if (p === undefined || u.owner === p) Object.values(u.gear).forEach(add); }); r.bag.forEach(add); return o; }
  /** Gear is biased toward sets the party has already started, so combinations actually happen. */
  rollGear(p?: number, not: string[] = []): string {
    const own = this.ownedSets(p), sets = Object.keys(SETS), fav = this.run.flags.fav || 0, have = new Set([...this.run.bag.map(i => i.id), ...this.run.units.flatMap(u => Object.values(u.gear).map(g => g!.id))]);
    const kinds = new Set(this.run.units.filter(u => u.team === 0 && (p === undefined || u.owner === p)).map(u => weapon(u).stat)); // nothing that nobody could fight with
    const suits = (d: ItemDef) => { const s = d.mods?.str || 0, m = d.mods?.mag || 0; return (s > 0 && !m && !kinds.has('str')) || (m > 0 && !s && !kinds.has('mag')) ? 0.2 : 1; }; // strength for somebody who only does magic
    const pool = Object.values(ITEMS).filter(d => d.kind !== 'use' && d.tier === 1 && !not.includes(d.id) && (d.kind !== 'weapon' || !kinds.size || kinds.has(d.stat!))).map(d => ({ v: d.id, w: d.set ? (this.run.area || this.run.deep || (own[d.set] || 0) < 2 ? 1 + (own[d.set] ? 3.5 : 0) : 0.3) * /* the whole set in the first hour would leave nothing to look for */ (this.run.word === d.set ? 3 : (fav >> sets.indexOf(d.set)) & 1 ? 1.7 : 1) * (have.has(d.id) ? 0.15 : 1) * suits(d) : 0.7 * (have.has(d.id) ? 0.1 : 1) * suits(d) }));
    return this.rng.weighted(pool);
  }
  relic(p: number, title: string) {
    const r = this.run, me = this.hero(p), him = this.hero(1 - p); if (!me) return; const mine = this.pieces(p), id = this.uid('p');
    // later on, whoever has everything looks for something for the other one instead. One present at a time
    if (r.area && !this.c.solo && him && this.c.players[1 - p] && !this.c.players[1 - p]!.gone && !this.useful(p, mine) && !r.gifts?.some(g => g.from === p) && !r.pending.some(q => q.player === p && q.give)) { const his = this.pieces(1 - p); if (this.useful(1 - p, his)) { r.pending.push({ id, player: p, unit: him.id, kind: 'relic', title, options: his, give: true }); return; } }
    r.pending.push({ id, player: p, unit: me.id, kind: 'relic', title, options: this.useful(p, mine) ? mine : this.better(p, mine) });
  }
  /** Would any of these do something for that player's people? An empty place, a stronger weapon, or a set that ends up further on than the one it breaks. */
  private useful(p: number, l: Pending['options']): boolean {
    return this.run.units.some(u => u.team === 0 && u.owner === p && l.some(o => {
      const d = ITEMS[o.v], now = u.gear[d.kind as Slot], was = now && ITEMS[now.id], n = setCounts(u); if (d.kind === 'weapon' && d.stat !== weapon(u).stat) return false; if (!was) return true;
      return d.set !== was.set && d.set && n[d.set] ? n[d.set] + 1 > (was.set ? n[was.set] : 0) : !was.set && d.kind === 'weapon' && (d.might || 0) > (was.might || 0) + (now.up || 0) * 2;
    }));
  }
  /** When there's nothing new under the sun, the last of the three makes something they already wear better. */
  private better(p: number, l: Pending['options']): Pending['options'] {
    const u = this.hero(p), o = Object.values(u.gear).filter((i): i is Item => !!i && (i.up || 0) < MAX_UP).sort((a, b) => (a.up || 0) - (b.up || 0))[0]; if (!o) return l; const d = ITEMS[o.id];
    return [...l.slice(0, 2), { id: 'up', k: 'up', v: o.uid, name: `${d.name} +${(o.up || 0) + 1}`, desc: `The one that ${u.name} is wearing, only better.`, icon: d.icon }];
  }
  /** Three pieces of gear to choose from, and none of those they have just turned down. */
  private pieces(p: number, not: string[] = []): Pending['options'] {
    const ids: string[] = [], own = this.hero(p), worn = Object.values(own.gear).filter(Boolean).map(i => i!.id), w = weapon(own), kin = (id: string) => ITEMS[id].kind !== 'weapon' || (ITEMS[id].aspect === w.aspect && ITEMS[id].stat === w.stat && ITEMS[id].max === w.max), fresh = this.novices(), fits = (id: string) => ITEMS[id].kind !== 'weapon' || !!ITEMS[id].set || ITEMS[id].stat === w.stat; for (let k = 0; ids.length < 3; k++) { const id = this.rollGear(p, [...worn, ...not, ...ids]); if (fresh && k < 40 ? kin(id) : ids.length || fits(id) || k > 20) ids.push(id); } // the first one is always for the hero
    return ids.map(id => ({ id, k: 'gear', v: id, name: ITEMS[id].name, desc: ITEMS[id].desc, icon: ITEMS[id].icon }));
  }
  /** Upgrades that aren't the ones they have just turned down, as far as there are any. */
  private fresh(u: Unit, not: string[]) { let best = this.levelOptions(u); const same = (l: Pending['options']) => l.filter(o => not.includes(o.v)).length; for (let i = 0; i < 12 && same(best); i++) { const l = this.levelOptions(u); if (same(l) < same(best)) best = l; } return best; }
  /** Turning down everything there is, and seeing something else. */
  private other(p: number, id: string): string | null {
    const r = this.run, q = r.pending.find(z => z.id === id), u = q && r.units.find(z => z.id === q.unit); if (!q || !u) return 'You already chose'; if (q.player !== p && !this.c.solo && this.here(q.player)) return 'That choice isn’t yours';
    const n = (r.again ??= [0, 0]); if (!this.c.meta.unlocks.includes('dudas') || !['level', 'relic'].includes(q.kind) || n[q.player] >= SECOND) return 'This is all there is'; const l = q.kind === 'relic' ? this.pieces(q.give ? 1 - q.player : q.player, q.options.map(o => o.v)) : q.title === UNLOCKS.libro.name ? this.borrowed(u, q.options.map(o => o.v)) : q.title === UNLOCKS.ensenar.name ? [] : this.fresh(u, q.options.map(o => o.v)); if (!l.length) return 'This is all there is';
    n[q.player]++; q.options = l; delete q.tip; return null;
  }
  /** Everybody eats what the other one ordered. Whoever knows the other one well gets more out of it. */
  private dinner(p: number) {
    const c = this.c, to = this.hero(c.solo ? p : 1 - p), M = story.together.meal, dishes = this.rng.shuffle(M.dishes), l = dishes.filter(d => d.fan === to.personality), rest = dishes.filter(d => d !== l[0]); /* one of them is always the right one */ this.run.pending.push({ id: this.uid('p'), player: p, unit: to.id, kind: 'dare', title: c.solo ? M.solo : M.title.replaceAll('{b}', to.name), options: this.rng.shuffle([...l.slice(0, 1), ...rest.slice(0, 3)]).map(d => { const [k, n] = d.to.split(':'); return { id: d.id, k: 'stat', v: d.to, name: d.name, desc: `+${n} ${STATN[k as Stat]}. ${d.desc}`, icon: d.icon }; }) });
  }
  private eat(u: Unit, id: string) {
    const M = story.together.meal, d = M.dishes.find(z => z.id === id); if (!d) return; const fan = d.fan === u.personality; if (fan) this.learn(u, { id, k: 'stat', v: d.to, name: '', desc: '', icon: '' });
    this.ev.push({ e: 'say', u: u.id, text: this.line(fan ? M.fan : M.eat).replaceAll('{dish}', d.name) }); const [k, n] = d.to.split(':'); this.ev.push({ e: 'toast', text: `${fan ? `${u.name}’s favorite! ` : `${u.name}: `}+${+n * (fan ? 2 : 1)} ${STATN[k as Stat]}`, icon: d.icon });
  }
  /** An evening by the fire, and one of them knows something new. */
  private teaches(p: number) { const c = this.c, h = this.hero(p), cp = this.run.units.find(z => z.owner === p && z.kind === 'comp'), [from, to] = c.solo ? [cp, h] : [h, this.hero(1 - p)]; if (!from || !to || !c.meta.unlocks.includes('ensenar')) return null; const l = from.known.filter(s => !to.known.includes(s) && SKILLS[s]); return l.length ? { from, to, l } : null; }
  /** A skill from somebody else's trade, for runs that start differently. */
  private borrow(p: number) {
    const h = this.hero(p); this.run.pending.push({ id: this.uid('p'), player: p, unit: h.id, kind: 'level', title: UNLOCKS.libro.name, options: this.borrowed(h) });
  }
  private borrowed(h: Unit, not: string[] = []): Pending['options'] {
    const d = PROFS[h.prof], phys = d.base.str! > d.base.mag!, un = this.c.meta.unlocks, pool = Object.values(PROFS).filter(q => q.id !== d.id && (!q.unlock || un.includes(q.id))).flatMap(q => q.skills.filter(s => !h.known.includes(s) && !not.includes(s)).map(s => ({ w: q.base.str! > q.base.mag! === phys ? 3 : 1, v: s }))), out: string[] = [];
    while (out.length < 3 && pool.length) { const v = this.rng.weighted(pool); out.push(v); pool.splice(pool.findIndex(q => q.v === v), 1); }
    return out.map(lesson);
  }
  // ───────── dares ─────────
  /** Each player picks something for the other one to do before the next refuge. */
  private askDares() {
    const r = this.run, c = this.c, easy = c.meta.runs <= 1 && r.area < 2; r.dares = [];
    c.players.forEach((s, i) => { if (!s) return; const l = this.rng.shuffle(Object.values(DARES).filter(d => !(c.solo && d.duo) && !r.flags['dare_' + d.id] && (!easy || d.easy) && (d.id !== 'gap' || this.pushes(c.solo ? i : 1 - i)))).slice(0, easy ? 2 : 3), to = c.players[c.solo ? i : 1 - i]; l.forEach(d => { r.flags['dare_' + d.id] = 1; });
      if (l.length) r.pending.push({ id: this.uid('p'), player: i, unit: this.hero(i).id, kind: 'dare', title: c.solo ? 'Dare yourself' : `A dare for ${to!.name}`, options: l.map(d => ({ id: d.id, k: 'dare', v: d.id, name: d.name, desc: d.desc.replaceAll('{b}', s.name), icon: d.icon })) }); });
  }
  /** Can any of theirs send somebody flying? */
  private pushes(p: number) { return this.run.units.some(u => u.owner === p && u.team === 0 && u.known.some(s => SKILLS[s]?.push)); }
  private done(p: number, k: string) { return this.run.stats.by?.[p]?.[k] || 0; }
  private dare(by: number, id: string) {
    const r = this.run, c = this.c, d = DARES[id], to = c.solo ? by : 1 - by, n = (i: number) => c.players[i]!.name; r.dares = [...(r.dares || []).filter(q => q.to !== to), { by, to, id, at: this.done(to, d.k) }];
    if (c.solo) this.ev.push({ e: 'toast', text: `${d.name}. ${d.desc}`, icon: d.icon }); else this.ask(to, 'dare', d.desc.replaceAll('{b}', n(by))); r.journal.push(c.solo ? `You dared yourself: ${d.desc}` : `${n(by)} dared ${n(to)}: ${d.desc.replaceAll('{b}', n(by))}`);
  }
  /** Something was counted, and it may be what somebody was dared to do. Or not to do. */
  private dared(p: number, k: string) {
    for (const q of this.run.dares || []) { const d = DARES[q.id]; if (q.end || q.to !== p || d?.k !== k) continue; const n = this.done(p, k) - q.at; if (n <= 0) continue;
      if (!d.n) { q.end = 'lost'; this.ev.push({ e: 'toast', text: `${this.c.players[p]!.name} lost the dare: ${d.name}`, own: { [p]: `So much for that dare: ${d.name}` }, icon: d.icon }); } else if (n >= d.n) this.dareWon(q); else if (d.n < 10) this.ev.push({ e: 'toast', text: `${this.c.players[p]!.name}’s dare: ${n} of ${d.n}`, own: { [p]: `${d.name}: ${n} of ${d.n}` }, icon: d.icon }); }
  }
  private dareWon(q: Dare) { const r = this.run, d = DARES[q.id], g = 25 + tier(r) * 15; q.end = 'done'; r.gold += g; this.c.meta.ecos += DARE_ECHOES; this.ev.push({ e: 'toast', text: `${this.c.players[q.to]!.name} did it: ${d.name}. +${g} gold and ${DARE_ECHOES} echoes`, own: { [q.to]: `You did it: ${d.name}. +${g} gold and ${DARE_ECHOES} echoes` }, icon: d.icon, keep: 'dare' }); this.count(q.to, 'dare', 1); }
  /** The things they had to avoid count once the road is behind them. */
  private settleDares() { for (const q of this.run.dares || []) if (!q.end && DARES[q.id] && !DARES[q.id].n) this.dareWon(q); }
  /** More health, for whoever is on their feet to use it right away. */
  /** How many of them there are, standing or not: what comes at them depends on it. */
  private crew() { return this.run.units.filter(u => u.team === 0).length; }
  private sturdier(u: Unit, n: number) { u.base.hp += n; if (!u.down) u.hp += n; }
  private clampUnit(u: Unit) { u.hp = Math.min(u.hp, maxHp(u)); u.mp = Math.min(u.mp, maxMp(u)); }
  // ───────── places ─────────
  private place(sc: Scene) {
    const r = this.run; r.units = r.units.filter(u => u.team === 0);
    r.units.forEach((u, i) => { const p = sc.starts[i % sc.starts.length]; u.x = p.x; u.y = p.y; u.st = []; u.moved = u.acted = false; u.prev = null; u.flags = { ...(u.flags || {}), ultima: 0, desf: 0, esq: -1, again: 0, ups: 0, walked: 0, chill: 0, prep: 0, kind: 0 }; });
    r.units.forEach(u => { const o = sc.exits[0]; if (o) u.f = dirTo(u, sc.map ? { x: Math.floor(sc.map.w / 2), y: Math.floor(sc.map.h / 2) } : o); });
  }
  enterRefuge(i: number) {
    this.settleDares(); this.c.players.forEach(q => q && delete q.quit); const r = this.run; r.area = i; r.place = 'refuge'; r.floor = null; r.room = 'refuge' + i; r.battle = null; r.prompt = null; r.scene = refugeScene(i, this.treats());
    const ref = (story.refuges as any[])[i]; const npcs: Npc[] = ref.npcs.filter((n: any) => !r.units.some(u => u.comp && COMPS[u.comp]?.npc === n.id)).map((n: any) => ({ ...n }));
    for (const [f, n] of Object.entries(ref.extra || {})) if (r.flags[f]) npcs.push({ ...(n as any) });
    r.scene.npcs = npcs.map(n => ({ id: n.id, name: n.name, x: n.x, y: n.y, f: n.f, look: n.look, prof: n.prof, sprite: n.sprite, role: n.role })); if (!i) this.statues();
    r.units = r.units.filter(u => u.team === 0); r.units.forEach(u => { if (this.vow('hearths')) u.hp = Math.max(u.down ? 1 : u.hp, Math.ceil(maxHp(u) * 0.25)); else u.hp = maxHp(u); u.down = false; u.mp = maxMp(u); });
    this.place(r.scene); r.shop = {};
    if (r.deep) this.hour(); const goods: string[] = ['pocion', 'pocion', 'eter', 'antidoto', 'pluma', 'galleta', 'petardo']; if (i || r.deep) goods.push('pocion_g', 'pocion_g', 'petardo'); if (r.deep) for (const k of Object.keys(r.flags)) if (/^(camp|talk|toy|lead|led|treat)_|^(robbed|foe|word)$/.test(k)) delete r.flags[k]; /* the same place, on another night */
    const gear: string[] = []; for (let k = 0; k < 4; k++) gear.push(this.rollGear(undefined, gear)); if (i === 0) gear.push(...this.rng.shuffle(['gorro', 'casco', 'cuero', 'tunica', 'anillo', 'pendiente', 'bufanda']).slice(0, 4));
    if (!i && !r.deep) gear.sort((a, b) => ITEMS[a].price - ITEMS[b].price); r.shop.shop = [...gear, ...goods].map(id => ({ item: { uid: this.uid('i'), id }, price: Math.round(ITEMS[id].price) })) as any; if (i || r.deep) r.shop.shop.push(...this.upgrades(), ...this.toOrder()); this.cheaper();
    this.ev.push({ e: 'scene' }); this.ev.push({ e: 'banner', text: r.scene.name, sub: r.deep ? `Hour ${r.deep}. ${r.odd ? `${ODDS[r.odd].name}. ${ODDS[r.odd].desc}` : this.line(story.more.hour)}` : 'A safe place. Time stands still here.', kind: 'place' }); if (r.deep) this.clocked();
    if (i > 0) r.journal.push(`You reached ${r.scene.name}.`); r.dares = []; r.pending = r.pending.filter(q => q.options[0]?.k !== 'dare'); if ((i || r.deep) && r.deep !== 1 /* that is when they bet */) this.askDares(); // before that, once they have fought together
  }
  /** Whoever went out last, made of snow, with the truth on the plaque. */
  private statues() {
    const m = this.c.meta; if (!m.unlocks.includes('estatua')) return; const l = m.past || this.c.players.flatMap(q => (q?.hero ? [{ name: q.hero.name, look: q.hero.look, prof: q.hero.prof }] : []));
    l.slice(0, 2).forEach((q, k) => this.run.scene.npcs.push({ id: 'statue' + k, name: story.statue.name.replaceAll('{who}', q.name), ...STATUES[k], f: 1, look: { ...q.look }, prof: q.prof, role: 'statue', snow: true }));
  }
  private plaque(k: number): string {
    const q = this.c.meta.past?.[k], S = story.statue, i = this.run.talk['statue' + k] || 0; this.run.talk['statue' + k] = i + 1; if (!q) return S.lost[1].replaceAll('{who}', this.run.scene.npcs.find(n => n.id === 'statue' + k)!.name.replace(S.name.replaceAll('{who}', ''), ''));
    return (q.award && i % 2 ? S.award[k % S.award.length] : (q.win ? S.won : S.lost)[(k + this.run.n) % (q.win ? S.won : S.lost).length]).replaceAll('{who}', q.name).replaceAll('{award}', q.award || '').replaceAll('{place}', AREA_NAMES[q.area] || AREA_NAMES[0]);
  }
  /** From the second refuge on, there is a better weapon for everybody who still carries the one they left home with. */
  private upgrades() {
    const r = this.run, out: string[] = []; for (const u of r.units) { const w = u.gear.weapon; if (u.team !== 0 || !w || ITEMS[w.id].tier) continue; const d = ITEMS[w.id], l = Object.values(ITEMS).filter(q => q.kind === 'weapon' && q.tier === 1 && !q.set && q.stat === d.stat && !out.includes(q.id)), same = l.filter(q => q.aspect === d.aspect); if (l.length) out.push(this.rng.pick(same.length ? same : l).id); }
    return out.filter(id => !r.shop.shop.some(g => g.item.id === id)).map(id => ({ item: { uid: this.uid('i'), id }, price: ITEMS[id].price }));
  }
  /** From the second refuge on, the smith finishes one piece of the set you are furthest along with. */
  private toOrder() {
    const r = this.run, have = new Set([...r.bag.map(i => i.id), ...r.units.flatMap(u => Object.values(u.gear).map(g => g!.id)), ...(r.shop.shop || []).map(g => g.item.id)]), own = this.ownedSets(), fav = Object.keys(SETS).sort((a, b) => (own[b] || 0) - (own[a] || 0)).slice(0, 2);
    return fav.flatMap(s => Object.values(ITEMS).filter(d => d.set === s && !have.has(d.id))).slice(0, 3).map(d => ({ item: { uid: this.uid('i'), id: d.id }, price: 150, order: true }));
  }
  /** Four kinds of enemy per area and run, with a preference for those that did not show up last time. */
  private casting(area: number): string[] {
    const met = this.c.meta.met || [], pool = Object.values(ENEMIES).filter(e => (this.run.deep || e.area === area) && e.w > 0).map(e => ({ w: met.includes(e.id) ? 1 : 3, v: e })), out: typeof pool = [];
    while (out.length < (this.run.deep ? 6 : 4) && pool.length) { const v = this.rng.weighted(pool.map(p => ({ w: p.w, v: p }))); pool.splice(pool.indexOf(v), 1); out.push(v); }
    for (const ok of [(c: number) => c >= 3, (c: number) => c <= 3]) if (!out.some(p => ok(p.v.cost))) { const p = pool.find(q => ok(q.v.cost)); if (p) out[0] = p; } // a veteran needs somebody strong and a first fight somebody weak
    const l = out.map(p => p.v.id), far = area === 2 && !this.run.deep && this.c.meta.runs > 1 ? Object.values(ENEMIES).filter(e => e.area < 2 && e.w > 0 && !met.includes(e.id)) : []; if (far.length) l.push(this.rng.pick(far).id); /* somebody has come all the way down after them */
    return l;
  }
  private foes(max = 9, plain = false) { const r = this.run, l = Object.values(ENEMIES).filter(e => (r.deep || e.area === r.area || r.cast?.includes(e.id)) && e.w > 0 && e.cost <= max && !(plain && e.trick)), k = l.filter(e => !r.cast || r.cast.includes(e.id)); return k.length ? k : l; }
  /** Two ways into the next area. Each one has its own weather, in most of its fights. */
  private roads() {
    const r = this.run, bent = this.c.meta.runs > 1, l = this.rng.shuffle(Object.values(ROADS).filter(o => o.id !== r.road)).slice(0, 2); // on a first night the weather is enough
    r.prompt = { id: this.uid('v'), kind: 'event', title: `Two ways into ${story.areas[r.area]}`, text: bent ? '' : 'Each road has its own weather, and you’ll meet it in most of the fights along the way.', art: 'sign', votes: this.c.players.map(() => null), data: { road: 1, ...(bent ? { bend: 1 } : {}) }, options: l.map(o => ({ id: o.id, text: `${o.name}. ${bent ? o.way : o.text}`, note: `${CONDS[o.cond].name}: ${CONDS[o.cond].desc}`, tag: this.gain(o.fx) })) };
  }
  private gain(fx: any[]) { const n = (id: string) => fx.filter(f => f.id === id).length; return [...new Set(fx.map(f => f.k === 'item' ? `${ITEMS[f.id].name}${n(f.id) > 1 ? ' ×' + n(f.id) : ''}` : f.k === 'gear' ? 'A piece of gear' : f.k === 'gold' ? `+${f.v} gold` : f.k === 'maxhp' ? `+${f.v} max health` : f.k === 'stat' ? `Heroes: +${f.v} ${STATN[f.id]}` : ''))].filter(Boolean).join(', '); }
  /** Past the end of the road, every hour costs something, and they choose what. Or they call it a night. */
  private toll() {
    const r = this.run, T = story.more, haul = (r.haul ??= []); if (r.lure && r.deep! % 2) { haul.push(r.lure); delete r.lure; } if (!r.lure && r.deep! % 2 === 0) { const m = this.c.meta, z = Object.values(PRIZES).filter(k => !m.prizes?.includes(k.id) && !haul.includes(k.id)); if (z.length) r.lure = this.rng.pick(z).id; }
    const l = this.rng.shuffle(Object.values(VOWS).filter(v => !r.vows?.includes(v.id) && !(v.id === 'down' && this.c.solo))).slice(0, 2), pot = potOf(r), P = (k: string) => PRIZES[k].name, low = (t: string) => t[0].toLowerCase() + t.slice(1), bag = haul.map(k => `, ${low(P(k))}`).join(''), next = (v?: string) => potOf({ ...r, deep: r.deep! + 1, vows: [...(r.vows || []), ...(v ? [v] : [])] }), stake = (v?: string) => T.toll.stake.replaceAll('{n}', String(next(v))).replaceAll('{h}', String(Math.floor(next(v) / 2))) ;
    r.prompt = { id: this.uid('v'), kind: 'event', title: T.toll.title, text: `${this.line(T.toll.text)} ${l.length ? 'Pick what gets worse, or go home.' : T.toll.empty}${r.vows?.length ? ` So far: ${r.vows.map(v => VOWS[v].name).join(', ')}.` : ''}${r.lure ? ' ' + T.toll.lure.replaceAll('{x}', low(P(r.lure))) : ''}`, art: 'hour', votes: this.c.players.map(() => null), data: { toll: 1 }, options: [{ id: HOME, text: T.home.go, note: haul.length ? T.home.carry : T.home.note, tag: T.home.tag.replaceAll('{n}', String(pot)) + bag }, ...(l.length ? l.map(v => ({ id: v.id, text: `One more hour. ${v.name}`, note: v.desc, tag: stake(v.id) })) : [{ id: 'mas', text: 'One more hour', note: T.toll.free, tag: stake() }])] };
  }
  /** The run is won and stays won. The same people, with everything they carry, go back out until they can't. */
  private nightfall() {
    const c = this.c, r = c.more!; delete c.more; c.run = r; c.end = null; c.stage = 'run'; c.players.forEach(q => { if (q) { delete q.stay; delete q.again; delete q.quit; } }); this.rng = new Rng((r.seed ^ 0x5bd1e995) >>> 0); c.meta.runs++; r.n = c.meta.runs; r.deep = 1;
    for (const k of ['last', 'five', 'ate', 'ran', 'road', 'cast', 'again', 'lines', 'spark', 'kept'] as const) delete r[k]; r.journal = []; r.talk = {}; r.seenEvents = []; r.dares = []; r.flags = { fav: r.flags.fav || 0 }; r.stats = { kills: 0, dmg: 0, best: 0, turns: 0, rooms: 0, time: Date.now() }; this.seen = Date.now();
    r.units = r.units.filter(u => u.team === 0); r.units.forEach(u => { u.down = false; u.st = []; u.moved = u.acted = false; u.prev = null; delete u.silly; delete u.flakes; u.hp = maxHp(u); u.mp = maxMp(u); });
    delete r.odd; delete r.odds; this.enterRefuge(0); this.wager(); const open: Ev = { e: 'cine', lines: story.more.intro.map(l => ({ ...l, text: this.named(l.text) })) }; this.ev.push(open); this.told = { at: Date.now(), ev: [open], owed: c.players.map(q => !!q), once: true };
  }
  /** Past the end of the road, every hour has a rule of its own. */
  private hour() { const r = this.run, l = Object.values(ODDS).filter(o => !o.old && o.id !== 'notes' && !(o.duo && this.c.solo)), left = l.filter(o => !r.odds?.includes(o.id)); if (!left.length) r.odds = []; r.odd = this.rng.pick(left.length ? left : l.filter(o => o.id !== r.odd)).id; (r.odds ??= []).push(r.odd); }
  /** How this hour compares, and something for having made it here. */
  private clocked() {
    const r = this.run, was = this.c.meta.deep || 0, d = r.deep!; if (d < 2) return; this.ev.push({ e: 'toast', text: d > was ? (was ? this.line(story.night.late) : story.night.late[0]) : d === was ? 'As late as you have ever been out' : `Your longest is ${was} hours`, icon: 'clock' }, { e: 'toast', text: story.more.home.owed.replaceAll('{n}', String(potOf(r))), icon: 'lantern' }); this.c.players.forEach((s, i) => { if (s) this.relic(i, `Hour ${d}`); });
  }
  private cheaper() { if (this.run.odd === 'sale') for (const l of Object.values(this.run.shop)) for (const g of l) g.price = Math.round(g.price * 2 / 3); }
  /** Before they go back out, each of them says how long they'll last. */
  private wager() { const c = this.c, B = story.night.bet; if (c.solo) return; this.run.bet = c.players.map(() => null); c.players.forEach((_, i) => this.run.pending.unshift({ id: this.uid('p'), player: i, unit: this.hero(i).id, kind: 'dare', title: B.title, options: B.opts.map((o, k) => ({ id: 'bet' + k, k: 'bet', v: String(k), name: o.name, desc: o.desc, icon: 'clock' })) })); }
  /** And when it's over, somebody was further off. */
  private settled(): string | undefined {
    const c = this.c, r = this.run, B = story.night.bet, [x, y] = r.bet || [], n = r.deep || 0; if (!n || x === null || y === null || x === undefined || y === undefined || !BETS[x] || !BETS[y]) return; const off = [x, y].map(k => Math.max(0, BETS[k][0] - n, n - BETS[k][1])), who = c.players.map(q => q!.name), say = (t: string, a: number) => t.replace(/\{a\}/g, who[a]).replace(/\{b\}/g, who[1 - a]).replaceAll('{x}', B.said[r.bet![a]!]).replaceAll('{y}', B.said[r.bet![1 - a]!]).replaceAll('{n}', String(n));
    if (x === y) return say(B.same[off[0] ? 1 : 0], 0); if (off[0] === off[1]) return say(B.tie, 0); const lost = off[0] > off[1] ? 0 : 1; c.meta.fool = lost; return say(B.loss, 1 - lost);
  }
  /** Not everything has to be decided before the first step: from the second night on, some of it catches up with them on the way. */
  private catchUp() {
    const r = this.run, un = this.c.meta.unlocks; if (!r.flags.road || r.area || r.deep || this.c.meta.runs <= 1) return; const n = r.flags.road++, each = (f: (p: number) => void) => this.c.players.forEach((s, i) => { if (s && this.hero(i)) f(i); });
    if (n === 1) { if (un.includes('herencia')) each(p => this.relic(p, story.texts.trunk)); }  if (n === (un.includes('herencia') ? 2 : 1)) this.askDares(); /* one thing at a time */ if (n === 2 && un.includes('libro')) each(p => this.borrow(p));
  }
  startArea() {
    const r = this.run, m = this.c.meta; r.place = 'dungeon'; r.units.forEach(u => { delete u.boot; }); delete r.lines; r.floor = genFloor((r.seed + r.area * 9973 + 5 + (r.deep || 0) * 7919) >>> 0, r.area, m.runs > 1 || r.area > 0, !!r.deep, r.flags.bend && r.road && !r.deep ? ROADS[r.road]?.bend : undefined); if (m.unlocks.includes('mapa')) r.floor.rooms.forEach(n => { n.seen = true; }); r.cast = this.casting(r.area); m.met = [...(m.met || []).filter(id => ENEMIES[id]?.area !== r.area), ...r.cast];
    r.flags['alt' + r.area] = this.waits(r.area); this.enterRoom('r0', null); const A = story.areaAgain[r.area], been = (m.book?.filter(q => q.ending || q.area >= r.area).length || 0) % (A.length + 1) /* both of the newer ones before the first one comes back */; this.ev.push({ e: 'cine', lines: been ? A[been - 1] : (story.areaIntro as any)[r.area] }); if (m.runs > 1) this.ev.push({ e: 'toast', text: story.texts.detours[r.area], icon: 'snow' }); r.journal.push(`You entered ${story.areas[r.area]}.`);
  }
  node(id = this.run.room) { return this.run.floor?.rooms.find(n => n.id === id); }
  /** A choice that has to be made before anybody leaves. Undefined when there is none, null when it is the other one's and they have been told. */
  private owing(p: number, dep: boolean): string | null | undefined {
    const owed = this.run.pending.filter(z => dep || z.kind === 'camp'), w = owed.find(z => z.player === p) || owed[0]; if (!w) return undefined; const n = this.c.players[p]!.name; if (w.player === p || this.c.solo || !this.here(w.player)) return `Choose first: ${w.title}`;
    w.due = true; this.ev.push({ e: 'toast', text: `${this.c.players[w.player]!.name} still has a choice to make: ${w.title}`, own: { [w.player]: w.kind === 'dare' ? `${n} is ready to go. Your dare first!` : `${n} is ready to go. You still have to choose: ${w.title}` }, icon: 'boots' }); return null;
  }
  /** Said once in each area: after that, everybody knows how it works. */
  private leads(p: number) { const k = 'led_' + this.run.area; if (this.c.solo || this.run.flags[k]) return; this.run.flags[k] = 1; this.ev.push({ e: 'toast', text: `${this.c.players[p]!.name} leads the way back`, own: { [p]: 'Back this way' }, icon: 'boots' }); }
  /** A way out, in words. */
  private ahead(e: { to: string; label: string }) { const t = this.node(e.to); return !t ? `Go ${e.label}` : t.visited ? `Back ${e.label}` : t.kind === 'boss' ? 'The guardian' : cap(AHEAD[t.kind] || e.label); }
  private aside(e: { to: string }) { const t = this.node(e.to); return !!t && detour(t); }
  /** What was said on the way in, until the fight begins. */
  private vowed?: (string | null)[];
  /** Three ways of saying yes for each of them. */
  private brave(): string[][] { const l = this.rng.shuffle(story.together.words.filter(t => this.c.meta.runs > 1 || !/remember/.test(t)) /* they haven't met yet */), b = (p: number) => (this.c.solo ? this.run.units.find(u => u.kind === 'comp')?.name : this.c.players[1 - p]?.name) || 'somebody'; return this.c.players.map((_, p) => l.slice(p * 3, p * 3 + 3).map(t => t.replaceAll('{b}', b(p)))); }
  /** Who should think twice about a hard fight. */
  private frail() { const low = this.run.units.filter(u => u.team === 0 && u.hp < maxHp(u) * 0.6); return low.length ? `${low.map(u => u.name).join(', ').replace(/, ([^,]*)$/, ' and $1')} ${low.length > 1 ? 'aren’t' : 'isn’t'} in great shape.` : ''; }
  /** What there is to know before walking in on a guardian. */
  private readiness() { const r = this.run, us = r.units.filter(u => u.team === 0), low = us.filter(u => u.hp < maxHp(u) * 0.6), fire = r.floor!.rooms.some(n => this.burning(n) && n.seen && !n.shut); return low.length ? `${this.frail()}${fire ? ' There’s still a campfire you haven’t used.' : ''}` : fire ? 'There’s still a campfire on this road that you haven’t used, and it’s free. Once you go in, there’s no coming back out.' : 'Once you go in, there’s no coming back out until it’s over.'; }
  private burning(n: { id: string; kind: string }) { return n.kind === 'camp' && !this.run.flags['camp_' + this.run.area + '_' + n.id]; }
  /** The last room on the shortest way to a place they have already cleared, through cleared rooms only. */
  private wayBack(id: string): string | null {
    const from = new Map<string, string>(), q = [this.run.room]; for (const at_ of q) { if (at_ === id) return from.get(id) ?? at_; for (const l of this.node(at_)!.links) { const n = this.node(l)!; if (l !== this.run.room && !from.has(l) && n.visited && n.cleared && !n.shut) { from.set(l, at_); q.push(l); } } } return null;
  }
  enterRoom(id: string, from: string | null) {
    const r = this.run, n = this.node(id)!; const first = !n.visited;
    const old = this.node(); if (old && old !== n && r.room !== id && old.visited) old.scene = r.scene;
    n.visited = n.seen = true; if (first && detour(n)) this.snowIn(); n.links.forEach(l => { this.node(l)!.seen = true; });
    r.room = id; const sc = n.scene ? { ...n.scene } : buildRoom(r.seed + r.area, r.floor!, n, from); n.scene = undefined;
    if (from && !first) { const e = sc.exits.find(q => q.to === from); if (e) sc.starts = [...flood(sc.map, e, { mov: 4, jump: 3 }).values()].filter(p => p.x !== e.x || p.y !== e.y).sort((a, b) => a.cost - b.cost).slice(0, 8).map(p => ({ x: p.x, y: p.y })); }
    r.scene = sc; sc.cleared = n.cleared; this.place(sc); this.ev.push({ e: 'scene' });
    if (first) { r.stats.rooms++; if (['start', 'camp', 'treasure'].includes(n.kind)) { n.cleared = sc.cleared = true; } if (n.kind === 'camp' && r.area === 2) this.peddler(sc); }
    if (n.kind === 'boss' && !n.cleared) return this.bossIntro();
    this.ev.push({ e: 'banner', text: sc.name, kind: 'place' });
    if (!n.cleared && (n.kind === 'fight' || n.kind === 'elite')) this.startBattle(n.kind);
    if (!n.cleared && n.kind === 'event') this.startEvent();
  }
  /** Detours that are still possible, or nothing when all of them are. */
  private detours(): number { return this.c.meta.runs > 1 ? DETOURS - this.run.floor!.rooms.filter(q => detour(q) && q.visited).length : 99; }
  /** Two detours, and the ways into the others close. Choosing which ones is the point. */
  private snowIn() {
    const r = this.run, f = r.floor!; if (this.detours() > 0) return; const l = f.rooms.filter(q => detour(q) && !q.visited && !q.shut), open = (id: string) => !l.some(q => q.id === id); if (!l.length) return;
    for (const q of f.rooms) { if (l.includes(q)) { q.shut = true; q.links = []; } else q.links = q.links.filter(open); if (q.scene) q.scene.exits = q.scene.exits.filter(e => open(e.to)); } this.ev.push({ e: 'toast', text: story.texts.shut[r.area], icon: 'snow' });
  }
  /** Coins are no good to anybody after the last fight, so somebody waits at the last fire with things to spend them on. */
  private peddler(sc: Scene) {
    const r = this.run, P = story.peddler, m = sc.map, i = m.tiles.findIndex(t => t.o === 'fire'), f = { x: i % m.w, y: Math.floor(i / m.w) }, taken = [...sc.exits, ...r.units];
    const from = r.units[0], all = flood(m, from, { mov: 99, jump: 3 }).size, open = (q: Pt) => flood(m, from, { mov: 99, jump: 3, blocked: (x, y) => x === q.x && y === q.y }).size >= all - 1; // must never stand in anybody's way
    const at0 = m.tiles.map((_, k) => ({ x: k % m.w, y: Math.floor(k / m.w) })).filter(q => walkable(at(m, q.x, q.y)) && !at(m, q.x, q.y)!.o && dist(q, f) > 1 && !taken.some(z => dist(z, q) < 2) && open(q)).sort((a, b) => dist(a, f) - dist(b, f))[0]; if (!at0) return;
    sc.npcs.push({ id: 'peddler', name: P.name, ...at0, f: dirTo(at0, f), look: P.look, prof: P.prof, role: 'shop' }); const own = [this.rollGear()]; own.push(this.rollGear(undefined, own));
    r.shop = { shop: [] }; r.shop.shop = [...own, 'pocion_g', 'pocion_g', 'pocion_g', 'eter', 'eter', 'pluma', 'pluma', 'petardo', 'petardo'].map(id => ({ item: { uid: this.uid('i'), id }, price: ITEMS[id].price })); r.shop.shop.push(...this.toOrder()); this.cheaper();
  }
  private get market() { const r = this.run; return r.place === 'refuge' || r.scene.npcs.some(n => n.role === 'shop'); }
  // ───────── events and votes ─────────
  private reqOk(o: any, p: number): string | null {
    const q = o.req, r = this.run; if (!q) return null; if (q.gold && r.gold < q.gold) return `Needs ${q.gold} gold`; if (q.item && !r.bag.some(i => i.id === q.item)) return `Needs: ${ITEMS[q.item].name}`;
    if (q.prof || q.pers || q.species) { const ok = r.units.some(u => u.team === 0 && (q.prof?.includes(u.prof) || q.pers?.includes(u.personality) || q.species?.includes(u.species))); void p; if (!ok) return 'Needs: ' + [...(q.pers || []).map((k: string) => PERSONALITIES[k].name), ...(q.prof || []).map((k: string) => PROFS[k].name), ...(q.species || []).map((k: string) => SPECIES[k].name)].join(' or '); }
    return null;
  }
  private startEvent() {
    const r = this.run; const m = this.c.meta, here = Object.values(EVENTS).filter((e: any) => e.area.includes(r.area)) as any[], fresh = here.filter(e => !r.seenEvents.includes(e.id)), old = m.seen || [], when = (e: any) => old.indexOf(e.id);
    // what they have never seen comes first, and after that whatever they saw longest ago
    let pool = fresh.length ? fresh : here; if (pool.some(e => when(e) < 0)) pool = pool.filter(e => when(e) < 0); else pool = [...pool].sort((a, b) => when(a) - when(b)).slice(0, Math.ceil(pool.length / 2));
    const e = this.rng.pick(pool), old_ = old.includes(e.id), warm = COMPANY.includes(e.id), ways = story.back.again.filter((_, i) => i || warm), known = old_ ? ways[(e.id.length + r.n) % ways.length] : undefined; r.seenEvents.push(e.id); m.seen = [...old.filter(k => k !== e.id), e.id];
    r.prompt = { id: this.uid('v'), kind: 'event', title: e.title, text: this.named(e.text), art: e.art, votes: this.c.players.map(() => null), data: { ev: e.id }, options: e.options.map((o: any) => { const tag = o.req && (o.req.pers?.map((k: string) => PERSONALITIES[k].name)[0] || o.req.prof?.map((k: string) => PROFS[k].name)[0]); return { id: o.id, text: this.named(o.text), locked: this.reqOk(o, 0) || undefined, tag }; }).concat(known ? [{ id: AGAIN, text: this.named(known.text), locked: undefined, tag: 'You’ve been here' }] : []) }; if (known) r.prompt.data.again = story.back.again.indexOf(known);
  }
  private voters() { return this.c.players.map((_, i) => i).filter(i => this.c.solo || this.here(i)); }
  private vote(p: number, id: string, opt: string, say?: number): string | null {
    const r = this.run, q = r.prompt; if (!q || q.id !== id) return null; /* the other one has just settled it, and what they see says how */
    const o = q.options.find(z => z.id === opt); if (!o || o.locked) return 'That option isn’t available';
    if (q.words?.[p] && opt === 'si') (q.said ??= this.c.players.map(() => null))[p] = q.words[p][Math.max(0, Math.min(q.words[p].length - 1, (say || 0) | 0))]; q.votes[p] = opt; this.tally(); return null;
  }
  /** Called after every vote, and when somebody decides not to wait for the other one. */
  tally() {
    const r = this.run, q = r?.prompt; if (!q) return; const v = this.voters(); if (!v.length && !this.c.solo) { if (q.kind === 'travel' || q.kind === 'depart') r.prompt = null; else q.votes = q.votes.map(() => null); return; } /* both left: nothing is decided behind their backs */ if (!v.length || !v.every(i => q.votes[i])) { if (q.kind === 'travel' || q.kind === 'depart') { const no = v.find(i => q.votes[i] === 'no'); if (no !== undefined) { r.prompt = null; this.ev.push({ e: 'toast', text: `${this.c.players[no]!.name} needs a moment`, own: { [no]: 'Take your time' } }); } } return; }
    const picks = [...new Set(v.map(i => q.votes[i]!))]; let w = picks[0];
    if (picks.length > 1) { if ((q.kind === 'travel' && !q.data.fork) || q.kind === 'depart') { r.prompt = null; const no = v.find(i => q.votes[i] === 'no'); this.ev.push({ e: 'toast', text: no === undefined ? 'Not yet' : `${this.c.players[no]!.name} needs a moment`, ...(no === undefined ? {} : { own: { [no]: 'Take your time' } }) }); return; } if (v.length === 2) { const d = (q.duel ??= { at: Date.now(), ms: this.rng.int(2600, 6200), taps: q.votes.map(() => null) }); if (!v.every(i => d.taps[i] !== null)) return; w = this.judge(q, v); } else w = this.rng.pick(picks); }
    const alike = q.kind === 'event' && v.length === 2 && picks.length === 1 && !this.c.solo, from = q.duel ? this.ev.findIndex(e => e.e === 'duel') : this.ev.length, out = this.c.players.map(z => !!z); r.prompt = null; this.resolve(q, w); if (q.kind === 'event') { const ev = this.ev.slice(Math.max(0, from)).filter(e => e.e === 'duel' || e.e === 'cine'); if (ev.length) this.told = { at: Date.now(), ev, owed: out, once: true }; } /* whoever was away, or loses the line before they have done anything else, hears how it went */ if (alike && this.c.run) this.alike();
  }
  /** They want different things, so the lantern decides. Each phone measures its own player, so a slow connection never loses it for anyone. */
  private duel(p: number, ms?: number): string | null {
    const d = this.c.run?.prompt?.duel; if (!d) return null; // it was decided while the tap was on its way
    if (ms === undefined) { if (Date.now() - d.at < d.ms + DUEL_WAIT) return null; d.taps = d.taps.map(t => t ?? LATE); } else if (d.taps[p] === null) d.taps[p] = Number.isFinite(ms) && ms >= 0 ? Math.min(LATE, Math.round(ms)) : -1; this.tally(); return null;
  }
  /** Who was faster. A tap before the light counts as no tap at all, and a tie is up to luck. */
  private judge(q: Prompt, v: number[]): string {
    const d = q.duel!, t = (i: number) => (d.taps[i]! < 0 ? LATE : d.taps[i]!), [a, b] = v, luck = t(a) === t(b), win = luck ? this.rng.pick(v) : t(a) < t(b) ? a : b, w = q.votes[win]!;
    this.ev.push({ e: 'duel', win, ...(this.c.players[1 - win]?.dozing ? { gone: true } : {}), ms: d.taps.map(z => (z === null || z >= LATE ? null : z)), luck: luck || undefined, text: q.options.find(o => o.id === w)!.text, ...(q.data?.bout ? { bout: (q.data.bout as number[]).map((k, i) => k + (i === win ? 1 : 0)) } : {}) }); const x = this.hero(win), y = this.hero(1 - win);
    if (!luck) { this.count(win, 'duel', 1); if (x && y) this.ev.push({ e: 'snow', u: x.id, to: y.id, hit: true }); } if (q.data?.bout) return w; if (luck && t(a) === LATE && !this.c.players.some(q => q?.dozing)) { this.ears(1 - win); this.wear(win, 'ears'); } else this.ears(1 - win); this.ask(1 - win, 'told', undefined, this.run.flags['bout' + this.run.area] ? 2 : undefined); return w;
  }
  /** There is only one pair: whoever lost last has them. */
  private ears(p: number) { const o = this.hero(1 - p); if (o?.silly === 'ears') delete o.silly; this.wear(p, 'ears'); }
  /** What the two of them have to say about a picture. `won` is for the ones at the end of an area. */
  private captions(p: number, won?: number): { who: string; text: string }[] {
    const T = story.together, l = won === undefined ? T.captions : (T.trophiesOf as Record<string, string[][]>)[this.guard(won)] || T.trophies[won], q = l[Math.floor(Math.random() * l.length)], n = this.c.solo ? [this.hero(0)?.name || '', this.run.units.find(u => u.kind === 'comp')?.name || ''] : this.c.players.map(s => s?.name || ''), a = this.c.solo ? 0 : p, w = [n[a], n[1 - a]];
    return q.map((t, i) => ({ who: w[i], text: t.replaceAll('{b}', w[1]).replaceAll('{a}', w[0]) }));
  }
  /** Everybody stands together around a spot, with it in the middle. */
  private gather(p: Pt) {
    const r = this.run, m = r.scene.map, hid = (q: Pt) => ([[1, 1], [1, 0], [0, 1]].some(([x, y]) => at(m, q.x + x, q.y + y)?.o) ? 3 : 0), f = [...flood(m, p, { mov: 999, jump: 2 }).values()].filter(q => { const t = at(m, q.x, q.y)!; return walkable(t) && !t.o && t.t !== 'water' && (q.x !== p.x || q.y !== p.y); }), us = [...r.units].sort((a, b) => (a.kind === 'hero' ? 0 : 1) - (b.kind === 'hero' ? 0 : 1) || a.owner - b.owner), W = [[1, 0], [0, 1], [1, -1], [-1, 1]]; if (f.length < us.length) return;
    us.forEach((u, i) => { const w = { x: p.x + W[i % 4][0], y: p.y + W[i % 4][1] }, q = f.sort((a, b) => dist(a, w) + hid(a) - dist(b, w) - hid(b))[0]; f.shift(); u.x = q.x; u.y = q.y; u.f = 1; this.ev.push({ e: 'move', u: u.id, path: [{ x: q.x, y: q.y }], f: 1 }); });
  }
  /** Whoever is far from the one with the camera comes closer while it counts down. */
  private lineUp(p: number) {
    const r = this.run, m = r.scene.map, h = this.hero(p), us = r.units.filter(u => u.team === 0 && !u.down), blocked = (x: number, y: number) => r.scene.npcs.some(n => n.x === x && n.y === y), free = (q: Pt) => { const t = at(m, q.x, q.y)!; return walkable(t) && !t.o && t.t !== 'water' && !us.some(u => u.x === q.x && u.y === q.y); };
    for (const u of us) { if (u === h || dist(u, h) <= 2) continue; const f = flood(m, u, { mov: 99, jump: 99, blocked, avoid: true }), q = [...f.values()].filter(n => free(n) && dist(n, h) <= 2).sort((a, b) => Math.abs(m.tiles[a.y * m.w + a.x].h - m.tiles[h.y * m.w + h.x].h) - Math.abs(m.tiles[b.y * m.w + b.x].h - m.tiles[h.y * m.w + h.x].h) || dist(a, h) - dist(b, h) || a.cost - b.cost)[0]; if (!q) continue; const path = pathOf(f, q.x, q.y); if (path.length < 2) continue; u.x = q.x; u.y = q.y; u.f = dirTo(u, h); this.ev.push({ e: 'move', u: u.id, path, f: u.f }); }
  }
  /** When somebody last pressed the button of the camera. */
  private shot = 0;
  /** Who has finished reading and stands ready for the picture of a fallen guardian. */
  private pose: boolean[] = []; /** Who missed it because the other one got tired of waiting. */ private late: boolean[] = [];
  /** A guardian's last words and the picture after them, and who hasn't got to the picture yet. */
  private told?: { at: number; ev: Ev[]; owed: boolean[]; /** seeing it is enough: nobody has to answer */ once?: boolean };
  /** Something worth answering has just happened to somebody. They can let it go: nothing waits for it and it isn't saved. */
  private asked: Record<number, keyof typeof story.together.replies> = {};
  /** Who promised to get even for a picture. */
  private sworn: Record<number, boolean> = {};
  private ask(p: number, k: keyof typeof story.together.replies, text?: string, no?: number) { this.asked[p] = k; this.ev.push({ e: 'reply', p, k, text, ...(no === undefined ? {} : { no }) }); }
  /** The vote is over and stays that way, but somebody wants another go at the lantern. */
  private canBout() { const r = this.run; return !this.c.solo && !r.flags['bout' + r.area] && !r.battle && !r.prompt && !r.pending.length && !!r.scene.cleared && this.voters().length === 2 && !this.c.players.some(q => q?.dozing); }
  private bout(won: number[], by: number) {
    const r = this.run, T = story.together.bout, n = this.c.players.map(q => q!.name); r.flags['bout' + r.area] = 1; /* funny once, tiring twice */
    r.prompt = { id: this.uid('v'), kind: 'event', title: T.title, text: T.text, art: 'bout', votes: ['0', '1'], data: { bout: won, by }, duel: { at: Date.now() + 4000 /* the verdict of the one before it comes first */, ms: this.rng.int(2600, 6200), taps: [null, null] }, options: [0, 1].map(i => ({ id: String(i), text: T.want.replaceAll('{b}', n[1 - i]) })) };
  }
  private reply(p: number, v: number): string | null {
    const k = this.asked[p], o = k && Number.isInteger(v) && story.together.replies[k].options[v], me = this.c.run && this.hero(p), him = this.c.run && this.hero(1 - p); if (!o || !me) return null; delete this.asked[p]; if ('cry' in o) return null; /* the answer is what they write */ if ('off' in o) delete this.c.meta.cry?.[p]; if ('plate' in o && him && !him.down) heal(this.ctx(), him, o.plate as number);
    this.ev.push({ e: 'say', u: me.id, text: this.rng.pick(o.say) }); if (him && !him.down) this.ev.push({ e: 'say', u: him.id, text: this.rng.pick(o.back), late: 1800 }); if (k === 'told' && !v) this.count(p, 'told', 1); if (k === 'told' && v === 2 && this.canBout()) this.bout([0, 0], p); if (k === 'prank') { this.sworn[p] = v === 1; this.sworn[1 - p] = false; } return null;
  }
  /** After a move for two, both hold up a hand. */
  private clap(p: number): string | null {
    const r = this.c.run, f = r?.five; if (!r || !f || f.by[p] || (!f.by.some(Boolean) && Date.now() - f.at > FIVE_WAIT + (f.wait || 0))) return null; f.by[p] = true; const up = f.up ??= Date.now(); if (!this.voters().every(i => f.by[i])) return null; /* a hand stays up for as long as it takes */
    delete r.five; r.spark = Math.max(r.spark || 0, 30); const a = this.hero(p), b = this.c.solo ? r.units.find(u => u.team === 0 && u !== a) : this.hero(1 - p); if (a && b) this.ev.push({ e: 'five', u: a.id, by: b.id }); const n = Math.floor((Date.now() - up) / 60_000); if (n && b && !this.c.solo) { const him = this.c.players[1 - p]!.name; this.count(1 - p, 'arm', n); this.ev.push({ e: 'say', u: b.id, text: this.line(story.together.arm), late: 700 }, { e: 'toast', text: `${him} had been standing like that for ${n === 1 ? 'a minute' : n < 90 ? n + ' minutes' : Math.round(n / 60) + ' hours'}`, icon: 'hand' }); } return null;
  }
  /** Both gave the same order at the same moment. The second one can't happen anymore, but it deserves better than an error. */
  private jinx(u: Unit, sk: string): boolean {
    const r = this.run, f = r.five; if (this.c.solo || !f || f.jinx || f.who === undefined || f.who === u.owner || f.sk !== sk || Date.now() - f.at > JINX) return false; f.jinx = true; const won = !r.battle; r.spark = Math.max(r.spark || 0, won ? SPARK : 50); this.count(u.owner, 'jinx', 1);
    const text = this.line(story.together.jinx); this.ev.push({ e: 'banner', text: 'JINX!', sub: won ? 'You both finished it. Nobody will ever know who was first. The Together bar is full.' : 'You both called it at the same time. The Together bar is half full again.', kind: 'strike' }); for (const p of [f.who, u.owner]) { const h = this.hero(p); if (h && !h.down) this.ev.push({ e: 'say', u: h.id, text }); } return true;
  }
  /** Somebody held up a hand and nobody came. It goes on the record. */
  private hang() { const r = this.run, f = r.five; if (f && !this.c.solo) f.by.forEach((y, i) => y && this.count(i, 'hang', 1)); delete r.five; }
  /** Both chose the same without seeing the other's choice. */
  private alike() { const r = this.run, c = this.ctx(); r.flags.hermandad = (r.flags.hermandad || 0) + 1; this.ev.push({ e: 'toast', text: 'You both had the same idea. Everyone recovers 10% health', icon: 'link' }); r.units.filter(u => u.team === 0).forEach(u => heal(c, u, maxHp(u) * 0.1)); }
  private resolve(q: Prompt, w: string) {
    const r = this.run;
    if (q.kind === 'travel' && q.data.fork) { const t = this.node(w), x = q.votes.indexOf(w); if (!t) return; if (t.kind === 'boss' && !t.visited) this.exploreAct(x < 0 ? 0 : x, { a: 'exit', to: w }, undefined); /* nobody goes in there without saying so */ else this.enterRoom(w, r.room); return; }
    if (q.kind === 'travel') { if (w === 'si') { this.vowed = q.said; this.enterRoom(q.data.to, r.room); } return; }
    if (q.kind === 'depart') { if (w !== 'si') return; if (q.data.to === 'refuge') { if (r.deep) r.deep++; this.enterRefuge(r.deep ? (r.area + 1) % 3 : r.area + 1); } else if (r.deep && r.deep > 1) this.toll(); /* the night asks first */ else if (this.c.meta.runs > 1 || r.area > 0) this.roads(); else this.startArea(); return; }
    if (q.kind === 'event' && q.data.toll) { if (w === HOME) { r.journal.push(`Hour ${r.deep}. You went home.`); this.finish(false, undefined, true); return; } const v = VOWS[w]; if (!v) { this.startArea(); return; } (r.vows ??= []).push(w); r.journal.push(`Hour ${r.deep}. The night took this: ${v.name}.`); this.startArea(); this.ev.push({ e: 'toast', text: `${v.name}. ${v.desc}`, icon: v.icon }); return; }
    if (q.kind === 'event' && q.data.bout) {
      const won = (q.data.bout as number[]).map((k, i) => k + (i === +w ? 1 : 0)), a = won.findIndex(k => k > 1); if (a < 0) { this.bout(won, q.data.by); return; } const n = this.c.players.map(z => z!.name), T = story.together.bout;
      this.ears(1 - a); this.ev.push({ e: 'banner', text: T.over.replaceAll('{a}', n[a]), sub: T.sub[q.data.by === a ? 1 : 0].replaceAll('{a}', n[a]).replaceAll('{b}', n[1 - a]), kind: 'small' }); r.journal.push(T.log.replaceAll('{a}', n[a]).replaceAll('{b}', n[1 - a]).replaceAll('{n}', `${won[a]} to ${won[1 - a]}`)); this.ask(1 - a, 'bout'); return;
    }
    if (q.kind === 'event' && q.data.road) { const o = ROADS[w]; r.road = w; r.flags.bend = q.data.bend ? 1 : 0; const got = o.fx.flatMap(f => this.fx(f)); this.startArea(); this.ev.push({ e: 'toast', text: `${o.name}: ${[...new Set(got)].map(t => t + (got.filter(q => q === t).length > 1 ? ` ×${got.filter(q => q === t).length}` : '')).join(', ')}`, icon: CONDS[o.cond].icon }); r.journal.push(`You took ${o.name[0].toLowerCase() + o.name.slice(1)}.`); return; }
    if (q.kind === 'event') {
      const e = EVENTS[q.data.ev] as any, k = w === AGAIN ? story.back.again[q.data.again || 0] : null, o = k ? { id: AGAIN, text: k.text, out: [{ w: 1, text: k.res, fx: k.fx }] } : e.options.find((z: any) => z.id === w), out = this.rng.weighted(o.out.map((z: any) => ({ w: z.w, v: z }))) as any;
      const notes: string[] = []; const n = this.node(); if (n) { n.cleared = true; r.scene.cleared = true; }
      let fight = false; for (const f of out.fx) { if (f.k === 'fight') fight = true; else notes.push(...this.fx(f)); }
      this.ev.push({ e: 'cine', lines: [{ text: this.named(out.text) }], pic: { art: e.art, after: `${e.id}/${o.id}/${o.out.indexOf(out)}`, mood: moodAfter(out.fx) }, note: notes.join('  ·  ') || undefined }); r.journal.push(`${e.title}. ${this.named(o.text)}`);
      if (fight) this.startBattle('fight', true); return;
    }
    if (q.data?.final === 'pre') { const o = story.final.options.find(z => z.id === w)!; const both = !!this.c.meta.said && !(o as { need?: unknown }).need; r.flags['final_' + w] = 1; this.ev.push({ e: 'cine', lines: [{ text: both ? this.line(story.final.both.res) : o.res }] }); this.c.meta.said = both ? 'both' : w!; this.startBattle('boss'); if (both) r.spark = Math.max(r.spark || 0, SPARK / 2); return; }
    if (q.data?.final === 'post') { this.finish(true, w); }
  }
  private fx(f: any): string[] {
    const r = this.run, us = r.units.filter(u => u.team === 0), sg = f.v > 0 ? '+' : '';
    switch (f.k) {
      case 'keep': this.keep(f.id); return [];
      case 'gold': r.gold = Math.max(0, r.gold + f.v); return [`${sg}${f.v} gold`];
      case 'hp': us.forEach(u => { u.hp = Math.max(1, Math.min(maxHp(u), Math.round(u.hp + maxHp(u) * f.v / 100))); }); return [f.v > 0 ? `Everyone recovers ${f.v}% health` : `Everyone loses ${-f.v}% health`];
      case 'mp': us.forEach(u => { u.mp = Math.min(maxMp(u), Math.round(u.mp + maxMp(u) * f.v / 100)); }); return ['Everyone recovers mana'];
      case 'xp': this.giveXp(f.v); return [`+${f.v} experience`];
      case 'flag': r.flags[f.id] = (r.flags[f.id] || 0) + f.v; return [];
      case 'item': this.give(f.id); return [ITEMS[f.id].name];
      case 'take': { const i = r.bag.findIndex(z => z.id === f.id); if (i >= 0) r.bag.splice(i, 1); return []; }
      case 'gear': { const g = this.rollGear(); this.give(g); return ['Gear: ' + ITEMS[g].name]; }
      case 'maxhp': us.forEach(u => this.sturdier(u, f.v)); return [`+${f.v} max health for everyone`];
      case 'stat': us.filter(u => u.kind === 'hero').forEach(u => { (u.base as any)[f.id] += f.v; }); return [`+${f.v} ${STATN[f.id]} for the heroes`];
    }
    return [];
  }
  // ───────── growth ─────────
  /** After a fight, what the companions have learned goes on the ribbon that is already there. */
  giveXp(n: number, alone = false, won?: { sub?: string }) {
    const up = new Map<Unit, string[]>(); for (const u of this.run.units.filter(q => q.team === 0)) { u.xp += Math.round(n * (u.species === 'aureliano' ? 1.1 : 1)); while (u.xp >= 100) { u.xp -= 100; const own = this.levelUp(u, up.has(u), alone); up.set(u, [...(up.get(u) || []), ...(own ? [own] : [])]); } }
    const same = new Map<string, string[]>(); for (const [u, l] of up) if (u.kind === 'comp' || l.length) { const k = `, level ${u.lvl}${l.length ? `: ${l.join(', ')}` : ''}`; same.set(k, [...(same.get(k) || []), u.name]); }
    const own = [...same].map(([k, n]) => (n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : n[0]) + k); if (!own.length) return; if (won) won.sub = [won.sub, ...own].filter(Boolean).join('\n'); else this.ev.push({ e: 'banner', text: 'Level up!', sub: own.join('\n'), kind: 'level' });
  }
  /** Heroes get to choose, once: a second level at the same time makes them tougher and nothing else. Companions have ideas of their own, except every third level, and always when there is something bigger to look at. Returns what they went for. */
  private levelUp(u: Unit, again = false, alone = false): string | null {
    u.lvl++; const g = PROFS[u.prof].grow; const h0 = maxHp(u);
    for (const [k, v] of Object.entries(g)) { const pct = v as number; const n = k === 'hp' ? 1 + (this.rng.next() * 100 < pct ? 2 : 1) : k === 'mp' ? (this.rng.next() * 100 < pct ? 1 : 0) : this.rng.next() * 100 < pct ? 1 : 0; (u.base as any)[k] += n; }
    if (!u.down) u.hp += maxHp(u) - h0;
    this.ev.push({ e: 'fx', k: 'level', x: u.x, y: u.y }, { e: 'float', u: u.id, text: `Level ${u.lvl}`, color: '#ffe08a' });
    if (again && u.kind === 'hero') { this.sturdier(u, 5); return '+5 health'; } if (u.kind === 'hero' && (u.lvl > CHOOSY || this.novices()) && u.lvl % 2) { /* on a first evening every other level comes by itself: there are only so many windows between two fights */ const k = g.str! >= g.mag! ? 'str' : 'mag'; u.base[k]++; return `+1 ${STATN[k]}`; } const options = this.levelOptions(u); if (u.kind === 'comp' && (alone || u.lvl % 3 || this.novices() || (!this.run.area && !this.run.deep))) { const o = this.rng.pick(options); this.learn(u, o); return o.k === 'stat' ? o.name : `learned ${o.name}`; }
    this.run.pending.push({ id: this.uid('p'), player: u.owner, unit: u.id, kind: 'level', title: `${u.name}: level ${u.lvl}`, options }); return null;
  }
  private levelOptions(u: Unit): Pending['options'] {
    const un = this.c.meta.unlocks, open = (q: string) => !PROFS[q].unlock || un.includes(q), d = PROFS[u.prof];
    // choices already waiting for this unit count as taken, so two level-ups never offer the same thing
    const waiting = this.run.pending.filter(q => q.unit === u.id).flatMap(q => q.options.map(o => o.v));
    const pool: { w: number; v: Pending['options'][0] }[] = [];
    const sk = (id: string, w: number) => { const s = SKILLS[id]; if (!u.known.includes(id) && !waiting.includes(id)) pool.push({ w, v: { id: 's_' + id, k: 'skill', v: id, name: s.name, desc: s.desc, icon: s.icon } }); };
    const tr = (id: string, w: number) => { if (!(id === 'halcon' && weapon(u).max < 2) && !u.passives.includes(id) && u.passives.length < 4 && !waiting.includes(id)) pool.push({ w, v: { id: 'p_' + id, k: 'passive', v: id, name: TRAITS[id].name, desc: TRAITS[id].desc, icon: 'passive' } }); };
    const re = (id: string, w: number) => { if (!u.knownReactions.includes(id) && !waiting.includes(id)) pool.push({ w, v: { id: 'r_' + id, k: 'reaction', v: id, name: REACTIONS[id].name, desc: REACTIONS[id].desc, icon: 'reaction' } }); };
    d.skills.forEach(s => sk(s, 5)); tr(d.passive, 4); re(d.reaction, 4);
    if (!this.novices()) for (const q of Object.values(PROFS)) if (q.id !== d.id && open(q.id)) { const fit = q.base.str! > q.base.mag! === d.base.str! > d.base.mag!; q.skills.forEach(s => sk(s, fit ? 0.7 : 0.25)); tr(q.passive, 0.5); re(q.reaction, 0.5); }
    const tw: typeof pool = []; if (u.skills.length >= MAX_ACTIVE) for (const s of u.skills) { const own = u.mods?.[s] || []; if (own.length < 2) for (const t of Object.values(TWISTS)) if (!own.includes(t.id) && twistFits(SKILLS[s], t) && !waiting.includes(s + ':' + t.id)) tw.push({ w: 1, v: { id: `t_${s}_${t.id}`, k: 'twist', v: s + ':' + t.id, name: `${SKILLS[s].name}: ${t.name[0].toLowerCase() + t.name.slice(1)}`, desc: t.desc, icon: SKILLS[s].icon } }); }
    const main: Stat = d.base.str! >= d.base.mag! ? 'str' : 'mag', big = u.kind === 'hero' && u.lvl > CHOOSY, bs: [Stat, number][] = big ? [[main, 2], ['hp', 7], ['spd', 2], ['def', 3], ['res', 4], ['mp', 8], ['mov', 1]] : [[main, 1], ['hp', 4], ['spd', 1], ['def', 2], ['res', 3], ['mp', 5], ['mov', 1]];
    if (!this.novices() || u.lvl > 2 || pool.length < 3) /* the first time around, a number is no match for something new to do */ for (const [k, n] of bs) pool.push({ w: k === 'mov' ? 0.5 : 1.3, v: { id: 'x_' + k, k: 'stat', v: k + ':' + n, name: `+${n} ${STATN[k]}`, desc: 'A permanent boost.', icon: 'stat_' + k } });
    const out: Pending['options'] = []; if (tw.length) out.push(this.rng.weighted(tw)); // one, so that a level is still about more than the skills they already have
    while (out.length < 3 && pool.length) { const o = this.rng.weighted(pool); out.push(o); for (let i = pool.length - 1; i >= 0; i--) if (pool[i].v.id === o.id || (o.k === 'stat' && pool[i].v.k === 'stat')) pool.splice(i, 1); }
    return out;
  }
  private learn(u: Unit, o: Pending['options'][0], instead?: string) {
    if (o.k === 'skill') { const at_ = instead ? u.skills.indexOf(instead) : -1; if (!u.known.includes(o.v)) u.known.push(o.v); if (u.skills.length < MAX_ACTIVE) u.skills.push(o.v); else if (at_ >= 0) u.skills[at_] = o.v; else this.ev.push({ e: 'toast', text: `${u.name} learned ${o.name}. You can swap it in: Bag, ${u.name}, Skills` }); this.sturdier(u, 1); }
    if (o.k === 'passive') u.passives.push(o.v);
    if (o.k === 'reaction') { u.knownReactions.push(o.v); u.reaction = o.v; }
    if (o.k === 'twist') { const [s, t] = o.v.split(':'), l = ((u.mods ??= {})[s] ??= []); if (!l.includes(t)) l.push(t); }
    if (o.k === 'stat') { const [k, n] = o.v.split(':'); if (k === 'hp') this.sturdier(u, +n); else (u.base as any)[k] += +n; }
  }
  private pick(p: number, id: string, opt: string, to?: string): string | null {
    const r = this.run, i = r.pending.findIndex(q => q.id === id), q = r.pending[i]; if (!q) return typeof id === 'string' ? null /* the second half of a double tap */ : 'You already chose'; if (q.player !== p && !this.c.solo && this.here(q.player)) return 'That choice isn’t yours'; if (q.kind === 'camp' && r.battle) return 'Not during a fight';
    const o = q.options.find(z => z.id === opt), u = r.units.find(z => z.id === q.unit); if (!o || !u) return 'That option isn’t available';
    r.pending.splice(i, 1); this.learn(u, o, to); if (q.tip) this.listened(q, q.tip === opt);
    if (o.k === 'up') { const it = [...r.units.filter(z => z.team === 0).flatMap(z => Object.values(z.gear)), ...r.bag].find(z => z?.uid === o.v) || u.gear.weapon!; it.up = Math.min(MAX_UP, (it.up || 0) + 1); this.ev.push({ e: 'toast', text: `${ITEMS[it.id].name} +${it.up}`, icon: ITEMS[it.id].icon }); }
    if (o.k === 'gear' && q.give && !this.c.solo) { const a = q.player, b = 1 - a; (r.gifts ??= []).push({ id: this.uid('g'), from: a, to: b, at: this.spot, item: { uid: this.uid('i'), id: o.v } }); this.count(a, 'gift', 1); this.ev.push({ e: 'toast', text: `${this.c.players[a]!.name} has found something for you and wrapped it up`, own: { [a]: `Wrapped, with a bow. ${this.c.players[b]!.name} can open it at the next fire` }, icon: 'gift' }); }
    else if (o.k === 'gear') { this.give(o.v); const w = r.units.find(z => z.id === to), it = r.bag.at(-1)!; if (w && this.controls(p, w) && !r.battle) { this.equip(w, it); this.ev.push({ e: 'toast', text: `${w.name}: ${ITEMS[o.v].name}`, own: { [p]: '' }, icon: ITEMS[o.v].icon }); } else this.ev.push({ e: 'toast', text: this.c.solo ? `${ITEMS[o.v].name} goes in the bag` : `${this.c.players[p]!.name} puts this in the bag: ${ITEMS[o.v].name}`, own: { [p]: `${ITEMS[o.v].name} goes in the bag` }, icon: ITEMS[o.v].icon }); }
    if (o.k === 'camp') this.campPick(p, q, o.v); if (o.k === 'dare') this.dare(q.player, o.v); if (o.k === 'bet' && r.bet) { r.bet[q.player] = +o.v; const n = this.c.players[q.player]!.name; this.ev.push({ e: 'toast', text: `${n} has made a bet`, own: { [q.player]: 'Your bet is safe. Not a word' }, icon: 'clock' }); } if (o.k === 'stat' && q.kind === 'dare') this.eat(u, o.id);
    this.clampUnit(u); return null;
  }
  /** The other one had an opinion. Now everybody knows what became of it. */
  private listened(q: Pending, yes: boolean) {
    const c = this.c, h = this.hero(q.player), o = c.players[1 - q.player]; if (c.solo || !o) return; const A = story.together.advice; this.count(yes ? 1 - q.player : q.player, yes ? 'advice' : 'deaf', 1); if (h && !h.down) this.ev.push({ e: 'say', u: h.id, text: this.line(yes ? A.yes : A.no).replaceAll('{b}', o.name) });
  }
  /** What people were saying about tonight turned out to be true. */
  private word(set: string) { const r = this.run; if (r.word !== set || r.flags.word) return; r.flags.word = 1; this.c.meta.ecos += WORD_ECHOES; this.ev.push({ e: 'toast', text: `They were right about ${SETS[set].name}. +${WORD_ECHOES} echoes`, icon: 'chat' }); }
  private equip(u: Unit, it: Item) {
    const r = this.run, d = ITEMS[it.id]; const full = u.hp >= maxHp(u), fm = u.mp >= maxMp(u), sl = d.kind as Slot, old = u.gear[sl], b3 = Object.values(setCounts(u)).some(n => n >= 3), mixed = blendOf(u), was = stats(u); r.bag.splice(r.bag.indexOf(it), 1); if (old) r.bag.push(old); u.gear[sl] = it; this.clampUnit(u); if (full) u.hp = maxHp(u); if (fm) u.mp = maxMp(u);
    const sc2 = setCounts(u); if (d.set && sc2[d.set] === 3 && !b3) { this.word(d.set); this.keep('set'); this.ev.push({ e: 'banner', text: SETS[d.set].name, sub: SETS[d.set].b3.text, kind: 'set', say: SETS[d.set].desc, ...this.gleam(u, was, d.set) }); this.ev.push({ e: 'fx', k: 'set:' + d.set, x: u.x, y: u.y }); }
    if (d.set && sc2[d.set] === 4 && (!old || ITEMS[old.id].set !== d.set)) this.ev.push({ e: 'banner', text: 'All four!', sub: `${SETS[d.set].name}. ${B4.text}`, kind: 'set', say: SETS[d.set].name, ...this.gleam(u, was, d.set) }, { e: 'fx', k: 'set:' + d.set, x: u.x, y: u.y });
    this.mixed(u, mixed, d.set, was);
  }
  /** What a set does to somebody the moment it comes together, for both phones to see: what they hit with, and whatever else has grown the most. */
  private gleam(u: Unit, was: ReturnType<typeof stats>, set: string, what = `${set}_${now3(u, set)}`): Pick<Extract<Ev, { e: 'banner' }>, 'u' | 'set' | 'up'> {
    const seen = `gleam_${u.id}_${what}`; if (this.run.flags[seen]) return {}; this.run.flags[seen] = 1; /* once a night: they may take it off and put it on as often as they like */
    const now = stats(u), own = ITEMS[PROFS[u.prof].weapon].stat, grown = (k: string) => ((now as any)[k] - (was as any)[k]) / Math.max(5, (was as any)[k]) + (k === own ? 9 : 0);
    return { u: u.id, set, up: ['str', 'mag', 'hp', 'def', 'spd', 'mp', 'crit', 'mov'].filter(k => (now as any)[k] > (was as any)[k] && (own === k || (k !== 'str' && k !== 'mag'))).sort((a, b) => grown(b) - grown(a)).slice(0, 2).map(k => [STATN[k], (was as any)[k], (now as any)[k]]) };
  }
  /** Two halves of different sets have just met in somebody. */
  private mixed(u: Unit, was: ReturnType<typeof blendOf>, set: string | undefined, before: ReturnType<typeof stats>) {
    const r = this.run, mix = blendOf(u); if (mix && mix !== was) { const l = (this.c.meta.blends ??= []), fresh = !l.includes(mix.id); if (fresh) { l.push(mix.id); (this.c.meta.mixes ??= {})[mix.id] = { p: u.owner, at: Date.now() }; this.c.meta.ecos += MIX_ECHOES; if (l.length >= 5) this.keep('mix5'); if (l.length >= Object.keys(BLENDS).length) this.keep('mix10'); } mix.pair.forEach(k => this.word(k)); this.ev.push({ e: 'banner', text: mix.name, sub: `${fresh ? `You’ve found one! +${MIX_ECHOES} echoes. ` : ''}${mix.b.text}`, kind: 'set', ...this.gleam(u, before, set || mix.pair[0], mix.id) }, { e: 'fx', k: 'set:' + (set || mix.pair[0]), x: u.x, y: u.y }); if (fresh) r.journal.push(`You put two halves together and found ${mix.name}.`); }
  }
  /** Every companion has one story, in several evenings. They remember where they left it. */
  private chapter(cp?: Unit) { const l = cp && (COMPS[cp.comp!]?.camp as string[]), n = (cp && this.c.meta.tales?.[cp.comp!]) || 0; if (!cp || !l) return 'Somebody has something to tell you.'; return n >= l.length ? `${cp.name} tells it again, from ${n % l.length ? 'where you left it' : 'the beginning'}.` : n ? `${cp.name} goes on with the story: part ${n + 1} of ${l.length}.` : `${cp.name} has something to tell you.`; }
  private campPick(_p: number, q: Pending, v: string) {
    const r = this.run, mine = r.units.filter(u => u.owner === q.player && u.team === 0), h = this.hero(q.player), cp = mine.find(u => u.kind === 'comp'), c = this.ctx();
    if (v === 'descansar') { mine.forEach(u => { if (u.down) revive(c, u, 0.6); else heal(c, u, maxHp(u) * 0.6); u.mp = maxMp(u); }); this.run.flags['rested' + q.player] = 1; this.give('pluma'); this.ev.push({ e: 'toast', text: this.c.solo ? `Under the blanket there was a ${ITEMS.pluma.name.toLowerCase()}, for whoever falls next` : '', own: { [q.player]: `Under the blanket there was a ${ITEMS.pluma.name.toLowerCase()}, for whoever falls next` }, icon: ITEMS.pluma.icon }); }
    if (v === 'entrenar') mine.forEach(u => { const up = u.skills.filter(s => { const k = rank(u, s); u.uses[s] = (u.uses[s] || 0) + 5; return rank(u, s) > k; }); this.ev.push({ e: 'toast', text: up.length ? `${u.name} ranked up: ${up.map(s => `${SKILLS[s].name} ${rank(u, s)}`).join(', ')}` : `${u.name} is close to ranking up` }); });
    if (v === 'forjar') mine.forEach(u => { if (u.gear.weapon) u.gear.weapon.up = Math.min(MAX_UP, (u.gear.weapon.up || 0) + 1); });
    if (v === 'historia' && cp) { cp.trust = (cp.trust || 0) + 2; mine.forEach(u => this.sturdier(u, 4)); r.flags.hermandad = (r.flags.hermandad || 0) + 1; const T = this.c.meta.tales ??= {}, k = cp.comp!, l = COMPS[k].camp as string[]; (r.tales ??= []).push({ who: cp.name, text: l[(T[k] || 0) % l.length] }); T[k] = (T[k] || 0) + 1; const late = r.pending.find(z => z.kind === 'camp'), n = this.c.players[q.player]!.name; if (late && !this.c.solo) this.ev.push({ e: 'toast', text: `${n} has asked ${cp.name} for a story`, own: { [q.player]: `${cp.name} will begin once ${this.c.players[late.player]!.name} is sitting down too` }, icon: 'fire' }); }
    const T = v === 'ensenar' ? this.teaches(q.player) : null; if (T) { r.pending.push({ id: this.uid('p'), player: T.to.owner, unit: T.to.id, kind: 'level', title: UNLOCKS.ensenar.name, options: this.rng.shuffle(T.l).slice(0, 4).map(lesson) }); this.ev.push({ e: 'say', u: T.from.id, text: this.line(story.together.meal.teach) }); }
    this.ev.push({ e: 'emote', u: h.id, k: 'fuego' }); if (!r.pending.some(z => z.kind === 'camp')) this.wordless(); if (r.tales && !r.pending.some(z => z.kind === 'camp')) { this.ev.push({ e: 'cine', lines: r.tales }); delete r.tales; } // stories wait until nobody is still choosing
  }
  private loadout(p: number, a: Extract<Action, { a: 'loadout' }>, u?: Unit) {
    if (!u || !this.controls(p, u)) return 'That one isn’t yours'; if (this.run.battle) return 'Not during a fight';
    const s = [...new Set(a.skills)].filter(k => u.known.includes(k)).slice(0, MAX_ACTIVE); if (!s.length) return 'Pick at least one skill'; u.skills = s; if (a.reaction && u.knownReactions.includes(a.reaction)) u.reaction = a.reaction; return null;
  }
  // ───────── exploring ─────────
  private exploreAct(p: number, a: Action, u?: Unit): string | null {
    const r = this.run, sc = r.scene, h = this.hero(p);
    switch (a.a) {
      case 'walk': {
        if (!u || !this.controls(p, u)) return 'That one isn’t yours'; if (u.down) return 'They need rest'; if (r.prompt && !['travel', 'depart'].includes(r.prompt.kind)) return 'There’s a vote going on';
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
        const t = at(sc.map, a.x, a.y); if (!t?.o || dist(h, a) > 2) return 'Get closer'; if (t.o === 'chestOpen') return null;
        if (t.o === 'chest') { setTile(this.ctx(), a.x, a.y, { o: 'chestOpen' }, 'open'); if (sc.kind === 'treasure') { this.c.players.forEach((s, i) => s && this.relic(i, 'A hidden treasure')); r.gold += 20; this.ev.push({ e: 'toast', text: '+20 gold' }); } else this.openChest(h); this.count(p, 'chest', 1); return null; }
        if (t.o === 'fire' && sc.kind === 'camp') { const k = 'camp_' + r.area + '_' + r.room; if (r.flags[k]) return r.pending.some(q => q.player === p && q.kind === 'camp') ? null : 'The campfire has given all it had. Stay as long as you like'; r.flags[k] = 1; if (this.novices() && (r.spark || 0) < SPARK) { r.spark = SPARK; this.ev.push({ e: 'toast', text: this.c.solo ? 'Everybody’s warm. In the next fight there’s a new button: two of your people strike together' : 'You two are warm. In the next fight there’s a new button: the two of you strike together', icon: 'link' }); } // or the best thing they can do together would come too late to be seen

          this.c.players.forEach((s, i) => { if (!s) return; const cp = r.units.find(z => z.owner === i && z.kind === 'comp'); r.pending.push({ id: this.uid('p'), player: i, unit: this.hero(i).id, kind: 'camp', title: 'By the campfire', options: [{ id: 'descansar', k: 'camp', v: 'descansar', name: 'Rest', desc: `${cp ? 'You and your companion get' : 'You get'} back 60% health and all your mana, plus a shield of 10 for the next fight and a dawn feather, for when somebody falls.`, icon: 'heal' }, ...(this.novices() ? [] : [{ id: 'entrenar', k: 'camp', v: 'entrenar', name: 'Train', desc: 'Every equipped skill gets 5 uses closer to its next rank, which makes it stronger.', icon: 'sword' }]), { id: 'forjar', k: 'camp', v: 'forjar', name: 'Sharpen', desc: cp ? '+2 power for your weapon and your companion’s.' : '+2 power for your weapon.', icon: 'anvil' }, ...(cp ? [{ id: 'historia', k: 'camp', v: 'historia', name: 'Listen to a story', desc: `${this.chapter(cp)} +4 max health for you and your companion.`, icon: 'hymn' }] : []), ...(this.teaches(i) ? [{ id: 'ensenar', k: 'camp', v: 'ensenar', name: 'Teach', desc: this.c.solo ? `${cp!.name} shows you something. You learn one of their skills.` : `${this.hero(1 - i).name} learns one of your skills. They pick which one.`, icon: 'link' }] : [])] }); }); return null; }
        if (TOYS.includes(t.o)) return this.toy(p, h, t.o, a.x, a.y);
        if (BREAKABLE[t.o] && t.o !== 'crystal') { breakProp(this.ctx(), a.x, a.y, h); return null; }
        return 'Nothing to do here';
      }
      case 'talk': {
        if (a.npc.startsWith('comp:')) { const m = r.units.find(q => q.id === a.npc.slice(5) && q.kind === 'comp'); if (!m) return 'They’re not here'; const L = COMPS[m.comp!].talk; const k = 'talk_' + m.id + r.area; if (!r.flags[k]) { r.flags[k] = 1; m.trust = (m.trust || 0) + 1; } this.ev.push({ e: 'say', u: m.id, text: L[Math.min(L.length - 1, r.area)] }); return null; }
        const n = sc.npcs.find(q => q.id === a.npc); if (!n) return 'They’re not here'; if (dist(n, h) > 3) return 'Get closer'; if (n.role === 'statue') { this.ev.push({ e: 'say', u: n.id, text: this.plaque(+n.id.slice(6)) }); return null; }
        const ref = (story.refuges as any[])[r.area], d = ref.npcs.find((q: any) => q.id === n.id) || Object.values(ref.extra || {}).find((q: any) => q.id === n.id) || story.peddler as any, L = this.lines(n.id, d.lines);
        const i = r.talk[n.id] || 0; r.talk[n.id] = i + 1; n.f = dirTo(n, h); this.ev.push({ e: 'face', u: n.id, f: n.f }); this.ev.push({ e: 'say', u: n.id, text: gender(L[whichLine(i, L.length - d.lines.length, d.lines.length, Math.max(0, r.n - 2))], h.pronoun) });
        if (n.role === 'gift' && i === 0) { this.give(d.item); this.ev.push({ e: 'toast', text: `You received: ${ITEMS[d.item].name}`, icon: ITEMS[d.item].icon }); } return null;
      }
      case 'back': { // from the map, to any cleared room they can walk to without opening a new door
        const t = this.node(a.to), way = t?.visited && t.cleared && !t.shut ? this.wayBack(t.id) : null; if (!way || r.place !== 'dungeon') return 'There’s no way back there'; if (r.prompt) return 'There’s a vote going on'; if (!sc.cleared) return 'Not yet'; if (t!.id === r.room) return null;
        const wait = this.owing(p, false); if (wait !== undefined) return wait;
        this.enterRoom(t!.id, way); this.leads(p); return null;
      }
      case 'exit': {
        const e = sc.exits.find(q => q.to === a.to); if (!e) return a.to === r.room ? null : 'There’s no exit there'; /* both of them asked at once */ const q = r.prompt; if (q && (q.kind === 'travel' || q.kind === 'depart')) { if (q.data.to !== a.to && !q.votes[p] && q.kind === 'travel' && !q.data.fork && this.owing(p, false) === undefined) { const by = q.by ?? 1 - p, was = sc.exits.find(z => z.to === q.data.to); if (was) { r.prompt = { id: q.id, kind: 'travel', by, title: 'Which way?', text: '', options: [was, e].map((z, i, l) => ({ id: z.to, text: this.ahead(z) + (this.ahead(l[0]) !== this.ahead(l[1]) ? '' : ` (${this.aside(l[0]) === this.aside(l[1]) ? z.label : this.aside(z) ? 'detour' : 'onward'})`) })), votes: this.c.players.map((_, i) => (i === by ? was.to : a.to)), data: { to: was.to, fork: 1 } }; this.tally(); return null; } } if (q.data.to !== a.to) return q.votes[p] ? 'You’re already asking to go somewhere else' : `${this.c.players[q.by ?? 1 - p]?.name || 'Somebody'} wants to go another way. Answer first`; if (!q.votes[p]) { q.votes[p] = 'si'; this.tally(); } return null; } if (q) return 'There’s a vote going on'; if (!sc.cleared && !r.scene.cleared) return 'Not yet';
        const dep = e.to === 'depart' || e.to === 'refuge', wait = this.owing(p, dep); if (wait !== undefined) return wait;
        const t = dep ? null : this.node(e.to), lair = t?.kind === 'boss' && !t.visited, v = this.c.players.map((_, i) => (i === p && !(lair && this.c.solo) ? 'si' : null)); const left = (sc.kind === 'start' || this.novices()) && !this.c.solo && sc.map.tiles.some(z => z.o === 'chest'); if (t && !t.visited && sc.kind === 'start' && sc.exits.length === 1 && !left) { this.enterRoom(e.to, r.room); return null; } // they have just agreed to leave, and there is only one way
        if (t?.visited && t.cleared) { this.enterRoom(e.to, r.room); this.leads(p); return null; } // nothing to agree on in a place they both know
        r.prompt = { id: this.uid('v'), kind: dep ? 'depart' : 'travel', by: p, title: dep ? (e.to === 'refuge' ? 'The road goes on' : 'Leave the refuge') : lair ? 'The guardian is in there' : `Head ${e.label}${t && AHEAD[t.kind] ? ': ' + AHEAD[t.kind] : ''}`, text: dep ? (e.to === 'refuge' ? 'There are lit windows up ahead.' : `Next stop: ${e.label}. There’s no rush.`) : lair ? this.readiness() : t?.visited ? 'You’ve been here before.' : t && detour(t) && this.detours() < 99 ? (this.detours() > 1 ? 'It’s a detour. There’s time for two.' : 'It’s a detour, and the last one there’s time for.') : (t?.kind === 'elite' && this.frail() ? this.frail() + ' ' : '') + (left ? 'There’s still a present here that nobody has touched. Go anyway?' : 'Shall we?'), ...(lair ? { art: 'lair', words: this.brave() } : {}), options: [{ id: 'si', text: lair ? 'Go in' : 'Let’s go' }, { id: 'no', text: 'One moment' }], votes: v, data: { to: e.to }, ...(!dep && !lair && !left && !(t && !t.visited && (t.kind === 'elite' || (t.kind === 'fight' && r.units.some(u => u.team === 0 && u.hp < maxHp(u) * 0.35)))) ? { easy: true } : {}) };
        this.tally(); return null;
      }
      case 'equip': {
        if (!u || !this.controls(p, u)) return 'That one isn’t yours'; const it = r.bag.find(q => q.uid === a.uid); if (!it) return 'It’s not in the bag anymore'; if (ITEMS[it.id].kind === 'use') return 'That can’t be equipped'; this.equip(u, it); return null;
      }
      case 'unequip': { if (!u || !this.controls(p, u)) return 'That one isn’t yours'; const it = u.gear[a.slot]; if (!it || a.slot === 'weapon') return 'That can’t be taken off'; delete u.gear[a.slot]; r.bag.push(it); this.clampUnit(u); return null; }
      case 'buy': { if (!this.market) return 'There’s no shop here'; const g = r.shop[a.shop]?.find(q => q.item.uid === a.uid); if (!g || g.sold) return 'It’s already sold'; if (r.gold < g.price) return 'Not enough gold'; r.gold -= g.price; g.sold = true; if (g.order) r.shop[a.shop].forEach(q => { if (q.order) q.sold = true; }); r.bag.push(g.item); const d = ITEMS[g.item.id], now = d.kind === 'use' ? '' : `${d.name} is in the bag. Open it to put it on somebody`; /* what they find gets put on at once, so they expect it here too */ this.ev.push({ e: 'toast', text: (this.c.solo && now) || `${this.c.players[p]!.name} bought ${d.name}`, own: now ? { [p]: now } : undefined, icon: d.icon }); return null; }
      case 'sell': { if (!this.market) return 'There’s no shop here'; const i = r.bag.findIndex(q => q.uid === a.uid); if (i < 0) return 'It’s gone'; const it = r.bag[i]; r.bag.splice(i, 1); const g = Math.floor(ITEMS[it.id].price * 0.5); r.gold += g; this.ev.push({ e: 'toast', text: `${this.c.players[p]!.name} sold ${ITEMS[it.id].name} for ${g} gold`, icon: 'coin' }); return null; }
      case 'fuse': {
        const t = r.units.find(q => q.id === a.u && q.team === 0); if (!this.forge) return 'Only the last forge can do that'; if (!t || !Object.hasOwn(SETS, a.set)) return 'That isn’t possible'; if (!this.controls(p, t)) return 'That one isn’t yours'; if (t.fuse) return 'Once is enough for anybody'; if (r.gold < FUSE_GOLD) return 'Not enough gold';
        const full = t.hp >= maxHp(t), fm = t.mp >= maxMp(t), was = blendOf(t), before = stats(t); r.gold -= FUSE_GOLD; t.fuse = a.set; this.clampUnit(t); if (full) t.hp = maxHp(t); if (fm) t.mp = maxMp(t); this.ev.push({ e: 'fx', k: 'set:' + a.set, x: t.x, y: t.y }, { e: 'banner', text: SETS[a.set].name, sub: `${t.name} carries it inside now. ${SETS[a.set].b2.text}`, kind: 'set', ...this.gleam(t, before, a.set) }); r.journal.push(`The last forge put ${SETS[a.set].name} into ${t.name}.`); this.mixed(t, was, a.set, before); return null;
      }
      case 'upgrade': { if (!this.market) return 'You need a forge'; const it = [...r.bag, ...r.units.flatMap(q => Object.values(q.gear))].find(q => q && q.uid === a.uid); if (!it || ITEMS[it.id].kind === 'use') return 'That can’t be upgraded'; const n = it.up || 0; if (n >= 5) return 'It’s already at its best'; const cost = upgradeCost(it); if (r.gold < cost) return 'Not enough gold'; r.gold -= cost; it.up = n + 1; return null; }
      case 'parcel': { const to = 1 - p, T = this.c.players[to], cost = parcelCost(r.area); if (this.c.solo || !T) return 'There’s nobody to give it to'; if (!this.market) return 'There’s no shop here'; if (r.gifts?.some(g => g.from === p)) return `${T.name} hasn’t opened the last one yet`; if (r.gold < cost) return 'Not enough gold'; r.gold -= cost; (r.gifts ??= []).push({ id: this.uid('g'), from: p, to, at: r.place === 'refuge' ? this.spot : 'road', item: { uid: this.uid('i'), id: this.rollGear(to), up: r.area }, blind: true }); this.count(p, 'gift', 1); this.ev.push({ e: 'toast', text: `${this.c.players[p]!.name} bought a mystery parcel for you`, own: { [p]: `A mystery parcel for ${T.name}` }, icon: 'gift' }); return null; }
      case 'dinner': { const D = story.together.dinner[r.area]; if (r.place !== 'refuge') return 'Nobody is cooking here'; if (r.ate === r.area) return 'Nobody could eat another bite'; if (r.gold < D.price) return 'Not enough gold'; r.gold -= D.price; r.ate = r.area; const us = r.units.filter(q => q.team === 0); us.forEach(q => { q.base.hp += D.hp; q.hp = Math.min(maxHp(q), q.hp + D.hp + (this.vow('hearths') ? Math.ceil(maxHp(q) / 2) : 0)); }); this.ev.push({ e: 'fx', k: 'dinner', x: h.x, y: h.y }, { e: 'toast', text: `${D.name}. +${D.hp} max health for everyone`, icon: 'cookie' }, { e: 'say', u: this.rng.pick(us).id, text: D.line }); r.journal.push(`${this.c.players[p]!.name} paid for dinner: ${D.name[0].toLowerCase() + D.name.slice(1)}.`); return null; }
      case 'wrap': return this.wrap(p, a.uid, a.note);
      case 'unwrap': return this.unwrap(p, a.id);
      case 'bagUse': { if (!u || u.team) return 'Pick someone'; const i = r.bag.findIndex(q => q.uid === a.uid), it = r.bag[i]; if (!it) return 'It’s gone'; const d = ITEMS[it.id].use; if (!d || d.throwDmg) return 'It’s no use here'; const c = this.ctx(); if (d.revive) { if (!u.down) return 'They’re on their feet'; revive(c, u, 0.5); } else { if (u.down) return 'They’re down'; if (d.heal && !d.mp && u.hp >= maxHp(u)) return 'They’re already healthy'; if (d.heal) heal(c, u, d.heal); if (d.mp) u.mp = Math.min(maxMp(u), u.mp + d.mp); } r.bag.splice(i, 1); return null; }
    }
    return 'at' in a ? null /* an order for a fight that the other one has just ended */ : 'Not now';
  }
  /** Fishing, for the quiet places. The first call casts the line and says when something will bite; the second says how fast the player pulled. */
  private fish(p: number, ms?: number): string | null {
    const r = this.c.run; if (!r || r.battle || r.place !== 'refuge') return 'Not now'; const h = this.hero(p), m = r.scene.map, F = story.fish, i = m.tiles.findIndex((t, k) => t.o === 'hole' && dist(h, { x: k % m.w, y: Math.floor(k / m.w) }) <= 2), R = this.rng; if (i < 0) return 'Get closer to the water';
    const x = i % m.w, y = Math.floor(i / m.w), say = (text: string) => this.ev.push({ e: 'say', u: h.id, text }); if (ms === undefined) { h.f = dirTo(h, { x, y }); (r.lines ??= {})[p] = { from: Date.now() }; this.ev.push({ e: 'face', u: h.id, f: h.f }, { e: 'cast', u: h.id, ms: R.int(1800, 7000), x, y }); return null; }
    if (!(ms >= 0)) { say(R.pick(F.early)); this.haul(p, 0); return null; } if (ms > BITE) { say(R.pick(F.late)); this.haul(p, 0); return null; }
    const all = (this.c.meta.fish ??= {}), me = (all[p] ??= { n: 0, best: 0, name: '' }); if (R.chance(0.09)) { const n = (me.boots = (me.boots || 0) + 1), b = Object.values(all).reduce((s, q) => s + (q.boots || 0), 0); say(F.boots[Math.min(b, F.boots.length) - 1]); if (b >= 2) this.keep('boots'); void n; this.haul(p, 0); return null; }
    const q = 1 - Math.max(0, ms - 180) / (BITE - 180), pool = F.places[r.area].filter(f => f.w > 1 || q > 0.45), f = R.weighted(pool.map(v => ({ w: v.w, v }))), cm = Math.round(f.min + (f.max - f.min) * (q * 0.6 + R.next() * 0.4)), top = Object.values(all).reduce((s, z) => Math.max(s, z.best), 0);
    const k = `fish_${r.area}_${p}`, paid = (r.flags[k] || 0) < 3, gold = paid ? Math.min(14, 4 + Math.round(cm / 12)) : 0; r.flags[k] = (r.flags[k] || 0) + 1; r.gold += gold; me.n++; if (r.flags[k] === 3) this.ev.push({ e: 'toast', text: 'This water is out of gold, but not out of fish', icon: 'hook' }); if (cm > me.best) { me.best = cm; me.name = f.name; }
    this.ev.push({ e: 'catch', u: h.id, x, y, cm, name: f.name, line: f.line, gold: gold || undefined }); say(`${f.name}, ${cm} cm!`); if (top && cm > top) this.ev.push({ e: 'toast', text: `${this.c.players[p]!.name} has the biggest catch so far: ${cm} cm`, icon: 'hook' });
    this.count(p, 'fish', 1); if (cm >= 90) this.keep('bigfish'); this.haul(p, cm); return null;
  }
  /** Who can still make one, once everybody has sat down at the campfire of this room. */
  private sticks() { const r = this.run, k = `${r.area}_${r.room}`; return r.scene.kind === 'camp' && r.flags['camp_' + k] ? [0, 1].map(p => !!this.c.players[p] && !r.flags[`treat_${k}_${p}`]) : undefined; }
  /** Something made over a campfire for the other player. How long it stayed there, from 0 to 100, decides what they get. */
  private treat(p: number, v: number): string | null {
    const r = this.run, T = story.together.treat, left = r && !r.battle && this.sticks(); if (!left) return 'Not now'; if (!left[p]) return T.again; if (!(v >= 0)) return null; r.flags[`treat_${r.area}_${r.room}_${p}`] = 1;
    const c = this.c, to = c.solo ? p : 1 - p, me = this.hero(p), him = c.solo ? r.units.find(u => u.kind === 'comp') || me : this.hero(to), how = v < DONE[0] ? 'low' : v <= DONE[1] ? 'good' : 'high', name = (t: string) => t.replaceAll('{a}', c.solo ? me.name : c.players[p]!.name).replaceAll('{b}', c.solo ? him.name : c.players[to]!.name), X = this.ctx();
    if (how === 'good') { r.units.filter(u => u.team === 0 && u.owner === to && !u.down).forEach(u => heal(X, u, Math.ceil(maxHp(u) * 0.15))); r.flags['treat' + him.owner] = 1; } if (how === 'high' && !him.silly && !him.boot) him.silly = T.high.wear;
    this.count(p, 'treat', 1); this.ev.push({ e: 'say', u: me.id, text: this.rng.pick(T[how].say) }, { e: 'toast', text: name(T[how].to), own: { [p]: name(T[how].own), ...(how === 'low' ? {} : { [to]: c.solo ? name(T[how].own) : '' }) }, icon: 'treat' }, { e: 'fx', k: how === 'high' ? 'smoke' : 'toy:stove', x: him.x, y: him.y }); if (!c.solo && how !== 'low') this.ask(to, how === 'good' ? 'treat' : 'spoilt', T[how].gets); return null;
  }
  /** Two lines in the water at the same time make a contest. The loser wears an old boot for a hat. */
  private haul(p: number, cm: number) {
    const r = this.run, L = r.lines, a = L?.[p], b = L?.[1 - p]; if (!L || !a) return; a.cm = cm; if (!b || Math.abs(a.from - b.from) > CONTEST) { if (b?.cm !== undefined) delete L[1 - p]; return; } if (b.cm === undefined) return; delete r.lines;
    const T = story.together.boot, n = (i: number) => this.c.players[i]!.name, cms = (i: number) => (i === p ? cm : b.cm!), win = cms(0) === cms(1) ? -1 : cms(0) > cms(1) ? 0 : 1; if (win < 0) { this.ev.push({ e: 'toast', text: cm ? `${cm} cm each! It’s a tie.` : T.none, icon: 'hook' }); return; }
    const lose = this.hero(1 - win); delete this.hero(win).boot; lose.boot = true; this.count(win, 'angler', 1); this.ev.push({ e: 'banner', text: T.title, sub: `${n(win)} ${cms(win)} cm, ${n(1 - win)} ${cms(1 - win) ? cms(1 - win) + ' cm' : 'nothing'}. ${T.end.replaceAll('{who}', n(1 - win))}`, kind: 'level' });
  }
  /** Asking somebody to hurry up starts out polite. */
  private waited = { t: '', n: [0, 0], at: [0, 0] };
  private hurry(p: number, h: Unit) {
    const r = this.run, b = r.battle, w = this.waited, t = `${r.scene.id}/${b?.turn}`, H = story.together.hurry; if (this.c.solo) return; if (w.t !== t) { w.t = t; w.n = [0, 0]; } const now = Date.now(); if (now - w.at[p] < 1500) return; w.at[p] = now; const n = ++w.n[p];
    if (n > H.length + 1 || h.down) return; if (n <= H.length) { this.ev.push({ e: 'say', u: h.id, text: this.line(H[n - 1]) }); return; }
    if (b && !h.silly && !h.boot) { h.silly = 'beard'; this.count(p, 'beard', 1); this.ev.push({ e: 'say', u: h.id, text: this.line(story.together.beard) }); this.ask(1 - p, 'hurry'); }
  }
  /** Whoever loses at something silly looks the part for a while. */
  private wear(p: number, k: 'ears' | 'snowman') { const u = this.hero(p), what = story.night.card.wears[k], till = ALL_NIGHT.includes(k) ? 'a guardian has seen them' : 'the next fight is over'; if (!u || this.c.solo) return; delete u.boot; u.silly = k; this.ev.push({ e: 'toast', text: `${this.c.players[p]!.name} wears ${what} until ${till}`, own: { [p]: `You’re wearing ${what} until ${till}` }, icon: 'smile' }); }
  /** Snowballs going both ways, one after another, are a war. */
  private war = { n: [0, 0], at: 0 };
  private battlefield(p: number, to: Unit) {
    const w = this.war, q = 1 - p, now = Date.now(); if (now - w.at > 20000) w.n = [0, 0]; w.at = now; const cold = !w.n[q] || !w.n[p]; w.n[p]++; if (!w.n[q]) { w.n[p] = Math.min(w.n[p], SNOW_WAR - 2); return; } /* the other one hasn't thrown anything yet */
    if (cold) this.ev.push({ e: 'banner', text: 'Snowball war!', sub: `The first to land ${SNOW_WAR} wins.`, kind: 'small' }); this.ev.push({ e: 'float', u: to.id, text: w.n[p] === SNOW_WAR - 1 ? 'One more!' : `${w.n[p]} of ${SNOW_WAR}`, color: '#dff0ff' }); if (w.n[p] < SNOW_WAR) return;
    const n = this.c.players[p]!.name; this.ev.push({ e: 'banner', text: `${n} wins the war`, sub: `${w.n[p]} to ${w.n[q]}. There will be stories about this.`, kind: 'level' }); this.count(p, 'war', 1); this.count(q, 'warlost', 1); w.n = [0, 0]; this.wear(q, 'snowman');
  }
  private thrown = [0, 0]; private snow(p: number, id?: string): string | null {
    const r = this.c.run; if (!r) return this.c.stage === 'lobby' ? this.pelt(p, this.c.players[p]!) : null; const now = Date.now(), h = this.hero(p); if (!h || now - (this.thrown[p] || 0) < 450) return null; this.thrown[p] = now;
    const foe = r.battle && h.down ? r.units.find(u => u.id === id && u.team === 1) : undefined; if (foe) return this.fromBelow(p, h, foe);
    const people = [...r.units.filter(u => u.team === 0 && !u.down && u !== h), ...r.scene.npcs], to = people.find(u => u.id === id) || r.units.find(u => u.kind === 'hero' && u.owner !== p && !u.down) || people[0]; if (!to) return 'Nobody to throw it at';
    const T = (story as any).together?.snow, hit = Math.random() < 0.78; h.f = dirTo(h, to); this.ev.push({ e: 'snow', u: h.id, to: to.id, hit }); if (!hit) { if (T && Math.random() < 0.5) this.ev.push({ e: 'say', u: to.id, text: this.line(T.miss) }); return null; }
    const z = 'owner' in to && to.team === 0 && to.kind === 'hero' && !this.c.solo && to.owner !== p ? this.c.players[to.owner] : null; if (z && (z.dozing || !z.online || z.gone) && (to as Unit).flakes !== BURIED) { const w = to as Unit, k = w.flakes = (w.flakes || 0) + 1; this.count(p, 'snow', 1); this.ev.push({ e: 'float', u: to.id, text: k === BURIED ? 'A snowman!' : `${k} of ${BURIED}`, color: '#dff0ff' }); return null; }
    this.count(p, 'snow', 1); if (r.battle) { this.count(p, 'snowfight', 1); this.packed(p, to); } else if (!this.c.solo && to === this.hero(1 - p)) this.battlefield(p, to); if (T && Math.random() < 0.45) this.ev.push({ e: 'say', u: to.id, text: this.line(T.hit) }); return null;
  }
  /** On a night with good snow, being hit by the other one does you good. Once a turn each. */
  private packed(p: number, to: Unit | Npc) { const b = this.run.battle!, f = (b.once ??= {}), k = 'packed' + p, u = this.run.units.find(q => q === to); if (b.odd !== 'packing' || b.phase !== 0 || !u || u.kind !== 'hero' || u.owner === p || u.down || u.hp >= maxHp(u) || f[k] === b.turn) return; f[k] = b.turn; heal(this.ctx(), u, 3); }
  /** Being down doesn't mean having nothing to say. One snowball a turn, that always hits, stings a little and makes them look this way. */
  private fromBelow(p: number, h: Unit, foe: Unit): string | null {
    const b = this.run.battle!, f = (b.once ??= {}), k = 'below' + p; if (b.phase !== 0) return 'It’s the enemy’s turn'; if (f[k] === b.turn) return 'One snowball a turn is all you can manage down there'; f[k] = b.turn;
    const c = this.ctx(); this.ev.push({ e: 'snow', u: h.id, to: foe.id, hit: true }); foe.f = dirTo(foe, h); this.ev.push({ e: 'face', u: foe.id, f: foe.f }); this.ev.push({ e: 'say', u: h.id, text: this.line(story.together.below) }); hurt(c, foe, 1, { src: h }); this.count(p, 'below', 1); this.afterAct(c); return null;
  }
  /** Where a present was wrapped, so it cannot be opened on the spot. */
  private get spot() { const r = this.run; return r.place === 'refuge' ? 'refuge' + r.area : r.area + '/' + r.room; }
  private wrap(p: number, uid: string, note?: string): string | null {
    const r = this.run, to = 1 - p, T = this.c.players[to]; if (this.c.solo || !T) return 'There’s nobody to give it to'; if (r.place !== 'refuge') return 'You can only wrap things in a refuge'; const l = (r.gifts ??= []); if (l.some(g => g.from === p)) return `${T.name} hasn’t opened the last one yet`;
    const i = r.bag.findIndex(q => q.uid === uid); if (i < 0) return 'It’s not in the bag anymore'; const item = r.bag.splice(i, 1)[0]; l.push({ id: this.uid('g'), from: p, to, at: this.spot, item, note: short(note, 90) || undefined });
    this.count(p, 'gift', 1); this.ev.push({ e: 'toast', text: `${this.c.players[p]!.name} wrapped a present for you`, own: { [p]: `Wrapped, with a bow. ${T.name} can open it at the next fire` }, icon: 'gift' }); return null;
  }
  /** Shaking a present says something about it, and then nothing at all. */
  private shake(p: number, id: string): string | null {
    const r = this.c.run, g = r?.gifts?.find(q => q.id === id), h = r && this.hero(p); if (!r || !g || !h || g.to !== p) return 'That isn’t for you'; const S = story.together.shake as unknown as Record<string, string> & { first: string[]; more: string[] }, n = (g.shakes = (g.shakes || 0) + 1);
    this.ev.push({ e: 'fx', k: 'shake', x: h.x, y: h.y }, { e: 'say', u: h.id, text: (n === 1 ? S.first[r.uid % S.first.length] : n === 2 ? S[ITEMS[g.item!.id].kind] : S.more[(n - 3) % S.more.length]).replaceAll('{who}', this.c.players[g.from]!.name) }); return null;
  }
  /** Presents wait for the next fire. Being wrapped with care leaves things better than they were. */
  private unwrap(p: number, id: string): string | null {
    const r = this.run, g = r.gifts?.find(q => q.id === id); if (!g || g.to !== p) return 'That isn’t for you'; if (g.at === this.spot || !(r.place === 'refuge' || r.scene.kind === 'camp')) return 'Wait until the next fire'; r.gifts = r.gifts!.filter(q => q !== g);
    const it = g.item!, d = ITEMS[it.id], use = d.kind === 'use', from = this.hero(g.from), me = this.hero(p); if (use) this.give(it.id, 2); else { it.up = Math.min(MAX_UP, (it.up || 0) + 1); r.bag.push(it); }
    this.ev.push({ e: 'fx', k: 'toy:gifts', x: me.x, y: me.y }, { e: 'fx', k: 'toy:xmas', x: me.x, y: me.y }); this.count(p, 'open', 1); if (g.note) this.ev.push({ e: 'cine', lines: [{ who: from.name, text: `“${g.note}”` }] });
    this.ev.push({ e: 'banner', text: use ? `${d.name} ×2` : `${d.name} +${it.up}`, sub: `From ${this.c.players[g.from]!.name} to ${this.c.players[p]!.name}`, kind: 'set' }); r.journal.push(`${this.c.players[g.from]!.name} gave ${this.c.players[p]!.name} ${use ? `two of these: ${d.name}` : `${d.name} +${it.up}`}.${g.note ? ` “${g.note}”` : ''}`); this.ask(p, 'thanks'); return null;
  }
  /** Things that are only there to be touched. They answer in turn, and some of them hide something the first time. */
  private toy(p: number, h: Unit, o: string, x: number, y: number): string | null {
    const r = this.run, T = (story as any).toys?.[o]; if (!T) return 'Nothing to do here'; const k = `toy_${r.area}_${o}`, n = r.flags[k] || 0, at_ = n + r.n - 1; r.flags[k] = n + 1; h.f = dirTo(h, { x, y }); this.ev.push({ e: 'face', u: h.id, f: h.f });
    this.ev.push({ e: 'fx', k: 'toy:' + o, x, y }); this.ev.push({ e: 'say', u: h.id, text: r.units.map(u => u.comp && COMPS[u.comp]?.near?.[o]).find(Boolean) || T.lines[at_ % T.lines.length] });
    if (o === 'bench' && !this.c.solo) { const him = this.hero(1 - p), f = `bench_${r.area}`; if (him && !r.flags[f] && !this.c.players[1 - p]?.brb && dist(him, { x, y }) <= 1) { r.flags[f] = 1; this.ev.push({ e: 'banner', text: story.together.bench.title, sub: story.together.bench.sub, kind: 'small' }); r.journal.push(story.together.bench.log); } }
    if (T.cost) { if (r.gold < T.cost) return null; r.gold -= T.cost; }
    if (T.item) { const q = `${k}_${p}`; if (!r.flags[q]) { r.flags[q] = 1; this.give(T.item); this.ev.push({ e: 'toast', text: `${T.found}: ${ITEMS[T.item].name}`, icon: ITEMS[T.item].icon }); } }
    return null;
  }
  private openChest(u: Unit) { const r = this.run, g = this.found(this.rng.int(18, 32) + r.area * 8); this.ev.push({ e: 'float', u: u.id, text: `+${g} gold`, color: '#ffd76a' }); const id = this.rng.chance(this.c.meta.runs > 1 ? 0.33 : 0.45) ? this.rollGear() : this.rng.pick(['pocion', 'eter', 'galleta', 'petardo', 'pluma', 'pocion_g']); this.give(id); this.ev.push({ e: 'toast', text: `In the chest: ${ITEMS[id].name}`, icon: ITEMS[id].icon }); }
  // ───────── battle ─────────
  /** The two of last night, waiting in the first tough fight. Once a night. */
  private ghosts() {
    const r = this.run, l = this.c.meta.past || []; return !l.length || this.c.meta.runs < 2 || r.flags.past ? [] : l.slice(0, 2).filter(q => ENEMIES[STANDIN[q.prof]]);
  }
  /** The first thing they say to each other. */
  private reunion() {
    const l = this.run.units.filter(u => u.flags?.past), T = story.back.you, q = this.c.meta.past?.[0]; if (!l.length || !q) return; const same = this.c.solo || !this.rng.chance(0.5) ? undefined : l.map(u => ({ u, h: this.hero(u.flags!.past - 1) })).find(o => o.h && !o.h.down && this.c.meta.cry?.[o.h.owner]?.n);
    if (same) { this.ev.push({ e: 'say', u: same.u.id, text: this.c.meta.cry![same.h!.owner].t, late: 1500 }, { e: 'say', u: same.h!.id, text: this.line(T.cry), late: 3400 }); this.run.journal.push(T.log[0]); return; } /* they still shout what somebody wrote for them */
    const w = this.facts() || this.line(q.win ? T.hiWon : T.hiLost).split('|'); if (w.length > 1 && w[0] && T.facts.back.includes(w[0])) l.reverse(), w.reverse(); l.forEach((u, i) => { if (w[i]) this.ev.push({ e: 'say', u: u.id, text: w[i].trim(), late: 1500 + i * 1900 }); }); this.run.journal.push(this.c.solo ? T.log[1] : T.log[0]);
  }
  /** Something that really happened, half of the time. */
  private facts(): string[] | undefined {
    const m = this.c.meta, l = m.past || [], T = story.back.you.facts, out: [number, string][] = []; if (l.length < 2 || this.c.solo || !this.rng.chance(0.6)) return; const say = (i: number, t: string[], x = '') => out.push([i, this.line(t).replace(/\{b\}/g, l[1 - i].name).replace(/\{x\}/g, x)]);
    l.forEach((q, i) => { if (q.award) say(i, T.award, q.award); if (!q.win && q.by) say(i, T.by, culprit(q.by)); if (m.guilty === i) say(i, T.guilty); }); if (!out.length) return; const [i, t] = this.rng.pick(out), back = this.line(T.back); return i ? [back, t] : [t, back];
  }
  private haunt(e: Unit, k: number) {
    const q = this.c.meta.past![k]; e.name = story.back.you.name.replaceAll('{who}', q.name); e.look = { ...q.look }; e.sprite = `h:${q.prof}:${q.look.species}:${k + 3}`; e.aspect = PROFS[q.prof].aspect; (e.flags ??= {}).past = k + 1; const s = (q.skills?.length ? q.skills : PROFS[q.prof].start).filter(z => KNOWS.includes(z) && SKILLS[z]); if (s.length) e.skills = s;
  }
  /** One of them is down. They still had something of theirs on. */
  private laid(d: Unit, by?: Unit) {
    const T = story.back.you, k = d.flags!.past - 1, q = this.c.meta.past?.[k], r = this.run; if (!q) return; const own = by?.team === 0 && by.owner === (this.c.solo ? 0 : k), l = (q.kit || []).filter(i => ITEMS[i]), set = l.filter(i => ITEMS[i].set), id = l.length ? this.rng.pick(set.length ? set : l) : undefined;
    if (by?.team === 0 && by.kind === 'hero') { this.count(by.owner, own ? 'self' : 'twin', 1); this.ev.push({ e: 'say', u: by.id, text: this.line(own ? T.own : T.other).replaceAll('{who}', q.name), late: 500 }); }
    if (id) { this.give(id); this.ev.push({ e: 'toast', text: T.kept.replaceAll('{who}', q.name).replaceAll('{it}', ITEMS[id].name), own: this.c.solo ? undefined : { [k]: T.yours.replaceAll('{it}', ITEMS[id].name) }, icon: ITEMS[id].icon }); } else { const g = this.found(20); this.ev.push({ e: 'toast', text: T.none.replaceAll('{who}', q.name).replaceAll('{n}', String(g)), icon: 'coin' }); } void r;
  }
  startBattle(kind: Battle['kind'], ambush = false) {
    if (!this.run.five?.by.some(Boolean)) delete this.run.five; // a hand that nobody raised is not worth remembering
    const r = this.run, sc = r.scene, n = this.node(), R = this.rng, done = r.floor!.rooms.filter(q => q.cleared && ['fight', 'elite'].includes(q.kind)).length, size = this.crew();
    const lvl = lvlOf(r) + 1 + done, T = tier(r); sc.cleared = false;
    let budget = ((!T && done === 0 ? (this.c.meta.runs > 1 ? 8 : 6) : 12 + T * 2 + done * 0.8) * (this.c.solo ? size / 4 : PARTY[size] ?? 1)) * (ambush ? 0.8 : 1);
    const intro = kind === 'fight' && !ambush && !T && done === 0, first = this.c.meta.runs <= 1; // the very first fight starts close, awake and next to something that explodes
    const b: Battle = { turn: 1, phase: 0, obj: { k: 'rout' }, ended: [], tele: [], reward: { gold: 0, xp: 0 }, kind, downs: 0, ...(r.odd ? { odd: r.odd } : {}), ...(intro && first ? { soft: 1 } : {}) }; if (r.odd === 'step') r.spark = Math.max(r.spark || 0, SPARK / 2);
    const was = r.last?.obj; if (kind === 'fight') {
      const far = ambush || intro ? null : farSide(sc, R), goals = ([['rout', 40], ['seals', 20], ['survive', 20], ['escape', far && this.c.meta.runs > 1 ? 20 : 0]] as const).filter(q => q[1] && q[0] !== r.last?.obj), k = ambush ? (was === 'rout' ? 'survive' : 'rout') : first && !T && done < 2 ? 'rout' : R.weighted(goals.map(q => ({ w: q[1], v: q[0] }))); // never the same thing twice in a row
      if (k === 'rout' && !intro) budget *= T ? 1.2 : first && done < 2 ? 0.8 : 1.1; /* the second fight of a first evening is still about hitting things */
      if (k === 'seals') b.obj = { k, total: SEALS }; else if (k === 'survive') { b.obj = { k, turns: 3 }; budget *= 0.75; } else if (k === 'escape' && far) { b.obj = { k, ...far }; budget *= 0.8; }
      if (!r.road && R.chance(!T && done < (first ? 2 : 1) ? 0 : 0.45)) b.cond = R.pick(Object.keys(CONDS));
    } if (r.road && (kind !== 'fight' || R.chance(0.65))) b.cond = ROADS[r.road]?.cond;
    b.from = structuredClone(r.stats.by || {}); r.battle = b; const c = this.ctx(); r.units.forEach(u => { u.st = []; u.moved = u.acted = false; if (u.down) { u.down = false; u.hp = Math.max(1, Math.round(maxHp(u) * 0.3)); } });
    if (kind === 'boss') {
      const id = this.guard(), mid = { x: Math.floor(sc.map.w / 2), y: Math.floor(sc.map.h / 2) }; const p = nearestFree(c, mid)!; const bu = this.make(id, lvl, p); const k = size / 4; bu.base.hp = Math.round(bu.base.hp * (r.diff ? BOSS_HP[r.area] * (r.diff > 1 && !r.area ? 0.9 : 1) : 0.72) * (0.35 + 0.65 * k) * (this.c.solo && !r.area ? 0.85 : 1) * grudge(this.c.meta.wins)); if (r.deep) grown(bu, r.area, r.deep); prepareBoss(r, bu); (bu.flags ??= {}).whole = 1; if (this.c.meta.runs > 1) Object.assign((bu.flags ??= {}), { beat: R.int(0, 2), mood: this.met(id) && moodsOf(id) ? R.int(1, moodsOf(id)) : 0, form: this.c.meta.runs > 2 && R.chance(0.6) ? 1 : 0 }); if (this.vow('double')) (bu.flags ??= {}).grudge = 1; moody(bu); bu.hp = bu.base.hp; bu.f = dirTo(bu, r.units[0]); r.units.push(bu); b.obj = { k: 'boss', id: bu.id }; const fair = goesFirst(id, this.met(id)); if (fair !== undefined) b.fair = fair;
      const extra = size >= 4 ? 2 : 1; const pool = this.foes(3, true); for (const q of enemySpots(sc, R, extra)) if (!r.units.some(u => u.x === q.x && u.y === q.y)) r.units.push(this.make(R.pick(pool).id, Math.max(1, lvl - 1), q));
      bossGuards(r, bu, this.ev);
    } else {
      const pool = this.foes(9, intro && first), picks: string[] = [], cnt = (id: string) => picks.filter(q => q === id).length, past = kind === 'elite' ? this.ghosts() : []; let el = 0, old = false, twin = -1;
      if (T === 2 && r.deep !== 1) budget += 4; if (kind === 'elite') budget += T ? 8 : this.c.meta.runs > 1 ? 3 : 0; // a tough fight has to earn its name once they have some equipment
      if (this.vow('awake')) budget += 3;
      if (kind === 'elite' || this.vow('veterans') || (r.ran && ENEMIES[r.ran.id] && kind === 'fight' && !first && !ambush)) { if (kind !== 'elite') budget += 3; const strong = pool.filter(q => q.cost >= 3 && seasoned(q) && (r.deep || q.area === r.area)) /* whoever came down after them is no veteran here */, mean = this.c.meta.foe && ENEMIES[this.c.meta.foe.id], foe = kind === 'elite' && !first && !past.length && !r.flags.foe && mean?.area === r.area ? mean : undefined, back = !foe && kind === 'fight' && r.ran ? ENEMIES[r.ran.id] : undefined, e = past.length ? ENEMIES[STANDIN[past[0].prof]] : foe || back || R.pick(strong.length ? strong : pool); picks.push('*' + e.id); budget -= e.cost * 1.7; el = 1; if (foe) { r.flags.foe = 1; old = true; } if (this.vow('veterans')) { const o = R.pick(strong.length ? strong : pool); picks.push('*' + o.id); budget -= o.cost; }
        if (back) { b.lead = { k: 'purse', u: '', g: r.ran!.gold, ...(r.ran!.item && ITEMS[r.ran!.item.id] ? { it: r.ran!.item } : {}) }; delete r.ran; } else if (kind === 'elite') { const k = past.length > 1 ? turnOf(this.c.meta.runs) : chooseLead(q => !!r.flags['lead_' + q] || (SINCE[q] || 1) > this.c.meta.runs, this.vow('veterans') || !!past.length, R, first && !r.area); if (past.length) r.flags.past = 1; r.flags['lead_' + k] = 1; b.lead = { k, u: '' }; if (k === 'purse') budget += 2; /* whoever only carries gold doesn't scare anybody without company */ if (inPairs(k) || past.length > 1) { const o = past.length ? ENEMIES[STANDIN[past[1].prof]] : R.pick(strong.length ? strong : pool); picks.push('*' + o.id); if (past.length) twin = picks.length - 1; budget -= o.cost * 1.2; } } }
      while (budget >= 2 && picks.length < 7) { const o = pool.filter(e => e.cost <= budget + 0.5 && cnt(e.id) < 2 && !((e.ai === 'healer' || alone(e)) && cnt(e.id)) && !(done === 0 && !T && e.cost > 3)); if (!o.length) break; const e = R.weighted(o.map(v => ({ w: v.w * (r.last?.foes.includes(v.id) ? 0.4 : 1), v }))); for (let k = together(e); k > 0; k--) picks.push(e.id); budget -= e.cost; }
      if (!picks.length) picks.push([...pool].sort((x, z) => x.cost - z.cost)[0].id); // a room from another version may only know expensive ones
      const sp = intro ? closeSpots(sc, R, picks.length) : enemySpots(sc, R, picks.length, 5, this.vow('awake') ? 0.25 : b.obj.k === 'seals' ? 1 : 0.5); if (kind === 'fight' && b.obj.k === 'rout' && !intro && !this.vow('awake')) { const back = enemySpots(sc, R, picks.length, 8).filter(q => sp.every(z => dist(z, q) > 1)); for (let i = 1; i < sp.length; i += 2) if (back.length) sp[i] = back.pop()!; } /* some of them are still on their way */ if (kind === 'fight') r.last = { obj: b.obj.k, foes: picks.map(k => k.replace('*', '')) }; if (kind === 'fight' && b.obj.k === 'rout' && !intro && !ambush && !b.lead && (r.diff > 1 || R.chance(0.6))) b.many = picks.length; /* on Hard somebody always hears it */ picks.forEach((id, i) => { const e = this.make(id.replace('*', ''), lvl, sp[i] || nearestFree(c, sp[0])!, id[0] === '*'); if (past.length && (!i || i === twin)) this.haunt(e, i ? 1 : 0); e.flags!.idle = !intro && !this.vow('awake') && R.chance(0.3) && b.obj.k !== 'survive' && b.obj.k !== 'escape' ? 1 : 0; mark(e); if (b.lead && id[0] === '*') { if (!b.lead.u) b.lead.u = e.id; if (inPairs(b.lead.k) || past.length > 1) e.hp = e.base.hp = Math.round(e.base.hp * 0.7); } if (intro && first) e.hp = e.base.hp = Math.round(e.base.hp * (i === 1 ? 1.25 : 0.66)); /* the very first blow should bring somebody down, and the next one take two of them */ e.f = dirTo(e, r.units[0]); r.units.push(e); }); void el; if (intro) this.barrel(sc, R);
      if (kind === 'fight' && !intro && !b.lead && this.c.meta.runs > 1 && R.chance(0.7)) this.dress(R);
      if (b.obj.k === 'seals') { const o = enemySpots({ ...sc, starts: sc.starts }, R, 12, 4).filter(q => !r.units.some(u => u.x === q.x && u.y === q.y)); const ch: Pt[] = []; for (const q of o) if (ch.length < SEALS && ch.every(z => dist(z, q) >= 3)) ch.push(q); for (const q of o) if (ch.length < SEALS && !ch.includes(q)) ch.push(q); for (const q of ch) at(sc.map, q.x, q.y)!.o = 'seal'; b.obj.total = ch.length; if (!this.sealsOk()) { ch.forEach(q => { delete at(sc.map, q.x, q.y)!.o; }); b.obj = was === 'rout' ? { k: 'survive', turns: 3 } : { k: 'rout' }; if (r.last) r.last.obj = b.obj.k; } }
      if (!first || r.area) { const cs = Object.keys(CHALLENGES).filter(k => k !== 'intacto' && (k !== 'empuje' || sc.map.tiles.some(t => t.t === 'void') || sc.map.tiles.some(t => t.h >= 4)) && !(k === 'rapido' && ['survive', 'seals'].includes(b.obj.k))); b.challenge = { id: R.pick(cs), ok: false }; }
    }
    r.units.filter(u => u.team === 0 && (r.flags['rested' + u.owner] || r.flags['treat' + u.owner])).forEach(u => addStatus(this.ctx(), u, 'shield', 99, (r.flags['rested' + u.owner] ? RESTED : 0) + (r.flags['treat' + u.owner] ? SWEET : 0))); for (const i of [0, 1]) { delete r.flags['rested' + i]; delete r.flags['treat' + i]; } if (kind === 'boss' && this.vowed?.some(Boolean)) b.words = this.vowed; this.vowed = undefined; const worn = r.units.find(u => u.team === 1 && u.flags?.worn), set = worn && SETS[ITEMS[worn.gear.body?.id || worn.gear.head?.id || worn.gear.charm!.id].set!];
    b.reward = { gold: (kind === 'boss' ? 60 : kind === 'elite' ? 38 : 20) + T * 8 + R.int(0, 8), xp: Math.round((kind === 'boss' ? 150 : kind === 'elite' ? 130 : ambush ? 60 : 100) * (n && detour(n) && this.c.meta.runs > 1 ? DETOUR_XP : 1)) }; void n;
    const mood = moodOf(r.units.find(u => u.boss)); this.ev.push({ e: 'scene' }); this.ev.push({ e: 'banner', text: kind === 'boss' ? ENEMIES[this.guard()].name : this.objText(b), sub: mood ? `${mood.name}. ${mood.desc}` : b.lead && r.units.some(u => u.flags?.past) ? `${story.back.you[this.c.meta.past![0].win ? 'won' : this.c.meta.past![0].area === r.area ? 'lost' : 'early'][this.c.solo ? 1 : 0]}${inPairs(b.lead.k) ? '' : ` ${leadDesc(b.lead)}`}` : b.lead ? `${LEADS[b.lead.k].name}. ${leadDesc(b.lead)}` : set ? `Somebody in there is wearing ${set.name}. ${this.c.solo ? 'Hit it with both of your people and' : 'If you both hit it,'} you get a piece.` : b.cond ? `${CONDS[b.cond].name}: ${CONDS[b.cond].desc}` : undefined, kind: kind === 'boss' ? 'boss' : 'battle' }); if (kind === 'boss') this.stared(); if (set && worn) { if (b.cond) this.ev.push({ e: 'toast', text: `${CONDS[b.cond].name}: ${CONDS[b.cond].desc}`, icon: CONDS[b.cond].icon }); this.ev.push({ e: 'say', u: worn.id, text: this.line(story.back.foe.worn), late: 1600 }); } b.words?.forEach((t, p) => { const h = t && this.hero(p); if (h && !h.down) this.ev.push({ e: 'say', u: h.id, text: t, late: 900 + p * 1500 }); }); if (b.challenge) { const d = CHALLENGES[b.challenge.id]; this.ev.push({ e: 'toast', text: `Challenge for ${15 + T * 6} more gold: ${d.desc}`, icon: 'star' }); } this.ev.push({ e: 'phase', p: 0, turn: 1 }); opening(this.ctx()); this.wrapped(this.ctx(), R); if (b.obj.k === 'survive') { this.bar(this.ctx()); if (b.coming) this.ev.push({ e: 'toast', text: story.night.doors, icon: 'shield', late: 1200 }); } this.known(b); if (kind === 'elite') this.whisper(); this.reunion();
    const far = r.area === 2 && !r.deep && !r.flags.stray && r.units.find(u => u.team === 1 && !u.flags?.past && ENEMIES[u.prof]?.area < 2); if (far) { r.flags.stray = 1; this.ev.push({ e: 'toast', text: story.back.stray.replaceAll('{x}', far.name), icon: 'eye', late: 1400 }, { e: 'say', u: far.id, text: this.line(story.back.strays), late: 2200 }); }
  }
  /** A guardian who has been waiting for heroes looks at what one of them is wearing. */
  private stared() {
    const T = story.together.stare as { says: Record<string, string>; back: string[]; alone: string[] }, u = this.run.units.find(q => q.team === 0 && q.kind === 'hero' && !!q.silly), g = this.run.units.find(q => q.boss), W = story.night.card.wears as Record<string, string>, it = u && (W[u.silly!] || story.together.wearing); if (!u || !g || !T.says[g.prof]) return;
    const b = this.c.players[1 - u.owner]?.name; this.ev.push({ e: 'say', u: g.id, text: T.says[g.prof].replaceAll('{it}', it!) }, { e: 'say', u: u.id, text: this.line(b && !this.c.solo ? T.back : T.alone).replaceAll('{b}', b || ''), late: 1500 });
  }
  /** Somebody on the other side has found two pieces of a set, and wears them: half the time, one that these two are after. */
  private dress(R: Rng) {
    const r = this.run, foes = r.units.filter(u => u.team === 1 && !harmless(u) && !alone(ENEMIES[u.prof])).sort((a, b) => ENEMIES[b.prof].cost - ENEMIES[a.prof].cost), u = foes[0]; if (!u || foes.length < 2) return;
    const mine = [...r.bag, ...r.units.filter(q => q.team === 0).flatMap(q => Object.values(q.gear))].map(i => i && ITEMS[i.id]?.set).filter((k): k is string => !!k && !!SETS[k]), k = mine.length && R.chance(0.5) ? R.pick(mine) : r.word && R.chance(0.3) ? r.word : R.pick(Object.keys(SETS));
    const l = R.shuffle(Object.values(ITEMS).filter(d => d.set === k && ['head', 'body', 'charm'].includes(d.kind))), two = l.filter((d, i) => l.findIndex(q => q.kind === d.kind) === i).slice(0, 2); if (two.length < 2) return; for (const d of two) u.gear[d.kind as Slot] = { uid: this.uid('i'), id: d.id }; Object.assign((u.flags ??= {}), { worn: 1, idle: 0 }); u.hp = maxHp(u);
  }
  /** What it wore belongs to whoever brought it down, but only if they both had a hand in it. */
  private undress(d: Unit) {
    const r = this.run, l = (['head', 'body', 'charm'] as Slot[]).map(s => d.gear[s]).filter((i): i is Item => !!i); if (!l.length) return; const it = this.rng.pick(l);
    if (d.flags!.by0 && d.flags!.by1) { r.bag.push({ uid: it.uid, id: it.id }); this.ev.push({ e: 'toast', text: `${ITEMS[it.id].name} is yours. ${this.c.solo ? 'Good teamwork' : 'You both had a hand in it'}`, icon: ITEMS[it.id].icon }); } else { const g = this.found(10 + r.area * 5); this.ev.push({ e: 'toast', text: `Its ${SETS[ITEMS[it.id].set!].name} breaks in the fall. ${this.c.solo ? 'It needed both of your people' : 'It needed a hit from both of you'}. +${g} gold`, icon: 'coin' }); }
  }
  /** It got away with the purse, and with something of theirs if there was anything lying around. */
  private robbed(u: Unit, gold: number) {
    const r = this.run; if ((r.flags.robbed = (r.flags.robbed || 0) + 1) > 2) return; /* twice is a story, three times is a chore */ const had = r.battle?.lead?.it, l = r.bag.filter(i => ['weapon', 'head', 'body', 'charm'].includes(ITEMS[i.id].kind)), it = had || (l.length ? this.rng.pick(l) : undefined); if (it && !had) { r.bag.splice(r.bag.indexOf(it), 1); this.ev.push({ e: 'toast', text: `It took your ${ITEMS[it.id].name} too! You haven’t seen the last of it`, icon: ITEMS[it.id].icon }); }
    r.ran = { id: u.prof, gold, ...(it ? { item: it } : {}) };
  }
  /** Whoever robbed them has been caught. What it took comes back in better shape than it left. */
  private returned() { const r = this.run, l = r.battle?.lead, it = l?.it; if (!l || !it) return; delete l.it; it.up = Math.min(MAX_UP, (it.up || 0) + 1); r.bag.push(it); this.ev.push({ e: 'toast', text: `Your ${ITEMS[it.id].name} is back, and somebody has been taking care of it: +${it.up}`, icon: ITEMS[it.id].icon }); }
  /** Some enemies have met them before, and it shows. */
  private known(b: Battle) {
    const r = this.run, u = b.lead && r.units.find(q => q.id === b.lead!.u), f = this.c.meta.foe, T = story.back.foe; if (!u) return; const again = !!b.lead!.g, late = 1600;
    if (again) this.ev.push({ e: 'say', u: u.id, text: b.lead!.it ? this.line(T.wears).replaceAll('{it}', ITEMS[b.lead!.it.id].name) : this.line(T.purse), late }); else if (f && f.id === u.prof && r.flags.foe === 1) { r.flags.foe = 2; u.base.hp = Math.round(u.base.hp * 1.15); u.hp = u.base.hp; (u.flags ??= {}).foe = 1; this.ev.push({ e: 'say', u: u.id, text: this.line(T.lines).replaceAll('{who}', f.who), late }); }
  }
  /** Something to play with from the first turn: a barrel right next to an enemy. */
  private barrel(sc: Scene, R: Rng) { const r = this.run; for (const e of R.shuffle(r.units.filter(u => u.team === 1))) for (const d of R.shuffle([...DIRS])) { const x = e.x + d.x, y = e.y + d.y, t = at(sc.map, x, y); if (!t || t.o || !walkable(t) || ['water', 'bridge'].includes(t.t) || r.units.some(u => dist(u, { x, y }) <= (u.team ? 0 : 2)) || sc.exits.some(q => dist(q, { x, y }) < 2)) continue; t.o = 'barrel'; const f = flood(sc.map, sc.starts[0], { mov: 999, jump: 1 }); if (r.units.every(u => DIRS.some(k => f.has(key(u.x + k.x, u.y + k.y)))) && sc.exits.every(q => f.has(key(q.x, q.y)))) return; delete t.o; } }
  /** Every seal must have a free neighbour the party can reach. */
  private sealsOk() { const sc = this.run.scene, f = flood(sc.map, sc.starts[0], { mov: 999, jump: 1 }); let ok = true; sc.map.tiles.forEach((t, i) => { if (t.o === 'seal') { const x = i % sc.map.w, y = Math.floor(i / sc.map.w); if (!DIRS.some(d => f.has(key(x + d.x, y + d.y)))) ok = false; } }); return ok && this.run.battle!.obj.k === 'seals' && (this.run.battle!.obj as any).total > 0; }
  /** A burnt bridge must never make the objective impossible. */
  private freeSeals() { const r = this.run, m = r.scene.map; if (r.battle?.obj.k !== 'seals') return; if (r.battle.turn >= 10 && !r.units.some(u => u.team === 1)) { m.tiles.forEach((t, i) => { if (t.o === 'seal') setTile(this.ctx(), i % m.w, Math.floor(i / m.w), { o: 'sealOff' }, 'seal'); }); this.ev.push({ e: 'banner', text: 'The last seals give way', kind: 'small' }); return; } const f = new Set(r.units.filter(q => q.team === 0 && alive(q)).flatMap(u => [...flood(m, u, { mov: 999, jump: stats(u, this.ctx()).jump }).keys()])); if (!f.size) return; m.tiles.forEach((t, i) => { if (t.o !== 'seal') return; const x = i % m.w, y = Math.floor(i / m.w); if (!DIRS.some(d => f.has(key(x + d.x, y + d.y)))) { setTile(this.ctx(), x, y, { o: 'sealOff' }, 'seal'); this.ev.push({ e: 'banner', text: 'A seal broke on its own', kind: 'small' }); } }); }
  objText(b: Battle) { return b.obj.k === 'rout' ? 'Defeat everyone' : b.obj.k === 'boss' ? 'Defeat the guardian' : b.obj.k === 'survive' ? `Survive ${b.obj.turns} turns` : b.obj.k === 'seals' ? `Close the ${(b.obj as any).total} seals` : this.c.solo ? 'Get your hero to the light' : 'Get both heroes to the light'; }
  private battleAct(p: number, a: Action, u?: Unit): string | null {
    const r = this.run, b = r.battle!, c = this.ctx(); if (b.phase !== 0) return 'It’s the enemy’s turn'; if ('at' in a && a.at && a.at !== turnKey(r)) return 'That turn is over';
    if (a.a === 'wriggle') { const l = b.hold, h = l && r.units.find(q => q.id === l.u); if (!l || !h || !this.controls(p, h) || (l.wr || 0) >= WRIGGLES) return null; l.wr = (l.wr || 0) + 1; l.dmg = Math.max(1, l.dmg - 1); this.ev.push({ e: 'wriggle', u: h.id }); if (l.wr === WRIGGLES) this.ev.push({ e: 'say', u: h.id, text: this.line(story.together.hold.wriggled) }); return null; }
    if (a.a === 'end') { if (!b.ended.includes(p)) b.ended.push(p); r.units.forEach(q => { if (q.team === 0 && this.controls(p, q)) q.moved = q.acted = true; }); this.afterAct(c); return null; }
    if (['equip', 'unequip', 'bagUse', 'buy', 'sell', 'exit', 'back', 'walk'].includes(a.a)) return 'Not during a fight';
    if (!u || !this.controls(p, u)) return 'That one isn’t yours'; if (!alive(u)) return 'They’re down'; if (a.a === 'hand') { const o = r.units.find(q => q.id === a.to), e = hand(c, u, o); if (e) return e; if (o && !o.team) { b.ended = b.ended.filter(i => !this.controls(i, o)); /* they may have said they were done, but not with this */ if (o.owner !== u.owner) this.count(u.owner, 'pata', 1); } this.afterAct(c); return null; }
    let e: string | null = null; const walked = 'go' in a && a.go && (a.go.x !== u.x || a.go.y !== u.y);
    if (walked) { e = moveUnit(c, u, (a as any).go.x | 0, (a as any).go.y | 0); if (e) return e; if (!alive(u)) { this.afterAct(c); return null; } }
    e = this.order(c, a, u); if (e && !walked) return e; this.afterAct(c); return e;
  }
  /** One order for one unit. */
  private order(c: Ctx, a: Action, u: Unit): string | null {
    const r = this.run; let e: string | null = null;
    switch (a.a) {
      case 'move': e = moveUnit(c, u, a.x, a.y); break;
      case 'undo': { if (!u.prev || u.acted) return 'That can’t be undone anymore'; if (r.units.some(o => o !== u && o.x === u.prev!.x && o.y === u.prev!.y)) return 'Someone took that tile'; const v = u.prev; u.x = v.x; u.y = v.y; u.f = v.f; u.prev = null; u.moved = false; if (u.flags) u.flags.walked = 0; this.ev.push({ e: 'move', u: u.id, path: [{ x: u.x, y: u.y }], f: u.f }); break; }
      case 'act': e = validAct(c, u, a.skill, a.x, a.y); if (!e) { act(c, u, a.skill, a.x, a.y); this.prepare(c, u, a.skill, a); if (DUOS[a.skill]) { r.spark = 0; this.count(u.owner, 'duo', 1); this.hang(); r.five = { at: Date.now(), by: this.c.players.map(() => false), who: u.owner, sk: a.skill }; } } break;
      case 'toss': { const w = r.units.find(q => q.id === a.who); if (!w) return 'They’re not here'; e = validToss(c, u, w, a.x | 0, a.y | 0); if (!e) { const n = toss(c, u, w, a.x | 0, a.y | 0); if (n > 1) { this.count(u.owner, 'strike', 1); this.ev.push({ e: 'banner', text: n > 2 ? 'Clean sweep!' : 'Strike!', sub: `${w.name} knocks ${n > 2 ? 'three of them' : 'two of them'} flying.`, kind: 'strike' }); } { const k = `toss${u.owner}`, f = (r.battle!.once ??= {}); this.count(u.owner, 'toss', 1, false, f[k] === r.battle!.turn); f[k] = r.battle!.turn; if (w.owner !== u.owner) this.count(w.owner, 'flown', 1); } } break; }
      case 'item': { if (u.acted) return 'Already acted'; const i = r.bag.findIndex(q => q.uid === a.uid); if (i < 0) return 'None left'; const id = r.bag[i].id, d = r.units.find(q => q.x === a.x && q.y === a.y && q.down); e = useItem(c, u, id, a.x, a.y); if (!e) { if (d) this.saved(u, d); r.bag.splice(i, 1); this.count(u.owner, 'snack', 1); } break; }
      case 'interact': {
        if (u.acted) return 'Already acted'; if (dist(u, a) !== 1) return 'Get closer'; const t = at(c.map, a.x, a.y), d = r.units.find(q => q.team === 0 && q.down && q.x === a.x && q.y === a.y); u.f = dirTo(u, a);
        if (d && this.vow('down')) return `You promised: no helping hands. Only a feather would get ${d.name} up now`; if (d && (d.flags?.ups || 0) >= 3) return `${d.name} can’t take any more. Only a feather would help`; if (d) { revive(c, d, pickUp(d)); (d.flags ??= {}).ups = (d.flags.ups || 0) + 1; this.count(u.owner, 'up', 1); this.ev.push({ e: 'float', u: d.id, text: 'Up you get!', color: '#9fe8c0' }); this.saved(u, d); } else if (t?.o === 'seal') { setTile(c, a.x, a.y, { o: 'sealOff' }, 'seal'); } else if (t?.o === 'chest') { setTile(c, a.x, a.y, { o: 'chestOpen' }, 'open'); this.openChest(u); this.count(u.owner, 'chest', 1); } else return 'Nothing to do there'; u.acted = u.moved = true; u.prev = null; break;
      }
      case 'wait': if (u.acted) return 'Already acted'; u.f = Math.max(0, Math.min(3, a.f | 0)); u.acted = u.moved = true; u.prev = null; this.ev.push({ e: 'face', u: u.id, f: u.f }); break;
      default: return 'Not now';
    }
    if (!e && a.a !== 'wait' && 'f' in a && Number.isInteger(a.f) && a.f! >= 0 && a.f! < 4 && alive(u) && u.f !== a.f) { u.f = a.f!; this.ev.push({ e: 'face', u: u.id, f: u.f }); } // whoever has just done something chooses what to turn their back on
    return e;
  }
  /** The other player's hero is back on their feet, and may have something to say about it. */
  private saved(by: Unit, d: Unit) { if (!this.c.solo && !d.down && d.kind === 'hero' && d.owner !== by.owner) this.ask(d.owner, 'up'); }
  /** Win or lose? */
  private verdict(): 'win' | 'lose' | null {
    const r = this.run, b = r.battle!, foes = r.units.filter(u => u.team === 1), us = r.units.filter(u => u.team === 0);
    const heroes = us.filter(u => u.kind === 'hero'); if (r.solo ? us.every(u => !alive(u)) : heroes.every(u => !alive(u))) return (b.obj.k === 'boss' ? !foes.some(u => u.id === (b.obj as any).id) : b.obj.k === 'rout' && !foes.length) ? 'win' : this.lastLight(us) ? null : 'lose'; // everybody at once still counts
    if (b.obj.k === 'boss') return foes.some(u => u.id === (b.obj as any).id) ? null : 'win';
    if (b.obj.k === 'seals') { const left = r.scene.map.tiles.filter(t => t.o === 'seal').length; return !left || (!foes.length && left < b.obj.total) ? 'win' : null; }
    const early = this.c.meta.runs <= 1 && !r.area; // on a first evening nobody waits for more of them
    if (b.obj.k === 'survive') return b.turn > b.obj.turns || (!foes.length && (early || (b.coming ? !this.gaps().length : b.turn > 1))) ? 'win' : null; // nobody left, and nobody getting in
    if (b.obj.k === 'escape') { const z = haven(r.scene.map, b.obj); return runners(us).every(u => z.some(q => q.x === u.x && q.y === u.y)) || (!foes.length && (b.turn > 1 || early)) ? 'win' : null; } // the others catch up, and whoever is down gets carried
    return foes.length || this.gaps().length ? null : 'win';
  }
  /** The ways in that nobody is standing in. */
  private gaps() { const r = this.run; return (r.battle?.coming || []).filter(q => !r.units.some(u => u.team === 0 && alive(u) && u.x === q.x && u.y === q.y)); }
  /** One way in for each of the two, as far from the rest as they can get to. */
  private doors(c: Ctx): Pt[] {
    const r = this.run, us = r.units.filter(u => u.team === 0 && alive(u)), out: Pt[] = []; for (const side of this.c.solo ? [us, us] : [0, 1].map(p => us.filter(u => u.owner === p))) { const l = side.flatMap(u => [...moveRange(c, u).values()]).filter(q => { const t = at(r.scene.map, q.x, q.y)!; return !t.o && t.t !== 'water' && !t.s && !r.units.some(u => dist(u, q) < 2) && out.every(z => dist(z, q) > 2); }).sort((x, y) => us.reduce((n, u) => n + dist(u, y) - dist(u, x), 0)); if (l.length) out.push({ x: l[0].x, y: l[0].y }); }
    return out.length < 2 ? [] : out;
  }
  /** Lasting so many turns means standing in the ways in, for as long as more of them are on their way. */
  private bar(c: Ctx) { const b = this.run.battle!; if (b.obj.k !== 'survive' || b.turn >= b.obj.turns || this.novices()) return; const l = this.doors(c); if (l.length) b.coming = l; }
  /** When half of them fall in the first turn, somebody hears it. One way in for each of the two, as far from the rest as they can get to. */
  private overheard(c: Ctx) {
    const r = this.run, b = r.battle!, foes = r.units.filter(u => u.team === 1), us = r.units.filter(u => u.team === 0 && alive(u)); if (!b.many || b.turn !== 2 || foes.length > b.many / 2) { if (b.turn > 1) delete b.many; return; } delete b.many;
    const out = this.doors(c);
    if (out.length < 2) return; b.coming = out; this.ev.push({ e: 'banner', text: story.night.heard.title, sub: story.night.heard.sub, kind: 'small' });
  }
  /** They are here, wherever nobody was in their way. */
  private arrive(c: Ctx) {
    const r = this.run, b = r.battle!, open = this.gaps(), each = b.obj.k === 'survive' && r.diff && this.crew() > 3 ? 2 : 1, shut = b.coming!.filter(q => !open.includes(q)), pool = this.foes(3, true), H = story.night.heard; delete b.coming;
    for (const q of open) for (let k = 0; k < each && r.units.filter(u => u.team === 1).length < 8; k++) { const p = nearestFree(c, q); if (p) spawn(c, this.rng.pick(pool).id, lvlOf(r) + 1 + r.floor!.rooms.filter(z => z.cleared && ['fight', 'elite'].includes(z.kind)).length, p); }
    if (open.length) this.ev.push({ e: 'banner', text: open.length > 1 ? 'Here they come' : 'One got through', kind: 'small' }); for (const q of shut) { const u = r.units.find(z => z.team === 0 && z.x === q.x && z.y === q.y)!; this.found(SHUT_GOLD); this.count(u.owner, 'shut', 1); this.ev.push({ e: 'float', u: u.id, text: `+${SHUT_GOLD} gold`, color: '#ffd76a' }, { e: 'toast', text: this.line(H.held).replaceAll('{a}', u.name), icon: 'shield' }); }
  }
  /** One unlock lets a party that has fallen get back up, once per run. The enemies lose the rest of their turn. */
  private lit = false; private lastLight(us: Unit[]): boolean {
    const r = this.run; const own = this.c.meta.unlocks.includes('farol'); if ((!own && this.c.meta.runs > 1 && r.diff) || r.flags.farol) return false; /* the first night, and always on Relaxed */ r.flags.farol = 1; this.lit = true; const c = this.ctx(), M = story.mercy, who = us.find(u => u.id === r.battle!.fell)?.name || us[0].name; this.ev.push({ e: 'banner', text: own ? UNLOCKS.farol.name : M.title, sub: own ? 'It was still burning. Just this once.' : M.sub, kind: 'win' }); if (!own) this.ev.push({ e: 'cine', lines: M.lines.map(l => ({ ...l, text: l.text.replaceAll('{who}', who) })) });
    for (const u of us) if (u.down) { revive(c, u, 0.5); u.st = []; if (r.battle!.phase === 0) u.moved = u.acted = false; } return true;
  }
  /** A guardian that has just been brought down to half changes at once, whoever's turn it is. With its last piece of health showing, the two of them are in step, ready or not. */
  private turning(c: Ctx) { for (const u of [...this.run.units]) if (u.boss && u.flags?.half) { change(c, u); if ((u.flags.broke || 0) > 1 && !u.flags.last) { last(c, u); this.charge(SPARK); } } }
  /** Has anybody come for whoever the guardian is holding? */
  private pulled(c: Ctx, over = false) {
    const by = settleHold(c, this.pair(), over); if (!by) return; this.count(by.owner, 'free', 1); const h = this.run.units.find(u => u.team === 0 && u !== by && u.kind === 'hero' && dist(u, by) === 1), T = story.together.hold.thanks; if (h) this.ev.push({ e: 'say', u: h.id, text: T[(this.run.stats.turns + h.owner) % T.length] });
  }
  /** The very first fight can end before one of the two has done anything, so somebody was waiting in the bushes, right next to them. */
  private bush(c: Ctx): boolean {
    const r = this.run, b = r.battle!; if (b.kind !== 'fight' || r.area || this.c.meta.runs > 1 || r.flags.bush || b.obj.k !== 'rout' || r.floor!.rooms.some(q => q.cleared && ['fight', 'elite'].includes(q.kind))) return false; r.flags.bush = 1;
    const did = (u: Unit) => r.stats.by?.[u.owner]?.dmg || 0, near = r.units.filter(u => u.team === 0 && alive(u)).sort((a, z) => (a.acted ? 1 : 0) - (z.acted ? 1 : 0) || did(a) - did(z)); if (!near.length) return false;
    const p = spawnNear(c, near[0], 2); if (!p) return false; const e = spawn(c, this.rng.pick(this.foes(3, true)).id, 1, p); e.f = dirTo(e, near[0]); (e.flags ??= {}).late = 1; this.ev.push({ e: 'banner', text: 'One more in the bushes!', sub: `Right next to ${near[0].name}, and still covered in leaves.`, kind: 'battle' }); return true; // it stays put for a turn, so nobody falls before they have understood anything
  }
  /** Something goes from hand to hand in one of the fights of an area. Once it has gone off, another one turns up. */
  private wrapped(c: Ctx, R: Rng) {
    const r = this.run, b = r.battle!, k = 'hot' + r.area; if (this.c.daily || b.kind !== 'fight' || b.lead || b.obj.k === 'escape' || (this.c.meta.runs <= 1 && !r.area) || (!everyFight(r.odd) && (r.flags[k] || !R.chance(r.area === 2 && !r.flags.hot0 && !r.flags.hot1 ? 1 : 0.3)))) return; /* no night goes by without one */ const l = r.units.filter(u => u.team === 0 && u.kind === 'hero' && alive(u)); if (!l.length) return; r.flags[k] = 1; deal(c, R.pick(l), true);
  }
  private parcel(c: Ctx) {
    const r = this.run, h = r.battle?.hot; if (!h) return; delete h.done; if (h.u) return track(c); const l = r.units.filter(u => u.team === 0 && alive(u)), o = l.filter(u => u.owner !== r.units.find(q => q.id === h.by)?.owner); if (l.length) deal(c, this.rng.pick(o.length ? o : l), false);
  }
  /** The last one standing, when there is nothing left to win or lose: it thinks about it, and goes home. */
  private enough(c: Ctx): boolean {
    const r = this.run, b = r.battle!, l = r.units.filter(u => u.team === 1), u = l[0]; const led = b.lead && r.units.some(q => q.id === b.lead!.u); if (l.length !== 1 || b.kind === 'boss' || b.obj.k !== 'rout' || b.turn < 2 || (b.turn < 3 && u.hp * 2 > maxHp(u)) || b.coming || (b.many && b.kind === 'fight') || led || b.tele.length || u.elite || u.boss || u.flags?.worn || u.flags?.past || u.flags?.foe || this.c.daily) return false;
    if ((this.c.meta.runs <= 1 && !r.area && !r.flags.bush) || r.units.filter(q => q.team === 0 && alive(q)).length < 3) return false;
    this.ev.push({ e: 'say', u: u.id, text: this.line(story.together.enough) }, { e: 'fx', k: 'bye', x: u.x, y: u.y }, { e: 'die', u: u.id }); r.units.splice(r.units.indexOf(u), 1); return true;
  }
  private afterAct(c: Ctx) {
    const r = this.run, b = r.battle!; let v = this.verdict(); if (v === 'win' && this.bush(c)) v = null; if (v) return this.endBattle(v); this.turning(c); this.pulled(c);
    if (r.units.some(u => u.team === 0 && alive(u) && !u.acted)) return; if (b.hot) track(c); const held = pressing(c); if (held && !b.ended.some(p => this.controls(p, held))) return; // there's still something to get rid of
    if (this.enough(c)) return this.endBattle('win');
    // enemy phase
    follow(c); if (settleHush(c, this.pair())) this.charge(SPARK / 2); settleSpots(c, this.pair()).forEach(i => this.count(i, 'light', 1)); this.pulled(c, true); v = this.verdict(); if (v) return this.endBattle(v); this.turning(c);
    endPhase(c, 0); b.phase = 1; this.ev.push({ e: 'phase', p: 1, turn: b.turn }); this.lit = false; enemyPhase(c, () => !!this.verdict() || this.lit); v = this.verdict(); if (v) return this.endBattle(v); this.turning(c);
    tickSurfaces(c); this.freeSeals(); b.turn++; r.stats.turns++; v = this.verdict(); if (v) return this.endBattle(v); if (b.coming) { this.arrive(c); v = this.verdict(); if (v) return this.endBattle(v); } else if (b.many) this.overheard(c); else if (b.obj.k === 'survive' && b.turn < b.obj.turns) this.reinforce(c, this.c.solo ? 3 : this.crew() - 1); /* a first evening, or nowhere to stand in the way */
    if (b.obj.k === 'survive') this.bar(c); else if (b.obj.k === 'escape') { if (b.turn < 6) this.reinforce(c, b.turn === 2 && r.area ? 2 : 1, true); } else if (b.obj.k === 'seals') this.climb(c);
    b.phase = 0; b.ended = []; r.units.forEach(u => { if (u.silly === 'beard') delete u.silly; }); if (b.cheered) b.cheered = b.cheered.filter(p => r.units.some(u => u.team === 0 && u.owner === p && alive(u))); this.ev.push({ e: 'phase', p: 0, turn: b.turn }); startPhase(c, 0); v = this.verdict(); if (v) return this.endBattle(v); if (b.kind === 'boss') { delete b.fair; callHush(c); callHold(c, this.pair(), this.rng); callSpots(c, this.pair(), this.rng); } this.parcel(c);
    if (r.units.every(u => u.team === 1 || !alive(u) || u.acted)) this.afterAct(c); // everyone is frozen
  }
  /** Do both players still have somebody standing, and are both here? */
  private pair() { return !this.c.solo && [0, 1].every(i => this.online(i) && this.run.units.some(u => u.team === 0 && u.owner === i && alive(u))); }
  /** An open seal is a way in: every turn somebody climbs out of one, so closing it is as urgent as whoever is already here. */
  private climb(c: Ctx) {
    const r = this.run, b = r.battle!, m = r.scene.map, l: Pt[] = []; if (b.turn < 2 || b.turn > 8 || (this.novices() && b.turn % 2) || r.units.filter(u => u.team === 1).length > 2) return; m.tiles.forEach((t, i) => { if (t.o === 'seal') l.push({ x: i % m.w, y: Math.floor(i / m.w) }); });
    const from = l.length ? this.rng.pick(l) : undefined, p = from && DIRS.map(d => ({ x: from.x + d.x, y: from.y + d.y })).filter(q => walkable(at(m, q.x, q.y)) && !r.units.some(u => u.x === q.x && u.y === q.y)).sort((q, z) => Math.min(...this.ours(z)) - Math.min(...this.ours(q)))[0]; if (!from || !p) return; // with somebody on every side of it, nobody gets out
    this.ev.push({ e: 'fx', k: 'burst', ...from }); spawn(c, this.rng.pick(this.foes(3, true)).id, lvlOf(r) + r.floor!.rooms.filter(q => q.cleared && ['fight', 'elite'].includes(q.kind)).length, p); this.ev.push({ e: 'banner', text: 'Somebody climbs out of an open seal', kind: 'small' });
  }
  private ours = (p: Pt) => this.run.units.filter(u => u.team === 0 && alive(u)).map(u => dist(u, p));
  private reinforce(c: Ctx, n: number, behind = false) { const r = this.run, pool = this.foes(3, true); if (r.units.filter(u => u.team === 1).length > (behind ? 5 : 6)) return; for (const p of (behind ? this.chasers(n + 3) : enemySpots(r.scene, this.rng, n + 3)).filter(q => !r.units.some(u => u.x === q.x && u.y === q.y) && walkable(at(r.scene.map, q.x, q.y))).slice(0, n)) spawn(c, this.rng.pick(pool).id, lvlOf(r) + 1 + r.floor!.rooms.filter(q => q.cleared && ['fight', 'elite'].includes(q.kind)).length, p); this.ev.push({ e: 'banner', text: behind ? 'More of them, right behind you' : 'More are coming', kind: 'small' }); }
  /** Where whoever is after them comes in: around the place where they started, and never on top of anybody. */
  private chasers(n: number): Pt[] { const r = this.run, s = r.scene, d = (p: Pt) => Math.min(...s.starts.slice(0, 4).map(q => dist(p, q))); return [...flood(s.map, s.starts[0], { mov: 6, jump: 1 }).values()].filter(p => !at(s.map, p.x, p.y)!.o && at(s.map, p.x, p.y)!.t !== 'water' && !r.units.some(u => u.team === 0 && !u.down && dist(u, p) < 3)).sort((a, b) => d(a) - d(b) || a.cost - b.cost).slice(0, n).map(p => ({ x: p.x, y: p.y })); }
  /** In a hard fight each of them gets something to do that the other one knows nothing about. */
  private whisper() {
    const b = this.run.battle!, W = story.together.secrets.list; if (this.c.solo || !this.pair() || this.novices()) return; const l = this.rng.shuffle([...W]).slice(0, 2), n = this.c.players.map(q => q!.name);
    b.secret = l.map((w, p) => ({ id: w.id, k: this.done(p, w.k), o: this.done(1 - p, w.k) })); const own = Object.fromEntries(l.map((w, p) => [p, `Your secret: ${this.sly(w.text, n[1 - p])} Don’t tell ${n[1 - p]}.`])); this.ev.push({ e: 'toast', text: '', own, icon: 'mask', late: 2600 });
  }
  /** Still on their first evening: that includes going straight back in after a first night that ended early. */
  private green() { const m = this.c.meta; return m.runs <= 1 || (m.runs <= 3 && !!m.book?.length && m.book.every(q => !q.area && !q.ending)); }
  private novices() { return this.green() && !this.run.area; }
  private sly(t: string, n: string) { return t.replace(/\{b\}/g, n); }
  /** And when it's over, everybody finds out. */
  private confess() {
    const r = this.run, b = r.battle!, W = story.together.secrets, l = b.secret; if (!l || this.c.solo) return; const n = this.c.players.map(q => q!.name), h = [0, 1].map(p => this.hero(p)), far = dist(h[0], h[1]);
    const ok = l.map((s, p) => { const k = W.list.find(w => w.id === s.id)?.k || '', me = this.done(p, k) - s.k, you = this.done(1 - p, k) - s.o; switch (s.id) { case 'last': return b.by === p; case 'gift': return b.by === 1 - p; case 'near': return far <= 1; case 'far': return far >= 5; case 'snow': return me >= 2; case 'toss': return me >= 1; case 'soft': return me < you; case 'hard': return me > you; case 'cheer': return me >= 1; default: return false; } });
    const told = l.map((s, p) => { const w = W.list.find(q => q.id === s.id); return w ? `${n[p]} had to ${this.sly(w.after, n[1 - p])}. ${ok[p] ? 'Done!' : 'It didn’t work.'}` : ''; }).filter(Boolean), won = ok.filter(Boolean).length, gold = won ? this.found((won > 1 ? 30 : 12) + r.area * 6) : 0; ok.forEach((o, p) => o && this.count(p, 'secret', 1));
    this.ev.push({ e: 'banner', text: won > 1 ? W.both : won ? W.one : W.none, sub: told.join(' ') + (gold ? ` +${gold} gold.` : ''), kind: 'secret' }); r.journal.push(told.join(' '));
  }
  /** What somebody will be remembered for in this fight, however small. */
  private deed(p: number, b: Battle, taken?: string): { k: string; text: string } {
    const by = this.run.stats.by?.[p] || {}, was = b.from?.[p] || {}, n = (k: string) => (by[k] || 0) - (was[k] || 0), him = this.c.players[1 - p]?.name || 'a friend', D = story.together.deeds as Record<string, string | string[]>, said = (k: string) => (Array.isArray(D[k]) ? this.line(D[k]) : D[k]);
    for (const [k, min] of [['strike', 1], ['jinx', 1], ['push', 1], ['stir', 1], ['up', 1], ['snowfight', 3], ['pinz', 2], ['flown', 2], ['toss', 2], ['kills', 1], ['snowfight', 1], ['falls', 1], ['dmg', 1]] as const) if (n(k) >= min && k !== taken) return { k, text: said(k).replaceAll('{n}', k === 'kills' && n(k) === 1 ? 'one' : String(n(k))).replaceAll('{times}', n(k) === 1 ? 'once' : n(k) === 2 ? 'twice' : `${n(k)} times`).replaceAll('{b}', him) }; return { k: 'none', text: said('none') };
  }
  /** On some nights every fight is also between the two of them, and the ears change heads with it. */
  private raced(b: Battle, ribbon: { sub: string }) {
    const r = this.run, T = story.night.race; if (r.odd !== 'race' || this.c.solo || b.kind === 'boss') return; const k = [0, 1].map(p => this.done(p, 'kills') - (b.from?.[p]?.kills || 0)), n = this.c.players.map(q => q!.name); if (k[0] === k[1]) { ribbon.sub += '\n' + T.tie.replaceAll('{n}', String(k[0])); return; }
    const w = k[0] > k[1] ? 0 : 1, best = this.hero(w), lost = this.hero(1 - w), g = this.found(15); if (best.silly === 'ears') delete best.silly; delete lost.boot; lost.silly = 'ears'; ribbon.sub += '\n' + T.won.replace(/\{a\}/g, n[w]).replace(/\{b\}/g, n[1 - w]).replaceAll('{x}', String(k[w])).replaceAll('{y}', String(k[1 - w])).replaceAll('{g}', String(g));
  }
  private endBattle(v: 'win' | 'lose') {
    if (v === 'win') this.c.players.forEach(q => { if (q) delete q.quit; }); // whoever wanted to give up did so before they had won
    if (this.c.daily) { const us = this.run.units.filter(u => u.team === 0), sum = (f: (u: Unit) => number) => us.reduce((n, u) => n + f(u), 0); this.c.daily.over ??= { win: v === 'win', t: this.run.battle!.turn, h: Math.round((sum(u => (u.down ? 0 : u.hp)) / sum(maxHp)) * 100) }; return; }
    const r = this.run, b = r.battle!, from = this.ev.length, over = b.kind === 'boss' && r.area === 2 && !r.deep; /* nothing they could still find would be of any use */ if (v === 'lose') { this.finish(false); return; } const kept = b.hot?.u && r.units.find(u => u.id === b.hot!.u && u.team === 0); if (kept) { this.give('petardo'); this.ev.push({ e: 'toast', text: story.together.hot.dud, icon: ITEMS.petardo.icon }); }
    const flat = r.units.filter(u => u.team === 0 && u.kind === 'hero').every(u => u.down); if (flat) this.count(0, 'flat', 1);
    const n = this.node(); if (n) n.cleared = true; r.scene.cleared = true; r.scene.map.tiles.forEach(t => { if (t.o === 'seal') t.o = 'sealOff'; if (t.s) { delete t.s; delete t.st; } if (t.o === 'trap') delete t.o; if (t.br) { t.t = 'bridge'; delete t.br; } });
    const c = this.ctx(); r.units = r.units.filter(u => u.team === 0); c.units = r.units; for (const u of r.units) { u.st = []; u.moved = u.acted = false; u.prev = null; if (u.down) { u.down = false; u.hp = Math.max(1, Math.round(maxHp(u) * 0.25)); this.ev.push({ e: 'up', u: u.id, hp: u.hp }); } u.mp = Math.min(maxMp(u), u.mp + Math.ceil(maxMp(u) * 0.4)); heal(c, u, maxHp(u) * 0.12); }
    const ch = b.challenge; let bonus = 0; if (ch) { if (ch.id === 'rapido') ch.ok = b.turn <= 3; if (ch.id === 'intacto') ch.ok = b.downs === 0; if (ch.ok) { bonus = 15 + tier(r) * 6; this.count(0, 'chal', 1); } } if (b.kind === 'boss') { if (r.area < 2) this.keep('boss' + r.area); if (r.deep && r.deep >= 3) this.keep('spare'); if (!b.downs) this.keep('upright'); }
    const rows: string[] = []; if (!this.c.solo && !over) {
      const f = r.five, jinx = f?.who !== undefined && Date.now() - f.at < JINX ? { who: f.who, sk: f.sk, jinx: f.jinx } : {}; this.hang(); r.five = { at: Date.now(), by: this.c.players.map(() => false), ...jinx, ...(b.kind === 'boss' ? { wait: 60_000 } : {}) }; // after a guardian there is a story and a picture first
      let was: string | undefined; this.c.players.forEach((q, p) => { if (!q) return; const d = this.deed(p, b, was); was = d.k; rows.push(`${q.name} ${d.text}.`); });
    }
    const id = !over && this.rng.chance(0.55) ? this.rng.pick(['pocion', 'pocion', 'eter', 'galleta', 'petardo', 'antidoto']) : ''; if (id) this.give(id);
    if (!this.c.solo && !over) this.c.players.forEach((q, p) => { const t = this.c.meta.cry?.[p]?.t, u = this.hero(p); if (q && t && u && this.ev.some(e => e.e === 'say' && e.u === u.id && e.text === t)) rows.unshift(`${q.name}: “${t}”`); }); // the ribbon would cover what they have just shouted
    const won = this.found(b.reward.gold); r.gold += bonus; if (bonus) rows.unshift(`Challenge “${CHALLENGES[ch!.id].name}” complete: +${bonus} gold`); rows.unshift(`${flat ? 'Technically.  ·  ' : ''}+${won} gold${id ? `  ·  ${ITEMS[id].name}` : ''}`); const ribbon = { e: 'banner' as const, text: flat ? 'Everybody fell over. You won.' : 'Victory', sub: rows.join('\n'), kind: 'win' }; if (!over) this.ev.push(ribbon);
    this.confess(); r.units.forEach(u => { if (b.kind === 'boss' || !ALL_NIGHT.includes(u.silly!)) delete u.silly; }); this.raced(b, ribbon); if (b.kind !== 'boss' || r.area + 1 < (r.card?.far || 0)) this.dressed(); const kind = b.kind; r.battle = null; if (!over) this.giveXp(b.reward.xp, kind === 'boss', ribbon);
    if (kind !== 'fight' && !over) this.c.players.forEach((s, i) => s && this.relic(i, kind === 'boss' ? story.texts.bossLoot : 'The veteran’s loot')); if (kind !== 'boss') this.catchUp();
    if (kind === 'boss') { if (!over) this.paid(r.area + 1); const id = this.guard(), mid = { x: Math.floor(r.scene.map.w / 2), y: Math.floor(r.scene.map.h / 2) }, f = nearestFree({ ...c, units: [] }, mid)!; r.journal.push(`${ENEMIES[id].name} is behind you now.`);
      const all = this.ev.splice(from), up = (e: Ev) => e.e === 'up' || e.e === 'heal', later = all.filter(e => !up(e) && !(over && e.e === 'toast')); this.ev.push({ e: 'cine', lines: this.met(id, true) === 'won' ? this.told_((story.bosses as any)[id].again.bye) : [...(story.bosses as any)[id].win, ...(this.c.meta.runs === 1 && !r.area ? [{ text: story.together.out.bye }] : [])] }, ...all.filter(up)); this.gather(f); this.pose = []; this.late = []; const now = Date.now(); this.ev.push({ e: 'photo', id: now, p: -1, ms: SHUTTER - 1000, said: this.captions(r.area % 2, r.area), prop: f }, ...later); this.told = { at: now, ev: this.ev.slice(from).filter(e => e.e === 'cine' || e.e === 'photo'), owed: this.c.players.map(q => !!q) }; // first the story, with it still lying there, then the picture, and only then the loot
      if (r.area < 2 || r.deep) { r.scene.exits.push({ x: f.x, y: f.y, to: 'refuge', dir: 0, label: 'Refuge' }); }
      else { const E = story.ending as any; r.pending = []; r.prompt = this.storyPrompt(E, 'post'); } }
  }
  /** The last talk. She remembers what they said the last time. */
  private beforehand(): Prompt {
    const p = this.storyPrompt(story.final, 'pre'), F = story.final, l = this.c.meta.said && (F.last as Record<string, string[]>)[this.c.meta.said]; if (!l) return p;
    p.text = `${l[this.c.meta.runs % l.length]} ${F.wait}`; p.options.forEach((o, i) => { if (!(F.options[i] as { need?: unknown }).need) o.text = this.c.solo ? F.both.alone : F.both.text; }); return p;
  }
  private storyPrompt(E: any, when: string): Prompt { const r = this.run; return { id: this.uid('v'), kind: 'final', title: E.title, text: E.text, art: when === 'pre' ? 'last' : 'lantern', votes: this.c.players.map(() => null), data: { final: when }, options: E.options.map((o: any) => ({ id: o.id, text: o.text, locked: o.need && Object.entries(o.need).some(([k, v]) => (r.flags[k] || 0) < (k === 'hermandad' && this.c.solo ? 2 : (v as number))) ? o.hint || 'There’s something you don’t understand yet' : undefined })) }; }
  /** Who is waiting at the end of an area tonight. */
  private guard(a = this.run.area): string { return (this.run.flags['alt' + a] && OTHERS[BOSS_IDS[a]]) || BOSS_IDS[a]; }
  /** If there is more than one to choose from. In the hours after a win it is always the one they haven't met tonight. */
  private waits(a: number): number {
    const r = this.run, m = this.c.meta; return r.deep && OTHERS[BOSS_IDS[a]] ? (r.flags['alt' + a] ? 0 : 1) : outThere(m.book, m.runs, a);
  }
  /** Somebody couldn't leave the guardian alone, and somebody else has something to say about it. */
  private blamed(by: Unit) {
    const W = story.together.ways.hush, n = this.c.solo ? by.name : this.c.players[by.owner]?.name || by.name, him = this.run.units.find(u => u.team === 0 && u.kind === 'hero' && alive(u) && (this.c.solo ? u !== by : u.owner !== by.owner));
    this.count(by.owner, 'stir', 1); this.ev.push({ e: 'toast', text: W.who.replaceAll('{a}', n), own: { [by.owner]: W.you }, icon: 'eye' }); if (him) this.ev.push({ e: 'say', u: him.id, text: this.line(W.said), late: 700 });
  }
  /** How it went the last time they stood in front of this guardian, on another night. */
  private met(id: string, ever = false): 'won' | 'lost' | undefined {
    const l = faced(this.c.meta.book, this.run.area, id, ENEMIES[id].name); return ever && l.includes('won') ? 'won' : l.at(-1);
  }
  private told_(l: { who?: string; text: string }[][]) { return l[this.c.meta.runs % l.length].map(x => ({ ...x, text: this.named(x.text) })); }
  private bossIntro() { const r = this.run, id = this.guard(); const T = (story.bosses as any)[id], was = this.met(id), L = was && T.again[was]; this.ev.push({ e: 'cine', lines: r.deep && r.area === 2 ? this.told_(story.more.boss) : L ? this.told_(L) : T.intro }); if (r.area === 2 && !r.deep) r.prompt = this.beforehand(); else this.startBattle('boss'); }
  finish(win: boolean, ending?: string, home = false) {
    if (this.c.daily) return this.endBattle('lose');
    const pot = potOf(this.run); if (home) this.run.deep!--; this.hang(); if (win || home) this.settleDares(); const r = this.run, m = this.c.meta, st = { ...r.stats, time: r.stats.played ?? Date.now() - r.stats.time }, walked = (r.stats.rooms * 1.5 + r.stats.kills * 0.6 + (r.deep ? 0 : r.area * 10) + (win ? 45 : 0)) * ECHO[r.diff] * (1 + vowed(r.vows)), ecos = r.deep ? (home ? pot : Math.max(Math.round(walked * 0.4), Math.floor(pot / 2))) : Math.max(m.runs <= 1 ? 25 : 0, Math.round(walked * (r.odd === 'loud' ? 1.5 : 1) + r.gold / 25)), how = win || !r.battle ? undefined : this.lastBlows(), awards = this.awards(), foe = win ? undefined : this.slayer(), felled = win ? undefined : this.lastBlow(), news = this.news(win, ending, home); if (!win && !r.deep && !m.unlocks.includes('farol')) { m.unlocks.push('farol'); news.push(`New: ${UNLOCKS.farol.name}. ${UNLOCKS.farol.desc}`); } m.ecos += ecos; if (foe) m.foe = foe; if (win) for (const v of r.vows || []) (m.kept ??= {})[v] = Math.max(m.kept[v] || 0, r.diff + 1); const E = ending && (story.endings as any)[ending]; if (win) { m.wins++; if (ending && !m.endings.includes(ending)) m.endings.push(ending); this.keep('dawn'); if (r.diff > 0) this.keep('normal'); if (r.diff > 1) this.keep('hard'); if (m.endings.length >= Object.keys(story.endings).length) this.keep('endings'); }
    m.past = this.c.players.flatMap((_, i) => { const u = this.run.units.find(q => q.kind === 'hero' && q.owner === i); return u?.look ? [{ name: u.name, look: { ...u.look }, prof: u.prof, award: awards?.find(a => a.p === i)?.name, area: r.deep ? 2 : r.area, win: win || !!r.deep, kit: Object.values(u.gear).filter(i => i && !Object.values(PROFS).some(d => d.weapon === i.id)).map(i => i!.id), skills: u.skills.filter(s => KNOWS.includes(s)).slice(0, 2), ...(felled ? { by: felled } : {}) }] : []; });
    if (win) this.paid(3); const haul = (r.haul || []).filter(k => PRIZES[k] && !m.prizes?.includes(k)); if (home) for (const k of haul) (m.prizes ??= []).push(k); else if (haul.length) news.push(story.more.home.left.replaceAll('{x}', haul.map(k => PRIZES[k].name).join(' and '))); if (m.runs >= NOTES_FROM - 1) this.pin(r.card && !r.card.done ? r.card : undefined, home ? undefined : haul[0]); const bet = this.settled();
    this.c.end = { win, ...(r.deep ? { deep: r.deep } : {}), ...(home ? { home } : {}), ...(r.card && !(r.deep && r.card.done) ? { card: r.card } : {}), ...(bet ? { bet } : {}), ...(home && haul.length ? { haul } : {}), from: r.stats.time, ending, title: home ? story.more.home.title : r.deep ? (r.deep > 1 ? story.more.many : story.more.once).replaceAll('{n}', String(r.deep)) : E?.title || story.texts.lost, ...(!win && !home ? this.regret() : {}), text: r.deep ? this.named((home ? story.more.home.ends : story.more.ends)[m.runs % (home ? story.more.home.ends : story.more.ends).length]).replace(/\{n\}/g, home ? hours(r.deep) : String(r.deep)) : E?.text || story.defeat[(m.runs - 1) % story.defeat.length], news, ecos, stats: st, area: r.area, how, ...(felled ? { by: culprit(felled) } : {}), ...(!win && r.battle?.words?.some(Boolean) ? { words: r.battle.words } : {}), awards, keeps: r.kept, ...(win && r.vows?.length ? { vows: r.vows } : {}), ...(r.gifts?.length ? { gifts: r.gifts } : {}), ...(r.quote ? { quote: r.quote } : {}), ...(r.wish?.some(Boolean) ? { wish: r.wish } : {}) } as EndInfo; r.battle = null; r.prompt = null; r.pending = []; this.c.stage = 'end'; this.c.run = null; if (win) this.c.more = { ...r, floor: null }; this.c.players.forEach(q => { if (q) { delete q.quit; delete q.again; delete q.stay; } });
  }
  /** What this night changed for the next ones. Fills in the group's records on the way. */
  private news(win: boolean, ending?: string, home = false): string[] {
    const r = this.run, m = this.c.meta, out: string[] = [], us = r.units.filter(u => u.team === 0 && (u.kind === 'hero' || u.kind === 'comp')), heroes = us.filter(u => u.kind === 'hero'), far = r.area + 1;
    if (win) {
      const all = Object.keys(story.endings).length, n = new Set([...m.endings, ending]).size, seen = !ending || m.endings.includes(ending); out.push(seen ? `You have seen ${n} of ${all} endings` : `Ending ${n} of ${all}`); if (!m.wins) out.push('New: vows. Promise something before you set out next time');
      const w = (m.won ??= {}), first = us.map(u => ({ k: u.kind === 'comp' ? u.comp! : u.prof, name: u.kind === 'comp' ? u.name : PROFS[u.prof].name })).filter((q, i, l) => !w[q.k] && l.findIndex(z => z.k === q.k) === i); us.forEach(u => { const k = u.kind === 'comp' ? u.comp! : u.prof; w[k] = Math.max(w[k] || 0, r.diff + 1); });
      if (first.length) out.push(`First win with ${first.map(q => q.name).join(', ').replace(/, ([^,]*)$/, ' and $1')}`); const p = Object.keys(w).filter(k => PROFS[k]).length; if (p >= 4) this.keep('four'); if (p >= 8) this.keep('eight');
      if (!m.wins) out.push(story.more.told);
    } else if (r.deep) { const was = m.deep || 0; m.deep = Math.max(was, r.deep); if (home) out.push(`${hours(r.deep)} past the end of the road, and back in time for breakfast`); out.push(r.deep > was ? (was ? `A new record. It was ${was}` : 'That’s the time to beat') : r.deep === was ? 'The same as your record' : `Your record is still ${was}`); } else if (m.far && far > m.far) out.push('Farther than ever before');
    const sets = Object.keys(SETS).filter(k => k !== r.word); m.word = this.rng.pick(sets);
    m.far = Math.max(m.far || 0, far); const by = win || home ? undefined : this.lastBlow();
    (m.book ??= []).push({ n: r.n, at: Date.now(), diff: r.diff, area: r.area, who: heroes.map(u => { const made = finery(u), best = r.stats.by?.[u.owner]?.best; return { name: u.name, look: { ...u.look! }, prof: u.prof, ...(made ? { made } : {}), ...(best ? { best } : {}) }; }), ...(win ? { ending } : {}), ...(by ? { by } : {}), ...(r.vows?.length ? { vows: r.vows.length } : {}), ...(r.deep ? { deep: r.deep } : {}), ...(home ? { home } : {}), ...([0, 1].some(a => r.flags['alt' + a]) ? { alt: [0, 1].reduce((s, a) => s | (r.flags['alt' + a] ? 1 << a : 0), 0) } : {}) }); m.book = m.book.slice(-NIGHTS); return out;
  }
  /** The enemy that knocked down the last hero, if it is one that could lead others some day. */
  private slayer(): { id: string; who: string } | undefined {
    const r = this.run; if (!r.battle) return; let by = '', out: { id: string; who: string } | undefined;
    for (const e of this.ev) { if (e.e === 'act') by = e.u; if (e.e === 'dmg' && e.n && e.hp <= 0) { const u = r.units.find(q => q.id === e.u), f = r.units.find(q => q.id === by), d = f && ENEMIES[f.prof]; if (u?.team === 0 && u.kind === 'hero' && f?.team === 1 && !f.boss && !f.flags?.past && d && d.cost >= 3 && seasoned(d)) out = { id: f.prof, who: u.name }; } }
    return out;
  }
  /** Who did it, when somebody did. */
  private lastBlow(): string | undefined { const r = this.run; if (!r.battle) return; let who = '', by: string | undefined; for (const e of this.ev) { if (e.e === 'act') who = e.u; if (e.e === 'dmg' && e.n && e.hp <= 0 && r.units.find(u => u.id === e.u)?.team === 0) { const f = r.units.find(u => u.id === who); by = e.el === 'fall' ? 'A long fall' : e.el === 'poison' ? 'Poison' : f && f.team === 1 ? f.name.split(',')[0] : by; } } return by; }
  /** The last blows of a lost fight, so the ending explains itself. */
  /** How each hero went down is remembered until the end of the fight: the last page needs both. */
  private noteFalls() { const b = this.c.run?.battle; if (!b) return; for (const u of this.run.units) if (u.kind === 'hero' && u.team === 0 && u.down && this.ev.some(e => e.e === 'dmg' && e.u === u.id && e.hp <= 0)) { const l = this.lines_().filter(t => t.includes(`. ${u.name} fell`)).at(-1); if (l) (b.falls ??= {})[u.owner] = l; } }
  private lastBlows(): string[] { this.noteFalls(); const f = Object.values(this.run.battle?.falls || {}); return f.length > 1 ? f : [...new Set([...this.lines_().slice(-3), ...f])].slice(-3); }
  private lines_(): string[] {
    const r = this.run, name = (id: string) => r.units.find(u => u.id === id)?.name.split(',')[0], out: string[] = []; let who = '', what = '', left = 0;
    for (const e of this.ev) {
      if (e.e === 'act') { who = name(e.u) || who; what = e.name || ''; left = 9; } else if (e.e === 'banner' && e.kind === 'small') { who = e.text; what = ''; left = 9; } else if (e.e === 'fx' && e.k === 'boom') { who = 'The blast'; what = ''; left = 9; }
      if (e.e === 'dmg' && e.n) { const u = r.units.find(q => q.id === e.u); if (!u || u.team !== 0) continue; const el = e.el === 'poison' ? 'Poison' : e.el === 'fall' ? 'The ground' : ''; out.push(`${el || (left-- > 0 && who ? who : 'Something')}${what && !el ? ` used ${what} and` : ''} hit ${u.name} for ${e.n}${e.crit ? ', a critical hit' : ''}${e.hp <= 0 ? `. ${u.name} fell` : ''}.`); }
    }
    return out;
  }
  /** One or two titles for each player: what they did most of, compared with the other. */
  private awards(): EndInfo['awards'] {
    const by = this.run.stats.by || {}, ps = this.c.players.flatMap((q, i) => (q ? [i] : [])), out: NonNullable<EndInfo['awards']> = [], n = (p: number, k: string) => by[p]?.[k] || 0;
    const T: [string, string, (v: number) => string, number][] = [['pinz', 'Better together', v => `${v} ${v === 1 ? 'Duet' : 'Duets'}, one on each side`, 2], ['push', 'Gravity’s best friend', v => `${v} ${v === 1 ? 'enemy' : 'enemies'} sent over an edge`, 2], ['up', 'On your feet!', v => `picked someone up ${v} ${v === 1 ? 'time' : 'times'}`, 1], ['light', story.together.lights.award[0]!, v => `${story.together.lights.award[1]} ${v} ${v === 1 ? 'time' : 'times'}`, 2], ['gift', story.together.hot.award[0], v => story.together.hot.award[v === 1 ? 1 : 2].replaceAll('{n}', String(v)), 2], ['pata', story.together.hot.passed[0], v => story.together.hot.passed[v === 1 ? 1 : 2].replaceAll('{n}', String(v)), 2], ['duo', 'Finishes your sentences', v => `called ${v} ${v === 1 ? 'move' : 'moves'} you make together`, 3], ['toss', 'Air traffic control', v => `threw a friend ${v} ${v === 1 ? 'time' : 'times'}`, 2], ['strike', 'Bowler of the year', v => `${v} ${v === 1 ? 'strike' : 'strikes'}, with a friend for a ball`, 1], ['brb', story.together.brb.award[0], v => story.together.brb.award[1].replaceAll('{n}', String(v)), 5], ['self', 'Own worst enemy', () => 'took down last night’s version of themselves', 1], ['jinx', 'Mind reader', v => `called the same move as the other one ${v} ${v === 1 ? 'time' : 'times'}`, 1], ['beard', 'Patience of a saint', v => `grew ${v === 1 ? 'a beard' : v + ' beards'} waiting`, 1], ['flown', 'Frequent flyer', v => `was thrown by the other one ${v} ${v === 1 ? 'time' : 'times'}`, 3], ['war', 'Winter general', v => `won ${v} snowball ${v === 1 ? 'war' : 'wars'}`, 1], ['secret', 'Poker face', v => `managed ${v} ${v === 1 ? 'thing' : 'things'} in secret`, 1], ['snow', 'Snowball champion', v => `${v} direct ${v === 1 ? 'hit' : 'hits'}`, 5], ['duel', 'Fastest finger', v => `won ${v} ${v === 1 ? 'argument' : 'arguments'} by lantern`, 1], ['told', 'Called it', v => `said it ${v} ${v === 1 ? 'time' : 'times'}, out loud`, 1], ['dare', 'Never backs down', v => `${v} ${v === 1 ? 'dare' : 'dares'} done`, 1], ['angler', 'Gone fishing', v => `won ${v} fishing ${v === 1 ? 'contest' : 'contests'}`, 1], ['arm', 'Hands up', v => `stood with a hand in the air for ${v} ${v === 1 ? 'minute' : 'minutes'}`, 1], ['hang', 'Left hanging', v => `${v} ${v === 1 ? 'high five' : 'high fives'} that nobody answered`, 1], ['advice', 'Best adviser', v => `was right ${v} ${v === 1 ? 'time' : 'times'}, and the other one listened`, 2], ['deaf', 'Selective hearing', v => `ignored ${v} good ${v === 1 ? 'idea' : 'ideas'}`, 2], ['heal', 'Warm hands', v => `${v} health given back`, 20], ['oops', 'Sorry about that', v => `${v} damage to their own side`, 5], ['falls', 'Loves the floor', v => `fell ${v} ${v === 1 ? 'time' : 'times'}`, 2], ['broke', 'Demolition expert', v => `${v} ${v === 1 ? 'thing' : 'things'} broken`, 4], ['taken', 'Human shield', v => `took ${v} damage and kept going`, 30], ['best', 'Big hit', v => `${v} damage in one blow`, 12], ['kills', 'Last word', v => `${v} ${v === 1 ? 'enemy' : 'enemies'} finished off`, 4], ['dmg', 'Sharp end', v => `${v} damage dealt`, 1]];
    for (const [k, name, why, min] of T) { const best = [...ps].sort((a, b) => n(b, k) - n(a, k))[0]; if (best === undefined || n(best, k) < min || (ps.length > 1 && ps.some(p => p !== best && n(p, k) === n(best, k)))) continue; if (out.filter(q => q.p === best).length < 2) out.push({ p: best, name, why: why(n(best, k)) }); }
    for (const p of ps) if (!out.some(q => q.p === p)) { const l = T.filter(([k, name]) => n(p, k) > 0 && !out.some(q => q.name === name)).sort((a, b) => n(p, b[0]) / b[3] - n(p, a[0]) / a[3])[0]; if (l || !this.c.solo) out.push(l ? { p, name: l[1], why: l[2](n(p, l[0])) } : { p, name: 'Moral support', why: 'was there the whole time' }); } // nobody goes home with nothing
    return out.sort((a, b) => a.p - b.p);
  }
  /** What a client is allowed to see. */
  view(): any {
    const c = this.c, r = c.run; return { ...c, more: c.more ? true : undefined, ...(c.end?.blame ? { end: { ...c.end, blame: c.end.blame.map(v => (v === null ? null : -1)) } } : {}), meta: { ...c.meta, green: (r && this.green()) || undefined, daily: undefined, ...(c.meta.cry ? { cry: Object.fromEntries(Object.entries(c.meta.cry).map(([k, q]) => [k, q.n ? q : { t: '', n: 0 }])) } : {}), ...(c.meta.post ? { post: Object.fromEntries(Object.keys(c.meta.post).map(k => [k, '?'])) } : {}), ...(r ? { book: undefined, seen: undefined } : {}) }, players: c.players.map(p => p && { ...p, token: undefined, old: undefined }), run: r && { ...r, bet: r.bet?.map(v => (v === null ? null : -1)), wish: r.wish?.map(v => v && '?'), odds: undefined, rng: undefined, seed: undefined, flags: undefined, seenEvents: undefined, talk: undefined, units: r.units.map(u => ({ ...u, lp: undefined })), floor: r.floor && { area: r.floor.area, rooms: r.floor.rooms.filter(n => n.seen).map(n => ({ ...n, scene: undefined, lit: (n.visited && this.burning(n)) || undefined, treat: n.id === r.room ? this.sticks() : undefined, links: n.visited || c.meta.unlocks.includes('mapa') ? n.links : n.links.filter(l => r.floor!.rooms.find(z => z.id === l)!.visited) })) }, gifts: r.gifts?.map(g => ({ id: g.id, from: g.from, to: g.to, at: g.at, blind: g.blind })), prompt: r.prompt && { ...r.prompt, data: undefined, said: undefined, duel: r.prompt.duel && { ...r.prompt.duel, taps: r.prompt.duel.taps.map(t => (t === null ? null : 0)) }, votes: r.prompt.duel || r.prompt.kind === 'travel' || r.prompt.kind === 'depart' ? r.prompt.votes : r.prompt.votes.map(v => v && '?') } } };
  }
}
/** Getting someone up is worth less each time in the same fight, so falling still matters. */
export const pickUp = (d: Unit) => (d.flags?.ups ? 0.15 : 0.35);
/** Names one turn of one fight. */
export const turnKey = (r: Run) => `${r.n}/${r.area}/${r.room}/${r.battle?.turn ?? 0}`;
/** Guardians remember being beaten: 10% more health for each win of this group, up to 40%. */
export const grudge = (wins: number) => 1 + 0.1 * Math.min(4, wins);
/** Echoes that each keepsake leaves. */
export const KEEP_ECHOES = 5;
/** What a mystery parcel costs, what a dare leaves, and how far apart two casts can be and still be a contest, in milliseconds. */
export const parcelCost = (area: number) => 70 + area * 30, DARE_ECHOES = 5, VOW_ECHOES = 0.2, SOFT_ECHOES = 0.05, HOME = 'back', /** from the button to the flash */ SHUTTER = 4200, /** what one can do behind the other one's back while the camera counts */ PRANKS = ['ears', 'moustache', 'splat'], /** gifts for promises, for each player */ VOW_GIFTS = 2, /** how far back the book of nights goes */ NIGHTS = 24, CONTEST = 12000, /** snowballs that win a war */ SNOW_WAR = 5, AWAY = 60_000;
/** Two companions only come once somebody has paid for their trip. */
export const compOpen = (m: Campaign['meta'], id: string) => { const u = Object.values(UNLOCKS).find(q => q.comp === id); return !u || m.unlocks.includes(u.id); };
/** What counts as no tap at all, how long the slower one has once the lantern is lit, and how long a hand stays up. All in milliseconds. */
export const LATE = 9999, DUEL_WAIT = 6000, FIVE_WAIT = 15000;
/** How long a fish waits before it lets go, in milliseconds. */
export const BITE = 1300;
/** One hat is always there. The rest come with keepsakes. */
export const hatOpen = (m: Campaign['meta'], id: string) => !!HATS[id] && (id === 'santa' || !!m.prizes?.includes(id) || Object.values(KEEPS).some(k => k.hat === id && !!m.keeps?.includes(k.id)));
/** Echoes are worth more the harder the road. */
export const ECHO = [1, 1.25, 1.5];
/** What a note is good for, in the middle of a sentence. */
export const noteFor = (k: Card) => { const n = PRIZES[k.prize]?.name; return n ? (/^(A|An|The) /.test(n) ? n[0].toLowerCase() + n.slice(1) : `the ${n}`) : `${NOTE_ECHOES[k.far - 1]} echoes`; };
/** How much more a night leaves for what was promised. The gentle ones are worth less. */
/** What somebody is wearing, if it is worth telling anybody about. */
export const finery = (u: Unit): string | undefined => blendOf(u)?.name || Object.entries(setCounts(u)).filter(([k, n]) => n >= 3 && SETS[k]).map(([k]) => SETS[k].name)[0];
export const vowed = (l?: string[]) => (l || []).reduce((a, v) => a + (!VOWS[v] ? 0 : VOWS[v].soft ? SOFT_ECHOES : VOW_ECHOES), 0);
/** Who has to reach the light for everybody to get away: the heroes, while the others keep them busy. */
export const runners = (us: Unit[]) => { const l = us.filter(alive), h = l.filter(u => u.kind === 'hero'); return h.length ? h : l; };
/** Whether one try at the fight of the day is better than another. */
export const ahead = (a?: Try | null, b?: Try | null) => !!a?.t && (!b?.t || a.t < b.t || (a.t === b.t && (a.h > b.h || (a.h === b.h && (a.b ?? a.n) < (b.b ?? b.n)))));
/** The page of a day: a new day settles the one before, and a try (`t` is 0 when they lost) only counts if it beats their best. */
export function dailyPage(m: Campaign['meta'], day: string, i?: number, s?: { t: number; h: number; how?: string }): DailyBook {
  let d = m.daily; if (d?.day !== day) { const won = d?.won || [0, 0]; if (d) for (const k of [0, 1]) if (d.l[1 - k]?.t && ahead(d.l[k], d.l[1 - k])) won[k]++; d = m.daily = { day, l: [null, null], won, ...(d?.l.some(t => t) ? { last: { day: d.day, l: d.l } } : {}) }; }
  if (i !== undefined && s) { const was = d.l[i], n = (was?.n || 0) + 1; d.l[i] = ahead({ ...s, n }, was) ? { ...s, n, b: n } : { t: 0, h: 0, ...was, n }; } return d;
}
/** What the hours past the end of the road are worth by now. All of it if they walk home, half of it if they have to be carried. */
export const potOf = (r: Pick<Run, 'deep' | 'diff' | 'vows'>) => { const n = Math.max(0, (r.deep || 1) - 1); return Math.round((20 * n + 5 * n * n) * ECHO[r.diff] * (1 + vowed(r.vows))); };
const hours = (n: number) => (n === 1 ? 'One hour' : `${n} hours`);
/** What the last forge asks for working half a set into somebody. */
export const FUSE_GOLD = 220;
export const upgradeCost = (i: Item) => 15 + (i.up || 0) * 15 + ITEMS[i.id].tier * 10;
/** Encounters with somebody there to be pleased to see them. */
export const COMPANY: string[] = story.back.company;
/** What a door leads to, for whoever has to say yes to it. */
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
const AHEAD: Partial<Record<string, string>> = { fight: 'a fight', elite: 'a tough fight', event: 'an encounter', treasure: 'a treasure', camp: 'a campfire' };
export const STATN: Record<string, string> = { hp: 'health', mp: 'mana', str: 'strength', mag: 'magic', def: 'defense', res: 'resistance', spd: 'speed', skl: 'aim', mov: 'movement', jump: 'jump', crit: 'crit', eva: 'evasion' };
export { COMPS, EVENTS, rank };
export type { HeroDef };
