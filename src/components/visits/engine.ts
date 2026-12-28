// Shows a filmed home and moves a person through it. It draws with three and
// Spark, knows nothing of React, and tells what it does through `subscribe`.
import * as T from "three";
import { SparkRenderer, SplatMesh, dyno } from "@sparkjsdev/spark";
import type { P3, PartResult, Room, Spot } from "@/lib/visits/types";
import { Photos } from "./photos";
import { Way, mix, roomAt, steady, turnTo } from "@/lib/visits/way";

export interface Piece { scan: string; part: number; url: string; file: (name: string) => string; r: PartResult }
export type Mode = "tour" | "walk" | "above";
export interface Now {
  /** The first place can be seen. */
  ready: boolean;
  /** 0 to 1 while something is on its way. */
  loading: number | null;
  /** The picture is covered while the place changes. */
  veil: boolean;
  piece: number; mode: Mode; playing: boolean; speed: number;
  /** Second of the film. */
  t: number;
  room: string | null;
  x: number; z: number; yaw: number; pitch: number;
  moving: boolean;
  /** Looks where nobody filmed. */
  unseen: boolean;
  /** Another part of the home begins here. */
  door: number | null;
  led: boolean;
  error: boolean;
}
/** The home seen from above, for the map: picture and the metres it covers. */
export interface MapPicture { url: string; x0: number; z0: number; size: number }

const EYE = 0.02, FAR = 400;
const rest = (ms: number) => new Promise<void>((f) => setTimeout(f, ms));

export class Engine {
  now: Now = { ready: false, loading: 0, veil: true, piece: 0, mode: "walk", playing: false, speed: 1, t: 0, room: null, x: 0, z: 0, yaw: 0, pitch: 0, moving: false, unseen: false, door: null, led: false, error: false };
  readonly ways: Way[];
  readonly maps = new Map<number, MapPicture>();
  private onPick: ((p: P3 | null) => void) | null = null;
  /** What the buttons on the screen hold down. */
  push = { ahead: 0, side: 0, turn: 0, up: 0 };

  private seen = new Set<() => void>();
  private gl: T.WebGLRenderer;
  private spark: SparkRenderer;
  private scene = new T.Scene();
  private cam = new T.PerspectiveCamera(60, 1, EYE, FAR);
  private meshes = new Map<number, Promise<SplatMesh>>();
  private shown: SplatMesh | null = null;
  private photos: Photos | null = null;
  /** Height where the home is cut open, and the box that is kept around it. */
  private cut = { high: dyno.dynoFloat(1e4), low: dyno.dynoVec3(new T.Vector3(-1e4, -1e4, -1e4)), top: dyno.dynoVec3(new T.Vector3(1e4, 1e4, 1e4)), big: dyno.dynoFloat(1e4) };
  private pos = new T.Vector3();
  private yaw = 0;
  private pitch = 0;
  private spin = { yaw: 0, pitch: 0 };
  /** The guided tour looks ahead; a drag looks aside and comes back. */
  private aside = { yaw: 0, pitch: 0, at: 0 };
  private trip: { points: T.Vector3[]; whole: number; done: number; pace: number; yaw: number | null; pitch: number; from: { yaw: number; pitch: number }; end?: () => void } | null = null;
  private lead: Spot | null = null;
  private zoom = 1;
  private orbit = { yaw: 0.6, tilt: 1.0, far: 10, x: 0, z: 0 };
  private marks = new Map<HTMLElement, { piece: number; at: P3; reach: number }>();
  private keys = new Set<string>();
  private wake = 0;
  private last = 0;
  private slow = 0;
  private ratio: number;
  private dead = false;
  private busy = 0;
  private told = 0;
  private frame = 0;
  private readonly small: boolean;
  private off: (() => void)[] = [];

  constructor(private canvas: HTMLCanvasElement, readonly pieces: Piece[], public rooms: Room[], start: Spot | null) {
    this.small = matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 900;
    this.ways = pieces.map((p) => new Way(p.r));
    // drawn soft anyway: edges need no smoothing of their own
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.gl.setClearColor(0x15181b, 1);
    this.ratio = Math.min(devicePixelRatio || 1, this.small ? 1.5 : 1.75);
    this.over.setAttribute("aria-hidden", "true");
    this.over.style.cssText = "position:absolute;inset:0;width:100%;height:100%;opacity:0;pointer-events:none";
    canvas.after(this.over);
    this.off.push(() => { clearTimeout(this.fading); this.over.remove(); });
    this.spark = new SparkRenderer({ renderer: this.gl, maxStdDev: this.small ? Math.sqrt(6) : Math.sqrt(8) });
    this.scene.add(this.spark);
    // the graphics inside most office computers
    const g = this.gl.getContext(), info = g.getExtension("WEBGL_debug_renderer_info");
    if (!this.small && /Intel|UHD|Iris|SwiftShader|Radeon\(TM\) Graphics|Vega/i.test(String(g.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : g.RENDERER)))) { this.ease(); this.ratio = Math.min(this.ratio, this.real ? 1.25 : 0.8); }
    const o = new ResizeObserver(() => this.size());
    o.observe(canvas.parentElement!);
    this.off.push(() => o.disconnect());
    this.size();
    this.hands();
    const lost = (e: Event) => { e.preventDefault(); this.tell({ error: true }); };
    canvas.addEventListener("webglcontextlost", lost);
    this.off.push(() => canvas.removeEventListener("webglcontextlost", lost));
    const first = start ? Math.max(0, pieces.findIndex((p) => p.scan === start.scan && p.part === start.part)) : 0;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.step);
    // the very first second of a film is often the poorest
    const r = rooms.find((x) => x.scan === pieces[first]?.scan && x.part === pieces[first]?.part);
    if (pieces.length) void this.enter(first, start ?? undefined, undefined, Math.min(this.ways[first].from + 1.5, r?.best ?? Infinity));
  }

  // ---------- telling ----------
  subscribe = (f: () => void) => { this.seen.add(f); return () => { this.seen.delete(f); }; };
  snapshot = () => this.now;
  private tell(n: Partial<Now>) {
    const k = Object.keys(n) as (keyof Now)[];
    if (k.every((x) => Object.is(this.now[x], n[x]))) return;
    this.now = { ...this.now, ...n };
    this.seen.forEach((f) => f());
  }

  /** The film's own pictures are there: rooms are shown with them, and one stays where they are sharp. */
  get real() { return !!this.pieces[0]?.r.lens; }

  // ---------- places ----------
  private load(i: number, tell?: (k: number) => void): Promise<SplatMesh> {
    const have = this.meshes.get(i);
    if (have) return have;
    const p = this.pieces[i];
    const made = (async () => {
      const m = new SplatMesh({ url: p.url, editable: true, raycastable: true, lod: this.small && p.r.count > 450_000, onProgress: (e) => tell?.(Math.min(1, e.loaded / (p.r.bytes || e.total || 1))) });
      m.quaternion.fromArray(p.r.turn);
      m.worldModifier = this.opening();
      m.updateGenerator();
      await m.initialized;
      return m;
    })();
    made.catch(() => this.meshes.delete(i));
    this.meshes.set(i, made);
    return made;
  }

  /** Go into a part of the home. */
  async enter(i: number, spot?: Spot, mode?: Mode, t?: number) {
    const turn = ++this.busy;
    this.trip = null;
    const ready = this.now.ready;
    this.tell({ veil: true, loading: this.meshes.has(i) && ready ? null : 0, door: null, error: false });
    const [m] = await Promise.all([this.load(i, (k) => turn === this.busy && this.tell({ loading: k })), ready ? rest(380) : null]).catch(() => [null]);
    if (this.dead || turn !== this.busy) return;
    if (!m) return this.tell({ error: true, loading: null });
    if (this.shown && this.shown !== m) this.scene.remove(this.shown);
    this.shown = m;
    this.scene.add(m);
    const way = this.ways[i];
    if (!this.photos || this.now.piece !== i) {
      this.photos?.dispose();
      this.photos = new Photos(this.pieces[i].r, this.pieces[i].file, this.easy || this.small);
      this.photos.onNew = () => this.awake(500);
    }
    this.photos.cut();
    this.now = { ...this.now, piece: i };
    if (!this.real && !this.maps.has(i)) await this.draw(i);
    if (this.dead || turn !== this.busy) return;
    const s = way.at(t ?? way.from);
    if (spot) { this.pos.set(...spot.p); this.yaw = spot.yaw; this.pitch = spot.pitch; } else { this.pos.set(s.x, s.y, s.z); this.yaw = s.yaw; this.pitch = s.pitch * 0.6; }
    this.aside = { yaw: 0, pitch: 0, at: 0 };
    this.spin = { yaw: 0, pitch: 0 };
    this.lid(false);
    const now = spot ? way.nearest(this.pos.x, this.pos.z, this.pos.y).t : s.t;
    this.tell({ piece: i, t: now, mode: mode ?? (this.now.mode === "above" ? "walk" : this.now.mode) });
    this.size(false);
    this.awake(1500);
    this.move(0, performance.now());
    // the drawing order is worked out beside the page: wait until it is there
    await Promise.all([this.settle(), Promise.race([this.photos.begin(this.cam), rest(6000)])]);
    await this.settle(6);
    if (this.dead || turn !== this.busy) return;
    this.tell({ veil: false, loading: null, ready: true });
    // the next part is fetched while this one is looked at; phones keep two
    const next = i + 1 < this.pieces.length ? i + 1 : -1;
    for (const [k, v] of [...this.meshes]) if (k !== i && k !== next && this.meshes.size > (this.small ? 2 : 4)) { this.meshes.delete(k); void v.then((x) => x.dispose()); }
    if (next >= 0) void this.load(next).catch(() => {});
  }
  private async settle(frames = 14) { for (let k = 0; k < frames && !this.dead; k++) { this.awake(200); await rest(24); } }

  /** Takes the picture for the map while the page is still covered. */
  private async draw(i: number) {
    const b = this.ways[i].bounds(), pad = 2.4;
    const size = Math.max(b.x1 - b.x0, b.z1 - b.z0) + pad * 2, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    const high = size / 2 / Math.tan(T.MathUtils.degToRad(4));
    const { width, height } = this.canvas, side = 512;
    this.drawing = true;
    try {
      this.lid(true, 1.75);
      this.gl.setPixelRatio(1);
      this.gl.setSize(side, side, false);
      const c = new T.PerspectiveCamera(8, 1, high - 8, high + 12);
      c.position.set(cx, high, cz);
      c.up.set(0, 0, -1);
      c.lookAt(cx, 0, cz);
      this.gl.setClearColor(0x000000, 0);
      for (let k = 0; k < 16 && !this.dead; k++) { this.gl.render(this.scene, c); await rest(20); }
      this.gl.render(this.scene, c);
      this.maps.set(i, { url: this.canvas.toDataURL("image/webp", 0.8), x0: cx - size / 2, z0: cz - size / 2, size });
    } catch { /* the map does without a picture */ } finally {
      this.gl.setClearColor(0x15181b, 1);
      this.lid(false);
      this.drawing = false;
      if (width && height) this.size();
    }
  }
  private drawing = false;

  /** From above the ceiling comes off, and so does the haze around the home:
   *  large soft points nobody saw from close by. */
  private opening() {
    return dyno.dynoBlock({ gsplat: dyno.Gsplat }, { gsplat: dyno.Gsplat }, ({ gsplat }) => {
      const c = this.cut;
      const o = new dyno.Dyno({
        inTypes: { gsplat: dyno.Gsplat, high: "float", low: "vec3", top: "vec3", big: "float" }, outTypes: { gsplat: dyno.Gsplat },
        statements: ({ inputs: i, outputs: r }) => dyno.unindentLines(`
          ${r.gsplat} = ${i.gsplat};
          vec3 q = ${i.gsplat}.center, z = ${i.gsplat}.scales;
          float far = max(z.x, max(z.y, z.z));
          if (q.y + far * 0.5 > ${i.high} || far > (q.y < 0.3 ? ${i.big} * 4.0 : ${i.big}) || any(lessThan(q, ${i.low})) || any(greaterThan(q, ${i.top}))) ${r.gsplat}.rgba.a = 0.0;
        `),
      }).apply({ gsplat: gsplat!, high: c.high, low: c.low, top: c.top, big: c.big });
      return { gsplat: o.gsplat };
    });
  }
  private lid(on: boolean, high = 2.05) {
    if (!this.shown) return;
    const b = this.ways[this.now.piece].bounds(), c = this.cut, e = 2.6;
    c.high.value = on ? high : 1e4;
    c.big.value = on ? 0.3 : 1e4;
    c.low.value = on ? new T.Vector3(b.x0 - e, -0.35, b.z0 - e) : new T.Vector3(-1e4, -1e4, -1e4);
    c.top.value = on ? new T.Vector3(b.x1 + e, 1e4, b.z1 + e) : new T.Vector3(1e4, 1e4, 1e4);
    this.shown.updateVersion();
  }

  // ---------- what the visitor can do ----------
  play(on = !this.now.playing) {
    const way = this.ways[this.now.piece];
    if (!way) return;
    if (!on) return this.tell({ playing: false });
    this.lead = null;
    const begin = () => { this.aside = { yaw: 0, pitch: 0, at: 0 }; this.tell({ mode: "tour", playing: true, led: false }); this.awake(); };
    if (this.now.mode === "above" && !this.real) return void this.enter(this.now.piece, undefined, "tour", this.now.t).then(begin);
    if (this.now.mode === "tour") {
      if (this.now.piece === this.pieces.length - 1 && this.now.t >= way.to - 0.05) return void this.enter(0, undefined, "tour").then(begin);
      return begin();
    }
    // step onto the way first, then follow it
    const n = way.nearest(this.pos.x, this.pos.z, this.pos.y, this.now.t), s = way.at(n.t);
    this.trip = { points: [this.pos.clone(), new T.Vector3(s.x, s.y, s.z)], whole: 0.5, done: 0, pace: 0.7, yaw: s.yaw, pitch: s.pitch, from: { yaw: this.yaw, pitch: this.pitch }, end: () => { this.tell({ t: n.t }); begin(); } };
    this.awake();
  }
  speed(x: number) { this.tell({ speed: x }); }
  /** Walk freely from here. */
  walk() {
    if (this.now.mode === "above" && !this.real) return void this.enter(this.now.piece, undefined, "walk", this.now.t);
    this.lead = null;
    this.tell({ mode: "walk", playing: false, led: false });
    this.awake();
  }
  above() {
    this.trip = null; this.lead = null;
    if (this.real) return this.tell({ mode: "above", playing: false, led: false });
    const b = this.ways[this.now.piece].bounds();
    this.orbit = { yaw: 0.5, tilt: 1.02, far: Math.max(5, Math.max(b.x1 - b.x0, b.z1 - b.z0) * 0.95 + 3), x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 };
    this.lid(true);
    this.tell({ mode: "above", playing: false, led: false });
    this.awake(1500);
  }
  /** Seconds of the film, from the bar below. */
  seek(piece: number, t: number) {
    if (piece !== this.now.piece) return void this.enter(piece, undefined, "tour", t);
    this.trip = null;
    this.aside = { yaw: 0, pitch: 0, at: 0 };
    if (this.now.mode === "above") return void this.enter(piece, undefined, "tour", t);
    this.tell({ t, mode: "tour" });
    this.awake();
  }
  room(id: string) {
    const r = this.rooms.find((x) => x.id === id);
    const i = r ? this.pieces.findIndex((p) => p.scan === r.scan && p.part === r.part) : -1;
    if (!r || i < 0) return;
    this.lead = null;
    const play = this.now.playing && this.now.mode === "tour";
    if (i !== this.now.piece || this.now.mode === "above") return void this.enter(i, undefined, play ? "tour" : "walk", play ? r.from : r.best);
    if (play) return this.seek(i, r.from);
    const way = this.ways[i], s = way.at(r.best);
    this.go(way.nearest(s.x, s.z, s.y, r.best).i, s.yaw, s.pitch);
  }
  spot(s: Spot) {
    const i = this.pieces.findIndex((p) => p.scan === s.scan && p.part === s.part);
    if (i < 0) return;
    if (i !== this.now.piece || this.now.mode === "above") return void this.enter(i, s, "walk");
    this.go(this.ways[i].nearest(s.p[0], s.p[2], s.p[1]).i, s.yaw, s.pitch, new T.Vector3(...s.p));
  }
  /** Where the visitor stands now. */
  here(): Spot {
    const p = this.pieces[this.now.piece], n = (v: number) => Math.round(v * 1000) / 1000;
    return { scan: p.scan, part: p.part, p: [n(this.pos.x), n(this.pos.y), n(this.pos.z)], yaw: n(this.yaw), pitch: n(this.pitch) };
  }
  /** The other side leads: go where they are. */
  follow(s: Spot | null) {
    if (!s) { this.lead = null; return this.tell({ led: false }); }
    const i = this.pieces.findIndex((p) => p.scan === s.scan && p.part === s.part);
    if (i < 0) return;
    this.lead = s;
    this.trip = null;
    if (i !== this.now.piece || this.now.mode === "above") { if (!this.now.veil) void this.enter(i, s, "walk"); }
    else this.tell({ led: true, mode: "walk", playing: false });
    this.awake(2000);
  }
  named(rooms: Room[]) { this.rooms = rooms; this.awake(); }
  /** A touch picks a point on something, instead of walking. */
  picks(f: ((p: P3 | null) => void) | null) { this.onPick = f; }
  zoomBy(k: number) { this.zoom = Math.max(0.45, Math.min(1.12, this.zoom * k)); this.size(); }
  retry() { this.meshes.clear(); void this.enter(this.now.piece); }

  private go(step: number, yaw: number | null, pitch = 0, last?: T.Vector3) {
    const way = this.ways[this.now.piece], n = way.nearest(this.pos.x, this.pos.z, this.pos.y, this.now.t);
    const route = n.far > 1.2 ? null : way.route(n.i, step);
    // no way was filmed between the two: change softly instead of walking through a wall
    if (!route) {
      const s = way.steps[step];
      return this.jump(() => { if (last) this.pos.copy(last); else this.pos.set(s.x, s.y, s.z); if (yaw !== null) { this.yaw = yaw; this.pitch = pitch; } this.trip = null; this.now = { ...this.now, t: s.t }; this.tell({ mode: "walk", playing: false, led: false }); });
    }
    const points = [this.pos.clone(), ...route.map((i) => { const s = way.steps[i]; return new T.Vector3(s.x, s.y, s.z); })];
    if (last) points.push(last);
    let whole = 0;
    for (let i = 1; i < points.length; i++) whole += points[i].distanceTo(points[i - 1]);
    // nobody waits long, however far it is
    this.trip = { points, whole: Math.max(0.01, whole), done: 0, pace: Math.max(1.3, whole / 3.2), yaw, pitch, from: { yaw: this.yaw, pitch: this.pitch } };
    this.tell({ mode: "walk", playing: false, led: false });
    this.awake();
  }

  /** The picture of now lies over the new place and fades away, like in a film. */
  private jump(there: () => void) {
    const c = this.over, box = this.canvas;
    this.paint(0, false);
    c.width = box.width; c.height = box.height;
    c.getContext("2d")?.drawImage(box, 0, 0);
    c.style.transition = "none"; c.style.opacity = "1";
    there();
    this.photos?.cut();
    this.awake(1200);
    // the drawing order of the new place comes a moment later
    clearTimeout(this.fading);
    this.fading = setTimeout(() => { c.style.transition = "opacity 650ms ease"; c.style.opacity = "0"; }, this.easy ? 260 : 140);
  }
  private over = document.createElement("canvas");
  private fading: ReturnType<typeof setTimeout> | undefined;

  /** A little name plate that stays on its thing. */
  mark(el: HTMLElement, piece: number, at: P3, reach = 6) {
    this.marks.set(el, { piece, at, reach });
    this.awake();
    return () => { this.marks.delete(el); };
  }

  /** A straight line between two points, over everything else. */
  rule(a: P3 | null, b: P3 | null) {
    if (this.line) { this.scene.remove(this.line); this.line.geometry.dispose(); this.line = null; }
    if (a && b) {
      this.line = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(...a), new T.Vector3(...b)]), new T.LineBasicMaterial({ color: 0xf7ce51, depthTest: false, depthWrite: false, transparent: true }));
      this.line.renderOrder = 1000;
      this.scene.add(this.line);
    }
    this.awake();
  }
  private line: T.Line | null = null;

  /** The point under the finger, on the thing itself. */
  point(x: number, y: number): P3 | null {
    if (!this.shown) return null;
    const mesh = this.shown, middle = this.ray(x, y).ray, d = this.photos?.hit(this.ray(x, y));
    if (d) { const p = middle.at(d, new T.Vector3()); return [p.x, p.y, p.z].map((v) => Math.round(v * 1000) / 1000) as P3; }
    const far = (dx: number, dy: number) => {
      const hits: { distance: number; point: T.Vector3; object: T.Object3D }[] = [];
      mesh.raycast(this.ray(x + dx, y + dy), hits);
      const d = hits.map((h) => h.distance).filter((v) => v > 0.25).sort((m, n) => m - n);
      // the first few points of a surface may be dust in front of it
      return d.find((v, i) => i + 1 < d.length && d[i + 1] - v < 0.08) ?? d[0];
    };
    // smooth things like a glass or a dark screen have gaps between their points: ask around
    for (const r of [0, 5, 12, 22]) {
      const d = (r ? [0, 1, 2, 3, 4, 5, 6, 7].map((k) => far(Math.cos((k * Math.PI) / 4) * r, Math.sin((k * Math.PI) / 4) * r)) : [far(0, 0)]).filter((v) => v !== undefined).sort((m, n) => m - n);
      if (d.length > (r ? 1 : 0)) { const p = middle.at(d[Math.floor(d.length / 2)], new T.Vector3()); return [p.x, p.y, p.z].map((v) => Math.round(v * 1000) / 1000) as P3; }
    }
    return null;
  }
  private ray(x: number, y: number) {
    const b = this.canvas.getBoundingClientRect(), ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2(((x - b.left) / b.width) * 2 - 1, 1 - ((y - b.top) / b.height) * 2), this.cam);
    return ray;
  }

  private tap(x: number, y: number) {
    if (this.onPick) return this.onPick(this.point(x, y));
    const way = this.ways[this.now.piece], ray = this.ray(x, y).ray, floor = this.pos.y - 1.5;
    if (this.now.mode === "above") {
      const k = ray.direction.y < -0.01 ? -ray.origin.y / ray.direction.y : 0, h = ray.at(k, new T.Vector3()), n = way.nearest(h.x, h.z);
      return void this.enter(this.now.piece, undefined, "walk", n.t);
    }
    this.lead = null;
    // a touch on the floor goes there; higher up it goes a few steps ahead
    const k = ray.direction.y < -0.06 ? (floor - ray.origin.y) / ray.direction.y : Infinity;
    const flat = Math.hypot(ray.direction.x, ray.direction.z) || 1, far = Math.min(k * flat, 7) || 2.5;
    const gx = this.pos.x + (ray.direction.x / flat) * Math.min(far, k === Infinity ? 2.6 : far), gz = this.pos.z + (ray.direction.z / flat) * Math.min(far, k === Infinity ? 2.6 : far);
    const h = way.hold(gx, gz, this.pos.y, this.now.t, this.real ? 0.1 : undefined), to = new T.Vector3(h.px, h.y, h.pz);
    if (to.distanceTo(this.pos) < 0.25) return;
    this.go(h.i, null, 0, to);
  }

  // ---------- hands ----------
  private hands() {
    const c = this.canvas, down = new Map<number, { x: number; y: number }>();
    let start = { x: 0, y: 0, at: 0 }, moved = false, pinch = 0;
    const on = <K extends keyof HTMLElementEventMap>(e: K, f: (e: HTMLElementEventMap[K]) => void) => { c.addEventListener(e, f, { passive: false }); this.off.push(() => c.removeEventListener(e, f)); };
    on("pointerdown", (e) => {
      c.setPointerCapture(e.pointerId);
      this.held = true;
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (down.size === 1) { start = { x: e.clientX, y: e.clientY, at: performance.now() }; moved = false; this.spin = { yaw: 0, pitch: 0 }; }
      else { moved = true; pinch = 0; }
      this.awake();
    });
    on("pointermove", (e) => {
      const a = down.get(e.pointerId);
      if (!a) return;
      const dx = e.clientX - a.x, dy = e.clientY - a.y;
      a.x = e.clientX; a.y = e.clientY;
      if (down.size === 2) {
        const [p, q] = [...down.values()], d = Math.hypot(p.x - q.x, p.y - q.y);
        if (pinch) { if (this.now.mode === "above") this.orbit.far = Math.max(3, Math.min(40, (this.orbit.far * pinch) / d)); else this.zoomBy(pinch / d); }
        pinch = d;
        return this.awake();
      }
      if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
      moved = true;
      // what is held stays under the finger
      const k = T.MathUtils.degToRad(this.cam.fov) / c.clientHeight;
      this.drag(dx * k, dy * k);
      this.spin = { yaw: dx * k * 60 * 0.35, pitch: dy * k * 60 * 0.35 };
    });
    const up = (e: PointerEvent) => {
      if (!down.delete(e.pointerId)) return;
      this.held = down.size > 0;
      if (e.type === "pointercancel") return;
      if (!moved && performance.now() - start.at < 450) { this.spin = { yaw: 0, pitch: 0 }; this.tap(e.clientX, e.clientY); }
      this.awake(900);
    };
    on("pointerup", up);
    on("pointercancel", up);
    on("wheel", (e) => {
      e.preventDefault();
      if (this.now.mode === "above") this.orbit.far = Math.max(3, Math.min(40, this.orbit.far * Math.exp(e.deltaY * 0.001)));
      else if (e.ctrlKey) this.zoomBy(Math.exp(e.deltaY * 0.004));
      else { this.free(); this.wheel = Math.max(-1.6, Math.min(1.6, this.wheel - e.deltaY * 0.004)); }
      this.awake();
    });
    const typing = () => { const a = document.activeElement; return a instanceof HTMLElement && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); };
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing() || document.querySelector("[role=dialog]")) return;
      const known = /^(Arrow(Up|Down|Left|Right)|Key[WASD])$/.test(e.code);
      if (known) { this.keys.add(e.code); e.preventDefault(); this.awake(); }
      if (e.code === "Space" && !(document.activeElement instanceof HTMLButtonElement)) { e.preventDefault(); if (!e.repeat) this.play(); }
    };
    const left = (e: KeyboardEvent) => this.keys.delete(e.code), away = () => this.keys.clear();
    addEventListener("keydown", key); addEventListener("keyup", left); addEventListener("blur", away);
    this.off.push(() => { removeEventListener("keydown", key); removeEventListener("keyup", left); removeEventListener("blur", away); });
  }
  private wheel = 0;
  /** Seconds since the last picture; the tour keeps its pace on slow machines. */
  private long = 0;
  private drag(dx: number, dy: number) {
    if (this.now.mode === "above") { this.orbit.yaw -= dx * 2.2; this.orbit.tilt = Math.max(0.25, Math.min(1.5, this.orbit.tilt + dy * 2.2)); return this.awake(); }
    if (this.lead) this.follow(null);
    if (this.trip) { this.trip.yaw = null; this.trip.from = { yaw: this.yaw, pitch: this.pitch }; }
    if (this.now.mode === "tour" && this.now.playing) { this.aside.yaw += dx; this.aside.pitch = Math.max(-1.1, Math.min(1.1, this.aside.pitch + dy)); this.aside.at = performance.now(); }
    else { this.yaw += dx; this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch + dy)); if (this.now.mode === "tour") this.tell({ mode: "walk" }); }
    this.awake();
  }
  /** The visitor takes over. */
  private free() {
    if (this.lead) this.follow(null);
    if (this.now.mode === "tour") this.tell({ mode: "walk", playing: false });
    this.trip = null;
  }

  // ---------- every picture ----------
  /** Slow graphics: a little less for every point while moving, everything when still. */
  private easy = false;
  private sharp = false;
  private ease() { this.easy = true; this.fine(false); }
  private fine(on: boolean) {
    this.sharp = on;
    this.spark.maxStdDev = this.easy && !on ? 2.1 : this.small ? Math.sqrt(6) : Math.sqrt(8);
    this.spark.minAlpha = this.easy && !on ? 0.006 : 0.5 / 255; // more would make the picture darker while moving
  }
  awake(ms = 600) { this.wake = Math.max(this.wake, performance.now() + ms); }
  private size(wake = true) {
    const b = this.canvas.parentElement;
    if (!b || this.drawing || !b.clientWidth || !b.clientHeight) return;
    const w = b.clientWidth, h = b.clientHeight, r = this.pieces[this.now.piece]?.r;
    this.gl.setPixelRatio(this.sharp ? Math.min(devicePixelRatio || 1, this.real ? 2 : 1.25) : this.ratio);
    this.gl.setSize(w, h, false);
    this.cam.aspect = w / h;
    // about as wide as the film saw; a phone held upright sees more up and down
    const seen = Math.tan(T.MathUtils.degToRad((r?.fov ?? 58) / 2)), deg = (v: number) => T.MathUtils.radToDeg(Math.atan(v)) * 2;
    // with real pictures never wider than the lens: everything on the screen is sharp
    const base = r?.lens ? Math.max(44, deg(Math.min(seen, (seen * r.shape) / (w / h)) * 0.93)) : w >= h ? Math.max(50, Math.min(66, (r?.fov ?? 58) + 4)) : 76;
    this.cam.fov = Math.min(95, base * this.zoom);
    this.cam.updateProjectionMatrix();
    if (wake) this.awake();
  }

  /** The points first, then the film's pictures over them. */
  private paint(dt: number, still: boolean) {
    const p = this.now.mode === "above" && !this.real ? null : this.photos;
    if (p) {
      const t = this.now.t, v = this.now.playing ? this.now.speed : 1;
      if (p.update(this.cam, dt, still, this.now.playing ? [t + 0.4 * v, t + 0.8 * v, t + 1.2 * v] : still ? [t - 0.5, t + 0.5] : [])) this.awake(300);
    }
    if (p?.any) this.behind(); else this.gl.render(this.scene, this.cam);
    p?.draw(this.gl, this.cam);
  }

  /** Behind the film's pictures the points may be coarse: they are drawn small and
   *  stretched, so that weak graphics keep their strength for the pictures. */
  private behind() {
    const full = this.gl.getPixelRatio(), k = Math.min(1, this.coarse / full), w = Math.max(2, Math.round(this.canvas.width * k)), h = Math.max(2, Math.round(this.canvas.height * k));
    if (k > 0.95) return this.gl.render(this.scene, this.cam);
    if (!this.pane || this.pane.t.image.width !== w || this.pane.t.image.height !== h) {
      this.pane?.t.dispose(); this.pane?.m.dispose();
      const t = new T.FramebufferTexture(w, h);
      t.minFilter = t.magFilter = T.LinearFilter;
      const m = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { map: { value: t } }, vertexShader: "varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: "uniform sampler2D map; varying vec2 v; void main() { gl_FragColor = vec4(texture2D(map, v).rgb, 1.0); }" });
      const q = new T.Mesh(new T.PlaneGeometry(2, 2), m), scene = new T.Scene();
      q.frustumCulled = false;
      scene.add(q);
      this.pane = { t, m, scene };
    }
    // in a corner of the screen, not in a picture of its own: there Spark mixes its colours differently
    const { t, scene } = this.pane;
    this.gl.setViewport(0, 0, w / full, h / full);
    this.gl.render(this.scene, this.cam);
    this.gl.copyFramebufferToTexture(t, new T.Vector2(0, 0));
    this.gl.setViewport(0, 0, this.canvas.width / full, this.canvas.height / full);
    this.gl.render(scene, this.cam);
  }
  private pane: { t: T.FramebufferTexture; m: T.ShaderMaterial; scene: T.Scene } | null = null;
  /** How fine the points are drawn. */
  private get coarse() { return this.easy ? (this.sharp ? 0.8 : 0.4) : 1; }

  private step = (at: number) => {
    if (this.dead) return;
    this.frame = requestAnimationFrame(this.step);
    const dt = Math.min(0.1, (at - this.last) / 1000);
    this.long = Math.min(0.3, (at - this.last) / 1000);
    this.last = at;
    const busy = this.now.playing || !!this.trip || !!this.lead || this.keys.size > 0 || this.push.ahead || this.push.side || this.push.turn || Math.abs(this.wheel) > 0.01 || Math.abs(this.spin.yaw) > 0.002;
    if (this.drawing || !this.shown || document.hidden) return;
    if (!busy && at > this.wake) {
      // standing still: once more in full
      if (this.easy && !this.sharp && this.now.ready && !this.now.veil && this.now.mode !== "above") { this.fine(true); this.size(false); this.paint(0, true); this.plates(); }
      return;
    }
    if (this.sharp) { this.fine(false); this.size(false); }
    if (busy) this.awake(400);
    this.move(dt, at);
    this.paint(dt, !busy);
    this.plates();
    // too slow for this machine: draw a little coarser, never the other way back and forth
    this.slow = this.slow * 0.95 + dt * 0.05;
    if (this.now.ready && !this.now.veil && this.slow > 0.028 && busy && (!this.easy || this.ratio > (this.real ? 0.8 : 0.5))) { if (!this.easy) this.ease(); else this.ratio = Math.max(this.real ? 0.8 : 0.5, this.ratio * 0.85); this.slow = 0.016; this.size(); }
    if (at - this.told > 90) { this.told = at; this.report(!!busy); }
  };

  private move(dt: number, at: number) {
    const way = this.ways[this.now.piece];
    if (this.now.mode === "above" && this.real) return;
    if (this.now.mode === "above") {
      const o = this.orbit, k = this.key();
      o.yaw -= (this.push.turn + k.turn + k.side) * dt * 1.4 + this.spin.yaw * dt * 2;
      o.far = Math.max(3, Math.min(40, o.far * Math.exp(-(this.push.ahead + k.ahead) * dt)));
      this.fade(dt);
      this.cam.position.set(o.x + Math.sin(o.yaw) * Math.cos(o.tilt) * o.far, Math.sin(o.tilt) * o.far + 0.8, o.z + Math.cos(o.yaw) * Math.cos(o.tilt) * o.far);
      this.cam.up.set(0, 1, 0);
      this.cam.lookAt(o.x, 0.8, o.z);
      return;
    }
    if (this.lead) {
      const k = 1 - Math.exp(-dt * 5), l = this.lead;
      this.pos.lerp(new T.Vector3(...l.p), k);
      this.yaw += turnTo(this.yaw, l.yaw) * k;
      this.pitch = mix(this.pitch, l.pitch, k);
    } else if (this.trip) this.ride(dt);
    else if (this.now.mode === "tour") {
      let t = this.now.t;
      if (this.now.playing) {
        const old = way.at(t).shot;
        t += this.long * this.now.speed;
        if (t >= way.to) {
          t = way.to;
          if (this.now.piece + 1 < this.pieces.length) { if (!this.now.veil) void this.enter(this.now.piece + 1, undefined, "tour"); }
          else this.tell({ playing: false });
        }
        if (t < way.to && way.at(t).shot !== old) return this.jump(() => { this.now = { ...this.now, t }; this.move(0, at); });
        this.now = { ...this.now, t };
      }
      const s = way.at(t);
      if (at - this.aside.at > 2600) { const k = Math.exp(-dt * 1.3); this.aside.yaw *= k; this.aside.pitch *= k; }
      this.pos.set(s.x, s.y, s.z);
      this.yaw = s.yaw + this.aside.yaw;
      this.pitch = Math.max(-1.25, Math.min(1.25, s.pitch + this.aside.pitch));
    } else this.feet(dt, way);
    this.cam.position.copy(this.pos);
    this.cam.rotation.set(this.pitch, this.yaw, 0, "YXZ");
  }
  private key() {
    const d = (a: string, b: string) => (this.keys.has(a) ? 1 : 0) - (this.keys.has(b) ? 1 : 0);
    return { ahead: Math.max(-1, Math.min(1, d("KeyW", "KeyS") + d("ArrowUp", "ArrowDown"))), side: d("KeyD", "KeyA"), turn: d("ArrowLeft", "ArrowRight") };
  }
  private fade(dt: number) { const k = Math.exp(-dt * 6); this.spin.yaw *= k; this.spin.pitch *= k; }

  private feet(dt: number, way: Way) {
    const k = this.key();
    this.yaw += (this.push.turn + k.turn) * dt * 1.5 + this.spin.yaw * dt;
    this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch + this.spin.pitch * dt));
    this.fade(dt);
    const ahead = this.push.ahead + k.ahead + this.wheel * 2, side = this.push.side + k.side;
    this.wheel *= Math.exp(-dt * 5);
    if (Math.abs(ahead) < 0.01 && Math.abs(side) < 0.01) return this.rest(dt);
    this.hand = performance.now();
    const v = 1.35 * dt, s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const x = this.pos.x + (-s * ahead + c * side) * v, z = this.pos.z + (-c * ahead - s * side) * v;
    const h = way.hold(x, z, this.pos.y, this.now.t, this.real ? 0.1 : undefined);
    // where the filmed way bends, the arrow leads along it and the look follows
    if (this.real && Math.abs(ahead) > 0.01 && Math.hypot(h.px - this.pos.x, h.pz - this.pos.z) < v * 0.6) {
      const d = way.along(h.t, -s * ahead, -c * ahead, ahead > 0), g = way.at(h.t + d.way * v * d.pace), f = 1 - Math.exp(-dt * 8);
      this.pos.set(mix(this.pos.x, g.x, f), mix(this.pos.y, g.y, f), mix(this.pos.z, g.z, f));
      if (!this.push.turn && !k.turn && !this.held) this.yaw += turnTo(this.yaw, g.yaw) * (1 - Math.exp(-dt * 2));
      this.now = { ...this.now, t: g.t };
      return;
    }
    // along the edge of what was filmed one is led on, not stopped
    this.pos.set(h.px, mix(this.pos.y, h.y, 1 - Math.exp(-dt * 6)), h.pz);
    this.now = { ...this.now, t: h.t };
  }

  /** Hands off: glide the last bit to where this look was filmed, and never keep
   *  looking at a side that nobody filmed. */
  private rest(dt: number) {
    const now = performance.now();
    if (this.held || this.push.turn || this.keys.size || Math.abs(this.spin.yaw) > 0.05) this.hand = now;
    if (!this.photos?.any || this.onPick || now - this.hand < 350) { if (this.photos?.any && !this.onPick) this.awake(700); return; }
    const b = this.photos.best(this.pos, this.yaw, this.pitch);
    if (!b) return;
    const k = 1 - Math.exp(-dt * 3.2), far = this.pos.distanceTo(b.at), turn = turnTo(this.yaw, b.yaw), off = Math.max(Math.abs(turn), Math.abs(this.pitch - b.pitch) * 0.8), bare = off > (this.back ? 0.04 : 0.2);
    this.back = bare;
    if (far < 0.004 && !bare) return;
    this.pos.lerp(b.at, k);
    if (bare) { this.yaw += turn * k; this.pitch = mix(this.pitch, b.pitch, k); }
    this.awake(300);
  }
  private hand = 0;
  /** The look goes back to what was filmed. */
  private back = false;
  private held = false;

  private ride(dt: number) {
    const r = this.trip!;
    r.done = Math.min(r.whole, r.done + r.pace * dt);
    const k = steady(r.done / r.whole);
    let left = k * r.whole, i = 1;
    while (i < r.points.length - 1 && left > r.points[i].distanceTo(r.points[i - 1])) { left -= r.points[i].distanceTo(r.points[i - 1]); i++; }
    const a = r.points[i - 1], b = r.points[i], l = a.distanceTo(b);
    this.pos.lerp(l > 1e-6 ? a.clone().lerp(b, Math.min(1, left / l)) : b, r.done >= r.whole ? 1 : 1 - Math.exp(-dt * 12));
    if (r.yaw !== null) {
      // look where you go, and turn to the best view while arriving
      const d = turnTo(r.from.yaw, r.yaw);
      this.yaw = r.from.yaw + d * k;
      this.pitch = mix(r.from.pitch, r.pitch, k);
    }
    if (r.done >= r.whole) { this.trip = null; const n = this.ways[this.now.piece].nearest(this.pos.x, this.pos.z, this.pos.y, this.now.t); this.now = { ...this.now, t: n.t }; r.end?.(); }
  }

  private plates() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, v = new T.Vector3();
    for (const [el, m] of this.marks) {
      v.set(...m.at);
      const far = v.distanceTo(this.cam.position);
      v.project(this.cam);
      const on = m.piece === this.now.piece && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && (far < m.reach || this.now.mode === "above") && !this.now.veil;
      el.style.visibility = on ? "visible" : "hidden";
      if (on) el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
    }
  }

  private report(moving: boolean) {
    const p = this.pieces[this.now.piece], way = this.ways[this.now.piece], n = (v: number) => Math.round(v * 100) / 100;
    if (this.now.mode === "above") return this.tell({ moving, unseen: false, door: null });
    const t = this.now.mode === "tour" ? this.now.t : way.nearest(this.pos.x, this.pos.z, this.pos.y, this.now.t).t;
    const door = !this.now.playing && this.now.piece + 1 < this.pieces.length && way.to - t < 1.2 ? this.now.piece + 1 : !this.now.playing && this.now.piece > 0 && t - way.from < 1.2 ? this.now.piece - 1 : null;
    const next = { t: n(t), room: roomAt(this.rooms, p.scan, p.part, t)?.id ?? null, x: n(this.pos.x), z: n(this.pos.z), yaw: n(this.yaw), pitch: n(this.pitch), moving, door, unseen: this.now.mode === "walk" && !this.trip && way.unseen(this.pos.x, this.pos.z, this.yaw) > 1.15 };
    this.tell(next);
  }

  /** Another part of the home: through the door that ends this one. */
  through(i: number) { const back = i < this.now.piece; void this.enter(i, undefined, "walk", back ? this.ways[i].to : undefined); }

  dispose() {
    this.dead = true;
    this.photos?.dispose();
    this.pane?.t.dispose(); this.pane?.m.dispose();
    cancelAnimationFrame(this.frame);
    this.off.forEach((f) => f());
    this.seen.clear();
    for (const m of this.meshes.values()) void m.then((x) => x.dispose()).catch(() => {});
    this.gl.dispose();
  }
}
