import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import { Rooms } from '../src/server/rooms';
import { COMPS, hero } from './helpers';

let http: Server, port = 0, dir = '', rooms: Rooms; const all: WebSocket[] = [];
beforeAll(async () => { dir = mkdtempSync(join(tmpdir(), 'rooms-')); rooms = new Rooms(dir, 150, 70); http = createServer(); const w = new WebSocketServer({ server: http }); w.on('connection', (s, q) => rooms.connect(s, String(q.headers['x-from'] || ''))); await new Promise<void>(r => http.listen(0, '127.0.0.1', r)); port = (http.address() as any).port; });
afterAll(() => { all.forEach(w => w.terminate()); http.close(); });
class Phone {
  got: any[] = []; ws!: WebSocket; token = ''; code = ''; you = -1; state: any; private wait: (() => void)[] = [];
  static async open(autoPong = true, from = '') { const p = new Phone(); p.ws = new WebSocket(`ws://127.0.0.1:${port}`, { autoPong, headers: from ? { 'x-from': from } : {} }); all.push(p.ws); p.ws.on('message', d => { const m = JSON.parse(String(d)); p.got.push(m); if (m.t === 'joined') { p.token = m.token; p.code = m.code; p.you = m.you; } if (m.t === 'state') p.state = m.state; p.wait.splice(0).forEach(f => f()); }); await new Promise(r => p.ws.once('open', r)); return p; }
  send(m: any) { this.ws.send(JSON.stringify(m)); } a(a: any) { this.send({ t: 'a', a }); }
  async until(f: (p: Phone) => any, ms = 3000) { const end = Date.now() + ms; while (!f(this)) { if (Date.now() > end) throw new Error('timeout, last: ' + JSON.stringify(this.got.at(-1)).slice(0, 200)); await new Promise<void>(r => { this.wait.push(r); setTimeout(r, 50); }); } return f(this); }
}
async function pair() { const a = await Phone.open(); a.send({ t: 'create', name: 'One' }); await a.until(p => p.state); const b = await Phone.open(); b.send({ t: 'join', code: a.code.toLowerCase(), name: 'Two' }); await b.until(p => p.state); return { a, b }; }
async function play() { const { a, b } = await pair(); [a, b].forEach((p, i) => { p.a({ a: 'hero', hero: hero(i ? 'arquero' : 'espadachin', 'H' + i) }); p.a({ a: 'comp', comp: COMPS[i] }); }); await new Promise(r => setTimeout(r, 40)); a.a({ a: 'ready', v: true }); b.a({ a: 'ready', v: true }); await a.until(p => p.state.stage === 'run'); await b.until(p => p.state.stage === 'run'); return { a, b }; }
/** One of the many rooms that somebody else has opened. */
const empty = (idle: boolean) => ({ clients: new Set(), idle: () => idle, dirty: false, flush() {}, close() {}, c: { stage: 'run', players: [], meta: {} } });
describe('rooms', () => {
  it('two phones share one room and see the same thing', async () => { const { a, b } = await play(); expect([a.you, b.you]).toEqual([0, 1]); a.a({ a: 'chat', text: 'hello' }); await b.until(p => p.state.chat.some((m: any) => m.text === 'hello')); expect(b.state.rev).toBe(a.state.rev); expect(JSON.stringify(b.state)).not.toContain(a.token); });
  it('a third phone is told the room is full', async () => { const { a } = await pair(), c = await Phone.open(); c.send({ t: 'join', code: a.code, name: 'Three' }); const m = await c.until(p => p.got.find(q => q.t === 'full')); expect(m.slots.length).toBe(2); expect(c.state).toBeUndefined(); });
  it('a dropped phone gets its own seat back, and nobody notices a short drop', async () => {
    const { a, b } = await play(); b.ws.terminate(); await new Promise(r => setTimeout(r, 60)); const c = await Phone.open(); c.send({ t: 'join', code: a.code, name: 'Two', token: b.token }); await c.until(p => p.state); expect(c.you).toBe(1); await new Promise(r => setTimeout(r, 200)); expect(a.state.players[1].online).toBe(true);
    c.ws.terminate(); await a.until(p => !p.state.players[1].online); const d = await Phone.open(); d.send({ t: 'join', code: a.code, token: b.token }); await d.until(p => p.state?.stage === 'run'); await a.until(p => p.state.players[1].online);
  });
  it('whoever opens the link from another app gets their own seat back, even while the old page is still there', async () => {
    const { a, b } = await pair(), room = (rooms as any).get(a.code), nods = async (i: number) => { while (!room.c.players[i].dozing) await new Promise(r => setTimeout(r, 5)); }; room.graceMs = 5000; a.send({ t: 'away' }); await nods(0); const c = await Phone.open(); c.send({ t: 'join', code: a.code, name: 'one' }); await c.until(p => p.state); expect(c.you).toBe(0); expect(room.c.players[0].dozing).toBeUndefined(); expect(b.state.players[1].name).toBe('Two');
    b.send({ t: 'away' }); await nods(1); const d = await Phone.open(); d.send({ t: 'join', code: a.code, name: 'Somebody' }); const m = await d.until(p => p.got.find(q => q.t === 'full')); expect(m.slots.map((q: any) => q.online)).toEqual([true, false]); d.send({ t: 'join', code: a.code, name: 'Somebody', claim: 1 }); await d.until(p => p.state); expect(d.you).toBe(1);
  });
  it('a line that has gone dead without hanging up is noticed at once, and forgiven when it comes back', async () => {
    const { a, b } = await play(); b.ws.terminate(); const c = await Phone.open(false); let deaf = false; c.ws.on('ping', () => { if (!deaf) c.ws.pong(); }); c.send({ t: 'join', code: a.code, token: b.token }); await c.until(p => p.state); const slow = (rooms as any).get(a.code); slow.graceMs = 5000; await new Promise(r => setTimeout(r, 300)); expect(slow.c.players[1].dozing).toBeUndefined();
    deaf = true; const t = Date.now(); while (!slow.c.players[1].dozing && Date.now() - t < 2000) await new Promise(r => setTimeout(r, 10)); expect(Date.now() - t).toBeLessThan(400); expect(slow.c.players[1].online).toBe(true); deaf = false; await new Promise(r => setTimeout(r, 200)); expect(slow.c.players[1].dozing).toBeUndefined(); expect(c.ws.readyState).toBe(1);
  });
  it('a locked phone hands over its units after a while, and gets them back when it wakes up', async () => {
    const { a, b } = await play(); b.send({ t: 'away' }); await new Promise(r => setTimeout(r, 80)); b.send({ t: 'hi' }); await new Promise(r => setTimeout(r, 400)); expect(a.state.players[1].online).toBe(true);
    b.send({ t: 'away' }); await a.until(p => !p.state.players[1].online); b.send({ t: 'hi' }); await a.until(p => p.state.players[1].online); expect(b.ws.readyState).toBe(1);
    b.send({ t: 'away' }); b.send({ t: 'hi', still: 1 }); await a.until(p => !p.state.players[1].online); // a page checking its own connection is not somebody coming back
    b.send({ t: 'hi' }); await a.until(p => p.state.players[1].online);
  });
  it('someone who lost their token can only claim an empty seat', async () => { const { a, b } = await play(), x = await Phone.open(); x.send({ t: 'join', code: a.code, name: 'Two', claim: 1 }); await x.until(p => p.got.find(q => q.t === 'full')); b.ws.terminate(); await a.until(p => !p.state.players[1].online); x.send({ t: 'join', code: a.code, name: 'Two', claim: 1 }); await x.until(p => p.state); expect(x.you).toBe(1); const old = await Phone.open(); old.send({ t: 'join', code: a.code, token: b.token }); await old.until(p => p.got.find(q => q.t === 'full')); });
  it('somebody else with the link can sit down, but whoever had the seat gets it back', async () => {
    const { a, b } = await play(); b.ws.terminate(); await a.until(p => !p.state.players[1].online); const x = await Phone.open(); x.send({ t: 'join', code: a.code, name: 'Mum', claim: 1 }); await x.until(p => p.state); expect(x.you).toBe(1); expect(JSON.stringify(a.state.players)).not.toContain('"old"');
    const c = await Phone.open(); c.send({ t: 'join', code: a.code, name: 'Two', token: b.token }); await c.until(p => p.state); expect(c.you).toBe(1); await x.until(p => p.got.find(q => q.t === 'kicked')); await a.until(p => p.state.players[1].name === 'Two');
  });
  it('a phone that has run out of battery without hanging up lets go of its seat', async () => {
    const { a, b } = await play(); b.ws.terminate(); const dead = await Phone.open(false); dead.send({ t: 'join', code: a.code, token: b.token }); await dead.until(p => p.state); (rooms as any).get(a.code).graceMs = 5000;
    const x = await Phone.open(), ask = async () => { x.got = []; x.send({ t: 'join', code: a.code }); return (await x.until(p => p.got.find(q => q.t === 'full'))).slots[1].online; }; const t = Date.now(); while (await ask()) { expect(Date.now() - t).toBeLessThan(1500); await new Promise(r => setTimeout(r, 40)); }
    x.send({ t: 'join', code: a.code, name: 'New phone', claim: 1 }); await x.until(p => p.state?.stage === 'run'); expect(x.you).toBe(1); await a.until(p => p.state.players[1].online && p.state.players[1].name === 'New phone'); expect(a.state.players[0].online).toBe(true);
  });
  it('what is left of an old key is no use to whoever reads it', async () => {
    const { a, b } = await play(); b.ws.terminate(); await a.until(p => !p.state.players[1].online); const x = await Phone.open(); x.send({ t: 'join', code: a.code, name: 'Other', claim: 1 }); await x.until(p => p.state); const old = (rooms as any).get(a.code).c.players[1].old; expect(old).toBeTruthy(); expect(old).not.toBe(b.token); expect(JSON.stringify(a.state)).not.toContain(old);
    x.ws.terminate(); await a.until(p => !p.state.players[1].online); const y = await Phone.open(); y.send({ t: 'join', code: a.code, token: old }); expect((await y.until(p => p.got.find(q => q.t === 'full' || q.t === 'joined'))).t).toBe('full'); const z = await Phone.open(); z.send({ t: 'join', code: a.code, token: b.token }); await z.until(p => p.state); expect(z.you).toBe(1);
  });
  it('a second room under the same roof is told about the first one, but never its code or its owner', async () => {
    const a = await Phone.open(true, 'home'); a.send({ t: 'create', name: 'One' }); await a.until(p => p.state); expect(rooms.near('home')).toBe(true); expect(rooms.near('elsewhere')).toBe(false); expect(rooms.near('')).toBe(false); expect(rooms.near('home', a.code)).toBe(false);
    await new Promise(r => setTimeout(r, 5)); const b = await Phone.open(true, 'home'); b.send({ t: 'create', name: 'Two' }); await b.until(p => p.state); expect(rooms.near('home', a.code)).toBe(false); expect(rooms.near('home', b.code)).toBe(true);
    b.send({ t: 'join', code: a.code, name: 'Two' }); await b.until(p => p.code === a.code); expect(rooms.near('home')).toBe(false);
  });
  it('the fight of the day is written in the book of a room by whoever has a key to it, and by nobody else', async () => {
    const { a, b } = await pair(), say = async (m: any) => { const x = await Phone.open(); x.send({ t: 'daily', code: a.code, token: b.token, ...m }); return x.until(p => p.got.find(q => q.t === 'daily')); }, first = await say({}), day = first.day; expect(first).toMatchObject({ you: 1, names: ['One', 'Two'], l: [null, null], won: [0, 0] });
    for (const m of [{ token: 'nope' }, { token: undefined }, { code: 'ZZZZZ' }, { code: '../..' }, { code: 7 }, { code: [a.code] }]) expect(await say({ day, s: { t: 1, h: 100 }, ...m })).toEqual({ t: 'daily', day }); for (const s of [{ t: -1, h: 5 }, { t: 2.5, h: 5 }, { t: 3, h: 101 }, { t: '3', h: 5 }, 'x']) expect((await say({ day, s })).l).toEqual([null, null]); expect((await say({ day: '2001-01-01', s: { t: 2, h: 5 } })).l).toEqual([null, null]);
    expect((await say({ day, s: { t: 3, h: 40 } })).l[1]).toEqual({ t: 3, h: 40, n: 1, b: 1 }); await a.until(p => p.got.some(q => q.ev?.some((e: any) => /Two did today’s fight in 3 turns/.test(e.text)))); expect((await say({ day, s: { t: 5, h: 90 } })).l[1]).toEqual({ t: 3, h: 40, n: 2, b: 1 }); for (const how of ['x'.repeat(9001), '{}', '[1]', 'no', 7, '[{"a":"end","at":"<img src=x>"}]', '[{"a":"end","at":{"x":1}}]', '[{"a":"end","__proto__":{"t":1}}]', '[{"a":"__proto__"}]', '[{"a":"wait","u":"hp","f":[[[]]]}]', '[{"a":"move","u":"hp","x":1}]', '[{"a":"chat","text":"hi"}]', '[{"a":"act","u":"hp","skill":"attack","x":1,"y":2,"go":{"x":1,"y":2,"z":3}}]']) expect((await say({ day, s: { t: 2, h: 40, how } })).l[1].how).toBeUndefined(); const how = JSON.stringify([{ a: 'move', u: 'hp', x: 1, y: 2, at: '7/1/r1/1' }, { a: 'act', u: 'hp', skill: 'attack', x: 1, y: 2, go: { x: 1, y: 3 }, at: '7/1/r1/1' }, { a: 'end', at: '7/1/r1/2' }]); expect((await say({ day, s: { t: 1, h: 40, how } })).l[1]).toEqual({ t: 1, h: 40, n: 16, b: 16, how }); expect(JSON.stringify(a.state)).not.toContain('"won":[0'); expect((await say({ token: a.token })).l[1].t).toBe(1); expect(a.state.players[1].online).toBe(true);
  });
  it('somebody who opens rooms without stopping only uses up their own turn', async () => {
    const x = await Phone.open(true, '9.9.9.9'), now = Date.now(), made = (rooms as any).made; for (let i = 0; i < 61; i++) made.push({ at: now, from: '9.9.9.9' }); x.send({ t: 'create', name: 'Curious' }); await x.until(p => p.got.find(q => q.t === 'err' && /Too many/.test(q.msg)));
    const y = await Phone.open(true, '8.8.8.8'); y.send({ t: 'create', name: 'One' }); await y.until(p => p.state); (rooms as any).made = [];
  });
  it('rooms that nobody is in make room for a new one', async () => {
    const map = rooms.rooms as Map<string, any>, { a } = await pair(); for (let i = 0; i < 1001; i++) map.set('F' + i, empty(true));
    const y = await Phone.open(); y.send({ t: 'create', name: 'One' }); await y.until(p => p.state); expect(map.has('F0')).toBe(false); expect(map.has(a.code)).toBe(true);
  });
  it('a room that leaves memory never writes over the one that takes its place', async () => {
    const { a, b } = await play(), map = rooms.rooms as Map<string, any>, code = a.code, one = map.get(code), many = () => { for (let i = 0; i < 1001; i++) map.set('F' + i, empty(false)); }, few = () => { for (let i = 0; i < 1001; i++) map.delete('F' + i); }, saved = () => JSON.parse(readFileSync(join(dir, 'campaigns', code + '.json'), 'utf8').split('\n')[1]);
    // both drop at the same time, a good while after the last save, and somebody opens a room right then
    await new Promise(r => setTimeout(r, 300)); one.touched = 0; a.ws.terminate(); b.ws.terminate(); while (one.clients.size) await new Promise(r => setTimeout(r, 5)); one.touched = 0; many(); const x = await Phone.open(); x.send({ t: 'create', name: 'X' }); await x.until(p => p.got.length); few(); expect(map.get(code)).toBe(one); // somebody may still come back
    await new Promise(r => setTimeout(r, 450)); one.touched = 0; many(); const y = await Phone.open(); y.send({ t: 'create', name: 'Y' }); await y.until(p => p.got.length); few(); expect(map.has(code)).toBe(false);
    const c = await Phone.open(); c.send({ t: 'join', code, token: a.token }); await c.until(p => p.state); c.a({ a: 'chat', text: 'back again' }); await c.until(p => p.state.chat.some((m: any) => m.text === 'back again')); expect(map.get(code)).not.toBe(one); await new Promise(r => setTimeout(r, 350)); one.save(); one.dirty = true; one.flush(); await new Promise(r => setTimeout(r, 350)); expect(saved().chat.some((m: any) => m.text === 'back again')).toBe(true);
  });
  it('a clock that is set back doesn’t leave anybody mute', async () => {
    const { a, b } = await play(), real = Date.now; try { Date.now = () => real() - 600_000; a.a({ a: 'chat', text: 'still here' }); await b.until(p => p.state.chat.some((m: any) => m.text === 'still here')); } finally { Date.now = real; }
  });
  it('asking who is there takes nobody’s seat', async () => { const { a, b } = await play(), x = await Phone.open(); for (let i = 0; i < 2; i++) x.send({ t: 'join', code: a.code }); await x.until(p => p.got.filter(q => q.t === 'full').length > 1); b.ws.terminate(); await a.until(p => !p.state.players[1].online); x.send({ t: 'join', code: a.code }); await x.until(p => p.got.some(q => q.t === 'full' && !q.slots[1].online)); expect(x.state).toBeUndefined(); });
  it('opening the game twice moves it to the newest phone', async () => { const { a, b } = await play(), c = await Phone.open(); c.send({ t: 'join', code: a.code, token: b.token }); await b.until(p => p.got.find(q => q.t === 'kicked')); await c.until(p => p.state); expect(a.state.players[1].online).toBe(true); });
  it('the same person coming back from another browser gets their own seat, not the empty one', async () => { const a = await Phone.open(); a.send({ t: 'create', name: 'One' }); await a.until(p => p.state); a.ws.terminate(); await new Promise(r => setTimeout(r, 400)); const x = await Phone.open(); x.send({ t: 'join', code: a.code, name: 'one' }); await x.until(p => p.state); expect(x.you).toBe(0); expect(x.state.players[1]).toBeNull(); });
  it('an empty seat can be given to somebody else, but only while they are away and before the run', async () => {
    const { a, b } = await pair(); a.send({ t: 'free' }); await new Promise(r => setTimeout(r, 60)); expect(a.state.players[1]).toBeTruthy(); b.ws.terminate(); await a.until(p => !p.state.players[1].online); a.send({ t: 'free' }); await a.until(p => !p.state.players[1]);
    const x = await Phone.open(); x.send({ t: 'join', code: a.code, name: 'Three' }); await x.until(p => p.state); expect(x.you).toBe(1);
  });
  it('choices wait for somebody who locked their phone for as long as it takes, unless the other one says otherwise', async () => {
    const { a, b } = await play(); b.ws.terminate(); await a.until(p => !p.state.players[1].online); expect(a.state.players[1].gone).toBeFalsy(); a.a({ a: 'abandon' }); await new Promise(r => setTimeout(r, 100)); expect(a.state.stage).toBe('run'); a.a({ a: 'abandon', v: false });
    await new Promise(r => setTimeout(r, 2200)); expect(a.state.players[1].gone).toBeFalsy(); a.a({ a: 'without' }); a.a({ a: 'abandon' }); await a.until(p => p.state.stage === 'end');
  });
  it('each phone hears what the other one has in hand, and nothing of it is saved', async () => { const { a, b } = await play(), rev = a.state.rev; b.send({ t: 'sel', u: 'u1', x: 3, y: 'no' }); const m = await a.until(p => p.got.find(q => q.t === 'sel')); expect(m).toEqual({ t: 'sel', p: 1, u: 'u1', x: 3 }); expect(b.got.some(q => q.t === 'sel')).toBe(false); expect(a.state.rev).toBe(rev); });
  describe('two people who each opened a room, and then each other’s link', () => {
    type Own = { code: string; token: string } | undefined; const nap = (ms = 60) => new Promise(r => setTimeout(r, ms)), joined = (p: Phone) => p.got.filter(q => q.t === 'joined'), key = (p: Phone): Own => ({ code: p.code, token: joined(p).at(-1).token });
    const open = async (m: any) => { const p = await Phone.open(); p.send(m); await p.until(q => q.state || q.got.length); await nap(30); return p; }, alone = (name: string) => open({ t: 'create', name }), join = (code: string, name: string, own?: Own, token?: string) => open({ t: 'join', code, name, own, token });
    const swap = async (names = ['Ana', 'Beto']) => { const [a, b] = [await alone(names[0]), await alone(names[1])], [ka, kb] = [key(a)!, key(b)!]; a.ws.terminate(); b.ws.terminate(); await nap(30); const c = await join(kb.code, names[0], ka), d = await join(ka.code, names[1], kb); await nap(); return { c, d, ka, kb }; };
    it('end up in the same one, each in a seat of their own', async () => {
      const { c, d, ka, kb } = await swap(); await c.until(p => p.state.players.every((q: any) => q?.online)); await d.until(p => p.state.players.every((q: any) => q?.online)); expect(c.code).toBe(d.code); expect([ka.code, kb.code]).toContain(c.code); expect(c.you + d.you).toBe(1);
      expect([c, d].map(p => p.state.players[p.you].name)).toEqual(['Ana', 'Beto']); c.a({ a: 'chat', text: 'there you are' }); await d.until(p => p.state.chat.some((m: any) => m.text === 'there you are')); expect(JSON.stringify([c.got, d.got].flat().filter(m => m.t === 'state'))).not.toContain(ka.token);
    });
    it('and any of the links they still have leads there, with the key to either room, with the room that is left behind closed for good', async () => {
      const { c, d, ka, kb } = await swap(), live = c.code, dead = live === ka.code ? kb : ka, owner = dead === ka ? 'Ana' : 'Beto', seat = (dead === ka ? c : d).you, other = dead === ka ? d : c, now = [key(c)!, key(d)!]; [c, d].forEach(p => p.ws.terminate()); await nap(400);
      const e = await join(dead.code, owner, undefined, dead.token); expect([e.code, e.you]).toEqual([live, seat]); /* the old key to the old room */ e.ws.terminate(); await nap(400); const f = await join(dead.code, owner, now[dead === ka ? 0 : 1]); expect([f.code, f.you]).toEqual([live, seat]); /* no key to it, but one to the new one */
      for (const [name, own, token] of [['Carla'], [owner], [owner, { code: live, token: 'guess' }], ['Carla', undefined, 'guess'], ['Carla', { code: live, token: dead.token }]] as [string, Own?, string?][]) { const g = await Phone.open(); for (const claim of [undefined, 0, 1]) g.send({ t: 'join', code: dead.code, name, own, token, claim }); await g.until(q => q.got.length > 2); expect(g.got.map(q => q.t)).toEqual(['err', 'err', 'err']); expect(JSON.stringify(g.got)).not.toMatch(new RegExp([live, 'Ana', 'Beto'].join('|'))); g.ws.terminate(); } // and without one, nobody learns where they went const h = await join(live, owner === 'Ana' ? 'Beto' : 'Ana', undefined, now[dead === ka ? 1 : 0]!.token); expect(h.you).toBe(other.you); await f.until(p => p.state.players.every((q: any) => q.online));
      rooms.flush(); const again = new Rooms(dir, 150); expect(again.store.read(dead.code)!.to).toMatchObject({ code: live }); // also after a restart
    });
    it('nobody is moved by somebody who only knows their names', async () => {
      const a = await alone('Ana'), b = await join(a.code, 'Beto'), kb = key(b)!; b.ws.terminate(); await nap(200); const x = await alone('Ana'), y = await join(x.code, 'Beto'); x.ws.terminate(); await nap(30); for (let i = 0; i < 3; i++) { a.send({ t: 'hi' }); y.send({ t: 'hi' }); await nap(20); } expect(joined(a)).toHaveLength(1); expect(joined(y)).toHaveLength(1);
      const z = await join(x.code, 'Ana', { code: a.code, token: 'guess' }), v = await join(x.code, 'Ana', { code: a.code, token: joined(y)[0].token }); a.send({ t: 'hi' }); await nap(); for (const p of [z, v]) expect(p.code === a.code).toBe(false); expect(joined(a)).toHaveLength(1);
      const w = await join(a.code, 'Beto', undefined, kb.token); expect([w.code, w.you]).toEqual([a.code, 1]); await a.until(p => p.state.players[1].online); // and whoever dropped out for a moment finds everything as it was
    });
    it('nobody is moved when only one of them can show a key, when the other one isn’t there, or once a night has begun', async () => {
      { const [a, b] = [await alone('Ana'), await alone('Beto')], ka = key(a)!, kb = key(b)!; a.ws.terminate(); b.ws.terminate(); await nap(30); const c = await join(kb.code, 'Ana', ka), d = await join(ka.code, 'Beto'); await nap(); expect([c.code, d.code]).toEqual([kb.code, ka.code]); }
      { const [a, b] = [await alone('Ana'), await alone('Beto')], ka = key(a)!, kb = key(b)!; a.ws.terminate(); b.ws.terminate(); await nap(30); const c = await join(kb.code, 'Ana', ka); c.send({ t: 'away' }); await nap(30); const d = await join(ka.code, 'Beto', kb); await nap(); expect(d.code).toBe(ka.code); c.send({ t: 'hi' }); await nap(); expect(c.code).toBe(d.code); /* until they look at it again */ }
      { const { a, b } = await play(), kb = key(b)!, x = await alone('Two'); b.ws.terminate(); x.ws.terminate(); await nap(30); const y = await join(x.code, 'One', { code: a.code, token: key(a)!.token }); a.send({ t: 'hi' }); await nap(); expect(joined(a)).toHaveLength(1); expect(y.code).toBe(x.code); expect(kb.code).toBe(a.code); }
    });
    it('odd keys are nobody’s', async () => { const a = await alone('Ana'); for (const own of [null, 5, [], {}, { code: a.code }, { code: '__proto__', token: 'x' }, { code: a.code, token: {} }, { code: a.code, token: '' }, { code: 7, token: 7 }]) { const p = await Phone.open(); p.send({ t: 'join', code: a.code, name: 'Beto', own }); await p.until(q => q.state); expect(p.code).toBe(a.code); p.ws.terminate(); await nap(30); } });
  });
  it('ignores garbage and floods', async () => { const { a, b } = await pair(); a.ws.send('{{{'); a.ws.send('null'); a.send({ t: 'a', a: null }); a.send({ t: 'a', a: { a: 'hero', hero: 'x' } }); for (let i = 0; i < 300; i++) a.a({ a: 'ping', x: i, y: 0 }); await new Promise(r => setTimeout(r, 150)); expect(b.got.filter(m => m.ev?.[0]?.e === 'ping').length).toBeLessThan(90); b.a({ a: 'chat', text: 'still here' }); await b.until(p => p.state.chat.length === 1); });
});
describe('saves on disk', () => {
  it('a restarted server brings the run back, and a damaged file falls back to the copy', async () => {
    const { a } = await play(); a.a({ a: 'chat', text: 'saved' }); await new Promise(r => setTimeout(r, 400)); a.a({ a: 'chat', text: 'newer' }); await new Promise(r => setTimeout(r, 400)); rooms.flush();
    const again = new Rooms(dir, 150), f = join(dir, 'campaigns', a.code + '.json'); expect(again.store.read(a.code)!.chat.map(c => c.text)).toEqual(['saved', 'newer']);
    const t = readFileSync(f, 'utf8'); writeFileSync(f, t.replace('newer', 'forged')); expect(again.store.read(a.code)!.chat.map(c => c.text)).toEqual(['saved']); writeFileSync(f, t.slice(0, 200)); expect(again.store.read(a.code)!.stage).toBe('run'); expect(again.store.read('ZZZZZ')).toBeNull();
  });
});
