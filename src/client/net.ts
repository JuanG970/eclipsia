import type { Action, Ev } from '../shared/types';
import { mend } from '../shared/mend';
import { newCampaign, SAVE_VERSION, Session } from '../shared/session';
import { cfg, saveCfg, View } from './game/app';
declare const __BUILD__: string;

export interface Seat { i: number; name: string; online: boolean }
export interface Handlers { joined(code: string, you: number): void; state(ev: Ev[], s: View): void; err(m: string): void; net(k: 'on' | 'lost'): void; sel(m: { u?: string; x?: number; y?: number; w?: string }): void; full(code: string, slots: Seat[]): void; kicked(): void }
export interface Link { a(a: Action): void; close(): void; free?(): void; poke?(): void; /** tells the other phone who is in hand and what they are aiming at */ sel?(u?: string, x?: number, y?: number, w?: string): void; /** nobody has touched this phone for a while, or somebody just did */ idle?(v: boolean, /** and the sign they have left */ sign?: string): void }
/** The server was updated while this page was open: load the new one, once. The room and the seat are remembered. */
function fresh(b: string): boolean { try { if (sessionStorage.getItem('build') === b) return false; sessionStorage.setItem('build', b); } catch { return false; } location.reload(); return true; }

/** What somebody has decided or written: it's sent again if the line was dead. */
const KEPT = ['vote', 'pick', 'tear', 'chat', 'pin', 'post', 'wish'];
export const tokenOf = (code: string) => { try { return localStorage.getItem('eclipsia:' + code) || undefined; } catch { return undefined; } };
/** The last other room where this phone has had a seat, and the key to it. If somebody is waiting there, the server can bring the two together. */
const ownRoom = (code: string) => { const c = cfg.codes.find(q => q.code !== code && Date.now() - q.at < 3 * 3600_000), token = c && tokenOf(c.code); return token ? { code: c.code, token } : undefined; };
const address = () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
/** Connection to the room. Reconnects by itself and gets its seat back with a private token. */
export class Online implements Link {
  private ws: WebSocket | null = null; private code = ''; private tries = 0; private dead = false; private last = 0; private queue: string[] = []; private beat = 0; /** what has been chosen or written here, until the server has said something */ private kept: { m: string; at: number }[] = []; private mute = 0;
  constructor(private first: { t: 'create' | 'join'; name: string; code?: string; claim?: number }, private on: Handlers) {
    this.open(); addEventListener('online', this.wake); addEventListener('pageshow', this.wake); document.addEventListener('visibilitychange', this.wake);
    this.beat = window.setInterval(() => { if (!document.hidden && this.ws?.readyState === 1 && this.code && Date.now() - this.last > 12_000) this.wake(null); }, 5_000);
  }
  /** Phones freeze sockets when they lock or switch apps, and the frozen socket can still look open. On the way back it has 2 s to answer. */
  private wake = (e?: unknown) => {
    if (this.dead) return; if (document.hidden) { this.away ||= Date.now(); if (this.ws?.readyState === 1) this.ws.send('{"t":"away"}'); return; }
    if (!this.ws || this.ws.readyState > 1 || (this.away && Date.now() - this.away > 20_000)) { this.again(); return; }
    this.away = 0; const ws = this.ws, t = Date.now(); if (ws.readyState !== 1) return; try { ws.send(e === null || this.sign ? '{"t":"hi","still":1}' : '{"t":"hi"}'); } catch { this.again(); return; } setTimeout(() => { if (ws === this.ws && this.last < t) this.again(); }, 2000);
  };
  private away = 0; private quiet = false; /** the last picture after a guardian that got here */ private seen = 0;
  poke() { this.wake(); }
  private again() { this.away = 0; this.tries = 0; const old = this.ws; this.ws = null; try { old?.close(); } catch { /* already gone */ } if (this.code) this.on.net('lost'); this.open(); }
  private open() {
    if (this.dead) return; const ws = this.ws = new WebSocket(address()); this.last = Date.now(); let inside = false;
    setTimeout(() => { if (!inside && ws === this.ws && !this.dead) { this.ws = null; try { ws.close(); } catch { /* never opened */ } this.retry(); } }, 6000 + 4000 * Math.min(this.tries, 4)); // some networks accept the call and never answer, and some only need longer
    ws.onopen = () => { const f = this.first; const code = this.code || f.code; ws.send(JSON.stringify(code ? { t: 'join', code, name: f.name, token: tokenOf(code), claim: this.code ? undefined : f.claim, sign: this.sign, own: ownRoom(code) } : { t: 'create', name: f.name })); if (document.hidden || this.quiet) ws.send(JSON.stringify({ t: 'away', sign: this.sign })); };
    ws.onmessage = e => { if (ws !== this.ws) return;
      this.last = Date.now(); let m: any; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'joined') { inside = true; const asked = this.code || this.first.code || '', left = asked !== m.code ? asked : ''; /* the server has taken them to the room where the other one was waiting */ this.code = m.code; this.tries = 0; try { localStorage.setItem('eclipsia:' + m.code, m.token); } catch { /* no storage */ } cfg.codes = [{ code: m.code, at: Date.now(), who: '' }, ...cfg.codes.filter(c => c.code !== m.code && c.code !== left)].slice(0, 6); saveCfg(); if (__BUILD__ && m.b && m.b !== __BUILD__) { history.replaceState(null, '', `?room=${m.code}`); if (fresh(m.b)) { this.close(); return; } } this.on.joined(m.code, m.you); this.on.net('on'); this.queue.splice(0).forEach(q => ws.send(q)); const k = this.kept.filter(q => Date.now() - q.at < 60_000); this.kept = []; if (k.length) { this.mute = Date.now() + 4000; k.forEach(q => ws.send(q.m)); } }
      if (m.t === 'state') { if (inside) this.kept = []; const id = (m.ev as Ev[]).reduce((a, q) => (q.e === 'photo' && q.id) || a, 0); if (id && id === this.seen) m.ev = []; else if (id) this.seen = id; this.on.state(m.ev, m.state); }
      if (m.t === 'sel') this.on.sel(m);
      if (m.t === 'err') { this.kept = []; if (Date.now() < this.mute) this.mute = 0; /* the choice did get there the first time */ else this.on.err(m.msg); if (!this.code) this.close(); }
      if (m.t === 'full') { this.on.full(m.code, m.slots); this.close(); }
      if (m.t === 'kicked') { this.close(); this.on.kicked(); }
    };
    ws.onclose = () => { if (this.dead || ws !== this.ws) return; this.ws = null; this.retry(); };
    ws.onerror = () => {};
  }
  private retry() { if (!this.code && this.tries > 3) { this.close(); this.on.err('Couldn’t connect to the server'); return; } this.on.net('lost'); setTimeout(() => { if (!this.ws && !this.dead) this.open(); }, Math.min(8000, 400 * 2 ** this.tries++)); }
  /** Gives the empty seat of someone who isn't coming back to whoever opens the link next. Lobby only. */
  free() { if (this.ws?.readyState === 1) this.ws.send('{"t":"free"}'); }
  sel(u?: string, x?: number, y?: number, w?: string) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t: 'sel', u, x, y, w })); }
  idle(v: boolean, sign?: string) { this.quiet = v; this.sign = v ? sign : undefined; if (this.ws?.readyState === 1) this.ws.send(v ? JSON.stringify({ t: 'away', sign }) : '{"t":"hi"}'); }
  private sign?: string;
  /** Every action gets an answer. Without one, the line may be dead and still look open; a choice made on a dead line is sent again on the next one. */
  a(a: Action) {
    if (a.a === 'chat') a = { ...a, k: Math.random().toString(36).slice(2, 12) }; const m = JSON.stringify({ t: 'a', a }), ws = this.ws, t = Date.now(); 
    if (ws?.readyState === 1 && this.code) { if (KEPT.includes(a.a)) this.kept = [...this.kept.slice(-7), { m, at: t }]; ws.send(m); setTimeout(() => { if (ws === this.ws && this.last < t && !document.hidden && !this.dead) this.wake(null); }, 2500); } else if (a.a === 'chat') this.queue.push(m); else { if (KEPT.includes(a.a) && this.code) this.kept = [...this.kept.slice(-7), { m, at: t }]; this.on.err('Reconnecting, one moment'); }
  }
  close() { this.dead = true; clearInterval(this.beat); removeEventListener('online', this.wake); removeEventListener('pageshow', this.wake); document.removeEventListener('visibilitychange', this.wake); this.ws?.close(); }
}

/** Somebody in the same house who has opened a room and is waiting in it, or who opened theirs before this one. */
export async function nearby(mine = ''): Promise<boolean> { try { const r = await Promise.race([fetch('/api/cerca' + (mine ? '?mine=' + mine : ''), { cache: 'no-store' }), new Promise<null>(ok => setTimeout(() => ok(null), 1500))]); return !!r?.ok && !!(await r.json())?.waiting; } catch { return false; } }
/** Reads the page of the day in the book of a room, and writes in it. Nobody has to sit down for that. */
export const askDaily = (code: string, day?: string, s?: { t: number; h: number; how?: string }): Promise<any | null> => new Promise(ok => {
  let ws: WebSocket; const end = (v: any) => { clearTimeout(t); ok(v); try { ws?.close(); } catch { /* never opened */ } }, t = setTimeout(() => end(null), 5000);
  try { ws = new WebSocket(address()); ws.onopen = () => ws.send(JSON.stringify({ t: 'daily', code, token: code ? tokenOf(code) : undefined, day, s })); ws.onmessage = e => { try { const m = JSON.parse(e.data); if (m.t === 'daily') end(m); } catch { end(null); } }; ws.onerror = () => end(null); } catch { end(null); }
});
export type Moves = Action[];
/** A fight of the day that was left halfway, by a phone that closed the page or by somebody who had to go. */
const TRY = 'eclipsia:try';
export const keptTry = (day: string): Moves | null => { try { const t = JSON.parse(localStorage.getItem(TRY) || 'null'); return t?.day === day && t.l?.length ? t.l : null; } catch { return null; } };
export const dropTry = () => { try { localStorage.removeItem(TRY); } catch { /* private window */ } };
/** The fight of the day runs on this phone. What was done in it is kept, move by move: the same moves always give the same fight. */
export class Drill implements Link {
  private s!: Session; private l: Moves = []; private still = true;
  constructor(private day: string, private name: string, private on: Handlers) {
    this.deal(); let ev = this.s.ev; const l = keptTry(day); if (l && redo(this.s, l)) { this.l = l; ev = []; } else if (l) { dropTry(); this.deal(); ev = this.s.ev; }
    this.s.ev = []; this.still = false; this.on.joined('SOLO', 0); this.on.net('on'); this.on.state(ev, this.view());
  }
  private deal() { this.s = Session.daily(this.day, this.name, { emit: ev => { if (!this.still) this.on.state(JSON.parse(JSON.stringify(ev)), this.view()); }, save() {} }); }
  private view(): View { return JSON.parse(JSON.stringify(this.s.view())); }
  a(a: Action) {
    const m = JSON.parse(JSON.stringify(a)), before = this.s.c.rev, was = this.s.c.daily!.over, e = this.s.handle(0, m); if (this.s.c.rev !== before && !was && !['chat', 'ping', 'emote'].includes(m.a)) { const p = this.l.at(-1) as any; if (m.a === 'undo' && p?.a === 'move' && p.u === m.u) this.l.pop(); else this.l.push(m); try { localStorage.setItem(TRY, JSON.stringify({ day: this.day, l: this.l })); } catch { /* private window */ } }
    if (e) this.on.err(e); else if (this.s.c.rev === before) this.on.state([], this.view());
  }
  /** The moves, if they are worth showing: whoever repeats them has to end up in the same place. */
  how(): string | undefined { const t = JSON.stringify(this.l), s = Session.daily(this.day, '', { emit() {}, save() {} }); return t.length < 9000 && redo(s, this.l) && JSON.stringify(s.c.daily!.over) === JSON.stringify(this.s.c.daily!.over) ? t : undefined; }
  close() { /* everything is already kept */ }
}
const redo = (s: Session, l: Moves) => l.every(a => { const was = s.c.rev; s.handle(0, a); return s.c.rev !== was; });
/** Somebody else's fight, one move after another. Nothing that is pressed here changes it. */
export class Replay implements Link {
  private s: Session; private at = 0; private calm = 0; private timer: number;
  constructor(day: string, private name: string, private l: Moves, private on: Handlers, idle: () => boolean, private lost: () => void) {
    this.s = Session.daily(day, name, { emit: ev => this.on.state(JSON.parse(JSON.stringify(ev)), this.view()), save() {} }); const ev = this.s.ev; this.s.ev = []; this.on.joined('SOLO', 0); this.on.net('on'); this.on.state(ev, this.view());
    this.timer = window.setInterval(() => { if (document.hidden || !idle()) { this.calm = 0; return; } if (++this.calm > 3) { this.calm = 0; this.next(); } }, 200);
  }
  private next() {
    if (this.s.c.daily!.over) { clearInterval(this.timer); return; } const was = this.s.c.rev, a = this.l[this.at++]; if (a) this.s.handle(0, a); if (!a || this.s.c.rev === was) { clearInterval(this.timer); this.lost(); return; }
    while ((this.l[this.at] as any)?.a === 'brace') this.s.handle(0, this.l[this.at++]); // those happened while the enemies were moving
  }
  private view(): View { const v = JSON.parse(JSON.stringify(this.s.view())); v.daily.show = this.name; return v; }
  a() { /* only watching */ }
  close() { clearInterval(this.timer); }
}
/** Asks every few seconds who is sitting in a full room, without taking anybody's seat. `null`: there is a seat that nobody has ever used. Returns how to stop. */
export function watchSeats(code: string, on: (slots: Seat[] | null) => void): () => void {
  let ws: WebSocket | null = null;
  const ask = () => {
    if (document.hidden) return; if (ws?.readyState === 1) { ws.send(JSON.stringify({ t: 'join', code })); return; } if (ws && ws.readyState < 1) return;
    ws = new WebSocket(address()); ws.onopen = ask; ws.onmessage = e => { let m: any; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'full') on(m.slots); else if (m.t === 'err') on(null); };
  };
  const t = setInterval(ask, 3000); return () => { clearInterval(t); ws?.close(); };
}

// ───────── solo games live in this browser ─────────
const db = (): Promise<IDBDatabase> => new Promise((ok, no) => { const r = indexedDB.open('eclipsia', 1); r.onupgradeneeded = () => r.result.createObjectStore('partidas'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async <T>(m: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => { const d = await db(); return new Promise((ok, no) => { const r = f(d.transaction('partidas', m).objectStore('partidas')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); d.close(); /* once this is done */ }); };
const sum = (s: string) => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = ((a * 33) ^ c) >>> 0; b = ((b * 31) ^ c) >>> 0; } return a.toString(36) + b.toString(36); };
/** Pictures stay on the phone that took them, the newest ones only. */
export interface Photo { at: number; code: string; blob: Blob; title: string; /** which night it was taken on */ run?: number; /** a strip, much taller than wide */ long?: boolean }
const ALBUM = 'fotos', ROLL = 24;
const album = async (): Promise<Photo[]> => (await tx<Photo[]>('readonly', s => s.get(ALBUM))) || [];
export const photos = () => album().catch(() => [] as Photo[]);
/** Says whether it worked: private windows and full phones refuse. */
export const keepPhoto = async (p: Photo): Promise<boolean> => { try { const l = [...(await album()), p].slice(-ROLL); await tx('readwrite', s => s.put(l, ALBUM)); return true; } catch (e) { console.warn('could not keep the picture', e); return false; } };
interface Saved { v: number; sum: string; body: string; at: number }
export async function soloSave(): Promise<View | null> {
  for (const k of ['solo', 'solo.bak']) try { const r = await tx<Saved>('readonly', s => s.get(k)); if (r && r.v <= SAVE_VERSION && sum(r.body) === r.sum) return JSON.parse(r.body); } catch { /* try the previous copy */ }
  return null;
}
export const soloDrop = async () => { await tx('readwrite', s => s.delete('solo')); await tx('readwrite', s => s.delete('solo.bak')); };
export class Local implements Link {
  private s: Session; private timer = 0; private prev: Saved | null = null;
  constructor(c: View | null, name: string, private on: Handlers) {
    const camp = c || newCampaign('SOLO', true); mend(camp); camp.players[0] = { ...(camp.players[0] || { token: '', hero: null, comp: null, ready: false }), name, online: true };
    this.s = new Session(camp, { emit: ev => this.on.state(JSON.parse(JSON.stringify(ev)), this.view()), save: () => { clearTimeout(this.timer); this.timer = window.setTimeout(() => this.save(), 200); } });
    this.s.resume(); this.s.ev = []; this.on.joined('SOLO', 0); this.on.net('on'); this.on.state([], this.view()); this.save(); addEventListener('pagehide', this.flush);
  }
  private view(): View { return JSON.parse(JSON.stringify(this.s.view())); }
  private flush = () => { void this.save(); };
  private async save() { const body = JSON.stringify(this.s.c), r: Saved = { v: SAVE_VERSION, sum: sum(body), body, at: Date.now() }; try { if (this.prev) { const p = this.prev; await tx('readwrite', s => s.put(p, 'solo.bak')); } await tx('readwrite', s => s.put(r, 'solo')); this.prev = r; } catch (e) { console.warn('could not save', e); } }
  a(a: Action) { const before = this.s.c.rev, e = this.s.handle(0, JSON.parse(JSON.stringify(a))); if (e) this.on.err(e); else if (this.s.c.rev === before) this.on.state([], this.view()); }
  close() { void this.save(); removeEventListener('pagehide', this.flush); }
}
export const inviteUrl = (code: string) => `${location.origin}${location.pathname}?room=${code}`;
