import * as React from "react";
import type { JsonValue } from "@/lib/types";
import { cn, humanize } from "@/lib/utils";
import { formatIndian } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Table, TableContainer, TBody, TD, TH, THead, TR } from "@/components/ui/table";

type Obj = { [k: string]: JsonValue };

const isObj = (v: JsonValue): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const isPrimitive = (v: JsonValue) => v === null || typeof v !== "object";

export function keyLabel(k: string): string {
  return humanize(k);
}

export function Primitive({ value }: { value: JsonValue }) {
  if (value === null) return <span className="text-muted-foreground">—</span>;
  if (typeof value === "boolean")
    return <Badge variant={value ? "success" : "neutral"}>{value ? "Yes" : "No"}</Badge>;
  if (typeof value === "number")
    return <span className="tabular">{Number.isInteger(value) ? formatIndian(value) : formatIndian(value, Math.min(4, (String(value).split(".")[1] ?? "").length))}</span>;
  // catalogue codes such as cement_mortar
  if (typeof value === "string" && /^[a-z0-9]+(_[a-z0-9]+)+$/.test(value)) return <span className="break-words" title={value}>{keyLabel(value)}</span>;
  if (typeof value === "string") return <span className="break-words">{value}</span>;
  return null;
}

/** Arrays of flat objects become tables; everything else recurses. */
function tableColumns(arr: JsonValue[]): string[] | null {
  if (arr.length === 0 || !arr.every((x) => isObj(x))) return null;
  const cols: string[] = [];
  for (const row of arr as Obj[]) {
    for (const [k, v] of Object.entries(row)) {
      if (!isPrimitive(v) && !(Array.isArray(v) && v.every(isPrimitive))) return null;
      if (!cols.includes(k)) cols.push(k);
    }
  }
  return cols.length <= 12 ? cols : null;
}

function Cell({ value }: { value: JsonValue }) {
  if (Array.isArray(value)) return <span>{value.map((v) => String(v)).join(", ")}</span>;
  return <Primitive value={value} />;
}

export function JsonView({ value, depth = 0 }: { value: JsonValue; depth?: number }) {
  if (isPrimitive(value)) return <Primitive value={value} />;

  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-muted-foreground">Empty</span>;
    if (value.every(isPrimitive))
      return (
        <div className="flex flex-wrap gap-1.5">
          {value.map((v, i) => (
            <Badge key={i} variant="outline" className="font-normal">
              {v === null ? "—" : String(v)}
            </Badge>
          ))}
        </div>
      );
    const cols = tableColumns(value);
    if (cols)
      return (
        <div className="overflow-hidden rounded-lg border">
          <TableContainer className="max-h-[420px]">
            <Table>
              <THead>
                <tr>
                  {cols.map((c) => (
                    <TH key={c}>{keyLabel(c)}</TH>
                  ))}
                </tr>
              </THead>
              <TBody>
                {(value as Obj[]).map((row, i) => (
                  <TR key={i}>
                    {cols.map((c) => (
                      <TD key={c} numeric={typeof row[c] === "number"}>
                        <Cell value={row[c] ?? null} />
                      </TD>
                    ))}
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableContainer>
        </div>
      );
    return (
      <ol className="space-y-3">
        {value.map((v, i) => (
          <li key={i} className="rounded-lg border p-3">
            <JsonView value={v} depth={depth + 1} />
          </li>
        ))}
      </ol>
    );
  }

  const entries = Object.entries(value);
  const flat = entries.filter(([, v]) => isPrimitive(v) || (Array.isArray(v) && v.every(isPrimitive)));
  const nested = entries.filter(([, v]) => !(isPrimitive(v) || (Array.isArray(v) && v.every(isPrimitive))));

  return (
    <div className="space-y-4">
      {flat.length > 0 && (
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          {flat.map(([k, v]) => (
            <div key={k} className="flex min-w-0 items-baseline justify-between gap-3 border-b border-dashed py-1.5 text-[13px]">
              <dt className="truncate text-muted-foreground" title={k}>
                {keyLabel(k)}
              </dt>
              <dd className="min-w-0 text-right font-medium">
                <Cell value={v} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {nested.map(([k, v]) => (
        <section key={k} className={cn("space-y-2", depth > 0 && "border-l-2 border-primary/15 pl-4")}>
          <h4 className={cn("font-semibold tracking-tight", depth === 0 ? "text-sm" : "text-[13px]")}>{keyLabel(k)}</h4>
          <JsonView value={v} depth={depth + 1} />
        </section>
      ))}
    </div>
  );
}
