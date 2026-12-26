import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
/** Runs a built release on a private port. `shift` moves its clock forward. */
export const serve = (dir, port, data, shift = 0) => {
  let c, at = dir; const pre = fileURLToPath(new URL('./shift.mjs', import.meta.url));
  const up = () => { c = spawn('node', ['--import', pre, 'server.js'], { cwd: at, env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), DATA_DIR: data, SHIFT: String(shift) }, stdio: ['ignore', 'ignore', 'inherit'] }); }; up();
  return { restart: async (sig, gap = 2000, to = at) => { at = to; const gone = new Promise(r => c.once('exit', r)); c.kill(sig); await gone; await new Promise(r => setTimeout(r, gap)); up(); }, stop: () => c.kill() };
};
