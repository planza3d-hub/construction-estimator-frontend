"use client";
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, PackageSearch, Save, Search, Upload } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { qk } from "@/lib/query-keys";
import { may, useAuth } from "@/lib/auth";
import type { RateRow, RateSource, RateUpsert } from "@/lib/types";
import { downloadBlob, humanize } from "@/lib/utils";
import { optionList, useIntakeOptions, useLocations } from "@/hooks/queries";
import { PageContainer } from "@/components/layout/page";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Callout } from "@/components/ui/callout";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { TableSkeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { RatesGrid, type RateEdit } from "@/components/rates/rates-grid";
import { RateImportDialog } from "@/components/rates/rate-import-dialog";

const FALLBACK_SOURCES = [
  { value: "company_rates", label: "Company rates" },
  { value: "state_sor", label: "State SOR" },
  { value: "cpwd_dsr", label: "CPWD DSR" },
];

export default function RatesPage() {
  const { user } = useAuth();
  const editable = may(user, "rates");
  const qc = useQueryClient();
  const locations = useLocations();
  const options = useIntakeOptions();
  const [state, setState] = React.useState<string | null>(null);
  const [city, setCity] = React.useState<string | null>(null);
  const [source, setSource] = React.useState<string>("company_rates");
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState<string | null>(null);
  const [edits, setEdits] = React.useState<Record<string, RateEdit>>({});
  const [asOverride, setAsOverride] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);

  const rates = useQuery({
    queryKey: qk.rates.list(state, city, source),
    queryFn: () => api.rates.list({ state, city, source }),
  });

  const sources = optionList(options.data, "rate_source");
  const stateItems = (locations.data?.states ?? []).map((s) => ({
    value: s.code,
    label: s.name,
    hint: s.code,
    group: s.kind === "state" ? "States" : "Union territories",
  }));
  const cityItems = (locations.data?.states.find((s) => s.code === state)?.cities ?? []).map((c) => ({
    value: c.name,
    label: c.name,
    hint: c.district,
  }));

  const rows = React.useMemo(() => rates.data ?? [], [rates.data]);
  const categories = React.useMemo(
    () => [...new Set(rows.map((r) => r.category))].sort().map((c) => ({ value: c, label: humanize(c) })),
    [rows],
  );
  const visible = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!category || r.category === category) &&
        (!q || r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)),
    );
  }, [rows, query, category]);
  const sampleCount = rows.filter((r) => r.sample).length;
  const dirty = Object.keys(edits).length;
  const invalid = Object.values(edits).some((e) => !(Number(e.rate) > 0) || !e.effective_from);

  const save = useMutation({
    mutationFn: (body: RateUpsert[]) => api.rates.upsert(body),
    onSuccess: (saved) => {
      setEdits({});
      toast.success(`Saved ${saved.length} rate${saved.length === 1 ? "" : "s"}`);
      qc.invalidateQueries({ queryKey: qk.rates.all });
    },
    onError: (e) => toast.error("Couldn't save rates", { description: errorMessage(e) }),
  });

  const onEdit = (row: RateRow, patch: Partial<RateEdit>) =>
    setEdits((all) => {
      const cur = all[row.id] ?? { rate: row.rate, effective_from: row.effective_from.slice(0, 10) };
      const next = { ...cur, ...patch };
      if (next.rate === row.rate && next.effective_from === row.effective_from.slice(0, 10)) {
        const rest = { ...all };
        delete rest[row.id];
        return rest;
      }
      return { ...all, [row.id]: next };
    });

  const onSave = () => {
    const byId = new Map(rows.map((r) => [r.id, r]));
    const body: RateUpsert[] = Object.entries(edits).flatMap(([id, e]) => {
      const r = byId.get(id);
      if (!r) return [];
      const override = asOverride && !!state;
      return [
        {
          code: r.code,
          state_code: override ? state : r.state_code,
          city: override ? city : r.city,
          unit: r.unit,
          rate: Number(e.rate).toFixed(2),
          effective_from: e.effective_from,
          source: r.source as RateSource,
        },
      ];
    });
    save.mutate(body);
  };

  const onExport = async () => {
    setExporting(true);
    try {
      const blob = await api.rates.exportCsv({ state, city });
      downloadBlob(blob, `rates-${state ?? "national"}${city ? `-${city}` : ""}.csv`);
    } catch (e) {
      toast.error("Export failed", { description: errorMessage(e) });
    } finally {
      setExporting(false);
    }
  };

  const scopeLabel = city ? `${city}, ${state}` : state ? (locations.data?.states.find((s) => s.code === state)?.name ?? state) : null;

  return (
    <PageContainer>
      <PageHeader
        title="Rates"
        description="Material rates used for pricing. Lookup falls back city → state → national."
        actions={
          <>
            <Button variant="outline" onClick={onExport} loading={exporting}>
              <Download /> Export CSV
            </Button>
            {editable && (
              <Button variant="outline" onClick={() => setImportOpen(true)}>
                <Upload /> Import CSV
              </Button>
            )}
          </>
        }
      />

      {sampleCount > 0 && (
        <Callout tone="warning" title={`${sampleCount} sample rate${sampleCount === 1 ? "" : "s"} in use`}>
          Sample rates are placeholders shipped with the system. Replace them with your negotiated or SOR rates before
          issuing estimates to clients.
        </Callout>
      )}

      <Card className="overflow-hidden">
        <div className="grid gap-3 border-b p-4 md:grid-cols-2 xl:grid-cols-[200px_200px_180px_1fr_180px]">
          <Combobox
            items={stateItems}
            value={state}
            onChange={(v) => {
              setState(v);
              setCity(null);
              setEdits({});
            }}
            placeholder={locations.isPending ? "Loading states…" : "All India (national)"}
            searchPlaceholder="Search state or UT…"
          />
          <Combobox
            items={cityItems}
            value={city}
            onChange={(v) => {
              setCity(v);
              setEdits({});
            }}
            disabled={!state}
            placeholder={state ? "All cities" : "Pick a state first"}
            searchPlaceholder="Search city…"
          />
          <Select
            aria-label="Rate source"
            value={source}
            onChange={(v) => {
              setSource(v ?? "company_rates");
              setEdits({});
            }}
            options={sources.length ? sources : FALLBACK_SOURCES}
          />
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search material, labour trade or code…" className="pl-9" aria-label="Search rates" />
          </div>
          <Select aria-label="Category" value={category} onChange={setCategory} options={categories} allowNone noneLabel="All categories" />
        </div>
        {(state || city) && (
          <div className="flex items-center gap-2 border-b px-4 py-2 text-xs text-muted-foreground">
            Showing rates effective today for <span className="font-medium text-foreground">{scopeLabel}</span>
            {(state || city) && (
              <button
                type="button"
                className="ml-1 text-primary hover:underline"
                onClick={() => {
                  setState(null);
                  setCity(null);
                  setEdits({});
                }}
              >
                Reset to national
              </button>
            )}
          </div>
        )}
        {rates.isPending ? (
          <TableSkeleton rows={10} cols={7} />
        ) : rates.isError ? (
          <ErrorState error={rates.error} onRetry={() => rates.refetch()} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<PackageSearch />}
            title={rows.length ? "No rates match" : "No rates for this selection"}
            description={rows.length ? "Try a different search or category." : "Import a CSV to add rates for this location and source."}
            action={
              !rows.length &&
              editable && (
                <Button onClick={() => setImportOpen(true)}>
                  <Upload /> Import CSV
                </Button>
              )
            }
          />
        ) : (
          <RatesGrid
            rows={visible}
            edits={edits}
            readOnly={!editable}
            onEdit={onEdit}
            onReset={(r) =>
              setEdits((all) => {
                const rest = { ...all };
                delete rest[r.id];
                return rest;
              })
            }
          />
        )}
      </Card>

      {dirty > 0 && (
        <div className="sticky bottom-4 z-20 mx-auto flex w-fit max-w-full flex-wrap items-center gap-4 rounded-2xl border bg-popover px-4 py-3 shadow-xl animate-in">
          <span className="text-sm">
            <span className="font-semibold tabular">{dirty}</span> unsaved change{dirty === 1 ? "" : "s"}
          </span>
          {state && (
            <div className="flex items-center gap-2">
              <Switch id="as-override" checked={asOverride} onCheckedChange={setAsOverride} />
              <Label htmlFor="as-override" className="text-xs font-normal">
                Save as override for {scopeLabel}
              </Label>
            </div>
          )}
          <Button variant="ghost" size="sm" onClick={() => setEdits({})}>
            Discard
          </Button>
          <Button size="sm" onClick={onSave} loading={save.isPending} disabled={invalid}>
            <Save /> Save rates
          </Button>
        </div>
      )}

      <RateImportDialog open={importOpen} onOpenChange={setImportOpen} />
    </PageContainer>
  );
}
