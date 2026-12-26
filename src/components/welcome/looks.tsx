"use client";
// Rooms worth copying: a new one opens like an iris from its button, then the
// materials worth reading from it are pointed out.
import * as React from "react";
import { PHOTOS, sizes, src, type Photo } from "./photos";
import s from "./welcome.module.css";

type Tag = [name: string, tone: string, x: number, y: number];
const LOOKS: { name: string; photo: Photo; text: string; tags: Tag[] }[] = [
  { name: "Walnut & cream", photo: PHOTOS.taupe, text: "Curved bouclé, copper ends and full-height panels in two warm tones.", tags: [["Walnut panel", "#7d5236", 66, 26], ["Cream bouclé", "#e2cdb6", 45, 66], ["Copper", "#b8693d", 23, 71]] },
  { name: "Black marble", photo: PHOTOS.noir, text: "One wall of veined black stone, warm oak and cream around it.", tags: [["Black marble", "#17171b", 23, 40], ["Oak panel", "#b06a2c", 56, 38], ["Cream wool", "#d9c8b0", 34, 83]] },
  { name: "Marble & mandir", photo: PHOTOS.marble, text: "Bookmatched marble, a carved pooja screen and soft cove light.", tags: [["Bookmatched marble", "#e9ddcf", 59, 42], ["Carved screen", "#f1ebe2", 27, 48], ["Wood slats", "#6a4128", 74, 36]] },
  { name: "Raw concrete", photo: PHOTOS.concrete, text: "Bare walls, soft white curves and a band of clay colour.", tags: [["Raw plaster", "#8b8d95", 55, 30], ["Clay paint", "#7a5a4d", 30, 52], ["White bouclé", "#d9dad8", 79, 72]] },
  { name: "Botanical & tan", photo: PHOTOS.mauve, text: "Painted palms lit from above, oak slats and tan leather.", tags: [["Botanical panel", "#8f9a78", 63, 42], ["Tan leather", "#a9593a", 71, 76], ["Oak slats", "#b98a5a", 40, 48]] },
];

export function Looks() {
  const [now, setNow] = React.useState(0);
  const [before, setBefore] = React.useState(0);
  const [at, setAt] = React.useState("50% 100%");
  const frame = React.useRef<HTMLDivElement>(null);
  const pick = (i: number, e: React.MouseEvent<HTMLButtonElement>) => {
    if (i === now) return;
    const [f, b] = [frame.current!.getBoundingClientRect(), e.currentTarget.getBoundingClientRect()];
    setAt(`${b.left + b.width / 2 - f.left}px ${b.top + b.height / 2 - f.top}px`);
    setBefore(now);
    setNow(i);
  };
  const look = LOOKS[now];
  return (
    <section className={s.looks} id="rooms">
      <div className={s.looksHead}>
        <h2>Love a room you saw somewhere? Have it in yours.</h2>
        <p>Add photos or a video of an interior. Its materials, colours and furniture are read from the picture and built into your own room, around your doors and windows.</p>
      </div>
      <div ref={frame} className={s.lookFrame}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img {...sizes(LOOKS[before].photo)} sizes="100vw" alt="" loading="lazy" />
        <div key={now} className={now === before ? undefined : s.iris} style={{ "--at": at } as React.CSSProperties}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img {...sizes(look.photo)} sizes="100vw" alt={look.photo.alt} loading="lazy" />
        </div>
        <ul key={`t${now}`} className={s.tags} aria-label="Materials in this room">
          {look.tags.map(([name, tone, x, y], i) => (
            <li key={name} style={{ left: `${x}%`, top: `${y}%`, "--i": i } as React.CSSProperties}>
              <i style={{ background: tone }} aria-hidden />
              <span>{name}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className={s.lookBar}>
        <div role="group" aria-label="Looks">
          {LOOKS.map((l, i) => (
            <button key={l.name} type="button" aria-pressed={i === now} onClick={(e) => pick(i, e)} onPointerEnter={() => (new Image().src = src(l.photo, 1600))}>
              <i aria-hidden>
                {l.tags.map(([n, tone]) => (
                  <em key={n} style={{ background: tone }} />
                ))}
              </i>
              {l.name}
            </button>
          ))}
        </div>
        <p aria-live="polite">{look.text}</p>
      </div>
    </section>
  );
}
