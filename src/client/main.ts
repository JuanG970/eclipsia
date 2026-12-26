import '@fontsource/jacquard-24/latin-400.css'; import '@fontsource/jersey-15/latin-400.css'; import '@fontsource/alegreya-sans/latin-400.css'; import '@fontsource/alegreya-sans/latin-700.css';
import './style.css';
import type { Ev } from '../shared/types';
import { music, sfx, unlockAudio } from './audio';
import { applyCrt, applyView, cfg, G, online, present, run, saveCfg, View } from './game/app';
import { tick } from './game/anim';
import { drift } from './game/drift';
import { B } from './game/battle';
import { Director } from './game/director';
import { X } from './game/explore';
import { bindInput, keys } from './game/input';
import { clearTags, updateTags } from './game/tags';
import { Drill, Handlers, Link, Local, Online, Replay, soloSave } from './net';
import { World } from './render/world';
import { refugeScene } from '../shared/mapgen';
import { fishing, fishingOpen, fishTick } from './ui/fish';
import { treatNow, treatOpen, treatTick } from './ui/treat';
import { close as closeDuel, duelTick } from './ui/duel';
import { market, other, who } from './ui/bits';
import { dailyOver, watching } from './ui/daily';
import { makeWish, namingTick } from './ui/naming';
import { five, fiveUp } from './ui/five';
import { pressing } from '../shared/content/hot';
import story from '../shared/content/story.json';
import { act, bossBar, drawHud, edges, facePad, lifeBars, showAim } from './ui/hud';
import { bindActs, chat, recall, defaultQuality, hearthUpd, eventPrompt, picks, redrawAll, shop, watchChat, watchQuit } from './ui/panels';
import { cine, closeCine, cineOpen, hushToasts, splat, toast } from './ui/show';
import { dawn, dusk } from './ui/dawn';
import { ending, Go, lobby, resetLobby, seats, title } from './ui/title';
import { closeAll, wins, winOpen } from './ui/dom';
import { hints } from './ui/hints';
import { rails } from './ui/rails';

const $i = (id: string) => document.getElementById(id)!, w = (G.world = new World($i('mundo'))), D = new Director(); let link: Link | null = null, stage = '';
w.autoQuality = cfg.quality < 0; w.setQuality(cfg.quality < 0 ? defaultQuality() : cfg.quality); w.tilt = cfg.tilt; applyCrt(); applyView(true); rails();
const pans = bindInput(w, () => cineOpen() || winOpen() || !run()); let spin = 0;
w.onFrame = dt => { w.fight = !!run()?.battle; tick(dt); X.frame(dt); updateTags(dt); drift(w); bossBar(); lifeBars(); facePad(); fishTick(); treatTick(); edges(); pans(dt); w.lazy = document.body.classList.contains('hogar') || (!D.busy && Date.now() - G.touched > 30_000) || (wins.length > 0 && !treatOpen() && !fishingOpen()); /* nobody is looking that closely */ if (!run() || document.body.classList.contains('hogar')) { spin += dt; w.yaw = w.yawT = (run() ? w.yawT : 0) + (run() ? 0 : Math.sin(spin * 0.05) * 0.35); } };

/** Behind the menus there is a quiet view of the village. */
function backdrop() { const sc = refugeScene(0); clearTags(); w.setRoom(sc as any); w.zoom = w.zoomT = w.fitZoom() * 0.92; w.yawT = w.yaw = 0; music('nieve'); }
let quitting = false, /** they have been away for so long that they may have forgotten where they were */ recap = false; const LONG = 30 * 60_000;
const hs: Handlers = {
  joined(code, you) { const back = !!G.s && G.code === code && G.you === you; looks = ''; /* they may still think that this phone is in the middle of something */ if (back) D.back(); G.code = code; G.you = w.me = you; G.net = 'on'; if (!back) stage = ''; recap = cfg.last?.code === code && Date.now() - cfg.last.at > LONG; pendKey = ''; if (!G.solo) history.replaceState(history.state, '', `?room=${code}`); document.body.classList.toggle('solo', G.solo); },
  state(ev, s) { G.net = 'on'; $i('red').hidden = true; const mate = s.players[1 - G.you]?.name, c = cfg.codes.find(q => q.code === G.code); if (c && mate && c.who !== mate) { c.who = mate; saveCfg(); } if (cfg.last?.code !== G.code || Date.now() - cfg.last.at > 60_000) { cfg.last = { code: G.code, at: Date.now() }; saveCfg(); } D.push(ev as Ev[], s); },
  err(m) { G.waiting = 0; if (m === 'Not during a fight' && run()?.battle?.turn === 1) return; /* one tap too many on the way in */ if (!G.s) { goHome(); } if ((m === 'No target' || m === 'They can’t get there') && run()?.battle && !G.solo && present(other())) { toast(`${who(other())} got there first`, 'aim'); sfx('fallo'); B.draw(); return; } toast(m, undefined, 'malo'); sfx('fallo'); B.draw(); },
  net(k) { G.net = k; const red = $i('red'); if (k !== 'on' && red.hidden) red.textContent = story.lostLine[Math.floor(Math.random() * story.lostLine.length)]; red.hidden = k === 'on'; if (k === 'lost') { G.waiting = 0; } },
  sel(m) { const was = G.mate?.w; G.mate = { ...m, at: Date.now() }; B.mate(); if (G.s?.stage === 'run' && (run()?.battle ? !B.todo().length : was !== m.w && run()?.prompt)) drawHud(); },
  full(code, slots) { goHome(); seats(code, slots, go); }, kicked() { goHome(); toast('You opened the game somewhere else'); },
};
function start(l: () => Link, solo: boolean) { watching(); link?.close(); link = null; D.reset(); resetLobby(); G.s = null; G.solo = solo; G.waiting = 0; unlockAudio(); link = l(); G.send = a => link?.a(a); G.free = () => link?.free?.(); G.mate = null; G.sel = (u, x, y, w) => link?.sel?.(u, x, y, w); G.poke = () => link?.poke?.(); }
const go: Go = {
  create: name => start(() => new Online({ t: 'create', name }, hs), false), join: (code, name, claim) => start(() => new Online({ t: 'join', code, name, claim }, hs), false),
  solo: (name, fresh) => { void (fresh ? Promise.resolve(null) : soloSave()).then(c => start(() => new Local(c, name, hs), true)); }, out: () => goHome(),
  daily: day => start(() => new Drill(day, cfg.name, hs), true),
  watch: (day, name, l) => { start(() => new Replay(day, name, l, hs, () => !D.busy && !D.block, () => { goHome(); toast(story.together.daily.old, 'clock'); }), true); watching(name, goHome); },
};
function goHome() { quitting = true; if (G.sign) G.unhang?.(); G.sign = ''; quiet = false; dusk(); link?.close(); link = null; G.send = () => {}; D.reset(); closeCine(); closeAll(); G.s = null; G.solo = false; stage = ''; hushToasts(); watching(); $i('hud').hidden = true; $i('final').hidden = true; $i('red').hidden = true; history.replaceState(null, '', location.pathname); backdrop(); void title(go); quitting = false; }

const told = () => { try { return localStorage.getItem('eclipsia_told'); } catch { return G.code || 'solo'; } };
let pendKey = '', asked = '', wake: any = null;
/** Everything that depends on the state currently on screen. */
function refresh() {
  const s = G.s; if (!s || quitting) return; const settled = !D.block && !cineOpen();
  if (s.stage !== stage) { stage = s.stage; closeAll(); closeDuel(); if (stage !== 'end') dusk(); if (stage === 'run') { $i('sala').hidden = $i('portada').hidden = $i('final').hidden = true; } else if (stage === 'lobby') { $i('final').hidden = true; backdrop(); } }
  if (s.stage === 'lobby') { lobby(go); redrawAll(); $i('hud').hidden = true; return; } if (s.stage === 'end') { if (!cfg.ended) { cfg.ended = true; saveCfg(); } $i('hud').hidden = $i('portada').hidden = true; B.settle(false); if (dawn(refresh)) return; ending(go); redrawAll(); music(s.end!.win ? 'victoria' : 'derrota'); return; }
  { const q = s.run?.prompt; if (q && (q.kind === 'travel' || q.kind === 'depart') && !q.votes[G.you] && asked !== q.id && !document.body.classList.contains('hogar')) { asked = q.id; if (wins.length || fishingOpen() || treatOpen()) toast(`${who(q.by ?? 1 - G.you)} wants to go on`, 'boots'); sfx('ping'); } }
  B.settle(settled); drawHud(); redrawAll(); watchChat(); hearthUpd?.(); if (settled) watchQuit(); if (!settled || D.busy) return;
  if (s.daily?.over) { dailyOver(go, (link as Drill | null)?.how?.()); return; } if (s.daily?.show) return;
  const r = s.run!; if (recap) { recap = false; if (r.stats.rooms) { recall(refresh); return; } } if (winOpen('donde')) return; duelTick(); if (r.prompt && !r.prompt.duel && r.prompt.kind !== 'travel' && r.prompt.kind !== 'depart' && !winOpen('suceso')) eventPrompt();
  if (r.n === 1 && !r.area && r.place === 'refuge' && r.pending.some(p => p.kind === 'relic' && (p.player === G.you || G.solo)) && told() !== (G.code || 'solo')) { try { localStorage.setItem('eclipsia_told', G.code || 'solo'); } catch { return; } void cine(story.intro).then(refresh); return; } // the phone was reloaded in the middle of the beginning
  if (D.told) { D.told = false; pendKey = ''; }
  const mine = r.pending.filter(p => p.player === G.you || G.solo || !present(p.player)), pk = mine.filter(p => p.kind !== 'dare').map(p => p.id).join(); if (pk && pk !== pendKey && !r.battle && !r.prompt && !wins.length && !fiveUp()) { pendKey = pk; picks(false); } if (!pk) pendKey = '';
  if (X.after && !winOpen('eleccion')) { if (Date.now() - X.since > 60_000 || mine.length || r.prompt || r.battle) X.after = ''; else if (!r.pending.length) { const to = X.after; X.after = ''; X.exit(to); } }
  namingTick(); hints();
}
five.over = () => { if (G.s?.stage === 'run') refresh(); }; B.onChange = () => { if (G.s?.stage === 'run') { drawHud(); showAim(); } }; D.onState = refresh; G.busy = () => D.busy; X.onOpen = k => { if (k === 'hearth') act.hearth(); else if (k === 'fish') fishing(); else if (k === 'dare') picks(); else if (k === 'wish') makeWish(); else if (market()) shop(k === 'smith' ? 'smith' : 'shop'); };
bindActs(() => goHome()); Object.assign(keys, { menu: () => act.menu(), chat: () => { if (!G.solo) chat(); }, bag: () => B.setMode('bolsa'), danger: () => { B.danger = !B.danger; B.draw(); }, end: () => (document.querySelector('[data-k="fin"]') as HTMLElement | null)?.click(), sheet: () => act.sheet(), map: () => act.map(), journal: () => act.map(), help: () => act.help() });
/** Keeps the phone awake by the fire, and anywhere else until nobody has touched it for a while. */
let since = Date.now(), quiet = false; const awakeNow = () => { G.touched = Date.now(); if (quiet) { quiet = false; if (G.sign) G.unhang?.(); G.sign = ''; link?.idle?.(false); } }; G.hang = k => { quiet = true; G.sign = k; link?.idle?.(true, k); }; for (const e of ['pointerdown', 'keydown']) document.addEventListener(e, awakeNow, { passive: true, capture: true });
/** Is the other one waiting for something that only this phone can do? */
const owed = () => { const s = G.s, r = run(); if (!s || !r || G.solo || !online(1 - G.you)) return false; const b = r.battle; if (b) return b.phase === 0 && !D.busy && (pressing(r)?.owner === G.you || r.units.some(u => u.team === 0 && u.owner === G.you && !u.down && !u.acted)); return r.prompt ? !r.prompt.duel && !r.prompt.votes[G.you] : r.pending.some(p => p.due && p.player === G.you); };
/** A phone left on the table with its screen on counts as one that has been put away, so the other one is never stuck waiting for it. */
let nudged = ''; // with the sound off nothing else says that the turn is waiting for them
const nudge = () => { const r = run(), b = r?.battle; if (!r || !b || quiet || document.hidden || Date.now() - G.touched < 5000 || !owed()) return; const l = r.units.filter(u => u.team === 0 && u.owner === 1 - G.you && !u.down), k = [r.n, r.room, b.turn].join(); if (!l.length || l.some(u => !u.acted) || nudged === k) return; nudged = k; toast(`${who(1 - G.you)} is done. Over to you`, 'wait'); };
setInterval(() => { nudge(); if (!owed()) since = Date.now(); else if (!quiet && !document.hidden && Date.now() - Math.max(since, G.touched) > (run()?.battle ? 80_000 : 150_000)) { quiet = true; link?.idle?.(true); } }, 5000);
let asking = false; /** Safari only says yes right after a touch, so a tap asks too, and only then does a no mean anything. */
async function awake(tap = false) { if (asking) return; asking = true; const r = run(), want = !!r && !document.hidden && ((document.body.classList.contains('hogar') && !G.sign /* a sign does its job with the screen off too */) || Date.now() - G.touched < 240_000); try { if (want && !wake) { wake = await (navigator as any).wakeLock?.request('screen'); wake?.addEventListener('release', () => { wake = null; }); } else if (!want && wake) { await wake.release(); wake = null; } } catch { /* not allowed in low power mode */ if (tap && want && r!.stats.rooms > 1 && !cfg.seen.sueno) { cfg.seen.sueno = 1; saveCfg(); toast('Your phone is saving battery and may lock its screen. Everything is saved', 'moon'); } } finally { asking = false; } }
for (const k of ['touchend', 'click']) addEventListener(k, () => { if (!wake) void awake(k === 'click' /* the end of a swipe isn’t a tap, and Safari may well refuse it */); });
/** The other one can see that you have your head in a bag, a shop or a map. */
const LOOKS: Record<string, string> = { ficha: 'bag', eleccion: 'star', ajena: 'star', tienda: 'coin', mapa: 'map', chat: 'chat', nombre: 'book', grito: 'shout' }; let looks: string | undefined;
setInterval(() => { const t = !G.solo && treatNow(); if (t) { looks = 'treat'; G.sel(undefined, t.x, t.y, 'treat'); return; } const k = run() && !run()!.battle ? (cineOpen() ? 'hymn' : wins.map(q => LOOKS[q.id]).find(Boolean)) : undefined; if (k !== looks) { looks = k; if (!run()?.battle) G.sel(undefined, undefined, undefined, k); } }, 500);
setInterval(() => void awake(), 5000); document.addEventListener('visibilitychange', () => { if (!document.hidden && !G.sign) awakeNow(); /* somebody has picked it up again, unless there is a sign that says otherwise */ unlockAudio(); void awake(); });
w.renderer.domElement.addEventListener('webglcontextlost', e => {
  e.preventDefault(); w.paused = true;
  // Some phones never give the graphics back: after a few visible seconds, a reload does (everything is saved)
  let n = 0; const t = setInterval(() => { if (!w.paused) clearInterval(t); else if (!document.hidden && ++n > 5) location.reload(); }, 1000);
});
w.renderer.domElement.addEventListener('webglcontextrestored', () => { w.paused = false; w.setQuality(w.quality); });
// turning the phone changes which part of the screen is free
// tips sit right above whatever is at the bottom
new ResizeObserver(() => { const R = $i('jefe').getBoundingClientRect(); document.body.style.setProperty('--je', Math.round(R.bottom) + 'px'); }).observe($i('jefe'));
new ResizeObserver(e => document.body.style.setProperty('--ab', Math.round(e[0].contentRect.height) + 'px')).observe($i('abajo'));
let turned = 0; addEventListener('resize', () => { clearTimeout(turned); turned = window.setTimeout(() => { const r = run(); if (r?.battle && !(document.activeElement instanceof HTMLInputElement)) { w.byHand = false; w.fit(r.units.filter(u => !u.down)); } }, 220); });
// iOS can leave the page pushed up after the keyboard closes, and every tap lands off
document.addEventListener('focusout', () => { for (const ms of [60, 350]) /* it may still be closing */ setTimeout(() => { if (!(document.activeElement instanceof HTMLInputElement)) scrollTo(0, 0); }, ms); });
// on an iPhone, an icon on the home screen should open this very room, not the manifest's start page
if (/iPhone|iPad|iPod/.test(navigator.userAgent)) document.querySelector('link[rel=manifest]')?.remove();
// Android's back button (or a swipe from the edge) closes whatever is open, and only leaves the game the second time.
// The extra step in the history is added with a tap, because browsers skip the ones that a page adds by itself.
const stepIn = () => { if (G.s && !history.state?.in) history.pushState({ in: 1 }, ''); };
document.addEventListener('click', stepIn, { passive: true });
addEventListener('popstate', () => {
  if (G.s) history.replaceState(history.state, '', G.solo ? location.pathname : `?room=${G.code}`); // a step back may have landed on the address of another room
  if (!G.s) { if (!link) history.replaceState(null, '', location.pathname); return; } const top = wins.at(-1);
  if (G.sign) { awakeNow(); stepIn(); } else if (top?.el.querySelector('.cerrar')) { top.close(); stepIn(); } else if (run()?.battle && G.net === 'on' && B.cancel()) stepIn(); else toast('Press back again to leave. Everything is saved', 'undo');
});
const code = (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z]/g, '');
Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 4000))]).then(() => { $i('carga').classList.add('fuera'); setTimeout(() => $i('carga').remove(), 700); });
backdrop(); const known = code.length === 5 && cfg.codes.find(c => c.code === code); if (known && cfg.name) go.join(code, cfg.name); else void title(go, code.length === 5 ? code : '');
if (import.meta.env.DEV) Object.assign(window as any, { G, B, D, X, w, go, act, splat, link: () => link, loadRun: (c: View) => start(() => new Local(c, c.players[0]!.name, hs), true) });
export type { View };
