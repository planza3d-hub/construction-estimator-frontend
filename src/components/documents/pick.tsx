"use client";
// Small choices that several pages of the documents share.
import * as React from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useProjects } from "@/hooks/queries";
import { docs } from "@/lib/documents/api";
import { GROUPS, KINDS, STATUS, kindKeys } from "@/lib/documents/kinds";
import { shrink } from "@/lib/documents/make";
import type { Kind, Status } from "@/lib/documents/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { inputClass } from "@/components/ui/input";
import { usePicture } from "./files";

export const Pick = ({ className, ...p }: React.SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cn(inputClass, "pr-7", className)} />;

export function KindPick({ value, onChange, kinds = kindKeys, id, className }: { value: Kind; onChange: (k: Kind) => void; kinds?: Kind[]; id?: string; className?: string }) {
  return (
    <Pick id={id} aria-label="Kind of document" value={value} onChange={(e) => onChange(e.target.value as Kind)} className={className}>
      {GROUPS.map((g) => <optgroup key={g} label={g}>{kinds.filter((k) => KINDS[k].group === g).map((k) => <option key={k} value={k}>{KINDS[k].name}</option>)}</optgroup>)}
    </Pick>
  );
}
export function ProjectPick({ value, onChange, id, className }: { value: string | null; onChange: (id: string | null) => void; id?: string; className?: string }) {
  const list = useProjects().data ?? [];
  const none = { value: "", label: "Without a project" };
  return <Combobox id={id} className={className} value={value ?? ""} onChange={(v) => onChange(v || null)} searchPlaceholder="Search projects…" items={[none, ...list.map((p) => ({ value: p.id, label: p.name, hint: p.client_name ?? undefined }))]} />;
}

const TONE = { plain: "neutral", warning: "warning", info: "info", success: "success", danger: "danger" } as const;
export const StatusBadge = ({ status }: { status: Status }) => <Badge dot variant={TONE[STATUS[status].tone]}>{STATUS[status].name}</Badge>;

/** Opens the file window. */
export function pickFile(accept: string, many: boolean, got: (f: File[]) => void) {
  const i = document.createElement("input");
  i.type = "file"; i.accept = accept; i.multiple = many;
  i.onchange = () => got([...(i.files ?? [])]);
  i.click();
}
export async function upload(f: Blob, name: string, most?: number): Promise<string> {
  return docs.upload(await shrink(f, most), name);
}

/** One picture of the company: logo, stamp, own letterhead. */
export function PictureField({ value, onChange, label, hint, wide }: { value?: string; onChange: (v: string | undefined) => void; label: string; hint?: string; wide?: boolean }) {
  const url = usePicture(value);
  const [busy, setBusy] = React.useState(false);
  const pick = () => pickFile("image/png,image/jpeg,image/webp", false, ([f]) => {
    if (!f) return;
    setBusy(true);
    upload(f, f.name, wide ? 2480 : 1000).then(onChange, (e) => toast.error(errorMessage(e))).finally(() => setBusy(false));
  });
  return (
    <div className="space-y-1.5">
      <span className="text-[13px] font-medium">{label}</span>
      <div className="flex items-center gap-3">
        <button type="button" onClick={pick} aria-label={`${value ? "Change" : "Add"}: ${label}`} className={cn("flex h-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-input bg-white p-1.5 text-zinc-400 transition hover:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", wide ? "w-56" : "w-28")}>
          {busy ? <Loader2 className="size-5 animate-spin" /> : url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="" className="max-h-full max-w-full object-contain" />
          ) : <ImagePlus className="size-5" />}
        </button>
        <div className="space-y-1.5">
          <div className="flex gap-1.5">
            <Button type="button" size="xs" variant="outline" onClick={pick} disabled={busy}>{value ? "Change" : "Add a picture"}</Button>
            {value && <Button type="button" size="icon-xs" variant="ghost" aria-label={`Remove: ${label}`} onClick={() => onChange(undefined)}><Trash2 /></Button>}
          </div>
          {hint && <p className="max-w-56 text-xs text-muted-foreground">{hint}</p>}
        </div>
      </div>
    </div>
  );
}
