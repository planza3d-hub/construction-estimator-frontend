import test from "node:test";
import assert from "node:assert/strict";
import { Box3, BoxGeometry, Matrix4, MeshStandardMaterial, PerspectiveCamera, Vector3 } from "three";
import { frontPath, TURNED } from "../src/components/design/front-tour.ts";
import { mergeParts, placeMatrix } from "../src/components/plan3d/merge.ts";

test("the front tour frames the gate and roof from every street orientation", () => {
  for (const side of ["bottom", "left", "top", "right"]) {
    const rotation = new Matrix4().makeRotationY(TURNED[side]);
    for (const aspect of [0.55, 1, 16 / 9]) {
      for (const [w, h, setback] of [[7, 7.75, 3.2], [10, 4, 1], [8, 24, 2], [24, 10, 5]]) {
        const site = new Box3(new Vector3(-w * 0.8, 0, -7), new Vector3(w * 0.8, h, setback)).applyMatrix4(rotation);
        const house = new Box3(new Vector3(-w / 2, 0, -6), new Vector3(w / 2, h, 0)).applyMatrix4(rotation);
        const tour = frontPath(house, site, side, aspect, 35);
        const view = new PerspectiveCamera(35, aspect, 0.1, 2000);
        assert.ok(tour(0).from.distanceTo(tour(1).from) < 1e-6);
        assert.ok(tour(0.3).from.distanceTo(tour(0.7).from) > 2);
        for (let i = 0; i <= 40; i++) {
          const { from, target } = tour(i / 40);
          view.position.copy(from);
          view.lookAt(target);
          view.updateMatrixWorld();
          for (const sign of [-1, 1]) {
            for (const [x, y, z] of [[w / 2, h, 0], [w / 2, 0, 0], [w * 0.8, 0, setback]]) {
              const p = new Vector3(sign * x, y, z).applyMatrix4(rotation).project(view);
              assert.ok(Math.abs(p.y) < 1 && Math.abs(p.x) < 1 && p.z < 1, JSON.stringify({ side, aspect, w, h, i, p }));
            }
          }
        }
      }
    }
  }
});

test("batching retains each reflecting pane with its own centre, normal and area", () => {
  const material = new MeshStandardMaterial({ userData: { reflecting: "glass" } });
  const geometry = new BoxGeometry();
  const parts = [0, 1].map(i => ({
    geometry, material, cast: false,
    matrix: placeMatrix([i * 3, 1.8, -1], [0, i * Math.PI / 2, 0], [1.2, 1.5, 0.012]),
  }));
  const merged = mergeParts(parts);
  assert.equal(merged.length, 1);
  const [first, other] = merged[0].geometry.userData.planes;
  assert.ok(first.normal.distanceTo(new Vector3(0, 0, 1)) < 1e-6);
  assert.ok(other.normal.distanceTo(new Vector3(1, 0, 0)) < 1e-6);
  assert.equal(other.center.x, 3);
  assert.ok(Math.abs(other.area - 1.8) < 1e-6);
  assert.equal(other.depth, 0.006);
});
