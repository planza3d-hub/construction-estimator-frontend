// Just enough of the ZIP format for Word files.
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

async function through(b: Uint8Array<ArrayBuffer>, s: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(s)).arrayBuffer());
}
export async function zip(files: Record<string, string | Uint8Array<ArrayBuffer>>): Promise<Blob> {
  const utf = new TextEncoder(), parts: Uint8Array<ArrayBuffer>[] = [], dir: Uint8Array<ArrayBuffer>[] = [];
  let at = 0;
  for (const [name, body] of Object.entries(files)) {
    const raw = typeof body === "string" ? utf.encode(body) : body, data = await through(raw, new CompressionStream("deflate-raw")), n = utf.encode(name);
    const head = (central: boolean) => {
      const v = new DataView(new ArrayBuffer(central ? 46 : 30));
      let o = 0;
      const u16 = (x: number) => { v.setUint16(o, x, true); o += 2; }, u32 = (x: number) => { v.setUint32(o, x, true); o += 4; };
      u32(central ? 0x02014b50 : 0x04034b50); if (central) u16(20);
      u16(20); u16(0x800); u16(8); u16(0); u16(0x5a21); u32(crc(raw)); u32(data.length); u32(raw.length); u16(n.length); u16(0);
      if (central) { u16(0); u16(0); u16(0); u32(0); u32(at); }
      return new Uint8Array(v.buffer);
    };
    dir.push(head(true), n);
    const h = head(false);
    parts.push(h, n, data);
    at += h.length + n.length + data.length;
  }
  const size = dir.reduce((a, b) => a + b.length, 0), v = new DataView(new ArrayBuffer(22)), count = Object.keys(files).length;
  v.setUint32(0, 0x06054b50, true); v.setUint16(8, count, true); v.setUint16(10, count, true); v.setUint32(12, size, true); v.setUint32(16, at, true);
  return new Blob([...parts, ...dir, new Uint8Array(v.buffer)]);
}
/** Reads the files asked for. More than `most` bytes unpacked is refused. */
export async function unzip(buffer: ArrayBuffer, want: (name: string) => boolean, most = 60 * 1024 * 1024): Promise<Map<string, Uint8Array<ArrayBuffer>>> {
  const v = new DataView(buffer), out = new Map<string, Uint8Array<ArrayBuffer>>();
  let e = buffer.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("not a zip file");
  let at = v.getUint32(e + 16, true), left = most;
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error("damaged zip file");
    const how = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), full = v.getUint32(at + 24, true), n = v.getUint16(at + 28, true), more = v.getUint16(at + 30, true) + v.getUint16(at + 32, true), start = v.getUint32(at + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, n));
    if (want(name)) {
      if ((left -= full) < 0) throw new Error("the file is too large");
      const from = start + 30 + v.getUint16(start + 26, true) + v.getUint16(start + 28, true), raw = new Uint8Array(buffer.slice(from, from + size));
      out.set(name, how === 8 ? await through(raw, new DecompressionStream("deflate-raw")) : raw);
    }
    at += 46 + n + more;
  }
  return out;
}
