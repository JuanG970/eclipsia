import * as THREE from 'three';
import { alive } from '../../shared/combat';
import story from '../../shared/content/story.json';
import { YS } from '../render/world';
import type { World } from '../render/world';
import { G, run } from './app';
import { say } from './tags';

// Snow settles on whoever is taking their time, and flies off when they move. Nobody sends anything: both phones see the same people stand still.
const STEPS = [20_000, 45_000, 80_000], since = [0, 0], was = ['', ''], told = ['', ''];
interface Cap { g: THREE.Group; id: string; n: number; k: number; on: boolean }
const caps: (Cap | null)[] = [null, null];

function heap(w: World, id: string): Cap {
  const g = new THREE.Group(), c: Cap = { g, id, n: 0, k: 0, on: true }, mat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x8899bb });
  for (const [r, y] of [[0.27, 0], [0.22, 0.13], [0.15, 0.26]]) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r), mat); m.position.y = y; g.add(m); }
  w.addDyn(g, dt => {
    const v = w.units.get(id); if (!c.on || !v || v.dead || (v.u as { down?: boolean }).down) { if (v) { const p = v.root.position; w.parts.burst(p.x, p.y + 1.45 * v.big, p.z, 10 + 10 * c.n, 0xffffff, { speed: 1.9, up: 1.8, grav: 5, life: 0.6, size: 0.09 }); } c.on = false; for (const m of g.children as THREE.Mesh[]) m.geometry.dispose(); mat.dispose(); return false; }
    c.k += (c.n - c.k) * Math.min(1, dt * 1.5); g.position.copy(v.root.position); const a = w.yaw + Math.PI / 4; g.position.x += Math.sin(a) * 0.3; g.position.z += Math.cos(a) * 0.3; g.position.y += 1.52 * v.big + 0.12; /* a little nearer than they are, or their hat would hide it */
    g.scale.setScalar(1 + 0.1 * c.k); g.children.forEach((m, i) => { const s = Math.max(0.001, Math.min(1, c.k - i)); m.scale.set(1.15 * s, (i ? 0.75 : 0.5) * s * YS, 1.15 * s); }); return true;
  });
  return c;
}

export function drift(w: World) {
  const r = run(), b = r?.battle, now = Date.now();
  for (const p of G.solo ? [0] : [0, 1]) {
    const l = b?.phase === 0 ? r!.units.filter(u => u.team === 0 && u.owner === p && alive(u)) : [], open = l.some(u => !u.acted), h = l.find(u => u.kind === 'hero');
    const sig = open && h ? `${r!.scene.id}/${b!.turn}/${l.map(u => `${u.x},${u.y},${u.f},${u.acted ? 1 : 0}`).join(';')}` : ''; if (sig !== was[p]) { was[p] = sig; since[p] = now; if (caps[p]) { caps[p]!.on = false; caps[p] = null; } }
    if (!sig) continue; const n = STEPS.filter(s => now - since[p] > s).length; if (!n) continue;
    const c = (caps[p] ??= heap(w, h!.id)); if (!c.on) { caps[p] = null; continue; } c.n = n;
    const o = r!.units.find(u => u.team === 0 && u.kind === 'hero' && u.owner !== p && alive(u)), k = `${r!.scene.id}/${b!.turn}`; if (n === STEPS.length && o && told[p] !== k) { told[p] = k; const T = story.together.drift; say(o.id, T[(b!.turn + r!.scene.map.w) % T.length].replaceAll('{who}', h!.name)); }
  }
}
