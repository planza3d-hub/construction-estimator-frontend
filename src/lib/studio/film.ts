// From a design to files: pictures and videos. All of it happens in the
// browser of the user, so making a video costs nothing and loads no server.
import { type Assets, drawScene } from "./draw";
import { FRAME, mp4, type Sample } from "./mp4";
import { RATE, type Voice, mix } from "./sound";
import { type Brand, type Design, SIZE } from "./types";

export type Sounds = Map<string, AudioBuffer>;
const FPS = 30, CROSS = 0.45, VOICE_FROM = 0.3;

/** A scene is never shorter than what is said in it. */
export const lengths = (d: Design, sounds: Sounds) => d.scenes.map((s) => Math.max(s.seconds, s.spoken ? (sounds.get(s.spoken.id)?.duration ?? 0) + VOICE_FROM + 0.45 : 0));
export function timing(d: Design, sounds: Sounds) {
  const each = lengths(d, sounds);
  let at = 0;
  const starts = each.map((x) => (at += x) - x);
  return { each, starts, total: at };
}

const canvas = (w: number, h: number) => Object.assign(document.createElement("canvas"), { width: w, height: h });

/** One moment of the video; scenes fade into each other. */
export function drawFrame(ctx: CanvasRenderingContext2D, d: Design, assets: Assets, brand: Brand, time: { each: number[]; starts: number[]; total: number }, at: number, spare: HTMLCanvasElement) {
  const last = d.scenes.length - 1;
  let i = 0;
  while (i < last && at >= time.starts[i + 1]) i++;
  const t = at - time.starts[i];
  const scene = (c: CanvasRenderingContext2D, k: number, tt: number) => drawScene(c, { design: d, index: k, assets, brand, t: tt, of: time.each[k] + (k < last ? CROSS : 0) });
  if (i > 0 && t < CROSS) {
    scene(ctx, i - 1, time.each[i - 1] + t);
    const s = spare.getContext("2d")!;
    s.setTransform(ctx.getTransform());
    scene(s, i, t);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = t / CROSS;
    ctx.drawImage(spare, 0, 0);
    ctx.restore();
  } else scene(ctx, i, t);
  return i;
}

/** One page as a picture. */
export async function still(d: Design, index: number, assets: Assets, brand: Brand, o: { scale?: number; type?: "image/jpeg" | "image/png"; quality?: number } = {}): Promise<Blob> {
  const k = o.scale ?? 1, [w, h] = SIZE[d.format];
  const c = canvas(Math.round(w * k), Math.round(h * k)), ctx = c.getContext("2d")!;
  ctx.scale(k, k);
  drawScene(ctx, { design: d, index, assets, brand });
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The picture could not be made."))), o.type ?? "image/jpeg", o.quality ?? 0.93));
}

export const voicesOf = (d: Design, sounds: Sounds, starts: number[]): Voice[] =>
  d.scenes.flatMap((s, i) => { const b = s.spoken && sounds.get(s.spoken.id); return b ? [{ at: starts[i] + VOICE_FROM, sound: b }] : []; });

const LIMIT = 44 * 1024 * 1024; // what the server takes, with room to spare

/** Film clips have to show exactly the frame of this moment. */
async function seek(v: HTMLVideoElement, t: number) {
  const to = Math.min(t, Math.max(0, v.duration - 0.05));
  if (Math.abs(v.currentTime - to) < 0.001 && v.readyState >= 2) return;
  await new Promise<void>((ok, no) => {
    const stop = setTimeout(() => no(new Error("A film clip could not be read. Take it out of the scene and try again.")), 10_000);
    v.addEventListener("seeked", () => { clearTimeout(stop); ok(); }, { once: true });
    v.currentTime = to;
  });
}

export async function film(d: Design, assets: Assets, brand: Brand, sounds: Sounds, progress: (part: number) => void, stop: AbortSignal): Promise<{ blob: Blob; seconds: number }> {
  const [w, h] = SIZE[d.format], time = timing(d, sounds);
  const frames = Math.round(time.total * FPS);
  const bitrate = Math.min(9_000_000, Math.floor((LIMIT * 8) / time.total) - 160_000);
  const old = "This browser cannot make videos. Use the current Chrome or Edge on a computer.";
  if (typeof VideoEncoder === "undefined" || typeof AudioEncoder === "undefined") throw new Error(old);
  const vc: VideoEncoderConfig = { codec: "avc1.640028", width: w, height: h, bitrate, framerate: FPS, avc: { format: "avc" }, latencyMode: "quality" };
  const ac: AudioEncoderConfig = { codec: "mp4a.40.2", sampleRate: RATE, numberOfChannels: 2, bitrate: 128_000 };
  const can = async (hardwareAcceleration: HardwareAcceleration) => (await VideoEncoder.isConfigSupported({ ...vc, hardwareAcceleration }).catch(() => null))?.supported;
  // software first: the same good picture on every computer
  vc.hardwareAcceleration = (await can("prefer-software")) ? "prefer-software" : "no-preference";
  if (!(await can(vc.hardwareAcceleration)) || !(await AudioEncoder.isConfigSupported(ac)).supported) throw new Error(old);

  let broken: Error | null = null;
  const track = () => ({ samples: [] as Sample[], config: new Uint8Array() });
  const video = track(), audio = track();
  let before = -1;
  const take = (to: ReturnType<typeof track>, ordered: boolean) => (c: EncodedVideoChunk | EncodedAudioChunk, m?: { decoderConfig?: { description?: AllowSharedBufferSource } }) => {
    if (ordered) { if (c.timestamp <= before) broken = new Error("The video could not be written."); before = c.timestamp; }
    const data = new Uint8Array(c.byteLength);
    c.copyTo(data);
    to.samples.push({ data, key: c.type === "key" });
    const x = m?.decoderConfig?.description;
    if (x) to.config = ArrayBuffer.isView(x) ? new Uint8Array(x.buffer as ArrayBuffer, x.byteOffset, x.byteLength).slice() : new Uint8Array(x as ArrayBuffer).slice();
  };
  const oops = (e: Error) => { broken = e; };
  const ve = new VideoEncoder({ output: take(video, true), error: oops }), ae = new AudioEncoder({ output: take(audio, false), error: oops });
  try {
    ve.configure(vc);
    ae.configure(ac);
    const sound = await mix(d.music, voicesOf(d, sounds, time.starts), time.total);
    const L = sound.getChannelData(0), R = sound.getChannelData(1);
    for (let at = 0; at < L.length; at += FRAME * 40) {
      const n = Math.min(FRAME * 40, L.length - at), both = new Float32Array(n * 2);
      both.set(L.subarray(at, at + n));
      both.set(R.subarray(at, at + n), n);
      const a = new AudioData({ format: "f32-planar", sampleRate: RATE, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((at / RATE) * 1e6), data: both });
      ae.encode(a);
      a.close();
    }
    const c = canvas(w, h), spare = canvas(w, h), ctx = c.getContext("2d", { alpha: false })!;
    for (let f = 0; f < frames; f++) {
      if (stop.aborted) throw new DOMException("stopped", "AbortError");
      if (broken) throw broken;
      const at = f / FPS;
      for (const [i, s] of d.scenes.entries()) {
        const v = s.clip && assets.photos.get(s.clip.media);
        if (v instanceof HTMLVideoElement && at >= time.starts[i] && at < time.starts[i] + time.each[i] + CROSS) await seek(v, at - time.starts[i]);
      }
      drawFrame(ctx, d, assets, brand, time, at, spare);
      const frame = new VideoFrame(c, { timestamp: Math.round((f * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
      ve.encode(frame, { keyFrame: f % (FPS * 2) === 0 });
      frame.close();
      // not faster than it can be written, and the page stays usable
      while (ve.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 4));
      if (f % 6 === 0) { progress(f / frames); await new Promise((r) => setTimeout(r)); }
    }
    await Promise.all([ve.flush(), ae.flush()]);
    if (broken) throw broken;
    progress(1);
    return { blob: mp4({ width: w, height: h, fps: FPS, video, audio, rate: RATE }), seconds: frames / FPS };
  } finally {
    if (ve.state !== "closed") ve.close();
    if (ae.state !== "closed") ae.close();
  }
}
