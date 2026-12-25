"use client";
import * as React from "react";
import type { Point } from "@/lib/types";
import { dist } from "@/lib/geometry";
import { formatIndian } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { InputWithUnit } from "@/components/ui/input";

export function CalibrateDialog({
  pair,
  onClose,
  onApply,
}: {
  pair: [Point, Point] | null;
  onClose: () => void;
  onApply: (realMetres: number) => void;
}) {
  const [value, setValue] = React.useState("");
  const current = pair ? dist(pair[0], pair[1]) : 0;
  const n = Number(value);
  const valid = Number.isFinite(n) && n > 0 && current > 1e-6;

  return (
    <Dialog
      open={!!pair}
      onOpenChange={(o) => {
        if (!o) {
          setValue("");
          onClose();
        }
      }}
    >
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Calibrate underlay scale</DialogTitle>
          <DialogDescription>
            The two points are currently {formatIndian(current, 3)} m apart. Enter the real distance from the drawing&apos;s dimensions.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid) return;
            onApply(n);
            setValue("");
          }}
          className="space-y-4"
        >
          <Field label="Real distance" htmlFor="calib-dist" hint="Tip: pick the ends of the longest dimension line for best accuracy.">
            <InputWithUnit id="calib-dist" unit="m" type="number" step="any" min={0} autoFocus value={value} onChange={(e) => setValue(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => { setValue(""); onClose(); }}>
              Cancel
            </Button>
            <Button type="submit" disabled={!valid}>
              Apply scale
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
