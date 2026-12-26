import * as React from "react";
import Link from "next/link";
import { LogoMark } from "@/components/common/logo";
import { PHOTOS, sizes } from "@/components/welcome/photos";
import { APP_NAME } from "@/lib/utils";

/** Full-screen page for a wrong address or a page that broke. */
export function Lost({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <main className="fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto bg-[#0f1214] p-6 text-white sm:p-12 [font-family:var(--font-archivo),system-ui,sans-serif]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...sizes(PHOTOS.stair)} sizes="100vw" alt="" className="fixed inset-0 size-full object-cover" />
      <div aria-hidden className="fixed inset-0 bg-gradient-to-t from-[#0f1214] via-[#0f1214]/55 to-[#0f1214]/25" />
      <Link href="/" className="relative flex w-fit items-center gap-3 text-xl font-semibold">
        <LogoMark />
        {APP_NAME}
      </Link>
      <div className="relative mt-16 max-w-3xl">
        <h1 className="text-balance text-5xl font-semibold leading-none tracking-[-0.035em] [font-stretch:116%] sm:text-7xl">{title}</h1>
        <p className="mt-5 max-w-[52ch] text-lg text-white/85">{text}</p>
        <div className="mt-8 flex flex-wrap gap-3">{children}</div>
      </div>
    </main>
  );
}

const base = "inline-flex min-h-12 items-center px-6 font-semibold outline-offset-4 focus-visible:outline-3 focus-visible:outline-white";
export const lostMain = `${base} bg-[#f7ce51] text-[#14181c] hover:bg-[#ffdc6e]`;
export const lostOther = `${base} border border-white/60 text-white hover:bg-white/10`;
