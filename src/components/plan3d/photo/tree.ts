// The search tree over all triangles: boxes in boxes, so a ray meets its
// triangle after a few dozen steps instead of a million. Every box is cut
// where the two halves together are cheapest to search.

const BINS = 16;
/** Triangles a last box may hold. */
const LEAF = 4;
/** Below this depth boxes are simply halved, so the way down never gets too long. */
const DEEP = 26;

export interface Tree {
  /**
   * Eight numbers per box: low corner, then the cut axis (or minus the number
   * of triangles); high corner, then the second half (or the first triangle).
   * The first half follows directly.
   */
  nodes: Float32Array;
  count: number;
  /** Triangles in the order the last boxes hold them. */
  order: Uint32Array;
}

/** `pos`: nine numbers per triangle. `rest` is awaited now and then. */
export async function buildTree(pos: Float32Array, rest: () => Promise<boolean>): Promise<Tree | null> {
  const n = pos.length / 9;
  const low = new Float32Array(n * 3);
  const high = new Float32Array(n * 3);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++) {
      const [a, b, c] = [pos[i * 9 + k], pos[i * 9 + 3 + k], pos[i * 9 + 6 + k]];
      low[i * 3 + k] = Math.min(a, b, c);
      high[i * 3 + k] = Math.max(a, b, c);
    }
  const order = new Uint32Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  const nodes = new Float32Array(Math.max(1, 2 * n) * 8);
  let count = 0;

  const size = new Uint32Array(BINS * 3);
  const box = new Float64Array(BINS * 3 * 6);
  const right = new Float64Array(BINS);
  const run = new Float64Array(6);
  const [cl, ch] = [new Float64Array(3), new Float64Array(3)];
  const empty = () => {
    run[0] = run[1] = run[2] = Infinity;
    run[3] = run[4] = run[5] = -Infinity;
  };
  const area = () => {
    const [x, y, z] = [run[3] - run[0], run[4] - run[1], run[5] - run[2]];
    return x < 0 ? 0 : x * y + y * z + z * x;
  };
  const grow = (o: number) => {
    for (let k = 0; k < 3; k++) {
      if (box[o + k] < run[k]) run[k] = box[o + k];
      if (box[o + 3 + k] > run[3 + k]) run[3 + k] = box[o + 3 + k];
    }
  };

  const work: { from: number; to: number; depth: number; parent: number }[] = [{ from: 0, to: n, depth: 0, parent: -1 }];
  let since = performance.now();
  for (let job = work.pop(); job; job = work.pop()) {
    const { from, to, depth, parent } = job;
    const at = count++;
    // the second half of the box above starts here
    if (parent >= 0) nodes[parent * 8 + 7] = at;
    const o = at * 8;
    empty();
    cl.fill(Infinity);
    ch.fill(-Infinity);
    for (let i = from; i < to; i++) {
      const t = order[i] * 3;
      for (let k = 0; k < 3; k++) {
        const [a, b] = [low[t + k], high[t + k]];
        if (a < run[k]) run[k] = a;
        if (b > run[3 + k]) run[3 + k] = b;
        const c = a + b;
        if (c < cl[k]) cl[k] = c;
        if (c > ch[k]) ch[k] = c;
      }
    }
    for (let k = 0; k < 3; k++) {
      nodes[o + k] = run[k];
      nodes[o + 4 + k] = run[3 + k];
    }
    const m = to - from;
    if (m <= LEAF) {
      nodes[o + 3] = -m;
      nodes[o + 7] = from;
      continue;
    }
    let axis = ch[0] - cl[0] >= ch[1] - cl[1] ? 0 : 1;
    if (ch[2] - cl[2] > ch[axis] - cl[axis]) axis = 2;
    let mid = -1;
    if (depth < DEEP && ch[axis] > cl[axis]) {
      size.fill(0);
      for (let i = 0; i < box.length; i += 6) {
        box[i] = box[i + 1] = box[i + 2] = Infinity;
        box[i + 3] = box[i + 4] = box[i + 5] = -Infinity;
      }
      const s0 = ch[0] > cl[0] ? (BINS * 0.9999) / (ch[0] - cl[0]) : 0;
      const s1 = ch[1] > cl[1] ? (BINS * 0.9999) / (ch[1] - cl[1]) : 0;
      const s2 = ch[2] > cl[2] ? (BINS * 0.9999) / (ch[2] - cl[2]) : 0;
      for (let i = from; i < to; i++) {
        const t = order[i] * 3;
        const [a0, a1, a2, b0, b1, b2] = [low[t], low[t + 1], low[t + 2], high[t], high[t + 1], high[t + 2]];
        for (let k = 0; k < 3; k++) {
          const b = (k === 0 ? (a0 + b0 - cl[0]) * s0 : k === 1 ? (a1 + b1 - cl[1]) * s1 : (a2 + b2 - cl[2]) * s2) | 0;
          const q = k * BINS + b;
          size[q]++;
          const p = q * 6;
          if (a0 < box[p]) box[p] = a0;
          if (a1 < box[p + 1]) box[p + 1] = a1;
          if (a2 < box[p + 2]) box[p + 2] = a2;
          if (b0 > box[p + 3]) box[p + 3] = b0;
          if (b1 > box[p + 4]) box[p + 4] = b1;
          if (b2 > box[p + 5]) box[p + 5] = b2;
        }
      }
      let [best, cut] = [Infinity, 0];
      for (let k = 0; k < 3; k++) {
        if (!(ch[k] > cl[k])) continue;
        empty();
        let c = 0;
        for (let b = BINS - 1; b > 0; b--) {
          grow((k * BINS + b) * 6);
          c += size[k * BINS + b];
          right[b] = area() * c;
        }
        empty();
        c = 0;
        for (let b = 0; b < BINS - 1; b++) {
          grow((k * BINS + b) * 6);
          c += size[k * BINS + b];
          const cost = area() * c + right[b + 1];
          if (c && c < m && cost < best) [best, axis, cut] = [cost, k, b];
        }
      }
      if (best < Infinity) {
        const scale = [s0, s1, s2][axis];
        let [i, j] = [from, to - 1];
        while (i <= j) {
          const t = order[i] * 3 + axis;
          if ((((low[t] + high[t] - cl[axis]) * scale) | 0) <= cut) i++;
          else {
            const x = order[i];
            order[i] = order[j];
            order[j--] = x;
          }
        }
        mid = i;
      }
    }
    if (mid <= from || mid >= to) {
      // all in one place, or very deep: half and half
      mid = (from + to) >> 1;
      if (depth >= DEEP) order.subarray(from, to).sort((a, b) => low[a * 3 + axis] + high[a * 3 + axis] - low[b * 3 + axis] - high[b * 3 + axis]);
    }
    nodes[o + 3] = axis;
    work.push({ from: mid, to, depth: depth + 1, parent: at }, { from, to: mid, depth: depth + 1, parent: -1 });
    if (performance.now() - since > 40) {
      if (!(await rest())) return null;
      since = performance.now();
    }
  }
  return { nodes: nodes.subarray(0, count * 8), count, order };
}
