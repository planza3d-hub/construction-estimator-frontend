"use client";
// What stands around the text: letterhead, foot, watermark, cover.
import * as React from "react";
import type { Company, Page } from "@/lib/documents/types";
import { bare, fill } from "@/lib/documents/fields";
import { usePicture } from "./files";

type Value = (key: string) => string;
export const mm = (v: number) => `${v}mm`;
export const sides = (p: Page) => ({ "--ml": mm(p.margin.l), "--mr": mm(p.margin.r) }) as React.CSSProperties;

function Pic({ src, className }: { src?: string; className: string }) {
  const url = usePicture(src);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt="" className={className} /> : null;
}
const Bits = ({ items }: { items: (string | undefined | false)[] }) => <div className="bits">{items.filter(Boolean).map((t, i) => <span key={i}>{t}</span>)}</div>;

/** `later`: the short one for the second sheet and on. */
export function Letterhead({ page, title, later }: { page: Page; title: string; later?: boolean }) {
  const c: Partial<Company> = page.company ?? {}, s = page.head.style;
  if (s === "none") return null;
  if (later && page.head.first) return <div className="lh lh-later"><b>{c.name}</b><span>{title}</span></div>;
  if (s === "picture") return page.head.image ? <div className="lh lh-picture"><Pic src={page.head.image} className="" /></div> : <div className="lh lh-later"><b>{c.name || "Your company"}</b><span>Add the picture of your letterhead under Page</span></div>;
  const name = <><b className="co">{c.name || "Your company"}</b>{c.tagline && <span className="tag">{c.tagline}</span>}</>;
  const reach = [c.phone, c.email, bare(c.website)];
  const ids = [c.gstin && `GSTIN ${c.gstin}`, c.rera && `RERA ${c.rera}`, c.cin && `CIN ${c.cin}`];
  const say = <div className="say">{c.address && <div className="address">{c.address}</div>}<Bits items={reach} /><Bits items={ids} /></div>;
  const logo = <Pic src={c.logo} className="logo" />;
  if (s === "band") return <div className="lh lh-band">{c.logo && <span className="plate">{logo}</span>}<div className="who">{name}</div>{say}</div>;
  if (s === "centre") return <div className="lh lh-centre">{logo}{name}{c.address && <div>{c.address.replace(/\n/g, ", ")}</div>}<Bits items={reach} /><Bits items={ids} /></div>;
  if (s === "corner") return <div className="lh lh-corner">{logo}<div className="who">{name}<Bits items={[c.address?.replace(/\n/g, ", ")]} /><Bits items={reach} /><Bits items={ids} /></div></div>;
  return <div className={`lh lh-${s}`}><div className="who">{logo}<div>{name}</div></div>{say}</div>;
}

export function Foot({ page, nr, of, value }: { page: Page; nr: number; of: number; value: Value }) {
  const f = page.foot;
  const text = fill(f.text, value);
  if (f.style === "none" && !f.pages) return null;
  return (
    <div className={`lf lf-${f.style}`}>
      {f.style === "picture" && <Pic src={f.image} className="" />}
      {(text || f.pages) && <div className="row"><span className="free">{f.style === "none" ? "" : text}</span>{f.pages && <span className="nr">Page {nr} of {of}</span>}</div>}
    </div>
  );
}

export function CoverSheet({ page, value }: { page: Page; value: Value }) {
  const v = page.cover!, c = page.company;
  const logo = c?.logo ? <span className="plate"><Pic src={c.logo} className="logo" /></span> : <span className="co">{c?.name}</span>;
  const title = <h1>{fill(v.title, value)}</h1>, sub = <p className="sub">{fill(v.sub, value)}</p>;
  const bg = v.style !== "frame" && v.image ? <Pic src={v.image} className="bg" /> : null;
  if (v.style === "photo") return <div className="cover cover-photo">{bg}<div className="veil" /><div className="top">{logo}</div><div className="low">{title}{sub}</div></div>;
  if (v.style === "split") return <div className="cover cover-split">{bg}<div className="low">{logo}<div>{title}{sub}</div><span className="co">{c?.name}</span></div></div>;
  if (v.style === "block") return <div className="cover cover-block">{bg}<div className="low">{logo}{title}{sub}</div></div>;
  return <div className="cover cover-frame"><div className="low">{logo}<div>{title}{sub}</div><span className="co">{c?.name}</span></div></div>;
}

/** One sheet without its text. */
export function SheetBack({ page, nr, of, title, value, first }: { page: Page; nr: number; of: number; title: string; value: Value; first: boolean }) {
  if (page.cover && nr === 1) return <CoverSheet page={page} value={value} />;
  return (
    <>
      {page.border && <div className="edge" />}
      {page.mark && <div className="mark"><span>{page.mark}</span></div>}
      <Letterhead page={page} title={title} later={!first} />
      <Foot page={page} nr={nr} of={of} value={value} />
    </>
  );
}
