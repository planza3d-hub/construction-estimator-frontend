"use client";
// The customer's own page. Opened from a private link, mostly on a phone.
import * as React from "react";
import dynamic from "next/dynamic";
import { useParams, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Box, Check, CheckCircle2, CircleDashed, FileText, Footprints, Link2Off, Loader2, MessageSquareWarning, Phone, X } from "lucide-react";
import { toast } from "sonner";
import { ApiError, errorMessage } from "@/lib/api";
import { formatDate, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { customer } from "@/lib/works/api";
import type { Change, CustomerPage, Money } from "@/lib/works/types";
import { CHANGE, PAY, num, progressOf } from "@/lib/works/words";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { ErrorState } from "@/components/ui/states";
import { Waiting } from "./bits";

const Building3D = dynamic(() => import("@/components/design/building-3d").then((m) => m.Building3D), { ssr: false, loading: () => <Waiting /> });

export function CustomerView() {
  const { key } = useParams<{ key: string }>();
  const look = useSearchParams().get("look") === "1";
  const q = useQuery({ queryKey: ["customer", key], queryFn: () => customer.page(key, look), refetchInterval: 60_000 });
  if (q.isPending) return <main className="flex min-h-dvh items-center justify-center"><Waiting /></main>;
  if (!q.data)
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
        {q.error instanceof ApiError && q.error.status === 404 ? (
          <>
            <Link2Off className="size-8 text-muted-foreground" />
            <h1 className="text-lg font-semibold">This page is not open</h1>
            <p className="max-w-sm text-sm text-muted-foreground">The link may be old or not complete. Please ask your construction company for the newest one.</p>
          </>
        ) : (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        )}
      </main>
    );
  return <View k={key} p={q.data} look={look} />;
}

function View({ k, p, look }: { k: string; p: CustomerPage; look: boolean }) {
  const [home, setHome] = React.useState(false);
  const [photo, setPhoto] = React.useState<number | null>(null);
  const [answer, setAnswer] = React.useState<{ c: Change; approve: boolean } | null>(null);
  const [all, setAll] = React.useState(false);
  const progress = progressOf(p.stages);
  const now = p.stages.find((s) => s.percent < 100);
  const end = p.stages.reduce<string | null>((d, s) => (s.end_on && (!d || s.end_on > d) ? s.end_on : d), null);
  const waiting = p.changes.filter((c) => c.status === "sent");
  const past = p.changes.filter((c) => c.status !== "sent");
  const cover = p.photos[0];
  const photos = all ? p.photos : p.photos.slice(0, 9);
  const stage = (id: string | null) => p.stages.find((s) => s.id === id)?.name;

  return (
    <div className="min-h-dvh bg-background">
      {look && <p className="bg-info-soft px-4 py-2 text-center text-xs text-info-soft-foreground">You are looking at the customer&apos;s page. Your visit is not counted.</p>}
      <header className="relative overflow-hidden bg-[#14181c] text-white">
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element -- comes from the API with the key of this page
          <img src={customer.fileUrl(k, cover.file_id)} alt="" className="absolute inset-0 size-full object-cover opacity-45" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#14181c] via-[#14181c]/70 to-[#14181c]/40" />
        <div className="relative mx-auto max-w-3xl px-5 pb-8 pt-6">
          <div className="flex items-center justify-between gap-4 text-sm">
            <span className="truncate font-medium">{p.company || "Your construction company"}</span>
            {p.company_phone && <a href={`tel:${p.company_phone.replace(/[^\d+]/g, "")}`} className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium backdrop-blur transition hover:bg-white/25"><Phone className="size-3.5" /> Call us</a>}
          </div>
          <div className="mt-16 flex items-end justify-between gap-6 sm:mt-24">
            <div className="min-w-0">
              {p.customer && <p className="text-sm text-white/75">Hello {p.customer}</p>}
              <h1 className="mt-1 text-balance text-3xl font-extrabold tracking-[-0.035em] sm:text-4xl">{p.name}</h1>
              <p className="mt-2 text-sm text-white/75">{now ? `Now: ${now.name}` : "All work is finished"}{end && now && ` · planned until ${formatDate(end)}`}</p>
            </div>
            <p className="tabular shrink-0 text-5xl font-semibold tracking-tight">{progress}<span className="text-2xl text-white/60">%</span></p>
          </div>
          <Progress value={progress} className="mt-5 bg-white/20 [&>div]:bg-[#f7ce51]" />
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-10 px-5 py-8">
        {waiting.length > 0 && (
          <Section title={waiting.length === 1 ? "One question for you" : `${waiting.length} questions for you`} sub="The extra work starts only after your approval.">
            {waiting.map((c) => <ChangeCard key={c.id} c={c} can={p.can_answer} onAnswer={(approve) => setAnswer({ c, approve })} />)}
          </Section>
        )}

        {p.show_home && (
          <button type="button" onClick={() => setHome(true)} className="group flex w-full items-center gap-4 rounded-2xl border bg-card p-5 text-left shadow-xs transition hover:border-primary/50 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground"><Box className="size-6" /></span>
            <span className="min-w-0 flex-1"><span className="block font-semibold">Walk through your home in 3D</span><span className="block text-sm text-muted-foreground">Look from outside, or go into every room</span></span>
            <ArrowRight className="size-5 text-muted-foreground transition group-hover:translate-x-0.5" />
          </button>
        )}

        <Section title="Progress">
          <ol className="overflow-hidden rounded-2xl border bg-card shadow-xs">
            {p.stages.map((s) => (
              <li key={s.id} className="flex items-center gap-3.5 border-b px-4 py-3 last:border-0">
                {s.percent >= 100 ? <CheckCircle2 className="size-5 shrink-0 text-success" /> : s.percent > 0 ? <Footprints className="size-5 shrink-0 text-primary" /> : <CircleDashed className="size-5 shrink-0 text-muted-foreground/50" />}
                <span className={cn("min-w-0 flex-1 text-sm", s.percent > 0 && s.percent < 100 ? "font-semibold" : s.percent === 0 && "text-muted-foreground")}>{s.name}</span>
                <span className="tabular shrink-0 text-xs text-muted-foreground">{s.percent >= 100 ? (s.done_on ? formatDate(s.done_on) : "Done") : s.percent > 0 ? `${s.percent}%` : s.end_on ? `until ${formatDate(s.end_on)}` : ""}</span>
              </li>
            ))}
          </ol>
        </Section>

        {p.photos.length > 0 && (
          <Section title="Photos from the site">
            <ul className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
              {photos.map((f, i) => (
                <li key={f.id} className={cn(i === 0 && "col-span-3 sm:col-span-2 sm:row-span-2")}>
                  <button type="button" onClick={() => setPhoto(i)} aria-label={`Open photo: ${f.note || stage(f.stage_id) || formatDate(f.taken_on)}`} className={cn("group block size-full overflow-hidden rounded-xl bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", i === 0 ? "aspect-[3/2]" : "aspect-square")}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- comes from the API with the key of this page */}
                    <img src={customer.fileUrl(k, f.file_id)} alt="" loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-[1.03]" />
                  </button>
                </li>
              ))}
            </ul>
            {p.photos.length > 9 && !all && <Button variant="outline" className="w-full" onClick={() => setAll(true)}>Show all {p.photos.length} photos</Button>}
          </Section>
        )}

        {p.money && num(p.money.total) > 0 && <Payments m={p.money} note={p.pay_note} />}

        {past.length > 0 && (
          <Section title="Extra work">
            {past.map((c) => <ChangeCard key={c.id} c={c} />)}
          </Section>
        )}

        {p.documents.length > 0 && (
          <Section title="Your documents">
            <ul className="overflow-hidden rounded-2xl border bg-card shadow-xs">
              {p.documents.map((d) => (
                <li key={d.id} className="border-b last:border-0">
                  <a href={customer.fileUrl(k, d.file_id)} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-4 py-3 transition hover:bg-accent/40">
                    <FileText className="size-5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{d.title}</span><span className="block text-xs text-muted-foreground">{d.kind} · {formatDate(d.created_at)}</span></span>
                    <ArrowRight className="size-4 text-muted-foreground" />
                  </a>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Report k={k} p={p} />
        <footer className="border-t pt-6 text-center text-xs text-muted-foreground">This page is private. Please do not pass the link on.</footer>
      </main>

      {home && <Home k={k} onClose={() => setHome(false)} />}
      {answer && <AnswerDialog k={k} {...answer} onClose={() => setAnswer(null)} />}
      {photo !== null && p.photos[photo] && (
        <Dialog open onOpenChange={(o) => !o && setPhoto(null)}>
          <DialogContent className="max-w-4xl gap-3 p-3 sm:p-4" onKeyDown={(e) => {
            if (e.key === "ArrowRight") setPhoto(Math.min(photo + 1, p.photos.length - 1));
            if (e.key === "ArrowLeft") setPhoto(Math.max(photo - 1, 0));
          }}>
            <DialogHeader><DialogTitle>{stage(p.photos[photo].stage_id) ?? "Site photo"}</DialogTitle><DialogDescription>{[formatDate(p.photos[photo].taken_on), p.photos[photo].note].filter(Boolean).join(" · ")}</DialogDescription></DialogHeader>
            {/* eslint-disable-next-line @next/next/no-img-element -- comes from the API with the key of this page */}
            <img src={customer.fileUrl(k, p.photos[photo].file_id)} alt={p.photos[photo].note || "Site photo"} className="max-h-[70dvh] w-full rounded-lg object-contain" />
            <div className="flex items-center justify-between">
              <Button variant="outline" size="icon-sm" aria-label="Newer photo" disabled={photo === 0} onClick={() => setPhoto(photo - 1)}><ArrowLeft /></Button>
              <span className="tabular text-xs text-muted-foreground">{photo + 1} of {p.photos.length}</span>
              <Button variant="outline" size="icon-sm" aria-label="Older photo" disabled={photo === p.photos.length - 1} onClick={() => setPhoto(photo + 1)}><ArrowRight /></Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function Section({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div><h2 className="font-display text-xl font-bold tracking-tight">{title}</h2>{sub && <p className="text-sm text-muted-foreground">{sub}</p>}</div>
      {children}
    </section>
  );
}

function ChangeCard({ c, can, onAnswer }: { c: Change; can?: boolean; onAnswer?: (approve: boolean) => void }) {
  const total = num(c.total);
  return (
    <article className={cn("rounded-2xl border bg-card p-4 shadow-xs sm:p-5", onAnswer && "border-warning/50 ring-4 ring-warning/10")}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-semibold">{c.title}</h3>
          {c.reason && <p className="mt-0.5 whitespace-pre-line text-sm text-muted-foreground">{c.reason}</p>}
        </div>
        {!onAnswer && <Badge variant={CHANGE[c.status].variant}>{CHANGE[c.status].label}</Badge>}
      </div>
      {onAnswer && (
        <ul className="mt-3 divide-y border-y text-sm">
          {c.items.map((l, i) => (
            <li key={i} className="flex justify-between gap-4 py-2">
              <span className="min-w-0">{l.what}<span className="tabular block text-xs text-muted-foreground">{num(l.qty)} {l.unit} × {formatINR(l.rate, { paise: true })}</span></span>
              <span className="tabular shrink-0">{formatINR(l.amount, { paise: true })}</span>
            </li>
          ))}
          {num(c.gst_pct) > 0 && <li className="flex justify-between gap-4 py-2 text-muted-foreground"><span>GST {num(c.gst_pct)}%</span><span className="tabular">{formatINR(total - num(c.amount), { paise: true })}</span></li>}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm">
          <span className="tabular text-xl font-semibold">{total < 0 ? "− " : ""}{formatINR(Math.abs(total), { paise: true })}</span>
          <span className="block text-xs text-muted-foreground">{total < 0 ? "less than agreed" : "on top of the agreed price"} · {c.extra_days > 0 ? `${c.extra_days} more day${c.extra_days === 1 ? "" : "s"}` : "no extra time"}</span>
        </p>
        {onAnswer && can && <div className="flex gap-2 max-sm:w-full [&>*]:max-sm:flex-1"><Button variant="outline" onClick={() => onAnswer(false)}><X /> No</Button><Button onClick={() => onAnswer(true)}><Check /> Approve</Button></div>}
        {!onAnswer && c.answered_at && <p className="text-xs text-muted-foreground">{c.status === "declined" ? "Declined" : "Approved"} by {c.answered_by}, {formatDate(c.answered_at)}</p>}
      </div>
      {onAnswer && !can && <p className="mt-3 text-sm text-muted-foreground">Please call the company to answer. Your phone number is not entered yet.</p>}
    </article>
  );
}

function AnswerDialog({ k, c, approve, onClose }: { k: string; c: Change; approve: boolean; onClose: () => void }) {
  const q = useQueryClient();
  const [v, setV] = React.useState({ name: "", code: "", note: "" });
  const send = useMutation({
    mutationFn: () => customer.answer(k, c.id, { approve, ...v }),
    onSuccess: () => {
      toast.success(approve ? "Thank you. The work can start" : "Thank you. We will not do it");
      onClose();
      return q.invalidateQueries({ queryKey: ["customer", k] });
    },
    // the company may have taken it back in the meantime
    onError: () => q.invalidateQueries({ queryKey: ["customer", k] }),
  });
  const total = num(c.total);
  return (
    <Dialog open onOpenChange={(o) => !o && !send.isPending && onClose()}>
      <DialogContent>
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), send.mutate())}>
          <DialogHeader>
            <DialogTitle>{approve ? "Approve" : "Say no to"} “{c.title}”</DialogTitle>
            <DialogDescription>{approve ? `${total < 0 ? "The price goes down by" : "This adds"} ${formatINR(Math.abs(total), { paise: true })}${total < 0 ? "" : " to the agreed price"}${c.extra_days > 0 ? ` and ${c.extra_days} day${c.extra_days === 1 ? "" : "s"}` : ""}.` : "The work stays as it was agreed."}</DialogDescription>
          </DialogHeader>
          <Field label="Your name" htmlFor="an-n"><Input id="an-n" required autoComplete="name" maxLength={120} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
          <Field label="Last 4 digits of your phone number" htmlFor="an-c" hint="The number the company has for you"><Input id="an-c" required inputMode="numeric" autoComplete="off" pattern="\d{4}" maxLength={4} title="4 digits" className="tabular w-28 text-center text-lg tracking-[0.3em]" value={v.code} onChange={(e) => setV({ ...v, code: e.target.value.replace(/\D/g, "") })} /></Field>
          <Field label="A note" htmlFor="an-t" optional><Textarea id="an-t" className="min-h-16" maxLength={1000} value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} /></Field>
          {send.isError && <p role="alert" className="text-sm text-danger">{errorMessage(send.error)}</p>}
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Back</Button><Button type="submit" variant={approve ? "default" : "destructive"} loading={send.isPending}>{approve ? "Approve" : "Say no"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Payments({ m, note }: { m: Money; note: string }) {
  const due = num(m.due);
  return (
    <Section title="Payments">
      <div className="overflow-hidden rounded-2xl border bg-card shadow-xs">
        <div className="space-y-3 p-4 sm:p-5">
          <p className="text-sm text-muted-foreground">{due > 0 ? "To pay now" : "Nothing to pay now"}</p>
          {due > 0 && <p className="tabular text-3xl font-semibold tracking-tight">{formatINR(due, { paise: true })}</p>}
          <Progress value={Math.min(100, (num(m.received) / num(m.total)) * 100)} />
          <p className="tabular text-xs text-muted-foreground">{formatINR(m.received)} paid of {formatINR(m.total)}</p>
          {due > 0 && note && <p className="whitespace-pre-line rounded-xl bg-muted p-3 text-sm">{note}</p>}
        </div>
        <ul className="border-t">
          {m.payments.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 border-b px-4 py-3 last:border-0 sm:px-5">
              <span className="min-w-0"><span className="block truncate text-sm font-medium">{p.title}</span><span className="block text-xs text-muted-foreground">{p.state === "later" ? (p.due_on ? `on ${formatDate(p.due_on)}` : p.stage ? `when ${p.stage} is finished` : "later") : p.due_on && p.state !== "paid" && p.state !== "credit" ? `until ${formatDate(p.due_on)}` : num(p.received) > 0 && p.state !== "paid" ? `${formatINR(p.received)} received` : ""}</span></span>
              <span className="flex shrink-0 flex-col items-end gap-1"><span className="tabular text-sm font-semibold">{num(p.amount) < 0 ? "− " : ""}{formatINR(Math.abs(num(p.amount)))}</span><Badge variant={PAY[p.state].variant}>{PAY[p.state].label}</Badge></span>
            </li>
          ))}
        </ul>
        {m.receipts.length > 0 && (
          <details className="border-t">
            <summary className="cursor-pointer px-4 py-3 text-sm font-medium sm:px-5">What you have paid ({m.receipts.length})</summary>
            <ul className="px-4 pb-3 text-sm sm:px-5">
              {m.receipts.map((r) => <li key={r.id} className="flex justify-between gap-3 py-1.5"><span className="min-w-0 truncate text-muted-foreground">{formatDate(r.paid_on)} · {r.method}{r.reference && ` · ${r.reference}`}</span><span className="tabular shrink-0">{formatINR(r.amount, { paise: true })}</span></li>)}
            </ul>
          </details>
        )}
      </div>
    </Section>
  );
}

const REPORT = { open: { label: "We look into it", variant: "warning" }, fixed: { label: "Repaired", variant: "success" }, closed: { label: "Finished", variant: "success" } } as const;

function Report({ k, p }: { k: string; p: CustomerPage }) {
  const q = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [v, setV] = React.useState({ title: "", place: "" });
  const send = useMutation({
    mutationFn: () => customer.report(k, v),
    onSuccess: () => {
      toast.success("Thank you. We got it");
      setV({ title: "", place: "" });
      setOpen(false);
      return q.invalidateQueries({ queryKey: ["customer", k] });
    },
  });
  return (
    <Section title="Something not right?" sub="Tell us what you saw. You can follow here what happens with it.">
      {p.reports.length > 0 && (
        <ul className="overflow-hidden rounded-2xl border bg-card shadow-xs">
          {p.reports.map((r) => (
            <li key={r.id} className="flex items-center gap-3 border-b px-4 py-3 last:border-0">
              {r.after_id && (
                // eslint-disable-next-line @next/next/no-img-element -- comes from the API with the key of this page
                <img src={customer.fileUrl(k, r.after_id)} alt="After the repair" loading="lazy" className="size-12 rounded-lg object-cover" />
              )}
              <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{r.title}</span><span className="block text-xs text-muted-foreground">{[r.place, formatDate(r.created_at)].filter(Boolean).join(" · ")}</span></span>
              <Badge variant={REPORT[r.status].variant}>{REPORT[r.status].label}</Badge>
            </li>
          ))}
        </ul>
      )}
      <Button variant="outline" className="max-sm:w-full" onClick={() => setOpen(true)}><MessageSquareWarning /> Report a problem</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), send.mutate())}>
            <DialogHeader><DialogTitle>Report a problem</DialogTitle><DialogDescription>In danger, for example with water near electricity, please call.</DialogDescription></DialogHeader>
            <Field label="What did you see?" htmlFor="rp-t"><Textarea id="rp-t" required autoFocus maxLength={300} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
            <Field label="Where?" htmlFor="rp-p" optional><Input id="rp-p" maxLength={150} placeholder="e.g. Kitchen, under the window" value={v.place} onChange={(e) => setV({ ...v, place: e.target.value })} /></Field>
            {send.isError && <p role="alert" className="text-sm text-danger">{errorMessage(send.error)}</p>}
            <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={send.isPending}>Send</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Section>
  );
}

function Home({ k, onClose }: { k: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ["customer", k, "home"], queryFn: () => customer.home(k), staleTime: Infinity });
  const back = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    back.current?.focus();
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => void (document.body.style.overflow = was);
  }, []);
  return (
    <div role="dialog" aria-modal aria-label="Your home in 3D" className="fixed inset-0 z-40 flex flex-col bg-background">
      <div className="flex h-12 shrink-0 items-center gap-3 border-b px-3">
        <Button ref={back} size="sm" variant="ghost" onClick={onClose}><ArrowLeft /> Back</Button>
        <p className="truncate text-sm font-medium">{q.data?.name}</p>
      </div>
      <div className="min-h-0 flex-1">
        {q.data ? (
          q.data.plans.length ? <Building3D visitor plans={q.data.plans} intake={q.data.intake} title={q.data.name} /> : <p className="p-10 text-center text-sm text-muted-foreground">The drawings are not ready yet.</p>
        ) : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : <div className="flex size-full items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Opening your home…</div>}
      </div>
    </div>
  );
}
