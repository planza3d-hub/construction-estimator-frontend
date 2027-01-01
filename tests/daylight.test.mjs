import test from "node:test";
import assert from "node:assert/strict";
import { Box3, Mesh, MeshBasicMaterial, Scene, Vector3, Vector4 } from "three";
import { windowLight, SLICES } from "../src/components/plan3d/window-light.ts";
import { DEFAULT_HEIGHTS, wallPieces } from "../src/components/plan3d/model.ts";
import { SkyAccess } from "../src/components/plan3d/sky-access.ts";

const area = new Vector4(-3, 0, 1 / 6, 1 / 6);
const pane = { part: "glass", wallKind: "external", cx: 0, cy: 0, z0: 0.9, z1: 2.1, length: 1.6, angle: 0 };
function sample(parts) {
  const map = windowLight(parts, area, 3);
  const { width, height, data } = map.image;
  const rows = height / SLICES;
  assert.ok(width <= 128 && rows <= 128);
  map.dispose();
  return (x, y, z) => {
    const i = Math.floor(width * (x + 3) / 6);
    const j = Math.floor(rows * y / 6);
    const k = Math.floor(SLICES * z / 3);
    const start = ((k * rows + j) * width + i) * 4;
    return Array.from(data.slice(start, start + 4));
  };
}

test("daylight falls off with distance and points through glazing at the correct height", () => {
  const at = sample([pane]);
  assert.ok(at(0, 1, 1.5)[3] > at(0, 4, 1.5)[3]);
  assert.ok(at(0, 1, 0.2)[1] > 128 && at(0, 1, 2.8)[1] < 128);
  assert.ok(at(0, 1, 1.5)[2] > 128);
  assert.ok(sample([{...pane, length: 0.38}])(0, 1, 1.5)[3] < at(0, 1, 1.5)[3]);
  assert.equal(sample([{...pane, wallKind: "internal"}])(0, 1, 1.5)[3], 0);
  assert.equal(sample([])(0, 1, 0)[3], 0);
});

test("openings in reversed walls let light into an adjoining space, solid sections stop it", () => {
  const walls = [0, 2].map((y, i) => ({
    id: "w" + i, kind: i ? "internal" : "external", thickness: 0.2,
    start: {x: 3, y}, end: {x: -3, y},
  }));
  const window = { id: "a", wall_id: "w0", kind: "window", width: 1.6, height: 1.2, position: 3 };
  const opening = { id: "b", wall_id: "w1", kind: "opening", width: 1.2, height: 2.3, position: 3 };
  const at = openings => sample(wallPieces({ walls, columns: [], openings }, DEFAULT_HEIGHTS, 3));
  assert.equal(at([window])(0, 3, 1.2)[3], 0);
  assert.ok(at([window, opening])(0, 3, 1.2)[3] > 0);
  assert.equal(at([window, opening])(-2.7, 3, 1.2)[3], 0);
});

test("a low partition blocks the floor but leaves high surfaces lit", () => {
  const at = sample([pane, { ...pane, part: "wall", cy: 2, length: 5, z0: 0, z1: 1.25 }]);
  assert.equal(at(0, 3, 0.2)[3], 0);
  assert.ok(at(0, 3, 2.2)[3] > 0);
});

test("sky visibility restores the colour pass and shadow updates after an interrupted bake", () => {
  const field = new SkyAccess(new Box3(new Vector3(-3,0,-3), new Vector3(3,6,3)));
  const scene = new Scene();
  const pane = new Mesh(undefined, new MeshBasicMaterial({transparent: true}));
  const wall = new Mesh();
  wall.castShadow = true;
  scene.add(pane, wall);
  const target = {};
  const gl = {
    autoClear: true, shadowMap: {needsUpdate: true},
    getRenderTarget: () => target, setRenderTarget(t) { this.target = t; },
    getClearColor: c => c, getClearAlpha: () => 1, setClearColor() {}, clear() {}, clearDepth() {},
    render() {
      assert.equal(pane.visible, false);
      assert.equal(wall.visible, true);
      throw Error("cancelled");
    },
  };
  assert.throws(() => field.update(gl, scene), /cancelled/);
  assert.equal(gl.target, target);
  assert.equal(scene.overrideMaterial, null);
  assert.ok(gl.autoClear && gl.shadowMap.needsUpdate && pane.visible);
  let calls = 0;
  gl.render = () => calls++;
  for (let i = 0; i < 8; i++) field.update(gl, scene);
  assert.equal(field.uniforms.accessAmount.value, 1);
  const count = calls;
  field.update(gl, scene);
  assert.equal(calls, count);
  field.reset();
  assert.equal(field.uniforms.accessAmount.value, 0);
  field.dispose();
});
