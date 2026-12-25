"use client";
// Searchable library of everything that can be dropped on a plan.
// Click an item to arm it (then click on the plan), or drag it onto the plan.
import * as React from "react";
import { Bath, Bed, Briefcase, Car, ChevronDown, CookingPot, Fence, Search, Sofa, Trees, UtensilsCrossed, Wrench, X, type LucideIcon, PanelLeftClose } from "lucide-react";
import { CATALOG, CATEGORIES, searchCatalog, type CatalogItem, type CategoryId } from "@/lib/design/catalog";
import { ItemThumb } from "@/lib/design/render2d";
import { cn } from "@/lib/utils";

export const DRAG_MIME = "application/x-design-item";

const ICONS: Record<CategoryId, LucideIcon> = {
  site: Fence,
  vehicles: Car,
  landscape: Trees,
  living: Sofa,
  bedroom: Bed,
  dining: UtensilsCrossed,
  kitchen: CookingPot,
  bath: Bath,
  office: Briefcase,
  services: Wrench,
};

function size(item: CatalogItem) {
  return `${item.w} × ${item.d} m`;
}

export function LibraryPanel({ armed, onPick, onCollapse }: { armed: string | null; onPick: (item: CatalogItem | null) => void; /** Shows a collapse button in the header. */ onCollapse?: () => void }) {
  const [q, setQ] = React.useState("");
  const [open, setOpen] = React.useState<Set<CategoryId>>(() => new Set<CategoryId>(["site", "vehicles", "landscape"]));
  const results = React.useMemo(() => (q.trim() ? searchCatalog(q) : null), [q]);

  const toggle = (id: CategoryId) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const grid = (items: CatalogItem[]) => (
    <div className="grid grid-cols-3 gap-1.5 px-2 pb-3">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData(DRAG_MIME, item.id);
            e.dataTransfer.setData("text/plain", item.name);
            e.dataTransfer.effectAllowed = "copy";
          }}
          onClick={() => onPick(armed === item.id ? null : item)}
          title={`${item.name} · ${size(item)}\nClick, then click on the plan — or drag it onto the plan`}
          aria-pressed={armed === item.id}
          className={cn(
            "group flex flex-col items-center gap-1 rounded-xl border bg-card p-1.5 text-center transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            armed === item.id && "border-primary bg-primary-soft ring-2 ring-primary/30",
          )}
        >
          <span className="flex size-14 items-center justify-center rounded-lg bg-white">
            <ItemThumb item={item} size={50} />
          </span>
          <span className="line-clamp-2 text-[10.5px] font-medium leading-tight">{item.name}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Library</h2>
          <span className="ml-auto text-[11px] text-muted-foreground">{CATALOG.length} items</span>
          {onCollapse && (
            <button
              type="button"
              onClick={onCollapse}
              title="Collapse the library  ( [ )"
              aria-label="Collapse the library"
              className="-mr-1 flex size-7 items-center justify-center rounded-md text-muted-foreground transition hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <PanelLeftClose className="size-4" />
            </button>
          )}
        </div>
        <label className="relative block">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.currentTarget.value)}
            placeholder="Search: car, gate, tree, bed…"
            className="h-8 w-full rounded-lg border bg-background pl-8 pr-7 text-[13px] outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
            aria-label="Search the library"
          />
          {q && (
            <button type="button" onClick={() => setQ("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search">
              <X className="size-3.5" />
            </button>
          )}
        </label>
        {armed && (
          <p className="mt-2 rounded-lg bg-primary-soft px-2 py-1.5 text-[11px] text-primary-soft-foreground">
            Click on the plan to place it. <b>R</b> rotates, <b>Esc</b> cancels.
          </p>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pt-1">
        {results ? (
          results.length ? (
            <div className="pt-2">{grid(results)}</div>
          ) : (
            <p className="p-6 text-center text-xs text-muted-foreground">Nothing matches “{q}”.</p>
          )
        ) : (
          CATEGORIES.map((c) => {
            const Icon = ICONS[c.id];
            const items = CATALOG.filter((i) => i.category === c.id);
            const isOpen = open.has(c.id);
            return (
              <div key={c.id}>
                <button
                  type="button"
                  onClick={() => toggle(c.id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left transition hover:bg-accent/60"
                >
                  <span className="flex size-7 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <Icon className="size-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium">{c.name}</span>
                    <span title={c.blurb} className="block truncate text-[11px] text-muted-foreground">{c.blurb}</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-muted-foreground">{items.length}</span>
                  <ChevronDown className={cn("size-3.5 text-muted-foreground transition", isOpen && "rotate-180")} />
                </button>
                {isOpen && grid(items)}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
