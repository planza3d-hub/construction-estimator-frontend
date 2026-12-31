"use client";
// An engineer signs one exact design. Any change afterwards takes the stamp away.
import * as React from "react";
import { BadgeCheck, Check, Circle, GitCompareArrows, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useRevision, useStructureChange } from "@/hooks/structure";
import { formatDateTime } from "@/lib/format";
import { structure } from "@/lib/structure/api";
import { num } from "@/lib/structure/read";
import type { Page, Revision } from "@/lib/structure/types";
import { cn } from "@/lib/utils";
import { Compare } from "./compare";

export function Approval({ id, page, onValues }: { id: string; page: Page; onValues: () => void }) {
  const d = page.design!;
  const latest = page.revisions[0];
  const [who, setWho] = React.useState("");
  const [reg, setReg] = React.useState("");
  const [words, setWords] = React.useState("");
  const [sure, setSure] = React.useState(false);
  const [undo, setUndo] = React.useState(false);
  const [old, setOld] = React.useState<number | null>(null);
  const approve = useStructureChange<void>(id, () => structure.approve(id, latest.revision, { engineer: who, registration: reg, remarks: words }), { done: "The design is approved" });
  const withdraw = useStructureChange<void>(id, () => structure.withdraw(id, latest.revision), { done: "The approval is taken back", then: () => setUndo(false) });
  const open = d.basis.items.filter((i) => i.confirm && !page.settings.confirmed.includes(i.key));
  const steps: [boolean, string, React.ReactNode?][] = [
    [d.ok, "Every member passes its checks"],
    [!page.changed.length, "The design fits the plans and requirements of today"],
    [!open.length, open.length ? `${open.length} value${open.length > 1 ? "s" : ""} still to confirm for this site` : "All site values are confirmed", open.length ? <Button key="v" size="xs" variant="outline" onClick={onValues}>Confirm them</Button> : null],
  ];
  const ready = steps.every((s) => s[0]);
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="rounded-xl border bg-card p-5">
        {latest.approved_at ? (
          <>
            <div className="flex items-center gap-3"><BadgeCheck className="size-8 text-success" /><div><h2 className="font-display text-xl font-semibold">Revision {latest.revision} is approved</h2><p className="text-[13px] text-muted-foreground">{formatDateTime(latest.approved_at)}</p></div></div>
            <dl className="mt-4 grid grid-cols-[8rem_1fr] gap-y-2 text-sm"><dt className="text-muted-foreground">Engineer</dt><dd className="font-medium">{latest.engineer}</dd><dt className="text-muted-foreground">Registration</dt><dd>{latest.registration}</dd>{latest.remarks && <><dt className="text-muted-foreground">Remarks</dt><dd className="whitespace-pre-line">{latest.remarks}</dd></>}</dl>
            {page.changed.length > 0 && <p className="mt-4 text-[13px] text-warning-soft-foreground">Something changed since, so new prints say “preliminary” again until the new design is approved.</p>}
            {page.may_change && <Button className="mt-5" variant="outline" onClick={() => setUndo(true)}><Undo2 /> Take the approval back</Button>}
            <ConfirmDialog open={undo} onOpenChange={setUndo} title="Take the approval back?" description="The drawings say “preliminary” again until an engineer approves the design." confirmLabel="Take it back" destructive loading={withdraw.isPending} onConfirm={() => withdraw.mutate()} />
          </>
        ) : (
          <>
            <h2 className="font-display text-xl font-semibold">Approval by the engineer</h2>
            <p className="mt-1 text-[13px] text-muted-foreground">The app calculates and draws. A licensed structural engineer checks the design and answers for it. Until then every sheet says “not for construction”.</p>
            <ul className="mt-4 space-y-2.5">{steps.map(([ok, w, action]) => <li key={w} className="flex items-center gap-2.5 text-sm">{ok ? <Check className="size-4 text-success" aria-label="Done" /> : <Circle className="size-4 text-muted-foreground" aria-label="Open" />}<span className={cn("flex-1", !ok && "font-medium")}>{w}</span>{action}</li>)}</ul>
            {page.may_change && (
              <form className="mt-5 space-y-4 border-t pt-5" onSubmit={(e) => { e.preventDefault(); if (ready && sure) approve.mutate(); }}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Name of the engineer" htmlFor="eng"><Input id="eng" value={who} maxLength={120} onChange={(e) => setWho(e.target.value)} /></Field>
                  <Field label="Registration number" htmlFor="reg"><Input id="reg" value={reg} maxLength={80} onChange={(e) => setReg(e.target.value)} /></Field>
                </div>
                <Field label="Remarks" optional htmlFor="rem"><Textarea id="rem" rows={3} maxLength={1000} value={words} onChange={(e) => setWords(e.target.value)} /></Field>
                <label className="flex items-start gap-2.5 text-[13px] leading-snug"><Checkbox className="mt-0.5" checked={sure} onCheckedChange={(v) => setSure(v === true)} /> This engineer has checked the calculations and drawings of revision {latest.revision} and approves them.</label>
                <Button type="submit" loading={approve.isPending} disabled={!ready || !sure || who.trim().length < 3 || reg.trim().length < 3}><BadgeCheck /> Approve revision {latest.revision}</Button>
              </form>
            )}
          </>
        )}
      </section>
      <section className="rounded-xl border bg-card">
        <h2 className="border-b px-5 py-4 font-semibold">Revisions</h2>
        <ul className="divide-y">
          {page.revisions.map((r) => <Line key={r.revision} r={r} open={old === r.revision} latest={r.revision === latest.revision} onOpen={() => setOld(old === r.revision ? null : r.revision)}>{old === r.revision && <Old id={id} n={r.revision} page={page} />}</Line>)}
        </ul>
      </section>
    </div>
  );
}

function Line({ r, latest, open, onOpen, children }: { r: Revision; latest: boolean; open: boolean; onOpen: () => void; children: React.ReactNode }) {
  return (
    <li className="px-5 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-display text-lg font-semibold">R{r.revision}</span>
        {r.approved_at ? <Badge variant="success">Approved</Badge> : !r.ok ? <Badge variant="danger">Does not pass</Badge> : null}
        {latest && <Badge variant="primary">Latest</Badge>}
        <span className="ml-auto text-[13px] tabular-nums">{r.concrete_m3.toFixed(1)} m³ · {num(r.steel_kg)} kg</span>
      </div>
      <div className="mt-0.5 flex items-center gap-2 text-[13px] text-muted-foreground"><span className="flex-1">{r.note ? `${r.note}. ` : ""}{r.by_name}, {formatDateTime(r.at)}</span>{!latest && <Button size="xs" variant="ghost" aria-expanded={open} onClick={onOpen}><GitCompareArrows /> Compare</Button>}</div>
      {children}
    </li>
  );
}

function Old({ id, n, page }: { id: string; n: number; page: Page }) {
  const q = useRevision(id, n);
  if (!q.data) return <Skeleton className="mt-3 h-32" />;
  return <Compare className="mt-3" before={q.data.design} after={page.design!} names={[`R${n}`, `R${page.revisions[0].revision}`]} />;
}
