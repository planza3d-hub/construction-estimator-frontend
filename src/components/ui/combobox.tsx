"use client";
import * as React from "react";
import { Command } from "cmdk";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export interface ComboItem {
  value: string;
  label: string;
  hint?: string;
  group?: string;
}

/**
 * Searchable single-select. Optionally allows a free-text value
 * ("Use “Xyz”") when nothing matches, e.g. for an unlisted town.
 */
export function Combobox({
  value,
  onChange,
  items,
  placeholder = "Select…",
  searchPlaceholder = "Search…",
  emptyText = "No matches",
  allowCustom,
  customLabel = (q: string) => `Use “${q}”`,
  disabled,
  id,
  invalid,
  className,
}: {
  value: string | null | undefined;
  onChange: (value: string, item?: ComboItem) => void;
  items: ComboItem[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  allowCustom?: boolean;
  customLabel?: (q: string) => string;
  disabled?: boolean;
  id?: string;
  invalid?: boolean;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const listId = React.useId();
  const selected = items.find((i) => i.value === value);
  const display = selected?.label ?? value ?? "";

  const groups = React.useMemo(() => {
    const m = new Map<string, ComboItem[]>();
    for (const it of items) {
      const g = it.group ?? "";
      if (!m.has(g)) m.set(g, []);
      m.get(g)!.push(it);
    }
    return [...m.entries()];
  }, [items]);

  const q = query.trim();
  const exact = items.some((i) => i.label.toLowerCase() === q.toLowerCase());

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          className={cn(
            "flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 text-left text-sm shadow-xs transition focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger",
            className,
          )}
        >
          <span className={cn("truncate", !display && "text-muted-foreground/80")}>{display || placeholder}</span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-64 p-0" align="start">
        <Command
          filter={(itemValue, search) => (itemValue.toLowerCase().includes(search.toLowerCase()) ? 1 : 0)}
          className="flex flex-col"
        >
          <div className="flex items-center gap-2 border-b px-3">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <Command.Input
              value={query}
              onValueChange={setQuery}
              placeholder={searchPlaceholder}
              className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <Command.List id={listId} className="max-h-72 overflow-y-auto p-1">
            <Command.Empty className="px-3 py-6 text-center text-sm text-muted-foreground">
              {allowCustom && q ? null : emptyText}
            </Command.Empty>
            {groups.map(([group, list]) => (
              <Command.Group
                key={group || "_"}
                heading={group || undefined}
                className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-muted-foreground"
              >
                {list.map((it) => (
                  <Command.Item
                    key={it.value}
                    value={`${it.label} ${it.hint ?? ""} ${it.value}`}
                    onSelect={() => {
                      onChange(it.value, it);
                      setOpen(false);
                      setQuery("");
                    }}
                    className="flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none data-[selected=true]:bg-accent"
                  >
                    <Check className={cn("size-4 text-primary", it.value === value ? "opacity-100" : "opacity-0")} />
                    <span className="truncate">{it.label}</span>
                    {it.hint && <span className="ml-auto truncate text-xs text-muted-foreground">{it.hint}</span>}
                  </Command.Item>
                ))}
              </Command.Group>
            ))}
            {allowCustom && q && !exact && (
              <Command.Item
                value={`__custom__ ${q}`}
                forceMount
                onSelect={() => {
                  onChange(q);
                  setOpen(false);
                  setQuery("");
                }}
                className="flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm text-primary outline-none data-[selected=true]:bg-accent"
              >
                <span className="size-4" />
                {customLabel(q)}
              </Command.Item>
            )}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
