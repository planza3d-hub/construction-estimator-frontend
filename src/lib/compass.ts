// Directions on a drawing. `north` is the angle, in degrees clockwise, from
// "up" on the drawing to north.

export type Dir = "N" | "E" | "S" | "W";
export type Dir8 = Dir | "NE" | "SE" | "SW" | "NW";

export const DIRS: Dir[] = ["N", "E", "S", "W"];
export const DIRS8: Dir8[] = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

export const DIR_WORD: Record<Dir8, string> = {
  N: "North",
  NE: "North-east",
  E: "East",
  SE: "South-east",
  S: "South",
  SW: "South-west",
  W: "West",
  NW: "North-west",
};

/** One colour per direction, the same everywhere. */
export const DIR_COLOR: Record<Dir, string> = { N: "#c2352b", E: "#b87400", S: "#1f7a4d", W: "#2563a8" };

const turn = (deg: number) => ((deg % 360) + 360) % 360;

/** The direction that lies `up` degrees clockwise from the top of the drawing. */
export function dirAt(up: number, north: number): Dir8 {
  return DIRS8[Math.round(turn(up - north) / 45) % 8];
}

/** What the four sides of the drawing look towards: top, right, bottom, left. */
export function sidesOf(north: number): [Dir8, Dir8, Dir8, Dir8] {
  return [dirAt(0, north), dirAt(90, north), dirAt(180, north), dirAt(270, north)];
}

/** `north` for a drawing whose bottom side looks towards `facing`. */
export function northFor(facing: Dir8): number {
  return turn(180 - DIRS8.indexOf(facing) * 45);
}

/** The direction the bottom of the drawing looks towards. */
export const facingOf = (north: number): Dir8 => dirAt(180, north);
