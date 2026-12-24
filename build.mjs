// Usage: node build.mjs <teaser|full> [unlock ISO, only for local test builds]
import { build } from 'esbuild'; import { cpSync, rmSync, mkdirSync, writeFileSync, readdirSync, readFileSync } from 'node:fs'; import { brotliCompressSync } from 'node:zlib'; import { execSync } from 'node:child_process';
/** Ready-made Brotli copies, so a phone on mobile data downloads about a quarter. */
function squeeze(dir) { for (const e of readdirSync(dir, { recursive: true })) { const f = dir + '/' + e; if (!/\.(js|css|svg|json|html|webmanifest)$/.test(f)) continue; const b = readFileSync(f), z = brotliCompressSync(b); if (z.length < b.length * 0.9) writeFileSync(f + '.br', z); } }
const mode = process.argv[2] || 'full', test = process.argv[3], out = test ? 'dist-test' : mode === 'teaser' ? 'dist-teaser' : 'dist';
const stamp = (process.env.BUILD = Date.now().toString(36));
const unlock = Date.parse(test || '2026-12-26T01:00:00Z');
rmSync(out, { recursive: true, force: true }); mkdirSync(out);
await build({ entryPoints: ['src/server/index.ts'], bundle: true, platform: 'node', format: 'esm', target: 'node22', outfile: out + '/server.js', define: { __UNLOCK__: String(unlock), __GAME__: String(mode !== 'teaser'), __BUILD__: JSON.stringify(stamp) }, minifySyntax: true, treeShaking: true, external: ['bufferutil', 'utf-8-validate'], banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" }, logLevel: 'warning' });
writeFileSync(out + '/package.json', '{"type":"module","private":true}\n');
cpSync('src/teaser', out + '/teaser', { recursive: true });
if (mode !== 'teaser') { execSync(`npx vite build --outDir ../../${out}/game --emptyOutDir`, { stdio: 'inherit' }); squeeze(out + '/game'); }
cpSync('tools/check-lock.mjs', out + '/check-lock.mjs');
console.log('built', out, new Date(unlock).toISOString());
