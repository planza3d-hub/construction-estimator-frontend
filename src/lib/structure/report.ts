// The design report: what was assumed, how the loads were found, and every
// check of every member. For the engineer who signs and the office that approves.
import { barText, builtArea, levelText, members, meshText, num, passes, totalConcrete, totalSteel } from "./read";
import { covers } from "./rebar";
import { esc, openPage, type Meta } from "./sheet";
import type { Check, Design, Pick } from "./types";

const GROUPS: { kind: Pick["kind"]; title: string; words: string }[] = [
  { kind: "footing", title: "Footings", words: "Size from the unfactored loads and the net safe bearing capacity. Depth from bending, one-way shear and punching with factored loads (IS 456 cl. 34)." },
  { kind: "column", title: "Columns", words: "Every load combination at both ends of each storey is compared with the strength of the real section, found from its strains (IS 456 cl. 38 and 39). Slenderness adds moment as in clause 39.7." },
  { kind: "beam", title: "Beams", words: "Moments and shears are the largest of all load combinations along the beam (IS 456 cl. 38, 40 and Annex G). Deflection by the span to depth ratio (cl. 23.2)." },
  { kind: "slab", title: "Slabs", words: "Moments from the coefficients of IS 456 Annex D for two-way slabs and of Table 12 for one-way slabs." },
  { kind: "ledge", title: "Projections", words: "Cantilever slabs with their steel at the top." },
  { kind: "stair", title: "Stairs", words: "Flight and landing span together between the beams at both ends (IS 456 cl. 33)." },
];

const COMBINATIONS = [
  ["1.5 (DL + LL)", "IS 456 Table 18"],
  ["1.2 (DL + LL ± EL)", "IS 1893-1 cl. 6.3.2"],
  ["1.5 (DL ± EL)", "IS 1893-1 cl. 6.3.2"],
  ["0.9 DL ± 1.5 EL", "IS 1893-1 cl. 6.3.2"],
  ["1.2 (DL + LL ± WL)", "IS 456 Table 18"],
  ["1.5 (DL ± WL)", "IS 456 Table 18"],
  ["0.9 DL ± 1.5 WL", "IS 456 Table 18"],
];

const value = (v: number) => (Math.abs(v) >= 1000 ? num(v) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(3).replace(/\.?0+$/, "") || "0");
const row = (c: Check) => `<tr class="${passes(c) ? "" : "bad"}"><td>${esc(c.name)}</td><td>${esc(c.clause)}</td><td class="n">${value(c.demand)}</td><td class="n">${value(c.limit)}</td><td>${esc(c.unit)}</td><td class="n">${c.detail ? "" : `${Math.round(c.ratio * 100)} %`}</td><td class="n">${passes(c) ? "OK" : "FAILS"}</td></tr>`;
const table = (head: string[], rows: (string | number)[][], right: number[] = []) => `<table><thead><tr>${head.map((h, i) => `<th${right.includes(i) ? ' class="n"' : ""}>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${right.includes(i) ? ' class="n"' : ""}>${esc(String(c))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

/** The steel of a member in one line. */
export function steelOf(d: Design, p: Pick): string {
  if (p.kind === "beam") {
    const b = d.beams.find((x) => x.id === p.id)!.design;
    const more = (x: typeof b.left, w: string) => (x ? ` + ${barText(x)} ${w}` : "");
    return `Top ${barText(b.top)}${more(b.left, "left")}${more(b.right, "right")}; bottom ${barText(b.bottom)}${more(b.middle, "middle")}; links ${b.links.legs}-leg ${b.links.dia}Ø @ ${b.links.end}/${b.links.middle}`;
  }
  if (p.kind === "column") {
    const c = d.columns.find((x) => x.id === p.id)!;
    const s = c.storeys.find((x) => x.floor === p.floor) ?? c.storeys[0];
    const n = 2 * s.design.cage.nx + 2 * (s.design.cage.ny - 2) - 4;
    return `4-${s.design.cage.corner}Ø${n ? ` + ${n}-${s.design.cage.side}Ø` : ""} (${s.design.percent.toFixed(2)} %); ties ${s.design.ties.dia}Ø @ ${s.design.ties.end}/${s.design.ties.middle}`;
  }
  if (p.kind === "slab") {
    const s = d.slabs.find((x) => x.id === p.id)!.design!;
    return `Bottom ${meshText(s.short_bottom)} short, ${meshText(s.long_bottom)} long; top ${meshText(s.short_top)}, ${meshText(s.long_top)}`;
  }
  if (p.kind === "ledge") return `Top ${meshText(d.ledges.find((x) => x.id === p.id)!.design.top)}`;
  if (p.kind === "stair") return `Main ${meshText(d.stairs.find((x) => `st${x.storey}` === p.id)!.main)}`;
  const f = d.footings.find((x) => x.id === p.id)!.design;
  return `Bottom ${meshText(f.bottom_x)} along X, ${meshText(f.bottom_y)} along Y${f.top_x ? `; top ${meshText(f.top_x)}, ${meshText(f.top_y)}` : ""}`;
}

export function reportHtml(d: Design, m: Meta): string {
  const all = members(d);
  const L = d.lateral;
  const b = d.basis;
  const c = covers(d);
  const worst = (k: string) => Math.max(0, ...all.filter((x) => x.pick.kind === k).map((x) => x.used));
  let n = 0;
  const h = (t: string) => `<h2>${++n}. ${esc(t)}</h2>`;
  const parts = [
    `<header><p class="co">${esc(m.company)}</p><h1>Structural design report</h1><p class="pr">${esc(m.project)}</p>
    <dl><dt>Client</dt><dd>${esc(m.client || "–")}</dd><dt>Place</dt><dd>${esc(m.place || "–")}</dd><dt>Revision</dt><dd>R${m.revision}, ${esc(m.date)}</dd><dt>Building</dt><dd>${d.floors.length - 1} storey${d.floors.length > 2 ? "s" : ""}, ${num(builtArea(d))} m² of slab, ${d.columns.length} columns</dd></dl>
    ${m.approved ? `<div class="stamp ok"><b>Approved by ${esc(m.approved.engineer)}</b><br>Registration ${esc(m.approved.registration)}, ${esc(m.approved.date)}<br><br>Signature: ______________________________</div>` : `<div class="stamp"><b>Preliminary – not for construction</b><br>A licensed structural engineer has to check, correct and sign this design first.</div>`}</header>`,
    h("Result"),
    `<p>${d.ok ? `All ${num(d.balance.checks)} checks of ${num(d.balance.members)} members pass.` : "<b>Some members do not pass. See the remarks.</b>"} The frame was solved in space with ${d.balance.combinations} load combinations; sizes settled after ${d.balance.rounds} round${d.balance.rounds > 1 ? "s" : ""}.</p>`,
    table(["Proof of balance", "Applied", "Given back by the ground"], [["All dead and live load, kN", num(d.balance.applied, 1), num(d.balance.reactions, 1)], ["Wind along X and Y, kN", num(d.balance.sideways, 1), num(d.balance.sideways_reactions, 1)]], [1, 2]),
    table(["Members", "Number", "Largest use of strength"], GROUPS.map((g) => [g.title, all.filter((x) => x.pick.kind === g.kind).length, `${Math.round(worst(g.kind) * 100)} %`]).filter((r) => r[1]), [1, 2]),
    d.remarks.length ? `<h3>Remarks</h3><ul>${d.remarks.map((r) => `<li><b>${{ stop: "Solve", look: "Look at", note: "Note" }[r.weight]}:</b> ${esc(r.text)}</li>`).join("")}</ul>` : "",
    h("Design values"),
    table(["Value", "Taken as", "Source", "Clause"], b.items.map((i) => [i.label, i.text, { engineer: "Engineer", project: "Project", code: "Code" }[i.source], i.clause])),
    `<p>Clear cover: footings ${c.footing} mm, columns ${c.column} mm, beams ${c.beam} mm, slabs ${c.slab} mm. Partial safety factors: concrete 1.5, steel 1.15 (IS 456 cl. 36.4.2).</p>`,
    b.items.some((i) => i.confirm) ? `<h3>To confirm for this site</h3><ul>${b.items.filter((i) => i.confirm).map((i) => `<li><b>${esc(i.label)}, ${esc(i.text)}.</b> ${esc(i.confirm!)}</li>`).join("")}</ul>` : "",
    h("Loads"),
    `<p>Concrete 25 kN/m³. Weight of members from their real size. Outer, inner and thin walls: ${b.masonry.map((v) => v.toFixed(1)).join(", ")} kN/m³, with plaster. Water tank and stairs as listed in the design values.</p>`,
    table(["Live load in rooms (IS 875-2 Table 1)", "kN/m²"], [...Object.entries(b.live).map(([k, v]) => [k.replace(/_/g, " ").replace(/^./, (x) => x.toUpperCase()), v.toFixed(2)]), ["Roof", b.roof_live.toFixed(2)]], [1]),
    table(["Load combinations", "Clause"], COMBINATIONS),
    `<p>Earthquake acts along X and Y, each with 30 % of the other. The centre of mass is moved by 5 % of the width of the floor to either side (cl. 7.8.2).${b.zone >= 4 ? " Projections also carry vertical shaking, as zones IV and V ask for." : ""}</p>`,
    h("Earthquake and wind"),
    table(["", "Along X", "Along Y"], [["Seismic weight, kN", num(L.weight, 1), num(L.weight, 1)], ["Natural period, s", L.period[0].toFixed(3), L.period[1].toFixed(3)], ["Horizontal coefficient Ah", L.ah[0].toFixed(5), L.ah[1].toFixed(5)], ["Base shear, kN", num(L.base[0], 1), num(L.base[1], 1)], ...(L.dynamic ? [["Base shear of the response spectrum, kN", num(L.base_dynamic[0], 1), num(L.base_dynamic[1], 1)]] : []), ["Wind at the base, kN", num(L.wind_base[0], 1), num(L.wind_base[1], 1)]], [1, 2]),
    `<p>${esc(L.method.replace(/\.$/, ""))}. Least base shear ${(L.least * 100).toFixed(1)} % of the weight (IS 1893-1 Table 7).</p>`,
    table(["Level m", "Weight kN", "Force X kN", "Force Y kN", "Shear X kN", "Shear Y kN", "Drift X", "Drift Y"], [...L.floors].reverse().map((f) => [levelText(d.floors[f.level]?.level ?? f.height), num(f.weight, 1), num(f.x, 1), num(f.y, 1), num(f.shear_x, 1), num(f.shear_y, 1), f.drift_x.toFixed(5), f.drift_y.toFixed(5)]), [0, 1, 2, 3, 4, 5, 6, 7]),
    `<p>Drift is limited to 0.004 of the storey height (IS 1893-1 cl. 7.11.1).${L.irregular.length ? ` Regularity: ${esc(L.irregular.join("; "))}.` : " No irregularity of plan or height was found."}</p>`,
    L.modes.length ? table(["Mode", "Period s", "Mass along X", "Mass along Y"], L.modes.slice(0, 12).map((q, i) => [i + 1, q.period.toFixed(3), `${(q.mass_x * 100).toFixed(1)} %`, `${(q.mass_y * 100).toFixed(1)} %`]), [0, 1, 2, 3]) : "",
    ...GROUPS.filter((g) => all.some((x) => x.pick.kind === g.kind)).map(
      (g) =>
        `<section class="new">${h(g.title)}<p>${esc(g.words)}</p>${all
          .filter((x) => x.pick.kind === g.kind)
          .map((x) => `<div class="m"><h4>${esc(x.title)} <span>${esc(x.size)} · ${esc(x.where)}</span><em class="${x.ok ? "" : "bad"}">${Math.round(x.used * 100)} %</em></h4><p class="st">${esc(steelOf(d, x.pick))}</p><table><thead><tr><th>Check</th><th>Clause</th><th class="n">Value</th><th class="n">Limit</th><th>Unit</th><th class="n">Used</th><th class="n"></th></tr></thead><tbody>${x.checks.map(row).join("")}</tbody></table></div>`)
          .join("")}</section>`,
    ),
    `<section class="new">${h("Quantities")}${table(["Part", "Concrete m³", "Steel kg", "Forms m²"], [...d.volumes.filter((v) => v.concrete > 0).map((v) => [v.part, v.concrete.toFixed(2), num(v.steel), num(v.formwork, 1)]), ["Total", totalConcrete(d).toFixed(2), num(totalSteel(d)), num(d.volumes.reduce((s, v) => s + v.formwork, 0), 1)]], [1, 2, 3])}</section>`,
    h("What this design does not cover"),
    "<ul><li>Piles, walls that hold back soil, shear walls, steel structures and load-bearing masonry.</li><li>Strap footings at the edge of the plot, uplift by ground water, soil that swells or may turn liquid.</li><li>The lift room, the stair top and the tank stand on the roof: their weight is in, their members are not designed.</li><li>Fire, blast and loads during building.</li></ul>",
  ];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(m.project)} – structural design report R${m.revision}</title><style>
@page{size:A4;margin:16mm 14mm 16mm}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font:9.5pt/1.45 Arial,Helvetica,sans-serif;color:#14181c;max-width:182mm;margin:10mm auto;background:#fff}
header{border-top:3mm solid #f7ce51;padding-top:8mm;margin-bottom:8mm}.co{font-weight:700;margin:0}h1{font-size:25pt;line-height:1.1;margin:3mm 0 1mm;letter-spacing:-.02em}.pr{font-size:14pt;margin:0 0 5mm;color:#4b5259}
dl{display:grid;grid-template-columns:26mm 1fr;gap:1mm 4mm;margin:0 0 5mm}dt{color:#6a7178}dd{margin:0;font-weight:700}
.stamp{border:.6mm solid #c0392b;background:#fdf1ef;color:#7d2d24;padding:3.5mm 4mm}.stamp.ok{border-color:#1d7a46;background:#eef8f1;color:#14512f}
h2{font-size:13.5pt;margin:8mm 0 2mm;border-bottom:.5mm solid #14181c;padding-bottom:1mm;break-after:avoid}h3{font-size:10.5pt;margin:4mm 0 1mm;break-after:avoid}
table{width:100%;border-collapse:collapse;margin:2mm 0 4mm;font-size:8.3pt}th{background:#ebece7;text-align:left;padding:1mm 1.6mm;border-bottom:.3mm solid #14181c}td{padding:.75mm 1.6mm;border-bottom:.15mm solid #d5d8d3;vertical-align:top}.n{text-align:right;white-space:nowrap}thead{display:table-header-group}tr{break-inside:avoid}
.m{break-inside:avoid;margin-bottom:4mm}.m table{margin:1mm 0 0;font-size:7.6pt}.m td{padding:.4mm 1.4mm}.m th{padding:.5mm 1.4mm;font-weight:600}h4{font-size:10pt;margin:0;display:flex;gap:2mm;align-items:baseline}h4 span{font-weight:400;color:#5d646b;font-size:8.3pt;flex:1}h4 em{font-style:normal}.st{margin:0;font-size:8.3pt;color:#1b5cb0}.bad,.bad td{color:#c0392b;font-weight:700}
ul{margin:1mm 0 3mm;padding-left:5mm}li{margin-bottom:.8mm}.new{break-before:page}
@media screen{html{background:#e5e7eb}body{padding:16mm 14mm;max-width:210mm;box-shadow:0 4px 24px rgba(0,0,0,.15)}}
</style></head><body>${parts.join("")}</body></html>`;
}

export function printReport(d: Design, m: Meta) {
  openPage(reportHtml(d, m).replace("</body>", "<script>window.onload=()=>setTimeout(()=>window.print(),400)</script></body>"));
}

/** The bar bending schedule for a spreadsheet. */
export function barsCsv(d: Design): string {
  const q = (v: string | number) => (typeof v === "number" ? String(v) : `"${v.replace(/"/g, '""')}"`);
  const rows: (string | number)[][] = [["Part", "Member", "Bar", "Where", "Diameter mm", "Shape", "Sides mm", "Cutting length m", "Bars in one", "Members", "Total bars", "Total length m", "Weight kg"], ...d.bars.map((l) => [l.part, l.member, l.mark, l.what, l.dia, l.shape, l.sides.join(" + "), l.length, l.each, l.members, l.total, Math.round(l.total * l.length * 100) / 100, l.weight])];
  return `\uFEFF${rows.map((r) => r.map(q).join(",")).join("\r\n")}\r\n`;
}
