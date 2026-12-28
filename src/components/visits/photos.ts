// The film's own pictures, standing in the 3D home. Each picture knows how far
// away everything in it is, so it can be looked at from a step beside the place
// where it was taken: sharp as a photo, and one still walks. The 3D points
// behind them only show where no picture reaches.
import * as T from "three";
import type { PartResult } from "@/lib/visits/types";

interface Shot { name: string; t: number; at: T.Vector3; right: T.Vector3; up: T.Vector3; ahead: T.Vector3 }
interface Look { shot: Shot; mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; small: T.Texture | null; large: T.Texture | null; used: number }
interface Layer { look: Look; k: number; want: number; top: number }

/** Distances are stored as NEAR / metres (see deep.rs). */
const NEAR = 6000;

const vertex = /* glsl */ `
  varying vec2 vUv; varying vec2 vRim; varying vec3 vAt; attribute vec2 rim;
  void main() { vUv = uv; vRim = rim; vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const fragment = /* glsl */ `
  uniform sampler2D map; uniform float k; uniform vec3 eye; uniform bool only; uniform vec2 pull;
  varying vec2 vUv; varying vec2 vRim; varying vec3 vAt;
  float whole() {
    // Seen flat from the side in the picture but from the front now, or the edge between a
    // near thing and what lies behind it: the picture would be pulled long. Better leave it out.
    vec3 n = normalize(cross(dFdx(vAt), dFdy(vAt))), a = vAt - eye, b = vAt - cameraPosition;
    float la = length(a), lb = length(b), pulled = (abs(dot(n, b)) / lb * la) / max(abs(dot(n, a)) / la * lb, 1e-5);
    vec2 r = smoothstep(vec2(0.0), vec2(0.05), vRim) * smoothstep(vec2(0.0), vec2(0.05), 1.0 - vRim);
    return (1.0 - smoothstep(pull.x, pull.y, pulled)) * r.x * r.y;
  }
  void main() {
    float a = whole();
    if (only) { if (a < 0.5) discard; gl_FragColor = vec4(0.0); return; }
    if (a < 0.004) discard;
    gl_FragColor = vec4(texture2D(map, vUv).rgb, a * k);
  }`;

export class Photos {
  private shots: Shot[] = [];
  private looks = new Map<string, Promise<Look | null>>();
  private have = new Map<string, Look>();
  private layers: Layer[] = [];
  private scene = new T.Scene();
  private grid: { w: number; h: number; index: T.BufferAttribute; uv: T.BufferAttribute; rim: T.BufferAttribute; rays: Float32Array } | null = null;
  private count = 0;
  private dead = false;
  private busy = 0;
  private queue: (() => void)[] = [];
  /** Says that something new can be drawn. */
  onNew: () => void = () => {};

  /** `light`: fewer corners and small pictures while moving, for weak graphics. */
  constructor(private r: PartResult, private url: (name: string) => string, private light: boolean) {
    if (!r.lens || !r.deep) return;
    for (const s of r.path) {
      if (!s.f) continue;
      const q = new T.Quaternion(...s.q);
      this.shots.push({ name: s.f, t: s.t, at: new T.Vector3(...s.p), right: new T.Vector3(1, 0, 0).applyQuaternion(q), up: new T.Vector3(0, 1, 0).applyQuaternion(q), ahead: new T.Vector3(0, 0, -1).applyQuaternion(q) });
    }
  }
  get any() { return this.shots.length > 0; }
  get shown() { return this.layers.length > 0 && this.layers.some((l) => l.k > 0); }

  /** What all pictures of a part share: how the corners hang together and where they lie in the picture. */
  private cells() {
    if (this.grid) return this.grid;
    const [dw, dh] = this.r.deep!, step = this.light ? 2 : 1, w = Math.floor(dw / step), h = Math.floor(dh / step), n = w * h;
    const [fx, fy, cx, cy] = this.r.lens!.flat, f = this.r.lens!.film;
    const uv = new Float32Array(n * 2), rim = new Float32Array(n * 2), rays = new Float32Array(n * 2), index = new Uint32Array((w - 1) * (h - 1) * 6);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const u = (x * step + 0.5) / dw, v = (y * step + 0.5) / dh, a = (u - cx) / fx, b = (v - cy) / fy, r = a * a + b * b, k = 1 + f[4] * r + f[5] * r * r;
      rays[i * 2] = a; rays[i * 2 + 1] = b;
      rim[i * 2] = u; rim[i * 2 + 1] = v;
      // the lens bends straight lines a little; the picture is taken as it came
      uv[i * 2] = f[0] * (a * k + 2 * f[6] * a * b + f[7] * (r + 2 * a * a)) + f[2];
      uv[i * 2 + 1] = f[1] * (b * k + 2 * f[7] * a * b + f[6] * (r + 2 * b * b)) + f[3];
    }
    for (let y = 0, o = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const i = y * w + x; index.set([i, i + w, i + 1, i + 1, i + w, i + w + 1], o); o += 6; }
    return (this.grid = { w, h, rays, index: new T.BufferAttribute(index, 1), uv: new T.BufferAttribute(uv, 2), rim: new T.BufferAttribute(rim, 2) });
  }

  // ---------- fetching ----------
  private async turn<X>(f: () => Promise<X>): Promise<X> {
    if (this.busy >= 6) await new Promise<void>((go) => this.queue.push(go));
    this.busy++;
    try { return await f(); } finally { this.busy--; this.queue.shift()?.(); }
  }
  private async picture(name: string): Promise<T.Texture> {
    const b = await this.turn(async () => { const r = await fetch(this.url(name)); if (!r.ok) throw new Error(name); return createImageBitmap(await r.blob(), { colorSpaceConversion: "none" }); });
    const t = new T.Texture(b as unknown as HTMLImageElement);
    t.flipY = false; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true;
    t.onUpdate = () => b.close();
    return t;
  }
  private async deep(name: string): Promise<Uint16Array> {
    return this.turn(async () => {
      const r = await fetch(this.url(`d-${name}.deep`));
      if (!r.ok || !r.body) throw new Error(name);
      const b = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()), [w, h] = this.r.deep!, n = w * h, v = new Uint16Array(n);
      for (let i = 0; i < n; i++) v[i] = ((b[i] << 8) | b[n + i]) + (i % w ? v[i - 1] : 0);
      return v;
    });
  }
  private get(s: Shot): Promise<Look | null> {
    const old = this.looks.get(s.name);
    if (old) return old;
    const made = (async () => {
      const g = this.cells(), [d, small] = await Promise.all([this.deep(s.name), this.picture(`s-${s.name}.jpg`)]);
      if (this.dead) { small.dispose(); return null; }
      const [dw] = this.r.deep!, step = this.light ? 2 : 1, p = new Float32Array(g.w * g.h * 3), { right: a, up: b, ahead: c, at } = s;
      for (let y = 0, i = 0; y < g.h; y++) for (let x = 0; x < g.w; x++, i++) {
        const z = NEAR / Math.max(60, d[y * step * dw + x * step]), u = g.rays[i * 2] * z, v = -g.rays[i * 2 + 1] * z;
        p[i * 3] = at.x + a.x * u + b.x * v + c.x * z; p[i * 3 + 1] = at.y + a.y * u + b.y * v + c.y * z; p[i * 3 + 2] = at.z + a.z * u + b.z * v + c.z * z;
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.BufferAttribute(p, 3)); geo.setAttribute("uv", g.uv); geo.setAttribute("rim", g.rim); geo.setIndex(g.index);
      geo.boundingSphere = new T.Sphere(at.clone(), 200);
      const mat = new T.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, side: T.DoubleSide, transparent: true, blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, uniforms: { map: { value: small }, k: { value: 0 }, eye: { value: at }, only: { value: false }, pull: { value: this.pull } } });
      const mesh = new T.Mesh(geo, mat);
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
      const look: Look = { shot: s, mesh, small, large: null, used: ++this.count };
      this.have.set(s.name, look);
      this.onNew();
      return look;
    })().catch(() => { this.looks.delete(s.name); return null; });
    this.looks.set(s.name, made);
    return made;
  }
  private asked = new Set<string>();
  private async sharpen(l: Look) {
    if (l.large || this.asked.has(l.shot.name)) return;
    this.asked.add(l.shot.name);
    try {
      const t = await this.picture(`l-${l.shot.name}.jpg`);
      if (this.dead || !this.have.has(l.shot.name)) return t.dispose();
      l.large = t; l.mesh.material.uniforms.map.value = t;
      this.onNew();
    } catch { /* the small one is good enough */ } finally { this.asked.delete(l.shot.name); }
  }
  /** Pictures that were not looked at for the longest time go first. */
  private tidy() {
    const free = [...this.have.values()].filter((l) => !this.layers.some((x) => x.look === l)).sort((a, b) => a.used - b.used);
    let large = [...this.have.values()].filter((l) => l.large).length, all = this.have.size;
    for (const l of free) {
      if (all > (this.light ? 18 : 40)) { this.drop(l); all--; if (l.large) large--; }
      else if (l.large && large > (this.light ? 4 : 14)) { l.mesh.material.uniforms.map.value = l.small; l.large.dispose(); l.large = null; large--; }
    }
  }
  private drop(l: Look) {
    this.have.delete(l.shot.name); this.looks.delete(l.shot.name);
    // the shared parts of the shape stay
    l.mesh.geometry.deleteAttribute("uv"); l.mesh.geometry.deleteAttribute("rim"); l.mesh.geometry.setIndex(null);
    l.mesh.geometry.dispose(); l.mesh.material.dispose(); l.small?.dispose(); l.large?.dispose();
  }

  // ---------- choosing ----------
  /** The few pictures that together show best what is seen from here. */
  private choose(cam: T.PerspectiveCamera, most: number): Shot[] {
    const [fx, fy, cx, cy] = this.r.lens!.flat, C = cam.position, v = new T.Vector3(), rays: T.Vector3[] = [];
    for (const y of [-0.85, -0.4, 0, 0.4, 0.85]) for (const x of [-0.92, -0.62, -0.3, 0, 0.3, 0.62, 0.92]) rays.push(new T.Vector3(x, y, 0.5).unproject(cam).sub(C).normalize());
    const near = this.shots.filter((s) => s.at.distanceTo(C) < this.reach);
    const now = new Set(this.layers.filter((l) => l.want > 0).map((l) => l.look.shot));
    const costs = near.map((s) => {
      const away = s.at.distanceTo(C), stay = now.has(s) ? 0.85 : 1;
      return rays.map((d) => {
        v.copy(d).multiplyScalar(2.6).add(C).sub(s.at);
        const z = v.dot(s.ahead);
        if (z < 0.2) return NONE;
        const u = (v.dot(s.right) / z) * fx + cx, w = (-v.dot(s.up) / z) * fy + cy, edge = Math.min(u, 1 - u, w, 1 - w);
        if (edge < 0.015) return NONE;
        const lean = Math.acos(Math.min(1, v.dot(d) / v.length()));
        return Math.min(NONE * 0.8, (0.05 + away * 0.9 + lean * 1.2 + (edge < 0.06 ? 0.15 : 0)) * stay);
      });
    });
    const best = rays.map(() => NONE), out: Shot[] = [];
    while (out.length < most) {
      let pick = -1, gain = 0.02 * rays.length;
      costs.forEach((c, i) => { let g = 0; for (let k = 0; k < c.length; k++) g += Math.max(0, best[k] - c[k]); if (g > gain) { gain = g; pick = i; } });
      if (pick < 0) break;
      out.push(near[pick]);
      costs[pick].forEach((c, k) => { best[k] = Math.min(best[k], c); });
    }
    this.covered = best.filter((b) => b < NONE).length / best.length;
    return out;
  }
  /** Metres: from further away a picture falls to pieces, and the soft 3D points look better. */
  reach = 0.9;
  private pull = new T.Vector2(2.2, 4);
  /** Share of the screen that pictures can show. */
  covered = 0;

  /** Before every picture on the screen. `next`: the seconds of the film that come soon. True: goes on changing. */
  update(cam: T.PerspectiveCamera, dt: number, still: boolean, next: number[]): boolean {
    if (!this.any) return false;
    cam.updateMatrixWorld();
    const want = this.choose(cam, this.light ? 3 : 4);
    want.forEach((s) => void this.get(s));
    const ready = want.map((s) => this.have.get(s.name)).filter((l) => l !== undefined);
    const top = this.have.get(want[0]?.name);
    this.count++;
    for (const l of ready) {
      l.used = this.count;
      let y = this.layers.find((x) => x.look === l);
      if (!y) this.layers.push((y = { look: l, k: 0, want: 1, top: -1 }));
      y.want = 1;
      if (l === top && y.top !== this.first) { y.top = ++this.first; if (this.layers.some((x) => x !== y && x.k > 0.5 && x.top >= 0)) y.k = Math.min(y.k, 0); }
    }
    // the old ones stay until the new ones are there
    const wait = want.length > 0 && !top;
    let moves = wait;
    for (const y of this.layers) {
      if (!wait && !ready.includes(y.look)) y.want = 0;
      const covering = this.layers.some((x) => x.top > y.top && x.k < 1 && x.want > 0);
      // an old picture leaves only when the new one lies over it completely
      if (y.want ? y.k < 1 : !covering) { y.k = Math.max(0, Math.min(1, y.k + (y.want ? 1 : -1) * (dt / 0.22))); }
      if (y.k !== y.want) moves = true;
    }
    this.layers = this.layers.filter((y) => y.k > 0 || y.want > 0).sort((a, b) => a.top - b.top);
    if (top && (still || !this.light)) void this.sharpen(top);
    if (still) ready.slice(1).forEach((l) => void this.sharpen(l));
    for (const t of next) {
      let b: Shot | null = null;
      for (const s of this.shots) if (!b || Math.abs(s.t - t) < Math.abs(b.t - t)) b = s;
      if (b) void this.get(b).then((l) => { if (l && !this.light) void this.sharpen(l); });
    }
    this.tidy();
    return moves;
  }
  private first = 0;
  /** The nearest place from which this look was filmed, for somebody who stands still. */
  best(at: T.Vector3, yaw: number, pitch: number): { at: T.Vector3; yaw: number; pitch: number } | null {
    const look = new T.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    let b: Shot | null = null, cost = Infinity;
    for (const s of this.shots) {
      const far = s.at.distanceTo(at);
      if (far > 1.3) continue;
      const c = far + s.ahead.angleTo(look) * 0.9;
      if (c < cost) { cost = c; b = s; }
    }
    return b && { at: b.at, yaw: Math.atan2(-b.ahead.x, -b.ahead.z), pitch: Math.asin(Math.max(-1, Math.min(1, b.ahead.y))) };
  }
  /** A cut: nothing old may stay. */
  cut() { this.layers = []; }

  /** Over what was drawn before. */
  draw(gl: T.WebGLRenderer, cam: T.PerspectiveCamera) {
    const auto = gl.autoClear;
    gl.autoClear = false;
    for (const { look, k } of this.layers) {
      if (k <= 0) continue;
      const m = look.mesh.material, u = m.uniforms;
      u.k.value = k * k * (3 - 2 * k) * (1 - T.MathUtils.smoothstep(look.shot.at.distanceTo(cam.position), this.reach * 0.6, this.reach));
      this.scene.add(look.mesh);
      gl.clearDepth();
      u.only.value = true; m.colorWrite = false; m.depthWrite = true; m.depthFunc = T.LessEqualDepth;
      gl.render(this.scene, cam);
      u.only.value = false; m.colorWrite = true; m.depthWrite = false;
      gl.render(this.scene, cam);
      this.scene.remove(look.mesh);
    }
    gl.autoClear = auto;
  }

  /** How far away the thing is that this look meets first. */
  hit(ray: T.Raycaster): number | null {
    for (const y of [...this.layers].reverse()) { const h = y.k > 0.5 ? ray.intersectObject(y.look.mesh, false)[0] : null; if (h) return h.distance; }
    return null;
  }

  /** The first picture is there. */
  async begin(cam: T.PerspectiveCamera) { if (!this.any) return; cam.updateMatrixWorld(); const l = await Promise.all(this.choose(cam, 2).map((s) => this.get(s))); if (l[0] && !this.light) await this.sharpen(l[0]); }

  dispose() {
    this.dead = true;
    this.layers = [];
    for (const l of [...this.have.values()]) this.drop(l);
  }
}
const NONE = 3;
