"use client";
import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import { Check, CheckCheck, Clock3, FileText, Send, Sparkles, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { marketing } from "@/lib/marketing/api";
import { useAct, useConnections, useOverview } from "@/lib/marketing/hooks";
import type { LeadDetail, Message } from "@/lib/marketing/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { TextDialog } from "./lead-actions";

function Tick({ m }: { m: Message }) {
  const [Icon, label] =
    m.status === "failed" ? [TriangleAlert, "Not sent"] : m.status === "read" ? [CheckCheck, "Read"] : m.status === "delivered" ? [CheckCheck, "Delivered"] : m.status === "sent" ? [Check, "Sent"] : [Clock3, "Waiting"];
  return <span className="inline-flex items-center gap-1"><Icon className={cn("size-3.5", m.status === "read" && "text-info", m.status === "failed" && "text-danger")} />{label}</span>;
}

/** The WhatsApp chat with one person, with the rules of WhatsApp built in. */
export function ChatThread({ lead, editable, className }: { lead: LeadDetail; editable: boolean; className?: string }) {
  const [text, setText] = React.useState("");
  const [templates, setTemplates] = React.useState(false);
  const connected = useConnections().data?.accounts.whatsapp?.status === "connected";
  const writer = useOverview(30).data?.writer;
  const end = React.useRef<HTMLDivElement>(null);
  const count = lead.messages.length;
  React.useEffect(() => {
    end.current?.parentElement?.scrollTo({ top: end.current.offsetTop });
  }, [count, lead.id]);
  const send = useAct(() => marketing.send(lead.id, { text }), { then: () => setText("") });
  const suggest = useMutation({ mutationFn: () => marketing.suggest(lead.id), onSuccess: (r) => setText(r.text), onError: (e) => toast.error(errorMessage(e)) });
  const free = connected && lead.window_open && !lead.sample && !lead.do_not_contact;

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="relative min-h-40 flex-1 space-y-2 overflow-y-auto bg-muted/40 p-4">
        {!count && <p className="py-8 text-center text-[13px] text-muted-foreground">No messages yet.</p>}
        {lead.messages.map((m) => (
          <div key={m.id} className={cn("flex", !m.incoming && "justify-end")}>
            <div className={cn("max-w-[85%] rounded-xl px-3 py-2 text-[13px]", m.incoming ? "border bg-card" : "bg-success-soft text-success-soft-foreground")}>
              <p className="whitespace-pre-wrap break-words">{m.text}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] opacity-75">
                {formatDateTime(m.created_at)}{!m.incoming && <Tick m={m} />}{m.actor && <span>{m.actor}</span>}
              </p>
              {m.error && <p className="mt-1 text-xs text-danger-soft-foreground">{m.error}</p>}
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      {editable && (
        <div className="space-y-2 border-t p-3">
          {free ? (
            <form
              className="flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (text.trim()) send.mutate(undefined);
              }}
            >
              <Textarea
                aria-label="Message"
                placeholder="Write an answer…"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (text.trim() && !send.isPending) send.mutate(undefined);
                  }
                }}
                className="max-h-40 min-h-10 [field-sizing:content]"
              />
              <Button type="submit" size="icon" aria-label="Send" loading={send.isPending} disabled={!text.trim()}>{!send.isPending && <Send />}</Button>
            </form>
          ) : (
            <p className="text-xs text-muted-foreground">
              {lead.do_not_contact ? "This person asked not to be contacted." : lead.sample ? "Example person: nothing is sent." : !connected ? "WhatsApp of the company is not connected. A ready text opens in your own WhatsApp." : "The customer has not written in the last 24 hours, so WhatsApp allows only templates now."}
            </p>
          )}
          {!lead.do_not_contact && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setTemplates(true)}><FileText /> Choose a template</Button>
              {free && writer && count > 0 && <Button size="sm" variant="ghost" loading={suggest.isPending} onClick={() => suggest.mutate()}>{!suggest.isPending && <Sparkles />} Suggest an answer</Button>}
            </div>
          )}
        </div>
      )}
      <TextDialog lead={lead} open={templates} onOpenChange={setTemplates} />
    </div>
  );
}
