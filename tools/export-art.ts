// Writes every character of the game as editable art: a PNG sheet and a GIMP file (.xcf) with one layer per pose.
// Usage: npx tsx tools/export-art.ts [folder]     (needs GIMP 2.10 for the .xcf files)
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { tmpdir } from 'node:os'; import { join, resolve } from 'node:path'; import { crc32, deflateSync } from 'node:zlib';
import { Pix } from '../src/client/art/pix'; import { CLOTH, FH, FRAMES, FW, HAIR } from '../src/client/art/people'; import { mini } from '../src/client/art/minis'; import { beast, BEASTS, beastSize } from '../src/client/art/beasts'; import { dressOf } from '../src/client/art/tex';
import { ITEMS, PROFS } from '../src/shared/content'; import story from '../src/shared/content/story.json'; import enemies from '../src/shared/content/enemies.json';
const out = resolve(process.argv[2] || 'art/characters'), tmp = mkdtempSync(join(tmpdir(), 'eclipsia-art-')); mkdirSync(out, { recursive: true });
function png(p: Pix): Buffer {
  const d = p.rgba(), raw = Buffer.alloc((p.w * 4 + 1) * p.h); for (let y = 0; y < p.h; y++) Buffer.from(d.buffer, d.byteOffset + y * p.w * 4, p.w * 4).copy(raw, y * (p.w * 4 + 1) + 1);
  const chunk = (t: string, b: Buffer) => { const h = Buffer.alloc(8), c = Buffer.alloc(4), body = Buffer.concat([Buffer.from(t), b]); h.writeUInt32BE(b.length, 0); body.copy(h, 4, 0, 4); c.writeUInt32BE(crc32(body), 0); return Buffer.concat([h, b, c]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(p.w, 0); head.writeUInt32BE(p.h, 4); head.set([8, 6, 0, 0, 0], 8); return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
type Draw = (f: (typeof FRAMES)[number], back: boolean) => Pix; const jobs: { name: string; w: number; h: number; draw: Draw }[] = [], slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const add = (name: string, u: any) => { const d = dressOf(u); if (d.beast) { const z = beastSize(d.beast); jobs.push({ name, w: z.w, h: z.h, draw: (f, b) => beast(d.beast!, f, b) }); } else jobs.push({ name, w: FW, h: FH, draw: (f, b) => mini(d.dress!, f, b) }); };
const species = [...new Set(story.companions.map(c => c.look.species))]; Object.values(PROFS).forEach((p, i) => add('profession-' + slug(p.name), { prof: p.id, look: { species: species[i % species.length], skin: i % 5, hair: (i * 3 + 1) % 8, hairColor: i % HAIR.length, c1: i % CLOTH.length, c2: (i + 3) % CLOTH.length }, gear: { weapon: { uid: '', id: p.weapon } } }));
for (const c of story.companions) add('companion-' + slug(c.name), { ...c, gear: { weapon: { uid: '', id: PROFS[c.prof].weapon } } });
for (const e of enemies as any[]) add('enemy-' + slug(e.name.split(',')[0]), { sprite: e.sprite || e.id }); for (const b of BEASTS) if (!(enemies as any[]).some(e => (e.sprite || e.id) === b)) add('creature-' + slug(b), { sprite: b }); void ITEMS;
const scm: string[] = [`(define (layer img group file name x y) (let* ((l (car (gimp-file-load-layer RUN-NONINTERACTIVE img file)))) (gimp-item-set-name l name) (gimp-image-insert-layer img l group -1) (gimp-layer-set-offsets l x y)))`];
for (const j of jobs) {
  const all = new Pix(j.w * FRAMES.length, j.h * 2), x = join(out, j.name); scm.push(`(let* ((img (car (gimp-image-new ${all.w} ${all.h} RGB))) (back (car (gimp-layer-group-new img))) (front (car (gimp-layer-group-new img)))) (gimp-image-undo-disable img) (gimp-image-grid-set-spacing img ${j.w} ${j.h}) (gimp-image-insert-layer img back 0 0) (gimp-item-set-name back "Facing away") (gimp-image-insert-layer img front 0 0) (gimp-item-set-name front "Facing the camera")`);
  for (const b of [false, true]) FRAMES.forEach((f, i) => { const p = j.draw(f, b), file = join(tmp, `${j.name}-${b ? 'b' : 'f'}-${f}.png`); all.blit(p, i * j.w, b ? j.h : 0); writeFileSync(file, png(p)); scm.push(`(layer img ${b ? 'back' : 'front'} "${file}" "${f}" ${i * j.w} ${b ? j.h : 0})`); });
  writeFileSync(x + '.png', png(all)); scm.push(`(gimp-xcf-save 0 img front "${x}.xcf" "${x}.xcf") (gimp-image-delete img))`);
}
const script = join(tmp, 'build.scm'); writeFileSync(script, scm.join('\n')); console.log(jobs.length, 'characters'); execFileSync('gimp', ['-i', '-d', '-f', '-b', `(load "${script}")`, '-b', '(gimp-quit 0)'], { stdio: ['ignore', 'ignore', 'pipe'], timeout: 240000 }); rmSync(tmp, { recursive: true });
