"use client";
// How to film, and putting the film in.
import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Clapperboard, DoorOpen, Footprints, Lightbulb, RotateCw, Smartphone, UploadCloud, VideoOff } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useProjects } from "@/hooks/queries";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Dropzone } from "@/components/ui/dropzone";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { ProjectPick } from "@/components/documents/pick";
import { errorMessage } from "@/lib/api";
import { visits } from "@/lib/visits/api";
import { filmProblem, fromLetterhead, newScan, useSend } from "@/lib/visits/hooks";
import type { Purpose, Quality } from "@/lib/visits/types";

export const QUALITIES: { value: Quality; label: string; about: string }[] = [
  { value: "quick", label: "Quick", about: "A first look. Softer picture." },
  { value: "good", label: "Good", about: "Right for most homes." },
  { value: "best", label: "Best", about: "Most detail. Takes about twice as long as Good." },
];
export const size = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);

const TIPS = [
  { icon: Smartphone, title: "4K, chest height", text: "Film in 4K, about 1.5 m above the floor. Hold the phone sideways. No zoom." },
  { icon: Footprints, title: "Walk slowly", text: "Half your normal pace, about 20 seconds for each room. Fast turns blur the picture." },
  { icon: RotateCw, title: "Go around each room", text: "Walk along the walls and look across the room, then look back once. Do not just turn on the spot." },
  { icon: DoorOpen, title: "Through every door", text: "Keep filming while you go from room to room, without a cut. Pass each door in both directions." },
  { icon: Lightbulb, title: "All lights on", text: "Daytime, curtains open, every lamp on. Leave them as they are while you film." },
  { icon: VideoOff, title: "Nobody in the picture", text: "People, fans, pets and TVs that move become smudges. Turn fans off." },
];
export function FilmingGuide({ className }: { className?: string }) {
  return (
    <ul className={cn("grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3", className)}>
      {TIPS.map((t) => <li key={t.title} className="flex gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-brand-foreground"><t.icon className="size-5" /></span><div><p className="text-sm font-semibold">{t.title}</p><p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">{t.text}</p></div></li>)}
    </ul>
  );
}

/** A new property from a film, or one more film for a home that is there. */
export function AddFilm({ open, onClose, home, first }: { open: boolean; onClose: () => void; home?: string; first?: File | null }) {
  const router = useRouter();
  const send = useSend();
  const projects = useProjects().data;
  const head = useQuery({ queryKey: ["visits", "head"], queryFn: fromLetterhead, staleTime: 60_000, enabled: open && !home, retry: false });
  const [picked, setPicked] = React.useState<File | null>(null);
  const [title, setTitle] = React.useState("");
  const [project, setProject] = React.useState<string | null>(null);
  const [purpose, setPurpose] = React.useState<Purpose>("sale");
  const [quality, setQuality] = React.useState<Quality>("good");
  const [busy, setBusy] = React.useState(false);
  const file = picked ?? first ?? null;
  const take = (f: File) => { const p = filmProblem(f); if (p) toast.error(p); else setPicked(f); };
  const named = title || projects?.find((p) => p.id === project)?.name || "";
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    try {
      const id = home ?? (await visits.create({ title: named.trim(), purpose, project_id: project, data: { ...(head.data ?? {}), ...(projects?.find((p) => p.id === project)?.city ? { place: projects.find((p) => p.id === project)!.city! } : {}) } })).id;
      const s = await newScan(id, file, quality);
      void send(file, s);
      onClose();
      if (!home) router.push(`/visits/${id}`);
    } catch (x) { toast.error(errorMessage(x)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>{home ? "Add another video" : "New property visit"}</DialogTitle><DialogDescription>{home ? "For example the next floor or the garden. It becomes part of the same visit." : "Add the video of the finished home. We turn it into a place to walk through."}</DialogDescription></DialogHeader>
        <form onSubmit={(e) => void go(e)} className="space-y-4">
          {file ? <div className="flex items-center gap-3 rounded-xl bg-muted p-3"><Clapperboard className="size-5" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{file.name}</p><p className="text-xs text-muted-foreground">{size(file.size)}</p></div><label className="cursor-pointer text-xs font-semibold underline underline-offset-4">Change<input type="file" accept="video/*,.mkv" className="sr-only" onChange={(e) => e.target.files?.[0] && take(e.target.files[0])} /></label></div>
            : <Dropzone accept="video/*,.mkv" icon={<UploadCloud />} title="Drop the video here, or choose it" description="MP4 or MOV, up to 6 GB. Use the original from the phone, not one sent through WhatsApp." onFile={take} />}
          {!home && <>
            <Field label="Name of the property" htmlFor="v-t"><Input id="v-t" maxLength={120} placeholder="Green Heights, flat 302" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Project" htmlFor="v-p" optional><ProjectPick id="v-p" value={project} onChange={setProject} /></Field>
              <Field label="What is it for?"><Segmented aria-label="What is it for?" value={purpose} onChange={setPurpose} options={[{ value: "sale", label: "To sell it" }, { value: "client", label: "To show the owner" }]} className="h-9 w-fit" /></Field>
            </div></>}
          <Field label="Quality" hint={QUALITIES.find((q) => q.value === quality)!.about}><Segmented aria-label="Quality" value={quality} onChange={setQuality} options={QUALITIES} className="w-fit" /></Field>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy} disabled={!file || (!home && !named.trim()) || (!home && head.isFetching)}>Upload and build</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
