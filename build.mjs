// Usage: node build.mjs <teaser|full> [unlock ISO, only for local test builds]
import { build } from 'esbuild'; import { cpSync, rmSync, mkdirSync, writeFileSync } from 'node:fs'; import { execSync } from 'node:child_process';
const mode = process.argv[2] || 'full', test = process.argv[3], out = test ? 'dist-test' : mode === 'teaser' ? 'dist-teaser' : 'dist';
const unlock = Date.parse(test || '2026-12-26T01:00:00Z');
rmSync(out, { recursive: true, force: true }); mkdirSync(out);
await build({ entryPoints: ['src/server/index.ts'], bundle: true, platform: 'node', format: 'esm', target: 'node22', outfile: out + '/server.js', define: { __UNLOCK__: String(unlock), __GAME__: String(mode !== 'teaser') }, minifySyntax: true, treeShaking: true, external: ['bufferutil', 'utf-8-validate'], banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" }, logLevel: 'warning' });
writeFileSync(out + '/package.json', '{"type":"module","private":true}\n');
cpSync('src/teaser', out + '/teaser', { recursive: true });
if (mode !== 'teaser') { execSync(`npx vite build --outDir ../../${out}/game --emptyOutDir`, { stdio: 'inherit' }); }
console.log('built', out, new Date(unlock).toISOString());
