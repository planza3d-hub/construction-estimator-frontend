// Music for videos, composed here note by note: nobody else has rights in it.
// The voices are laid over it and the music steps back while they speak.
import type { Music } from "./types";

export const RATE = 48_000;
export interface Voice { at: number; sound: AudioBuffer }

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Always the same tune for the same video. */
function dice(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function noise(ctx: BaseAudioContext, secs: number, fall: number) {
  const b = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * secs), ctx.sampleRate), r = dice(7);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] = (r() * 2 - 1) * (1 - i / d.length) ** fall;
  }
  return b;
}

type Note = (ctx: BaseAudioContext, to: AudioNode, from: number) => void;
const PIECE = 2.56, TAIL = 4.6; // whole blocks of 128 samples, so every note sounds as in one piece

/** Every note is a chain of nodes that costs time over the whole length, so the
 *  notes are rendered in short pieces side by side and then put together. */
async function compose(ctx: OfflineAudioContext, out: AudioNode, mood: Exclude<Music, "none">, length: number) {
  const pieces = new Map<number, Note[]>();
  const later = (at: number, n: Note) => { const k = Math.floor(at / PIECE); pieces.set(k, [...(pieces.get(k) ?? []), n]); };
  const hall = ctx.createConvolver(), wet = ctx.createGain(), dry = ctx.createGain();
  hall.buffer = noise(ctx, mood === "calm" ? 2.8 : 1.6, 3);
  wet.gain.value = mood === "calm" ? 0.32 : 0.18;
  dry.connect(out);
  hall.connect(wet).connect(out);
  const tone = (type: OscillatorType, f: number, at: number, long: number, loud: number, o: { attack?: number; cut?: number; pan?: number; fall?: boolean; detune?: number } = {}) => {
    if (at >= length) return;
    later(at, (ctx, to, zero) => {
      at = Math.max(0, at - zero);
      const n = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createBiquadFilter(), p = ctx.createStereoPanner();
      n.type = type;
      n.frequency.value = f;
      n.detune.value = o.detune ?? 0;
      l.type = "lowpass";
      l.frequency.value = o.cut ?? 4000;
      p.pan.value = o.pan ?? 0;
      const a = o.attack ?? 0.006;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(loud, at + a);
      if (o.fall !== false) g.gain.exponentialRampToValueAtTime(0.0001, at + long);
      else { g.gain.setValueAtTime(loud, at + Math.max(a, long - 0.7)); g.gain.linearRampToValueAtTime(0.0001, at + long + 0.7); }
      n.connect(l).connect(g).connect(p).connect(to);
      n.start(at);
      n.stop(at + long + 0.8);
    });
  };
  const hiss = noise(ctx, 0.3, 6);
  const hat = (at: number, loud: number) => {
    if (at >= length) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = hiss;
    f.type = "highpass";
    f.frequency.value = 8000;
    g.gain.setValueAtTime(loud, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
    s.connect(f).connect(g).connect(dry);
    s.start(at);
  };
  const drum = (at: number, from: number, to: number, long: number, loud: number) => {
    if (at >= length) return;
    later(at, (ctx, into, zero) => {
      at = Math.max(0, at - zero);
      const n = ctx.createOscillator(), g = ctx.createGain();
      n.frequency.setValueAtTime(from, at);
      n.frequency.exponentialRampToValueAtTime(to, at + long * 0.35);
      g.gain.setValueAtTime(loud, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + long);
      n.connect(g).connect(into);
      n.start(at);
      n.stop(at + long);
    });
  };
  const r = dice(mood.length * 97);

  if (mood === "calm") {
    const beat = 60 / 74, bar = beat * 4;
    const chords = [[48, 55, 64, 67, 71], [45, 52, 60, 64, 67], [41, 48, 57, 60, 64], [43, 50, 59, 62, 69]];
    for (let b = 0, at = 0; at < length; b++, at += bar) {
      const c = chords[b % 4];
      c.forEach((m, i) => { for (const d of [-6, 6]) tone("sawtooth", hz(m), at, bar, 0.016, { attack: 0.9, cut: 620 + i * 90, pan: (i - 2) * 0.25, fall: false, detune: d }); });
      tone("sine", hz(c[0] - 12), at, bar, 0.11, { attack: 0.08, fall: false });
      for (let i = 0; i < 8; i++) if (i === 0 || r() > 0.3) tone("triangle", hz(c[2 + ((i * 2 + b) % 3)] + 12), at + i * beat / 2, 1.6, 0.06, { cut: 2600, pan: r() - 0.5 });
    }
  } else if (mood === "bright") {
    const beat = 60 / 112, bar = beat * 4;
    const chords = [[60, 64, 67, 72], [55, 59, 62, 67], [57, 60, 64, 69], [53, 57, 60, 65]];
    for (let b = 0, at = 0; at < length; b++, at += bar) {
      const c = chords[b % 4];
      for (let i = 0; i < 4; i++) { if (b || i) drum(at + i * beat, 130, 46, 0.22, 0.34); if (b > 0) hat(at + (i + 0.5) * beat, 0.09); }
      for (const [i, l] of [[0, 1], [1.5, 0.5], [2.5, 1]]) tone("triangle", hz(c[0] - 24), at + i * beat, beat * l + 0.15, 0.2, { cut: 900 });
      for (let i = 0; i < 8; i++) { const m = c[[0, 2, 1, 3, 2, 1, 3, 2][i]] + 12; tone("square", hz(m), at + (i * beat) / 2, 0.42, 0.034, { cut: 2300, pan: i % 2 ? 0.35 : -0.35 }); tone("sine", hz(m), at + (i * beat) / 2, 0.8, 0.07); }
      c.forEach((m) => tone("sawtooth", hz(m), at, bar, 0.012, { attack: 0.3, cut: 1100, fall: false }));
    }
  } else {
    // plucked strings over a drone, with hand drums in a rhythm of eight
    const beat = 60 / 100, bar = beat * 4, sa = 62, scale = [0, 2, 4, 7, 9, 12, 14, 16];
    let step = 4;
    for (let b = 0, at = 0; at < length; b++, at += bar) {
      for (const [i, m] of [[0, sa - 5], [1, sa], [2, sa], [3, sa - 12]]) for (const d of [-5, 5]) tone("sawtooth", hz(m), at + i * beat, 2.4, 0.026, { cut: 1500, pan: d / 12, detune: d });
      for (let i = 0; i < 8; i++) {
        const when = at + (i * beat) / 2;
        if (i % 4 === 0) drum(when, 150, 72, 0.5, 0.3);
        if ([2, 3, 6].includes(i)) drum(when, 420, 330, 0.14, 0.16);
        if (i % 2) hat(when, 0.05);
        if (i === 0 || r() > 0.35) {
          step = Math.min(7, Math.max(0, step + Math.round((r() - 0.5) * 3.4)));
          const f = hz(sa + 12 + scale[b % 4 === 3 && i === 0 ? 5 : step]);
          tone("sawtooth", f, when, 0.75, 0.055, { cut: 2700, pan: 0.15 });
          tone("triangle", f * 2, when, 0.4, 0.028, { pan: -0.15 });
        }
      }
    }
  }
  await Promise.all([...pieces].map(async ([k, notes]) => {
    const c = new OfflineAudioContext(2, Math.ceil((PIECE + TAIL) * RATE), RATE);
    for (const n of notes) n(c, c.destination, k * PIECE);
    const s = ctx.createBufferSource();
    s.buffer = await c.startRendering();
    s.connect(dry);
    s.connect(hall);
    s.start(k * PIECE);
  }));
}

const done = new Map<string, Promise<AudioBuffer>>();
/** The whole sound of a video; the last ones are kept, so playing again starts at once. */
export function mix(music: Music, voices: Voice[], length: number): Promise<AudioBuffer> {
  const key = [music, length.toFixed(3), ...voices.map((v) => `${v.at.toFixed(3)}/${v.sound.length}/${v.sound.getChannelData(0)[v.sound.length >> 1]}`)].join("|");
  let job = done.get(key);
  if (!job) {
    job = render(music, voices, length);
    done.set(key, job);
    job.catch(() => done.delete(key));
    if (done.size > 4) done.delete(done.keys().next().value!);
  }
  return job;
}
async function render(music: Music, voices: Voice[], length: number): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(length * RATE), RATE);
  const end = ctx.createDynamicsCompressor();
  end.threshold.value = -10;
  end.ratio.value = 8;
  end.connect(ctx.destination);
  if (music !== "none") {
    const g = ctx.createGain(), loud = 0.85, low = 0.26;
    g.gain.setValueAtTime(0, 0);
    g.gain.linearRampToValueAtTime(loud, 0.25);
    for (const v of voices) {
      g.gain.setTargetAtTime(low, Math.max(0.25, v.at - 0.15), 0.08);
      g.gain.setTargetAtTime(loud, v.at + v.sound.duration + 0.1, 0.25);
    }
    const out = ctx.createGain();
    out.gain.setValueAtTime(1, Math.max(0, length - 1.4));
    out.gain.linearRampToValueAtTime(0, length);
    g.connect(out).connect(end);
    await compose(ctx, g, music, length);
  }
  for (const v of voices) {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = v.sound;
    g.gain.value = 1.15;
    s.connect(g).connect(end);
    s.start(v.at);
  }
  const out = await ctx.startRendering();
  // as loud as other videos in a feed
  let top = 0;
  for (let c = 0; c < 2; c++) for (const x of out.getChannelData(c)) top = Math.max(top, Math.abs(x));
  const gain = top > 0.001 ? Math.min(5, 0.89 / top) : 1;
  for (let c = 0; c < 2; c++) { const d = out.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= gain; }
  return out;
}

export async function decode(b: Blob): Promise<AudioBuffer> {
  return new OfflineAudioContext(2, RATE, RATE).decodeAudioData(await b.arrayBuffer());
}
