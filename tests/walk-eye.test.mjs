import test from "node:test";
import assert from "node:assert/strict";
import { courtEntry, eyeAt, isDeck, straightFlight, stairStep } from "../src/components/design/walk-eye.ts";

test("POV is six feet above the active storey, including its plinth", () => {
  for (const z of [0, .45, 3.45, 7.25]) {
    assert.ok(Math.abs(eyeAt(z) - z - 1.8288) < 1e-10);
  }
});

test("a standing area by a gate must have a flat, clear cap at floor height", () => {
  const deck = { x: 5, y: 2, width: 1.5, depth: 2, height: .45, item: "custom-piece",
    parts: [{ shape: "box", y: .42, h: .03, w: 1.5, d: 2 }] };
  const plan = { objects: [{ item: "gate-wicket", x: 5, y: 0 }],
    walls: [{start:{x:2,y:9},end:{x:8,y:9}}] };
  assert.equal(isDeck(deck, .45), true);
  assert.equal(isDeck({ ...deck, height: 1 }, .45), false);
  assert.equal(isDeck({ ...deck, parts: [{ ...deck.parts[0], tilt: 20 }] }, .45), false);
  assert.equal(isDeck(deck, 0), false);
  assert.deepEqual(courtEntry(plan, [deck], .45, () => false), { p: {x:5,y:1.45}, yaw:0 });
  assert.deepEqual(courtEntry(plan, [deck], .45, p => p.y<2), { p: {x:5,y:2}, yaw:0 });
  assert.equal(courtEntry(plan, [deck], .45, () => true), null);
  assert.equal(courtEntry(plan, [deck], 0, () => false), null);
});


test("straight treads support a continuous ascent, landing and descent, including rotated stairs", () => {
  for (const rotation of [0, 90, -45]) {
    const piece = { item: "custom-piece", x: 4.265, y: 8.35, width: .91, depth: 4.22, rotation,
      parts: Array.from({length:16}, (_,i) => ({shape:"box", y:3*(i+1)/17-.032,
        z:2.11-(i+.5)*4.22/16+.014, w:.93, d:.294, h:.032})) };
    const flight = straightFlight(piece,0,.45,3);
    assert.ok(flight);
    const a = rotation*Math.PI/180;
    const at = (t,x=0) => ({x:piece.x-Math.sin(a)*(t-.5)*4.22+Math.cos(a)*x,
      y:piece.y+Math.cos(a)*(t-.5)*4.22+Math.sin(a)*x});
    let current = 0;
    for (const dir of [1,-1]) {
      for (let i=0; i<=101; i++) {
        const t = dir>0 ? i/100 : 1-i/100;
        const step = stairStep(flight,current,at(t-dir/100),at(t));
        assert.ok(step);
        assert.ok(Math.abs(eyeAt(step.feet)-(2.2788+Math.min(3,Math.max(0,t*3))))<1e-8);
        current = step.floor;
      }
      assert.equal(current,dir>0 ? 1 : 0);
    }
    assert.equal(stairStep(flight,0,at(.5,.31),at(.5,.25)),false);
    assert.equal(stairStep(flight,1,at(.5,.25),at(.5,.31)),false);
    assert.equal(straightFlight({...piece,parts:piece.parts.slice(1)},0,.45,3), null);
  }
});
