"use client";
import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FileUp } from "lucide-react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import { qk } from "@/lib/query-keys";
import type { RateImportResponse } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Dropzone } from "@/components/ui/dropzone";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function RateImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [result, setResult] = React.useState<RateImportResponse | null>(null);
  const imp = useMutation({
    mutationFn: (file: File) => api.rates.importCsv(file),
    onSuccess: (r) => {
      setResult(r);
      qc.invalidateQueries({ queryKey: qk.rates.all });
      if (r.errors.length === 0) toast.success(`Imported ${r.imported} rates`);
    },
    onError: (e) => toast.error("Import failed", { description: errorMessage(e) }),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) setResult(null);
      }}
    >
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Import rates from CSV</DialogTitle>
          <DialogDescription>
            Columns: <code className="rounded bg-muted px-1 font-mono text-xs">code,state_code,city,unit,rate,effective_from,source</code>.
            Leave state/city empty for national rates.
          </DialogDescription>
        </DialogHeader>
        <Dropzone
          accept=".csv,text/csv"
          icon={<FileUp />}
          title={imp.isPending ? "Importing…" : "Drop a CSV file or click to browse"}
          description="UTF-8, comma separated, one header row"
          disabled={imp.isPending}
          onFile={(f) => {
            setResult(null);
            imp.mutate(f);
          }}
        />
        {result && (
          <div className="space-y-3">
            <Callout tone={result.errors.length ? "warning" : "success"} title={`${result.imported} rows imported`}>
              {result.errors.length > 0 && `${result.errors.length} rows were skipped.`}
            </Callout>
            {result.errors.length > 0 && (
              <ul className="max-h-48 divide-y overflow-y-auto rounded-lg border text-[13px]">
                {result.errors.map((e, i) => (
                  <li key={i} className="flex gap-3 px-3 py-2">
                    <span className="tabular shrink-0 font-mono text-xs text-muted-foreground">Row {e.row}</span>
                    <span>{e.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
