"use client";
// A trend in live 3D: walk around in the room, or see the house from the street.
import * as React from "react";
import dynamic from "next/dynamic";
import { Aperture, Maximize, Minimize, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { heightsFromIntake } from "@/components/plan3d/model";
import type { BuildingSceneProps } from "@/components/design/building-scene";
import { RealPhoto, type PhotoSession, type TakePhoto } from "@/components/design/real-photo";
import { WalkNav } from "@/components/design/walk-nav";
import { storeys } from "@/lib/design/storeys";
import { showOf } from "@/lib/trends/showroom";
import type { TrendDesign } from "@/lib/trends/types";

const Scene = dynamic(() => import("@/components/design/building-scene"), { ssr: false, loading: () => <div role="status" className="flex size-full items-center justify-center text-sm text-white/70">Building it in 3D…</div> });

export function TrendStage({ design, className, controls = true }: { design: TrendDesign; className?: string; controls?: boolean }) {
  const show = React.useMemo(() => showOf(design), [design]);
  const list = React.useMemo(() => storeys(show.plans, show.intake), [show]);
  const heights = React.useMemo(() => heightsFromIntake(show.intake), [show]);
  const [nav] = React.useState(() => {
    const n = new WalkNav();
    n.start = showOf(design).view;
    return n;
  });
  const [evening, setEvening] = React.useState(false);
  const [full, setFull] = React.useState(false);
  const [photo, setPhoto] = React.useState<PhotoSession | null>(null);
  const shot = React.useRef<BuildingSceneProps["shotRef"]["current"]>(null);
  const take = React.useRef<TakePhoto>(null);
  const root = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const on = () => setFull(!!root.current && document.fullscreenElement === root.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const button = "flex h-9 items-center gap-1.5 rounded-full bg-black/55 px-3 text-xs font-medium text-white backdrop-blur transition hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
  return (
    <div ref={root} className={cn("relative overflow-hidden bg-neutral-950", className)}>
      <Scene
        storeys={list}
        allStoreys={list}
        roof
        ceilingOnTop
        walkFloor={0}
        lightsOn
        heights={heights}
        hour={photo?.hour ?? (show.inside ? (evening ? 19 : 10.5) : evening ? 18.8 : 9.5)}
        wallColour="#efe7d8"
        preset={show.inside ? "walk" : "street"}
        orbit={false}
        frameToken={0}
        shotRef={shot}
        photoRef={take}
        takingPhoto={!!photo}
        walkNav={nav}
      />
      {controls && (
        <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-center gap-2">
          <button type="button" className={button} aria-pressed={evening} onClick={() => setEvening((v) => !v)}>
            {evening ? <Sun className="size-4" /> : <Moon className="size-4" />} {evening ? "Daylight" : "Evening"}
          </button>
          <button type="button" className={button} onClick={() => setPhoto({ view: shot.current?.(1) ?? null, hour: null })}>
            <Aperture className="size-4" /> Real photo
          </button>
          <button type="button" className={button} onClick={() => void (full ? document.exitFullscreen() : root.current?.requestFullscreen?.())}>
            {full ? <Minimize className="size-4" /> : <Maximize className="size-4" />} {full ? "Leave full screen" : "Full screen"}
          </button>
        </div>
      )}
      {photo && <RealPhoto take={take} session={photo} inside={show.inside} title={design.name} onHour={(hour) => setPhoto({ ...photo, hour })} onClose={() => setPhoto(null)} />}
    </div>
  );
}
