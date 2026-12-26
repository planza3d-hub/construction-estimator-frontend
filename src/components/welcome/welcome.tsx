import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BRAND, inApp } from "./brand";
import { Boq } from "./boq";
import { Enter } from "./enter";
import { Journey } from "./journey";
import { Looks } from "./looks";
import { Menu } from "./menu";
import { PHOTOS } from "./photos";
import { Plan } from "./plan";
import { Stairs } from "./stairs";
import { Structure } from "./structure";
import { Torch } from "./torch";
import s from "./welcome.module.css";

const NAV = [
  ["#top", "Walkthrough"],
  ["#plan", "Floor plan"],
  ["#rooms", "Room design"],
  ["#structure", "Structure"],
  ["#boq", "BOQ"],
];
const IN = [
  ["Drawings", "DWG, DXF or PDF, several floors in one file, or draw over a scan"],
  ["The site", "State, city, soil, floors and specification"],
  ["Your taste", "Photos or a video of rooms you like"],
  ["Your rates", "Typed in, or imported as CSV by state and city"],
];
const OUT = [
  ["A walkthrough", "Every room and floor in the browser, nothing to install"],
  ["Pictures", "4K stills for the client and the site office"],
  ["The BOQ", "Work-wise, with materials, labour and GST, in Excel or PDF"],
  ["Revisions", "Every calculation kept, any two compared line by line"],
];

const CREDITS = [...new Map(Object.values(PHOTOS).map((p) => [p.by, p.page]))];

export function Mark() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden>
      <path d="M4 28V4h24v24H18V16h-6v12z" />
    </svg>
  );
}

export function Welcome() {
  return (
    <div className={s.page}>
      <div className={s.progress} aria-hidden />
      <header className={s.top}>
        <a href="#top" className={s.logo}>
          <Mark /> {BRAND}
        </a>
        <nav aria-label="On this page">
          {NAV.map(([href, label]) => (
            <a key={href} href={href}>
              {label}
            </a>
          ))}
        </nav>
        <Enter className={s.signin} />
        <Menu links={NAV} />
      </header>
      <main>
        <Journey />
        <Plan />
        <Looks />
        <Structure />
        <Boq />
        <Stairs />
        <section className={s.inout}>
          {[
            ["What you bring", IN],
            ["What you leave with", OUT],
          ].map(([title, rows]) => (
            <div key={title as string}>
              <h2>{title as string}</h2>
              <dl>
                {(rows as string[][]).map(([a, b]) => (
                  <div key={a}>
                    <dt>{a}</dt>
                    <dd>{b}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </section>
        <Torch>
          <h2>Bring one drawing. See what&rsquo;s inside it.</h2>
          <Link href={inApp("/design")} className={s.primary}>
            Open the studio <ArrowRight aria-hidden />
          </Link>
        </Torch>
      </main>
      <footer className={s.foot}>
        <span className={s.logo}>
          <Mark /> {BRAND}
        </span>
        <nav aria-label="Footer">
          {NAV.map(([href, label]) => (
            <a key={href} href={href}>
              {label}
            </a>
          ))}
          <Enter />
        </nav>
        <p>
          Pictures show architecture and interiors for illustration; they were not made with {BRAND}. From{" "}
          <a href="https://unsplash.com">Unsplash</a>, by{" "}
          {CREDITS.map(([by, page], i) => (
            <span key={by}>
              {i > 0 && ", "}
              <a href={`https://unsplash.com/photos/${page}`}>{by}</a>
            </span>
          ))}
          .
        </p>
      </footer>
    </div>
  );
}
