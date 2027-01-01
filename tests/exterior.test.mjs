import test from "node:test";
import assert from "node:assert/strict";
import { BoxGeometry, MeshStandardMaterial } from "three";
import { waterTank, windowGrille } from "../src/components/plan3d/exterior.ts";
import { mergeParts, placeMatrix } from "../src/components/plan3d/merge.ts";

test("window bars stay in the reveal on turned and reversed walls", () => {
  for (const angle of [0, Math.PI / 2, Math.PI, 0.72]) {
    for (const side of [-1, 1]) {
      const u = Math.cos(angle), v = Math.sin(angle);
      const win = { key: "a", cx: 9, cy: 1, angle, z0: 0.92, z1: 2.24, length: 1.59, depth: 0.23 };
      const bars = windowGrille(win, -side * v, side * u);
      assert.ok(bars.length > 12);
      for (const bar of bars) {
        const x = bar.cx - win.cx, y = bar.cy - win.cy;
        assert.ok(Math.abs(u*x + v*y) + bar.length / 2 < win.length / 2);
        assert.ok(bar.z0 > win.z0 && bar.z1 < win.z1);
        const offset = side * (y*u - x*v);
        assert.ok(offset - bar.depth / 2 > 0.067 && offset + bar.depth / 2 < win.depth / 2);
      }
      assert.equal(windowGrille({ ...win, length: 0.12 }, 0, 1).length, 0);
    }
  }
});

test("a ribbed tank stays within the original volume and has a closed top", () => {
  const tank = waterTank(48);
  tank.computeBoundingBox();
  assert.ok(tank.boundingBox.max.x <= 1 && tank.boundingBox.min.z >= -1);
  assert.equal(tank.boundingBox.min.y, -0.5);
  assert.equal(tank.boundingBox.max.y, 0.5);
  const p = tank.getAttribute("position");
  assert.ok(Array.from({ length: p.count }, (_, i) => i).some(i => p.getX(i) === 0 && p.getZ(i) === 0 && p.getY(i) === 0.5));
});

test("travertine grains line up across different wall heights and directions", () => {
  const material = new MeshStandardMaterial({ userData: { project: 1.8, upright: true, coursed: true } });
  const parts = [0, Math.PI].map((angle, i) => ({
    geometry: new BoxGeometry(1.1, 1 + i, 0.2),
    matrix: placeMatrix([4 + 1.1 * i, 0.5 + i / 2, 2], [0, angle, 0]), material, cast: true,
  }));
  const [{ geometry }] = mergeParts(parts);
  const { position, normal, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    if (normal.getZ(i) < 0.9) continue;
    assert.ok(Math.abs(uv.getX(i) * 1.8 - position.getX(i)) < 1e-6);
    assert.ok(Math.abs(uv.getY(i) * 1.8 - position.getY(i)) < 1e-6);
  }
});
