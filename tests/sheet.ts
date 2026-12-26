import { writeFileSync } from 'node:fs'; import { execSync } from 'node:child_process';
import type { Pix } from '../src/client/art/pix';
export function sheet(rows: Pix[][], out: string, z = 3, bg = '#5a6a7a') {
  const cw = Math.max(...rows.flat().map(p => p.w)), rh = rows.map(r => Math.max(...r.map(p => p.h))), W = cw * Math.max(...rows.map(r => r.length)), H = rh.reduce((a, b) => a + b, 0), b = Buffer.alloc(W * H * 4); let oy = 0;
  rows.forEach((r, j) => { r.forEach((p, i) => { const d = p.rgba(); for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const s = (y * p.w + x) * 4, t = ((oy + y) * W + i * cw + x) * 4; d.slice(s, s + 4).forEach((v, k) => (b[t + k] = v)); } }); oy += rh[j]; });
  writeFileSync('/tmp/sheet.raw', b); execSync(`python3 -c "
from PIL import Image
i=Image.frombytes('RGBA',(${W},${H}),open('/tmp/sheet.raw','rb').read());b=Image.new('RGBA',i.size,'${bg}');b.alpha_composite(i);b.resize((${W}*${z},${H}*${z}),0).convert('RGB').save('${out}')"`);
}
