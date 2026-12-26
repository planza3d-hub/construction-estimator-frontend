"use client";
// Phone menu: the header's links, one tap away.
import * as React from "react";
import s from "./welcome.module.css";

export function Menu({ links }: { links: string[][] }) {
  const ref = React.useRef<HTMLDetailsElement>(null);
  const close = () => ref.current?.removeAttribute("open");
  return (
    <details ref={ref} className={s.menu} onKeyDown={(e) => e.key === "Escape" && close()}>
      <summary aria-label="Menu">
        <i />
        <i />
      </summary>
      <nav aria-label="Menu">
        {links.map(([href, label]) => (
          <a key={href} href={href} onClick={close}>
            {label}
          </a>
        ))}
      </nav>
    </details>
  );
}
