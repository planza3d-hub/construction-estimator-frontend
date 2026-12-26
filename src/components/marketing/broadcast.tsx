"use client";
import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { marketing } from "@/lib/marketing/api";
import { useAct, useConnections, useTemplates } from "@/lib/marketing/hooks";
import { languageName } from "@/lib/marketing/words";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { FieldText } from "./bits";

/** One approved template to many people, with a count of who is left out and why before anything is sent. */
export function BroadcastDialog({ leads, open, onOpenChange }: { leads: string[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const list = useTemplates().data?.templates.filter((t) => t.channel === "whatsapp" && t.status === "APPROVED") ?? [];
  const accounts = useConnections().data;
  const connected = accounts?.accounts.whatsapp?.status === "connected";
  const [template, setTemplate] = React.useState<string | null>(null);
  const [extra, setExtra] = React.useState("");
  const [name, setName] = React.useState("");
  const t = list.find((x) => x.id === template);
  const usesOffer = !!t && /\{\{\s*offer\s*\}\}/.test(t.body);
  const body = { name, template: template ?? "", extra, leads };
  const check = useQuery({
    queryKey: ["marketing", "dry-run", template, leads],
    queryFn: () => marketing.broadcast({ ...body, name: "check", dry_run: true }),
    enabled: open && !!template && connected,
  });
  const send = useAct(() => marketing.broadcast(body), {
    done: (r) => `${r.send} message${r.send === 1 ? "" : "s"} on the way`,
    then: (r) => {
      if (r.problem) toast.info(r.problem);
      onOpenChange(false);
    },
  });
  const n = check.data?.send ?? 0;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>WhatsApp to {leads.length} {leads.length === 1 ? "person" : "people"}</DialogTitle>
          <DialogDescription>Everybody gets the message with their own name and details. WhatsApp charges you for each one.</DialogDescription>
        </DialogHeader>
        {!accounts ? null : !connected ? (
          <>
            <p className="rounded-lg border bg-muted/50 p-4 text-[13px]">Messages to many people need the WhatsApp number of your company to be connected. Until then you can write to each person from their own page with your own WhatsApp.</p>
            <DialogFooter><Button asChild><Link href="/marketing/setup">Connect WhatsApp</Link></Button></DialogFooter>
          </>
        ) : !list.length ? (
          <>
            <p className="rounded-lg border bg-muted/50 p-4 text-[13px]">WhatsApp allows only approved templates for this, and none of yours is approved yet. Choose one and send it for approval first.</p>
            <DialogFooter><Button asChild><Link href="/marketing/templates">Open templates</Link></Button></DialogFooter>
          </>
        ) : (
          <>
            <Field label="Template" htmlFor="bc-t"><Select id="bc-t" value={template} onChange={(v) => { setTemplate(v); if (!name) setName(list.find((x) => x.id === v)?.title ?? ""); }} placeholder="Choose an approved template" options={list.map((x) => ({ value: x.id, label: `${x.title} (${languageName(x.language)})` }))} /></Field>
            {t && <div className="max-h-44 overflow-y-auto rounded-xl bg-success-soft p-4 text-[13px] text-success-soft-foreground"><FieldText text={t.body} /></div>}
            {usesOffer && <Field label="Your offer or news" htmlFor="bc-x"><Input id="bc-x" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="e.g. free 3D design this month" maxLength={300} /></Field>}
            <Field label="Name for the results" htmlFor="bc-n" hint="Only you see this"><Input id="bc-n" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></Field>
            {check.isError && <p className="text-[13px] text-danger">{errorMessage(check.error)}</p>}
            {check.data && check.data.skipped.length > 0 && (
              <div className="rounded-lg border p-3 text-[13px]">
                <p className="font-medium">Left out</p>
                <ul className="mt-1 space-y-1 text-muted-foreground">{check.data.skipped.map((s) => <li key={s.why}>{s.count}: {s.why}</li>)}</ul>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button loading={send.isPending} disabled={!check.data || !n || !name.trim() || (usesOffer && !extra.trim())} onClick={() => send.mutate(undefined)}><Send /> {check.data ? `Send to ${n}` : "Send"}</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
