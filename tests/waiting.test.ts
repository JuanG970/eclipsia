import { afterEach, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import { Rooms } from '../src/server/rooms';
import type { Session } from '../src/shared/session';
import { COMPS, hero } from './helpers';

/** What happens to somebody who is waiting for the other player, through everything a phone can do in the meantime. */
const GRACE = 120, nap = (ms: number) => new Promise(r => setTimeout(r, ms));
class Phone {
  state: any; token = ''; code = ''; got: any[] = [];
  private constructor(public ws: WebSocket) { ws.on('message', d => { const m = JSON.parse(String(d)); this.got.push(m); if (m.t === 'joined') { this.token = m.token; this.code = m.code; } if (m.t === 'state') this.state = m.state; }); }
  static async open(port: number) { const w = new WebSocket(`ws://127.0.0.1:${port}`), p = new Phone(w); await new Promise(r => w.once('open', r)); return p; }
  send(m: unknown) { this.ws.send(JSON.stringify(m)); } a(a: unknown) { this.send({ t: 'a', a }); }
  async until(f: (s: any) => unknown, ms = 3000) { const end = Date.now() + ms; while (!this.state || !f(this.state)) { if (Date.now() > end) throw new Error('timeout'); await nap(10); } }
}
/** A server that can be switched off and on again over the same saved rooms. */
class House {
  dir = mkdtempSync(join(tmpdir(), 'waiting-')); rooms!: Rooms; port = 0; private http!: Server;
  async up() { this.rooms = new Rooms(this.dir, GRACE); this.http = createServer(); new WebSocketServer({ server: this.http }).on('connection', s => this.rooms.connect(s)); await new Promise<void>(r => this.http.listen(0, '127.0.0.1', r)); this.port = (this.http.address() as { port: number }).port; }
  async down(phones: Phone[]) { this.rooms.flush(); phones.forEach(p => p.ws.terminate()); this.http.closeAllConnections(); await new Promise(r => this.http.close(r)); }
  back(code: string, token: string) { return Phone.open(this.port).then(async p => { p.send({ t: 'join', code, token }); await p.until(s => s.stage); return p; }); }
  room(code: string) { return this.rooms.rooms.get(code)!; }
}
let H: House, open: Phone[] = [];
afterEach(async () => { await H.down(open); open = []; });
/** Two phones in front of the same question; the first one has already answered it. */
async function asked(kind: 'event' | 'depart' | 'choice' = 'event') {
  H = new House(); await H.up(); const a = await Phone.open(H.port); a.send({ t: 'create', name: 'One' }); await a.until(s => s); const b = await Phone.open(H.port); b.send({ t: 'join', code: a.code, name: 'Two' }); await b.until(s => s); open = [a, b];
  [a, b].forEach((p, i) => { p.a({ a: 'hero', hero: hero(i ? 'arquero' : 'espadachin', 'H' + i) }); p.a({ a: 'comp', comp: COMPS[i] }); }); await nap(40); a.a({ a: 'ready', v: true }); b.a({ a: 'ready', v: true }); await a.until(s => s.stage === 'run');
  const s: Session = H.room(a.code).s;
  if (kind === 'event') { s.run.pending = []; s.startArea(); s.run.pending = []; s.run.prompt = null; s.enterRoom(s.run.floor!.rooms.find(q => q.kind === 'event')!.id, null); const q = s.run.prompt! as { id: string; options: { id: string; locked?: string }[] }; a.a({ a: 'vote', id: q.id, opt: q.options.find(o => !o.locked)!.id }); await a.until(z => z.run.prompt?.votes[0]); }
  if (kind === 'depart') { s.run.pending = []; a.a({ a: 'exit', to: 'depart' }); await a.until(z => z.run.prompt?.kind === 'depart'); }
  return { a, b, code: a.code };
}
const session = (code: string) => H.room(code).s, away = (s: any, p = 1) => !s.players[p].online;

describe('waiting for the other player', () => {
  it('the question is still there for somebody who leaves and comes back, and only then is it settled', async () => {
    for (const kind of ['event', 'depart'] as const) {
      const { a, b, code } = await asked(kind), id = a.state.run.prompt.id; b.ws.terminate(); await a.until(away); await nap(GRACE * 3); expect(a.state.run.prompt.id).toBe(id); expect(a.state.run.prompt.votes[0]).toBeTruthy();
      const c = await H.back(code, b.token); open.push(c); await a.until(s => s.players[1].online); expect(c.state.run.prompt.id).toBe(id); expect(c.state.players[1].gone).toBeFalsy();
      a.a({ a: 'without' }); await nap(60); expect(a.state.run.prompt?.id).toBe(id); // too late: they're here
      const q = session(code).run.prompt!; c.a({ a: 'vote', id, opt: q.votes[0]! }); await a.until(s => s.run.prompt?.id !== id); if (kind === 'event') { await H.down(open); open = []; }
    }
  });
  it('a phone that locks for a few seconds loses nothing, and nobody is offered to go on', async () => {
    const { a, b, code } = await asked(), id = a.state.run.prompt.id; for (let i = 0; i < 3; i++) { b.send({ t: 'away' }); await nap(GRACE); b.send({ t: 'hi' }); await nap(30); } await nap(GRACE * 3); expect(a.got.some(m => m.t === 'state' && m.state.players[1]?.online === false && m.state.stage === 'run')).toBe(false);
    b.send({ t: 'away' }); await a.until(away); b.send({ t: 'hi' }); await a.until(s => s.players[1].online); expect(b.state.run.prompt.id).toBe(id); expect(session(code).run.prompt!.votes[1]).toBeNull();
  });
  it('going on without them settles it at once, and they find the choice made when they return', async () => {
    const { a, b, code } = await asked(), id = a.state.run.prompt.id; b.ws.terminate(); await a.until(away); a.a({ a: 'without' }); await a.until(s => s.run.prompt?.id !== id); expect(a.state.players[1].gone).toBe(true);
    const c = await H.back(code, b.token); open.push(c); await a.until(s => s.players[1].online && !s.players[1].gone); expect(c.state.run.prompt?.id).not.toBe(id); c.a({ a: 'vote', id, opt: 'x' }); await nap(50); expect(c.got.at(-1).t === 'err' || c.state.stage === 'run').toBe(true);
  });
  it('nothing is decided while both of them are away, whoever left first', async () => {
    for (const first of [0, 1]) {
      const { a, b, code } = await asked(), id = a.state.run.prompt.id, two = [a, b]; two[first].ws.terminate(); await nap(GRACE + 60); two[1 - first].ws.terminate(); await nap(GRACE * 3); const s = session(code); expect(s.c.players.map(p => p!.online)).toEqual([false, false]); expect(s.run.prompt!.id).toBe(id);
      const [c, d] = [await H.back(code, a.token), await H.back(code, b.token)]; open.push(c, d); await c.until(z => z.players.every((p: any) => p.online && !p.gone)); expect(c.state.run.prompt.id).toBe(id); const o = s.run.prompt!.options.find(z => !z.locked)!.id; c.a({ a: 'vote', id, opt: o }); d.a({ a: 'vote', id, opt: o }); await d.until(z => z.run.prompt?.id !== id); await H.down(open); open = []; if (!first) continue; await H.up();
    }
  });
  it('one goes on without the other and then leaves too: the next question waits for both', async () => {
    const { a, b, code } = await asked('depart'); b.ws.terminate(); await a.until(away); a.a({ a: 'without' }); await a.until(s => s.run.prompt?.kind === 'event' || s.run.place === 'dungeon'); const s = session(code), q = s.run.prompt; a.ws.terminate(); await nap(GRACE * 3); expect(s.run.prompt?.id).toBe(q?.id);
    const d = await H.back(code, b.token); open.push(d); await d.until(z => z.players[1].online && !z.players[1].gone); expect(d.state.run.prompt?.id).toBe(q?.id);
  });
  it('a restart in the middle of the wait keeps the question, the vote and the way out', async () => {
    const { a, b, code } = await asked(), id = a.state.run.prompt.id, opt = session(code).run.prompt!.votes[0]; b.ws.terminate(); await a.until(away); await H.down([a]); await H.up();
    const c = await H.back(code, a.token); open = [c]; await c.until(away); expect(c.state.run.prompt.id).toBe(id); expect(session(code).run.prompt!.votes).toEqual([opt, null]); expect(c.state.players[1].gone).toBeFalsy(); // it still waits for them
    c.a({ a: 'without' }); await c.until(s => s.run.prompt?.id !== id); const d = await H.back(code, b.token); open.push(d); await c.until(s => s.players[1].online); expect(d.state.stage).toBe('run');
  });
  it('a restart with both of them connected lets both back in to answer', async () => {
    const { a, b, code } = await asked(), id = a.state.run.prompt.id; await H.down([a, b]); await H.up(); const [c, d] = await Promise.all([H.back(code, a.token), H.back(code, b.token)]); open = [c, d]; await c.until(s => s.players.every((p: any) => p.online)); const opt = session(code).run.prompt!.votes[0]!; expect(opt).toBeTruthy(); d.a({ a: 'vote', id, opt }); await c.until(s => s.run.prompt?.id !== id);
  });
  it('choices made one by one wait too, and leave them to whoever stays if they say so', async () => {
    const { a, b, code } = await asked('choice'), s = session(code), his = () => s.run.pending.filter(q => q.player === 1); expect(his().length).toBeGreaterThan(0); b.ws.terminate(); await a.until(away); const q = his()[0]; a.a({ a: 'pick', id: q.id, opt: q.options[0].id }); await nap(60); expect(his().some(z => z.id === q.id)).toBe(true); expect(a.got.at(-1).t).toBe('err');
    a.a({ a: 'without' }); await a.until(z => z.players[1].gone); a.a({ a: 'pick', id: q.id, opt: q.options[0].id }); await a.until(z => !z.run.pending.some((k: any) => k.id === q.id));
  });
});
