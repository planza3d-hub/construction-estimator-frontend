import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

// Visibility of the upper hemisphere around the plot. Unlike screen-space
// shadows this includes overhangs, cars and trees behind the camera. Each
// direction is drawn only when the model changes. The camera can then move
// freely and the light field still costs just two filtered texture reads.
const SIDE = 112;
const ROWS = 8;
const SIZE = SIDE * ROWS;
const MAP = 384;
const VIEWS = 16;

export class SkyAccess {
  private readonly shadow = new THREE.WebGLRenderTarget(MAP, MAP, {
    depthTexture: new THREE.DepthTexture(MAP, MAP), format: THREE.RedFormat,
  });
  private readonly field = new THREE.WebGLRenderTarget(SIZE, SIZE, {
    depthBuffer: false, type: THREE.HalfFloatType,
  });
  private readonly camera = new THREE.OrthographicCamera();
  private readonly solid = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  private readonly centre = new THREE.Vector3();
  private readonly direction = new THREE.Vector3();
  private readonly projection = new THREE.Matrix4();
  private readonly radius: number;
  private readonly integrate: FullScreenQuad;
  private index = 0;
  readonly uniforms = {
    access: { value: this.field.texture },
    accessOrigin: { value: new THREE.Vector3() },
    accessSpan: { value: new THREE.Vector3() },
    accessAmount: { value: 0 },
  };

  constructor(box: THREE.Box3) {
    const size = box.getSize(this.uniforms.accessSpan.value);
    box.getCenter(this.centre);
    size.x = Math.max(12, size.x + 14);
    size.z = Math.max(12, size.z + 14);
    size.y = Math.max(8, size.y + 4);
    this.uniforms.accessOrigin.value.copy(this.centre).addScaledVector(size, -0.5);
    const r = this.radius = size.length() * 0.51;
    Object.assign(this.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: r * 5 });
    this.camera.updateProjectionMatrix();
    this.integrate = new FullScreenQuad(new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, transparent: true,
      premultipliedAlpha: true, toneMapped: false,
      uniforms: { accessOrigin: this.uniforms.accessOrigin, accessSpan: this.uniforms.accessSpan, skyMatrix: { value: this.projection }, ray: { value: this.direction }, heights: { value: this.shadow.depthTexture } },
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: /* glsl */ `
        uniform mat4 skyMatrix;
        uniform vec3 accessOrigin, accessSpan, ray;
        uniform sampler2D heights;
        void main(){
          vec2 cell = gl_FragCoord.xy / ${SIDE}.;
          vec2 tile = floor(cell);
          float y = (dot(tile, vec2(1., ${ROWS}.)) + 0.5) / ${ROWS*ROWS}.;
          vec3 p = accessOrigin + vec3(fract(cell.x), y, fract(cell.y)) * accessSpan;
          vec3 uv = (skyMatrix * vec4(p, 1.)).xyz * 0.5 + 0.5;
          float open = smoothstep(-0.00045, 0., texture2D(heights, uv.xy).r - uv.z);
          gl_FragColor = vec4(ray, 1.) * (open / ${VIEWS}.);
        }`,
    }));
  }

  reset() {
    this.index = 0;
    this.uniforms.accessAmount.value = 0;
  }

  update(gl: THREE.WebGLRenderer, scene: THREE.Scene) {
    if (this.index >= VIEWS || scene.userData.takingPhoto) return;
    const target = gl.getRenderTarget(), auto = gl.autoClear, due = gl.shadowMap.needsUpdate;
    const override = scene.overrideMaterial, background = scene.background;
    const hidden: THREE.Mesh[] = [];
    scene.traverseVisible(item => {
      if (item instanceof THREE.Mesh && (!item.castShadow || item.material.transparent || item.material.alphaTest > 0)) {
        item.visible = false;
        hidden.push(item);
      }
    });
    try {
      gl.autoClear = false;
      gl.shadowMap.needsUpdate = false;
      scene.overrideMaterial = this.solid;
      scene.background = null;
      if (!this.index) {
        const clear = gl.getClearColor(new THREE.Color()), alpha = gl.getClearAlpha();
        gl.setRenderTarget(this.field);
        gl.setClearColor(0, 0);
        gl.clear();
        gl.setClearColor(clear, alpha);
      }
      for (let n = 0; n < 2 && this.index < VIEWS; n++, this.index++) {
        const a = 2.39996323 * this.index, y = (this.index + 0.5) / VIEWS;
        const h = Math.sqrt(1 - y*y);
        this.direction.set(h * Math.cos(a), y, h * Math.sin(a));
        this.camera.position.copy(this.centre).addScaledVector(this.direction, 3 * this.radius);
        this.camera.lookAt(this.centre);
        this.camera.updateMatrixWorld();
        this.projection.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
        gl.setRenderTarget(this.shadow);
        gl.clearDepth();
        gl.render(scene, this.camera);
        gl.setRenderTarget(this.field);
        this.integrate.render(gl);
      }
      if (this.index === VIEWS) this.uniforms.accessAmount.value = 1;
      scene.userData.redraw = Math.max(2, scene.userData.redraw ?? 0);
    } finally {
      for (const item of hidden) item.visible = true;
      scene.overrideMaterial = override;
      scene.background = background;
      gl.autoClear = auto;
      gl.shadowMap.needsUpdate = due;
      gl.setRenderTarget(target);
    }
  }

  dispose() {
    this.solid.dispose();
    this.shadow.dispose();
    this.field.dispose();
    (this.integrate.material as THREE.ShaderMaterial).dispose();
    this.integrate.dispose();
  }
}

export const skyAccessGLSL = /* glsl */ `
  uniform sampler2D access;
  uniform vec3 accessOrigin, accessSpan;
  uniform float accessAmount;
  vec4 skySlice(vec2 uv, float layer) {
    vec2 tile = vec2(mod(layer, ${ROWS}.), floor(layer / ${ROWS}.));
    return texture2D(access, (tile + clamp(uv, 0.005, 0.995)) / ${ROWS}.);
  }
  float skyVisibility(vec3 world, vec3 n) {
    vec3 p = (world - accessOrigin) / accessSpan;
    vec3 edge = min(p, 1. - p);
    float blend = smoothstep(0.01, 0.12, min(edge.x, min(edge.y, edge.z)));
    p += n * vec3(1.05/${SIDE}., 1.1/${ROWS*ROWS}., 1.05/${SIDE}.);
    float layer = clamp(p.y * ${ROWS*ROWS}. - 0.5, 0., ${ROWS*ROWS-1}.);
    vec4 field = mix(skySlice(p.xz, floor(layer)), skySlice(p.xz, ceil(layer)), fract(layer));
    float visibility = field.a + 0.66 * dot(n, field.rgb - vec3(0., 0.5 * field.a, 0.));
    return mix(1., smoothstep(0., 0.82, visibility), blend * accessAmount);
  }
`;
