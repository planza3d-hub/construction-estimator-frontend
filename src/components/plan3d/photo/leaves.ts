// The live view draws a tree crown as a few round clumps, which is quick. In
// a photo it gets real leaves: thousands of small ones around the same clumps.
import * as THREE from "three";

/** All leaves of one photo together, before a house and seen through a window. */
const MOST = { outside: 170_000, inside: 30_000 };
/** Metres; crowns further off stay clumps. */
const FAR = 80;

export interface Crown {
  mesh: THREE.Mesh;
  start: number;
  count: number;
  /** Length of one leaf in metres. */
  leaf: number;
}

export interface Leaves {
  /** Corners of triangles in the scene, with normals and picture places. */
  pos: number[];
  nor: number[];
  uv: number[];
}

/**
 * Leaves for every crown (in the order given), the clumps drawn in a little to
 * stand behind them, and those too far off for leaves. `eye`: what the photo is
 * about; `away`: how far the camera stands from it; `inView`: what the camera sees.
 */
export function growLeaves(crowns: Crown[], eye: THREE.Vector3, away: number, inView: THREE.Frustum, inside: boolean): { leaves: Leaves; core: Leaves; plain: Leaves }[] {
  let seed = 9127;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const [a, b, c, n, p, along, side, face] = Array.from({ length: 8 }, () => new THREE.Vector3());
  const read = (k: Crown, i: number) => {
    const g = k.mesh.geometry as THREE.BufferGeometry;
    const P = g.getAttribute("position");
    [a, b, c].forEach((v, q) => v.fromBufferAttribute(P, g.index ? g.index.getX(k.start + i + q) : k.start + i + q).applyMatrix4(k.mesh.matrixWorld));
    n.crossVectors(p.subVectors(b, a), along.subVectors(c, a));
    const twice = n.length();
    n.divideScalar(twice || 1);
    return twice / 2;
  };
  /** Metres from where leaves get larger: further off, fewer and larger ones do. */
  let near = 24;
  const spot = new THREE.Sphere();
  const sizeAt = (k: Crown) => {
    const d = p.copy(a).add(b).add(c).divideScalar(3).distanceTo(eye);
    // trees beside the picture only throw shade
    return d > FAR || !inView.intersectsSphere(spot.set(p, 0.6)) ? 0 : k.leaf * Math.max(1, d / near, away / 30);
  };
  let want = 0;
  // too many: the far ones give way first, those close by stay small
  for (; ; near *= 0.75) {
    want = 0;
    for (const k of crowns)
      for (let i = 0; i < k.count; i += 3) {
        const area = read(k, i);
        const s = sizeAt(k);
        if (s) want += (area * 1.3) / (s * s);
      }
    if (want <= MOST[inside ? "inside" : "outside"] || near < 8) break;
  }
  const share = Math.min(1, MOST[inside ? "inside" : "outside"] / Math.max(1, want));
  return crowns.map((k) => {
    const leaves: Leaves = { pos: [], nor: [], uv: [] };
    const core: Leaves = { pos: [], nor: [], uv: [] };
    const plain: Leaves = { pos: [], nor: [], uv: [] };
    for (let i = 0; i < k.count; i += 3) {
      const area = read(k, i);
      const s = sizeAt(k);
      const out = n.clone();
      const [A, B, C] = [a.clone(), b.clone(), c.clone()];
      for (const v of [A, B, C]) {
        const to = s ? core : plain;
        to.pos.push(...v.clone().addScaledVector(out, -s * 0.5));
        to.nor.push(...out);
        to.uv.push(v.x * 0.7, v.y * 0.7 + v.z * 0.4);
      }
      if (!s) continue;
      // fewer leaves than wished for are a little larger
      const grown = s * Math.min(1.7, 1 / Math.sqrt(share));
      const exact = ((area * 1.3) / (s * s)) * share;
      const count = Math.floor(exact) + (rnd() < exact % 1 ? 1 : 0);
      for (let q = 0; q < count; q++) {
        const r1 = Math.sqrt(rnd());
        const r2 = rnd();
        p.copy(A).multiplyScalar(1 - r1).addScaledVector(B, r1 * (1 - r2)).addScaledVector(C, r1 * r2).addScaledVector(out, (rnd() * 1.5 - 0.3) * grown);
        // leaves point outwards and hang a little
        along.set(rnd() - 0.5, rnd() - 0.75, rnd() - 0.5).addScaledVector(out, 0.5).normalize();
        side.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(along).normalize();
        face.crossVectors(along, side);
        const L = grown * (0.7 + rnd() * 0.6);
        const W = L * 0.24;
        const base = p.clone();
        const tip = p.clone().addScaledVector(along, L);
        const mid = p.clone().addScaledVector(along, L * 0.45);
        const left = mid.clone().addScaledVector(side, W).addScaledVector(face, W * 0.3);
        const right = mid.addScaledVector(side, -W).addScaledVector(face, W * 0.3);
        if (face.dot(out) < 0) face.negate();
        face.addScaledVector(out, 0.8).normalize();
        const [u, w] = [rnd() * 4, rnd() * 4];
        for (const v of [base, right, tip, base, tip, left]) {
          leaves.pos.push(v.x, v.y, v.z);
          leaves.nor.push(face.x, face.y, face.z);
          leaves.uv.push(u, w);
        }
      }
    }
    return { leaves, core, plain };
  });
}
