import test from "node:test";
import assert from "node:assert/strict";
import { Box3, Matrix4, MeshPhysicalMaterial, Vector3 } from "three";
import { WalkStride, lookAhead, turnTowards } from "../src/components/design/walk-stride.ts";
import { carParts } from "../src/components/plan3d/cars.ts";
import { floorLight } from "../src/components/plan3d/floor-light.ts";
import { grassExclusions, grassTufts } from "../src/components/plan3d/grass.ts";

test("a doorway turn looks ahead, leaves the route intact and takes the short arc", () => {
  const path = [{ x: 0, y: 0.5 }, { x: 2, y: 0.5 }];
  assert.deepEqual(lookAhead({ x: 0, y: 0 }, path, 1), { x: 0.5, y: 0.5 });
  assert.equal(path.length, 2);
  assert.equal(lookAhead(path[0], path, 5), path[1]);
  const yaw = Math.PI - 0.05;
  const turn = turnTowards(yaw, -Math.PI + 0.05, 0.1, 1.18);
  assert.ok(turn > yaw && turn < yaw + 0.1);
  assert.ok(Math.abs(turnTowards(0, 2.8, 0.05, 1.18)) <= 1.18 * 0.05);
});

test("keyboard walking covers the same distance across frame rates and diagonals", () => {
  function walk(fps, diagonal) {
    const stride = new WalkStride();
    let x = 0, y = 0, lift = 0;
    for (let i = 0; i < 2 * fps; i++) {
      const key = i < fps ? 1 : 0;
      const { dx, dy } = stride.advance(key, diagonal ? key : 0, 1.5, 1 / fps);
      x += dx;
      y += dy;
      lift = stride.bob(Math.hypot(dx, dy), 1 / fps);
      assert.ok(Math.abs(lift) <= 0.009);
    }
    assert.equal(Math.abs(lift), 0);
    assert.deepEqual(stride.advance(0, 0, 1.5, 1 / fps), { dx: 0, dy: 0 });
    return Math.hypot(x, y);
  }
  const distance = walk(60, false);
  assert.ok(distance > 1.4 && distance < 1.5);
  for (const fps of [15, 30, 60, 120]) assert.ok(Math.abs(walk(fps, true) - distance) < 0.001);
  const stride = new WalkStride();
  stride.advance(1, 0, 1.5, 0.2);
  assert.equal(stride.bob(0, 0.2), 0);
  stride.reset();
  assert.equal(stride.advance(0, 0, 1.5, 0.1).dx, 0);
});

test("turned driveways exclude grass, with stable placement and a fixed triangle budget", () => {
  const blocked = grassExclusions([{ item: "driveway", x: 0, y: 0, width: 1, depth: 4, rotation: 45 }]);
  assert.ok(blocked(-1, 1));
  assert.ok(!blocked(1, 1));
  const rect = { x0: -2, y0: -2, x1: 2, y1: 2 };
  const a = grassTufts(rect, 300, blocked);
  const b = grassTufts(rect, 300, blocked);
  const { position, uv, normal } = a.attributes;
  assert.ok(position.count > 0 && position.count <= 300 * 12);
  assert.deepEqual(position.array, b.attributes.position.array);
  assert.equal(normal.count, position.count);
  assert.equal(uv.count, position.count);
  for (let i = 0; i < position.count; i += 3) {
    const x = (position.getX(i) + position.getX(i + 1)) / 2;
    const y = -(position.getZ(i) + position.getZ(i + 1)) / 2;
    assert.ok(!blocked(x, y));
    assert.ok(position.getY(i + 2) > 0 && position.getY(i + 2) < 0.08);
  }
  assert.equal(grassTufts(rect, 300, () => true), null);
});

test("cars fit the placed footprint, touch the ground and keep independent paint", () => {
  const at = new Matrix4().makeRotationY(Math.PI / 2).scale(new Vector3(-1, 1, 1)).setPosition(8, 0.4, -2);
  const paint = new MeshPhysicalMaterial();
  for (const [item, w, d, h] of [["car-sedan", 1.8, 4.5, 1.5], ["car-suv", 1.9, 4.7, 1.8], ["car-hatch", 1.7, 3.85, 1.5]]) {
    const parts = carParts(item, w, d, h, at, paint);
    const bounds = new Box3(), point = new Vector3();
    for (const { geometry, matrix } of parts) {
      const p = geometry.attributes.position;
      for (let i = 0; i < p.count; i++) bounds.expandByPoint(point.fromBufferAttribute(p, i).applyMatrix4(matrix));
    }
    assert.ok(Math.abs(bounds.min.y - 0.4) < 1e-5, item);
    assert.ok(Math.abs(bounds.max.y - 0.4 - h) < 0.01, item);
    assert.ok(Math.max(bounds.max.x - 8, 8 - bounds.min.x) <= d / 2 + 1e-5, item);
    assert.ok(Math.max(bounds.max.z + 2, -2 - bounds.min.z) <= w / 2 + 1e-5, item);
    assert.ok(parts.some(p => p.material === paint));
    const other = carParts(item, w, d, h, at, new MeshPhysicalMaterial());
    assert.equal(other[0].geometry, parts[0].geometry);
    assert.ok(!other.some(p => p.material === paint));
    assert.deepEqual(carParts(item, w, d, h, at, paint, 0.38), []);
  }
  assert.equal(carParts("scooter", 1, 2, 1, at, paint), null);
});

test("ambient light falls under furniture and near walls, with clear doorways and local window light", () => {
  const { map } = floorLight({
    rooms: [{ polygon: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 0, y: 5 }] }],
    walls: [{ id: "south", kind: "external", start: { x: 0, y: 0 }, end: { x: 6, y: 0 }, thickness: 0.2 }],
    openings: [
      { wall_id: "south", kind: "door", position: 5, width: 1 },
      { wall_id: "south", kind: "window", position: 2, width: 1.5 },
    ],
    objects: [{ item: "bed-double", x: 3, y: 3, rotation: 90, width: 1.5, depth: 2 }],
  });
  const sample = (x, y, channel) => map.image.data[(Math.floor(y * 40) * map.image.width + Math.floor(x * 40)) * 2 + channel];
  assert.ok(sample(3, 3, 0) < sample(5, 3, 0));
  assert.ok(sample(0.5, 0.1, 0) < sample(5, 0.1, 0));
  assert.ok(sample(2, 0.4, 1) > sample(2, 2, 1));
  assert.equal(sample(5, 3, 1), 0);
  map.dispose();
});
