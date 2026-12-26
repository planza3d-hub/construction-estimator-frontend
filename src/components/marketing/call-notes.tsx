"use client";
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Play } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { marketing } from "@/lib/marketing/api";
import { mk, useAct } from "@/lib/marketing/hooks";
import type { Call, Outcome } from "@/lib/marketing/types";
import { CALL, OUTCOME, duration } from "@/lib/marketing/words";
import { formatDateTime } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

export function CallBadge({ call }: { call: Pick<Call, "status" | "outcome"> }) {
  const b = call.outcome ? OUTCOME[call.outcome] : CALL[call.status];
  return <Badge variant={b.variant} dot>{b.label}</Badge>;
}

/** What was said in one call, its result and the recording. */
export function CallNotes({ id, editable }: { id: string; editable: boolean }) {
  const q = useQuery({
    queryKey: mk.call(id),
    queryFn: () => marketing.call(id),
    // the notes come a little after the talk
    refetchInterval: (s) => (s.state.data?.status === "connected" && !s.state.data.summary ? 5_000 : false),
  });
  const [sound, setSound] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  React.useEffect(() => () => void (sound && URL.revokeObjectURL(sound)), [sound]);
  const result = useAct((o: Outcome) => marketing.callResult(id, o, ""), { done: "Result saved" });
  const c = q.data;
  if (q.isError) return <p className="text-[13px] text-danger">{errorMessage(q.error)}</p>;
  if (!c) return <Skeleton className="h-28" />;
  const play = async () => {
    setLoading(true);
    try {
      setSound(URL.createObjectURL(await marketing.recording(id)));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="space-y-4 text-[13px]">
      <p className="text-xs text-muted-foreground">
        {formatDateTime(c.started_at ?? c.due_at)}{c.seconds ? ` · ${duration(c.seconds)} min` : ""}{c.try_no > 1 ? ` · try ${c.try_no}` : ""}
      </p>
      {c.summary && <p className="text-sm">{c.summary}</p>}
      {c.reason && c.status !== "connected" && <p className="text-muted-foreground">{c.reason}</p>}
      {!!c.details.to_do?.length && (
        <div>
          <p className="font-medium">For us to do</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">{c.details.to_do.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      )}
      {!!c.details.concerns?.length && (
        <div>
          <p className="font-medium">What worries them</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">{c.details.concerns.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      )}
      {c.status === "connected" && editable && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground">Result</span>
          <Select
            aria-label="Result of the call"
            className="h-8 w-48"
            value={c.outcome}
            placeholder="Choose the result"
            disabled={result.isPending}
            onChange={(v) => v && result.mutate(v as Outcome)}
            options={Object.entries(OUTCOME).map(([value, o]) => ({ value, label: o.label }))}
          />
          {c.interaction_id && !sound && <Button size="sm" variant="outline" loading={loading} onClick={play}>{!loading && <Play />} Listen</Button>}
        </div>
      )}
      {sound && <audio controls autoPlay src={sound} className="w-full" />}
      {!!c.transcript?.length && (
        <div className="space-y-2 rounded-xl bg-muted/50 p-3">
          {c.transcript.map((t, i) => (
            <div key={i} className={t.who === "customer" ? "flex justify-end" : "flex"}>
              <p className={`max-w-[85%] rounded-xl px-3 py-2 ${t.who === "customer" ? "bg-primary-soft text-primary-soft-foreground" : "border bg-card"}`}>
                <span className="sr-only">{t.who === "customer" ? "Customer: " : "Assistant: "}</span>{t.text}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
