// Reference photos and videos, prepared in the browser: photos are made
// smaller, and from a video the clearest, most different frames are picked.
// The video itself never leaves the computer.

export interface ReferencePicture {
  id: string;
  blob: Blob;
  url: string;
  name: string;
}

/** Longest side sent on: enough to read materials, small enough to be quick. */
const EDGE = 1568;
export const VIDEO = /^video\//;

function toJpeg(source: CanvasImageSource, w: number, h: number): Promise<Blob> {
  const k = Math.min(1, EDGE / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(source, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("This picture could not be read."))), "image/jpeg", 0.88));
}

let made = 0;
export function picture(blob: Blob, name: string): ReferencePicture {
  return { id: `p${++made}`, blob, url: URL.createObjectURL(blob), name };
}

export async function photo(file: Blob, name: string): Promise<ReferencePicture> {
  const img = await createImageBitmap(file).catch(() => {
    throw new Error(`${name} is not a picture this browser can open. Use JPG, PNG or WebP.`);
  });
  try {
    return picture(await toJpeg(img, img.width, img.height), name);
  } finally {
    img.close();
  }
}

const once = (v: HTMLVideoElement, event: string, ms: number) =>
  new Promise<void>((ok, no) => {
    const t = setTimeout(() => no(new Error("The video took too long to open.")), ms);
    v.addEventListener(event, () => (clearTimeout(t), ok()), { once: true });
    v.addEventListener("error", () => (clearTimeout(t), no(new Error("This browser can't play the video. Save it as MP4 (H.264) or upload photos."))), { once: true });
  });

export interface FrameLook {
  t: number;
  /** Sharpness: blurred frames score low. */
  sharp: number;
  /** Mean brightness 0–255. */
  light: number;
  /** Small colour thumbnail to tell views apart. */
  tiny: number[];
}

/** Sharpness, brightness and a tiny thumbnail of an RGBA picture. */
export function lookAt(t: number, rgba: Uint8ClampedArray, w: number, h: number): FrameLook {
  const grey = new Float32Array(w * h);
  let light = 0;
  for (let i = 0; i < w * h; i++) {
    grey[i] = rgba[i * 4] * 0.299 + rgba[i * 4 + 1] * 0.587 + rgba[i * 4 + 2] * 0.114;
    light += grey[i];
  }
  let sum = 0;
  let sq = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const l = 4 * grey[i] - grey[i - 1] - grey[i + 1] - grey[i - w] - grey[i + w];
      sum += l;
      sq += l * l;
      n++;
    }
  const G = 6;
  const tiny = new Array<number>(G * G * 3).fill(0);
  const count = new Array<number>(G * G).fill(0);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = Math.floor((y * G) / h) * G + Math.floor((x * G) / w);
      count[c]++;
      for (let k = 0; k < 3; k++) tiny[c * 3 + k] += rgba[(y * w + x) * 4 + k];
    }
  for (let i = 0; i < tiny.length; i++) tiny[i] /= count[Math.floor(i / 3)] || 1;
  return { t, sharp: sq / n - (sum / n) ** 2, light: light / (w * h), tiny };
}

/** The clearest frames that show different views, in time order. */
export function pickFrames(looks: FrameLook[], want: number): FrameLook[] {
  const usable = looks.filter((l) => l.light > 25 && l.light < 240);
  const from = usable.length ? usable : looks;
  const gap = (a: FrameLook, b: FrameLook) => a.tiny.reduce((s, v, i) => s + Math.abs(v - b.tiny[i]), 0) / a.tiny.length;
  const best = Math.max(...from.map((l) => l.sharp), 1e-6);
  const out: FrameLook[] = [];
  while (out.length < want) {
    let top: FrameLook | null = null;
    let score = -1;
    for (const l of from) {
      if (out.includes(l)) continue;
      const apart = out.length ? Math.min(...out.map((o) => gap(o, l))) : 40;
      if (out.length && apart < 9) continue; // the same view again
      const v = Math.sqrt(l.sharp / best) * Math.min(apart, 40);
      if (v > score) [top, score] = [l, v];
    }
    if (!top) break;
    out.push(top);
  }
  return out.sort((a, b) => a.t - b.t);
}

export async function videoFrames(file: File, want: number, progress?: (part: number) => void): Promise<ReferencePicture[]> {
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = URL.createObjectURL(file);
  try {
    await once(v, "loadeddata", 20000);
    let length = v.duration;
    if (!Number.isFinite(length)) {
      // recordings made in a browser don't say how long they are
      v.currentTime = 1e7;
      await once(v, "seeked", 20000);
      length = v.duration;
    }
    if (!Number.isFinite(length) || length <= 0 || !v.videoWidth) throw new Error("This video has no picture.");
    const seek = async (t: number) => {
      const done = once(v, "seeked", 15000);
      v.currentTime = Math.min(length - 0.05, Math.max(0, t));
      await done;
    };
    const n = Math.min(40, Math.max(8, Math.round(length * 2)));
    const w = 240;
    const h = Math.max(1, Math.round((240 * v.videoHeight) / v.videoWidth));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    const looks: FrameLook[] = [];
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) * length) / n;
      await seek(t);
      g.drawImage(v, 0, 0, w, h);
      looks.push(lookAt(t, g.getImageData(0, 0, w, h).data, w, h));
      progress?.((i + 1) / (n + want));
    }
    const out: ReferencePicture[] = [];
    for (const f of pickFrames(looks, want)) {
      await seek(f.t);
      out.push(picture(await toJpeg(v, v.videoWidth, v.videoHeight), `${file.name} ${f.t.toFixed(1)} s`));
      progress?.((n + out.length) / (n + want));
    }
    return out;
  } finally {
    URL.revokeObjectURL(v.src);
    v.removeAttribute("src");
    v.load();
  }
}

/** A small copy of a picture for the version list. */
export async function small(url: string, width: number, type = "image/jpeg"): Promise<{ url: string; blob: Blob }> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = Math.min(width, img.width);
  c.height = Math.round((img.height * c.width) / img.width);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), type, 0.85));
  return { url: c.toDataURL(type, 0.8), blob };
}

const TILES = { x: 12, y: 8 };
/** The colours really in the pictures, tile by tile, so that Claude need not judge them by eye. */
export async function tones(pictures: { name: string; blob: Blob }[]): Promise<string> {
  const c = document.createElement("canvas");
  // eight samples a side for each tile; the browser averages down to them
  c.width = TILES.x * 8;
  c.height = TILES.y * 8;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const out: string[] = [];
  for (const { name, blob } of pictures) {
    const img = await createImageBitmap(blob, { resizeWidth: c.width * 2, resizeHeight: c.height * 2, resizeQuality: "high" }).catch(() => null);
    if (!img) continue;
    g.drawImage(img, 0, 0, c.width, c.height);
    img.close();
    const d = g.getImageData(0, 0, c.width, c.height).data;
    out.push(`${name}:\n${tileColours(d, c.width, TILES.x, TILES.y).map((r) => r.join(" ")).join("\n")}`);
  }
  return out.join("\n");
}

/** Mean colour of every tile of an RGBA picture, row by row. */
export function tileColours(d: ArrayLike<number>, width: number, nx: number, ny: number): string[][] {
  const [tw, th] = [width / nx, d.length / 4 / width / ny];
  return Array.from({ length: ny }, (_, j) =>
    Array.from({ length: nx }, (_, i) => {
      const sum = [0, 0, 0];
      for (let y = j * th; y < (j + 1) * th; y++) for (let x = i * tw; x < (i + 1) * tw; x++) for (let k = 0; k < 3; k++) sum[k] += d[(y * width + x) * 4 + k];
      return `#${sum.map((v) => Math.round(v / (tw * th)).toString(16).padStart(2, "0")).join("")}`;
    }),
  );
}

/** Colours of the references and of the 3D view, as sent along with them. */
export const tonesOf = (references: Blob[], view?: Blob | null) =>
  tones([...references.map((blob, i) => ({ name: `Reference picture ${i + 1}`, blob })), ...(view ? [{ name: "The 3D view", blob: view }] : [])]);
