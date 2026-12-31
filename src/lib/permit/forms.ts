// The forms of the Model Building Bye-Laws 2016, filled in from the project.
// The wording is the official one; what is not known stays a dotted line, to be
// written by hand. Nothing here is signed by the app.
import { esc, openPage } from "@/lib/structure/sheet";
import { formatDate } from "@/lib/format";
import { num, type Facts, type Setup, type Step } from "./types";

export interface FormInfo {
  id: string;
  no: string;
  title: string;
  text: string;
  /** Who signs. */
  by: string;
  when: "apply" | "build";
  stamp?: boolean;
}
export const FORMS: FormInfo[] = [
  { id: "a", no: "A", title: "Application for the permit", text: "The letter that comes with the drawings, in two copies.", by: "Owner and architect", when: "apply" },
  { id: "a1", no: "A-1", title: "Statement of the proposal", text: "Areas, height, setbacks and parking against the limits, with the certificate.", by: "Owner and architect", when: "apply" },
  { id: "a2", no: "A-2", title: "Specifications of the building", text: "Use, floor areas, water, toilets and materials.", by: "Architect or engineer", when: "apply" },
  { id: "a3", no: "A-3", title: "Certificate of supervision", text: "The professional answers for the work on site.", by: "Architect or engineer", when: "apply" },
  { id: "a5", no: "A-5", title: "Affidavit of the professional", text: "18 statements about the plot, the title and the drawings.", by: "Architect, before a notary", when: "apply", stamp: true },
  { id: "b", no: "B", title: "Undertaking for road widening", text: "Only when the master plan makes your road wider.", by: "Owner, before a notary", when: "apply", stamp: true },
  { id: "a10", no: "A-10", title: "Plinth level reached", text: "Tells the office before work goes on above the plinth.", by: "Architect or engineer", when: "build" },
  { id: "a12", no: "A-12", title: "Notice of completion", text: "Asks for the occupancy certificate.", by: "Owner", when: "build" },
];

/** Words typed by the user, or a dotted line. */
const gap = (v: string | number | null | undefined, wide = 34) => (v !== null && v !== undefined && String(v).trim() ? `<b>${esc(String(v).trim())}</b>` : `<i style="min-width:${wide}mm"></i>`);
const list = (rows: string[], start = 1) => `<ol start="${start}">${rows.map((r) => `<li>${r}</li>`).join("")}</ol>`;
const table = (head: string[], rows: (string | null)[][]) => `<table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="n"' : ""}>${c ?? ""}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

const ROLE: Record<string, string> = { architect: "Architect", engineer: "Engineer", supervisor: "Supervisor" };

function body(id: string, f: Facts, s: Setup, steps: Step[]): string {
  const I = (k: string) => s.ids[k];
  const [o, a] = [s.owner, s.architect];
  const role = ROLE[a.role] ?? "Architect/Engineer/Supervisor";
  const plotNo = I("plot_no") || I("survey_no");
  const place = I("address") || [I("layout"), I("village"), I("ward") && `Ward ${I("ward")}`, I("taluk"), I("district")].filter(Boolean).join(", ");
  const ok = steps.findLast((e) => e.kind === "approved");
  const fee = [I("fee_receipt"), I("fee_date")];
  const to = (who: string) => `<p>To<br>${who}<br>${gap(I("authority"), 70)}</p>`;
  const signs = (x: string, y: string) => `<div class="two"><div>${x}</div><div>${y}</div></div>`;
  const sign = (head: string, name: string, more: [string, string][]) => `<div class="sign"><span></span>${head}<br>Name (in block letters): ${gap(name.toUpperCase(), 44)}${more.map(([k, v]) => `<br>${k}: ${gap(v, 44)}`).join("")}<br>Dated: ${gap("", 30)}</div>`;
  const owner = sign("Signature of the owner(s)", o.name, [["Address", o.address]]);
  const pro = sign(`Signature of the registered ${role}`, a.name, [["Registration no.", a.number], ["Address", a.address]]);
  const L = f.limits;
  const t = f.totals;
  const storeys = f.floors.flatMap((x) => x.storeys.map((q) => ({ name: q.name, number: q.number, area: x.areas.covered, rooms: x.rooms })));
  const say = (v: number | null, unit = "", d = 2) => (v === null ? "" : `${num(v, d)}${unit}`);

  switch (id) {
    case "a":
      return `<p class="note">To be submitted in duplicate</p><h2>Form for application to erect, re-erect or to make material alteration in any place in a building</h2>
${to("Commissioner/Vice Chairman/Secretary, Development Authority")}
<p>Sir,</p>
<p>I hereby give notice on behalf of Shri/Smt ${gap(o.name, 60)} (owner) that the owner intends to erect/demolish or make alteration in the building number or to on/in Plot No ${gap(plotNo)} Block No ${gap(I("block"), 22)} House No ${gap(I("house_no"), 22)} situated at ${gap(place, 80)} Scheme ${gap(I("layout"), 44)} and in accordance with the building Bye-law No ${gap("", 30)} and I forward herewith, the following plans and specification duly signed by me and by the owner.</p>
${list(["Site plan", "Building Plan", "Service Plan", "Parking and circulation plan", "Landscape Plan", "General Specifications (in attached form)", "Ownership Title (Lease/Conveyance/Sale Deed, etc)", "Other document, as required"]).replace("<ol", '<ol class="short"')}
<p>ii) The building plan has been prepared strictly as per the approved building Byelaws and relevant IS Codes / provisions of NBC. The construction shall be carried out in accordance with the building plan and I shall be completely accountable for any lapse on my part up to within 6 months after obtaining completion certificate of the building.</p>
<p>iii) The Building permit fee as required under bye-laws 2.13 has been deposited vide receipt No ${gap(fee[0], 30)} dated ${gap(fee[1], 26)} (Photocopy enclosed).</p>
<p>iv) I am aware that in the event of building being constructed in violation of the sanctioned building plan approval, the Authority shall have the right to take action against me as it may deem fit including referring the matter to concerned professional and statutory councils for taking disciplinary action against me.</p>
${signs(owner, pro)}<p>Encl: As stated above</p>`;

    case "a1": {
      const at = (n: number) => storeys.filter((q) => q.number === n);
      const sum = (n: number) => { const q = at(n); return q.length ? num(q.reduce((x, y) => x + y.area, 0)) : "nil"; };
      const above = storeys.filter((q) => q.number > 3);
      const height = L.height_without_stilt ? (f.heights.without_stilt ?? f.heights.roof) : f.heights.roof;
      const cover = L.cover.value === null ? "" : `${num((L.cover.value / 100) * f.plot.area)} (${num(L.cover.value)} %)`;
      const parks = f.marks.filter((m) => m.kind === "car").length;
      return `<h2>Statement of the proposal and certificate by the owner and registered architect</h2>
<p>Classification of the Proposal (To erect/re-erect/demolition): <b>To erect</b></p>
<p>Scheme/Colony ${gap(I("layout"), 50)} Plot No. ${gap(plotNo)}<br>Plot Area ${gap(num(f.plot.area))} sq.mt. &nbsp; Size (in meter) ${gap(`${num(f.plot.width)} × ${num(f.plot.depth)}`)}</p>
<h3>Area statement</h3>
${table(["Description", "Permissible sq.mt.", "Proposed sq.mt.", "Remarks"], [
  ["Max. Ground coverage", cover, `${num(t.ground)} (${num(t.cover)} %)`, ""],
  ["Basement", "", sum(-1), ""], ["Ground Floor", "", sum(0), ""], ["First Floor", "", sum(1), ""], ["Second Floor", "", sum(2), ""], ["Third Floor", "", sum(3), ""],
  ...above.map((q) => [esc(q.name), "", num(q.area), ""]),
  ["Total Floor area", L.far.value === null ? "" : num(L.far.value * f.plot.area), num(t.counted), "Area counted for the floor area ratio"],
  ["Floor Area Ratio", say(L.far.value), num(t.far, 2), ""], ["No. of Dwelling Units", "", String(t.units), ""], ["Maximum height (in meters)", say(L.height.value), num(height), L.height_without_stilt && f.heights.without_stilt !== null ? "Without the stilt floor" : ""],
])}
${table(["Setbacks", "As per approved Layout plan (mt.)", "Proposed (mt.)"], [["Front", 0], ["Rear", 2], ["Left", 3], ["Right", 1]].map(([n, k]) => { const have = f.spaces.find((q) => q.side === k)?.have; return [String(n), say(L.setbacks[k as number].value), have === null || have === undefined ? "" : num(have)]; }))}
<h3>Parking (for above 250 sq.mt)</h3>
${table(["Equivalent Car Space", "Open Parking @ 23 sq.mt per ECS", "Ground Floor covered parking @ 28 sq.mt per ECS", "Basement parking @ 32 sq.mt per ECS", "Total (sq.mt)"], [[`${say(L.cars.value, "", 0) || "&nbsp;"} asked for, ${parks} shown`, "", "", "", ""]])}
<h3>ii) Fee &amp; Charges</h3>
${table(["", "Rs"], [["a) Building permit fee", ""], ["b) Use of City Infrastructure Charges", ""], ["c) Additional floor space charges (provisional)", ""], ["d) Peripheral charges (provisional) only for Group IV CHBS", ""], ["e) Any other charges (please specify)", ""], ["Total amount (as per the details above)", ""]]).replace("<table", '<table class="fees"')}
<p>Receipt No ${gap(fee[0], 40)} Dated ${gap(fee[1], 30)}</p>
<h3>We hereby certify that</h3>
${list([
  "The plot in question forms part of the approved layout plan and its location size and area conform to the approved layout plan and lease/sale deed/NOC of the lease Administration Branch of concerned Development Authority.",
  "Plot is lying vacant and no construction shall be started before sanction.",
  "The plot is free from all encumbrances (owner responsibility).",
  `The period of construction valid up to ${gap(I("lease_until"), 30)} As per the lease condition / further extension of time for construction granted by the lessor is valid up to ${gap("", 30)} Time construction obtained from the lease Administration Branch, Concerned Development Authority.`,
  "Size of each dwelling unit is not more than 300 sq.mt.",
])}
${signs(owner, pro)}
<h3>Authority Letter</h3><p>I hereby authorize Mr./Mrs. ${gap("", 60)} to collect the sanction whose signature is verified below.</p>
<div class="two"><div class="sign"><span></span>Specimen signature of Mr./Mrs. ${gap("", 30)}</div><div class="sign"><span></span>Signature of the owner(s)/Registered Architect<br>Date: ${gap("", 30)}</div></div>`;
    }

    case "a2": {
      const count = (kinds: string[]) => storeys.reduce((n, q) => n + q.rooms.filter((r) => kinds.includes(r.kind)).length, 0);
      const wet = (k: string[]) => storeys.reduce((n, q) => n + q.rooms.filter((r) => r.wet && k.includes(r.wet)).length, 0);
      const use = { commercial: "Shop or office", mixed: "Residence with shop or office", flats: "Residence, flats" }[f.usage] ?? "Residence";
      const mats: [string, string][] = [["Walls", "walls"], ["Columns", "columns"], ["Foundations", "foundations"], ["Roof", "roof"], ["Floors", "floors"]];
      return `<h2>Form for specifications of proposed building</h2>
<p>The purpose (Residence, Office, Restaurant, Hotel, Dharmshala, School, Hostel, Cinema, Shop, Factory, Others) for which it is intended to be used: ${gap(use)}</p>
<p>Details of coverage on respective floor are given below:</p>
${table(["Floor", "Existing (sq.mt)", "Proposed (sq.mt)", "Total (sq.mt)"], [...storeys.map((q) => [esc(q.name), "nil", num(q.area), num(q.area)]), ["<b>Total</b>", "nil", `<b>${num(t.covered)}</b>`, `<b>${num(t.covered)}</b>`]])}
<p>a) Approximate number of inhabitants proposed to be accommodated ${gap(I("people"), 30)}</p>
<p>b) The number of latrines, Urinals, Kitchens, Baths to be provided: ${gap([[wet(["wc", "both"]), "latrine"], [Number(I("urinals")) || 0, "urinal"], [count(["kitchen"]), "kitchen"], [wet(["bath", "both"]), "bath"]].map(([n, w]) => `${n} ${w}${n === 1 ? "" : "s"}`).join(", "))}</p>
<p>c) The source of water to be used in the construction ${gap(I("site_water"), 80)}</p>
<p>d) Distance from public sewer ${gap(I("sewer_distance") ? `${I("sewer_distance")} m` : "", 40)}</p>
<p>e) The materials to be used in construction</p>
${table(["Part", "Material (type and grade)"], mats.map(([n, k]) => [n, I(`mat_${k}`) ? `<b>${esc(I(`mat_${k}`))}</b>` : "&nbsp;"]))}
${signs("", pro)}`;
    }

    case "a3":
      return `<h2>Form for supervision</h2>${to("The Commissioner/Vice-Chairman/Secretary, Development Authority")}
<p>Sir,</p><p>I hereby certify that erection/re-erection demolition or material alteration in / of Building No ${gap(I("house_no"), 22)} on / in ${gap("", 30)} Plot No ${gap(plotNo)} in Block No ${gap(I("block"), 22)} situated at ${gap(place, 80)} scheme ${gap(I("layout"), 44)} shall be carried out under my supervision and I certify that all the materials (type &amp; Grade) and workmanship of the work shall be generally in accordance with the general specification submitted along with and the work shall be carried out according to the sanctioned plans which also included the services like drainage, sanitary, water supply, and electrical.</p>
${signs("", pro)}`;

    case "a5":
      return `<p class="note">On non-judicial stamp paper of the amount the authority prescribes, attested by a Notary Public/Metropolitan Magistrate. Print this text on the stamp paper.</p><h2>Affidavit-cum-undertaking</h2>
<p>I ${gap(a.name, 60)} son/daughter of ${gap("", 50)} ${role} by profession having office at ${gap(a.address, 80)} Do hereby solemnly affirm and declare as under:</p>
${list([
  `That I am a Licensed Architect/Engineer/Supervisor/Plumber duly registered with the Authority vide registration No. ${gap(a.number, 40)}`,
  `That I have been engaged as a Competent professional as per Appendix ‘E’ of the Bye-Laws for preparing the building plans and to supervise construction in respect of Plot No ${gap(plotNo)} Block No ${gap(I("block"), 22)} situated at ${gap(place, 80)}`,
  "That I have prepared the building plans in respect of the aforesaid plot.",
  "That I have studied the layout plan of the colony and gone through the instructions, policy decisions and other relevant documents in respect of the plot and colony.",
  "That I have personally inspected the site. The plot under proposal forms part of the approved layout plan with respect to its location, size shape and area of the plot and proposed land use is also in conformity with the approved layout plan. The plot has been demarcated at site and the size, shape and area of plot available at site tallies with the approved layout plan.",
  "That the ownership documents are in the shape of registered sale-deed/lease-deed in favour of the applicants and have been thoroughly examined and the ownership in favour of the applicant is in order.",
  "That there is no construction in existence at the plot and no construction shall be started before sanction of the building plans.",
  "That there is no encroachment on the Municipal land/road/other property and road widths as shown in the layout plan are available at site.",
  `That the proposal are in conformity with the terms and condition of lease deed which is still valid and period of construction as per lease-deed and the extension granted by the lessor is valid up to ${gap(I("lease_until"), 30)}`,
  "That the proposal have been prepared strictly in accordance with the Building Bye-laws rules regulation and practice of the department and no misinterpretation on inference of provision of Building Bye-Law has been done while preparing the plans. The construction shall be carried out strictly in accordance with the sanctioned building plans and in case any deviation is carried out, I shall inform the concerned Authority within 48 hours.",
  "That in case the owner dispenses with my services at any stage whatsoever, I shall inform the concerned Authority within 48 hours.",
  "That the size of each dwelling unit is not more than 300 sq. mt.",
  "That mandatory setbacks have been proposed and shall be maintained in accordance with the setbacks marked in the layout plan/Master Plan.",
  "That before submission of the proposal, necessary information/clarification have been obtained from the concerned department of the concerned Authority. The plot is safe and is not affected in any scheme or the road widening. Building activities for residential use are allowed with number of storeys as per approved layout plan.",
  "That no development/additional development/deficiency charges are payable, against this plot (in case development/additional development/deficiency charges are payable then its details be given in the separate para)",
  "That no non-compoundable deviations shall be carried out during the course of construction.",
  "That nothing has been concealed and no misrepresentation has been made while preparing and submitting the building plans.",
  "That in case anything contrary to the above is found or established at any stage, the concerned Authority shall be at liberty to take any action as it may deem fit including revocation of sanction of building plans and debarring me for submission of building plans with the Authority under the scheme and also lodge a complaint with the Council of Architecture for appropriate action.",
])}
<div class="sign right"><span></span>Deponent</div>
<h3>Verification</h3><p>I the above named deponent do hereby verify at ${gap("", 40)} on this ${gap("", 14)} of ${gap("", 30)} 20${gap("", 8)} that contents of the above affidavit are true and correct to my knowledge. No part of it is false and nothing has been concealed there from.</p>
<div class="sign right"><span></span>Deponent</div>`;

    case "b":
      return `<p class="note">On stamp paper of the amount the authority prescribes, before a notary.</p><h2>Affidavit/Undertaking (for handing over land required for road widening)</h2>
<p>That I/We have submitted building plans for construction of building on plot No ${gap(plotNo)} Block No ${gap(I("block"), 22)} located at ${gap(place, 80)} to the ${gap(I("authority"), 60)} under Sanction ${gap("", 30)} of the ${gap("", 40)} Act for favour of sanction.</p>
<p>I/We undertake to hand over the land required for road widening as shown on site plan to concerned Authority free of cost as and when asked by ${gap(I("authority"), 50)} to do so.</p>
<p>I/We have already understood that the ${gap(I("authority"), 50)} is granting sanction on the basis of my undertaking.</p>
<p>If I/We fail to do so, the sanction so accorded shall be revoked and construction done as consequence thereof shall be deemed to have done unauthorisedly and shall be actionable u/s ${gap("", 20)} of the ${gap("", 40)} Act.</p>
<div class="sign right"><span></span>Deponent<br>${gap(o.name, 50)}</div>
<h3>Verification</h3><p>I/We verify that the contents of the above undertaking are correct to the best of my knowledge and belief and nothing material has been concealed there from.</p><div class="sign right"><span></span>Deponent</div>`;

    case "a10":
      return `<h2>Information for intimation of completion of work up to plinth level</h2>${to("The Authority")}<p>Sir,</p>
<p>The construction up to plinth/column up to plinth level has been completed in Building No ${gap(I("house_no"), 22)} on/in Plot No ${gap(plotNo)} Scheme No ${gap(I("layout"), 40)} Road/Street ${gap(s.roads.find((r) => r.side === 0)?.name, 40)} Ward ${gap(I("ward"), 22)} in accordance with your permission No ${gap(ok?.number, 40)} dated ${gap(ok && formatDate(ok.on_date), 26)} under my supervision and in accordance with the sanctioned plan.</p><p>Yours faithfully,</p>${signs("", pro)}`;

    case "a12":
      return `<p class="note">To be submitted along with prescribed fee for notice of completion and other relevant documents</p><h2>Form of notice of completion</h2>${to("The Authority")}<p>Dear Sir,</p>
<p>I/We hereby give notice that I/We have completed the erection of building/execution of the works in Plot No ${gap(plotNo)} Block No ${gap(I("block"), 22)} Scheme ${gap(I("layout"), 40)} situated at ${gap(place, 80)} in pursuance of the sanction granted by the Authority vide File No ${gap(ok?.number, 40)} dated ${gap(ok && formatDate(ok.on_date), 26)} I/We are enclosing all reports of the Authority inspection carried out during construction period.</p>
<p>2. Permission to occupy or use the building may be granted.</p><p>Yours Faithfully,</p>${signs(owner, "")}<p>Encl: As above</p>`;
  }
  return "";
}

/** One or several forms in a new tab, A4, ready to print. */
export function printForms(ids: string[], f: Facts, s: Setup, steps: Step[]) {
  openPage(formsHtml(ids, f, s, steps));
}

export function formsHtml(ids: string[], f: Facts, s: Setup, steps: Step[]) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Forms for the building permit</title><style>
@page{size:A4;margin:18mm 18mm 16mm}*{box-sizing:border-box}body{margin:0;background:#e5e7eb;font:11pt/1.5 "Times New Roman",Times,serif;color:#111}
section{width:210mm;min-height:297mm;margin:8mm auto;padding:18mm;background:#fff;box-shadow:0 4px 24px rgba(0,0,0,.15);break-after:page}
.head{display:flex;justify-content:space-between;font-size:9pt;color:#444;border-bottom:.3mm solid #111;padding-bottom:2mm;margin-bottom:6mm}.head b{font-size:12pt;color:#111}
h2{font-size:13.5pt;line-height:1.3;text-align:center;margin:0 0 6mm}h3{font-size:11.5pt;margin:5mm 0 2mm;break-after:avoid}p{margin:0 0 3mm}ol{margin:0 0 3mm;padding-left:7mm}li{margin-bottom:1.4mm;break-inside:avoid}
b{font-weight:700}i{display:inline-block;border-bottom:.35mm dotted #111;height:1em;vertical-align:baseline}
table{width:100%;border-collapse:collapse;margin:0 0 4mm;font-size:10pt;break-inside:avoid}th,td{border:.2mm solid #111;padding:1.2mm 2mm;text-align:left;vertical-align:top}th{font-weight:700;background:#f1f1ee}td.n{font-variant-numeric:tabular-nums}
ol.short{columns:2;column-gap:10mm}.fees td.n{width:45mm}.note{font-size:9.5pt;text-align:center}.two{display:grid;grid-template-columns:1fr 1fr;gap:10mm;margin-top:6mm;break-inside:avoid}.sign{font-size:10pt;break-inside:avoid}.sign span{display:block;height:15mm;border-bottom:.3mm solid #111;margin-bottom:1.5mm}.right{width:70mm;margin:4mm 0 4mm auto}
@media print{body{background:#fff}section{width:auto;min-height:0;margin:0;padding:0;box-shadow:none}section:last-of-type{break-after:auto}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body>${ids.map((id) => { const q = FORMS.find((x) => x.id === id)!; return `<section><div class="head"><b>Appendix “${q.no}”</b><span>Model Building Bye-Laws 2016</span></div>${body(id, f, s, steps)}</section>`; }).join("")}<script>window.onload=()=>setTimeout(()=>window.print(),300)</script></body></html>`;
}
