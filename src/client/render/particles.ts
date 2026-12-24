import * as THREE from 'three';
const VS = `attribute float size; attribute vec4 tint; varying vec4 vC; uniform float px; void main(){ vC=tint; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=max(1.,size*px); }`;
const FS = `varying vec4 vC; void main(){ if(vC.a<.02) discard; gl_FragColor=vec4(vC.rgb*vC.a,vC.a); }`;
export interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; r: number; g: number; b: number; grav: number; drag: number; grow: number; floor: number }
/** CPU-simulated square sprites, all in one draw call. */
export class Particles {
  points: THREE.Points; list: P[] = []; private pos: Float32Array; private col: Float32Array; private siz: Float32Array; mat: THREE.ShaderMaterial;
  constructor(public max = 1600) {
    const g = new THREE.BufferGeometry(); this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.siz = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('tint', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.siz, 1));
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { px: { value: 30 } } });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 20;
  }
  add(o: Partial<P> & { x: number; y: number; z: number }) { if (this.list.length >= this.max) this.list.shift(); this.list.push({ vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0.08, r: 1, g: 1, b: 1, grav: 0, drag: 0, grow: 0, floor: -99, ...o }); }
  burst(x: number, y: number, z: number, n: number, color: number, o: { speed?: number; up?: number; size?: number; life?: number; grav?: number; spread?: number; drag?: number } = {}) {
    const c = new THREE.Color(color).convertSRGBToLinear(); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = (o.speed ?? 2) * (0.3 + Math.random() * 0.7), k = o.spread ?? 0.15; this.add({ x: x + (Math.random() - 0.5) * k, y: y + (Math.random() - 0.5) * k, z: z + (Math.random() - 0.5) * k, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: (o.up ?? 1.5) * (0.3 + Math.random()), max: (o.life ?? 0.7) * (0.6 + Math.random() * 0.6), size: (o.size ?? 0.09) * (0.6 + Math.random() * 0.8), r: c.r * 1.6, g: c.g * 1.6, b: c.b * 1.6, grav: o.grav ?? 4, drag: o.drag ?? 1.5 }); }
  }
  update(dt: number) {
    const l = this.list; let n = 0; for (let i = 0; i < l.length; i++) { const p = l[i]; p.life += dt; if (p.life >= p.max) continue; p.vy -= p.grav * dt; const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vz *= d; p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < p.floor) { p.y = p.floor; p.vy *= -0.3; } p.size += p.grow * dt; l[n++] = p; } l.length = n;
    for (let i = 0; i < n; i++) { const p = l[i], a = Math.min(1, (1 - p.life / p.max) * 2.2); this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z; this.col[i * 4] = p.r; this.col[i * 4 + 1] = p.g; this.col[i * 4 + 2] = p.b; this.col[i * 4 + 3] = a; this.siz[i] = p.size; }
    const g = this.points.geometry; g.setDrawRange(0, n); for (const k of ['position', 'tint', 'size']) (g.attributes[k] as THREE.BufferAttribute).needsUpdate = true;
  }
}
/** Weather runs entirely on the GPU: positions wrap inside a box around the map. */
export function weather(kind: string, w: number, h: number): THREE.Points | null {
  const K: Record<string, { n: number; c: number[]; v: number[]; s: number; a: number; tw: number; add: boolean }> = { snow: { n: 420, c: [0.9, 0.95, 1], v: [0.25, -1.1, 0.12], s: 0.075, a: 0.95, tw: 0, add: false }, spores: { n: 130, c: [0.75, 1, 0.55], v: [0.08, 0.12, 0.05], s: 0.08, a: 1, tw: 1, add: true }, motes: { n: 130, c: [1, 0.85, 0.6], v: [0.2, 0.05, 0.08], s: 0.065, a: 0.8, tw: 1, add: true }, ash: { n: 190, c: [0.8, 0.6, 1], v: [-0.15, 0.4, 0.1], s: 0.08, a: 0.9, tw: 1, add: true }, rain: { n: 500, c: [0.6, 0.75, 1], v: [0.4, -9, 0], s: 0.06, a: 0.6, tw: 0, add: false } };
  const k = K[kind]; if (!k) return null; const g = new THREE.BufferGeometry(), p = new Float32Array(k.n * 3), q = new Float32Array(k.n); for (let i = 0; i < k.n; i++) { p[i * 3] = Math.random(); p[i * 3 + 1] = Math.random(); p[i * 3 + 2] = Math.random(); q[i] = Math.random(); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(q, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: k.add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { t: { value: 0 }, px: { value: 30 }, box: { value: new THREE.Vector3(w + 8, 9, h + 8) }, v: { value: new THREE.Vector3(...k.v) }, c: { value: new THREE.Color(...(k.c as [number, number, number])) }, s: { value: k.s }, a: { value: k.a }, tw: { value: k.tw } },
    vertexShader: `attribute float seed; uniform float t,px,s,a,tw; uniform vec3 box,v; varying float vA; void main(){ vec3 p=fract(position+v*t*(.6+seed*.8)/box); vec3 w=(p-.5)*box; w.y=p.y*box.y-.5; w.x+=sin(t*.9+seed*40.)*.3; w.z+=cos(t*.7+seed*30.)*.3; float e=smoothstep(0.,.08,p.x)*smoothstep(1.,.92,p.x)*smoothstep(0.,.08,p.z)*smoothstep(1.,.92,p.z)*smoothstep(1.,.85,p.y); vA=a*e*mix(1.,.35+.65*sin(t*2.+seed*60.),tw); gl_Position=projectionMatrix*modelViewMatrix*vec4(w,1.); gl_PointSize=max(1.,px*s*(.6+seed*.8)); }`,
    fragmentShader: `uniform vec3 c; varying float vA; void main(){ if(vA<.03) discard; gl_FragColor=vec4(c,vA); }` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 19; return o;
}
