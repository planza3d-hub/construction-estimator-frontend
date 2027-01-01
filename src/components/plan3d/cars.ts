// Local car templates. The bonnet points down -Z (+Y on the plan).
// Work in a 1.8 x 4.5 x 1.5 envelope, then fit the whole assembly to the
// catalogue size, including mirrors, roof rails and tyres.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { MeshPart } from "./merge";

type V = [number, number, number];
type Kind = "car-sedan" | "car-hatch" | "car-suv";
type Finish = THREE.Material;
const { lerp, smoothstep } = THREE.MathUtils;
const templates = new Map<Kind, MeshPart[]>();
const finish = (color: string, roughness: number, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide });
// The paint is supplied by the placed item when this template is fitted.
const body = finish("#999999", 0.3);
const trim = finish("#1b1e22", 0.43, 0.18);
const rubber = finish("#222324", 0.82);
const shadow = finish("#0b0d10", 0.85);
const alloy = finish("#cad0d5", 0.22, 0.76);
const steel = finish("#686e72", 0.38, 0.65);
const reflector = new THREE.MeshPhysicalMaterial({ color: "#cb1421", roughness: 0.22, metalness: 0.29, clearcoat: 1, side: THREE.DoubleSide });
const redLens = finish("#790d1c", 0.14, 0.32);
const pearl = finish("#e0e8ed", 0.21, 0.22);
const glazing = new THREE.MeshPhysicalMaterial({
  color: "#1c242a", roughness: 0.065, metalness: 0.26, clearcoat: 1, envMapIntensity: 1.38, userData: { vehicle: "glass" },
  transparent: true, opacity: 0.67, side: THREE.DoubleSide, depthWrite: false,
});

function template(kind: Kind): MeshPart[] {
  const suv = kind === "car-suv", sedan = kind === "car-sedan";
  const parts: MeshPart[] = [];
  const add = (geometry: THREE.BufferGeometry, material: Finish, at: V = [0, 0, 0], turn: V = [0, 0, 0]) => {
    const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn, "YXZ")).setPosition(...at);
    parts.push({ geometry, matrix, material, cast: material !== glazing });
  };
  const box = (size: V, at: V, m: Finish, r = 0, turn?: V) =>
    add(r ? new RoundedBoxGeometry(...size, 1, r) : new THREE.BoxGeometry(...size), m, at, turn);
  const seam = (m: Finish, radius: number, path: V[]) => {
    const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)));
    add(new THREE.TubeGeometry(curve, path.length * 2, radius, 5), m);
  };
  // A grid follows the same surface for the painted panels, glazing and trim.
  function patch(m: Finish, nu: number, nv: number, point: (u: number, v: number) => V) {
    const pos: number[] = [], idx: number[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      pos.push(...point(i / nu, j / nv));
      const a = j * (nu + 1) + i, b = a + nu + 1;
      if (j < nv && i < nu) idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    add(g, m);
  }

  const base = suv ? 0.19 : 0.155;
  const R = suv ? 0.335 : sedan ? 0.327 : 0.34;
  const axles = [-1.405, 1.405];
  const roof = suv ? 1.448 : 1.5;
  const rear = sedan ? 1.55 : 2.076;
  const front = sedan ? -1.21 : -1.36;
  const end = 2.214;
  const belt = (z: number) => (suv ? 0.984 : 0.95) + 0.023 * z - (suv ? 0.08 : 0.155) * smoothstep(-z, 1.05, 2.3) - 0.06 * smoothstep(z, 1.7, 2.3);
  const width = (z: number) => 0.846 + 0.011 * Math.cos(4.3 * z) - 0.063 * smoothstep(Math.abs(z), 1.75, end);
  const bow = (z: number, u: number) =>
    z - Math.sign(z) * (0.06 + 0.17 * u ** 4) * smoothstep(Math.abs(z), 1.82, end);
  const hood = (z: number, u: number): V => [
    width(z) * u, belt(z) - 0.068 * u ** 6 - 0.012 * u ** 2 * (1 - u ** 2), bow(z, u),
  ];
  // A shoulder crease above the handles and a recessed lower door catch the
  // sky at different angles. Fade both out where the panel meets the bumper.
  const panel = (t: number, z: number) => {
    const sculpt = 0.015 * Math.exp(-(((t - 0.92) / 0.06) ** 2)) - 0.012 * Math.exp(-(((t - 0.29) / 0.1) ** 2));
    return 0.018 * Math.sin(t * Math.PI) - 0.036 * (1 - t) ** 4 +
      sculpt * (1 - smoothstep(Math.abs(z), 1.02, 1.94)) * smoothstep(1 - t, 0, 0.06);
  };
  const bumper = (v: number) => 0.06 * (1 - v ** 6) - 0.046 * (1 - v) ** 4;
  const arch = (z: number) => {
    const d = Math.abs(Math.abs(z) - axles[1]);
    return d <= R + 0.045 + 1e-6 ? R + Math.sqrt(Math.max(0, (R + 0.045) ** 2 - d * d)) : base;
  };
  const flank = (z: number, y: number, sign: number): V => {
    const t = (y - base) / (belt(z) - 0.068 - base);
    return [sign * (width(z) + panel(t, z)), y,
      bow(z, 1) + Math.sign(z) * bumper(t) * smoothstep(Math.abs(z), 1.85, end)];
  };
  patch(body, 24, 42, (u, v) => hood(lerp(-end, end, v), u * 2 - 1));
  box([1.31, 0.18, 4.05], [0, base + 0.09, 0], shadow);
  for (const s of [-1, 1]) {
    // Closely spaced columns at the wheel openings leave actual wheel wells.
    const cuts = [-end, -2.14, -2.04, -1.92, -0.88, 0, 0.88, 1.92, 2.04, 2.14, end];
    for (const z of axles) {
      cuts.push(z - R - 0.069, z + R + 0.069);
      for (let i = 0; i <= 20; i++) cuts.push(z + (R + 0.045) * Math.cos((i * Math.PI) / 20));
    }
    cuts.sort((a, b) => a - b);
    patch(body, cuts.length - 1, 16, (u, v) => {
      const z = cuts[Math.round(u * (cuts.length - 1))];
      return flank(z, lerp(arch(z), belt(z) - 0.068, v), s);
    });
    box([0.13, 0.09, 2.05], [s * 0.766, base + 0.038, 0], suv ? trim : body, 0.026);
    seam(suv ? alloy : trim, 0.009, [[s * 0.837, base + 0.04, -0.99], [s * 0.837, base + 0.04, 0.99]]);
    // Two door shut lines, rear shut line, and flush handles.
    for (const z of [-1.02, 0.09, 1.17]) {
      const bottom = z > 1 ? 0.968 : z;
      const path: V[] = [];
      for (let j = 0; j <= 10; j++) {
        const v = j / 10, p = lerp(bottom, z, v ** 3);
        path.push(flank(p, lerp(base + 0.085, belt(p) - 0.068, v), s));
      }
      seam(trim, 0.0032, path);
    }
    for (const z of [-0.08, 0.934]) {
      const [x, y] = flank(z, belt(z) - 0.147, s);
      box([0.012, 0.042, 0.163], [x, y, z], trim, 0.006);
      box([0.027, 0.025, 0.188], [x + s * 0.011, y + 0.006, z], alloy, 0.01);
    }
    seam(body, 0.007, [-2.2, -2, -1.75, -1.5, -1.28].map(z => hood(z, s * (0.62 + (z + 2.2) * 0.12))));
  }

  // End panels and lamps wrap around the corners of the bonnet and boot.
  for (const sign of [-1, 1]) {
    const nose = sign < 0;
    const face = (u: number, v: number, offset = 0): V => {
      const [x, y, z] = hood(sign * end, u);
      return [x + u * panel(v, end), lerp(base, y, v), z + sign * (offset + bumper(v))];
    };
    patch(body, 32, 16, (u, v) => face(u * 2 - 1, v));
    const band = (m: Finish, a: number, b: number, y: number, h: number, offset: number, rise = 0) =>
      patch(m, 20, 4, (u, v) => face(lerp(a, b, u), y + v * h + u * rise, offset));
    band(trim, -0.977, 0.977, 0.015, 0.122, 0.004);
    if (nose) {
      patch(trim, 18, 10, (u, v) => face((u * 2 - 1) * (0.59 - v * 0.145), 0.142 + v * 0.68, 0.006));
      for (let n = 0; n < 7; n++) {
        const w = 0.55 - n * 0.018;
        band(steel, -w, w, 0.208 + n * 0.087, 0.018, 0.009);
      }
      band(alloy, -0.47, 0.47, 0.795, 0.033, 0.011);
    } else band(alloy, -0.57, 0.57, 0.613, 0.018, 0.006);
    for (const s of [-1, 1]) {
      band(trim, 0.439 * s, 0.973 * s, 0.604, 0.208, 0.006, 0.09);
      band(nose ? steel : reflector, 0.46 * s, 0.962 * s, 0.632, 0.156, 0.01, 0.09);
      band(nose ? pearl : reflector, 0.45 * s, 0.962 * s, 0.756, 0.037, 0.014, 0.09);
      if (nose) {
        band(trim, s * 0.666, s * 0.912, 0.204, 0.208, 0.006, 0.025);
        band(alloy, s * 0.718, s * 0.892, 0.267, 0.032, 0.01, 0.024);
        for (const x of [0.61, 0.767]) {
          const at = face(s * x, 0.717 + (x - 0.45) * 0.17, 0.013);
          const aim: V = [Math.PI / 2, s * sign * x ** 3, 0];
          add(new THREE.CylinderGeometry(0.037, 0.037, 0.009, 16), alloy, at, aim);
          add(new THREE.CylinderGeometry(0.028, 0.028, 0.012, 16), trim, at, aim);
          add(new THREE.CylinderGeometry(0.017, 0.017, 0.015, 16), pearl, at, aim);
        }
      } else {
        band(redLens, s * 0.45, s * 0.97, 0.70, 0.025, 0.016, 0.09);
        band(pearl, s * 0.51, s * 0.68, 0.67, 0.03, 0.017, 0.035);
        band(reflector, 0.68 * s, 0.9 * s, 0.147, 0.04, 0.006);
        seam(trim, 0.005, [face(0.61*s, 0.6, 0.006), face(0.6*s, 0.43, 0.006), face(0.46*s, 0.34, 0.006), face(0, 0.34, 0.006)]);
        for (const u of [0.34, 0.78]) add(new THREE.CylinderGeometry(0.013, 0.013, 0.004, 12), steel, face(s * u, 0.24, 0.005), [Math.PI / 2, 0, 0]);
      }
    }
    const plate = face(0, nose ? 0.412 : 0.49, 0.014);
    box([0.47, 0.127, 0.015], plate, trim, 0.006);
    box([0.445, 0.101, 0.006], [0, plate[1], plate[2] + 0.009 * sign], pearl);
  }

  // Shared boundaries keep the curved windscreen, roof and side windows flush.
  const cabin = (u: number, t: number, v: number): V => {
    const z0 = lerp(front, rear, t);
    const z1 = lerp(sedan ? -0.37 : -0.58, sedan ? 0.82 : 1.749, t);
    const z = lerp(z0, z1, v) + (2 * t - 1) * (1 - u * u) * 0.10;
    const w = lerp(width(z0) * 0.934, 0.646, v) + 0.024 * Math.sin(Math.PI * v);
    const y = lerp(belt(z0) - 0.05, roof - 0.042 * u ** 4 - 0.039 * (2 * t - 1) ** 2, v);
    return [w * u, y, z];
  };
  patch(body, 20, 16, (u, t) => cabin(u * 2 - 1, t, 1));
  for (const s of [-1, 1]) {
    const glassBand = (m: Finish, from: number, to: number, low: number, high: number) =>
      patch(m, 8, 6, (u, v) => cabin(s, lerp(from, to, u), lerp(low, high, v)));
    glassBand(body, 0, 1, 0, 0.111);
    glassBand(alloy, 0, 1, 0.111, 0.133);
    glassBand(trim, 0, 1, 0.133, 0.163);
    glassBand(trim, 0, 1, 0.887, 0.921);
    glassBand(body, 0, 1, 0.921, 1);
    const post = sedan ? 0.447 : 0.403;
    glassBand(body, 0, 0.025, 0.163, 0.887);
    glassBand(glazing, 0.025, post, 0.163, 0.887);
    glassBand(trim, post, post + 0.045, 0.163, 0.887);
    glassBand(glazing, post + 0.045, 0.723, 0.163, 0.887);
    glassBand(trim, 0.723, 0.748, 0.163, 0.887);
    glassBand(glazing, 0.748, 0.86, 0.163, 0.887);
    glassBand(body, 0.86, 1, 0.163, 0.887);
    const t = s < 0 ? 0 : 1;
    const wind = (m: Finish, a: number, b: number, lo: number, hi: number) =>
      patch(m, 16, 4, (u, v) => cabin(lerp(a, b, u), t, lerp(lo, hi, v)));
    wind(trim, -1, 1, 0, 0.125);
    wind(body, -1, 1, 0.94, 1);
    wind(glazing, -0.92, 0.92, 0.125, 0.94);
    for (const side of [-1, 1]) {
      wind(trim, side * 0.92, side * 0.953, 0.125, 0.94);
      wind(body, side * 0.953, side, 0.125, 0.94);
    }
    if (s > 0) {
      // Heated rear window, high stop lamp and rear wiper.
      for (let i = 0; i < 8; i++) {
        const row = 0.21 + i * 0.084;
        wind(steel, -0.89, 0.89, row, row + 0.0028);
      }
      const stop = cabin(0, 1, 0.939);
      box([0.315, 0.02, 0.025], stop, reflector, 0.005);
      if (!sedan) {
        const arc = [-0.72, -0.44, -0.14, 0.18, 0.41].map(u => cabin(u, 1, 0.219 + u * 0.074));
        arc.forEach(v => v[2] += 0.014);
        seam(trim, 0.011, arc);
        seam(trim, 0.015, [cabin(0.44, 1, 0.117), arc[2]]);
      }
    }
    const z = front + 0.348;
    box([0.112, 0.043, 0.071], [s * 0.8, 1.002, z], trim, 0.013);
    box([0.137, 0.098, 0.149], [s * 0.831, 1.052, z], body, 0.04);
    box([0.116, 0.071, 0.013], [s * 0.83, 1.052, z + 0.07], steel, 0.006);
    if (suv) seam(alloy, 0.018, [[s * 0.54, 1.36, -0.44], [s * 0.54, 1.455, -0.29], [s * 0.54, 1.467, 0.68], [s * 0.54, 1.45, 1.54], [s * 0.54, 1.36, 1.66]]);
    for (const seat of [0.055, 0.908]) {
      box([0.498, 0.359, 0.135], [s * 0.371, 1.04, seat], trim, 0.055, [0.15, 0, 0]);
      box([0.231, 0.171, 0.102], [s * 0.371, 1.265, seat + 0.045], rubber, 0.048);
    }
  }
  box([1.415, 0.126, 0.27], [0, 0.949, front + 0.405], trim, 0.048);
  box([1.498, 0.078, rear - front - 0.57], [0, 0.932, (rear + front) / 2], trim, 0.026);
  add(new THREE.TorusGeometry(0.16, 0.017, 6, 22), trim, [0.36, 1.019, -0.507], [-0.44, 0, 0]);

  // Revolved tread, sidewalls and machined rims share a single axle.
  const wheel = (profile: [number, number][]) => new THREE.LatheGeometry(profile.map(([r, x]) => new THREE.Vector2(r * R, x)), 36);
  const tyre = wheel([[0.58,-0.099],[0.82,-0.112],[0.965,-0.096],[1,-0.074],[1,-0.034],[0.974,-0.03],[1,-0.026],[1,0.026],[0.974,0.03],[1,0.034],[1,0.074],[0.965,0.096],[0.82,0.112],[0.64,0.107],[0.58,0.099]]);
  const rim = wheel([[0.58,0.088],[0.657,0.091],[0.666,0.109],[0.598,0.111],[0.576,0.095]]);
  const brake = new THREE.CylinderGeometry(0.59 * R, 0.59 * R, 0.135, 36);
  const hub = new THREE.CylinderGeometry(0.048, 0.048, 0.04, 20);
  const spoke = new THREE.BoxGeometry(0.027, R * 0.56, 0.026);
  for (const s of [-1, 1]) for (const z of axles) {
    const x = s * 0.719, turn: V = [0, 0, -s * Math.PI / 2];
    add(tyre, rubber, [x, R, z], turn);
    add(rim, alloy, [x, R, z], turn);
    add(brake, trim, [x, R, z], turn);
    add(hub, alloy, [x + 0.099 * s, R, z], turn);
    for (let k = 0; k < 5; k++) for (const f of [-1, 1]) {
      const a = (k * 2 * Math.PI) / 5 + f * 0.142;
      add(spoke, alloy, [x + 0.092 * s, R + R * 0.347 * Math.cos(a), z + R * 0.347 * Math.sin(a)], [a + f * 0.153, 0, 0]);
    }
    add(new THREE.CylinderGeometry(R + 0.044, R + 0.044, 0.022, 36), shadow, [s * 0.655, R + 0.046, z], turn);
    patch(shadow, 20, 1, (u, v) => {
      const a = u * Math.PI, p = z + (R + 0.045) * Math.cos(a);
      const [x, y] = flank(p, R + (R + 0.045) * Math.sin(a), s);
      return [lerp(x, s * 0.65, v), y, p];
    });
    const lip: V[] = [];
    for (let i = 0; i <= 20; i++) {
      const a = i * Math.PI / 20, p = z + (R + 0.045) * Math.cos(a);
      lip.push(flank(p, R + (R + 0.045) * Math.sin(a), s));
    }
    seam(suv ? trim : body, suv ? 0.023 : 0.012, lip);
  }
  return parts;
}

export function carParts(item: string, w: number, d: number, h: number, at: THREE.Matrix4, paint: Finish, cut = Infinity): MeshPart[] | null {
  if (item !== "car-sedan" && item !== "car-hatch" && item !== "car-suv") return null;
  let parts = templates.get(item);
  if (!parts) templates.set(item, parts = template(item));
  const fit = at.clone().scale(new THREE.Vector3(w / 1.8, h / 1.5, d / 4.5));
  return parts.flatMap(({ geometry, material, matrix, cast }) => {
    const transform = fit.clone().multiply(matrix);
    if (Number.isFinite(cut)) {
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      if (geometry.boundingBox!.clone().applyMatrix4(transform).min.y > cut) return [];
    }
    return [{ geometry, material: material === body ? paint : material, matrix: transform, cast }];
  });
}
