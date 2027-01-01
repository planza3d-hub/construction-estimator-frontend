import type { Point } from "@/lib/types";

/** Follow the existing route by eye, without cutting a corner with the feet. */
export function lookAhead(from: Point, path: Point[], distance = 1.05) {
  let p = from;
  for (const q of path) {
    const dx = q.x - p.x, dy = q.y - p.y;
    const length = Math.hypot(dx, dy);
    if (length > distance) return { x: p.x + dx * distance / length, y: p.y + dy * distance / length };
    distance -= length;
    p = q;
  }
  return p;
}

/** Damped heading change with a maximum angular speed, including at ±π. */
export function turnTowards(yaw: number, goal: number, dt: number, rate: number) {
  const angle = Math.atan2(Math.sin(goal - yaw), Math.cos(goal - yaw));
  const step = Math.min(rate * dt, Math.abs(angle) * -Math.expm1(-dt * 4.8));
  return yaw + Math.sign(angle) * step;
}

/** Distance in metres. Smooth the velocity over a short stride, integrating
 * the exponential exactly so the same input travels as far on slower GPUs. */
export class WalkStride {
  private vx = 0;
  private vy = 0;
  private phase = 0;
  private lift = 0;

  reset() {
    this.vx = this.vy = this.phase = this.lift = 0;
  }

  advance(x: number, y: number, speed: number, dt: number) {
    const scale = speed / Math.max(1, Math.hypot(x, y));
    const tx = x * scale, ty = y * scale;
    const tau = x || y ? 0.085 : 0.038;
    const response = -Math.expm1(-dt / tau);
    const dx = tx * dt + (this.vx - tx) * tau * response;
    const dy = ty * dt + (this.vy - ty) * tau * response;
    this.vx += (tx - this.vx) * response;
    this.vy += (ty - this.vy) * response;
    if (!x && !y && Math.hypot(this.vx, this.vy) < 0.005) this.vx = this.vy = 0;
    return { dx, dy };
  }

  /** Advance only by distance actually walked, after wall and object collisions. */
  bob(distance: number, dt: number) {
    this.phase += distance * Math.PI * 2 / 0.76;
    const target = Math.min(1, distance / Math.max(0.001, 1.5 * dt));
    this.lift += (target - this.lift) * -Math.expm1(-dt / 0.07);
    if (!target && this.lift < 0.01) this.lift = 0;
    return Math.sin(this.phase) * this.lift * 0.009;
  }
}
