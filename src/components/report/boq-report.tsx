"use client";
// Print-ready BOQ report (A4 portrait). The browser's "Save as PDF" turns it
// into a vector PDF: crisp text, tables and drawings.
import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, Loader2, Printer } from "lucide-react";
import type { Estimate, FloorPlan, Project } from "@/lib/types";
import { formatINR, formatINRCompact, formatIndian, formatQty, toNumber, unitLabel } from "@/lib/format";
import { sheetSvg } from "@/lib/design/export";
import { heightsFromIntake } from "@/components/plan3d/model";
import { fitFront } from "@/lib/design/front-fit";
import { storeys as toStoreys } from "@/lib/design/storeys";
import { FrontSvg } from "@/components/design/front-drawing";
import { workHeadOrder, workHeadTitle } from "@/components/estimate/work-heads";
import { labourTotal, materialPart } from "@/components/estimate/labour";
import { OutlineLogo } from "@/components/common/logo";
import { APP_NAME } from "@/lib/utils";

const BuildingScene = dynamic(() => import("@/components/design/building-scene"), { ssr: false });

const PALETTE = ["#14181c", "#e0ac12", "#db2777", "#ea580c", "#ca8a04", "#16a34a", "#0891b2", "#2563eb", "#9333ea", "#e11d48", "#65a30d", "#0d9488"];

const date = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" });

/** Renders the building once off-screen and hands back a PNG. */
function CoverRender({ plans, project, onDone }: { plans: FloorPlan[]; project: Project; onDone: (url: string | null) => void }) {
  const shot = React.useRef<((scale: number) => string | null) | null>(null);
  const list = React.useMemo(() => toStoreys(plans, project.intake), [plans, project.intake]);
  const heights = React.useMemo(() => heightsFromIntake(project.intake), [project.intake]);
  React.useEffect(() => {
    const t = window.setTimeout(() => onDone(shot.current?.(2) ?? null), 2500);
    return () => window.clearTimeout(t);
  }, [onDone]);
  return (
    <div style={{ position: "fixed", left: -10000, top: 0, width: 1400, height: 760 }} aria-hidden>
      <BuildingScene
        storeys={list}
        allStoreys={list}
        roof
        ceilingOnTop
        heights={heights}
        finishes={project.intake?.finishes ?? null}
        hour={10}
        wallColour="#efe7d8"
        preset="aerial"
        orbit={false}
        frameToken={0}
        shotRef={shot}
      />
    </div>
  );
}

export function BoqReport({ project, plans, estimate, autoPrint }: { project: Project; plans: FloorPlan[]; estimate: Estimate; autoPrint?: boolean }) {
  const hasWalls = plans.some((p) => p.walls.length > 0);
  const [render, setRender] = React.useState<string | null | undefined>(hasWalls ? undefined : null);
  const ready = render !== undefined;
  const printed = React.useRef(false);

  React.useEffect(() => {
    if (ready && autoPrint && !printed.current) {
      printed.current = true;
      const t = window.setTimeout(() => window.print(), 600);
      return () => window.clearTimeout(t);
    }
  }, [ready, autoPrint]);

  React.useEffect(() => {
    document.title = `${project.name} – BOQ R${estimate.revision}`;
  }, [project.name, estimate.revision]);

  const front = React.useMemo(() => (plans[0]?.front ? fitFront(plans[0].front, toStoreys(plans, project.intake), heightsFromIntake(project.intake)) : null), [plans, project.intake]);
  const s = estimate.summary;
  const heads = [...estimate.by_work_head].sort((a, b) => workHeadOrder(a.work_head) - workHeadOrder(b.work_head));
  const maxHead = Math.max(...heads.map((h) => toNumber(h.amount) ?? 0), 1);
  const sections = [...estimate.boq].sort((a, b) => workHeadOrder(a.work_head) - workHeadOrder(b.work_head));
  const materials = estimate.materials;
  const labour = estimate.labour ?? [];
  const withLabour = !!s.include_labour;
  const labourDays = labour.reduce((a, l) => a + l.days, 0);
  const categories = React.useMemo(() => {
    const m = new Map<string, typeof materials>();
    for (const l of materials) m.set(l.category, [...(m.get(l.category) ?? []), l]);
    return [...m.entries()];
  }, [materials]);
  const loc = [project.intake?.location.city, estimate.site?.state_name].filter(Boolean).join(", ");
  const ref = `${project.id.slice(0, 8).toUpperCase()}-R${estimate.revision}`;
  let itemNo = 0;

  return (
    <div className="report bg-zinc-200 text-zinc-900 print:bg-white">
      <style>{`
        @page { size: A4 portrait; margin: 14mm 14mm 16mm 14mm;
          @bottom-left { content: "${APP_NAME.replace(/"/g, "")} · ${ref}"; font: 8pt Inter, Arial, sans-serif; color: #71717a; }
          @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 8pt Inter, Arial, sans-serif; color: #71717a; } }
        @page :first { margin: 0; @bottom-left { content: none } @bottom-right { content: none } }
        .report { font-family: var(--font-geist-sans), Inter, Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .page { width: 210mm; min-height: 297mm; margin: 12mm auto; background: #fff; box-shadow: 0 6px 30px rgba(0,0,0,.18); padding: 14mm; box-sizing: border-box; }
        .page + .page { break-before: page; }
        .cover { padding: 0; position: relative; overflow: hidden; height: 297mm; }
        .tbl { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
        .tbl th { background: #1e1b4b; color: #fff; text-align: left; font-weight: 600; padding: 5px 6px; }
        .tbl td { padding: 4px 6px; border-bottom: 1px solid #e4e4e7; vertical-align: top; }
        .tbl tr:nth-child(even) td { background: #fafafa; }
        .tbl thead { display: table-header-group; }
        .tbl tr { break-inside: avoid; }
        .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
        h2.sec { font-size: 15pt; font-weight: 700; color: #1e1b4b; margin: 0 0 2mm; }
        p.sub { font-size: 9pt; color: #71717a; margin: 0 0 6mm; }
        .band { height: 3px; width: 28mm; background: #f7ce51; margin-bottom: 4mm; }
        @media print { .page { margin: 0; box-shadow: none; width: auto; min-height: auto; padding: 0; } .cover { height: 297mm; width: 210mm; } .noprint { display: none !important; } }
      `}</style>

      {hasWalls && render === undefined && <CoverRender plans={plans} project={project} onDone={setRender} />}

      <div className="noprint sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-white/90 px-6 py-3 backdrop-blur">
        <div className="text-sm">
          <Link
            href={`/projects/${project.id}/estimate`}
            className="mr-4 inline-flex items-center gap-1.5 text-zinc-500 hover:text-zinc-900"
          >
            <ArrowLeft className="size-4" /> Back to estimate
          </Link>
          <b>{project.name}</b> <span className="text-zinc-500">· BOQ report · Revision {estimate.revision}</span>
        </div>
        <div className="flex items-center gap-3 text-sm">
          {!ready && (
            <span className="flex items-center gap-2 text-zinc-500">
              <Loader2 className="size-4 animate-spin" /> Rendering the 3D cover…
            </span>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!ready}
            className="flex items-center gap-2 rounded-md bg-[#f7ce51] px-4 py-2 font-semibold text-[#14181c] disabled:opacity-50"
          >
            <Printer className="size-4" /> Save as PDF
          </button>
        </div>
      </div>

      {/* ------------------------------------------------ cover */}
      <section className="page cover">
        <div className="absolute inset-0 bg-[#14181c]" />
        <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.6)_1px,transparent_1px)] [background-size:9mm_9mm]" />
        <div className="relative flex h-full flex-col p-[16mm] text-white">
          <div className="flex items-center justify-between text-[9pt] uppercase tracking-[0.25em] text-white/70">
            <OutlineLogo className="w-[34mm] text-white" />
            <span>Bill of Quantities & Cost Estimate</span>
          </div>
          <div className="mt-[14mm]">
            <p className="text-[10pt] uppercase tracking-[0.3em] text-[#f7ce51]">Project</p>
            <h1 className="mt-2 text-[30pt] font-bold leading-tight">{project.name}</h1>
            {project.client_name && <p className="mt-2 text-[13pt] text-white/85">Prepared for {project.client_name}</p>}
            {loc && <p className="text-[11pt] text-white/70">{loc}</p>}
          </div>
          <div className="mt-[10mm] overflow-hidden rounded-2xl border border-white/20 bg-white/10 shadow-2xl">
            {render ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={render} alt="3D view of the building" className="block h-[95mm] w-full object-cover" />
            ) : (
              <div className="flex h-[95mm] items-center justify-center bg-white p-4">
                {plans[0] && <div className="h-full w-full [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: sheetSvg(plans[0], { project: project.name, floor: plans[0].name }) }} />}
              </div>
            )}
          </div>
          <div className="mt-[10mm] grid grid-cols-3 gap-4">
            {[
              ["Estimated cost", formatINRCompact(s.grand_total), "incl. taxes & contingency"],
              ["Built-up area", `${formatIndian(s.built_up_area_sqft)} sqft`, `${formatIndian(s.built_up_area_m2, 1)} m² · ${s.storeys} ${s.storeys === 1 ? "storey" : "storeys"}`],
              ["Cost per sqft", formatINR(s.cost_per_sqft), "on built-up area"],
            ].map(([k, v, sub]) => (
              <div key={k} className="rounded-xl bg-white/10 p-4 backdrop-blur">
                <p className="text-[8pt] uppercase tracking-[0.2em] text-white/60">{k}</p>
                <p className="mt-1 text-[18pt] font-bold">{v}</p>
                <p className="text-[8pt] text-white/60">{sub}</p>
              </div>
            ))}
          </div>
          <div className="mt-auto flex items-end justify-between border-t border-white/20 pt-4 text-[9pt] text-white/75">
            <div>
              <p>Revision {estimate.revision}{estimate.label ? ` · ${estimate.label}` : ""}</p>
              <p>Issued {date(estimate.created_at)}</p>
            </div>
            <div className="text-right">
              <p>Ref. {ref}</p>
              <p>Rates {estimate.rates_version} · Norms {estimate.norms_version}</p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ summary */}
      <section className="page">
        <div className="band" />
        <h2 className="sec">Executive summary</h2>
        <p className="sub">What it costs, where the money goes, and how it is spread across the floors.</p>
        <div className="grid grid-cols-3 gap-3">
          {[
            ["Grand total", formatINR(s.grand_total)],
            ["Materials", formatINR(s.material_cost)],
            ["Labour", withLabour ? formatINR(labourTotal(s)) : "Excluded"],
            ["GST (materials)", formatINR(s.gst)],
            ["Transport", formatINR(s.transport)],
            ["Contingency", formatINR(s.contingency)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
              <p className="text-[7.5pt] uppercase tracking-wider text-zinc-500">{k}</p>
              <p className="mt-1 text-[12pt] font-bold tabular-nums text-[#1e1b4b]">{v}</p>
            </div>
          ))}
        </div>

        <h3 className="mb-2 mt-7 text-[11pt] font-semibold">Cost by work head</h3>
        <div className="space-y-1.5">
          {heads.map((h, i) => {
            const v = toNumber(h.amount) ?? 0;
            return (
              <div key={h.work_head} className="grid grid-cols-[38mm_1fr_28mm_12mm] items-center gap-3 text-[9pt]">
                <span className="truncate">{workHeadTitle(h.work_head, h.title)}</span>
                <span className="h-3.5 overflow-hidden rounded-full bg-zinc-100">
                  <span className="block h-full rounded-full" style={{ width: `${Math.max(1.5, (v / maxHead) * 100)}%`, background: PALETTE[i % PALETTE.length] }} />
                </span>
                <span className="num">{formatINR(h.amount)}</span>
                <span className="num text-zinc-500">{h.share_pct.toFixed(1)}%</span>
              </div>
            );
          })}
        </div>

        <h3 className="mb-2 mt-7 text-[11pt] font-semibold">Cost by floor</h3>
        <table className="tbl">
          <thead>
            <tr>
              <th>Floor</th>
              <th className="num">Storeys</th>
              <th className="num">Built-up (m²)</th>
              <th className="num">Material</th>
              <th className="num">Labour</th>
              <th className="num">Amount</th>
            </tr>
          </thead>
          <tbody>
            {estimate.by_floor.map((f, i) => (
              <tr key={`${f.plan_id}-${i}`}>
                <td>{f.plan_id ? f.name : `${f.name} (building-wide)`}</td>
                <td className="num">{f.levels}</td>
                <td className="num">{f.built_up_area_m2 ? formatIndian(f.built_up_area_m2, 1) : "—"}</td>
                <td className="num">{formatINR(materialPart(f))}</td>
                <td className="num">{formatINR(f.labour_cost ?? 0)}</td>
                <td className="num">{formatINR(f.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h3 className="mb-2 mt-7 text-[11pt] font-semibold">Site & basis</h3>
        <div className="grid grid-cols-3 gap-3 text-[9pt]">
          {[
            ["Location", loc || "—"],
            ["Seismic zone", estimate.site ? `Zone ${estimate.site.seismic_zone}` : "—"],
            ["Basic wind speed", estimate.site ? `${estimate.site.wind_speed} m/s` : "—"],
            ["Building type", project.intake?.property.subtype?.replace(/_/g, " ") ?? "—"],
            ["Storeys", String(s.storeys)],
            ["Coastal site", estimate.site?.coastal ? "Yes" : "No"],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg border border-zinc-200 px-3 py-2">
              <p className="text-[7.5pt] uppercase tracking-wider text-zinc-500">{k}</p>
              <p className="font-medium capitalize">{v}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------ drawings */}
      {plans.map((p, i) => (
        <section key={p.id} className="page">
          <div className="band" />
          <h2 className="sec">Drawing A-{String(i + 1).padStart(2, "0")} · {p.name}</h2>
          <p className="sub">Floor plan as measured for this estimate{p.levels > 1 ? ` – repeats on ${p.levels} storeys` : ""}.</p>
          <div className="overflow-hidden rounded-lg border border-zinc-200 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: sheetSvg(p, { project: project.name, client: project.client_name, floor: p.name, sheetNo: `A-${String(i + 1).padStart(2, "0")}` }) }} />
        </section>
      ))}

      {front && (
        <section className="page">
          <div className="band" />
          <h2 className="sec">Drawing A-{String(plans.length + 1).padStart(2, "0")} · Front elevation</h2>
          <p className="sub">{front.design.summary}</p>
          <FrontSvg front={front} className="block h-auto w-full rounded-lg border border-zinc-200" />
        </section>
      )}

      {/* ------------------------------------------------ BOQ */}
      <section className="page">
        <div className="band" />
        <h2 className="sec">Bill of quantities</h2>
        <p className="sub">
          Measured item by item from the drawings, grouped by work head.{" "}
          {withLabour
            ? "Rates and amounts are material + labour, excl. GST; the material and labour abstracts follow."
            : "Rates and amounts are material only, excl. GST; the material abstract follows."}
        </p>
        {sections.map((sec) => (
          <div key={sec.work_head} className="mb-6">
            <h3 className="mb-1.5 flex items-center gap-2 text-[11pt] font-semibold text-[#1e1b4b]">
              <span className="inline-block size-2.5 rounded-full" style={{ background: PALETTE[workHeadOrder(sec.work_head) % PALETTE.length] }} />
              {workHeadTitle(sec.work_head, sec.title)}
            </h3>
            <table className="tbl">
              <thead>
                <tr>
                  <th style={{ width: "9mm" }}>#</th>
                  <th>Description</th>
                  <th style={{ width: "28mm" }}>Floor</th>
                  <th className="num" style={{ width: "20mm" }}>Quantity</th>
                  <th style={{ width: "12mm" }}>Unit</th>
                  <th className="num" style={{ width: "20mm" }}>Rate</th>
                  <th className="num" style={{ width: "24mm" }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {sec.items.map((it) => (
                  <tr key={it.id}>
                    <td className="text-zinc-500">{++itemNo}</td>
                    <td>
                      {it.description}
                      {(toNumber(it.labour_cost) ?? 0) > 0 && (
                        <span className="block text-[7.5pt] text-zinc-500">
                          Labour {formatINR(it.labour_cost)} · {(it.labour ?? []).map((l) => `${l.name.replace(/\s*\(.*\)$/, "")} ${formatIndian(l.days, 1)} d`).join(", ")}
                        </span>
                      )}
                    </td>
                    <td className="text-zinc-600">{it.floor ?? "All"}</td>
                    <td className="num">{formatQty(it.quantity, it.unit)}</td>
                    <td>{unitLabel(it.unit)}</td>
                    <td className="num">{it.unit_rate !== undefined ? formatINR(it.unit_rate) : "—"}</td>
                    <td className="num">{it.amount !== undefined ? formatINR(it.amount) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>

      {/* ------------------------------------------------ material abstract */}
      <section className="page">
        <div className="band" />
        <h2 className="sec">{withLabour ? "Material & labour abstract" : "Material abstract & cost"}</h2>
        <p className="sub">Quantities to purchase (with wastage), current rates and amounts{withLabour ? ", then labour by trade" : ""}.</p>
        <table className="tbl">
          <thead>
            <tr>
              <th>Material</th>
              <th className="num">Quantity</th>
              <th className="num">Purchase</th>
              <th className="num">Rate</th>
              <th className="num">Amount</th>
              <th className="num">GST</th>
              <th className="num">Total</th>
            </tr>
          </thead>
          <tbody>
            {categories.map(([cat, lines]) => (
              <React.Fragment key={cat}>
                <tr>
                  <td colSpan={7} style={{ background: "#eef2ff", fontWeight: 600, color: "#312e81", textTransform: "capitalize" }}>
                    {cat.replace(/_/g, " ")}
                  </td>
                </tr>
                {lines.map((l) => (
                  <tr key={l.code}>
                    <td>{l.name}</td>
                    <td className="num">
                      {formatQty(l.quantity, l.unit)} {unitLabel(l.unit)}
                    </td>
                    <td className="num">
                      {formatQty(l.purchase_quantity, l.purchase_unit)} {unitLabel(l.purchase_unit)}
                    </td>
                    <td className="num">{l.rate ? `${formatINR(l.rate)}${l.rate_unit ? `/${unitLabel(l.rate_unit)}` : ""}` : "—"}</td>
                    <td className="num">{formatINR(l.amount)}</td>
                    <td className="num">{l.gst_pct ? `${l.gst_pct}%` : "—"}</td>
                    <td className="num font-medium">{formatINR(l.total)}</td>
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>

        {withLabour && labour.length > 0 && (
          <>
            <h3 className="mb-2 mt-7 text-[11pt] font-semibold">Labour by trade</h3>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Trade</th>
                  <th className="num">Man-days</th>
                  <th className="num">Rate / day</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {labour.map((l) => (
                  <tr key={l.code}>
                    <td>{l.name}</td>
                    <td className="num">{formatIndian(l.days, 1)}</td>
                    <td className="num">{l.rate ? formatINR(l.rate) : "—"}</td>
                    <td className="num font-medium">{formatINR(l.amount)}</td>
                  </tr>
                ))}
                <tr>
                  <td style={{ fontWeight: 600 }}>Total</td>
                  <td className="num" style={{ fontWeight: 600 }}>{formatIndian(labourDays, 0)}</td>
                  <td />
                  <td className="num" style={{ fontWeight: 600 }}>{formatINR(s.labour_cost)}</td>
                </tr>
              </tbody>
            </table>
          </>
        )}

        <div className="ml-auto mt-6 w-[85mm] break-inside-avoid rounded-xl border border-zinc-200 p-4 text-[9.5pt]">
          {(
            [
              ["Material cost", s.material_cost],
              ...(withLabour ? [["Labour", s.labour_cost ?? "0"]] : []),
              ...(toNumber(s.labour_overhead) ? [[`Labour contractor margin (${s.labour_overhead_pct}%)`, s.labour_overhead ?? "0"]] : []),
              ["GST (materials)", s.gst],
              ["Transport", s.transport],
              ["Contingency", s.contingency],
            ] as [string, string][]
          ).map(([k, v]) => (
            <div key={k} className="flex justify-between py-0.5">
              <span className="text-zinc-600">{k}</span>
              <span className="num">{formatINR(v)}</span>
            </div>
          ))}
          <div className="mt-2 flex justify-between border-t-2 border-[#1e1b4b] pt-2 text-[12pt] font-bold text-[#1e1b4b]">
            <span>Grand total</span>
            <span className="num">{formatINR(s.grand_total)}</span>
          </div>
          <p className="mt-1 text-right text-[8pt] text-zinc-500">{formatINR(s.cost_per_sqft)} per sqft built-up</p>
        </div>
      </section>

      {/* ------------------------------------------------ notes & sign-off */}
      <section className="page">
        <div className="band" />
        <h2 className="sec">Notes, assumptions & approval</h2>
        <p className="sub">Read with the drawings. Quantities follow the norms and rates named below.</p>
        <ol className="list-decimal space-y-1.5 pl-5 text-[9pt] text-zinc-700">
          <li>Quantities are measured from the floor plans in this report; structural members follow the project requirements and IS-code based norms ({estimate.norms_version}).</li>
          <li>Rates: {estimate.rates_version}{estimate.site ? ` for ${estimate.site.city}, ${estimate.site.state_name}` : ""}. Market rates change; confirm before purchase.</li>
          <li>Purchase quantities include standard wastage. GST is applied per material at the rates shown.</li>
          <li>
            {withLabour
              ? `Labour is included: ${formatIndian(labourDays, 0)} man-days from the labour norms (CPWD Analysis of Rates style) × trade day rates${toNumber(s.labour_overhead) ? `, plus ${s.labour_overhead_pct}% contractor margin` : ""}. Formwork, excavation, backfill, anti-termite, pile boring, electrical points and installed services are works rates that already include labour.`
              : "Scope is material cost only – labour is excluded, except where a works rate (formwork, excavation, electrical points, installed services) includes it."}
          </li>
          <li>Library items shown on drawings (furniture, vehicles, landscape) are for presentation and are not priced unless listed above.</li>
          {estimate.missing_rates.length > 0 && <li>No rate was available for: {estimate.missing_rates.map((m) => m.name).join(", ")}. These are excluded from the total.</li>}
          {estimate.issues
            .filter((i) => i.severity !== "info")
            .slice(0, 8)
            .map((i, k) => (
              <li key={k}>{i.message}</li>
            ))}
        </ol>
        <div className="mt-16 grid grid-cols-3 gap-6 text-[9pt]">
          {["Prepared by", "Checked by", "Approved by"].map((r) => (
            <div key={r}>
              <div className="h-16 border-b border-zinc-400" />
              <p className="mt-1.5 font-semibold">{r}</p>
              <p className="text-zinc-500">Name, signature & date</p>
            </div>
          ))}
        </div>
        <p className="mt-16 text-center text-[8pt] text-zinc-400">
          Generated by {APP_NAME} on {date(new Date().toISOString())} · Ref. {ref}
        </p>
      </section>
    </div>
  );
}
