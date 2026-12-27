"use client";
import * as React from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { marketing } from "@/lib/marketing/api";
import { useAct, useMarketingSettings } from "@/lib/marketing/hooks";
import type { MarketingSettings } from "@/lib/marketing/types";
import { studio } from "@/lib/studio/api";
import { upload } from "@/lib/studio/assets";
import { contrast } from "@/lib/studio/draw";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useBlobUrl } from "./photos";

function Logo({ id }: { id: string }) {
  const url = useBlobUrl(["file", id], () => studio.file(id));
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt="Your logo" className="max-h-full max-w-full object-contain" /> : <Skeleton className="size-full" />;
}

/** What stands on every design. */
export function BrandDialog({ onClose }: { onClose: () => void }) {
  const s = useMarketingSettings().data;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>Your brand</DialogTitle><DialogDescription>Stands on every picture and video by itself.</DialogDescription></DialogHeader>
        {s ? <Form start={s} onClose={onClose} /> : <Skeleton className="h-72" />}
      </DialogContent>
    </Dialog>
  );
}
function Form({ start, onClose }: { start: MarketingSettings; onClose: () => void }) {
  const admin = useAuth().user?.role === "admin";
  const [v, setV] = React.useState(start);
  const [busy, setBusy] = React.useState(false);
  const file = React.useRef<HTMLInputElement>(null);
  const save = useAct(() => marketing.saveSettings(v), { done: "Your brand is saved", then: onClose });
  const set = <K extends keyof MarketingSettings>(k: K, x: MarketingSettings[K]) => setV((o) => ({ ...o, [k]: x }));
  const add = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try { set("logo", (await upload(f, true)).id); } catch (e) { toast.error(errorMessage(e)); }
    setBusy(false);
  };
  const text = (k: "company" | "company_phone" | "website" | "rera") => ({ id: `br-${k}`, value: v[k], disabled: !admin, onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(k, e.target.value) });
  const color = (k: "brand_color" | "brand_accent", label: string, hint: string) => (
    <Field label={label} htmlFor={`br-${k}`} hint={hint}>
      <div className="flex items-center gap-2">
        <input id={`br-${k}`} type="color" value={v[k]} disabled={!admin} onChange={(e) => set(k, e.target.value)} className="h-9 w-14 cursor-pointer rounded-lg border bg-card p-1" />
        <Input aria-label={`${label} as a code`} defaultValue={v[k]} key={v[k]} disabled={!admin} maxLength={7} className="font-mono text-xs" onBlur={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && set(k, e.target.value.toLowerCase())} />
      </div>
    </Field>
  );
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined); }}>
      {!admin && <Callout>Only an administrator can change the brand.</Callout>}
      <div className="flex items-center gap-4">
        <div className="flex h-20 w-36 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-white p-2 text-center text-xs text-neutral-500">{v.logo ? <Logo id={v.logo} /> : "Without a logo the name is written"}</div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={!admin} loading={busy} onClick={() => file.current?.click()}>{!busy && <ImagePlus />} {v.logo ? "Another logo" : "Add your logo"}</Button>
          {v.logo && <Button type="button" variant="ghost" size="sm" disabled={!admin} onClick={() => set("logo", null)}><Trash2 /> Remove</Button>}
          <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-label="Logo" onChange={(e) => { void add(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {color("brand_color", "Main colour", "Behind the words")}
        {color("brand_accent", "Second colour", contrast(v.brand_color, v.brand_accent) < 3 ? "Hard to see on the main colour. The software makes it lighter or darker." : "For buttons and numbers")}
        <Field label="Company name" htmlFor="br-company"><Input {...text("company")} maxLength={120} /></Field>
        <Field label="Phone for customers" htmlFor="br-company_phone"><Input {...text("company_phone")} type="tel" /></Field>
        <Field label="Website" htmlFor="br-website"><Input {...text("website")} /></Field>
        <Field label="RERA number" htmlFor="br-rera" optional hint="Needed in advertisements for flats, plots and villas for sale"><Input {...text("rera")} maxLength={80} /></Field>
      </div>
      <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={!admin || busy} loading={save.isPending}>Save</Button></DialogFooter>
    </form>
  );
}
