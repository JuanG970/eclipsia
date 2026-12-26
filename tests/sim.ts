import { fork } from 'node:child_process';
import { playRun, type BotResult } from './bot';
const n = +(process.argv[2] || 60), diff = +(process.argv[3] || 1), solo = process.argv[4] === 'solo'; const t = Date.now();
const W = 4, me = process.env.SIM_W;
if (me !== undefined) { const out: BotResult[] = []; for (let i = +me; i < n; i += W) out.push(playRun(1000 + i * 17, { diff, solo, first: process.argv[4] === 'first', none: +(/^none(\d)$/.exec(process.argv[4] || '')?.[1] || 0), vows: (process.argv[5] || '').split(',').filter(Boolean) })); process.send!(out, () => process.exit(0)); await new Promise(() => {}); }
const rs = (await Promise.all(Array.from({ length: W }, (_, w) => new Promise<BotResult[]>(res => { fork(process.argv[1], process.argv.slice(2), { env: { ...process.env, SIM_W: String(w) }, execArgv: process.execArgv }).on('message', m => res(m as BotResult[])); })))).flat();
const errs: Record<string, number> = {}; rs.forEach(r => r.errors.forEach(e => (errs[e] = (errs[e] || 0) + 1)));
console.log(`runs ${n} diff ${diff} wins ${rs.filter(r => r.win).length}  died in area:`, [0, 1, 2].map(a => rs.filter(r => !r.win && r.area === a).length), 'ms/run', Math.round((Date.now() - t) / n), 'ecos', Math.round(rs.reduce((s, r) => s + r.ecos, 0) / n));
console.log('errors', errs); const lost: Record<string, number> = {}; rs.filter(r => !r.win).forEach(r => { const b = r.battles[r.battles.length - 1], k = `${b.area} ${b.kind}`; lost[k] = (lost[k] || 0) + 1; }); console.log("lost to", JSON.stringify(Object.fromEntries(Object.entries(lost).sort())));
const all = rs.flatMap(r => r.battles); const g: Record<string, any[]> = {}; all.forEach(b => (g[`${b.area} ${b.kind} ${b.obj}`] ??= []).push(b));
for (const k of Object.keys(g).sort()) { const l = g[k], av = (f: string) => (l.reduce((s, b) => s + b[f], 0) / l.length).toFixed(1); console.log(k.padEnd(22), 'n', l.length, 'turns', av('turns'), 'acts', av('acts'), 'downs', av('downs'), 'hp%', av('hp')); }
