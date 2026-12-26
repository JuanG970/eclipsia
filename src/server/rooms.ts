import { createHash, randomBytes, randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import type { WebSocket } from 'ws';
import { mend } from '../shared/mend';
import { ahead, dailyPage, newCampaign, SAVE_VERSION, Session, short } from '../shared/session';
import type { Campaign, Ev } from '../shared/types';

/** How long an empty seat is offered to whoever is under the same roof. */
const NEAR = 15 * 60e3;

const ALPHA = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels: codes never spell anything
const GRACE = 15_000, AGAIN = 5000, BEAT = 6000, NOD = 1500, IDLE = 3600_000, MAX_ROOMS = 1000;
interface Client { ws: WebSocket; room?: Room; slot: number; budget: number; alive: boolean; last: number; /** beats in a row without an answer */ miss: number; /** said by itself that nobody is looking */ out?: boolean; from: string; /** a seat that this phone has in another room, as it says. Worth nothing until the key fits */ own?: { code: string; token: string } }

/** One JSON file per campaign: checksum, atomic rename and a previous copy in case the last one is damaged. */
export class Store {
  constructor(private dir: string) { mkdirSync(dir, { recursive: true }); }
  private f(code: string) { return join(this.dir, code + '.json'); }
  exists(code: string) { return existsSync(this.f(code)) || existsSync(this.f(code) + '.bak'); }
  write(c: Campaign) {
    const body = JSON.stringify(c), sum = createHash('sha256').update(body).digest('hex').slice(0, 16), f = this.f(c.code);
    writeFileSync(f + '.tmp', JSON.stringify({ v: SAVE_VERSION, sum }) + '\n' + body);
    if (existsSync(f)) copyFileSync(f, f + '.bak'); renameSync(f + '.tmp', f);
  }
  read(code: string): Campaign | null {
    for (const f of [this.f(code), this.f(code) + '.bak']) {
      try { const t = readFileSync(f, 'utf8'), i = t.indexOf('\n'), h = JSON.parse(t.slice(0, i)), body = t.slice(i + 1);
        if (createHash('sha256').update(body).digest('hex').slice(0, 16) !== h.sum) throw new Error('checksum'); return migrate(JSON.parse(body)); } catch (e: any) { if (e.code !== 'ENOENT') console.error('save damaged', f, e.message); }
    }
    return null;
  }
}
export function migrate(c: Campaign): Campaign { if (c.v > SAVE_VERSION) throw new Error('save from a newer version'); c.v = SAVE_VERSION; const odd = mend(c); if (odd.length) console.log('room', c.code, 'had things this version does not know:', odd.join(' · ')); return c; }

class Room {
  s: Session; clients = new Set<Client>(); dirty = false; timer: NodeJS.Timeout | null = null; touched = Date.now(); grace = new Map<number, { t: NodeJS.Timeout; at: number }>(); /** when it was opened, and from where. Not saved: it only matters while two people are looking for each other */ born = 0; from = '';
  constructor(public c: Campaign, private store: Store, private graceMs: number) {
    c.players.forEach(p => { if (p) { p.online = false; p.gone = false; delete p.dozing; } });
    this.s = new Session(c, { emit: ev => this.broadcast(ev), save: () => this.save() }); this.s.resume(); this.s.ev = [];
  }
  /** This copy has left memory: from now on the one on the disk is the good one, and nothing that was still pending here may write over it. */
  private shut = false;
  close() { this.shut = true; this.grace.forEach(g => clearTimeout(g.t)); this.grace.clear(); if (this.timer) { clearTimeout(this.timer); this.timer = null; } }
  /** Nobody is in it, nobody is about to be missed, and everything is on the disk. */
  idle(ms: number) { return !this.clients.size && !this.grace.size && Date.now() - this.touched > ms; }
  save() { if (this.shut) return; this.dirty = true; this.touched = Date.now(); this.timer ??= setTimeout(() => { this.timer = null; this.flush(); }, 250); }
  flush() { if (!this.dirty || this.shut) return; try { this.store.write(this.c); this.dirty = false; } catch (e) { console.error('save failed', this.c.code, e); this.timer ??= setTimeout(() => { this.timer = null; this.flush(); }, AGAIN).unref(); } } // a full disk may have room again in a moment
  broadcast(ev: Ev[]) { const m = JSON.stringify({ t: 'state', ev, state: this.s.view() }); for (const c of this.clients) if (c.ws.readyState === 1) c.ws.send(m); }
  enter(cl: Client, slot: number, /** what their phone says is written on their sign */ sign?: unknown) {
    this.calm(slot); this.letGo(slot);
    for (const o of this.clients) if (o.slot === slot && o !== cl) { o.ws.send(JSON.stringify({ t: 'kicked' })); o.room = undefined; this.clients.delete(o); o.ws.close(4001); }
    if (sign && this.c.players[slot]!.brb?.k === sign && !this.c.players[slot]!.online) { const q = this.c.players[slot]!; cl.room = this; cl.slot = slot; cl.out = true; this.clients.add(cl); this.touched = Date.now(); cl.ws.send(JSON.stringify({ t: 'joined', code: this.c.code, token: q.token, you: slot, b: typeof __BUILD__ === 'undefined' ? '' : __BUILD__ })); cl.ws.send(JSON.stringify({ t: 'state', ev: [], state: this.s.view() })); return; } // the phone has found the line again, but the sign is still up
    const p = this.c.players[slot]!, was = p.online; delete p.dozing; p.online = true; p.gone = false; p.resting = false; cl.room = this; cl.slot = slot; this.clients.add(cl); this.touched = Date.now();
    cl.ws.send(JSON.stringify({ t: 'joined', code: this.c.code, token: p.token, you: slot, b: typeof __BUILD__ === 'undefined' ? '' : __BUILD__ })); const l = this.s.missed(slot); if (l.length) cl.ws.send(JSON.stringify({ t: 'state', ev: l, state: this.s.view() }));
    const up = this.s.thaw(slot); this.broadcast(was ? up : [{ e: 'toast', text: `${p.name} is here`, own: this.c.stage === 'lobby' || p.brb ? { 0: '', 1: '' } /* their seat says it better, or their sign */ : { [slot]: '' } }, ...this.s.back(slot), ...this.s.welcome(slot), ...up]); this.save();
  }
  leave(cl: Client) {
    this.clients.delete(cl); this.touched = Date.now(); const slot = cl.slot; if ([...this.clients].some(o => o.slot === slot)) return;
    this.absent(slot, this.graceMs, 'lost connection');
  }
  /** Whoever isn’t there isn’t holding anything. */
  private letGo(slot: number) { const g = this.c.end?.glow; if (!g?.[slot]) return false; g[slot] = false; return true; }
  private calm(slot: number) { const g = this.grace.get(slot); if (g) { clearTimeout(g.t); this.grace.delete(slot); } }
  private later(slot: number, ms: number, f: (p: NonNullable<Campaign['players'][0]>) => void) { this.calm(slot); this.grace.set(slot, { at: Date.now() + ms, t: setTimeout(() => { this.grace.delete(slot); const p = this.c.players[slot]; if (p) f(p); }, ms) }); }
  /** Short absences are forgiven. Then the partner may move their units. Nothing else is decided for them unless the partner says so. */
  private absent(slot: number, ms: number, why: string) {
    const p0 = this.c.players[slot], g = this.grace.get(slot); if (!p0?.online || (g && g.at <= Date.now() + ms)) return; // a clock that is already running never starts over
    if (this.letGo(slot)) this.broadcast([]); p0.dozing = true; setTimeout(() => { if (p0.dozing && p0.online) this.broadcast([]); }, NOD); // a blink is not worth mentioning
    this.later(slot, ms, p => {
      p.online = false; delete p.dozing; this.s.bookmark(slot); const lone = this.c.players.some(q => q?.online); this.broadcast(lone ? [{ e: 'toast', text: `${p.name} ${why}.${this.c.run?.battle ? ' You can move their units' : ''}` }] : []); this.save();
    });
  }
  /** The phone is locked or showing another app: the socket may stay open for a good while. */
  away(cl: Client) { cl.out = true; this.absent(cl.slot, this.graceMs * 2, 'stepped away'); }
  /** They have hung up a sign: no need to wait and see. */
  sign(cl: Client, k: unknown) {
    const p = this.c.players[cl.slot], ev = p && this.c.run ? this.s.off(cl.slot, k) : []; if (!p || !ev.length) { this.away(cl); return; } cl.out = true; this.calm(cl.slot); this.letGo(cl.slot); p.online = false; delete p.dozing; this.broadcast(ev); this.save();
  }
  /** Nothing comes back from that phone, although nobody has hung up. */
  quiet(cl: Client) { if (![...this.clients].some(o => o !== cl && o.slot === cl.slot)) this.absent(cl.slot, this.graceMs * 2, 'lost connection'); }
  /** Any sign of life brings the player back. */
  here(cl: Client) {
    cl.out = false;
    const p = this.c.players[cl.slot]; this.calm(cl.slot);
    const nod = p?.dozing; if (p) delete p.dozing; if (nod) this.s.caughtUp(cl.slot); if (nod && p!.online && !p!.gone) this.broadcast(this.s.thaw(cl.slot));
    if (p && (!p.online || p.gone)) { p.online = true; p.gone = false; const b = this.s.back(cl.slot); this.broadcast([...(b.length ? b : [{ e: 'toast', text: `${p.name} is here`, own: { [cl.slot]: '' } } as Ev]), ...this.s.welcome(cl.slot), ...this.s.thaw(cl.slot)]); this.save(); }
  }
}
export class Rooms {
  rooms = new Map<string, Room>(); store: Store; /** the rooms of the last hour, and the address that asked for each: one visitor can't use up the turn of everybody else */ made: { at: number; from: string }[] = [];
  constructor(dir: string, private graceMs = GRACE, private beatMs = BEAT) {
    this.store = new Store(join(dir, 'campaigns'));
    setInterval(() => this.tidy(IDLE), 60_000).unref();
  }
  /** Rooms with nobody in them stay on the disk only. */
  private tidy(idle: number) { for (const [k, r] of this.rooms) if (r.idle(idle)) { r.flush(); if (!r.dirty) { r.close(); this.rooms.delete(k); } } }
  flush() { this.rooms.forEach(r => r.flush()); }
  private get(code: string): Room | null { let r = this.rooms.get(code); if (!r) { const c = this.store.read(code); if (!c) return null; r = new Room(c, this.store, this.graceMs); this.rooms.set(code, r); } return r; }
  /** Two people at home often open a room each at the same moment. This says whether a room with a free seat was opened from the same address a moment ago, or before `mine`.
   * Never which one, nor whose: on mobile data half a city can share an address, so the code has to come from the person who has it. */
  near(from: string, mine = ''): boolean {
    const now = Date.now(), me = this.rooms.get(mine)?.born || Infinity; if (!from) return false;
    return [...this.rooms.values()].some(q => q.from === from && now - q.born < NEAR && q.born < me && q.c.stage === 'lobby' && !q.c.players[1] && !q.c.meta.runs && q.c.players[0]?.online && !q.c.players[0].dozing);
  }
  /** Both opened a room, both sent the link, and each of them went to the other one's: two people waiting for each other in two rooms.
   * Whoever is found first goes back to their own room, where the other one is. Names prove nothing, so each phone has to have shown
   * the key of a seat in the room where the other one is sitting now. The room that is left behind only points to the other one. */
  private crossed(cl: Client): boolean {
    const r = cl.room, i = cl.slot, own = cl.own, q = own && this.rooms.get(own.code), fresh = (z: Room) => z.c.stage === 'lobby' && !z.c.meta.runs, there = (z: Room, k: number) => [...z.clients].some(o => o.slot === k && !o.out);
    if (!r || !q || q === r || cl.out || !fresh(r) || !fresh(q) || r.c.to || q.c.to) return false; const s = q.c.players.findIndex(p => p?.token === own.token); if (s < 0 || there(r, 1 - i) || there(q, s)) return false;
    if (![...q.clients].some(o => o.slot === 1 - s && !o.out && o.own?.code === r.c.code && r.c.players[1 - i]?.token === o.own.token)) return false;
    r.leave(cl); r.c.to = { code: q.c.code, flip: i !== s }; r.save(); q.enter(cl, s); q.broadcast([{ e: 'toast', text: `You had both opened a room. Now you’re in the same one: ${q.c.code}`, icon: 'link' }]); return true;
  }
  private meet() { for (const r of this.rooms.values()) if (r.c.stage === 'lobby') for (const cl of r.clients) if (this.crossed(cl)) return; }
  connect(ws: WebSocket, from = '') {
    const cl: Client = { ws, slot: -1, budget: 60, alive: true, last: Date.now(), miss: 0, from };
    // one missed beat and the other one gets to know that something is wrong; after a few, the line is gone
    const beat = setInterval(() => { if (cl.alive) { if (cl.miss && !cl.out) cl.room?.here(cl); cl.miss = 0; } else if (++cl.miss > 3) { ws.terminate(); return; } else if (cl.miss === 1 && !cl.out) cl.room?.quiet(cl); cl.alive = false; ws.ping(); }, this.beatMs);
    ws.on('pong', () => { cl.alive = true; if (cl.miss && !cl.out) { cl.miss = 0; cl.room?.here(cl); } }); ws.on('error', () => {}); ws.on('close', () => { clearInterval(beat); cl.room?.leave(cl); this.meet(); });
    ws.on('message', raw => {
      const now = Date.now(); cl.budget = Math.min(60, cl.budget + Math.max(0, now - cl.last) / 1000 * 20) - 1; cl.last = now; cl.alive = true; if (cl.budget < 0) return;
      let m: any; try { m = JSON.parse(String(raw)); } catch { return; }
      try { this.onMsg(cl, m); } catch (e) { console.error('message failed', e); ws.send(JSON.stringify({ t: 'err', msg: 'Something went wrong' })); }
    });
  }
  private onMsg(cl: Client, m: any) {
    const err = (msg: string) => cl.ws.send(JSON.stringify({ t: 'err', msg, n: m.n })), name = short(m.name);
    if (m.t === 'hi') { if (!m.still) { cl.room?.here(cl); this.meet(); } // the page asks by itself whether the line still works, and that says nothing about who is holding the phone
      cl.ws.send(JSON.stringify({ t: 'hi' })); return; }
    if (m.t === 'away') { if (m.sign) cl.room?.sign(cl, m.sign); else cl.room?.away(cl); this.meet(); return; }
    if (m.t === 'sel') { const n = (v: unknown) => (Number.isInteger(v) ? v : undefined), t = JSON.stringify({ t: 'sel', p: cl.slot, u: typeof m.u === 'string' ? m.u.slice(0, 12) : undefined, x: n(m.x), y: n(m.y), w: ['bag', 'coin', 'map', 'star', 'chat', 'book', 'hymn', 'treat'].includes(m.w) ? m.w : undefined }); cl.room?.clients.forEach(o => { if (o !== cl && o.ws.readyState === 1) o.ws.send(t); }); return; } // who the other one has in hand and what they are aiming at: only worth something right now, so it is never saved
    if (m.t === 'daily') { // the fight of the day doesn't need anybody to sit down: a key is enough to write in the book of their room
      const day = today(), r = typeof m.code === 'string' && /^[A-Z]{5}$/.test(m.code) ? this.get(m.code) : null, i = r && typeof m.token === 'string' ? r.c.players.findIndex(p => p?.token === m.token) : -1; if (!r || i < 0) { cl.ws.send(JSON.stringify({ t: 'daily', day })); return; }
      const whole = (v: unknown, max: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max, s = m.s && m.day === day && whole(m.s.t, 99) && whole(m.s.h, 100) ? { t: m.s.t, h: m.s.h, ...(m.s.t && moves(m.s.how) ? { how: m.s.how as string } : {}) } : undefined, was = r.c.meta.daily?.day === day ? r.c.meta.daily.l[i] : null, d = dailyPage(r.c.meta, day, i, s);
      if (s) { r.save(); if (ahead(d.l[i], was)) r.broadcast([{ e: 'toast', text: `${r.c.players[i]!.name} did today’s fight in ${s.t} ${s.t === 1 ? 'turn' : 'turns'}`, icon: 'flag', own: { [i]: '' } }]); }
      cl.ws.send(JSON.stringify({ t: 'daily', day, you: i, names: r.c.players.map(p => p?.name || ''), l: d.l, won: d.won, ...(d.last ? { last: d.last } : {}) })); return;
    }
    if (m.t === 'create') {
      if (!name) return err('Type your name'); const now = Date.now(); this.made = this.made.filter(t => Math.abs(now - t.at) < 3600e3); if (this.rooms.size > MAX_ROOMS) this.tidy(60_000); if (this.made.filter(t => t.from === cl.from).length > 60 || this.rooms.size > MAX_ROOMS) return err('Too many rooms right now');
      let code = ''; do code = Array.from({ length: 5 }, () => ALPHA[randomInt(ALPHA.length)]).join(''); while (this.store.exists(code) || this.rooms.has(code)); this.made.push({ at: now, from: cl.from });
      const c = newCampaign(code, false); c.players[0] = { name, token: tok(), hero: null, comp: null, ready: false }; const r = new Room(c, this.store, this.graceMs); this.rooms.set(code, r); r.born = now; r.from = cl.from; if (cl.room) cl.room.leave(cl); cl.own = undefined; r.enter(cl, 0); return;
    }
    if (m.t === 'join') {
      let code = String(m.code || '').toUpperCase().replace(/[^A-Z]/g, ''); if (code.length !== 5) return err('The code is 5 letters'); let r = this.get(code); if (!r) return err('That room doesn’t exist');
      const o = m.own, own = o && typeof o === 'object' && typeof o.code === 'string' && /^[A-Z]{5}$/.test(o.code) && typeof o.token === 'string' && o.token ? { code: o.code as string, token: o.token.slice(0, 64) as string } : undefined, on = r.c.to, next = on && this.get(on.code);
      // an old link to a room that both of them left for another one: whoever shows a key to either of them gets their seat there
      if (next) { const k = r.c.players.findIndex(p => p && p.token === m.token), had = k >= 0 ? next.c.players[on.flip ? 1 - k : k]?.token : own?.code === on.code && next.c.players.some(p => p?.token === own.token) ? own.token : undefined; if (!had) return err('They’ve moved to another room. Ask them for the new link'); /* without a key, not even its code */ m = { ...m, token: had, claim: undefined }; r = next; code = on.code; }
      const ps = r.c.players; let i = m.token ? ps.findIndex(p => p && p.token === m.token) : -1;
      // somebody with another name sat down here while this phone was asleep: whoever had the seat first gets it back
      if (i < 0 && m.token) { i = ps.findIndex(p => p && p.old === mark(m.token)); if (i >= 0) { const p = ps[i]!; p.old = undefined; p.token = tok(); if (name) p.name = name; } }
      const here = (p: Campaign['players'][0]) => !!p?.online && !p.dozing; // a page that nobody is looking at doesn't keep a seat from whoever is asking for it
      const seat = (k: number) => { i = k; ps[k]!.old = name && name.toLowerCase() !== ps[k]!.name.toLowerCase() ? mark(ps[k]!.token) : undefined; ps[k]!.token = tok(); if (name) ps[k]!.name = name; };
      if (i < 0 && Number.isInteger(m.claim) && ps[m.claim] && !here(ps[m.claim])) seat(m.claim);
      // the same person opening the link from another app or browser goes back to their own seat instead of taking the free one
      if (i < 0 && name) { const k = ps.findIndex(p => p && !here(p) && p.name.toLowerCase() === name.toLowerCase()); if (k >= 0) seat(k); }
      if (i < 0) { i = ps.findIndex(p => !p); if (i >= 0) { if (!name) return err('Type your name'); if (r.c.stage !== 'lobby') return err('That game already started'); ps[i] = { name, token: tok(), hero: null, comp: null, ready: false }; } }
      // maybe it is the same person and their old phone has not hung up yet: ask that phone for a sign of life, so the seat is free on the next try
      if (i < 0) for (const q of r.clients) if (name && ps[q.slot]?.name.toLowerCase() === name.toLowerCase()) { let ok = false; q.ws.once('pong', () => { ok = true; }); q.ws.ping(); setTimeout(() => { if (!ok) q.ws.terminate(); }, 2500); }
      if (i < 0) { cl.ws.send(JSON.stringify({ t: 'full', code, slots: ps.map((p, k) => ({ i: k, name: p!.name, online: here(p) })) })); return; }
      if (cl.room && cl.room !== r) cl.room.leave(cl); cl.own = own && own.code !== code ? own : undefined; r.enter(cl, i, i >= 0 && ps[i]!.token === m.token ? m.sign : undefined); this.meet(); return;
    }
    if (m.t === 'free') { const r = cl.room, k = 1 - cl.slot, p = r?.c.players[k]; if (r && r.c.stage === 'lobby' && p && !p.online) { r.c.players[k] = null; r.broadcast([{ e: 'toast', text: `${p.name}’s seat is free` }]); r.save(); } return; }
    if (m.t === 'a') { if (!cl.room || typeof m.a !== 'object' || !m.a) return err('Join a room first'); if (!cl.out || !['duel', 'posed', 'tear'].includes(m.a.a)) cl.room.here(cl); /* those are said by the phone itself, with nobody around */ const e = cl.room.s.handle(cl.slot, m.a); if (e) err(e); return; }
    if (m.t === 'leave') { cl.room?.leave(cl); cl.room = undefined; }
  }
}
declare const __BUILD__: string; // lets a page that is older than the server refresh itself
/** What is kept of a key that somebody else has replaced: enough to know it again, and no use to anybody who reads it. */
const mark = (t: string) => createHash('sha256').update(String(t)).digest('base64url').slice(0, 22);
/** The moves of a fight, to be watched on the other phone. There they go through the rules again; here nothing gets in that isn't exactly a move. */
const word = (v: unknown) => typeof v === 'string' && /^[\w:-]{1,32}$/.test(v), spot = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 100;
const place = (v: any) => !!v && typeof v === 'object' && Object.keys(v).length === 2 && spot(v.x) && spot(v.y);
/** What each move is made of: everything in the first list, and maybe what is in the second. */
const MOVES: Record<string, [string[], string[]]> = { move: [['u', 'x', 'y'], ['at']], undo: [['u'], ['at']], act: [['u', 'skill', 'x', 'y'], ['go', 'f', 'at']], item: [['u', 'uid', 'x', 'y'], ['go', 'f', 'at']], interact: [['u', 'x', 'y'], ['go', 'f', 'at']], wait: [['u', 'f'], ['at']], end: [[], ['at']], toss: [['u', 'who', 'x', 'y'], ['go', 'f', 'at']], brace: [['u'], []], snow: [[], ['u']] };
const proper = (a: any) => {
  const m = a && typeof a === 'object' && !Array.isArray(a) && word(a.a) && Object.hasOwn(MOVES, a.a) ? MOVES[a.a] : null, l = m ? Object.keys(a).filter(k => k !== 'a') : []; if (!m || !m[0].every(k => l.includes(k))) return false;
  return l.every(k => (m[0].includes(k) || m[1].includes(k)) && (k === 'go' ? place(a.go) : k === 'x' || k === 'y' || k === 'f' ? spot(a[k]) : k === 'at' ? typeof a.at === 'string' && /^[\w/]{1,40}$/.test(a.at) : word(a[k])));
};
const moves = (t: unknown) => { if (typeof t !== 'string' || t.length > 9000) return false; try { const l = JSON.parse(t); return Array.isArray(l) && l.length < 250 && l.every(proper); } catch { return false; } };
/** A day in the village begins at six in the morning, Mexico City time: the night before still counts as the same evening. */
const today = () => new Date(Date.now() - 12 * 3600e3).toISOString().slice(0, 10);
const tok = () => randomBytes(12).toString('base64url');
