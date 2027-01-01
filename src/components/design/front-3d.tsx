"use client";
// Draws a fitted front (lib/design/front-fit.ts) in the 3D building.
import * as React from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { FittedFront, Shape } from "@/lib/design/front-fit";
import { libraryMaterial } from "@/components/plan3d/library";
import { roofTiles, signText } from "@/components/plan3d/pictures";
import { foliageGeometry, surfaceMaterial } from "@/components/plan3d/realism";
import { sharedTextures } from "@/components/plan3d/objects3d";
import { placeMatrix, type MeshPart } from "@/components/plan3d/merge";
import { Merged } from "@/components/plan3d/merged";

const kept = new Map<string, THREE.MeshStandardMaterial>();
const keep = (key: string, make: () => THREE.MeshStandardMaterial) => {
  let m = kept.get(key);
  if (!m) kept.set(key, (m = make()));
  return m;
};

const LAMP = keep.bind(null, "lamp", () => new THREE.MeshStandardMaterial({ color: "#fff2da", emissive: "#ffc983", emissiveIntensity: 0.25, roughness: 0.5 }));

function material(s: Shape): THREE.Material {
  const { material: m, color: c } = s;
  if (s.s === "text") return signText(s.text, c, (s.x1 - s.x0) / (s.z1 - s.z0));
  if (m === "light") return LAMP();
  if (m === "roof_tile") return roofTiles(c);
  if (m === "metal") return keep(`metal|${c}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: 0.42, metalness: 0.35, envMapIntensity: 1.1 }));
  if (m === "glass") return keep(`glass|${c}`, () => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.04, transparent: true, opacity: 0.34, envMapIntensity: 1.6, clearcoat: 1, clearcoatRoughness: 0.03, depthWrite: false, userData: { reflecting: "glass" } }));
  if (m === "concrete") return keep(`concrete|${c}`, () => surfaceMaterial("concrete", { color: c, roughness: 0.88 }, 0.4));
  if (m === "leaf") return keep(`leaf|${c}`, () => new THREE.MeshStandardMaterial({ color: new THREE.Color(c).multiplyScalar(1.9), map: sharedTextures().leaf, roughness: 0.95, envMapIntensity: 0.5 }));
  return libraryMaterial(m, c, { own: true });
}

/**
 * Coordinates across a surface in metres, so stone and boards run on from one
 * piece to the next. `level` lays the pattern on its side (grain runs along the wall).
 */
function spread(g: THREE.BufferGeometry, metres: number, level = false) {
  const P = g.getAttribute("position");
  const N = g.getAttribute("normal");
  const uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) {
    const [x, y, z, nx, ny, nz] = [P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)];
    let [a, b] = Math.abs(nx) > 0.7 ? [z, y] : [x, y * nz - z * ny];
    if (level) [a, b] = [b, a];
    uv[i * 2] = a / metres;
    uv[i * 2 + 1] = b / metres;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}

const outline = (points: [number, number][]) => points.map(([x, y]) => new THREE.Vector2(x, y));
const still = new THREE.Matrix4();

function part(s: Shape, k: number): MeshPart[] {
  const m = material(s) as THREE.MeshStandardMaterial;
  const metres = (m.userData.metres as number | undefined) ?? 1;
  const cast = s.material !== "glass" && s.material !== "light" && s.s !== "text";
  const whole = (geometry: THREE.BufferGeometry): MeshPart[] => [{ geometry, material: m, cast, matrix: still }];
  switch (s.s) {
    case "box": {
      const [w, h, d] = [s.x1 - s.x0, s.z1 - s.z0, s.v1 - s.v0];
      const c = [(s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, -(s.v0 + s.v1) / 2] as const;
      if (s.material === "leaf") {
        // bushes side by side; on a wall a carpet of smaller ones
        const r = Math.max(0.12, Math.min(0.26, Math.max(h, 0.2) / 2, w / 2));
        const [nx, ny] = [Math.max(1, Math.round(w / (r * 1.5))), Math.max(1, Math.round(h / (r * 1.5)))];
        const out: MeshPart[] = [];
        for (let i = 0; i < nx; i++)
          for (let j = 0; j < ny; j++) {
            const q = (k + i * 7 + j * 13) % 3;
            const f = 0.9 + 0.2 * Math.sin(i * 5.1 + j * 3.3 + k);
            out.push({ geometry: foliageGeometry(q, 0), material: m, cast: true, matrix: placeMatrix([s.x0 + ((i + 0.5) * w) / nx, s.z0 + ((j + 0.5) * h) / ny, h > 1 ? -s.v0 : c[2]], [0, i * 1.7 + j, 0], [r * f, r * f, h > 1 ? 0.12 : Math.max(0.1, d / 2)]) });
          }
        return out;
      }
      // Catch sunlight on exposed posts, fascia boards and metal profiles.
      // Coplanar cladding patches must still meet without rounded gaps.
      const bevel = !s.skin && Math.min(w, h, d) >= 0.021 && (w > 0.28 || h > 0.28) && s.material !== "glass";
      const g = (bevel ? new RoundedBoxGeometry(w, h, d, 1, s.material === "metal" ? 0.003 : 0.007) : new THREE.BoxGeometry(w, h, d)).translate(...c);
      spread(g, metres, s.level);
      if (!s.turn && !s.tilt) return whole(g);
      const t = new THREE.Matrix4().makeTranslation(...c).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, s.turn ?? 0, s.tilt ?? 0))).multiply(new THREE.Matrix4().makeTranslation(-c[0], -c[1], -c[2]));
      return [{ geometry: g, material: m, cast, matrix: t }];
    }
    case "poly": {
      const shape = new THREE.Shape(outline(s.points));
      for (const h of s.holes ?? []) shape.holes.push(new THREE.Path(outline(h)));
      return whole(spread(new THREE.ExtrudeGeometry(shape, { depth: s.v1 - s.v0, bevelEnabled: false }).translate(0, 0, -s.v1), metres, s.level));
    }
    case "side": {
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(outline(s.points.map(([v, z]): [number, number] => [-v, z]))), { depth: s.x1 - s.x0, bevelEnabled: false });
      // the profile's own axes become depth and height, its length runs along the front
      g.applyMatrix4(new THREE.Matrix4().set(0, 0, -1, s.x1, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));
      return whole(spread(g, metres, s.level));
    }
    case "cyl":
      return whole(new THREE.CylinderGeometry(s.r1, s.r0, s.z1 - s.z0, 28).translate(s.x, (s.z0 + s.z1) / 2, -s.v));
    case "dome":
      return whole(new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, s.glow ? Math.PI : Math.PI / 2).scale(s.r, s.h, s.r).translate(s.x, s.z, -s.v));
    default:
      return whole(new THREE.PlaneGeometry(s.x1 - s.x0, s.z1 - s.z0).translate((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, -s.v));
  }
}

const lowest = (s: Shape) => (s.s === "poly" ? Math.min(...s.points.map((p) => p[1])) : s.s === "side" ? Math.min(...s.points.map((p) => p[1])) : s.s === "dome" ? s.z : s.z0);

/** Turn of the front's own axes in the scene, for each street side. */
const TURN = { bottom: 0, top: Math.PI, right: Math.PI / 2, left: -Math.PI / 2 };

export function Front3D({ front, night, inside, below }: { front: FittedFront; night: number; /** Seen while walking: the front door stands open. */ inside?: boolean; /** Only parts up to this height, when upper floors are hidden. */ below?: number }) {
  const parts = React.useMemo(() => front.shapes.filter((s) => (!inside || s.of !== "Main door") && (below === undefined || lowest(s) < below - 0.2)).flatMap(part), [front, inside, below]);
  React.useEffect(() => {
    LAMP().emissiveIntensity = 0.25 + 2.6 * night;
  }, [night]);
  const o = front.sheet.turn.back(0, 0);
  return (
    <group position={[o.x, 0, -o.y]} rotation={[0, TURN[front.sheet.side], 0]}>
      <Merged parts={parts} />
      {front.lamps.map((l, i) => (
        <pointLight key={i} position={[l.x, l.z, -l.v]} color="#ffc98a" intensity={9 * l.power * night} distance={6} decay={2} />
      ))}
    </group>
  );
}
