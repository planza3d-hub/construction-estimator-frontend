// Turns what is on screen into tables the light calculation can read: all
// triangles in one search tree, one row per material, the surface pictures in
// one stack, the lamps, the glowing strips and the window panes.
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { growLeaves, type Crown } from "./leaves";
import { buildTree } from "./tree";

export const FLAG = { glass: 1, noShadow: 2, pane: 4, glow: 8, cutout: 16, cloth: 32, leaf: 64, glazing: 128 } as const;
/** Values per row of the material table (texels of four). */
export const ROW = 6;

export interface PhotoData {
  nodes: THREE.DataTexture;
  nodeCount: number;
  triangles: THREE.DataTexture;
  corners: THREE.DataTexture;
  materials: THREE.DataTexture;
  pictures: THREE.WebGLArrayRenderTarget;
  /** References to the scene's own textures. Never dispose these with the photo. */
  largeMaps: (THREE.Texture | null)[];
  lamps: THREE.DataTexture;
  lampCount: number;
  /** Glowing triangles first, then window panes. */
  sources: THREE.DataTexture;
  glowCount: number;
  paneCount: number;
  count: number;
  dispose: () => void;
}

const pause = () => new Promise<void>((r) => setTimeout(r));

const table = (data: Float32Array<ArrayBuffer>, width: number, height: number) => {
  const t = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
};

/** Light laid over a surface to imitate a bounce; the calculation makes the real one. */
const imitation = (m: THREE.Material) => m.blending === THREE.AdditiveBlending || (m instanceof THREE.MeshBasicMaterial && m.transparent) || m instanceof THREE.ShaderMaterial;
/** The dome or sheet behind everything. */
export const isSky = (o: THREE.Object3D) => o instanceof THREE.Mesh && !Array.isArray(o.material) && ((o.material as THREE.Material) instanceof THREE.ShaderMaterial || (o.material as THREE.Material).side === THREE.BackSide) && o.scale.x > 500;

function visibleMeshes(root: THREE.Object3D, out: THREE.Mesh[] = []): THREE.Mesh[] {
  if (!root.visible) return out;
  if (root instanceof THREE.Mesh && !isSky(root)) out.push(root);
  for (const c of root.children) visibleMeshes(c, out);
  return out;
}

/** Unit direction in 32 bits. */
function packNormal(x: number, y: number, z: number): number {
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let [a, b] = [x / s, y / s];
  if (z < 0) [a, b] = [(1 - Math.abs(b)) * (a >= 0 ? 1 : -1), (1 - Math.abs(a)) * (b >= 0 ? 1 : -1)];
  const q = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * 32767) & 0xffff;
  return ((q(b) << 16) | q(a)) >>> 0;
}

type Standard = THREE.MeshPhysicalMaterial;

/** Copies the surface pictures into one stack: colours in one layer, relief and gloss in another. */
class Pictures {
  readonly largeMaps: (THREE.Texture | null)[] = [null, null, null, null];
  readonly layers: { color?: THREE.Texture; pot?: string; normal?: THREE.Texture; bump?: THREE.Texture; scale: number; rough?: THREE.Texture }[] = [];
  private readonly known = new Map<string, number>();

  private add(key: string, layer: (typeof this.layers)[number]) {
    let i = this.known.get(key);
    if (i === undefined) {
      this.known.set(key, (i = this.layers.length));
      this.layers.push(layer);
    }
    return i;
  }
  color(m: Standard) {
    const pot = m.userData.pot as string | undefined;
    // Read large surface colours at native resolution. Reuse the live GPU
    // textures instead of making every layer in the array 2K.
    const image = m.map?.image as { width?: number } | undefined;
    if (!pot && m.map && (image?.width ?? 0) >= 2048) {
      const found = this.largeMaps.indexOf(m.map);
      const slot = found >= 0 ? found : this.largeMaps.indexOf(null);
      if (slot >= 0) {
        this.largeMaps[slot] = m.map;
        return -2 - slot; // -1 means no map
      }
    }
    return m.map?.image ? this.add(`c|${m.map.uuid}|${pot ?? ""}`, { color: m.map, pot, scale: 1 }) : -1;
  }
  detail(m: Standard) {
    const [normal, bump, rough] = [m.normalMap ?? undefined, m.normalMap ? undefined : (m.bumpMap ?? undefined), m.roughnessMap ?? undefined];
    if (!normal && !bump && !rough) return -1;
    return this.add(`d|${normal?.uuid}|${bump?.uuid}|${rough?.uuid}|${bump ? m.bumpScale : 1}`, { normal, bump, rough, scale: bump ? m.bumpScale : 1 });
  }

  draw(gl: THREE.WebGLRenderer): THREE.WebGLArrayRenderTarget {
    const size = this.layers.length > 60 ? 512 : 1024;
    const target = new THREE.WebGLArrayRenderTarget(size, size, Math.max(1, this.layers.length), { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    const none = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    none.needsUpdate = true;
    const quad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: { a: { value: none }, rough: { value: none }, kind: { value: 0 }, scale: { value: 1 }, pot: { value: new THREE.Color() }, potted: { value: false }, texel: { value: 1 / size } },
        vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 1.0, 1.0 ); }",
        fragmentShader: /* glsl */ `
          varying vec2 vUv; uniform sampler2D a; uniform sampler2D rough; uniform int kind; uniform float scale; uniform vec3 pot; uniform bool potted; uniform float texel;
          void main() {
            if ( kind == 0 ) {
              vec4 c = texture2D( a, vUv );
              if ( potted ) c.rgb = mix( c.rgb, pot * clamp( dot( c.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) / 0.2, 0.0, 1.15 ), smoothstep( 0.1, 0.24, c.r - c.b ) );
              gl_FragColor = vec4( sqrt( c.rgb ), c.a );
              return;
            }
            vec3 n = vec3( 0.5, 0.5, 1.0 );
            if ( kind == 1 ) n = texture2D( a, vUv ).rgb;
            if ( kind == 2 ) {
              float x = texture2D( a, vUv + vec2( texel, 0.0 ) ).r - texture2D( a, vUv - vec2( texel, 0.0 ) ).r;
              float y = texture2D( a, vUv + vec2( 0.0, texel ) ).r - texture2D( a, vUv - vec2( 0.0, texel ) ).r;
              n = normalize( vec3( - x * scale, - y * scale, 1.0 ) ) * 0.5 + 0.5;
            }
            gl_FragColor = vec4( n, texture2D( rough, vUv ).g );
          }`,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        blending: THREE.NoBlending,
      }),
    );
    const u = (quad.material as THREE.ShaderMaterial).uniforms;
    const before = gl.getRenderTarget();
    this.layers.forEach((l, i) => {
      u.kind.value = l.color ? 0 : l.normal ? 1 : l.bump ? 2 : 3;
      u.a.value = l.color ?? l.normal ?? l.bump ?? none;
      u.rough.value = l.rough ?? none;
      u.scale.value = l.scale;
      u.potted.value = !!l.pot;
      if (l.pot) (u.pot.value as THREE.Color).set(l.pot);
      gl.setRenderTarget(target, i);
      quad.render(gl);
    });
    gl.setRenderTarget(before);
    (quad.material as THREE.ShaderMaterial).dispose();
    quad.dispose();
    none.dispose();
    return target;
  }
}

function materialRow(m: THREE.Material, cast: boolean, pics: Pictures, inside: boolean): { row: number[]; flags: number } {
  const s = m as Standard;
  const basic = m instanceof THREE.MeshBasicMaterial;
  const clear = m.transparent && m.opacity < 0.99;
  const glow = !basic && !m.userData.reflectedGlow && s.emissive && s.emissiveIntensity >= 0.5 ? s.emissive.clone().multiplyScalar(s.emissiveIntensity) : null;
  const lit = !!glow && Math.max(glow.r, glow.g, glow.b) > 0.01;
  const rough = basic ? 1 : (s.roughness ?? 1);
  let flags = 0;
  if (clear && rough < 0.3) flags |= FLAG.glass;
  if (clear && rough >= 0.3) flags |= FLAG.cloth;
  if (!cast) flags |= FLAG.noShadow;
  if (clear && (m.userData.pane || m.userData.reflecting === "glass")) flags |= FLAG.glazing;
  if (inside && m.userData.pane) flags |= FLAG.pane;
  if (lit) flags |= FLAG.glow;
  if (m.alphaTest > 0 || (m.transparent && !clear && s.map)) flags |= FLAG.cutout;
  const c = s.color?.clone() ?? new THREE.Color(1, 1, 1);
  const map = s.map ?? s.normalMap ?? s.bumpMap;
  // under a real sky the painted green would look like plastic
  if (s.map?.name === "leaf") c.multiply(new THREE.Color(1.12, 0.86, 0.8));
  if (s.map?.name === "grass") c.multiply(new THREE.Color(1.18, 0.82, 1.05));
  if (s.map?.name === "leaf") flags |= FLAG.leaf;
  const sheen = s.sheen ? s.sheenColor.clone().multiplyScalar(s.sheen) : new THREE.Color(0, 0, 0);
  return {
    flags,
    row: [
      c.r, c.g, c.b, m.opacity,
      glow?.r ?? 0, glow?.g ?? 0, glow?.b ?? 0, flags,
      rough, basic ? 0 : (s.metalness ?? 0), s.clearcoat ?? 0, s.clearcoatRoughness ?? 0,
      pics.color(s), basic ? -1 : pics.detail(s), s.normalMap ? s.normalScale.x : 1, 0,
      map?.repeat.x ?? 1, map?.repeat.y ?? 1, map?.offset.x ?? 0, map?.offset.y ?? 0,
      sheen.r, sheen.g, sheen.b, 0,
    ],
  };
}

interface Source {
  p: number[];
  color: THREE.Color;
  weight: number;
}

/** Triangles light can come from, each with the running share of all of them. */
function sourceRows(list: Source[]): { rows: number[] } {
  const total = list.reduce((s, x) => s + x.weight, 0);
  let run = 0;
  const rows: number[] = [];
  for (const { p, color, weight } of list) {
    run += weight;
    rows.push(p[0], p[1], p[2], run / total, p[3], p[4], p[5], weight / total, p[6], p[7], p[8], 0, color.r, color.g, color.b, 0);
  }
  return { rows };
}

function lampRows(scene: THREE.Scene): number[] {
  const rows: number[] = [];
  const [p, t] = [new THREE.Vector3(), new THREE.Vector3()];
  const visit = (o: THREE.Object3D) => {
    if (!o.visible) return;
    const l = o as THREE.SpotLight;
    if (l.isLight && l.intensity > 1e-3) {
      l.getWorldPosition(p);
      const c = l.color.clone().multiplyScalar(l.intensity);
      const kind = o instanceof THREE.DirectionalLight ? 1 : o instanceof THREE.SpotLight ? 2 : o instanceof THREE.PointLight ? 0 : -1;
      if (kind >= 1) l.target.getWorldPosition(t).sub(p).normalize();
      else t.set(0, -1, 0);
      if (kind >= 0) rows.push(p.x, p.y, p.z, kind, c.r, c.g, c.b, kind === 2 ? 0.03 : 0.09, t.x, t.y, t.z, l.distance ?? 0, kind === 2 ? Math.cos(l.angle) : 0, kind === 2 ? Math.cos(l.angle * (1 - l.penumbra)) : 0, 0, 0);
    }
    o.children.forEach(visit);
  };
  visit(scene);
  return rows;
}

/** Reads the scene as it stands. Lets the page breathe between the large steps. */
export async function readScene(gl: THREE.WebGLRenderer, scene: THREE.Scene, inside: boolean, noStack: boolean, eye: THREE.Vector3, away: number, inView: THREE.Frustum, stopped: () => boolean): Promise<PhotoData | null> {
  scene.updateMatrixWorld();
  const pics = new Pictures();
  const rows: number[] = [];
  const known = new Map<string, { id: number; flags: number; color: THREE.Color }>();
  const pieces: { mesh: THREE.Mesh; start: number; count: number; id: number; flags: number; color: THREE.Color }[] = [];
  const crowns: (Crown & { id: number })[] = [];
  let total = 0;
  for (const mesh of visibleMeshes(scene)) {
    const g = mesh.geometry as THREE.BufferGeometry;
    const P = g.getAttribute("position");
    if (!P) continue;
    const all = g.index ? g.index.count : P.count;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material as THREE.Material];
    const groups = Array.isArray(mesh.material) && g.groups.length ? g.groups : [{ start: 0, count: all, materialIndex: 0 }];
    for (const part of groups) {
      const m = list[part.materialIndex ?? 0];
      if (!m || !m.visible || m.userData.liveOnly || imitation(m)) continue;
      const key = `${m.uuid}|${mesh.castShadow ? 1 : 0}`;
      let k = known.get(key);
      if (!k) {
        const { row, flags } = materialRow(m, mesh.castShadow, pics, inside);
        known.set(key, (k = { id: rows.length / (ROW * 4), flags, color: new THREE.Color(row[4], row[5], row[6]) }));
        rows.push(...row);
      }
      const count = Math.min(part.count, all - part.start);
      const whole = count - (count % 3);
      if (whole < 3) continue;
      if (k.flags & FLAG.leaf) {
        crowns.push({ mesh, start: part.start, count: whole, leaf: (m.userData.leaf as number | undefined) ?? 0.07, id: k.id });
        continue;
      }
      pieces.push({ mesh, start: part.start, count: whole, ...k });
      total += whole;
    }
  }
  // the clumps behind the leaves lie in the shade
  const grown = growLeaves(crowns, eye, away, inView, inside).flatMap(({ leaves, core, plain }, i) => {
    const { id } = crowns[i];
    const shade = rows.slice(id * ROW * 4, (id + 1) * ROW * 4);
    for (let k = 0; k < 3; k++) shade[k] *= 0.5;
    rows.push(...shade);
    return [{ ...leaves, id }, { ...plain, id }, { ...core, id: rows.length / (ROW * 4) - 1 }];
  });
  for (const g of grown) total += g.pos.length / 3;
  if (!total) return null;

  const pos = new Float32Array(total * 3);
  const width = 4096;
  const corner = new Uint32Array(width * Math.ceil(total / width) * 4);
  const bits = new Float32Array(1);
  const asInt = new Uint32Array(bits.buffer);
  const glow: Source[] = [];
  const panes: Source[] = [];
  const nm = new THREE.Matrix3();
  let o = 0;
  let since = performance.now();
  for (const { mesh, start, count, id, flags, color } of pieces) {
    const g = mesh.geometry as THREE.BufferGeometry;
    const [P, N, U] = [g.getAttribute("position"), g.getAttribute("normal"), g.getAttribute("uv")];
    const e = mesh.matrixWorld.elements;
    nm.getNormalMatrix(mesh.matrixWorld);
    const n = nm.elements;
    for (let i = 0; i < count; i++) {
      const j = g.index ? g.index.getX(start + i) : start + i;
      const [x, y, z] = [P.getX(j), P.getY(j), P.getZ(j)];
      pos[o * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
      pos[o * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      pos[o * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      if (N) {
        const [a, b, c] = [N.getX(j), N.getY(j), N.getZ(j)];
        const [tx, ty, tz] = [n[0] * a + n[3] * b + n[6] * c, n[1] * a + n[4] * b + n[7] * c, n[2] * a + n[5] * b + n[8] * c];
        corner[o * 4] = packNormal(tx, ty, tz);
      }
      if (U) {
        bits[0] = U.getX(j);
        corner[o * 4 + 1] = asInt[0];
        bits[0] = U.getY(j);
        corner[o * 4 + 2] = asInt[0];
      }
      corner[o * 4 + 3] = id;
      o++;
    }
    if (flags & (FLAG.glow | FLAG.pane)) {
      const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      for (let i = o - count; i < o; i += 3) {
        a.fromArray(pos, i * 3);
        b.fromArray(pos, i * 3 + 3);
        c.fromArray(pos, i * 3 + 6);
        const area = b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
        if (flags & FLAG.glow) {
          // those near the view are asked more often; the sum stays right
          if (area > 1e-7) glow.push({ p: [...a, ...b, ...c], color, weight: (area * Math.max(color.r, color.g, color.b)) / (1 + a.distanceToSquared(eye) ** 1.5) });
        } else if (area > 0.02) panes.push({ p: [...a, ...b, ...c], color, weight: area });
      }
    }
    if (performance.now() - since > 40) {
      await pause();
      if (stopped()) return null;
      since = performance.now();
    }
  }

  for (const g of grown) {
    pos.set(g.pos, o * 3);
    for (let i = 0; i < g.pos.length / 3; i++, o++) {
      corner[o * 4] = packNormal(g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2]);
      bits[0] = g.uv[i * 2];
      corner[o * 4 + 1] = asInt[0];
      bits[0] = g.uv[i * 2 + 1];
      corner[o * 4 + 2] = asInt[0];
      corner[o * 4 + 3] = g.id;
    }
  }

  const triangles = total / 3;
  const tree = await buildTree(pos, async () => (await pause(), !stopped()));
  if (!tree) return null;
  const tall = (texels: number) => Math.max(1, Math.ceil(texels / width));
  const node = new Float32Array(width * tall(tree.count * 2) * 4);
  node.set(tree.nodes);
  if (noStack) {
    // an open box then tells where to go on when it is missed: behind all it holds
    const end = new Uint32Array(tree.count);
    for (let i = tree.count - 1; i >= 0; i--) {
      if (node[i * 8 + 3] < 0) end[i] = i + 1;
      else node[i * 8 + 7] = end[i] = end[node[i * 8 + 7]];
    }
  }
  // triangles in the order of the tree, ready for the test: a corner and two edges
  const triangle = new Float32Array(width * tall(total) * 4);
  const sorted = new Uint32Array(triangle.length);
  for (let i = 0; i < triangles; i++) {
    const a = tree.order[i] * 3;
    const [b, c] = [a + 1, a + 2];
    for (let k = 0; k < 3; k++) {
      triangle[i * 12 + k] = pos[a * 3 + k];
      triangle[i * 12 + 4 + k] = pos[b * 3 + k] - pos[a * 3 + k];
      triangle[i * 12 + 8 + k] = pos[c * 3 + k] - pos[a * 3 + k];
    }
    // solid: it stops light at once
    triangle[i * 12 + 3] = rows[corner[a * 4 + 3] * ROW * 4 + 7] & (FLAG.glass | FLAG.cloth | FLAG.cutout | FLAG.noShadow) ? 0 : 1;
    [a, b, c].forEach((v, k) => sorted.set(corner.subarray(v * 4, v * 4 + 4), i * 12 + k * 4));
  }
  await pause();
  if (stopped()) return null;
  const nodes = table(node, width, node.length / 4 / width);
  const shapes = table(triangle, width, triangle.length / 4 / width);
  const corners = new THREE.DataTexture(sorted, width, sorted.length / 4 / width, THREE.RGBAIntegerFormat, THREE.UnsignedIntType);
  corners.internalFormat = "RGBA32UI";
  corners.needsUpdate = true;
  const materials = table(new Float32Array(rows), ROW, rows.length / 4 / ROW);
  const pictures = pics.draw(gl);
  const lamp = lampRows(scene);
  const [g, p] = [sourceRows(glow), sourceRows(panes)];
  const light = new Float32Array(width * 4 * Math.max(1, Math.ceil((glow.length + panes.length) / (width / 4))));
  light.set(g.rows);
  light.set(p.rows, g.rows.length);
  const lamps = table(new Float32Array(lamp.length ? lamp : Array<number>(16).fill(0)), 4, Math.max(1, lamp.length / 16));
  const sources = table(light, width, light.length / 4 / width);
  return {
    nodes, nodeCount: tree.count, triangles: shapes, corners, materials, pictures, largeMaps: pics.largeMaps, lamps, sources, count: triangles,
    lampCount: lamp.length / 16,
    glowCount: glow.length,
    paneCount: panes.length,
    dispose: () => [nodes, shapes, corners, materials, pictures, lamps, sources].forEach((x) => x.dispose()),
  };
}
