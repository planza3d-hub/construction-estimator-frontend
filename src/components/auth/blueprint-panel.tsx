import { PHOTOS, lines, sizes } from "@/components/welcome/photos";
import s from "./blueprint-panel.module.css";

/** Beside the sign-in form: the drawing becomes the home. */
export function BlueprintPanel() {
  return (
    <div className={s.panel}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...sizes(PHOTOS.villa)} sizes="100vw" alt="" />
      <div className={s.wipe}>
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img {...lines(PHOTOS.villa)} sizes="100vw" alt="" />
        </div>
      </div>
      <span className={s.edge} aria-hidden />
      <p>Walk into the home while it&rsquo;s still a drawing.</p>
    </div>
  );
}
