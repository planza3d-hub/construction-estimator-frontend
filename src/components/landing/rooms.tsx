"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Plus, X } from "lucide-react";
import { PHOTOS, sizes } from "../welcome/photos";
import s from "./landing.module.css";

const ROOMS = [
  { name: "Living room", photo: PHOTOS.living, point: [30, 30], detail: "Curved seating leaves a clear path between the windows and the lounge." },
  { name: "Kitchen", photo: PHOTOS.kitchen, point: [77, 22], detail: "Walnut cabinets frame a pale marble splashback, lit from above." },
  { name: "Bedroom", photo: PHOTOS.bedroom, point: [81, 48], detail: "A circular mirror softens the lines of the walnut headboard." },
  { name: "Dining room", photo: PHOTOS.dining, detail: "A long oak table draws the eye towards the garden." },
  { name: "Bathroom", photo: PHOTOS.bath, detail: "Arched mirrors pick up the curves of the freestanding tub." },
];

export function Rooms({ hotspots = false }: { hotspots?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [current, setCurrent] = useState(0);
  const room = ROOMS[current];
  function open(index: number) {
    setCurrent(index);
    dialog.current?.showModal();
  }
  function move(by: number) {
    setCurrent(i => (i + by + ROOMS.length) % ROOMS.length);
  }

  return (
    <>
      {hotspots ? ROOMS.map(({ name, point }, i) => point && (
        <button key={name} type="button" className={s.point} aria-label={`View ${name.toLowerCase()} inspiration`}
          aria-haspopup="dialog" onClick={() => open(i)} style={{ left: point[0] + "%", top: point[1] + "%" }}>
          <Plus aria-hidden size={17} strokeWidth={2.5} /><span>{name}</span>
        </button>
      )) : (
        <section className={`${s.inspiration} ${s.width}`} id="inspiration">
          <p className={s.kicker}>Design inspiration</p>
          <div className={s.sectionHeading}>
            <h2>Find your room style.</h2>
            <button type="button" onClick={() => open(0)} className={s.textLink} aria-haspopup="dialog">
              View all rooms <ArrowRight size={18} aria-hidden />
            </button>
          </div>
          <div className={s.roomList}>
            {ROOMS.slice(0, 3).map(({ name, photo }, i) => (
              <button type="button" key={name} onClick={() => open(i)} aria-haspopup="dialog">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...sizes(photo)} alt={photo.alt} loading="lazy" sizes="(max-width: 700px) 88vw, 38vw" />
                <span>{name} <ArrowUpRight aria-hidden /></span>
              </button>
            ))}
          </div>
        </section>
      )}
      <dialog ref={dialog} className={s.gallery} aria-label="Room inspiration" onClick={e => {
        if (e.target === e.currentTarget) dialog.current?.close();
      }} onKeyDown={e => {
        if (e.key === "ArrowLeft") move(-1);
        if (e.key === "ArrowRight") move(1);
      }}>
        <div>
          <button type="button" className={s.close} onClick={() => dialog.current?.close()} aria-label="Close gallery"><X /></button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={room.name} {...sizes(room.photo)} alt={room.photo.alt} sizes="(max-width: 1250px) 96vw, 1200px" loading="lazy" />
          <div className={s.caption}>
            <div aria-live="polite">
              <h3>{room.name} <small>{current + 1} / {ROOMS.length}</small></h3>
              <p>{room.detail}</p>
              <a href={`https://unsplash.com/photos/${room.photo.page}`} target="_blank" rel="noreferrer">Reference photo by {room.photo.by}</a>
            </div>
            <button type="button" onClick={() => move(-1)} aria-label="Previous room"><ArrowLeft /></button>
            <button type="button" onClick={() => move(1)} aria-label="Next room"><ArrowRight /></button>
          </div>
        </div>
      </dialog>
    </>
  );
}
