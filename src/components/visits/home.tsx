"use client";
// All properties that can be visited.
import * as React from "react";
import Link from "next/link";
import { Clapperboard, Eye, MessageCircleQuestion, MoreHorizontal, Plus, Trash2, UploadCloud, View } from "lucide-react";
import { useAuth, may } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { PageContainer } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { tour, visits } from "@/lib/visits/api";
import { filmProblem, useHomes, useSending, useVisitsDo } from "@/lib/visits/hooks";
import { howLong } from "@/lib/visits/look";
import type { HomeRow } from "@/lib/visits/types";
import { toast } from "sonner";
import { AddFilm, FilmingGuide } from "./add-film";

export function VisitsHome() {
  const { user } = useAuth();
  const can = may(user, "customer");
  const q = useHomes();
  const [add, setAdd] = React.useState<{ file: File | null } | null>(null);
  const [over, setOver] = React.useState(false);
  const [drop, setDrop] = React.useState<HomeRow | null>(null);
  const del = useVisitsDo(visits.remove, { done: "Property deleted", then: () => setDrop(null) });
  const list = q.data ?? [], hero = list.find((h) => h.scan?.poster);
  const take = (f?: File) => { if (!f) return; const p = filmProblem(f); if (p) toast.error(p); else setAdd({ file: f }); };
  const sum = (f: (h: HomeRow) => number) => list.reduce((a, h) => a + f(h), 0);
  return (
    <PageContainer className="space-y-10">
      <section onDragOver={(e) => { if (can) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); if (can) take(e.dataTransfer.files[0]); }}
        className={cn("relative isolate flex min-h-88 flex-col justify-end overflow-hidden rounded-3xl bg-[#14181c] p-6 text-white transition sm:p-10", over && "ring-4 ring-brand")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={hero?.scan?.poster ? tour.file(hero.own_key, hero.scan.id, hero.scan.poster, hero.scan.id.slice(0, 6)) : "/welcome/4k/living-2560.webp"} alt="" className="visit-drift absolute inset-0 -z-20 size-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/85 via-black/55 to-black/10" />
        <h1 className="max-w-2xl text-balance text-4xl font-extrabold leading-[1.05] tracking-[-0.035em] sm:text-5xl">Let them walk through the finished home</h1>
        <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-white/85">Film the property once. Your customer opens a link and walks from room to room, on a phone or a computer, from anywhere.</p>
        <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-4">
          {can && <Button size="lg" className="h-12 px-6 text-[15px]" onClick={() => setAdd({ file: null })}><UploadCloud className="size-5" /> Upload a video</Button>}
          {sum((h) => h.visits) > 0 && <dl className="flex gap-8">{[[sum((h) => h.visits), "visits"], [howLong(sum((h) => h.seconds)), "spent inside"], [sum((h) => h.open_notes), "open questions"]].map(([v, l]) => <div key={l}><dd className="tabular text-2xl font-semibold leading-none">{v}</dd><dt className="mt-1 text-xs text-white/75">{l}</dt></div>)}</dl>}
        </div>
      </section>

      {q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.isPending ? <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="aspect-[4/3] rounded-2xl" />)}</div> : list.length > 0 && (
        <section aria-labelledby="homes" className="space-y-4">
          <div className="flex items-center"><h2 id="homes" className="flex-1 font-display text-xl font-bold tracking-tight">Properties</h2>{can && <Button variant="outline" size="sm" onClick={() => setAdd({ file: null })}><Plus /> New property</Button>}</div>
          <ul className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">{list.map((h) => <Tile key={h.id} h={h} can={can} onDelete={() => setDrop(h)} />)}</ul>
        </section>)}

      <section aria-labelledby="how" className="space-y-5"><h2 id="how" className="font-display text-xl font-bold tracking-tight">How to film a home</h2><FilmingGuide /></section>
      {add && <AddFilm open onClose={() => setAdd(null)} first={add.file} />}
      <ConfirmDialog open={!!drop} onOpenChange={(o) => !o && setDrop(null)} title={`Delete “${drop?.title}”?`} description="The video, the 3D home, all links and the questions are deleted for good." confirmLabel="Delete for good" destructive loading={del.isPending} onConfirm={() => del.mutate(drop!.id)} />
    </PageContainer>
  );
}

function Tile({ h, can, onDelete }: { h: HomeRow; can: boolean; onDelete: () => void }) {
  const s = h.scan, sending = useSending().get(s?.id ?? ""), work = s && ["uploading", "waiting", "working"].includes(s.state);
  const k = sending ? sending.sent / sending.size : (s?.progress ?? 0);
  return (
    <li className="group relative overflow-hidden rounded-2xl bg-[#14181c] text-white shadow-sm transition duration-300 hover:shadow-xl">
      <Link href={`/visits/${h.id}`} className="relative block aspect-[4/3] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {s?.poster ? <img src={tour.file(h.own_key, s.id, s.poster, s.id.slice(0, 6))} alt="" className="absolute inset-0 size-full object-cover transition duration-700 group-hover:scale-105" /> : <span className="absolute inset-0 grid place-items-center"><Clapperboard className="size-10 text-white/30" /></span>}
        <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
        {h.now > 0 && <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-[#1f8a55] px-3 py-1 text-xs font-semibold"><span className="size-2 animate-pulse rounded-full bg-white" /> {h.now === 1 ? "Someone is inside now" : `${h.now} are inside now`}</span>}
        <span className="absolute inset-x-0 bottom-0 block p-4">
          <span className="block truncate text-lg font-semibold">{h.title}</span>
          <span className="mt-0.5 block truncate text-[13px] text-white/80">{[h.place, h.price].filter(Boolean).join(" · ") || (h.purpose === "sale" ? "For sale" : "For the owner")}</span>
          {work ? <span className="mt-3 block space-y-1.5"><span className="block text-xs">{sending ? (sending.error ? "The upload stopped" : `Uploading, ${Math.round(k * 100)}%`) : s.state === "uploading" ? "The upload is not finished" : s.state === "waiting" ? "Waiting for its turn" : `${s.step}, ${Math.round(k * 100)}%`}</span><Progress value={k * 100} className="bg-white/25 [&>div]:bg-brand" /></span>
            : s?.state === "failed" && !s.parts ? <span className="mt-3 block text-xs font-medium text-[#ffb4b4]">Needs a new video. Open to see why.</span>
            : <span className="mt-3 flex gap-4 text-xs text-white/85"><span className="flex items-center gap-1.5"><Eye className="size-3.5" /> {h.visits} visits</span>{h.seconds > 0 && <span>{howLong(h.seconds)} inside</span>}{h.open_notes > 0 && <span className="flex items-center gap-1.5 font-semibold text-brand"><MessageCircleQuestion className="size-3.5" /> {h.open_notes} open</span>}</span>}
        </span>
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><button type="button" aria-label={`More for ${h.title}`} className="absolute right-3 top-3 grid size-8 place-items-center rounded-full bg-black/50 backdrop-blur transition hover:bg-black/80"><MoreHorizontal className="size-4" /></button></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {!!s?.parts && <DropdownMenuItem asChild><a href={`/visit/${h.own_key}`} target="_blank" rel="noreferrer"><View /> See it as a customer</a></DropdownMenuItem>}
          {can && <DropdownMenuItem onSelect={onDelete}><Trash2 /> Delete</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
