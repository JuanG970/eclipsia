/** Tiny pixel-art rasteriser: shapes are shaded per pixel and quantised to a hue-shifted ramp. */
export type RGB = [number, number, number];
export type Ramp = number[]; // 5 tones, dark to light, packed 0xRRGGBB
export const hex = (h: string): RGB => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const pack = (r: number, g: number, b: number) => (Math.max(0, Math.min(255, r)) << 16) | (Math.max(0, Math.min(255, g)) << 8) | Math.max(0, Math.min(255, b));
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const cache = new Map<string, Ramp>();
/** Shadows lean to indigo, lights lean to warm cream. */
export function ramp(h: string): Ramp {
  let r = cache.get(h); if (r) return r; const c = hex(h), sh: RGB = [28, 18, 62], li: RGB = [255, 244, 206];
  r = [mix(c, sh, 0.62), mix(c, sh, 0.34), c, mix(c, li, 0.26), mix(c, li, 0.55)].map(v => pack(v[0] | 0, v[1] | 0, v[2] | 0)); cache.set(h, r); return r;
}
/** The smaller, simpler figures. Off until the people they were drawn for have said that they like them. */
export const SMALL = import.meta.env?.VITE_SMALL === '1';
export class Pix {
  d: Int32Array; // -1 = empty
  glow: Uint8Array;
  constructor(public w: number, public h: number) { this.d = new Int32Array(w * h).fill(-1); this.glow = new Uint8Array(w * h); }
  get(x: number, y: number) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? -1 : this.d[y * this.w + x]; }
  /** Has anything been drawn there? */
  on(x: number, y: number) { return this.get(Math.round(x), Math.round(y)) >= 0; }
  set(x: number, y: number, c: number, g = 0) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; this.d[y * this.w + x] = c; this.glow[y * this.w + x] = g; }
  px(x: number, y: number, h: string, g = 0) { const c = hex(h); this.set(x, y, pack(c[0], c[1], c[2]), g); }
  del(x: number, y: number) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[Math.round(y) * this.w + Math.round(x)] = -1; }
  /** Three flat tones instead of five with a weave between them, for figures that have to be read at a glance. */
  plain = false;
  private tone(r: Ramp, l: number, x: number, y: number) { if (this.plain) return r[l < -0.3 ? 1 : l < 0.42 ? 2 : 3]; const v = (l * 0.5 + 0.5) * 4.6 + ((x + y) & 1 ? 0.12 : -0.12); return r[Math.max(0, Math.min(4, Math.round(v)))]; }
  /** Shaded ellipse. */
  ball(cx: number, cy: number, rx: number, ry: number, col: string, o: { clip?: (x: number, y: number) => boolean; flat?: number; glow?: number } = {}) {
    const r = ramp(col);
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x - cx) / (rx + 0.35), ny = (y - cy) / (ry + 0.35), q = nx * nx + ny * ny; if (q > 1 || (o.clip && !o.clip(x, y))) continue;
      const nz = Math.sqrt(1 - q), l = -nx * 0.55 - ny * 0.72 + nz * 0.32; this.set(x, y, this.tone(r, l * (1 - (o.flat || 0)), x, y), o.glow);
    }
  }
  /** Rounded limb between two points. */
  limb(x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, col: string, g = 0) {
    const R = ramp(col), dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy || 1, m = Math.max(r0, r1) + 1;
    for (let y = Math.floor(Math.min(y0, y1) - m); y <= Math.max(y0, y1) + m; y++) for (let x = Math.floor(Math.min(x0, x1) - m); x <= Math.max(x0, x1) + m; x++) {
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / L)), px = x0 + dx * t, py = y0 + dy * t, r = r0 + (r1 - r0) * t, ex = x - px, ey = y - py, d = Math.hypot(ex, ey); if (d > r + 0.2) continue;
      this.set(x, y, this.tone(R, (-ex * 0.6 - ey * 0.7) / (r + 0.5) + 0.18, x, y), g);
    }
  }
  /** Shaded polygon: light by horizontal position and height. */
  poly(pts: number[][], col: string, o: { lx?: number; ly?: number; base?: number; glow?: number } = {}) {
    const R = ramp(col), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) {
      let ins = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [ax, ay] = pts[i], [bx, by] = pts[j]; if (ay > y + 0.01 !== by > y + 0.01 && x < ((bx - ax) * (y + 0.01 - ay)) / (by - ay) + ax + 0.01) ins = !ins; }
      if (!ins) continue; const u = (x - x0) / (x1 - x0 || 1) - 0.5, v = (y - y0) / (y1 - y0 || 1) - 0.5;
      this.set(x, y, this.tone(R, (o.base ?? 0.05) - u * (o.lx ?? 0.9) - v * (o.ly ?? 0.7), x, y), o.glow);
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, h: string, g = 0, w = 1) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1; for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n; for (let k = 0; k < w; k++) this.px(x + k, y, h, g); } }
  rect(x: number, y: number, w: number, h: number, c: string, g = 0) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c, g); }
  /** Darkens a pixel already drawn (folds, contact shadows). */
  shade(x: number, y: number, t = 0.35) { x = Math.round(x); y = Math.round(y); const c = this.get(x, y); if (c < 0) return; const m = mix([c >> 16, (c >> 8) & 255, c & 255], [24, 14, 54], t); this.d[y * this.w + x] = pack(m[0] | 0, m[1] | 0, m[2] | 0); }
  light(x: number, y: number, t = 0.35) { x = Math.round(x); y = Math.round(y); const c = this.get(x, y); if (c < 0) return; const m = mix([c >> 16, (c >> 8) & 255, c & 255], [255, 246, 214], t); this.d[y * this.w + x] = pack(m[0] | 0, m[1] | 0, m[2] | 0); }
  /** Coloured outline: every empty pixel next to the figure takes a very dark tone of its neighbour. */
  outline() {
    const add: [number, number, number][] = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { if (this.get(x, y) >= 0) continue; for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) { const i = (y + dy) * this.w + x + dx, c = this.get(x + dx, y + dy); if (c >= 0) { if (this.glow[i]) break; const m = mix([c >> 16, (c >> 8) & 255, c & 255], [18, 10, 40], 0.78); add.push([x, y, pack(m[0] | 0, m[1] | 0, m[2] | 0)]); break; } } }
    for (const [x, y, c] of add) this.d[y * this.w + x] = c; return this;
  }
  /** Pastes another picture; optionally mirrored. */
  blit(o: Pix, ox: number, oy: number, flip = false) { for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) { const c = o.d[y * o.w + x]; if (c >= 0) this.set(ox + (flip ? o.w - 1 - x : x), oy + y, c, o.glow[y * o.w + x]); } }
  rgba(): Uint8ClampedArray { const o = new Uint8ClampedArray(this.w * this.h * 4); for (let i = 0; i < this.d.length; i++) { const c = this.d[i]; if (c < 0) continue; o[i * 4] = c >> 16; o[i * 4 + 1] = (c >> 8) & 255; o[i * 4 + 2] = c & 255; o[i * 4 + 3] = 255; } return o; }
  glowRgba(): Uint8ClampedArray { const o = this.rgba(); for (let i = 0; i < this.d.length; i++) { const g = this.glow[i] / 255; o[i * 4] *= g; o[i * 4 + 1] *= g; o[i * 4 + 2] *= g; o[i * 4 + 3] = 255; } return o; }
}
/** Paper on which everything comes out smaller, shrunk towards the ground under the figure, with every edge still a whole pixel. */
export class Small extends Pix {
  constructor(w: number, h: number, private k: number, private ox: number, private oy: number) { super(w, h); }
  private X(x: number) { return this.ox + (x - this.ox) * this.k; }
  private Y(y: number) { return this.oy + (y - this.oy) * this.k; }
  override on(x: number, y: number) { return super.on(this.X(x), this.Y(y)); }
  override px(x: number, y: number, h: string, g = 0) { super.px(this.X(x), this.Y(y), h, g); }
  override shade(x: number, y: number, t = 0.35) { super.shade(this.X(x), this.Y(y), t); }
  override light(x: number, y: number, t = 0.35) { super.light(this.X(x), this.Y(y), t); }
  override ball(cx: number, cy: number, rx: number, ry: number, col: string, o: { clip?: (x: number, y: number) => boolean; flat?: number; glow?: number } = {}) { const c = o.clip; super.ball(this.X(cx), this.Y(cy), rx * this.k, ry * this.k, col, c ? { ...o, clip: (x, y) => c(this.ox + (x - this.ox) / this.k, this.oy + (y - this.oy) / this.k) } : o); }
  override limb(x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, col: string, g = 0) { super.limb(this.X(x0), this.Y(y0), this.X(x1), this.Y(y1), r0 * this.k, r1 * this.k, col, g); }
  override poly(pts: number[][], col: string, o: { lx?: number; ly?: number; base?: number; glow?: number } = {}) { super.poly(pts.map(([x, y]) => [this.X(x), this.Y(y)]), col, o); }
}
