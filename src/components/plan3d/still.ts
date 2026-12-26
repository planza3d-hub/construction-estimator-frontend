// A finer picture while nothing moves: the same view is drawn several times,
// each a fraction of a pixel apart and with other random shadow samples, and
// averaged. Grain in soft shadows and stairs along edges disappear.
import * as THREE from "three";
import type { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import type { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

/** How many pictures make one still. */
export const STILL = 16;

function halton(i: number, base: number) {
  let f = 1;
  let r = 0;
  for (let k = i; k > 0; k = Math.floor(k / base)) {
    f /= base;
    r += f * (k % base);
  }
  return r;
}

const vertexShader = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 1.0, 1.0 ); }";

export class StillPicture {
  /** Pictures in the average so far. */
  n = 0;
  private sum: THREE.WebGLRenderTarget | null = null;
  private next: THREE.WebGLRenderTarget | null = null;
  private readonly noise: THREE.Texture[];
  private readonly mix = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { a: { value: null }, b: { value: null }, t: { value: 1 } },
      vertexShader,
      fragmentShader: "varying vec2 vUv; uniform sampler2D a; uniform sampler2D b; uniform float t; void main() { gl_FragColor = mix( texture2D( a, vUv ), texture2D( b, vUv ), t ); }",
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.NoBlending,
    }),
  );

  constructor(
    private readonly gl: THREE.WebGLRenderer,
    private readonly composer: EffectComposer,
    private readonly ao: GTAOPass,
  ) {
    // the same random pattern, moved along: other samples for the same pixel
    const first = ao.gtaoMaterial.uniforms.tNoise.value as THREE.DataTexture;
    const { data, width, height } = first.image as { data: Uint8Array; width: number; height: number };
    this.noise = Array.from({ length: STILL }, (_, k) => {
      if (k === 0) return first;
      const moved = new Uint8Array(data.length);
      const by = (k * 7) % (width * height);
      for (let i = 0; i < width * height; i++) moved.set(data.subarray(i * 4, i * 4 + 4), ((i + by) % (width * height)) * 4);
      const t = new THREE.DataTexture(moved, width, height);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.needsUpdate = true;
      return t;
    });
  }

  /** Draws one more picture into the average and shows it. */
  add(camera: THREE.PerspectiveCamera) {
    const { gl, composer, ao } = this;
    const { width, height } = composer.readBuffer;
    if (!this.sum || !this.next || this.sum.width !== width || this.sum.height !== height) {
      this.sum?.dispose();
      this.next?.dispose();
      const make = () => new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, depthBuffer: false });
      this.sum = make();
      this.next = make();
      this.n = 0;
    }
    const k = this.n % STILL;
    camera.setViewOffset(width, height, halton(k + 1, 2) - 0.5, halton(k + 1, 3) - 0.5, width, height);
    ao.gtaoMaterial.uniforms.tNoise.value = this.noise[k];
    ao.pdMaterial.uniforms.index.value = k % 4;
    composer.renderToScreen = false;
    composer.render();
    composer.renderToScreen = true;
    camera.clearViewOffset();
    ao.gtaoMaterial.uniforms.tNoise.value = this.noise[0];
    ao.pdMaterial.uniforms.index.value = 0;

    this.n++;
    const u = (this.mix.material as THREE.ShaderMaterial).uniforms;
    u.a.value = this.sum.texture;
    u.b.value = composer.readBuffer.texture;
    u.t.value = 1 / this.n;
    gl.setRenderTarget(this.next);
    this.mix.render(gl);
    [this.sum, this.next] = [this.next, this.sum];
    u.b.value = this.sum.texture;
    u.t.value = 1;
    gl.setRenderTarget(null);
    this.mix.render(gl);
  }

  dispose() {
    this.sum?.dispose();
    this.next?.dispose();
    this.noise.slice(1).forEach((t) => t.dispose());
    (this.mix.material as THREE.ShaderMaterial).dispose();
    this.mix.dispose();
  }
}
