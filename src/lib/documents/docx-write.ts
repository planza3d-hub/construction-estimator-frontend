// Writes a real Word file: styles, lists, tables, letterhead and page numbers
// can all be changed in Word afterwards.
import type { JSONContent } from "@tiptap/core";
import type { DocData, Signed, Slot } from "./types";
import { fill, bare } from "./fields";
import { onColour, paper } from "./looks";
import { zip } from "./zip";

const x = (t: string) => t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const tw = (mm: number) => Math.round(mm * 56.6929);
const hex = (c: string | null | undefined): string | null => {
  if (!c) return null;
  if (/^#[0-9a-f]{6}$/i.test(c)) return c.slice(1).toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(c)) return [...c.slice(1)].map((h) => h + h).join("").toUpperCase();
  const m = c.match(/rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)/);
  return m ? m.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, "0")).join("").toUpperCase() : null;
};
const mix = (c: string, white: number) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * white).toString(16).padStart(2, "0")).join("").toUpperCase(); };
const dark = (c: string) => { const n = parseInt(c.slice(1), 16); return [[n >> 16, 20], [(n >> 8) & 255, 24], [n & 255, 28]].map(([v, d]) => Math.round(v * 0.72 + d * 0.28).toString(16).padStart(2, "0")).join("").toUpperCase(); };
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

interface Pic { bytes: Uint8Array<ArrayBuffer>; w: number; h: number }
/** Any picture of the page as PNG or JPEG bytes. */
async function picture(url: string): Promise<Pic | null> {
  try {
    const b = await (await fetch(url)).blob(), bmp = await createImageBitmap(b);
    const most = 1800, s = Math.min(1, most / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const out = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
    return out ? { bytes: new Uint8Array(await out.arrayBuffer()), w: c.width, h: c.height } : null;
  } catch { return null; }
}

export interface WordIn {
  data: DocData;
  title: string;
  value: (key: string) => string;
  signs: Signed[];
  address: (src: string) => Promise<string>;
}
export async function writeWord({ data, title, value, signs, address }: WordIn): Promise<Blob> {
  const p = data.page, c = p.company, size = paper(p), full = size.w - p.margin.l - p.margin.r, accent = p.accent;
  const media: Record<string, Uint8Array<ArrayBuffer>> = {}, main: string[] = [], known = new Map<string, Pic | null>();
  const links: string[] = [];
  let ids = 1;
  const get = async (src?: string | null) => { if (!src) return null; if (!known.has(src)) known.set(src, await address(src).then(picture, () => null)); return known.get(src)!; };
  const image = (pic: Pic, widthMm: number, rels: string[]) => {
    const n = ids++, name = `image${n}.png`;
    media[`word/media/${name}`] = pic.bytes;
    rels.push(`<Relationship Id="img${n}" Type="${REL}/image" Target="media/${name}"/>`);
    const cx = Math.round(widthMm * 36000), cy = Math.round((cx * pic.h) / pic.w);
    const g = `<wp:docPr id="${n}" name="Picture ${n}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="img${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/>${g}</wp:inline></w:drawing></w:r>`;
  };
  const text = (t: string, rpr = "") => t.split("\n").map((l, i) => `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ""}${i ? "<w:br/>" : ""}<w:t xml:space="preserve">${x(l)}</w:t></w:r>`).join("");
  const para = (inner: string, ppr = "") => `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ""}${inner}</w:p>`;
  const color = (h: string) => `<w:color w:val="${h}"/>`;
  const half = (pt: number) => `<w:sz w:val="${Math.round(pt * 2)}"/><w:szCs w:val="${Math.round(pt * 2)}"/>`;

  /** Order matters in Word: font, bold, italic, strike, colour, size, highlight, underline, shade, position. */
  const run = (n: JSONContent, extra: { bold?: boolean; color?: string } = {}): string => {
    if (n.type === "hardBreak") return "<w:r><w:br/></w:r>";
    const m = n.marks ?? [], has = (t: string) => m.some((k) => k.type === t), style = m.find((k) => k.type === "textStyle")?.attrs ?? {};
    const col = hex(style.color) ?? extra.color, bg = hex(m.find((k) => k.type === "highlight")?.attrs?.color as string) ?? hex(style.backgroundColor) ?? (has("highlight") ? "FFF59D" : null);
    const pt = parseFloat(style.fontSize ?? "") * (String(style.fontSize).endsWith("px") ? 0.75 : 1), font = style.fontFamily ? String(style.fontFamily).split(",")[0].replace(/["']/g, "").trim() : null;
    const link = m.find((k) => k.type === "link")?.attrs?.href as string | undefined;
    const rpr = [font && `<w:rFonts w:ascii="${x(font)}" w:hAnsi="${x(font)}" w:cs="${x(font)}"/>`, (has("bold") || extra.bold) && "<w:b/><w:bCs/>", has("italic") && "<w:i/><w:iCs/>", has("strike") && "<w:strike/>", link ? color("1F5FBF") : col && color(col), pt && half(pt), (has("underline") || link) && '<w:u w:val="single"/>', bg && `<w:shd w:val="clear" w:color="auto" w:fill="${bg}"/>`, has("superscript") && '<w:vertAlign w:val="superscript"/>', has("subscript") && '<w:vertAlign w:val="subscript"/>'].filter(Boolean).join("");
    const t = n.type === "field" ? value(String(n.attrs?.key)) || "____________" : (n.text ?? "");
    const r = text(t, rpr);
    if (link && /^(https?|mailto|tel):/i.test(link)) { links.push(link); main.push(`<Relationship Id="link${links.length}" Type="${REL}/hyperlink" Target="${x(link)}" TargetMode="External"/>`); return `<w:hyperlink r:id="link${links.length}">${r}</w:hyperlink>`; }
    return r;
  };
  const JC: Record<string, string> = { center: "center", right: "right", justify: "both" };
  /** `ppr` parts in the order Word wants: style, keep, numbers, borders, shade, spacing, indent, alignment. */
  const block = (n: JSONContent, o: { num?: string; cell?: boolean; bold?: boolean; color?: string } = {}): string => {
    const a = n.attrs ?? {}, h = n.type === "heading";
    const after = a.after !== null && a.after !== undefined ? Number(a.after) : null, before = a.before !== null && a.before !== undefined ? Number(a.before) : null;
    const spacing = o.cell || after !== null || before !== null ? `<w:spacing${before !== null ? ` w:before="${before * 20}"` : o.cell ? ' w:before="0"' : ""}${after !== null ? ` w:after="${after * 20}"` : o.cell ? ' w:after="0"' : ""}/>` : "";
    const ppr = `${h ? `<w:pStyle w:val="Heading${a.level}"/>` : ""}${o.num ?? ""}${spacing}${a.indent ? `<w:ind w:left="${tw(a.indent * 8)}"/>` : ""}${JC[a.textAlign] ? `<w:jc w:val="${JC[a.textAlign]}"/>` : ""}`;
    return para((n.content ?? []).map((k) => run(k, { bold: o.bold, color: o.color })).join(""), ppr);
  };
  const numbers: string[] = [];
  const list = (n: JSONContent, depth: number, out: string[]) => {
    const ordered = n.type === "orderedList";
    let id = 1;
    if (ordered) { numbers.push(`<w:num w:numId="${numbers.length + 10}"><w:abstractNumId w:val="2"/><w:lvlOverride w:ilvl="${depth}"><w:startOverride w:val="${Number(n.attrs?.start ?? 1)}"/></w:lvlOverride></w:num>`); id = numbers.length + 9; }
    for (const li of n.content ?? []) {
      let first = true;
      for (const k of li.content ?? []) {
        if (k.type === "bulletList" || k.type === "orderedList") list(k, Math.min(8, depth + 1), out);
        else if (k.type === "paragraph" || k.type === "heading") { out.push(first ? block({ ...k, type: "paragraph" }, { num: `<w:numPr><w:ilvl w:val="${depth}"/><w:numId w:val="${id}"/></w:numPr>` }) : block({ ...k, attrs: { ...k.attrs, indent: depth + 1 } })); first = false; }
      }
    }
  };
  const line = (side: string, size8: number, c6: string) => `<w:${side} w:val="${size8 ? "single" : "nil"}" w:sz="${size8}" w:space="0" w:color="${c6}"/>`;
  const table = async (n: JSONContent, room = tw(full)): Promise<string> => {
    const rows = n.content ?? [], look = (n.attrs?.look as string | null) ?? null;
    const w: number[] = [];
    for (const k of rows[0]?.content ?? []) for (let i = 0; i < Number(k.attrs?.colspan ?? 1); i++) w.push(Number(k.attrs?.colwidth?.[i] ?? 0));
    const usual = w.some(Boolean) ? w.reduce((a, b) => a + b, 0) / w.filter(Boolean).length : 100, all = w.map((v) => v || usual), sum = all.reduce((a, b) => a + b, 0) || 1;
    const cols = all.map((v) => Math.round((v / sum) * room));
    const solid = !look, bare = look === "bare", facts = look === "facts", note = look === "note", grid = look === "grid" || (solid && ["classic", "plain"].includes(p.look));
    const out: string[] = [], open = new Map<number, { left: number; span: number }>();
    for (const [ri, row] of rows.entries()) {
      const kind = row.attrs?.kind as string | null;
      let col = 0, tcs = "";
      const merged = () => { for (let m = open.get(col); m && m.left > 0; m = open.get(col)) { tcs += `<w:tc><w:tcPr><w:tcW w:w="${cols.slice(col, col + m.span).reduce((a, b) => a + b, 0)}" w:type="dxa"/>${m.span > 1 ? `<w:gridSpan w:val="${m.span}"/>` : ""}<w:vMerge/></w:tcPr><w:p/></w:tc>`; m.left--; col += m.span; } };
      for (const cell of row.content ?? []) {
        merged();
        const a = cell.attrs ?? {}, span = Number(a.colspan ?? 1), down = Number(a.rowspan ?? 1), head = cell.type === "tableHeader";
        if (down > 1) open.set(col, { left: down - 1, span });
        const headBand = head && solid && ri === 0 && !["slate"].includes(p.look);
        const strong = kind === "total" || kind === "sub" || kind === "section" || (head && !facts) || (facts && !head);
        const shade = hex(a.fill) ?? (headBand ? (grid ? mix(accent, 0.87) : hex(accent)) : kind === "total" ? mix(accent, 0.87) : kind === "section" || note ? mix(accent, 0.9) : null);
        const ink = headBand && !grid ? hex(onColour(accent))! : facts && head ? "59626B" : undefined;
        const borders = grid ? ["top", "left", "bottom", "right"].map((s) => line(s, 4, "8B939C")).join("") : bare ? "" : note ? line("left", 36, hex(accent)!) : kind === "total" ? line("top", 10, "14181C") + line("bottom", 10, "14181C") : kind === "words" ? "" : line("bottom", 4, "D3D8DD");
        let inner = "";
        for (const k of cell.content ?? []) {
          if (k.type === "paragraph" || k.type === "heading") inner += block(k, { cell: true, bold: strong, color: ink });
          else { const more: string[] = [], pad = bare ? 240 : 200; await one(k, more, cols.slice(col, col + span).reduce((q, b) => q + b, 0) - pad); inner += more.join(""); }
        }
        if (!inner.endsWith("</w:p>")) inner += para("");
        tcs += `<w:tc><w:tcPr><w:tcW w:w="${cols.slice(col, col + span).reduce((q, b) => q + b, 0)}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ""}${down > 1 ? '<w:vMerge w:val="restart"/>' : ""}${borders ? `<w:tcBorders>${borders}</w:tcBorders>` : ""}${shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${shade}"/>` : ""}${a.valign === "middle" ? '<w:vAlign w:val="center"/>' : a.valign === "bottom" ? '<w:vAlign w:val="bottom"/>' : ""}</w:tcPr>${inner}</w:tc>`;
        col += span;
      }
      merged();
      const repeat = ri === 0 && (row.content ?? []).every((k) => k.type === "tableHeader") && rows.length > 1;
      out.push(`<w:tr><w:trPr><w:cantSplit/>${repeat ? "<w:tblHeader/>" : ""}</w:trPr>${tcs}</w:tr>`);
    }
    return `<w:tbl><w:tblPr><w:tblW w:w="${cols.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="${bare ? 0 : 60}" w:type="dxa"/><w:left w:w="${bare || facts ? 0 : 100}" w:type="dxa"/><w:bottom w:w="${bare ? 0 : 60}" w:type="dxa"/><w:right w:w="${bare ? 240 : 100}" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${cols.map((v) => `<w:gridCol w:w="${v}"/>`).join("")}</w:tblGrid>${out.join("")}</w:tbl>`;
  };
  const signsTable = async (slots: Slot[]): Promise<string> => {
    const per = Math.min(slots.length, slots.length === 4 ? 2 : 3), wide = Math.floor(tw(full) / Math.max(1, per)), rows: string[] = [];
    for (let i = 0; i < slots.length; i += per) {
      let tcs = "";
      for (const s of slots.slice(i, i + per)) {
        const done = signs.find((g) => g.slot === s.id), pic = done ? await get(done.image) : null, stamp = done && s.who === "company" ? await get(c?.stamp) : null;
        const who = done ? `${done.name}\n${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(done.at))}` : "Name, date and signature";
        tcs += `<w:tc><w:tcPr><w:tcW w:w="${wide}" w:type="dxa"/></w:tcPr>${para(text(fill(s.label, value), "<w:b/><w:bCs/>"), '<w:keepNext/><w:spacing w:before="200" w:after="0"/>')}${para((pic ? image(pic, Math.min(46, (18 * pic.w) / pic.h), main) : "") + (stamp ? image(stamp, 22, main) : ""), `<w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="1" w:color="14181C"/></w:pBdr><w:spacing w:before="${pic ? 60 : 900}" w:after="40"/><w:ind w:right="300"/>`)}${para(text(who, color("59626B")), '<w:spacing w:after="0"/>')}</w:tc>`;
      }
      rows.push(`<w:tr><w:trPr><w:cantSplit/></w:trPr>${tcs}</w:tr>`);
    }
    return `<w:tbl><w:tblPr><w:tblW w:w="${wide * per}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${wide}"/>`.repeat(per)}</w:tblGrid>${rows.join("")}</w:tbl>${para("")}`;
  };
  const headings: { level: number; text: string }[] = [];
  const plain = (n: JSONContent): string => (n.type === "field" ? value(String(n.attrs?.key)) : (n.text ?? (n.content ?? []).map(plain).join("")));
  const collect = (n: JSONContent) => { if (n.type === "heading") headings.push({ level: Number(n.attrs?.level ?? 1), text: plain(n) }); n.content?.forEach(collect); };
  collect(data.content);
  async function one(n: JSONContent, out: string[], room = tw(full)): Promise<void> {
    if (n.type === "paragraph" || n.type === "heading") out.push(block(n));
    else if (n.type === "bulletList" || n.type === "orderedList") list(n, 0, out);
    else if (n.type === "table") out.push(await table(n, room), para("", '<w:spacing w:before="0" w:after="60"/>'));
    else if (n.type === "pageBreak") out.push(para('<w:r><w:br w:type="page"/></w:r>', '<w:spacing w:before="0" w:after="0"/>'));
    else if (n.type === "horizontalRule") out.push(para("", '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="C5CAD0"/></w:pBdr>'));
    else if (n.type === "blockquote") for (const k of n.content ?? []) out.push(block({ ...k, attrs: { ...k.attrs, indent: 1 } }));
    else if (n.type === "signs") out.push(await signsTable((n.attrs?.slots ?? []) as Slot[]));
    else if (n.type === "contents") out.push(...headings.filter((h) => h.level <= 3).map((h) => para(text(h.text), `<w:spacing w:after="40"/>${h.level > 1 ? `<w:ind w:left="${(h.level - 1) * 280}"/>` : ""}`)));
    else if (n.type === "image") { const pic = await get(n.attrs?.src as string); if (pic) out.push(para(image(pic, ((room / tw(1)) * Number(n.attrs?.width ?? 60)) / 100, main), `<w:jc w:val="${n.attrs?.side === "left" ? "left" : n.attrs?.side === "right" ? "right" : "center"}"/>`)); }
  }
  const body: string[] = [];
  if (p.cover) {
    const pic = await get(p.cover.image), logo = await get(c?.logo);
    if (logo) body.push(para(image(logo, Math.min(50, (18 * logo.w) / logo.h), main)));
    if (pic && p.cover.style !== "frame") body.push(para(image(pic, Math.min(full, (150 * pic.w) / pic.h), main), '<w:spacing w:before="200" w:after="300"/>'));
    body.push(para(text(fill(p.cover.title, value), `<w:rFonts w:ascii="${x(p.headFont)}" w:hAnsi="${x(p.headFont)}"/><w:b/><w:bCs/>${half(30)}`), `<w:pBdr><w:top w:val="single" w:sz="24" w:space="10" w:color="${hex(accent)}"/></w:pBdr><w:spacing w:before="200" w:after="160"/>`), para(text(fill(p.cover.sub, value), half(13))), para('<w:r><w:br w:type="page"/></w:r>'));
  }
  for (const n of data.content.content ?? []) await one(n, body);

  // letterhead and foot
  const headRels: string[] = [], footRels: string[] = [], s = p.head.style, band = s === "band", centre = s === "centre";
  let head = "";
  const ink = band ? hex(onColour(accent))! : "4B535C";
  if (s === "picture") { const pic = await get(p.head.image); if (pic) head = para(image(pic, full, headRels), '<w:spacing w:after="160"/>'); }
  else if (s !== "none" && c) {
    const logo = await get(c.logo);
    const name = text(c.name, `<w:rFonts w:ascii="${x(p.headFont)}" w:hAnsi="${x(p.headFont)}"/><w:b/><w:bCs/>${color(band ? ink : s === "boxed" ? hex(accent)! : "14181C")}${half(15)}`), tag = c.tagline ? para(text(c.tagline, color(band ? ink : hex(accent)!) + half(9)), `<w:spacing w:after="0"/>${centre ? '<w:jc w:val="center"/>' : ""}`) : "";
    const lines = [c.address?.replace(/\n/g, ", "), [c.phone, c.email, bare(c.website)].filter(Boolean).join("   "), [c.gstin && `GSTIN ${c.gstin}`, c.rera && `RERA ${c.rera}`, c.cin && `CIN ${c.cin}`].filter(Boolean).join("   ")].filter(Boolean) as string[];
    const right = (jc: string) => lines.map((l) => para(text(l, color(ink) + half(8.5)), `<w:spacing w:after="0"/><w:jc w:val="${jc}"/>`)).join("");
    const left = `${logo ? para(image(logo, Math.min(40, (14 * logo.w) / logo.h), headRels), `<w:spacing w:after="40"/>${centre ? '<w:jc w:val="center"/>' : ""}`) : ""}${para(name, `<w:spacing w:after="0"/>${centre ? '<w:jc w:val="center"/>' : ""}`)}${tag}`;
    if (centre) head = `${left}${right("center")}${para("", `<w:pBdr><w:bottom w:val="double" w:sz="8" w:space="1" w:color="${hex(accent)}"/></w:pBdr><w:spacing w:after="160"/>`)}`;
    else {
      const a = Math.round(tw(full) * 0.5), b = tw(full) - a, shade = band ? `<w:shd w:val="clear" w:color="auto" w:fill="${hex(accent)}"/>` : "", edge = band ? "" : `<w:tcBorders>${line("bottom", 12, hex(accent)!)}</w:tcBorders>`;
      head = `<w:tbl><w:tblPr><w:tblW w:w="${a + b}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="100" w:type="dxa"/><w:left w:w="${band ? 160 : 0}" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:right w:w="${band ? 160 : 0}" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="${a}"/><w:gridCol w:w="${b}"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="${a}" w:type="dxa"/>${edge}${shade}<w:vAlign w:val="center"/></w:tcPr>${left}</w:tc><w:tc><w:tcPr><w:tcW w:w="${b}" w:type="dxa"/>${edge}${shade}<w:vAlign w:val="center"/></w:tcPr>${right("right") || para("")}</w:tc></w:tr></w:tbl>${para("", '<w:spacing w:after="100"/>')}`;
    }
  }
  if (p.mark) head += para(`<w:r><w:pict><v:shapetype id="_x0000_t136" coordsize="21600,21600" o:spt="136" adj="10800" path="m@7,l@8,m@5,21600l@6,21600e"><v:formulas><v:f eqn="sum #0 0 10800"/><v:f eqn="prod #0 2 1"/><v:f eqn="sum 21600 0 @1"/><v:f eqn="sum 0 0 @2"/><v:f eqn="sum 21600 0 @3"/><v:f eqn="if @0 @3 0"/><v:f eqn="if @0 21600 @1"/><v:f eqn="if @0 0 @2"/><v:f eqn="if @0 @4 21600"/></v:formulas><v:path textpathok="t" o:connecttype="rect"/><v:textpath on="t" fitshape="t"/></v:shapetype><v:shape id="mark" type="#_x0000_t136" style="position:absolute;margin-left:0;margin-top:0;width:420pt;height:105pt;rotation:315;z-index:-251658752;mso-position-horizontal:center;mso-position-horizontal-relative:margin;mso-position-vertical:center;mso-position-vertical-relative:margin" fillcolor="#eceef0" stroked="f"><v:textpath style="font-family:&quot;Arial&quot;;font-size:1pt" string="${x(p.mark.toUpperCase())}"/></v:shape></w:pict></w:r>`, '<w:spacing w:after="0"/>');
  if (!head) head = para("");
  let foot = "";
  if (p.foot.style === "picture") { const pic = await get(p.foot.image); if (pic) foot += para(image(pic, full, footRels)); }
  const f8 = color("59626B") + half(8), field = (n: string) => `<w:r><w:rPr>${f8}</w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr>${f8}</w:rPr><w:instrText xml:space="preserve"> ${n} </w:instrText></w:r><w:r><w:rPr>${f8}</w:rPr><w:fldChar w:fldCharType="end"/></w:r>`;
  const note = p.foot.style === "none" ? "" : fill(p.foot.text, value).replace(/\n/g, "  ");
  foot += para(`${note ? text(note, f8) : ""}${p.foot.pages ? `<w:r><w:tab/></w:r>${text("Page ", f8)}${field("PAGE")}${text(" of ", f8)}${field("NUMPAGES")}` : ""}`, `${p.foot.style === "line" || p.foot.style === "band" ? `<w:pBdr><w:top w:val="single" w:sz="8" w:space="5" w:color="${hex(accent)}"/></w:pBdr>` : ""}<w:tabs><w:tab w:val="right" w:pos="${tw(full)}"/></w:tabs>`);

  const rels = (r: string[]) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${r.join("")}</Relationships>`;
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const heads = [1, 2, 3, 4].map((l) => `<w:style w:type="paragraph" w:styleId="Heading${l}"><w:name w:val="heading ${l}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${[120, 260, 160, 120][l - 1]}" w:after="${[180, 100, 70, 60][l - 1]}" w:line="250" w:lineRule="auto"/><w:outlineLvl w:val="${l - 1}"/></w:pPr><w:rPr><w:rFonts w:ascii="${x(p.headFont)}" w:hAnsi="${x(p.headFont)}" w:cs="${x(p.headFont)}"/><w:b/><w:bCs/>${color(l === 2 ? dark(accent) : l === 4 ? "4B535C" : "14181C")}${half(p.text * [1.95, 1.24, 1.06, 1][l - 1])}</w:rPr></w:style>`).join("");
  const lvl = (n: number, ordered: boolean) => `<w:lvl w:ilvl="${n}"><w:start w:val="1"/><w:numFmt w:val="${ordered ? ["decimal", "lowerLetter", "lowerRoman"][n % 3] : "bullet"}"/><w:lvlText w:val="${ordered ? `%${n + 1}.` : ["•", "◦", "▪"][n % 3]}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${(n + 1) * 380}" w:hanging="380"/></w:pPr></w:lvl>`;
  const abs = (id: number, ordered: boolean) => `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="hybridMultilevel"/>${Array.from({ length: 9 }, (_, n) => lvl(n, ordered)).join("")}</w:abstractNum>`;
  const rel = (id: string, type: string, target: string) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`;
  const type = (part: string, t: string) => `<Override PartName="/word/${part}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${t}+xml"/>`;
  const out = await zip({
    "[Content_Types].xml": `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${type("document", "document.main")}${type("styles", "styles")}${type("numbering", "numbering")}${type("header1", "header")}${type("footer1", "footer")}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    "_rels/.rels": rels([rel("a", "officeDocument", "word/document.xml"), '<Relationship Id="b" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>']),
    "docProps/core.xml": `${X}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${x(title)}</dc:title><dc:creator>${x(c?.name ?? "")}</dc:creator></cp:coreProperties>`,
    "word/document.xml": `${X}<w:document ${NS}><w:body>${body.join("")}<w:sectPr><w:headerReference w:type="default" r:id="h1"/><w:footerReference w:type="default" r:id="f1"/><w:pgSz w:w="${tw(size.w)}" w:h="${tw(size.h)}"${p.wide ? ' w:orient="landscape"' : ""}/><w:pgMar w:top="${tw(Math.max(12, s === "none" ? p.margin.t : 12))}" w:right="${tw(p.margin.r)}" w:bottom="${tw(Math.max(14, p.margin.b))}" w:left="${tw(p.margin.l)}" w:header="${tw(8)}" w:footer="${tw(8)}" w:gutter="0"/>${p.border ? `<w:pgBorders w:offsetFrom="page">${["top", "left", "bottom", "right"].map((k) => `<w:${k} w:val="single" w:sz="8" w:space="17" w:color="${hex(accent)}"/>`).join("")}</w:pgBorders>` : ""}${p.cover ? "<w:titlePg/>" : ""}</w:sectPr></w:body></w:document>`,
    "word/_rels/document.xml.rels": rels([rel("s1", "styles", "styles.xml"), rel("n1", "numbering", "numbering.xml"), rel("h1", "header", "header1.xml"), rel("f1", "footer", "footer1.xml"), ...main]),
    "word/styles.xml": `${X}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${x(p.font)}" w:hAnsi="${x(p.font)}" w:eastAsia="${x(p.font)}" w:cs="Nirmala UI"/>${color("1B1F24")}${half(p.text)}<w:lang w:val="en-IN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="110" w:line="${Math.round(p.line * 0.86 * 240)}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${heads}</w:styles>`,
    "word/numbering.xml": `${X}<w:numbering ${NS}>${abs(1, false)}${abs(2, true)}<w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num>${numbers.join("")}</w:numbering>`,
    "word/header1.xml": `${X}<w:hdr ${NS}>${head}</w:hdr>`, "word/_rels/header1.xml.rels": rels(headRels),
    "word/footer1.xml": `${X}<w:ftr ${NS}>${foot}</w:ftr>`, "word/_rels/footer1.xml.rels": rels(footRels),
    ...media,
  });
  return new Blob([out], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}
export const saveFile = (b: Blob, name: string) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = name.replace(/[\\/:*?"<>|]+/g, "-");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20_000);
};
