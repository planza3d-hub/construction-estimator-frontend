"use client";
import * as React from "react";
import Link from "next/link";
import { ChevronDown, Megaphone, Pause, Play, Plug } from "lucide-react";
import { may, useAuth } from "@/lib/auth";
import { formatCompactNumber, formatIndian, formatRelative } from "@/lib/format";
import { marketing } from "@/lib/marketing/api";
import { useAct, useCampaigns, useOverview } from "@/lib/marketing/hooks";
import type { Campaign, Source } from "@/lib/marketing/types";
import { SOURCE, money } from "@/lib/marketing/words";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Segmented } from "@/components/ui/segmented";
import { TableSkeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Table, TableContainer, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { SourceName } from "./bits";
import { PERIODS } from "./overview";

const add = (c: Campaign, k: "spend" | "impressions" | "clicks" | "views" | "leads") => c.split.reduce((n, s) => n + s[k], 0);
const per = (a: number, b: number) => (a > 0 && b > 0 ? a / b : null);

function Trend({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  return (
    <span className="flex h-6 w-24 items-end gap-0.5" role="img" aria-label={`Leads in the last 14 days: ${values.join(", ")}`} title={`Last 14 days: ${values.join(", ")}`}>
      {values.map((v, i) => (
        <span key={i} className={cn("flex-1 rounded-t-[2px]", v ? "bg-[var(--series-1)]" : "bg-[var(--chart-grid)]")} style={{ height: v ? `${Math.max(18, (v / max) * 100)}%` : 2 }} />
      ))}
    </span>
  );
}

export function AdsPage() {
  const { user } = useAuth();
  const [days, setDays] = React.useState<"7" | "30" | "90">("30");
  const [platform, setPlatform] = React.useState<Source | "all">("all");
  const [open, setOpen] = React.useState<string | null>(null);
  const [asking, setAsking] = React.useState<Campaign | null>(null);
  const q = useCampaigns(Number(days));
  const cur = useOverview(30).data?.now.currency;
  const change = useAct((c: Campaign) => marketing.switchCampaign(c.id, !c.active), {
    done: (_, c) => (c.active ? "Campaign paused" : "Campaign is running again"),
    then: () => setAsking(null),
  });
  const all = q.data ?? [];
  const platforms = [...new Set(all.flatMap((c) => c.platforms))];
  // with one platform chosen, only its share of each campaign counts
  const rows = all
    .filter((c) => platform === "all" || c.platforms.includes(platform))
    .map((c) => (platform === "all" ? c : { ...c, split: c.split.filter((s) => s.platform === platform) }));
  const synced = all.map((c) => c.synced_at).sort().at(-1);

  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>;
  if (q.data && !all.length)
    return (
      <Card>
        <EmptyState
          icon={<Megaphone />}
          title="No ads to show yet"
          description="Connect Facebook and Instagram, or Google and YouTube. Your running campaigns, their cost and their leads then appear here."
          action={<Button asChild><Link href="/marketing/setup"><Plug /> Connect an ad account</Link></Button>}
        />
      </Card>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented aria-label="Period" value={days} onChange={setDays} options={PERIODS} />
        {platforms.length > 1 && (
          <Segmented
            aria-label="Platform"
            value={platform}
            onChange={setPlatform}
            className="max-w-full overflow-x-auto [scrollbar-width:none] [&_button]:shrink-0 [&_button]:whitespace-nowrap"
            options={[{ value: "all" as const, label: "All" }, ...platforms.map((p) => ({ value: p, label: SOURCE[p] }))]}
          />
        )}
        {synced && <span className="ml-auto text-xs text-muted-foreground">Updated {formatRelative(synced)}</span>}
      </div>
      <Card className="overflow-hidden">
        {q.isPending ? (
          <TableSkeleton rows={5} cols={7} />
        ) : (
          <TableContainer>
            <Table>
              <THead>
                <tr>
                  <TH>Campaign</TH><TH numeric>Spent</TH><TH numeric>Shown</TH><TH numeric>Clicks</TH><TH numeric>Leads</TH>
                  <TH numeric>Cost per lead</TH><TH numeric>Good leads</TH><TH numeric>Won</TH><TH>14 days</TH><TH />
                </tr>
              </THead>
              <TBody>
                {rows.map((c) => {
                  const [spend, shown, clicks, leads] = [add(c, "spend"), add(c, "impressions"), add(c, "clicks"), add(c, "leads")];
                  const cost = per(spend, leads);
                  const on = open === c.id;
                  return (
                    <React.Fragment key={c.id}>
                      <TR>
                        <TD className="min-w-56">
                          <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : c.id)} className="flex items-start gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                            <ChevronDown className={cn("mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform", !on && "-rotate-90")} />
                            <span>
                              <span className="font-medium">{c.name}</span>
                              <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                <Badge variant={c.active ? "success" : "neutral"} dot>{c.active ? "Running" : "Paused"}</Badge>
                                {c.platforms.map((p) => <SourceName key={p} source={p} />)}
                              </span>
                            </span>
                          </button>
                        </TD>
                        <TD numeric>{money(spend, cur)}</TD>
                        <TD numeric>{formatCompactNumber(shown)}</TD>
                        <TD numeric>{clicks < 1e5 ? formatIndian(clicks, 0) : formatCompactNumber(clicks)}{shown > 0 && <span className="block text-xs text-muted-foreground">{((clicks / shown) * 100).toFixed(1)}%</span>}</TD>
                        <TD numeric>{leads}</TD>
                        <TD numeric>{cost === null ? "—" : money(cost, cur)}</TD>
                        <TD numeric>{c.good}{c.filed > 0 && <span className="block whitespace-nowrap text-xs text-muted-foreground">of {c.filed} listed</span>}</TD>
                        <TD numeric>{c.won || "—"}</TD>
                        <TD><Trend values={c.trend} /></TD>
                        <TD>
                          {may(user, "marketing") && (
                            <Button variant="ghost" size="xs" onClick={() => setAsking(c)}>
                              {c.active ? <><Pause /> Pause</> : <><Play /> Start</>}
                            </Button>
                          )}
                        </TD>
                      </TR>
                      {on && (
                        <tr>
                          <td colSpan={10} className="border-b bg-muted/40 px-4 py-4">
                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                              {c.split.map((s) => (
                                <div key={s.platform} className="rounded-lg border bg-card p-4 text-[13px]">
                                  <SourceName source={s.platform} className="font-medium" />
                                  <dl className="mt-2 grid grid-cols-2 gap-y-1 text-muted-foreground">
                                    <dt>Spent</dt><dd className="tabular text-right text-foreground">{money(s.spend, cur)}</dd>
                                    <dt>Shown</dt><dd className="tabular text-right text-foreground">{formatCompactNumber(s.impressions)}</dd>
                                    <dt>Clicks</dt><dd className="tabular text-right text-foreground">{formatCompactNumber(s.clicks)}</dd>
                                    {s.views > 0 && <><dt>Video views</dt><dd className="tabular text-right text-foreground">{formatCompactNumber(s.views)}</dd></>}
                                    <dt>Leads</dt><dd className="tabular text-right text-foreground">{s.leads}</dd>
                                    <dt>Cost per lead</dt><dd className="tabular text-right text-foreground">{s.leads ? money(s.spend / s.leads, cur) : "—"}</dd>
                                  </dl>
                                </div>
                              ))}
                              {!c.split.length && <p className="text-[13px] text-muted-foreground">This campaign did not run in this period.</p>}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </TBody>
            </Table>
          </TableContainer>
        )}
      </Card>
      <p className="text-xs text-muted-foreground">
        &quot;Leads&quot; is what the ad platform counts. &quot;Good leads&quot; are the people of this campaign in your own list who became interested, visited, got a quotation or ordered.
      </p>
      <ConfirmDialog
        open={!!asking}
        onOpenChange={(o) => !o && setAsking(null)}
        title={asking?.active ? `Pause "${asking.name}"?` : `Start "${asking?.name}" again?`}
        description={asking?.active ? "This changes your real ad account: the campaign stops showing and stops spending money until you start it again." : "This changes your real ad account: the campaign starts showing and spends its budget again."}
        confirmLabel={asking?.active ? "Pause campaign" : "Start campaign"}
        loading={change.isPending}
        onConfirm={() => asking && change.mutate(asking)}
      />
    </div>
  );
}
