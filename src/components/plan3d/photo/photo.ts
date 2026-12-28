// Takes a photo of the 3D scene the way light really works: many thousand
// rays for every point, added up in small tiles so the page stays usable.
// The picture is there after a moment and gets finer until it is done.
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { isSky, readScene, type PhotoData } from "./scene-data";
import { clean, develop, divide, fullScreen, gather, spread, trace } from "./shaders";

/** Brightness of the sky as a lamp, by day and by night. */
const SKY = { day: 1.15, night: 0.05 };
/** Hidden light strips are thin; this makes them as strong as real ones. */
const STRIP = 7;
/** The lamp in the middle of a room stands for all its small ones; here those shine themselves. */
const LAMP = 0.55;
/** Milliseconds of work given to the graphics card at a time. */
const SLICE = 32;
/** Rounds that only look: sharp edges and patterns at full size cost little. */
const LOOKS = 16;
/** Seconds a photo may take; a slow card works out the light on fewer points. */
const PATIENCE = 75;

export interface PhotoOptions {
  width: number;
  height: number;
  /** Seen from a room: daylight is looked for at the windows. */
  inside: boolean;
  /** Rays per point at most. */
  rays: number;
}

export interface PhotoState {
  /** 0 to 1. */
  done: number;
  rays: number;
}

/** Something added up tile by tile. */
interface Layer {
  sums: THREE.WebGLRenderTarget;
  width: number;
  height: number;
  look: boolean;
  pass: number;
  until: number;
  x: number;
  y: number;
  side: number;
}

/** Built into the processor instead of a card of its own. */
export function weakCard(gl: THREE.WebGLRenderer): boolean {
  const card = gl.getContext();
  const info = card.getExtension("WEBGL_debug_renderer_info");
  const name = String(card.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : card.RENDERER));
  return !/NVIDIA|GeForce|Radeon (RX|Pro)|Arc\b|Apple/i.test(name);
}

export class Photo {
  private data: PhotoData | null = null;
  private sky: THREE.WebGLCubeRenderTarget | null = null;
  private began = 0;
  /** Points per millisecond, as planned with. */
  private speed = 0;
  /** The view at full size: colours and shapes, without light. */
  private readonly fine: Layer;
  /** The light, on as many points as the card manages in time. */
  private light: Layer | null = null;
  private rooms: { a: THREE.WebGLRenderTarget; b: THREE.WebGLRenderTarget; shape: THREE.WebGLRenderTarget } | null = null;
  private readonly shape: THREE.WebGLRenderTarget;
  private readonly lit: THREE.WebGLRenderTarget;
  private readonly print: THREE.WebGLRenderTarget;
  private readonly meter = new THREE.WebGLRenderTarget(64, 36, { type: THREE.FloatType, depthBuffer: false });
  private readonly quads: Record<"trace" | "gather" | "divide" | "clean" | "spread" | "develop", FullScreenQuad>;
  private stop = false;
  private busy = false;
  /** Brighter or darker than measured, 1 = as measured. */
  brightness = 1;
  /** Made on a small graphics chip: slower, and a little softer. */
  readonly weak: boolean;

  constructor(
    private readonly gl: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    readonly options: PhotoOptions,
  ) {
    const { width, height } = options;
    this.weak = weakCard(gl);
    this.fine = this.layer(width, height, true, LOOKS);
    this.shape = this.sheet(width, height);
    this.lit = this.sheet(width, height);
    this.print = this.sheet(width, height, THREE.UnsignedByteType);
    const quad = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, add = false) =>
      new FullScreenQuad(
        new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3, vertexShader: fullScreen, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false,
          ...(add ? { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, transparent: true } : { blending: THREE.NoBlending }),
        }),
      );
    const of = (...names: string[]) => Object.fromEntries(names.map((n) => [n, { value: null as unknown }]));
    this.quads = {
      trace: quad(trace, { ...of("nodes", "nodeCount", "triangles", "corners", "materials", "pictures", "lamps", "sources", "sky", "lampCount", "glowCount", "paneCount", "pass"), look: { value: false }, bounces: { value: 6 }, lampUp: { value: 1 }, lampGain: { value: 1 }, clouds: { value: 0 }, skyLight: { value: 1 }, glowGain: { value: STRIP }, fogColor: { value: new THREE.Color() }, size: { value: new THREE.Vector2() }, cameraWorld: { value: new THREE.Matrix4() }, cameraBack: { value: new THREE.Matrix4() } }, true),
      gather: quad(gather, of("light", "color")),
      divide: quad(divide, of("a", "light")),
      clean: quad(clean, { ...of("light", "shape", "gap"), strength: { value: 3 } }),
      spread: quad(spread, of("light", "coarse", "shape")),
      develop: quad(develop, { ...of("light", "color", "count"), exposure: { value: 1 }, white: { value: new THREE.Color(1, 1, 1) }, raw: { value: false } }),
    };
  }

  private sheet(width: number, height: number, type: THREE.TextureDataType = THREE.HalfFloatType) {
    return new THREE.WebGLRenderTarget(width, height, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, type });
  }

  private layer(width: number, height: number, look: boolean, until: number): Layer {
    const type = this.gl.extensions.has("EXT_float_blend") ? THREE.FloatType : THREE.HalfFloatType;
    const sums = new THREE.WebGLRenderTarget(width, height, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, type, count: 3 });
    this.aside(() => {
      const { gl } = this;
      const old = { color: gl.getClearColor(new THREE.Color()), alpha: gl.getClearAlpha() };
      gl.setRenderTarget(sums);
      gl.setClearColor(0x000000, 0);
      gl.clear(true, false, false);
      gl.setClearColor(old.color, old.alpha);
    });
    sums.scissorTest = true;
    return { sums, width, height, look, pass: 0, until, x: 0, y: 0, side: 64 };
  }

  private uniforms(q: keyof Photo["quads"]) {
    return (this.quads[q].material as THREE.ShaderMaterial).uniforms;
  }

  /** Runs `f` without disturbing how the live view draws. */
  private aside(f: () => void) {
    const { gl } = this;
    const before = { target: gl.getRenderTarget(), clear: gl.autoClear };
    gl.autoClear = false;
    f();
    gl.setRenderTarget(before.target);
    gl.autoClear = before.clear;
  }

  /** The sky all around, and how strongly it lights things. */
  private lookUp(): number {
    const { gl, scene, camera } = this;
    const hidden: THREE.Object3D[] = [];
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh && o.visible && !isSky(o)) {
        o.visible = false;
        hidden.push(o);
      }
    });
    const take = (size: number, type: THREE.TextureDataType) => {
      const target = new THREE.WebGLCubeRenderTarget(size, { type });
      const eye = new THREE.CubeCamera(1, 6000, target);
      camera.getWorldPosition(eye.position);
      eye.update(gl, scene);
      return target;
    };
    const shadows = gl.shadowMap.needsUpdate;
    this.sky = take(1024, THREE.HalfFloatType);
    const small = take(16, THREE.FloatType);
    gl.shadowMap.needsUpdate = shadows;
    for (const o of hidden) o.visible = true;
    // mean brightness of the upper half
    let [sum, n] = [0, 0];
    const buf = new Float32Array(16 * 16 * 4);
    for (let face = 0; face < 6; face++) {
      if (face === 3) continue;
      gl.readRenderTargetPixels(small, 0, 0, 16, 16, buf, face);
      for (let i = 0; i < 256; i++) {
        if (face !== 2 && Math.floor(i / 16) < 8) continue;
        sum += Math.min(4, 0.2126 * buf[i * 4] + 0.7152 * buf[i * 4 + 1] + 0.0722 * buf[i * 4 + 2]);
        n++;
      }
    }
    small.dispose();
    const night = (scene.userData.night as number | undefined) ?? 0;
    return (SKY.day + (SKY.night - SKY.day) * night) / Math.max(0.02, sum / n);
  }

  /** Reads the scene and builds the programs. False when stopped or nothing is there. */
  async prepare(): Promise<boolean> {
    const { gl, scene, camera, options } = this;
    // small graphics chips lose their pace with a long list per point
    const program = this.quads.trace.material as THREE.ShaderMaterial;
    if (this.weak) program.defines.NO_STACK = 1;
    camera.updateMatrixWorld();
    // what the picture is about: a few steps ahead in a room, before a house where the view meets the ground
    const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const line = new THREE.Vector3(0, 0, -1).transformDirection(camera.matrixWorld);
    const away = options.inside ? 2 : Math.min(60, Math.max(12, line.y < -0.02 ? (eye.y - 1) / -line.y : 20));
    const ahead = eye.clone().addScaledVector(line, away);
    // the photo may have another shape than the window
    const lens = camera.clone();
    lens.aspect = options.width / options.height;
    lens.clearViewOffset();
    lens.updateProjectionMatrix();
    const inView = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(lens.projectionMatrix, camera.matrixWorldInverse));
    this.data = await readScene(gl, scene, options.inside, this.weak, ahead, away, inView, () => this.stop);
    if (this.stop || !this.data) return false;
    const u = this.uniforms("trace");
    this.aside(() => {
      u.skyLight.value = this.lookUp();
    });
    camera.updateMatrixWorld();
    (u.cameraWorld.value as THREE.Matrix4).copy(camera.matrixWorld);
    (u.cameraBack.value as THREE.Matrix4).copy(lens.projectionMatrixInverse);
    if (scene.fog) (u.fogColor.value as THREE.Color).copy(scene.fog.color);
    const { data: d } = this;
    u.nodes.value = d.nodes;
    u.triangles.value = d.triangles;
    u.corners.value = d.corners;
    u.materials.value = d.materials;
    u.pictures.value = d.pictures.texture;
    u.lamps.value = d.lamps;
    u.sources.value = d.sources;
    u.sky.value = this.sky!.texture;
    for (const k of ["nodeCount", "lampCount", "glowCount", "paneCount"] as const) u[k].value = d[k];
    u.pass.value = 0;
    u.lampUp.value = options.inside ? 0.04 : 1;
    u.clouds.value = Math.max(0, 0.85 - 2 * ((scene.userData.night as number | undefined) ?? 0));
    u.lampGain.value = options.inside ? LAMP : 1;
    const holder = new THREE.Scene();
    for (const q of Object.values(this.quads)) holder.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), q.material as THREE.Material));
    await gl.compileAsync(holder, camera);
    if (this.stop) return false;
    await this.measure();
    return !this.stop;
  }

  /** Draws one tile and waits for the card without holding up the page. Returns the milliseconds it took. */
  private async tile(l: Layer): Promise<number> {
    const { gl } = this;
    const card = gl.getContext() as WebGL2RenderingContext;
    const start = performance.now();
    this.aside(() => {
      const u = this.uniforms("trace");
      u.pass.value = l.pass;
      u.look.value = l.look;
      (u.size.value as THREE.Vector2).set(l.width, l.height);
      l.sums.scissor.set(l.x, l.y, Math.min(l.side, l.width - l.x), Math.min(l.side, l.height - l.y));
      gl.setRenderTarget(l.sums);
      this.quads.trace.render(gl);
    });
    const fence = card.fenceSync(card.SYNC_GPU_COMMANDS_COMPLETE, 0);
    card.flush();
    do await new Promise((r) => setTimeout(r));
    while (!this.stop && fence && card.clientWaitSync(fence, 0, 0) === card.TIMEOUT_EXPIRED);
    if (fence) card.deleteSync(fence);
    return performance.now() - start;
  }

  /** Finds out how quick the card is and plans the photo so that nobody has to wait too long. */
  private async measure() {
    const { width, height } = this.options;
    const probe = this.layer(width, height, false, 1);
    // the first tile only gets the program going
    probe.side = 8;
    await this.tile(probe);
    // a sleepy card wakes up while it works: larger tiles until one takes a moment
    let speed = 0;
    probe.side = 64;
    for (const [x, y] of [[0.45, 0.35], [0.2, 0.5], [0.6, 0.6], [0.3, 0.6], [0.5, 0.45], [0.1, 0.4]]) {
      [probe.x, probe.y] = [Math.round(width * x), Math.round(height * y)];
      const points = Math.min(probe.side, width - probe.x) * Math.min(probe.side, height - probe.y);
      const time = await this.tile(probe);
      if (this.stop) break;
      speed = Math.max(speed, points / Math.max(1, time - 2)); // points per millisecond
      if (time > 600) break;
      if (time < 60) probe.side = Math.min(1024, probe.side * 2);
    }
    probe.sums.dispose();
    if (this.stop) return;
    this.plan(speed);
  }

  /** On how many points the light is worked out, and how often. `speed`: points per millisecond. */
  private plan(speed: number) {
    const { width, height, rays } = this.options;
    const slow = speed < 1500;
    // on a slow card the third bounce is the last; the rest hardly shows
    this.uniforms("trace").bounces.value = slow ? 3 : 6;
    const budget = speed * PATIENCE * 1000;
    const all = width * height;
    const k = Math.sqrt(Math.min(1, Math.max(0.045, budget / 72 / all)));
    const [w, h] = [Math.round(width * k), Math.round(height * k)];
    this.light?.sums.dispose();
    for (const t of Object.values(this.rooms ?? {})) t.dispose();
    this.light = this.layer(w, h, false, Math.round(Math.min(rays, Math.max(48, budget / (w * h)))));
    this.speed = speed;
    // tiles that keep the card busy for a moment from the start
    const side = Math.sqrt(speed * SLICE);
    this.light.side = Math.max(32, Math.min(Math.max(w, h), Math.round(side)));
    if (!this.fine.pass) this.fine.side = Math.max(64, Math.min(Math.max(width, height), Math.round(side * 1.6)));
    this.rooms = { a: this.sheet(w, h), b: this.sheet(w, h), shape: this.sheet(w, h) };
  }

  /** Works until enough rays are added up. `show` gets the picture as it stands every now and then. */
  async run(show: (picture: ImageData, state: PhotoState) => void): Promise<void> {
    const { fine } = this;
    let light: Layer | null = this.light;
    if (!light) return;
    let shown = 0;
    let worked = 0;
    let plans = 0;
    this.began = performance.now();
    while (!this.stop && light.pass < light.until) {
      // the look of things runs along with the first rounds of light
      const l: Layer = fine.pass < fine.until && fine.pass <= light.pass * 2 ? fine : light;
      const took = await this.tile(l);
      if (this.stop) return;
      if (l === light) worked += took;
      l.x += l.side;
      if (l.x >= l.width) [l.x, l.y] = [0, l.y + l.side];
      if (l.y < l.height) continue;
      // a new round may use other tiles; within one they must fit together
      l.pass++;
      if (l === light && plans < 3 && light.pass === 2) {
        // cards wake up slowly, or were busy: plan again when the first guess was far off
        const speed = (light.width * light.height * 2) / worked;
        plans++;
        worked = 0;
        if (speed > this.speed * 2.2 || speed < this.speed / 2.2) {
          this.plan(speed);
          light = this.light as Layer;
          this.began = performance.now();
          continue;
        }
      }
      // slower than it seemed (another program is busy): good enough is good enough
      if (light.pass >= 40 && performance.now() - this.began > PATIENCE * 2500) light.until = light.pass;
      l.y = 0;
      l.side = Math.max(32, Math.min(Math.max(l.width, l.height), Math.round(l.side * Math.sqrt(Math.min(4, Math.max(0.3, SLICE / Math.max(4, took)))))));
      const now = performance.now();
      if (!light.pass || (light.pass < light.until && now - shown < (light.pass < 12 ? 900 : 2500))) continue;
      const picture = await this.picture();
      if (this.stop) return;
      if (picture) show(picture, { done: light.pass / light.until, rays: light.pass });
      shown = performance.now();
    }
  }

  /** The cleaned picture as it is now. */
  async picture(): Promise<ImageData | null> {
    const { gl, light, fine, rooms } = this;
    if (this.stop || this.busy || !light?.pass || !fine.pass || !rooms) return null;
    this.busy = true;
    const { width, height } = this.options;
    try {
      this.aside(() => {
        const step = (q: keyof Photo["quads"], to: THREE.WebGLRenderTarget, values: Record<string, unknown>) => {
          const u = this.uniforms(q);
          for (const [k, v] of Object.entries(values)) u[k].value = v;
          gl.setRenderTarget(to);
          this.quads[q].render(gl);
        };
        const [sum, color, shape] = light.sums.textures;
        const [count, paint, form] = fine.sums.textures;
        step("divide", rooms.shape, { a: shape, light: sum });
        step("divide", this.shape, { a: form, light: count });
        step("gather", rooms.a, { light: sum, color });
        let [from, to] = [rooms.a, rooms.b];
        for (const gap of [1, 2, 4, 8, 16]) {
          step("clean", to, { light: from.texture, shape: rooms.shape.texture, gap });
          [from, to] = [to, from];
        }
        step("spread", this.lit, { light: from.texture, coarse: rooms.shape.texture, shape: this.shape.texture });
        step("develop", this.meter, { light: this.lit.texture, color: paint, count, raw: true });
        const buf = new Float32Array(64 * 36 * 4);
        gl.readRenderTargetPixels(this.meter, 0, 0, 64, 36, buf);
        this.balance(buf);
        step("develop", this.print, { exposure: this.exposure(buf) * this.brightness, raw: false });
      });
      const out = new Uint8Array(width * height * 4);
      await gl.readRenderTargetPixelsAsync(this.print, 0, 0, width, height, out);
      return new ImageData(new Uint8ClampedArray(out.buffer), width, height);
    } finally {
      this.busy = false;
    }
  }

  /** White balance: takes back a good part of the lamps' yellow, as a camera does. */
  private balance(points: Float32Array) {
    const sum = [0, 0, 0];
    for (let i = 0; i < points.length; i += 4) {
      const l = 0.2126 * points[i] + 0.7152 * points[i + 1] + 0.0722 * points[i + 2];
      // strong colours belong to things, not to the light
      const [top, low] = [Math.max(points[i], points[i + 1], points[i + 2]), Math.min(points[i], points[i + 1], points[i + 2])];
      if (l < 0.02 || low < top * 0.35) continue;
      for (let k = 0; k < 3; k++) sum[k] += points[i + k] / l;
    }
    const mid = (sum[0] + sum[1] + sum[2]) / 3;
    const k = this.options.inside ? 0.42 : 0.3;
    const w = sum.map((v) => (mid > 0 ? Math.min(1.5, Math.max(0.7, mid / v)) ** k : 1));
    (this.uniforms("develop").white.value as THREE.Color).setRGB(w[0], w[1], w[2]);
  }

  /** Like the light meter of a camera: the middle tones come out in the middle. */
  private exposure(points: Float32Array): number {
    const all: number[] = [];
    for (let i = 0; i < points.length; i += 4) all.push(0.2126 * points[i] + 0.7152 * points[i + 1] + 0.0722 * points[i + 2]);
    const mean = Math.exp(all.reduce((sum, l) => sum + Math.log(Math.max(0.004, l)), 0) / all.length);
    if (!this.options.inside) return Math.min(1.5, Math.max(0.55, 0.36 / mean));
    // white kitchens and bathrooms keep their marble: the bright parts stay below pure white
    const bright = all.sort((p, q) => p - q)[Math.floor(all.length * 0.8)];
    return Math.min(4, Math.max(0.35, Math.min(0.4 / mean, 0.8 / Math.max(0.01, bright))));
  }

  dispose() {
    this.stop = true;
    this.data?.dispose();
    this.sky?.dispose();
    [this.fine.sums, this.light?.sums, this.rooms?.a, this.rooms?.b, this.rooms?.shape, this.shape, this.lit, this.print, this.meter].forEach((t) => t?.dispose());
    for (const q of Object.values(this.quads)) {
      (q.material as THREE.Material).dispose();
      q.dispose();
    }
  }
}
