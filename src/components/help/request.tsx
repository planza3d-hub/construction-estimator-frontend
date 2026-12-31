"use client";
// The person's own request: how far it is, the conversation, and the stars.
import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { PageContainer } from "@/components/layout/page";
import { useChange, useTalk } from "@/hooks/help";
import { formatDate } from "@/lib/format";
import { help } from "@/lib/help/api";
import type { State, Talk, Where } from "@/lib/help/types";
import { kindOf } from "@/lib/help/words";
import { cn } from "@/lib/utils";
import { Messages, Reply, Stars } from "./talk";

const WAY: { name: string; at: State[]; text: string }[] = [
  { name: "Received", at: ["new"], text: "We read it soon." },
  { name: "In progress", at: ["working"], text: "Somebody is on it." },
  { name: "Answered", at: ["waiting"], text: "Read the answer below." },
  { name: "Solved", at: ["solved"], text: "Done. Write again if it comes back." },
];

function Way({ state }: { state: State }) {
  const now = WAY.findIndex((w) => w.at.includes(state));
  return (
    <div>
      <ol className="grid grid-cols-4 gap-1.5" aria-label="How far it is">
        {WAY.map((w, i) => (
          <li key={w.name} aria-current={i === now ? "step" : undefined}>
            <span className="block h-1.5 overflow-hidden rounded-full bg-muted">{i <= now && <span className={cn("grow-in block h-full origin-left rounded-full", state === "solved" ? "bg-success" : "bg-brand")} style={{ animationDelay: `${i * 90}ms` }} />}</span>
            <span className={cn("mt-2 block text-xs sm:text-[13px]", i === now ? "font-semibold" : "text-muted-foreground")}>{w.name}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-sm text-muted-foreground">{WAY[now].text}</p>
    </div>
  );
}

export function RequestView({ where, talk }: { where: Where; talk: Talk }) {
  const settle = useChange(() => help.solved(where));
  const kind = kindOf(talk.kind);
  return (
    <div className="space-y-8">
      <header className="space-y-6">
        <div>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground"><kind.icon className="size-4" /> {kind.name} #{talk.number}, {formatDate(talk.created_at)}{talk.area && `, ${talk.area}`}</p>
          <h1 className="mt-2 text-balance text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">{talk.title}</h1>
        </div>
        <Way state={talk.state} />
      </header>
      <Messages talk={talk} where={where} />
      {talk.state === "solved" && <Stars where={where} talk={talk} />}
      <Reply where={where} solved={talk.state === "solved"} />
      {talk.state === "waiting" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-success-soft px-5 py-4 text-success-soft-foreground">
          <p className="text-sm font-medium">Did the answer settle it?</p>
          <Button variant="outline" size="sm" className="text-foreground" loading={settle.isPending} onClick={() => settle.mutate(undefined)}><Check /> Yes, it’s solved</Button>
        </div>
      )}
    </div>
  );
}

export function Loading() {
  return <div className="space-y-6" aria-busy><Skeleton className="h-8 w-2/3" /><Skeleton className="h-10 w-full" /><Skeleton className="h-24 w-3/4 rounded-2xl" /><Skeleton className="ml-auto h-16 w-1/2 rounded-2xl" /></div>;
}

export function RequestPage() {
  const { id } = useParams<{ id: string }>();
  const where = React.useMemo(() => ({ id }), [id]);
  const q = useTalk(where);
  return (
    <PageContainer className="max-w-3xl">
      <Button asChild variant="ghost" size="sm" className="-ml-3 text-muted-foreground"><Link href="/help"><ArrowLeft /> Help center</Link></Button>
      {q.data ? <RequestView where={where} talk={q.data} /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} title="This request could not be opened" /> : <Loading />}
    </PageContainer>
  );
}
