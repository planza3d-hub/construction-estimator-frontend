// Light that changes softly: blends the reflected light of two rooms on the
// graphics card, and redraws only the shadows of lamps that moved.
import * as THREE from "three";

/** Asks for new shadows: of one lamp, or of everything. They are drawn with the next picture. */
export function wantShadows(scene: THREE.Scene, lamp?: THREE.Light) {
  const due = scene.userData.shadows as Set<THREE.Light> | "all" | undefined;
  if (!lamp) scene.userData.shadows = "all";
  else if (due !== "all") scene.userData.shadows = (due ?? new Set<THREE.Light>()).add(lamp);
}

/** Call right before drawing: tells the renderer which shadows are due. */
export function dueShadows(gl: THREE.WebGLRenderer, scene: THREE.Scene) {
  const due = scene.userData.shadows as Set<THREE.Light> | "all" | undefined;
  if (!due) return;
  scene.userData.shadows = undefined;
  scene.traverse((o) => {
    const l = o as THREE.DirectionalLight;
    if (!l.isLight || !l.castShadow || !l.shadow) return;
    l.shadow.autoUpdate = false;
    l.shadow.needsUpdate = due === "all" || due.has(l);
  });
  gl.shadowMap.needsUpdate = true;
}

/** Draws one of the six sides of a surrounding picture. */
export function drawSide(gl: THREE.WebGLRenderer, scene: THREE.Scene, rig: THREE.CubeCamera, side: number) {
  if (rig.coordinateSystem !== gl.coordinateSystem) {
    rig.coordinateSystem = gl.coordinateSystem;
    rig.updateCoordinateSystem();
  }
  rig.updateMatrixWorld();
  const before = gl.getRenderTarget();
  const picture = rig.renderTarget.texture;
  // the smaller copies are made once, with the last side
  picture.mipmapsAutoUpdate = side === 5;
  gl.setRenderTarget(rig.renderTarget, side);
  gl.render(scene, rig.children[side] as THREE.PerspectiveCamera);
  gl.setRenderTarget(before);
  picture.mipmapsAutoUpdate = true;
  if (side === 5) picture.needsPMREMUpdate = true;
}

type Filtered = THREE.CubeTexture & { isPMREMTexture?: boolean };

/** Mixes two filtered surroundings of the same size, level by level. */
export class LightMixer {
  private readonly box: THREE.Mesh<THREE.BoxGeometry, THREE.ShaderMaterial>;
  private readonly camera = new THREE.CubeCamera(1, 10, null as unknown as THREE.WebGLCubeRenderTarget);
  private out: THREE.WebGLCubeRenderTarget | null = null;
  private old: THREE.WebGLCubeRenderTarget | null = null;

  constructor(private readonly gl: THREE.WebGLRenderer) {
    this.box = new THREE.Mesh(
      new THREE.BoxGeometry(5, 5, 5),
      new THREE.ShaderMaterial({
        uniforms: { a: { value: null }, b: { value: null }, t: { value: 0 }, lod: { value: 0 } },
        vertexShader: THREE.ShaderChunk.cube_vert,
        fragmentShader: "varying vec3 vWorldDirection; uniform samplerCube a; uniform samplerCube b; uniform float t; uniform float lod; void main() { vec3 n = normalize( vWorldDirection ); gl_FragColor = vec4( mix( textureLod( a, n, lod ).rgb, textureLod( b, n, lod ).rgb, t ), 1.0 ); }",
        side: THREE.BackSide,
        blending: THREE.NoBlending,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
  }

  /** What lights the scene; always the same picture, so nothing else has to change. */
  get texture() {
    return this.out?.texture ?? null;
  }

  private like(a: THREE.WebGLCubeRenderTarget) {
    const t = new THREE.WebGLCubeRenderTarget(a.width, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: false, type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false });
    t.texture.mipmaps = (a.texture.mipmaps as { width: number; height: number }[]).map((m) => ({ width: m.width, height: m.height })) as typeof t.texture.mipmaps;
    t.texture.name = "room light";
    (t.texture as Filtered).isPMREMTexture = true;
    return t;
  }

  private draw(to: THREE.WebGLCubeRenderTarget, a: THREE.Texture, b: THREE.Texture, t: number) {
    const u = this.box.material.uniforms;
    u.a.value = a;
    u.b.value = b;
    u.t.value = t;
    this.camera.renderTarget = to;
    for (let lod = 0; lod < to.texture.mipmaps!.length; lod++) {
      const size = to.width >> lod;
      u.lod.value = lod;
      this.camera.activeMipmapLevel = lod;
      to.viewport.set(0, 0, size, size);
      this.camera.update(this.gl, this.box as unknown as THREE.Scene);
    }
    to.viewport.set(0, 0, to.width, to.height);
  }

  /** Keeps what is shown now as the start of the next blend. */
  begin(first: THREE.WebGLCubeRenderTarget) {
    if (!this.out || !this.old) {
      this.out = this.like(first);
      this.old = this.like(first);
      this.draw(this.out, first.texture, first.texture, 0);
    }
    this.draw(this.old, this.out.texture, this.out.texture, 0);
  }

  /** From what was shown at `begin` (0) to `next` (1). */
  blend(next: THREE.WebGLCubeRenderTarget, t: number) {
    if (this.out && this.old) this.draw(this.out, this.old.texture, next.texture, t);
  }

  dispose() {
    this.out?.dispose();
    this.old?.dispose();
    this.out = this.old = null;
    this.box.geometry.dispose();
    this.box.material.dispose();
  }
}

/** Slow start and slow end. */
export const ease = (t: number) => t * t * (3 - 2 * t);
