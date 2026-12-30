// Shared state between the first-person walker (inside the 3D canvas) and the
// walkthrough HUD around it: where you are, what is under the cursor, and the
// "go there" commands the HUD sends (rooms, mini-map clicks).
import type { Point } from "@/lib/types";

export interface WalkPose {
  p: Point;
  yaw: number;
  /** Room you are standing in (id), if any. */
  room: string | null;
}

export interface WalkHover {
  kind: "floor" | "object" | "door" | "window" | "wall";
  label: string;
  detail?: string;
  /** Cursor position within the 3D view (px), and the view's size. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export class WalkNav {
  pose: WalkPose | null = null;
  hover: WalkHover | null = null;
  /** Walking to a destination right now. */
  moving = false;
  /** Guided tour in progress: stop i (from 1) of n. */
  tour: { i: number; n: number } | null = null;
  /** Short message for the visitor ("no way through"). */
  notice: string | null = null;
  private version = 0;
  private noticeTimer: ReturnType<typeof setTimeout> | undefined;
  private subs = new Set<() => void>();
  /** Set by the walker: walk (along a route through doorways) to p, then face yaw. */
  go: ((p: Point, yaw?: number) => boolean) | null = null;
  /** Set by the walker: walk into a room and look across it. */
  goRoom: ((roomId: string) => boolean) | null = null;

  /** Where to stand on arrival, instead of the best place found (a composed picture). */
  start: { p: Point; yaw: number; pitch: number } | null = null;
  /** The room to arrive in on that floor, instead of the entrance, and the piece to face there (item or name). */
  arrive: { plan: string; room: string; main?: string[] } | null = null;

  /** Used by the tour itself: like goRoom, without ending the tour. */
  tourRoom: ((roomId: string) => boolean) | null = null;
  /** Set by the walker: visit every room, looking around in each. */
  startTour: (() => void) | null = null;
  stopTour: (() => void) | null = null;
  /** Set by the walker: hold / release a movement key (on-screen buttons). */
  hold: ((key: string, on: boolean) => void) | null = null;

  say(text: string) {
    clearTimeout(this.noticeTimer);
    this.set({ notice: text });
    this.noticeTimer = setTimeout(() => this.set({ notice: null }), 3500);
  }

  subscribe = (f: () => void) => {
    this.subs.add(f);
    return () => {
      this.subs.delete(f);
    };
  };
  snapshot = () => this.version;
  set(patch: Partial<Pick<WalkNav, "pose" | "hover" | "moving" | "tour" | "notice">>) {
    Object.assign(this, patch);
    this.version++;
    this.subs.forEach((f) => f());
  }
}

/** Plan direction you face for a walker yaw (forward = (−sin, cos)). */
export const forwardOf = (yaw: number): Point => ({ x: -Math.sin(yaw), y: Math.cos(yaw) });
/** Walker yaw that faces direction d. */
export const yawOf = (d: Point) => Math.atan2(-d.x, d.y);
