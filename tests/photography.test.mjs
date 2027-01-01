// Run with Node 24 or newer using node --test tests/photography.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { lightingPlan, meterExposure, meterWhite, photoCamera, photoSize, sunDirection } from "../src/components/plan3d/photography.ts";

test("the indoor meter compensates for tungsten light and ignores saturated objects", () => {
  const warm = new Float32Array([0.85, 0.61, 0.31, 1]);
  const other = new Float32Array([1, 0.01, 0.03, 1, Infinity, 0.2, 0.4, 1, 0, 0, 0, 1]);
  const gains = meterWhite(warm, true);
  assert.deepEqual(meterWhite(other, true).toArray(), [1, 1, 1]);
  assert.deepEqual(meterWhite(new Float32Array([...warm, ...other]), true), gains);
  const ratio = warm[0] * gains.r / (warm[2] * gains.b);
  assert.ok(ratio > 1 && ratio < 1.55);
});

test("the sun goes from east to west and follows the plan's north", () => {
  const east = sunDirection(7.5);
  const west = sunDirection(16.5);
  assert.ok(east.x > 0 && west.x < 0);
  assert.ok(sunDirection(12).y > east.y);
  assert.ok(sunDirection(12).z > 0);
  const rotated = sunDirection(7.5, 90);
  assert.ok(Math.abs(rotated.z - east.x) < 1e-6);
  assert.ok(Math.abs(rotated.x + east.z) < 1e-6);
  for (const time of [6.5, 12, 17.5, 19.5]) {
    assert.ok(Math.abs(sunDirection(time, 57).length() - 1) < 1e-6);
  }
});

test("photo lenses preserve eye position and heading and leave the walker untouched", () => {
  const source = new PerspectiveCamera(56, 16 / 9, 0.1, 2000);
  source.position.set(3, 4.6, -7);
  source.rotation.set(-0.43, 1.21, 0, "YXZ");
  const direction = (c) => c.getWorldDirection(new Vector3());
  const aim = direction(source);
  const horizontal = aim.clone().setY(0).normalize();
  const view = photoCamera(source, "view");
  assert.ok(direction(view).distanceTo(aim) < 1e-6);
  for (const lens of ["level", "natural"]) {
    const camera = photoCamera(source, lens);
    assert.ok(camera.position.equals(source.position));
    assert.ok(direction(camera).distanceTo(horizontal) < 1e-6);
    if (lens === "level") assert.equal(camera.fov, 56);
    else assert.ok(Math.abs(camera.getFocalLength() - 28) < 1e-6);
  }
  assert.ok(direction(source).equals(aim));
  assert.equal(source.fov, 56);
});

test("landscape and portrait photos preserve aspect within one pixel of rounding", () => {
  for (const edge of [1920, 3840]) {
    for (const aspect of [16 / 9, 9 / 16, 1, 2.35, 0.56]) {
      const { width, height } = photoSize(edge, aspect);
      assert.equal(Math.max(width, height), edge);
      assert.equal((width | height) % 2, 0);
      assert.ok(Math.abs(width - height * aspect) <= Math.max(1, aspect));
    }
  }
});

test("the light meter ignores non-finite samples and reserves space for diffuse whites", () => {
  const meter = (values) => meterExposure(Float32Array.from(values.flatMap((v) => [v, v, v, 1])), true);
  const room = Array(90).fill(0.25);
  assert.ok(meter(room) > meter([...room, ...Array(50).fill(1.3)]));
  assert.ok(meter([...room, ...Array(50).fill(1.3)]) * 1.3 <= 0.671);
  assert.ok(meter([...room, 300]) > meter(room) * 0.95);
  assert.equal(meter([NaN, Infinity]), 1);
  assert.equal(meter([0, 0]), 4);
});

test("Best uses more samples without reducing lighting resolution on slower cards", () => {
  for (const speed of [12, 200, 1500, 8500, 50000]) {
    const standard = lightingPlan(1920, 1080, speed, 256, false);
    const best = lightingPlan(1920, 1080, speed, 768, true);
    assert.ok(best.samples > standard.samples && best.samples <= 768);
    assert.ok(best.w >= standard.w && best.w <= 1920);
    assert.ok(best.h >= standard.h && best.h <= 1080);
  }
});
