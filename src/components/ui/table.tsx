import * as React from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

export function TableContainer({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div tabIndex={0} role="region" aria-label="Table" className={cn("relative w-full overflow-auto rounded-[inherit] focus-visible:outline-offset-[-2px]", className)} {...props} />;
}

export function Table({ className, ...props }: React.TableHTMLAttributes<HTMLTableElement>) {
  return <table className={cn("w-full caption-bottom border-separate border-spacing-0 text-sm", className)} {...props} />;
}

export function THead({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn("[&_th]:sticky [&_th]:top-0 [&_th]:z-10", className)} {...props} />;
}

export function TBody({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn("[&_tr:last-child_td]:border-b-0", className)} {...props} />;
}

export function TR({ className, ...props }: React.HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn("group/row transition-colors hover:bg-accent/70", className)} {...props} />;
}

export function TH({
  className,
  numeric,
  ...props
}: React.ThHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean }) {
  return (
    <th
      className={cn(
        "h-10 whitespace-nowrap border-b bg-muted px-3 text-left align-middle text-xs font-semibold uppercase tracking-[0.055em] text-muted-foreground first:pl-4 last:pr-4",
        numeric && "text-right",
        className,
      )}
      {...props}
    />
  );
}

export function TD({
  className,
  numeric,
  ...props
}: React.TdHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean }) {
  return (
    <td
      className={cn(
        "border-b px-3 py-3 align-middle first:pl-4 last:pr-4",
        numeric && "tabular text-right",
        className,
      )}
      {...props}
    />
  );
}

export type SortDir = "asc" | "desc";

export function SortableTH<K extends string>({
  label,
  sortKey,
  sort,
  onSort,
  numeric,
  className,
}: {
  label: React.ReactNode;
  sortKey: K;
  sort: { key: K; dir: SortDir } | null;
  onSort: (key: K) => void;
  numeric?: boolean;
  className?: string;
}) {
  const active = sort?.key === sortKey;
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <TH
      numeric={numeric}
      className={className}
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          "inline-flex items-center gap-1 rounded uppercase tracking-wide hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          numeric && "flex-row-reverse",
          active && "text-foreground",
        )}
      >
        {label}
        <Icon className={cn("size-3", !active && "opacity-40")} />
      </button>
    </TH>
  );
}

export function useSort<K extends string>(initial: { key: K; dir: SortDir } | null = null) {
  const [sort, setSort] = React.useState(initial);
  const onSort = React.useCallback((key: K) => {
    setSort((s) => (s?.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
  }, []);
  return { sort, onSort };
}
