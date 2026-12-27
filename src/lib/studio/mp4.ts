// Writes an MP4 file (H.264 and AAC) with the index in front, as Instagram,
// Facebook and YouTube want it. ISO/IEC 14496-12, -14 and -15.
export interface Sample { data: Uint8Array; key: boolean }
export interface Track { samples: Sample[]; /** avcC or AudioSpecificConfig */ config: Uint8Array }

const text = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const u16 = (...v: number[]) => Uint8Array.from(v.flatMap((x) => [x >> 8, x & 255]));
const u32 = (...v: number[]) => Uint8Array.from(v.flatMap((x) => [(x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255]));
const u8 = (...v: number[]) => Uint8Array.from(v);
const zero = (n: number) => new Uint8Array(n);
function join(parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
const box = (name: string, ...parts: Uint8Array[]) => { const b = join(parts); return join([u32(b.length + 8), text(name), b]); };
const full = (name: string, flags: number, ...parts: Uint8Array[]) => box(name, u32(flags), ...parts);
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

export const FRAME = 1024; // samples in one AAC frame

export function mp4(o: { width: number; height: number; fps: number; video: Track; audio: Track | null; rate: number }): Blob {
  const { width, height, fps, video, audio, rate } = o;
  // about half a second of picture, then its sound, and so on
  const per = Math.max(1, Math.round(fps / 2));
  const order: { track: 0 | 1; samples: Sample[] }[] = [];
  let heard = 0;
  for (let i = 0; i < video.samples.length; i += per) {
    order.push({ track: 0, samples: video.samples.slice(i, i + per) });
    if (audio) {
      const until = i + per >= video.samples.length ? audio.samples.length : Math.ceil((((i + per) / fps) * rate) / FRAME);
      if (until > heard) order.push({ track: 1, samples: audio.samples.slice(heard, until) });
      heard = Math.max(heard, until);
    }
  }
  const size = (s: Sample[]) => s.reduce((a, x) => a + x.data.length, 0);
  const vTime = video.samples.length, aTime = (audio?.samples.length ?? 0) * FRAME;
  const ms = Math.round(Math.max(vTime / fps, aTime / rate) * 1000);

  const table = (k: 0 | 1, start: number, entry: Uint8Array, each: number) => {
    const chunks: number[] = [], counts: number[] = [], sizes: number[] = [], keys: number[] = [];
    let at = start;
    for (const c of order) {
      if (c.track === k) {
        chunks.push(at);
        counts.push(c.samples.length);
        for (const s of c.samples) { sizes.push(s.data.length); if (s.key) keys.push(sizes.length); }
      }
      at += size(c.samples);
    }
    const runs = counts.map((c, i) => [i + 1, c, 1]).filter((r, i) => i === 0 || counts[i - 1] !== r[1]);
    return box(
      "stbl",
      full("stsd", 0, u32(1), entry),
      full("stts", 0, u32(1, sizes.length, each)),
      ...(k === 0 ? [full("stss", 0, u32(keys.length, ...keys))] : []),
      full("stsc", 0, u32(runs.length, ...runs.flat())),
      full("stsz", 0, u32(0, sizes.length, ...sizes)),
      full("stco", 0, u32(chunks.length, ...chunks)),
    );
  };
  const track = (k: 0 | 1, start: number) => {
    const v = k === 0;
    const entry = v
      ? box("avc1", zero(6), u16(1), zero(16), u16(width, height), u32(0x480000, 0x480000, 0), u16(1), zero(32), u16(24, 0xffff), box("avcC", video.config), box("colr", text("nclx"), u16(1, 1, 1), u8(0)))
      : box("mp4a", zero(6), u16(1), zero(8), u16(2, 16, 0, 0), u32(rate * 65536 > 0xffffffff ? 0 : (rate << 16) >>> 0), esds(audio!.config));
    return box(
      "trak",
      full("tkhd", 3, u32(0, 0, k + 1, 0, v ? Math.round((vTime / fps) * 1000) : Math.round((aTime / rate) * 1000)), zero(8), u16(0, 0, v ? 0 : 0x100, 0), MATRIX, u32(v ? width * 65536 : 0, v ? height * 65536 : 0)),
      box(
        "mdia",
        full("mdhd", 0, u32(0, 0, v ? fps : rate, v ? vTime : aTime), u16(0x55c4, 0)),
        full("hdlr", 0, u32(0), text(v ? "vide" : "soun"), zero(12), text(v ? "Picture\0" : "Sound\0")),
        box("minf", v ? full("vmhd", 1, zero(8)) : full("smhd", 0, zero(4)), box("dinf", full("dref", 0, u32(1), full("url ", 1))), table(k, start, entry, v ? 1 : FRAME)),
      ),
    );
  };
  const head = box("ftyp", text("isom"), u32(512), text("isomiso2avc1mp41"));
  const moov = (start: number) =>
    box("moov", full("mvhd", 0, u32(0, 0, 1000, ms, 0x10000), u16(0x100, 0), zero(8), MATRIX, zero(24), u32(audio ? 3 : 2)), track(0, start), ...(audio ? [track(1, start)] : []));
  // the index has the same length whatever the addresses in it are
  const start = head.length + moov(0).length + 8;
  const total = order.reduce((a, c) => a + size(c.samples), 0);
  return new Blob([head, moov(start), u32(total + 8), text("mdat"), ...order.flatMap((c) => c.samples.map((s) => s.data as Uint8Array<ArrayBuffer>))], { type: "video/mp4" });
}

function esds(config: Uint8Array) {
  const part = (tag: number, ...b: Uint8Array[]) => { const x = join(b); return join([u8(tag, x.length), x]); };
  return full("esds", 0, part(3, u16(1), u8(0), part(4, u8(0x40, 0x15, 0, 0, 0), u32(128000, 128000), part(5, config)), part(6, u8(2))));
}
