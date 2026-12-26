"use client";
import * as React from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { Copy, ExternalLink, MessageCircle, Send } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { marketing } from "@/lib/marketing/api";
import { useAct, useConnections, useTemplates } from "@/lib/marketing/hooks";
import type { Channel, Left } from "@/lib/marketing/types";
import { MOMENTS, PURPOSES, fromLocalInput, languageName, whatsappLink } from "@/lib/marketing/words";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { copy } from "./bits";

export const leftOut = (l: Left[]) => l.map((x) => `${x.count} left out: ${x.why}`).join("\n");

/** Asks for the reason and the time, then puts the calls in the queue. */
export function CallDialog({ leads, open, onOpenChange, title }: { leads: string[]; open: boolean; onOpenChange: (o: boolean) => void; title: string }) {
  const [purpose, setPurpose] = React.useState("enquiry");
  const [when, setWhen] = React.useState<"now" | "later">("now");
  const [at, setAt] = React.useState("");
  const ready = useConnections().data?.accounts.sarvam?.status === "connected";
  const call = useAct(() => marketing.startCalls(leads, purpose, when === "later" ? (fromLocalInput(at) ?? undefined) : undefined), {
    done: (r) => {
      const wait = new Date(r.at).getTime() - Date.now() > 120_000;
      const time = new Date(r.at).toLocaleString("en-IN", { weekday: "short", hour: "numeric", minute: "2-digit" });
      return `${r.queued} call${r.queued === 1 ? "" : "s"} ${wait ? `planned for ${time}` : "will start in a moment"}`;
    },
    then: (r) => {
      if (r.skipped.length) toast.info(leftOut(r.skipped));
      onOpenChange(false);
    },
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>The assistant calls within your calling hours, says that it is an automated assistant, and writes down what was said.</DialogDescription>
        </DialogHeader>
        {!ready ? (
          <>
            <p className="rounded-lg border bg-muted/50 p-4 text-[13px]">The calling assistant is not connected yet. It needs an account at Sarvam AI, which talks in Hindi, English and ten more Indian languages.</p>
            <DialogFooter><Button asChild><Link href="/marketing/setup">Connect it</Link></Button></DialogFooter>
          </>
        ) : (
          <>
            <Field label="Reason for the call" htmlFor="cd-p"><Select id="cd-p" value={purpose} onChange={(v) => setPurpose(v ?? "enquiry")} options={PURPOSES} /></Field>
            <Field label="When">
              <div className="flex flex-wrap items-center gap-3">
                <Segmented aria-label="When" value={when} onChange={setWhen} options={[{ value: "now", label: "As soon as possible" }, { value: "later", label: "At a set time" }]} />
                {when === "later" && <Input type="datetime-local" aria-label="Time of the call" value={at} onChange={(e) => setAt(e.target.value)} className="w-52" />}
              </div>
            </Field>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button loading={call.isPending} disabled={when === "later" && !at} onClick={() => call.mutate(undefined)}>
                {leads.length === 1 ? "Call" : `Call ${leads.length} people`}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Any ready text with this person's details, to send or to take along. */
export function TextDialog({ lead, channel = "whatsapp", open, onOpenChange, onSent }: {
  lead: { id: string; phone: string | null; email?: string | null; sample?: boolean };
  channel?: Extract<Channel, "whatsapp" | "email" | "sms">;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSent?: () => void;
}) {
  const list = useTemplates().data?.templates.filter((t) => t.channel === channel) ?? [];
  const connected = useConnections().data?.accounts.whatsapp?.status === "connected";
  const langs = [...new Set(list.map((t) => t.language))];
  const [lang, setLang] = React.useState("en");
  const [picked, setPicked] = React.useState<string | null>(null);
  const [extra, setExtra] = React.useState("");
  const [edited, setEdited] = React.useState<string | null>(null);
  const t = list.find((x) => x.id === picked);
  const filled = useMutation({ mutationFn: (a: { id: string; extra: string }) => marketing.fill(lead.id, a.id, a.extra), onError: (e) => toast.error(errorMessage(e)) });
  const send = useAct(() => marketing.send(lead.id, { template: picked!, extra }), {
    done: "The message is on its way",
    then: () => {
      onOpenChange(false);
      onSent?.();
    },
  });
  const pick = (id: string, more = extra) => {
    setPicked(id);
    setEdited(null);
    filled.mutate({ id, extra: more });
  };
  const text = edited ?? filled.data?.text ?? "";
  const missing = filled.data?.missing.filter((f) => f !== "offer") ?? [];
  const usesOffer = !!t && /\{\{\s*offer\s*\}\}/.test(t.body);
  const noted = () => void marketing.note(lead.id, `Sent from own ${channel === "email" ? "mail program" : "phone"}: ${t?.title ?? "message"}`, "message").then(onSent, () => {});

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{channel === "email" ? "Write an email" : channel === "sms" ? "Write an SMS" : "Send a WhatsApp message"}</DialogTitle>
          <DialogDescription>Choose a text. Name, city and the rest are filled in for you.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 md:grid-cols-[260px_1fr]">
          <div className="min-w-0 space-y-3">
            {langs.length > 1 && (
              <Segmented aria-label="Language" size="xs" value={lang} onChange={setLang} className="flex-wrap" options={langs.map((l) => ({ value: l, label: languageName(l) }))} />
            )}
            <div className="max-h-44 space-y-0.5 overflow-y-auto [scrollbar-width:thin] md:max-h-80" role="listbox" aria-label="Texts">
              {list.filter((x) => langs.length < 2 || x.language === lang).map((x) => (
                <button
                  key={x.id}
                  type="button"
                  role="option"
                  aria-selected={picked === x.id}
                  onClick={() => pick(x.id)}
                  className="block w-full rounded-lg px-3 py-2 text-left text-[13px] transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-selected:bg-primary-soft aria-selected:text-primary-soft-foreground"
                >
                  <span className="block font-medium">{x.title}</span>
                  <span className="text-xs opacity-75">{MOMENTS[x.moment] ?? x.moment}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="min-w-0 space-y-3">
            {!t ? (
              <p className="flex h-full min-h-32 items-center justify-center rounded-xl border border-dashed p-6 text-center text-[13px] text-muted-foreground">Choose a text on the left to see it with this person&apos;s details.</p>
            ) : (
              <>
                {usesOffer && (
                  <Field label={t.moment === "progress" ? "What is new" : "Your offer"} htmlFor="td-x">
                    <Input id="td-x" value={extra} onChange={(e) => setExtra(e.target.value)} onBlur={() => pick(t.id, extra)} placeholder={t.moment === "progress" ? "e.g. the first floor slab is finished" : "e.g. free 3D design this month"} />
                  </Field>
                )}
                {filled.data?.subject && <p className="text-[13px]"><span className="text-muted-foreground">Subject:</span> {filled.data.subject}</p>}
                <Textarea aria-label="Text" value={text} onChange={(e) => setEdited(e.target.value)} className="min-h-52" />
                {missing.length > 0 && <p className="text-xs text-warning-soft-foreground">Still missing: {missing.map((f) => f.replace(/_/g, " ")).join(", ")}. Fill it in here, on the lead or under Set up.</p>}
                <div className="flex flex-wrap items-center gap-2">
                  {channel === "whatsapp" && lead.phone && !lead.sample && (
                    <Button variant={connected && t.status === "APPROVED" ? "outline" : "default"} asChild>
                      <a href={whatsappLink(lead.phone, text)} target="_blank" rel="noreferrer" onClick={noted}><ExternalLink /> Open in WhatsApp</a>
                    </Button>
                  )}
                  {channel === "whatsapp" && connected && t.status === "APPROVED" && (
                    <Button loading={send.isPending} disabled={edited !== null || missing.length > 0 || (usesOffer && !extra.trim())} onClick={() => send.mutate(undefined)}><Send /> Send from the company number</Button>
                  )}
                  {channel === "email" && lead.email && (
                    <Button asChild><a href={`mailto:${lead.email}?subject=${encodeURIComponent(filled.data?.subject ?? "")}&body=${encodeURIComponent(text)}`} onClick={noted}><ExternalLink /> Open in your mail program</a></Button>
                  )}
                  {channel === "sms" && lead.phone && !lead.sample && <Button asChild><a href={`sms:${lead.phone}?body=${encodeURIComponent(text)}`} onClick={noted}><MessageCircle /> Open in messages</a></Button>}
                  <Button variant="ghost" onClick={() => copy(text, "Text copied")}><Copy /> Copy</Button>
                </div>
                {channel === "whatsapp" && (
                  <p className="text-xs text-muted-foreground">
                    {edited !== null && connected && t.status === "APPROVED" ? "WhatsApp accepts approved templates only word for word, so a changed text can be sent from your own WhatsApp." : t.status !== "APPROVED" && connected ? <>This template is not approved by WhatsApp yet. <Badge>Own WhatsApp works</Badge></> : "\"Open in WhatsApp\" uses the WhatsApp on this computer or phone. You press send there yourself."}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
