"use client";
// What the other side sees behind the link: the paper, and a place to sign.
import * as React from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, FileText, Link2Off, Loader2, MessageSquareWarning, PenLine, Printer } from "lucide-react";
import { toast } from "sonner";
import { ApiError, errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { open } from "@/lib/documents/api";
import { fill, shown } from "@/lib/documents/fields";
import { KINDS } from "@/lib/documents/kinds";
import { onColour, paper } from "@/lib/documents/looks";
import type { OpenPaper, Slot } from "@/lib/documents/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { ErrorState } from "@/components/ui/states";
import { FilesFrom, address, usePicture } from "./files";
import { MM } from "./paging";
import { slotsOf } from "./panels";
import { Pick } from "./pick";
import { Paper, printPaper } from "./sheets";
import { SignPad } from "./sign-pad";

export function SignPage() {
  const { key } = useParams<{ key: string }>();
  const look = useSearchParams().get("look") === "1";
  const q = useQuery({ queryKey: ["paper", key], queryFn: () => open.page(key, look), refetchOnWindowFocus: false, retry: 1 });
  const path = React.useMemo(() => open.file(key), [key]);
  if (q.isPending) return <main className="flex min-h-dvh items-center justify-center"><Loader2 className="size-6 animate-spin" aria-label="Loading" /></main>;
  if (!q.data) return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      {q.error instanceof ApiError && q.error.status === 404 ? <><Link2Off className="size-8 text-muted-foreground" /><h1 className="text-lg font-semibold">This document is not open</h1><p className="max-w-sm text-sm text-muted-foreground">The link may be old, or the company is changing the document. Please ask them for the newest link.</p></> : <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
    </main>
  );
  return <FilesFrom value={path}><View key={`${q.data.status}${q.data.signs.length}`} k={key} p={q.data} look={look} again={() => void q.refetch()} /></FilesFrom>;
}

function View({ k, p, look, again }: { k: string; p: OpenPaper; look: boolean; again: () => void }) {
  const c = p.data.page.company ?? p.company;
  const logo = usePicture(c?.logo);
  const box = React.useRef<HTMLDivElement>(null);
  const [room, setRoom] = React.useState(0);
  React.useLayoutEffect(() => { const e = box.current!; const s = () => setRoom(e.clientWidth); const o = new ResizeObserver(s); o.observe(e); s(); return () => o.disconnect(); }, []);
  const { w } = paper(p.data.page), zoom = Math.min(1.15, (room - (room > 700 ? 48 : 12)) / (w * MM));
  const value = (x: string) => shown(x, p.data.fields[x] ?? "");
  const slots = slotsOf(p.data).filter((s) => s.who !== "company"), left = slots.filter((s) => !p.signs.some((g) => g.slot === s.id));
  const [ask, setAsk] = React.useState<"sign" | "no" | null>(null);
  const name = `${KINDS[p.kind].name}${p.number ? ` ${p.number}` : ""}`;
  const files = React.useMemo(() => open.file(k), [k]);
  const print = async () => { const s = box.current?.querySelector<HTMLElement>(".stage"); if (s) (await printPaper(s, p.data.page, [p.number, p.title].filter(Boolean).join(" "))).print(); };
  const word = async () => { try { const { writeWord, saveFile } = await import("@/lib/documents/docx-write"); saveFile(await writeWord({ data: p.data, title: p.title, value, signs: p.signs, address: (s) => address(s, files) }), `${[p.number, p.title].filter(Boolean).join(" ")}.docx`); } catch (e) { toast.error(errorMessage(e)); } };
  const accent = p.data.page.accent;
  const may = p.status === "sent" && left.length > 0;
  return (
    <div className="flex h-dvh flex-col bg-[#e9e8e3] text-[#14181c]">
      {look && <p className="bg-info-soft px-4 py-1.5 text-center text-xs text-info-soft-foreground">You are looking at what the other side sees. Your visit is not counted.</p>}
      <header className="flex items-center gap-3 px-4 py-3" style={{ background: accent, color: onColour(accent) }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {logo && <span className="rounded-md bg-white p-1.5"><img src={logo} alt="" className="h-7 w-auto max-w-28 object-contain" /></span>}
        <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{c?.name ?? "A document for you"}</p><h1 className="truncate text-xs opacity-85">{name}</h1></div>
        <button type="button" onClick={() => void print()} aria-label="Print or save as PDF" className="flex h-9 items-center gap-2 rounded-lg border border-current/40 px-3 text-[13px] font-medium"><Printer className="size-4" /><span className="max-sm:hidden">Print or PDF</span></button>
        <button type="button" onClick={() => void word()} aria-label="Word file" className="flex h-9 items-center gap-2 rounded-lg border border-current/40 px-3 text-[13px] font-medium"><FileText className="size-4" /><span className="max-sm:hidden">Word</span></button>
      </header>
      <main ref={box} className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-fit py-6 max-sm:py-2">{room > 0 && <Paper start={p.data.content} page={{ ...p.data.page, company: c ?? undefined }} title={p.title} fields={p.data.fields} signs={p.signs} zoom={zoom} label={p.title} />}</div>
      </main>
      <footer className="border-t border-black/10 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-3 text-sm">
          {may ? (
            <><p className="min-w-0 flex-1 text-[13px]">Please read all pages. {left.length > 1 ? `${left.length} signatures are open.` : "Then sign, or say what should change."}</p>
              <button type="button" onClick={() => setAsk("no")} className="h-11 rounded-lg border border-black/20 px-4 font-medium">Ask for a change</button>
              <button type="button" onClick={() => setAsk("sign")} className="flex h-11 items-center gap-2 rounded-lg px-5 font-semibold" style={{ background: accent, color: onColour(accent) }}><PenLine className="size-4" /> Sign</button></>
          ) : p.status === "signed" || (slots.length > 0 && !left.length) ? <p className="flex items-center gap-2 font-medium"><CheckCircle2 className="size-5 text-[#1f8a55]" /> Signed{p.signs.length ? ` ${formatDateTime(p.signs[p.signs.length - 1].at)}` : ""}. Thank you. You can save your copy above.</p>
            : p.status === "declined" ? <p className="flex items-center gap-2"><MessageSquareWarning className="size-5" /> Your wish for a change has reached the company. They will send you a new version.</p> : <p>This document is for your information. You can save it above.</p>}
        </div>
      </footer>
      {ask && <Answer k={k} p={p} slots={left} no={ask === "no"} value={value} onClose={() => setAsk(null)} onDone={() => { setAsk(null); again(); }} />}
    </div>
  );
}

function Answer({ k, p, slots, no, value, onClose, onDone }: { k: string; p: OpenPaper; slots: Slot[]; no: boolean; value: (k: string) => string; onClose: () => void; onDone: () => void }) {
  const [slot, setSlot] = React.useState(slots[0]?.id ?? "");
  const [name, setName] = React.useState(p.data.fields["client.name"] ?? p.data.fields["party.name"] ?? "");
  const [code, setCode] = React.useState("");
  const [note, setNote] = React.useState("");
  const [image, setImage] = React.useState("");
  const [yes, setYes] = React.useState(false);
  const send = useMutation({ mutationFn: () => (no ? open.decline(k, { name: name.trim(), note: note.trim(), code: code.trim() }) : open.sign(k, { slot, name: name.trim(), image, code: code.trim() })), onSuccess: () => { toast.success(no ? "Sent to the company" : "Signed"); onDone(); }, onError: (e) => toast.error(errorMessage(e)) });
  const ok = name.trim() && (!p.needs_code || /^\d{4}$/.test(code.trim())) && (no ? note.trim() : image && yes && slot);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[94dvh] max-w-lg overflow-y-auto">
        <DialogHeader><DialogTitle>{no ? "What should change?" : "Sign the document"}</DialogTitle><DialogDescription>{no ? "The company gets your words and sends you a new version." : `${KINDS[p.kind].name}${p.number ? ` ${p.number}` : ""}`}</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
          {!no && slots.length > 1 && <Field label="You sign as" htmlFor="an-s"><Pick id="an-s" value={slot} onChange={(e) => setSlot(e.target.value)}>{slots.map((s) => <option key={s.id} value={s.id}>{fill(s.label, value)}</option>)}</Pick></Field>}
          {no && <Field label="Your words" htmlFor="an-w"><Textarea id="an-w" autoFocus maxLength={1000} className="min-h-24" value={note} onChange={(e) => setNote(e.target.value)} /></Field>}
          <Field label="Your full name" htmlFor="an-n"><Input id="an-n" autoComplete="name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          {!no && <SignPad name={name} onChange={setImage} />}
          {p.needs_code && <Field label="Last 4 digits of your phone number" htmlFor="an-c" hint="The number the company has from you."><Input id="an-c" inputMode="numeric" maxLength={4} className="w-28 tracking-[0.3em]" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /></Field>}
          {!no && <label className="flex items-start gap-2.5 text-sm"><input type="checkbox" className="mt-1" checked={yes} onChange={(e) => setYes(e.target.checked)} /> I have read the document and agree to it. My name, the time and this signature are kept with it.</label>}
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Back</Button><Button type="submit" disabled={!ok} loading={send.isPending}>{no ? "Send" : "Sign now"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
