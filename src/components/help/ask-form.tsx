"use client";
// One form for everyone: in the panel beside any page, and on the open page.
import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, BookOpen, Camera, Check, ChevronDown, Paperclip, Send, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { find, type Guide } from "@/lib/help/guides";
import type { Context, Impact, Kind, Made } from "@/lib/help/types";
import { AREAS, IMPACTS, KINDS, kindOf } from "@/lib/help/words";
import { cn } from "@/lib/utils";
import { FILES_MAX, pasted, PickList, TAKES, type Picks } from "./files";

export interface Draft {
  kind: Kind;
  title: string;
  text: string;
  impact: Impact;
  area: string;
  phone: string;
  name: string;
  email: string;
  website: string;
}
export const EMPTY: Draft = { kind: "bug", title: "", text: "", impact: "some", area: "", phone: "", name: "", email: "", website: "" };

export function AskForm({ draft, set, picks, send, sending, error, capture, context, openGuide, open }: {
  draft: Draft;
  set: (d: Partial<Draft>) => void;
  picks: Picks;
  send: () => void;
  sending: boolean;
  error: string | null;
  capture?: { shot: () => void; film: () => void };
  context: Context;
  openGuide: (g: Guide) => void;
  /** Without an account: name and address are asked for. */
  open?: boolean;
}) {
  const id = React.useId();
  const pick = React.useRef<HTMLInputElement>(null);
  const [tried, setTried] = React.useState(false);
  const [over, setOver] = React.useState(false);
  const kind = kindOf(draft.kind);
  const guides = React.useMemo(() => (draft.kind === "idea" ? [] : find(draft.title, 3)), [draft.title, draft.kind]);
  const missing = {
    title: draft.title.trim().length < 4 ? "Write a few words" : null,
    name: open && !draft.name.trim() ? "Write your name" : null,
    email: open && !/^\S+@\S+\.\S+$/.test(draft.email.trim()) ? "Write your email address, so we can answer" : null,
  };
  const weighed = draft.kind === "bug" || draft.kind === "account";

  return (
    <form
      noValidate
      className={cn("space-y-6 rounded-xl transition-shadow", over && "ring-2 ring-ring ring-offset-8 ring-offset-popover")}
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        const first = Object.entries(missing).find(([, v]) => v)?.[0];
        if (first) document.getElementById(`${id}-${first}`)?.focus();
        else send();
      }}
      onDragOver={(e) => (e.preventDefault(), setOver(true))}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false)}
      onDrop={(e) => (e.preventDefault(), setOver(false), picks.add(e.dataTransfer.files))}
    >
      <div role="radiogroup" aria-label="What is it about?" className="grid grid-cols-4 gap-1 rounded-xl bg-muted p-1">
        {KINDS.map((k) => {
          const on = k.id === draft.kind;
          return (
            <button key={k.id} type="button" role="radio" aria-checked={on} onClick={() => set({ kind: k.id })} className={cn("relative flex h-15 flex-col items-center justify-center gap-1 rounded-lg text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", on ? "text-foreground" : "text-muted-foreground hover:text-foreground")}>
              {on && <motion.span layoutId={`${id}-kind`} transition={{ type: "spring", stiffness: 500, damping: 38 }} className="absolute inset-0 rounded-lg bg-card shadow-sm ring-1 ring-border" />}
              <k.icon className="relative size-4" />
              <span className="relative">{k.name}</span>
            </button>
          );
        })}
      </div>

      <Field label={kind.ask} htmlFor={`${id}-title`} error={tried ? missing.title : null}>
        <Input id={`${id}-title`} autoFocus={!open} className="h-11 text-[15px]" maxLength={160} value={draft.title} onChange={(e) => set({ title: e.target.value })} onPaste={(e) => pasted(e, picks.add)} placeholder={{ bug: "The 3D view stays empty", question: "How do I use my own rates?", idea: "Show the room sizes in feet", account: "Sunita needs the role Estimator" }[draft.kind]} aria-invalid={tried && !!missing.title} />
        <AnimatePresence initial={false}>
          {guides.length > 0 && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
              <div className="mt-1.5 rounded-lg bg-primary-soft p-1.5 text-primary-soft-foreground">
                <p className="px-2 pb-1 pt-1 text-xs font-medium">This may help right now</p>
                {guides.map((g) => (
                  <button key={g.id} type="button" onClick={() => openGuide(g)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] font-medium transition hover:bg-foreground/8 focus-visible:outline-2 focus-visible:outline-ring">
                    <BookOpen className="size-3.5 shrink-0" /> <span className="flex-1">{g.title}</span> <ArrowRight className="size-3.5" />
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Field>

      <Field label={kind.more} htmlFor={`${id}-text`} optional>
        <Textarea id={`${id}-text`} className="min-h-28 leading-relaxed" maxLength={8000} value={draft.text} onChange={(e) => set({ text: e.target.value })} onPaste={(e) => pasted(e, picks.add)} />
      </Field>

      {weighed && (
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium">How much does it hold you up?</legend>
          <div role="radiogroup" aria-label="How much does it hold you up?" className="grid gap-2 sm:grid-cols-3">
            {IMPACTS.map((m) => {
              const on = draft.impact === m.id;
              return (
                <button key={m.id} type="button" role="radio" aria-checked={on} onClick={() => set({ impact: m.id })} className={cn("rounded-lg border px-3 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", on ? (m.id === "blocked" ? "border-danger bg-danger-soft text-danger-soft-foreground" : "border-foreground bg-primary-soft/50") : "hover:bg-accent")}>
                  <span className="block text-[13px] font-semibold">{m.name}</span>
                  <span className={cn("block text-xs", on && m.id === "blocked" ? "" : "text-muted-foreground")}>{m.text}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="space-y-2.5">
        <p className="text-[13px] font-medium">Show it to us <span className="font-normal text-muted-foreground">(optional)</span></p>
        <div className="flex flex-wrap gap-2">
          {capture && <Button type="button" variant="outline" size="sm" disabled={picks.list.length >= FILES_MAX} onClick={capture.shot}><Camera /> Screenshot</Button>}
          {capture && <Button type="button" variant="outline" size="sm" disabled={picks.list.length >= FILES_MAX} onClick={capture.film}><Video /> Record the screen</Button>}
          <Button type="button" variant="outline" size="sm" disabled={picks.list.length >= FILES_MAX} onClick={() => pick.current?.click()}><Paperclip /> Add files</Button>
          <input ref={pick} type="file" multiple accept={TAKES} className="sr-only" tabIndex={-1} aria-label="Add files" onChange={(e) => (picks.add(e.target.files ?? []), (e.target.value = ""))} />
        </div>
        <PickList picks={picks} />
        {!picks.list.length && <p className="text-xs text-muted-foreground">You can also paste a picture or drop files here.</p>}
      </div>

      {open && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Your name" htmlFor={`${id}-name`} error={tried ? missing.name : null}><Input id={`${id}-name`} autoComplete="name" className="h-10" maxLength={120} value={draft.name} onChange={(e) => set({ name: e.target.value })} aria-invalid={tried && !!missing.name} /></Field>
          <Field label="Email" htmlFor={`${id}-email`} error={tried ? missing.email : null}><Input id={`${id}-email`} type="email" autoComplete="email" className="h-10" maxLength={200} value={draft.email} onChange={(e) => set({ email: e.target.value })} aria-invalid={tried && !!missing.email} /></Field>
          <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" value={draft.website} onChange={(e) => set({ website: e.target.value })} />
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Part of the app" htmlFor={`${id}-area`}><Select id={`${id}-area`} className={open ? "h-10" : undefined} value={draft.area || null} allowNone noneLabel="Not sure" onChange={(v) => set({ area: v ?? "" })} options={AREAS.map((a) => ({ value: a, label: a }))} /></Field>
        <Field label="Phone, if we should call" htmlFor={`${id}-phone`} optional><Input id={`${id}-phone`} type="tel" autoComplete="tel" className={open ? "h-10" : undefined} maxLength={30} value={draft.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="98765 43210" /></Field>
      </div>

      <details className="group rounded-lg border px-3 py-2 text-[13px]">
        <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-muted-foreground transition hover:text-foreground [&::-webkit-details-marker]:hidden">
          <Check className="size-3.5 text-success" /> <span className="flex-1">Technical details go along by themselves</span> <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
        </summary>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t pt-3 text-xs">
          {([["Page", context.page], ["Browser", context.browser], ["Window", context.screen]] as const).map(([k, v]) => v && <React.Fragment key={k}><dt className="text-muted-foreground">{k}</dt><dd className="min-w-0 break-words">{v}</dd></React.Fragment>)}
          <dt className="text-muted-foreground">Last errors</dt>
          <dd className="min-w-0 space-y-1 break-words">{context.errors?.length ? context.errors.slice(-4).map((e) => <p key={e.at + e.text}>{e.text}</p>) : "None"}</dd>
        </dl>
      </details>

      {error && <Callout tone="danger" title="It was not sent">{error} Nothing you wrote is lost.</Callout>}
      <Button type="submit" size="lg" className="h-11 w-full" loading={sending}>{!sending && <Send />} {sending && picks.list.length ? "Sending with files…" : "Send"}</Button>
    </form>
  );
}

/** What stands there after sending. */
export function Sent({ made, open, more }: { made: Made; open?: boolean; more: () => void }) {
  const title = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => title.current?.focus(), []);
  return (
    <div className="flex flex-col items-center py-10 text-center">
      <svg viewBox="0 0 64 64" className="size-20" aria-hidden>
        <motion.circle cx="32" cy="32" r="29" fill="none" stroke="var(--success)" strokeWidth="3" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, ease: "easeOut" }} />
        <motion.path d="M20 33.5 28.5 42 45 24" fill="none" stroke="var(--success)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ delay: 0.4, duration: 0.35, ease: "easeOut" }} />
      </svg>
      <h2 ref={title} tabIndex={-1} className="mt-6 font-display text-2xl font-semibold tracking-tight outline-none">We have it. Thank you.</h2>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">Your request is <span className="font-semibold text-foreground">#{made.number}</span>. {open ? "Keep the link of the next page: the answer appears there." : "The answer appears in the help center, and a red dot in the menu tells you."}</p>
      <div className="mt-7 flex flex-wrap justify-center gap-2">
        <Button asChild size="lg"><Link href={open ? `/support/${made.key}` : `/help/${made.id}`}>Open my request <ArrowRight /></Link></Button>
        <Button size="lg" variant="outline" onClick={more}>Send another</Button>
      </div>
    </div>
  );
}
