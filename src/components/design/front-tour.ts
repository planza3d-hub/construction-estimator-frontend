import { type Box3, MathUtils, Vector3 } from "three";
import type { FrontSide } from "@/lib/types";

const UP = new Vector3(0, 1, 0);
/** The local street faces +Z, regardless of which wall fronts the road. */
export const TURNED: Record<FrontSide, number> = { bottom: 0, top: Math.PI, right: Math.PI / 2, left: -Math.PI / 2 };
export const FRONT_TOUR_SECONDS = 18;

/** Fit the facade and foreground wall separately. The projecting gate is
 * usually wider and closer than the upper floors. Keep the lens level enough
 * for verticals to stay straight as the camera passes the entrance. */
export function frontPath(house: Box3, plot: Box3, side: FrontSide, aspect: number, fov: number) {
  const angle = TURNED[side];
  function street(box: Box3) {
    const a = box.min.clone().applyAxisAngle(UP, -angle);
    const b = box.max.clone().applyAxisAngle(UP, -angle);
    return { x: (a.x + b.x) / 2, half: Math.abs(a.x - b.x) / 2, front: Math.max(a.z, b.z) };
  }
  const wall = street(house), site = street(plot);
  const height = Math.max(2.5, house.max.y);
  const tan = Math.tan(MathUtils.degToRad(fov / 2));
  const slope = tan * Math.max(0.1, aspect);
  const across = Math.max(0.5, wall.half, Math.min(site.half + Math.abs(site.x - wall.x), wall.half * 1.7));
  const setback = Math.max(0, site.front - wall.front);
  const distance = Math.max((height * 0.61 + 0.35) / tan, (height * 0.5 + 0.44) / tan + setback, across * 1.1 / slope + setback, 7 + setback);
  // Preserve the sightline through the gap in the street trees, including
  // in a portrait viewport where the camera has to stand farther back.
  const sweep = Math.min(0.39, Math.atan2(9 + wall.half * 0.35, distance));
  return (progress: number) => {
    const t = MathUtils.smoothstep(progress, 0, 1);
    const pan = sweep * Math.sin(2 * Math.PI * t);
    const approach = Math.sin(Math.PI * t) ** 2;
    const range = distance * (1.04 - 0.04 * approach) + Math.hypot(0.055, Math.sin(pan)) * across;
    const aim = height * 0.48;
    const eye = Math.min(aim, Math.max(2, height * (0.45 - 0.19 * approach)));
    const from = new Vector3(wall.x + Math.sin(pan) * range, eye, wall.front + Math.cos(pan) * range);
    const target = new Vector3(wall.x, aim, wall.front);
    return { from: from.applyAxisAngle(UP, angle), target: target.applyAxisAngle(UP, angle) };
  };
}
