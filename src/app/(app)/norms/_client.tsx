"use client";
import * as React from "react";
import { BookOpenText, Search } from "lucide-react";
import type { JsonValue } from "@/lib/types";
import { useNorms } from "@/hooks/queries";
import { PageContainer } from "@/components/layout/page";
import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { JsonView, Primitive, keyLabel } from "@/components/norms/json-view";

function slug(k: string) {
  return `norms-${k.replace(/[^\w-]/g, "-")}`;
}

export default function NormsPage() {
  const norms = useNorms();
  const [query, setQuery] = React.useState("");

  const entries = Object.entries(norms.data ?? {});
  const meta = entries.filter(([, v]) => v === null || typeof v !== "object");
  const sections = entries.filter(([, v]) => v !== null && typeof v === "object");
  const q = query.trim().toLowerCase();
  const shown = q
    ? sections.filter(([k, v]) => k.toLowerCase().includes(q) || JSON.stringify(v).toLowerCase().includes(q))
    : sections;

  return (
    <PageContainer>
      <PageHeader
        title="Norms book"
        description="The active coefficients, consumption norms and catalogue the estimator uses. Read-only."
        actions={
          meta.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {meta.filter(([k]) => k !== "notes").slice(0, 4).map(([k, v]) => (
                <Badge key={k} variant="outline" className="font-normal">
                  <span className="text-muted-foreground">{keyLabel(k)}:</span> <Primitive value={v as JsonValue} />
                </Badge>
              ))}
            </div>
          )
        }
      />
      {typeof norms.data?.notes === "string" && (
        <p className="max-w-4xl text-sm text-muted-foreground">{norms.data.notes}</p>
      )}
      {norms.isPending ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[220px_1fr]">
          <Skeleton className="hidden h-80 rounded-xl lg:block" />
          <div className="space-y-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-48 rounded-xl" />
            ))}
          </div>
        </div>
      ) : norms.isError ? (
        <Card>
          <ErrorState error={norms.error} onRetry={() => norms.refetch()} />
        </Card>
      ) : sections.length === 0 ? (
        <Card>
          <EmptyState icon={<BookOpenText />} title="No norms published" description="The backend returned an empty norms book." />
        </Card>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
          <aside className="lg:sticky lg:top-20 lg:self-start">
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter sections…" className="pl-9" aria-label="Filter sections" />
            </div>
            <nav aria-label="Sections" className="flex gap-1 overflow-x-auto lg:flex-col">
              {shown.map(([k]) => (
                <a
                  key={k}
                  href={`#${slug(k)}`}
                  className="shrink-0 truncate rounded-md px-2.5 py-1.5 text-[13px] text-muted-foreground transition hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {keyLabel(k)}
                </a>
              ))}
            </nav>
          </aside>
          <div className="min-w-0 space-y-6">
            {shown.length === 0 ? (
              <Card>
                <EmptyState compact icon={<Search />} title="No sections match" />
              </Card>
            ) : (
              shown.map(([k, v]) => (
                <Card key={k} id={slug(k)} className="scroll-mt-20">
                  <CardHeader>
                    <CardTitle className="text-base">{keyLabel(k)}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <JsonView value={v as JsonValue} />
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      )}
    </PageContainer>
  );
}
