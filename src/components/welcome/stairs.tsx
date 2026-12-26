import { PHOTOS, sizes } from "./photos";
import s from "./welcome.module.css";

/** A spiral staircase that turns as the page scrolls past it. */
export function Stairs() {
  return (
    <section className={s.stairs}>
      <div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img {...sizes(PHOTOS.stair)} sizes="160vw" alt={PHOTOS.stair.alt} loading="lazy" />
        <div>
          <h2>Ground floor to terrace, in one file.</h2>
          <p>Drop in a drawing with several floors. They stack into one building, with stairs you can climb and concrete you can count.</p>
        </div>
      </div>
    </section>
  );
}
