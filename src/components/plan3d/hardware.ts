import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Box } from "./model";
import { placeMatrix, type MeshPart } from "./merge";

const satin = new THREE.MeshStandardMaterial({ color: "#b9b5aa", roughness: 0.28, metalness: 0.82 });
const bronze = new THREE.MeshStandardMaterial({ color: "#554b40", roughness: 0.36, metalness: 0.62 });
const gasket = new THREE.MeshStandardMaterial({ color: "#292826", roughness: 0.84 });
const lever = new RoundedBoxGeometry(0.13, 0.019, 0.022, 2, 0.007);
const barrel = new THREE.CylinderGeometry(1, 1, 1, 16);
const strip = new THREE.BoxGeometry();
const surround = new THREE.MeshStandardMaterial({ color: "#654633", roughness: 0.42 });
const sill = new THREE.MeshPhysicalMaterial({ color: "#d6cebf", roughness: 0.32, clearcoat: 0.32 });
const latch = new RoundedBoxGeometry(0.016, 0.108, 0.018, 2, 0.007);
const porcelain = new THREE.MeshStandardMaterial({ color: "#eee9df", roughness: 0.35 });
const plate = new RoundedBoxGeometry(0.151, 0.088, 0.009, 2, 0.004);
const rocker = new RoundedBoxGeometry(0.046, 0.047, 0.008, 2, 0.003);

/** Follow the actual leaf angle and hinge picked by wallPieces. Small hardware
 * uses the same merged material groups on both sides of every storey. */
export function openingHardware(pieces: Box[]): MeshPart[] {
  const parts: MeshPart[] = [];
  const jambs = new Map<string, Box>();
  for (const b of pieces) if (b.part === "frame") jambs.set(b.key, b);
  for (const p of pieces) {
    const h = p.z1 - p.z0;
    const jamb = p.part === "frame" && p.key.endsWith("-dj1");
    if (!jamb && ((p.part !== "door" && p.part !== "glass") || p.length < 0.42 || h < 0.45)) continue;
    const at = placeMatrix([p.cx, p.z0, -p.cy], [0, p.angle, 0]);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, w = 1, height = 1, d = 1, turn = 0) =>
      parts.push({ geometry: g, material: m, cast: false, matrix: at.clone().multiply(placeMatrix([x, y, z], [turn, 0, 0], [w, height, d])) });
    const edge = p.length / 2, lock = Math.min(1.02, h * 0.5);
    if (jamb) {
      const other = jambs.get(p.key.slice(0, -1) + "2");
      if (!other || h < 1) continue;
      const span = Math.hypot(other.cx - p.cx, other.cy - p.cy);
      // A rebated lining and narrow casing cover the joint with the plaster.
      add(strip, surround, span / 2, h - 0.019, 0, span + 0.06, 0.038, p.depth);
      if (p.wallKind === "external") continue;
      // Place a faceplate only on a full wall run past the latch jamb.
      const boardX = span + 0.255;
      const u = Math.cos(p.angle), v = Math.sin(p.angle);
      const hasWall = pieces.some(b => {
        if (b.part !== "wall" || b.z0 > 1.06 || b.z1 < 1.16 || Math.abs(b.angle - p.angle) > 0.001) return false;
        const dx = b.cx - p.cx, dy = b.cy - p.cy;
        return Math.abs(dx * u + dy * v - boardX) + 0.08 <= b.length / 2 && Math.abs(dx * v - dy * u) < 0.001;
      });
      for (const s of [-1, 1]) {
        const z = s * (p.depth / 2 + 0.005);
        if (hasWall) {
          // The jamb depth includes a 10 mm allowance on each wall face.
          const surface = z - s * 0.009;
          add(plate, porcelain, boardX, 1.11, surface);
          for (const x of [boardX - 0.032, boardX + 0.032]) {
            add(strip, bronze, x, 1.11, surface + s * 0.005, 0.05, 0.051, 0.002);
            add(rocker, porcelain, x, 1.11, surface + s * 0.009, 1, 1, 1, s * 0.11);
          }
        }
        for (const x of [0, span]) {
          add(strip, surround, x, h / 2, z, 0.074, h, 0.017);
          add(strip, bronze, x + (x ? 0.029 : -0.029), h / 2, z + s * 0.009, 0.004, h, 0.004);
        }
        add(strip, surround, span / 2, h + 0.012, z, span + 0.074, 0.068, 0.017);
      }
    } else if (p.part === "door") {
      for (const y of [0.13, h / 2, h - 0.13]) add(barrel, bronze, -edge, y, -0.023, 0.008, 0.094, 0.008);
      for (const s of [-1, 1]) {
        const x = edge - 0.073;
        for (const y of [lock, lock - 0.096]) {
          add(barrel, bronze, x, y, s * 0.024, 0.032, 0.009, 0.032, Math.PI / 2);
          add(barrel, satin, x, y, s * 0.03, 0.029, 0.006, 0.029, Math.PI / 2);
        }
        add(barrel, satin, x, lock, s * 0.049, 0.012, 0.041, 0.012, Math.PI / 2);
        add(lever, satin, x - 0.056, lock, s * 0.069);
        add(strip, gasket, x, lock - 0.096, s * 0.034, 0.004, 0.014, 0.002);
        // Fine inlay set inside the timber perimeter.
        for (const side of [-1, 1]) {
          add(strip, bronze, side * (edge - 0.139), h / 2, s * 0.0206, 0.005, h - 0.29, 0.002);
          add(strip, bronze, 0, h / 2 + side * (h / 2 - 0.145), s * 0.0206, p.length - 0.273, 0.005, 0.002);
        }
      }
    } else {
      if (p.z0 >= 0.35 && h > 0.66) {
        add(strip, sill, 0, 0.013, 0, p.length - 0.004, 0.026, 0.26);
        const x = p.length > 1.1 ? 0.04 : edge - 0.069;
        const y = Math.min(0.58, h * 0.5);
        for (const side of [-1, 1]) {
          add(strip, gasket, x, y, side * 0.038, 0.029, 0.141, 0.02);
          add(latch, satin, x, y, side * 0.057);
        }
      }
      for (const side of [-1, 1]) {
        add(strip, gasket, side * (edge - 0.05), h / 2, 0, 0.018, h - 0.091, 0.034);
        add(strip, gasket, 0, h / 2 + side * (h / 2 - 0.05), 0, p.length - 0.091, 0.018, 0.034);
        if (h < 1.8 || p.z0 > 0.1 || p.length < 1.1) continue;
        // Sliding glass doors have a pull on each side of the moving sash.
        const x = edge - 0.073;
        add(barrel, satin, x, lock, side * 0.082, 0.011, 0.31, 0.011);
        for (const y of [lock - 0.122, lock + 0.122])
          add(barrel, satin, x, y, side * 0.051, 0.009, 0.062, 0.009, Math.PI / 2);
      }
    }
  }
  return parts;
}
