// Joins the hundreds of small boxes of a building into one mesh per material,
// so the graphics card gets a few dozen draw calls instead of thousands.
// Materials that carry `userData.project` get true-scale texture coordinates.
import * as THREE from "three";

export interface MeshPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrix: THREE.Matrix4;
  cast: boolean;
}

export interface MergedMesh {
  key: string;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  cast: boolean;
}

/** Retain the individual reflecting planes when a whole storey is batched. */
export function reflectionFace({ geometry, matrix }: MeshPart) {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const bounds = geometry.boundingBox!;
  const scale = new THREE.Vector3().setFromMatrixScale(matrix);
  const size = bounds.getSize(new THREE.Vector3()).multiply(scale);
  const center = bounds.getCenter(new THREE.Vector3()).applyMatrix4(matrix);
  const normal = new THREE.Vector3(0, 0, 1).transformDirection(matrix);
  return { center, normal, area: size.x * size.y, radius: size.length() / 2, depth: size.z / 2 };
}

type Triple = [number, number, number];

export function placeMatrix(position: Triple, rotation: Triple, scale: Triple = [1, 1, 1]): THREE.Matrix4 {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotation[0], rotation[1], rotation[2], "YXZ"));
  return new THREE.Matrix4().compose(new THREE.Vector3(...position), q, new THREE.Vector3(...scale));
}

/** One mesh per material; textured ones get coordinates in metres. */
export function mergeParts(parts: MeshPart[]): MergedMesh[] {
  const groups = new Map<string, MeshPart[]>();
  for (const p of parts) {
    const k = `${p.material.uuid}|${p.cast ? 1 : 0}`;
    const g = groups.get(k);
    if (g) g.push(p);
    else groups.set(k, [p]);
  }
  const out: MergedMesh[] = [];
  const scale = new THREE.Vector3();
  const size = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  for (const [key, list] of groups) {
    let total = 0;
    for (const p of list) total += p.geometry.index ? p.geometry.index.count : p.geometry.getAttribute("position").count;
    const pos = new Float32Array(total * 3);
    const nor = new Float32Array(total * 3);
    const uv = new Float32Array(total * 2);
    // tiles keep their rows level and in line from one piece of wall to the next
    const upright = !!list[0].material.userData.upright;
    const metres = list[0].material.userData.project as number | undefined;
    let o = 0;
    for (const p of list) {
      const g = p.geometry;
      const P = g.getAttribute("position");
      const N = g.getAttribute("normal");
      const U = g.getAttribute("uv");
      const idx = g.index;
      const count = idx ? idx.count : P.count;
      nm.getNormalMatrix(p.matrix);
      const flip = p.matrix.determinant() < 0;
      scale.setFromMatrixScale(p.matrix);
      let long = 1;
      // each board or cushion starts elsewhere in the pattern
      const e = p.matrix.elements;
      const from = list[0].material.userData.vary ? [(e[12] * 0.37 + e[13] * 0.61 + e[14] * 0.83) % 1, (e[12] * 0.71 + e[13] * 0.29 + e[14] * 0.47) % 1] : [0, upright && metres ? e[13] / metres : 0];
      if (metres && p.material.userData.coursed) {
        // Map the horizontal vein in world space, including reversed wall runs.
        const axisX = Math.abs(e[0]) >= Math.abs(e[2]);
        from[0] = (axisX ? e[12] : e[14]) / metres;
        if ((axisX ? e[0] : e[2]) < 0) scale.x *= -1;
      }
      if (metres) {
        if (!g.boundingBox) g.computeBoundingBox();
        g.boundingBox!.getSize(size).multiply(scale);
        long = size.x >= size.y && size.x >= size.z ? 0 : size.y >= size.z ? 1 : 2;
      }
      // plain arrays: this loop runs over a million corners for a furnished tower
      const [pa, na, ua, ia] = [P.array, N.array, U?.array, idx?.array];
      const m = nm.elements;
      const [sx, sy, sz] = [scale.x, scale.y, scale.z];
      for (let i = 0; i < count; i++) {
        // mirrored parts: swap two corners so faces still point outwards
        const k = flip ? i - (i % 3) + ((3 - (i % 3)) % 3) : i;
        const j = ia ? ia[k] : k;
        const x = pa[j * 3];
        const y = pa[j * 3 + 1];
        const z = pa[j * 3 + 2];
        const nx = na[j * 3];
        const ny = na[j * 3 + 1];
        const nz = na[j * 3 + 2];
        if (metres) {
          const ax = Math.abs(nx);
          const ay = Math.abs(ny);
          const az = Math.abs(nz);
          const c0 = x * sx;
          const c1 = y * sy;
          const c2 = z * sz;
          // the two directions along the face; grain follows the part's longest side
          let u = ax >= ay && ax >= az ? 2 : 0;
          let w = ax >= ay && ax >= az ? 1 : ay >= az ? 2 : 1;
          if (u === long && !upright) [u, w] = [w, u];
          uv[o * 2] = (u === 0 ? c0 : u === 1 ? c1 : c2) / metres + from[0];
          uv[o * 2 + 1] = (w === 0 ? c0 : w === 1 ? c1 : c2) / metres + from[1];
        } else if (ua) {
          uv[o * 2] = ua[j * 2];
          uv[o * 2 + 1] = ua[j * 2 + 1];
        }
        const at = o * 3;
        pos[at] = e[0] * x + e[4] * y + e[8] * z + e[12];
        pos[at + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        pos[at + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        const tx = m[0] * nx + m[3] * ny + m[6] * nz;
        const ty = m[1] * nx + m[4] * ny + m[7] * nz;
        const tz = m[2] * nx + m[5] * ny + m[8] * nz;
        const l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
        nor[at] = tx / l;
        nor[at + 1] = ty / l;
        nor[at + 2] = tz / l;
        o++;
      }
    }
    const geometry = new THREE.BufferGeometry();
    if (list[0].material.userData.reflecting) geometry.userData.planes = list.map(reflectionFace);
    geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geometry.computeBoundingSphere();
    out.push({ key, geometry, material: list[0].material, cast: list[0].cast });
  }
  return out;
}
