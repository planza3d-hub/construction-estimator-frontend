"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, MessageCircle, Plug, Search, Users } from "lucide-react";
import { may, useAuth } from "@/lib/auth";
import { formatDateTime, formatRelative } from "@/lib/format";
import { marketing } from "@/lib/marketing/api";
import { useAct, useBroadcasts, useChats, useConnections, useLead } from "@/lib/marketing/hooks";
import { phoneText, stageLabel } from "@/lib/marketing/words";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Table, TableContainer, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { ChatThread } from "./chat";

export function WhatsappPage() {
  const [view, setView] = React.useState<"chats" | "many">("chats");
  const c = useConnections().data;
  const on = c?.accounts.whatsapp?.status === "connected";
  return (
    <div className="space-y-4">
      <Segmented aria-label="View" value={view} onChange={setView} options={[{ value: "chats", label: "Chats" }, { value: "many", label: "Messages to many" }]} />
      {c && !on && (
        <Callout action={<Button size="sm" variant="outline" asChild><Link href="/marketing/setup"><Plug /> Connect</Link></Button>}>
          The WhatsApp number of your company is not connected. You can still open every ready text in your own WhatsApp from a lead.
        </Callout>
      )}
      {on && !c?.public && <Callout tone="warning">Answers of customers cannot arrive yet: this server has no public internet address. Sending works.</Callout>}
      {view === "chats" ? <Chats /> : <Many />}
    </div>
  );
}

function Chats() {
  const router = useRouter();
  const path = usePathname();
  const open = useSearchParams().get("chat");
  const edit = may(useAuth().user, "marketing");
  const q = useChats();
  const [text, setText] = React.useState("");
  const [only, setOnly] = React.useState<"all" | "unread">("all");
  const seen = useAct((id: string) => marketing.read(id));
  const all = q.data ?? [];
  const digits = text.replace(/\D/g, "");
  const rows = all.filter((c) => (only === "all" || c.unread > 0 || c.id === open) && (c.name.toLowerCase().includes(text.toLowerCase()) || (digits.length > 3 && !!c.phone?.includes(digits))));
  const unread = all.find((c) => c.id === open)?.unread ?? 0;
  // an open chat is read, also when a new message comes in
  const { mutate } = seen;
  React.useEffect(() => {
    if (open && unread > 0 && edit) mutate(open);
  }, [open, unread, edit, mutate]);
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>;
  if (q.data && !all.length)
    return (
      <Card>
        <EmptyState icon={<MessageCircle />} title="No chats yet" description="Open a lead and press WhatsApp to write the first message. Answers of customers appear here." action={<Button asChild variant="outline"><Link href="/marketing/leads">Open leads</Link></Button>} />
      </Card>
    );
  return (
    <Card className="grid h-[calc(100dvh-17rem)] min-h-[28rem] grid-cols-[minmax(0,1fr)] overflow-hidden md:grid-cols-[300px_minmax(0,1fr)]">
      <div className={cn("flex min-h-0 flex-col border-r", open && "max-md:hidden")}>
        <div className="space-y-2 border-b p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Search chats" placeholder="Name or phone" value={text} onChange={(e) => setText(e.target.value)} className="pl-9" />
          </div>
          <Segmented aria-label="Which chats" size="xs" value={only} onChange={setOnly} options={[{ value: "all", label: "All" }, { value: "unread", label: "Unread" }]} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
          {q.isPending && <div className="space-y-3 p-3">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12" />)}</div>}
          {rows.map((c) => (
            <button key={c.id} type="button" aria-current={c.id === open} onClick={() => router.push(`${path}?chat=${c.id}`, { scroll: false })} className="block w-full border-b px-4 py-3 text-left text-[13px] transition hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-[current=true]:bg-accent">
              <span className="flex items-baseline justify-between gap-2">
                <span className={cn("truncate font-medium", c.unread > 0 && "font-semibold")}>{c.name}</span>
                <span className="shrink-0 text-[11px] text-muted-foreground">{formatRelative(c.at)}</span>
              </span>
              <span className="mt-0.5 flex items-center justify-between gap-2">
                <span className={cn("truncate text-muted-foreground", c.unread > 0 && "text-foreground")}>{!c.incoming && "You: "}{c.text}</span>
                {c.unread > 0 && <span className="tabular shrink-0 rounded-full bg-success px-1.5 text-[11px] leading-4 text-white">{c.unread}</span>}
              </span>
            </button>
          ))}
          {q.data && !rows.length && <p className="p-6 text-center text-[13px] text-muted-foreground">No chat found</p>}
        </div>
      </div>
      {open ? <Thread key={open} id={open} edit={edit} onBack={() => router.push(path, { scroll: false })} /> : <EmptyState className="max-md:hidden" icon={<MessageCircle />} title="Choose a chat" />}
    </Card>
  );
}

function Thread({ id, edit, onBack }: { id: string; edit: boolean; onBack: () => void }) {
  const q = useLead(id);
  const l = q.data;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!l) return <Skeleton className="m-4" />;
  return (
    <div className="flex min-h-0 min-w-0 flex-col">
      <div className="flex items-center gap-3 border-b px-4 py-2.5">
        <Button size="icon-sm" variant="ghost" className="md:hidden" aria-label="All chats" onClick={onBack}><ArrowLeft /></Button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{l.name}</p>
          <p className="truncate text-xs text-muted-foreground"><span className="tabular">{phoneText(l.phone)}</span> · {stageLabel(l.stage)}</p>
        </div>
        <Button size="sm" variant="outline" asChild><Link href={`/marketing/leads?lead=${id}`}>Open the lead</Link></Button>
      </div>
      <ChatThread lead={l} editable={edit} className="flex-1" />
    </div>
  );
}

function Many() {
  const q = useBroadcasts();
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>;
  const of = (n: number, all: number) => (all ? `${n} (${Math.round((n / all) * 100)}%)` : "—");
  return (
    <Card className="overflow-hidden">
      {q.isPending ? (
        <TableSkeleton rows={4} cols={6} />
      ) : !q.data.length ? (
        <EmptyState icon={<Users />} title="Nothing sent to many people yet" description="Open Leads as a list, choose the people and press WhatsApp. You see here who received, read and answered it." action={<Button asChild variant="outline"><Link href="/marketing/leads">Open leads</Link></Button>} />
      ) : (
        <TableContainer>
          <Table>
            <THead><tr><TH>Message</TH><TH numeric>People</TH><TH numeric>Delivered</TH><TH numeric>Read</TH><TH numeric>Answered</TH><TH numeric>Not sent</TH></tr></THead>
            <TBody>
              {q.data.map((b) => (
                <TR key={b.id}>
                  <TD className="min-w-56"><span className="font-medium">{b.name}</span><span className="block text-xs text-muted-foreground">{formatDateTime(b.created_at)}{b.created_by && `, ${b.created_by}`}</span></TD>
                  <TD numeric>{b.total}{b.skipped > 0 && <span className="block text-xs text-muted-foreground">{b.skipped} left out</span>}</TD>
                  <TD numeric>{of(b.delivered, b.total)}</TD><TD numeric>{of(b.read, b.total)}</TD><TD numeric>{of(b.answered, b.total)}</TD>
                  <TD numeric>{b.failed ? <Badge variant="danger">{b.failed}</Badge> : "0"}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </TableContainer>
      )}
    </Card>
  );
}
