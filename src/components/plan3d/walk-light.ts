import { createContext } from "react";
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import type { FloorPlan } from "@/lib/types";
import { wallPieces, type Heights } from "./model";
import { SLICES, windowLight } from "./window-light";
import { skyAccessGLSL, type SkyAccess } from "./sky-access";
import { floorLight } from "./floor-light";

/** One reflected view per occupied storey, shared by all polished floors. */
export class FloorReflection {
  private readonly mirror = new Reflector(new THREE.BufferGeometry(), { multisample: 0 });
  private readonly uniforms = {
    floorView: { value: null as THREE.Texture | null },
    floorProjection: { value: new THREE.Matrix4() },
    viewer: { value: new THREE.Vector3() },
    floorReady: { value: false },
    floorLight: { value: null as THREE.DataTexture | null },
    floorArea: { value: new THREE.Vector4() },
    daylight: { value: 1 },
  };
  private readonly facing = new THREE.Vector3();
  private readonly size = new THREE.Vector2();
  private readonly group = new THREE.Group();

  readonly windows: THREE.DataTexture;

  constructor(readonly elevation: number, plan: FloorPlan, readonly ceiling: number, heights: Heights) {
    const light = floorLight(plan);
    this.windows = windowLight(wallPieces(plan, { ...heights, wall: ceiling }, ceiling), light.area, ceiling);
    this.uniforms.floorLight.value = light.map;
    this.uniforms.floorArea.value = light.area;
    // Offset the clipping plane above the finish to exclude the floor itself.
    this.mirror.rotation.x = -Math.PI / 2;
    this.mirror.position.y = elevation + 0.016;
    this.mirror.updateMatrixWorld();
    const { texture } = this.mirror.getRenderTarget();
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
  }

  get lighting() {
    return this.uniforms;
  }

  /** Only patch materials owned by this scene. Three still computes Fresnel,
   * roughness, direct highlights, normal mapping and diffuse light. */
  bind(m: THREE.MeshStandardMaterial) {
    const before = m.onBeforeCompile.bind(m);
    const key = m.customProgramCacheKey();
    m.customProgramCacheKey = () => key + "|floor-reflection";
    m.onBeforeCompile = (shader, renderer) => {
      before(shader, renderer);
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = "varying vec3 floorPoint;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>", "$&\n floorPoint = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      shader.fragmentShader = `
        varying vec3 floorPoint;
        uniform mat4 floorProjection;
        uniform sampler2D floorView;
        uniform vec3 viewer;
        uniform bool floorReady;
        uniform sampler2D floorLight;
        uniform vec4 floorArea;
        uniform float daylight;
      ` + shader.fragmentShader.replace("#include <lights_fragment_maps>", `
        #include <lights_fragment_maps>
        #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
          // The six cameras that meter bounced light still use the room probe.
          if (floorReady && distance(viewer, cameraPosition) < 0.001) {
            vec4 at = floorProjection * vec4(floorPoint, 1.0);
            vec2 uv = at.xy / max(0.001, at.w) * 0.5 + 0.5;
            vec3 n = transformNormalByInverseViewMatrix(normal, viewMatrix);
            uv += n.xz * 0.011;
            vec2 edge = min(uv, 1.0 - uv);
            float amount = smoothstep(0.0, 0.04, min(edge.x, edge.y)) *
              (1.0 - smoothstep(0.27, 0.58, material.roughness));
            float mip = clamp(10.0 * material.roughness - 0.7, 0.0, 5.5);
            vec3 reflected = textureLod(floorView, uv, mip).rgb;
            // The mirror camera sees the sky through the window before the
            // eye adapts to the room. Preserve its brighter highlights.
            float daylightGain = 1. + daylight * smoothstep(0.27, 1.2, dot(reflected, vec3(0.21, 0.72, 0.07))) * 1.6;
            reflected *= daylightGain;
            radiance = mix(radiance, reflected, amount);
            #ifdef USE_CLEARCOAT
              float coatMip = clamp(12.0 * material.clearcoatRoughness - 0.65, 0.0, 5.5);
              clearcoatRadiance = mix(clearcoatRadiance, textureLod(floorView, uv, coatMip).rgb * daylightGain * 1.5, amount);
            #endif
          }
        #endif
      `).replace("#include <aomap_fragment>", `
        #include <aomap_fragment>
        vec2 planUv = (vec2(floorPoint.x, -floorPoint.z) - floorArea.xy) * floorArea.zw;
        vec2 lightAtFoot = texture2D(floorLight, planUv).rg;
        reflectedLight.indirectDiffuse *= lightAtFoot.r;
        reflectedLight.indirectDiffuse += diffuseColor.rgb * lightAtFoot.g * lightAtFoot.r *
          daylight * vec3(0.061, 0.077, 0.092);
        reflectedLight.indirectSpecular *= sqrt(lightAtFoot.r);
      `);
    };
  }

  draw(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, moving: boolean) {
    if (scene.userData.takingPhoto) return;
    const u = this.uniforms;
    u.daylight.value = 1 - (scene.userData.night ?? 0);
    u.floorReady.value = false;
    u.floorView.value = null;
    if (camera.position.y <= this.mirror.position.y ||
        camera.getWorldDirection(this.facing).y >= Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) return;
    const target = this.mirror.getRenderTarget();
    gl.getDrawingBufferSize(this.size);
    const scale = Math.min(0.65, (moving ? 864 : 1400) / Math.max(this.size.x, this.size.y));
    target.setSize(Math.max(1, Math.round(this.size.x * scale)), Math.max(1, Math.round(this.size.y * scale)));
    // The reflector is deliberately absent from the scene. Render its clipped
    // camera once here, outside the main pass, to prevent recursive reflections.
    const mirror = this.mirror;
    const current = gl.getRenderTarget(), auto = gl.shadowMap.autoUpdate, xr = gl.xr.enabled;
    try {
      mirror.onBeforeRender(gl, scene, camera, mirror.geometry, mirror.material as THREE.Material, this.group);
      const view = mirror.getReflectionCamera(camera);
      u.floorProjection.value.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
      u.viewer.value.copy(camera.position);
      u.floorView.value = target.texture;
      u.floorReady.value = true;
    } finally {
      gl.xr.enabled = xr;
      gl.shadowMap.autoUpdate = auto;
      gl.setRenderTarget(current);
    }
  }

  dispose() {
    this.windows.dispose();
    this.uniforms.floorLight.value?.dispose();
    this.mirror.geometry.dispose();
    this.mirror.dispose();
  }
}

export const WalkFloor = createContext<FloorReflection | null>(null);

/** Restore fine detail after antialiasing, with local contrast limits so a
 * bright window or a thin grille cannot put a halo on its neighbours. */
export function walkOutput(camera: THREE.Camera, depth: THREE.DepthTexture, normals: THREE.Texture, floor: FloorReflection | null, access: SkyAccess | null) {
  const pass = new OutputPass();
  const step = new THREE.Vector2();
  pass.setSize = (w, h) => { step.set(1 / Math.max(1, w), 1 / Math.max(1, h)); };
  pass.uniforms.pixelStep = { value: step };
  // Reuse the depth already captured for ambient occlusion. Window light
  // and contact shading stay anchored in metres as the viewer turns or zooms.
  const light = floor?.lighting;
  Object.assign(pass.uniforms, {
    viewDepth: { value: depth },
    ...access?.uniforms,
    viewNormals: { value: normals },
    windows: { value: floor?.windows },
    rows: { value: SLICES },
    inset: { value: 0.5 / ((floor?.windows.image.height ?? SLICES) / SLICES) },
    eyeToWorld: { value: camera.matrixWorld },
    clipToEye: { value: camera.projectionMatrixInverse },
    ...(light && { roomLight: light.floorLight, roomArea: light.floorArea, sunLevel: light.daylight }),
    levels: { value: new THREE.Vector2(floor?.elevation, floor?.ceiling) },
  });
  pass.material.fragmentShader = pass.material.fragmentShader
    .replace("uniform sampler2D tDiffuse;", `$&
      uniform vec2 pixelStep;
      uniform sampler2D viewDepth;
      uniform sampler2D viewNormals;
      ${access ? skyAccessGLSL : ""}
      uniform sampler2D windows;
      uniform float rows;
      uniform float inset;
      uniform mat4 eyeToWorld;
      uniform mat4 clipToEye;
      uniform vec2 levels;
      uniform sampler2D roomLight;
      uniform vec4 roomArea;
      uniform float sunLevel;`)
    .replace("// tone mapping", `
      vec3 c = gl_FragColor.rgb;
      vec3 a = texture2D(tDiffuse, vUv + vec2(pixelStep.x, 0.)).rgb;
      vec3 b = texture2D(tDiffuse, vUv - vec2(pixelStep.x, 0.)).rgb;
      vec3 d = texture2D(tDiffuse, vUv + vec2(0., pixelStep.y)).rgb;
      vec3 e = texture2D(tDiffuse, vUv - vec2(0., pixelStep.y)).rgb;
      vec3 blur = (a + b + d + e) * 0.25;
      vec3 limit = 0.045 * min(c, blur);
      gl_FragColor.rgb = c + clamp((c - blur) * 0.32, -limit, limit);
      float depth = texture2D(viewDepth, vUv).r;
      vec4 viewPoint = clipToEye * vec4(vec3(vUv, depth) * 2. - 1., 1.);
      vec3 world = (eyeToWorld * (viewPoint / max(viewPoint.w, 0.0001))).xyz;
      ${floor ? `
        vec2 here = (vec2(world.x, -world.z) - roomArea.xy) * roomArea.zw;
        vec2 edge = min(here, 1. - here);
        float inside = smoothstep(-0.035, 0., min(edge.x, edge.y));
        float h = world.y - levels.x;
        float below = levels.y - h;
        vec2 light = texture2D(roomLight, here).rg;
        float foot = (1. - light.r) * exp(-max(0., h) * 4.5);
        float cornice = (1. - light.r) * exp(-max(0., below) * 5.0);
        // Trilinear interpolation in the precomputed daylight field. Sample
        // inside the room, away from the wall's opposite face.
        vec3 N = mat3(eyeToWorld) * (texture2D(viewNormals, vUv).xyz * 2. - 1.);
        vec2 uv = here + vec2(N.x, -N.z) * 0.083 * roomArea.zw;
        float slice = clamp(h * rows / levels.y - 0.5, 0., rows - 1.);
        uv.y = (clamp(uv.y, inset, 1. - inset) + floor(slice)) / rows;
        vec4 field = mix(texture2D(windows, uv), texture2D(windows, uv + vec2(0., 1./rows)), fract(slice));
        float cosine = dot(N, (field.rgb * 255. - 128.) / 127.);
        float skylight = field.a * (0.28 + 0.88 * max(0., cosine)) * sunLevel;
        vec3 bounce = vec3(1.005, 0.98, 0.942) - 0.45 * foot - 0.27 * cornice +
          skylight * vec3(1.4, 1.8, 2.36);
        gl_FragColor.rgb *= mix(vec3(1.), bounce, inside * smoothstep(-0.08, 0., min(h, below)));
        // The eye is adapted to a lit room. Outdoor objects seen through
        // windows are brighter and cooler than the interior light probe.
        float outside = 1. - smoothstep(-0.10, -0.01, min(edge.x, edge.y));
        gl_FragColor.rgb *= 1. + outside * sunLevel * vec3(2.65, 3.42, 3.47);
        gl_FragColor.rgb += vec3(0.026, 0.048, 0.047) * outside * sunLevel;
      ` : `
        ${access ? `
        vec3 n = mat3(eyeToWorld) * (texture2D(viewNormals, vUv).xyz * 2. - 1.);
        float sky = skyVisibility(world, n);
        float deep = 1. - smoothstep(0.08, 0.65, dot(c, vec3(0.21, 0.72, 0.07)));
        gl_FragColor.rgb *= mix(vec3(1.), vec3(0.80, 0.785, 0.761) - 0.42 * deep, 1. - sky);
        ` : ""}
        // The white balance for warm interior lamps is too blue in open shade.
        // Mid-tone contrast in linear light. Leave the sky and highlights alone.
        float luma = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        float surface = 1. - smoothstep(90., 140., distance(eyeToWorld[3].xyz, world));
        gl_FragColor.rgb *= mix(vec3(1.), vec3(1.09, 1.075, 0.989) *
          mix(0.86, 1.08, smoothstep(0.025, 0.45, luma)), surface);
      `}
    `);
  return pass;
}
