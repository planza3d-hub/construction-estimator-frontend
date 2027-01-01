import Link from "next/link";
import { ArrowRight } from "lucide-react";

const TOOLS = [
  { href: "/planner", photo: "terrace", line: true, title: "Only a plot?", text: "Get floor plans for its size and facing" },
  { href: "/projects?new=1", photo: "villa", line: true, title: "Have a drawing?", text: "See it in 3D and know the cost" },
  { href: "/concepts", photo: "kitchen", line: false, title: "Seen a room you like?", text: "Build it into your own plan" },
  { href: "/trends", photo: "living", line: false, title: "What is in fashion?", text: "This week's designs, colours and materials" },
  { href: "/fronts", photo: "frame", line: true, title: "Love a house front?", text: "Put it on your own house, priced" },
  { href: "/marketing/create", photo: "pool", line: false, title: "Looking for buyers?", text: "Posts and videos in your language", needs: "marketing" as const },
];

/** Ways to begin. Where a photo has a line drawing, it turns from one into the other. */
export function Tools({ marketing, projects }: { marketing: boolean; projects: boolean }) {
  return (
    <section aria-labelledby="begin">
      <h2 id="begin" className="mb-3 text-lg font-semibold tracking-tight">Quick actions</h2>
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 max-lg:[&>li:nth-child(5):last-child]:col-span-2 lg:[&>li:nth-child(4):nth-last-child(2)]:col-span-2">
        {TOOLS.filter((t) => (!t.needs || marketing) && (projects || !t.href.includes("?new="))).map((t) => (
          <li key={t.href}>
            <Link href={t.href} className="group relative flex h-44 flex-col justify-end overflow-hidden rounded-2xl bg-[#14181c] p-4 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:h-52 sm:p-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/welcome/4k/${t.photo}-960.webp`} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition duration-700 ease-out group-hover:scale-105" />
              {t.line && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/welcome/4k/${t.photo}-line-960.webp`} alt="" loading="lazy" className="tool-line absolute inset-0 size-full object-cover transition-[clip-path,transform] duration-700 ease-out group-hover:scale-105" />
              )}
              <span className="absolute inset-0 bg-gradient-to-t from-[#0c1013] via-[#0c1013]/70 to-transparent" aria-hidden />
              <span className="relative font-display text-base font-semibold leading-tight tracking-tight sm:text-xl">{t.title}</span>
              <span className="relative mt-1 flex items-end justify-between gap-2 text-xs text-white/85 sm:text-[13px]">{t.text}<ArrowRight className="size-4 shrink-0 text-brand transition group-hover:translate-x-1" /></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
