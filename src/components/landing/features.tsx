import { useState } from "react";
import Image from "next/image";
import { ArrowRight, Check, MapPin } from "lucide-react";
import { Tabs } from "radix-ui";
import { PHOTOS, sizes, type Photo } from "../welcome/photos";
import heads from "../welcome/sample-boq.json";
import s from "./landing.module.css";

export const FEATURES = [
  {
    id: "plan", short: "Plans", name: "Floor plans", title: "A layout that fits your plot.",
    body: "Start with a plot size and a room list, or bring an existing drawing. Compare layouts and check the space around every door and piece of furniture.",
    details: ["Import DWG, DXF or PDF drawings", "Check dimensions and room areas as you edit"],
    href: "/showcase#furnished", action: "Explore a sample plan",
  },
  {
    id: "walk", short: "3D view", name: "3D walkthroughs", title: "Walk through at eye level.",
    body: "Step in from the street, climb the stairs and look out from the balcony. Change the time of day to see where light falls across the rooms.",
    details: ["Switch between aerial, street and indoor views", "Save 4K stills for design reviews"],
    href: "/showcase", action: "Take the visual tour",
  },
  {
    id: "room", short: "Interiors", name: "Interior design", title: "Try a different finish.",
    body: "Bring a reference photo to the design studio. Try its colours, materials and furniture in your layout before you order a single tile.",
    details: ["Restyle individual rooms", "Compare furniture placement at scale"],
    href: "#inspiration", action: "Browse room ideas",
  },
  {
    id: "cost", short: "Costs", name: "Cost estimates", title: "See where the budget goes.",
    body: "Turn wall lengths and floor areas into a bill of quantities. Apply local rates, then compare revisions to see how each design choice affects the total.",
    details: ["Review quantities, labour, materials and GST", "Share estimates in Excel or PDF"],
    href: "/showcase#boq", action: "Inspect a sample estimate",
  },
  {
    id: "site", short: "Sites", name: "Site management", title: "Keep site work in view.",
    body: "Follow the work on site alongside the original estimate. Keep the team and the client up to date as each stage is completed.",
    details: ["Track contractors, changes and payments", "Record quality checks and prepare handover documents"],
    href: "/sites", action: "Open sites",
  },
] as const;

// A shared 36-unit drawing grid keeps the architectural symbols consistent.
const drawings = {
  plan: <><path fill="var(--gold)" stroke="none" d="M5 5h12v12H5zM23 24h8v7h-8z"/><path d="M5 11V5h26v26H5V18m12-13v12H5m12 0h3m6 0h5M17 26v5m6 0v-7h8M5 11a7 7 0 0 1 7 7H5"/></>,
  walk: <><path fill="var(--gold)" d="m18 3 13 7.4L18 18 5 10.4Z"/><path d="M5 10.4v15.2L18 33l13-7.4V10.4M18 18v15"/></>,
  room: <><path fill="var(--gold)" d="M8 18v-7q0-5 5-5h10q5 0 5 5v7l-2 4H10Z"/><path fill="white" d="M10 21h16v-4a3.5 3.5 0 0 1 7 0v8q0 3-3 3H6q-3 0-3-3v-8a3.5 3.5 0 0 1 7 0Z"/><path d="M7 28v3m22-3v3"/></>,
  cost: <><rect x="6" y="3" width="24" height="30" rx="3"/><path fill="var(--gold)" d="M10 7h16v6H10Z"/><path d="M11 18h1m5.5 0h1m5.5 0h1m-14 5h1m5.5 0h1m5.5 0h1m-14 5h1m5.5 0h1m5.5 0h1"/></>,
  site: <><path fill="var(--gold)" d="M4 24v-3Q4 10 15 8V6h6v2q11 2 11 13v3Z"/><path d="M15 8v9m6-9v9M4 24a2.5 2.5 0 0 0 0 5h28a2.5 2.5 0 0 0 0-5M9 11v5m18-5v5"/></>,
};

type Feature = typeof FEATURES[number];
export function FeatureIcon({ id }: { id: Feature["id"] }) {
  return <svg viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.95" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{drawings[id]}</svg>;
}

function Photograph({ photo }: { photo: Photo }) {
  // The public photo library already has four widths of each image.
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...sizes(photo)} sizes="(max-width: 800px) 100vw, 50vw" alt={photo.alt} loading="lazy" />;
}

// Sample the same Blender sequence as the tour, fetching only the angles chosen.
function ModelPreview() {
  const [tilt, setTilt] = useState(12);
  const frame = String(Math.round(tilt * 71 / 12)).padStart(2, "0");
  return (
    <div className={s.tilt}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="Sample home from above, showing two bedrooms, a terrace and a pool"
        src={`/welcome/plan/${frame}.webp`} width={1600} height={1200} />
      <label>
        Floor plan
        <input type="range" min="0" max="12" value={tilt} aria-label="Tilt the sample home from floor plan to 3D"
          onChange={e => setTilt(e.currentTarget.valueAsNumber)} />
        3D view
      </label>
    </div>
  );
}

function Preview({ id }: { id: Feature["id"] }) {
  if (id === "walk") return <ModelPreview />;
  if (id === "cost") {
    const rows = [...heads].sort((a, b) => b.amount - a.amount).slice(0, 5);
    return (
      <div className={s.estimate}>
        <h3>Largest work items</h3><p><MapPin size={15} /> Pune · Sample estimate · 398.6 m²</p>
        {rows.map(row => <div key={row.title}>
          <span>{row.title}</span><b>₹{row.amount.toLocaleString("en-IN")}</b>
          <i style={{ width: `${100 * row.amount / rows[0].amount}%` }} />
        </div>)}
      </div>
    );
  }
  if (id === "plan") return (
    <div className={s.plan}>
      <Image src="/welcome/plan-1600.webp" alt="Furnished two-bedroom sample plan with a deck and pool" width={1600} height={1200} unoptimized />
      <span>14.00 m</span><span>9.00 m</span>
    </div>
  );
  return <Photograph photo={id === "site" ? PHOTOS.frame : PHOTOS.marble} />;
}

export function Features({ active, select }: { active: string; select: (value: string) => void }) {
  return (
    <section aria-label="Product features" className={s.features} id="features">
      <Tabs.Root value={active} onValueChange={select}>
        <div className={s.tabBar}>
          <Tabs.List aria-label="Explore features" className={s.width}>
            {FEATURES.map(({ id, name, short }) => (
              <Tabs.Trigger key={id} value={id} onClick={e => {
                if (e.currentTarget.getBoundingClientRect().top > window.innerHeight * .25) {
                  e.currentTarget.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
                }
              }}><FeatureIcon id={id} /><strong>{name}</strong><span>{short}</span></Tabs.Trigger>
            ))}
          </Tabs.List>
        </div>
        {FEATURES.map((feature, i) => (
          <Tabs.Content value={feature.id} key={feature.id}>
            <div className={`${s.width} ${s.featureBody}`}>
              <div>
                <p className={s.kicker}>0{i + 1} / {feature.name}</p>
                <h2>{feature.title}</h2>
                <p className={s.sub}>{feature.body}</p>
                <ul>{feature.details.map(detail => <li key={detail}><Check size={17} aria-hidden />{detail}</li>)}</ul>
                <a href={feature.href} className={s.textLink}>{feature.action} <ArrowRight size={18} aria-hidden /></a>
              </div>
              <div className={s.preview}><Preview id={feature.id} /></div>
            </div>
          </Tabs.Content>
        ))}
      </Tabs.Root>
    </section>
  );
}
