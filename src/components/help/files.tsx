"use client";
// Files on their way to the team, and files that arrived.
import * as React from "react";
import { Dialog as D } from "radix-ui";
import { Download, FileText, PenLine, Play, X } from "lucide-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { useFile } from "@/hooks/help";
import { errorMessage } from "@/lib/api";
import { help } from "@/lib/help/api";
import type { Kept, Where } from "@/lib/help/types";
import { size } from "@/lib/help/words";
import { downloadBlob } from "@/lib/utils";
import { Marker } from "./marker";

export const FILES_MAX = 5;
const ONE_MAX = 25 * 1024 * 1024;
const ALL_MAX = 45 * 1024 * 1024;
export const TAKES = "image/*,video/mp4,video/quicktime,video/webm,.pdf,.dwg,.dxf,.xlsx,.docx,.csv,.txt,.zip";

export interface Pick {
  id: string;
  file: File;
  url: string;
}

/** The chosen files, with a small picture of each. */
export function usePicks() {
  const [list, setList] = React.useState<Pick[]>([]);
  const now = React.useRef(list);
  React.useEffect(() => {
    now.current = list;
  }, [list]);
  // the addresses are given back when the form goes
  React.useEffect(() => () => now.current.forEach((p) => URL.revokeObjectURL(p.url)), []);
  const add = React.useCallback((files: Iterable<File>) => {
    const next = [...now.current];
    for (const file of files) {
      if (next.length >= FILES_MAX) {
        toast.error(`At most ${FILES_MAX} files at once`);
        break;
      }
      if (!file.size) {
        toast.error(`“${file.name}” is empty`);
        continue;
      }
      if (file.size > ONE_MAX || next.reduce((s, p) => s + p.file.size, file.size) > ALL_MAX) {
        toast.error(`“${file.name}” is too large`, { description: "One file can have 25 MB, all together 45 MB." });
        continue;
      }
      next.push({ id: crypto.randomUUID(), file, url: URL.createObjectURL(file) });
    }
    now.current = next;
    setList(next);
  }, []);
  const remove = React.useCallback((id: string) => setList((l) => l.filter((p) => (p.id === id ? (URL.revokeObjectURL(p.url), false) : true))), []);
  const swap = React.useCallback((id: string, file: File) => setList((l) => l.map((p) => (p.id === id ? (URL.revokeObjectURL(p.url), { id, file, url: URL.createObjectURL(file) }) : p))), []);
  const clear = React.useCallback(() => setList((l) => (l.forEach((p) => URL.revokeObjectURL(p.url)), [])), []);
  return { list, add, remove, swap, clear };
}
export type Picks = ReturnType<typeof usePicks>;

/** Pictures that were copied can simply be pasted into the text. */
export function pasted(e: React.ClipboardEvent, add: Picks["add"]) {
  const files = [...e.clipboardData.files];
  if (!files.length) return;
  e.preventDefault();
  add(files);
}

export function PickList({ picks }: { picks: Picks }) {
  const [marking, setMarking] = React.useState<Pick | null>(null);
  if (!picks.list.length) return null;
  return (
    <>
      <ul className="flex flex-wrap gap-2">
        {picks.list.map((p) => {
          const picture = p.file.type.startsWith("image/") && !p.file.type.includes("svg");
          return (
            <li key={p.id} className="group/pick relative w-36 overflow-hidden rounded-lg border bg-card">
              <div className="flex h-20 items-center justify-center bg-muted">
                {picture ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.url} alt="" className="size-full object-cover" />
                ) : p.file.type.startsWith("video/") ? (
                  <video src={p.url} muted playsInline preload="metadata" className="size-full object-cover" />
                ) : (
                  <FileText className="size-6 text-muted-foreground" />
                )}
              </div>
              <div className="flex items-center gap-1 px-2 py-1.5 text-xs">
                <span className="min-w-0 flex-1 truncate" title={p.file.name}>{p.file.name}</span>
                <span className="shrink-0 text-muted-foreground">{size(p.file.size)}</span>
              </div>
              {picture && (
                <button type="button" onClick={() => setMarking(p)} className="absolute bottom-9 left-1.5 flex h-6 items-center gap-1 rounded-md bg-[#14181c]/80 px-2 text-[11px] font-medium text-white backdrop-blur transition hover:bg-[#14181c]">
                  <PenLine className="size-3" /> Draw on it
                </button>
              )}
              <button type="button" aria-label={`Remove ${p.file.name}`} onClick={() => picks.remove(p.id)} className="absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-md bg-[#14181c]/80 text-white backdrop-blur transition hover:bg-danger">
                <X className="size-3.5" />
              </button>
            </li>
          );
        })}
      </ul>
      {marking && <Marker file={marking.file} url={marking.url} close={() => setMarking(null)} save={(f) => (picks.swap(marking.id, f), setMarking(null))} />}
    </>
  );
}

function Shown({ where, f }: { where: Where; f: Kept }) {
  const { url, blob } = useFile(where, f.id);
  const [open, setOpen] = React.useState(false);
  const film = f.type.startsWith("video/");
  if (!url) return <Skeleton className="h-32 w-48 rounded-lg" />;
  return (
    <D.Root open={open} onOpenChange={setOpen}>
      <D.Trigger aria-label={`Open ${f.name}`} className="relative block overflow-hidden rounded-lg border bg-muted transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-ring">
        {film ? <video src={url} muted playsInline preload="metadata" className="h-32 max-w-64" /> : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={f.name} className="h-32 max-w-64 object-cover" />
        )}
        {film && <span className="absolute inset-0 flex items-center justify-center bg-black/25"><span className="flex size-10 items-center justify-center rounded-full bg-white text-black"><Play className="size-4 fill-current" /></span></span>}
      </D.Trigger>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[60] bg-black/85 data-[state=open]:animate-in" />
        <D.Content aria-describedby={undefined} className="fixed inset-0 z-[60] flex flex-col p-3 text-white focus:outline-none sm:p-6">
          <div className="flex items-center gap-2 pb-3">
            <D.Title className="min-w-0 flex-1 truncate text-sm font-medium">{f.name}</D.Title>
            <button type="button" aria-label="Download" onClick={() => blob && downloadBlob(blob, f.name)} className="flex size-9 items-center justify-center rounded-lg hover:bg-white/15"><Download className="size-4" /></button>
            <D.Close aria-label="Close" className="flex size-9 items-center justify-center rounded-lg hover:bg-white/15"><X className="size-4" /></D.Close>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
            {film ? <video src={url} controls autoPlay playsInline className="max-h-full max-w-full rounded-lg" /> : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt={f.name} className="max-h-full max-w-full rounded-lg object-contain" />
            )}
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export function KeptFiles({ where, files }: { where: Where; files: Kept[] }) {
  const get = (f: Kept) => help.file(where, f.id).then((b) => downloadBlob(b, f.name)).catch((e) => toast.error("The file could not be opened", { description: errorMessage(e) }));
  if (!files.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {files.map((f) =>
        (f.type.startsWith("image/") && f.type !== "image/heic") || f.type.startsWith("video/") ? (
          <Shown key={f.id} where={where} f={f} />
        ) : (
          <button key={f.id} type="button" onClick={() => void get(f)} className="flex h-11 items-center gap-2.5 rounded-lg border bg-card px-3 text-left text-[13px] text-foreground transition hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring">
            <FileText className="size-4 text-muted-foreground" />
            <span className="max-w-44 truncate font-medium">{f.name}</span>
            <span className="text-muted-foreground">{size(f.size)}</span>
          </button>
        ),
      )}
    </div>
  );
}
