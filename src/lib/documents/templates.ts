// Ready papers. Wording is general trade practice in India, written for this
// software; legal and tax papers say on screen who should look at them.
import type { Cover, Kind, LookKey } from "./types";
import type { Role, RowKind } from "./smart";

export interface Ready {
  id: string;
  kind: Kind;
  name: string;
  about: string;
  look?: LookKey;
  cover?: Omit<Cover, "title" | "sub"> & { title: string; sub: string };
  html: string;
}

const HEAD: Record<Role, string> = { sr: "No.", what: "Description", hsn: "HSN / SAC", unit: "Unit", qty: "Qty", rate: "Rate (₹)", disc: "Disc. %", gst: "GST %", amount: "Amount (₹)", share: "Share %", text: "", add: "", nos: "Nos", len: "Length", wid: "Breadth", high: "Height" };
type Col = Role | [Role, string];
type Sum = [RowKind, string?];
/** A price table: columns, lines (without number and amount), sums. */
function table(cols: Col[], lines: (string[] | string)[], end: Sum[] = [], base?: string): string {
  const c = cols.map((x) => (Array.isArray(x) ? x : ([x, HEAD[x]] as [Role, string])));
  const own = c.filter(([r]) => r !== "sr" && !(r === "amount" && c.some(([q]) => q === "rate" || q === "share")));
  const row = (l: string[]) => `<tr data-kind="item">${c.map(([r, n]) => { const i = own.findIndex(([a, b]) => a === r && b === n); return `<td>${i < 0 ? "" : (l[i] ?? "")}</td>`; }).join("")}</tr>`;
  return `<table data-smart="1"${base ? ` data-base="${base}"` : ""}><tr>${c.map(([r, n]) => `<th data-role="${r}">${n}</th>`).join("")}</tr>${lines.map((l) => (typeof l === "string" ? `<tr data-kind="section"><td colspan="${c.length}">${l}</td></tr>` : row(l))).join("")}${end.map(([k, t]) => (k === "words" ? `<tr data-kind="words"><td colspan="${c.length}"></td></tr>` : `<tr data-kind="${k}"><td colspan="${c.length - 1}">${t}</td><td></td></tr>`)).join("")}</table>`;
}
const facts = (rows: [string, string][]) => `<table data-look="facts">${rows.map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join("")}</table>`;
const two = (a: string, b: string) => `<table data-look="bare"><tr><td>${a}</td><td>${b}</td></tr></table>`;
const who = (title: string, p: "client" | "party") => `<h4>${title}</h4><p><strong>{{${p}.name}}</strong></p><p>{{${p}.address}}</p><p>Phone {{${p}.phone}}</p>`;
const signs = (...s: string[]) => `<doc-signs data-slots="${s.join("|")}"></doc-signs>`;
const list = (...x: string[]) => `<ul>${x.map((t) => `<li><p>${t}</p></li>`).join("")}</ul>`;
const steps = (...x: string[]) => `<ol>${x.map((t) => `<li><p>${t}</p></li>`).join("")}</ol>`;
const US = "company:For {{company.name}}";
const GST: Sum[] = [["sub", "Sub total"], ["pct", "CGST 9%"], ["pct", "SGST 9%"], ["round", "Rounding"], ["total", "Total"], ["words"]];
const STAGES = [["On signing the agreement", "10"], ["Foundation and plinth finished", "15"], ["Ground floor roof slab cast", "15"], ["All roof slabs cast", "20"], ["Brickwork and plaster finished", "15"], ["Flooring, doors and windows fixed", "15"], ["Painting and fittings finished", "7"], ["Handing over the keys", "3"]];

export const READY: Ready[] = [
  {
    id: "quotation", kind: "quotation", name: "Quotation", about: "Prices, what is included, payment stages",
    html: `<h1>Quotation</h1>${two(who("For", "client"), facts([["Quotation no.", "{{doc.number}}"], ["Date", "{{doc.date}}"], ["Valid until", "{{doc.due}}"], ["Project", "{{project.name}}"]]))}
<p>Dear {{client.name}},</p><p>Thank you for asking us. For your project at {{project.address}} we offer the following work.</p>
${table(["sr", "what", "unit", "qty", "rate", "amount"], [["Earthwork and foundation", "sq ft", "1200", "260"], ["RCC frame: columns, beams and slabs", "sq ft", "2400", "620"], ["Brickwork and plaster, inside and outside", "sq ft", "2400", "390"], ["Flooring, doors, windows and painting", "sq ft", "2400", "480"], ["Electrical and plumbing", "sq ft", "2400", "210"]], GST)}
<h2>Included</h2>${list("Material, labour, scaffolding and water for curing", "Supervision by our engineer on site", "Cleaning of the site before handing over")}
<h2>Not included</h2>${list("Fees for approvals, plan sanction and connections for water and electricity", "Compound wall, borewell and landscape, unless listed above", "Changes asked for after the work has started")}
<h2>Payment</h2>${table(["sr", ["what", "Stage"], "share", "amount"], STAGES, [["total", "Total"]], "sum")}
<p>The time for the work is {{x.time_in_months}} months from the date the site is handed to us. We look forward to building with you.</p>${signs(US, "client:Accepted by the customer")}`,
  },
  {
    id: "proposal", kind: "proposal", name: "Proposal with cover", about: "A presentation to win a new home owner", look: "terracotta",
    cover: { style: "photo", image: "/welcome/4k/terrace-1600.webp", title: "A home for {{client.name}}", sub: "Proposal for {{project.name}}\n{{doc.date}}" },
    html: `<h1>Your home, from plan to keys</h1><p>Dear {{client.name}},</p><p>Thank you for the time you gave us. This proposal shows how we would design and build your home at {{project.address}}, what it costs, and how we work.</p>
<h2>What we understood</h2>${facts([["Project", "{{project.name}}"], ["Built-up area", "{{project.area}}"], ["Floors", "{{project.floors}}"], ["What matters to you", "{{x.what_matters_most}}"]])}
<h2>What we do for you</h2>${list("<strong>Design:</strong> floor plan, 3D views, a walk through every room before a single brick is laid", "<strong>Build:</strong> foundation to finishing with our own engineer on site", "<strong>Show:</strong> photos and progress every week on your own page", "<strong>Stand by it:</strong> {{x.defect_months}} months in which we repair defects free of charge")}
<h2>Your investment</h2>${table(["sr", "what", "unit", "qty", "rate", "amount"], [["Design and drawings", "sq ft", "2400", "60"], ["Construction, standard finish", "sq ft", "2400", "1950"], ["Kitchen and wardrobes", "sum", "1", "450000"]], [["sub", "Sub total"], ["pct", "GST 18%"], ["round", "Rounding"], ["total", "Total"], ["words"]])}
<h2>How it goes on</h2>${steps("We meet and go through this proposal and the plan.", "You choose the finishes; we fix the final price.", "We sign the agreement and you get the date of the first day.", "Work starts, and you see every stage on your page.")}
<table data-look="note"><tr><td><p>This offer holds until {{doc.due}}. Call {{company.phone}} with any question; you will talk to the person who builds your home.</p></td></tr></table>${signs(US, "client:Yes, let us start")}`,
  },
  {
    id: "boq", kind: "boq", name: "Bill of quantities", about: "Every item with quantity and rate, from your project", look: "blueprint",
    html: `<h1>Bill of quantities</h1>${facts([["Project", "{{project.name}}"], ["Site", "{{project.address}}"], ["Customer", "{{client.name}}"], ["Built-up area", "{{project.area}}"], ["Number and date", "{{doc.number}}, {{doc.date}}"]])}
${table(["sr", "what", "unit", "qty", "rate", "amount"], ["Earthwork", ["Excavation for foundation in ordinary soil", "m³", "120", "420"], ["Filling back and compacting in layers", "m³", "62", "260"], "Concrete", ["Plain cement concrete M10 below footings", "m³", "14", "5900"], ["Reinforced concrete M25 in footings, columns, beams and slabs, without steel", "m³", "96", "8400"], ["Reinforcement steel Fe 550, cut, bent and placed", "kg", "9800", "84"], "Walls and plaster", ["Brick or block wall 230 mm in cement mortar 1:6", "m³", "88", "7200"], ["Cement plaster 12 mm inside", "m²", "640", "265"]], [["sub", "Sub total"], ["pct", "GST 18%"], ["round", "Rounding"], ["total", "Total"], ["words"]])}
<h2>Notes</h2>${steps("Quantities are worked out from the drawings. Paid is what is measured on site.", "Rates include material, labour, tools and scaffolding unless an item says otherwise.", "Items that are not listed are extra and are agreed in writing before the work.")}`,
  },
  {
    id: "agreement", kind: "agreement", name: "Construction agreement", about: "Owner and contractor, with stages, delay and defects", look: "classic",
    html: `<h1>Construction agreement</h1><p>This agreement is made on {{doc.date}} at {{x.place_of_signing}}</p><p><strong>between</strong></p>
<p><strong>{{client.name}}</strong>, {{client.address}}, phone {{client.phone}} (the <strong>Owner</strong>)</p><p><strong>and</strong></p><p><strong>{{company.name}}</strong>, {{company.address}}, GSTIN {{company.gstin}} (the <strong>Contractor</strong>).</p>
<p>The Owner owns or has the right to build on the site at {{project.address}}. The Contractor has seen the site and the drawings and agrees to carry out the work on the terms below.</p>
<h2>1. The work</h2>${steps("The Contractor builds {{project.name}}, {{project.floors}}, built-up area {{project.area}}, according to the drawings and the specification in Annexure A.", "The drawings, Annexure A (specification) and Annexure B (payment stages) are part of this agreement. If they differ, this agreement comes first, then Annexure A, then the drawings.", "Work that is not in these papers is extra work under clause 6.")}
<h2>2. Price</h2>${steps("The price for the whole work is {{x.contract_price}}, {{x.gst_included_or_extra}}.", "The price covers material, labour, tools, scaffolding, supervision and transport to the site.", "The price stays the same until the end of the agreed time. It changes only for extra work, or when the law changes a tax on the work.")}
<h2>3. Payment</h2>${steps("The Owner pays in the stages of Annexure B, within 7 days after the Contractor has reported in writing that a stage is finished.", "From each payment {{x.retention_percent}}% is kept as retention. Half of it is paid at handing over, the other half at the end of the defect period.", "If a payment is more than 15 days late, the Contractor may stop the work after 7 days' written notice, and the time is extended by the days lost.", "Tax is deducted at source where the law asks for it, and the certificate is given to the Contractor.")}
<h2>4. Time</h2>${steps("The work starts on {{x.start_date}}, or 7 days after the site is handed over and the plan is sanctioned, whichever is later. It is finished within {{x.time_in_months}} months.", "The time is extended for extra work, late payment or late decisions of the Owner, orders of an authority, and events nobody can control such as flood, earthquake, epidemic or strikes. The Contractor reports such an event within 7 days.", "For every full week of delay that is the Contractor's fault the Owner may deduct {{x.delay_amount_per_week}}, together at most 5% of the price.")}
<h2>5. What each side does</h2><p><strong>The Owner</strong></p>${list("hands over the site free of other people and disputes, with access for vehicles", "obtains the sanctioned plan and permits, and pays the fees for them", "provides connections for water and electricity, or pays for them", "decides on choices such as tiles and colours within 5 days when asked")}<p><strong>The Contractor</strong></p>${list("uses new material as in Annexure A and shows bills and test reports when asked", "keeps an engineer responsible for the site and follows good practice and the Indian Standards for the work", "follows the labour and safety laws, insures the workers, and pays them", "keeps the site and the road clean, and removes the waste")}
<h2>6. Extra work and changes</h2>${steps("Every change is written down with its price and extra days, and signed by both sides before the work is done.", "Where this agreement has a rate for the work, that rate is used. If not, the cost of material and labour plus 15% is used.")}
<h2>7. Quality and defects</h2>${steps("The Owner or the Owner's engineer may inspect the work at any time. Covered work, such as steel before concreting, is shown first.", "For {{x.defect_months}} months after handing over the Contractor repairs, free of charge and within 15 days of a written report, defects that come from material or workmanship.", "Ordinary wear, misuse, and work done by others are not covered.")}
<h2>8. Handing over</h2><p>When the work is finished both sides walk through the building, write down what is still open, and sign the handover certificate. The Contractor then hands over the keys, the warranty cards and the drawings of the pipes and wires as built.</p>
<h2>9. Insurance and damage</h2><p>The Contractor carries the risk for the work until handing over and insures it and the workers. Each side pays for damage that it or its people cause to others.</p>
<h2>10. Ending the agreement</h2>${steps("Either side may end this agreement if the other seriously breaks it and does not put it right within 21 days of a written notice.", "The work done until then is measured together and paid at the rates and stages agreed, less the proven cost of the breach.")}
<h2>11. Disputes</h2><p>Both sides first try to settle a dispute in a meeting within 15 days. If that fails, one arbitrator chosen by both decides under the Arbitration and Conciliation Act, 1996, sitting at {{x.city_of_arbitration}}. Indian law applies.</p>
<h2>12. General</h2><p>Changes to this agreement need the signature of both sides. Notices are sent to the addresses above, by post, email or by hand. This agreement is signed in two copies, one for each side.</p>${signs("client:The Owner", "company:The Contractor", "witness:Witness 1", "witness:Witness 2")}
<page-break></page-break><h2>Annexure A: specification</h2>${`<table><tr><th>Part</th><th>Material and make</th></tr>${[["Foundation and frame", "RCC M25, steel Fe 550 of {{x.steel_brand}}, cement of {{x.cement_brand}}"], ["Walls", "Blocks or bricks, 230 mm outside and 115 mm inside, in cement mortar"], ["Plaster", "Inside 12 mm, outside 18 mm in two coats"], ["Flooring", "Vitrified tiles up to {{x.tile_price}} per sq ft; anti-skid tiles in bathrooms"], ["Doors and windows", "Main door in teak, others flush doors; windows in UPVC with grills"], ["Painting", "Putty, primer and two coats; weather-proof paint outside"], ["Electrical", "Concealed copper wiring with ISI mark, modular switches"], ["Plumbing", "CPVC and UPVC pipes; fittings up to {{x.fittings_budget}} per bathroom"], ["Waterproofing", "Bathrooms, sunken slabs and terrace"]].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join("")}</table>`}
<h2>Annexure B: payment stages</h2>${table(["sr", ["what", "Stage"], "share", "amount"], STAGES, [["total", "Contract price"], ["words"]], "x.contract_price")}`,
  },
  {
    id: "intent", kind: "intent", name: "Letter of intent", about: "Order given, agreement follows",
    html: `<p>{{doc.date}}</p><p>To<br><strong>{{party.name}}</strong></p><p>{{party.address}}</p><h1>Letter of intent</h1><p><strong>Work: {{x.name_of_work}} at {{project.name}}</strong></p><p>Dear Sir or Madam,</p>
<p>With reference to your offer of {{x.offer_date}} and our talks, we are pleased to tell you that we intend to give you this work at a value of {{x.order_value}}, {{x.gst_included_or_extra}}.</p>
${steps("Start: within {{x.days_to_start}} days of this letter. Time: {{x.time_in_months}} months.", "Please send the signed copy of this letter, your PAN and GST registration, and the insurance of your workers within 7 days.", "The detailed work order follows. Until then you may prepare the site and bring material for {{x.advance_work_limit}} at most.", "This letter ends if the work order is not signed within 30 days.")}
<p>We look forward to a good start.</p>${signs(US, "client:Accepted by the contractor")}`,
  },
  {
    id: "purchase_order", kind: "purchase_order", name: "Purchase order", about: "Material with GST, delivery and quality terms",
    html: `<h1>Purchase order</h1>${two(`${who("Supplier", "party")}<p>GSTIN {{party.gstin}}</p>`, facts([["Order no.", "{{doc.number}}"], ["Date", "{{doc.date}}"], ["Deliver by", "{{doc.due}}"], ["Project", "{{project.name}}"], ["Your offer", "{{x.offer_reference}}"]]))}
<h4>Deliver to</h4><p>{{project.address}}. Contact on site: {{x.site_contact}}</p>
${table(["sr", ["what", "Material"], "hsn", "unit", "qty", "rate", "gst", "amount"], [["Cement OPC 53 grade, IS 269", "2523", "bag", "400", "385", "18"], ["TMT bars Fe 550D, IS 1786, 12 mm", "7214", "MT", "6.5", "61500", "18"], ["TMT bars Fe 550D, IS 1786, 8 mm", "7214", "MT", "3.2", "63000", "18"]], [["sub", "Sub total"], ["linetax", "GST"], ["fixed", "Freight and unloading"], ["round", "Rounding"], ["total", "Order value"], ["words"]])}
<h2>Terms</h2>${steps("<strong>Delivery:</strong> in full by the date above, on working days from 8 am to 6 pm. Call the site contact one day before.", "<strong>Papers:</strong> each load comes with a delivery challan and tax invoice with this order number; steel and cement with the manufacturer's test certificate.", "<strong>Checking:</strong> we count, weigh and test at the site. What does not match this order is taken back at your cost and replaced within 3 days.", "<strong>Weight:</strong> steel is paid by the weighbridge slip.", "<strong>Payment:</strong> {{x.payment_days}} days after we have received the material and a correct invoice.", "<strong>Delay:</strong> for each week of delay we may deduct 1% of the value of the late goods, at most 5%, or buy elsewhere.", "<strong>Price:</strong> firm until delivery. Changes to this order need our written yes.", "Disputes are settled by the courts at {{project.city}}.")}
${signs(US, "client:Accepted by the supplier")}`,
  },
  {
    id: "enquiry", kind: "enquiry", name: "Price enquiry", about: "Ask suppliers for their best price", look: "slate",
    html: `<h1>Request for quotation</h1>${two(who("To", "party"), facts([["Enquiry no.", "{{doc.number}}"], ["Date", "{{doc.date}}"], ["Answer by", "{{doc.due}}"], ["Project", "{{project.name}}"]]))}
<p>Please send us your best price for the following material, delivered to {{project.address}}.</p>
<table data-smart="1"><tr><th data-role="sr">No.</th><th data-role="what">Material and specification</th><th data-role="unit">Unit</th><th data-role="qty">Quantity</th><th data-role="text">Your rate</th></tr>${[["Cement OPC 53 grade", "bag", "400"], ["TMT bars Fe 550D, 8 to 16 mm", "MT", "12"], ["M-sand, washed", "MT", "60"]].map(([a, b, c]) => `<tr data-kind="item"><td></td><td>${a}</td><td>${b}</td><td>${c}</td><td></td></tr>`).join("")}</table>
<h2>Please tell us</h2>${list("rate without GST, and the GST rate", "make and grade, with a test certificate", "freight and unloading, included or extra", "days needed for delivery, and terms of payment", "how long the price holds")}<p>Send the offer to {{company.email}} by {{doc.due}}. Questions: {{company.phone}}.</p>${signs(US)}`,
  },
  {
    id: "comparison", kind: "comparison", name: "Quotation comparison", about: "Three offers side by side with a decision", look: "blueprint",
    html: `<h1>Comparison of quotations</h1>${facts([["Material or work", "{{x.what_is_bought}}"], ["Project", "{{project.name}}"], ["Date", "{{doc.date}}"]])}
<table data-smart="1"><tr><th data-role="what">What we compare (₹)</th><th data-role="add">{{x.supplier_a}}</th><th data-role="add">{{x.supplier_b}}</th><th data-role="add">{{x.supplier_c}}</th></tr>${["Basic price", "GST", "Freight and unloading"].map((t) => `<tr data-kind="item"><td>${t}</td><td></td><td></td><td></td></tr>`).join("")}<tr data-kind="total"><td>Total cost at site</td><td></td><td></td><td></td></tr></table><h2>Terms</h2><table><tr><th>What we compare</th><th>{{x.supplier_a}}</th><th>{{x.supplier_b}}</th><th>{{x.supplier_c}}</th></tr>${["Make and grade", "Delivery time", "Payment terms", "Price holds until", "Our experience with them"].map((t) => `<tr><td><strong>${t}</strong></td><td></td><td></td><td></td></tr>`).join("")}</table>
<h2>Recommendation</h2><p>We recommend {{x.chosen_supplier}}, because {{x.reason}}.</p>${signs("company:Prepared by", "company:Approved by")}`,
  },
  {
    id: "work_order", kind: "work_order", name: "Work order", about: "For labour and trade contractors, by rate",
    html: `<h1>Work order</h1>${two(`${who("Contractor", "party")}<p>PAN {{party.pan}}</p>`, facts([["Order no.", "{{doc.number}}"], ["Date", "{{doc.date}}"], ["Start", "{{x.start_date}}"], ["Finish by", "{{doc.due}}"], ["Site", "{{project.name}}"]]))}
<p>Please carry out the following work at {{project.address}}. Material is given by {{x.who_gives_material}}.</p>
${table(["sr", ["what", "Work"], "unit", "qty", "rate", "amount"], [["Block work 200 mm in cement mortar, labour only", "m³", "85", "950"], ["Inside plaster 12 mm, labour only", "m²", "620", "145"], ["Outside plaster 18 mm with scaffolding, labour only", "m²", "410", "210"]], [["sub", "Value of the work"], ["pct", "GST 18%"], ["round", "Rounding"], ["total", "Total"], ["words"]])}
<h2>Conditions</h2>${steps("Paid is the work measured together on site, at the rates above. Bills every 15 days with the signed measurement sheet.", "5% of each bill is held back and paid {{x.retention_days}} days after the work is accepted. TDS is deducted as the law asks.", "Work that is not according to the drawing or not straight and level is done again at the contractor's cost.", "The contractor brings enough trained workers, pays them on time, and follows the rules for labour, insurance and safety. Helmets and belts are worn.", "Waste of material above {{x.allowed_waste_percent}}% is charged.", "Extra work only after a written order.", "For each week of delay that is the contractor's fault 1% of the value is deducted, at most 5%.")}${signs(US, "client:Accepted by the contractor")}`,
  },
  {
    id: "subcontract", kind: "subcontract", name: "Subcontract agreement", about: "Longer work with a contractor, all terms", look: "classic",
    html: `<h1>Subcontract agreement</h1><p>Made on {{doc.date}} between <strong>{{company.name}}</strong>, {{company.address}} (the <strong>Company</strong>) and <strong>{{party.name}}</strong>, {{party.address}}, PAN {{party.pan}}, GSTIN {{party.gstin}} (the <strong>Contractor</strong>) for the project {{project.name}}, {{project.address}}.</p>
<h2>1. Work</h2><p>The Contractor carries out {{x.name_of_work}} as shown in the drawings and the list of rates below, with {{x.who_gives_material}} giving the material.</p>${table(["sr", ["what", "Work"], "unit", "qty", "rate", "amount"], [["{{x.first_item}}", "m²", "", ""], ["{{x.second_item}}", "m³", "", ""]], [["total", "Estimated value"], ["words"]])}
<h2>2. Payment</h2>${steps("Quantities are measured together. The Contractor gives a running bill every {{x.billing_days}} days; the Company checks it within 7 days and pays within 15 days after that.", "From each bill 5% retention and the tax due by law are deducted. Advances and material given are recovered in the bills.", "Half of the retention is paid when the work is accepted, the rest after the defect period.")}
<h2>3. Time</h2><p>Start on {{x.start_date}}, finish by {{x.finish_date}}, following the site programme. Delay that is the Contractor's fault costs 1% of the value per week, at most 5%.</p>
<h2>4. Workers and safety</h2>${steps("The Contractor is the employer of the workers: wages, provident fund, ESI, insurance and licences are the Contractor's duty. Proof is shown with each bill.", "No one under 18 works on the site. Safety gear is worn. The Company may send away anyone who works unsafely.", "Accidents are reported at once.")}
<h2>5. Quality</h2><p>Work follows the drawings, the Indian Standards and the instructions of the Company's engineer. Poor work is done again free of charge. Defects that show within {{x.defect_months}} months are repaired within 10 days of notice; otherwise the Company repairs them and deducts the cost.</p>
<h2>6. No passing on</h2><p>The Contractor may not give the work to another contractor without the Company's written yes.</p>
<h2>7. Ending</h2><p>The Company may end this agreement with 7 days' notice if the work stands still, is unsafe or falls behind without good reason. Work done is measured and paid, less the extra cost of finishing it.</p>
<h2>8. Disputes</h2><p>Disputes are first discussed by both sides. If that fails, one arbitrator chosen by both decides under the Arbitration and Conciliation Act, 1996, at {{x.city_of_arbitration}}.</p>${signs("company:The Company", "client:The Contractor", "witness:Witness 1", "witness:Witness 2")}`,
  },
  {
    id: "invoice", kind: "invoice", name: "Tax invoice", about: "GST invoice for work or goods",
    html: `<h1>Tax invoice</h1>${two(`<h4>Bill to</h4><p><strong>{{client.name}}</strong></p><p>{{client.address}}</p><p>GSTIN {{client.gstin}}</p>`, facts([["Invoice no.", "{{doc.number}}"], ["Date", "{{doc.date}}"], ["Pay by", "{{doc.due}}"], ["Place of supply", "{{x.place_of_supply}}"], ["Reverse charge", "No"], ["Project", "{{project.name}}"]]))}
${table(["sr", "what", "hsn", "unit", "qty", "rate", "amount"], [["Construction work, stage: {{x.stage}}", "9954", "sum", "1", "0"]], [["sub", "Taxable value"], ["pct", "CGST 9%"], ["pct", "SGST 9%"], ["round", "Rounding"], ["total", "Invoice total"], ["words"]])}
${two(`<h4>Pay to</h4><p>{{company.bank}}</p>`, `<h4>Please note</h4><p>Write the invoice number in the payment. Interest of 18% a year may be charged on late payment.</p>`)}<p>We declare that this invoice shows the actual price of the work described and that all particulars are true and correct.</p>${signs("company:For {{company.name}}, authorised signatory")}`,
  },
  {
    id: "proforma", kind: "proforma", name: "Proforma invoice", about: "Before the work or for an advance", look: "slate",
    html: `<h1>Proforma invoice</h1>${two(who("For", "client"), facts([["Number", "{{doc.number}}"], ["Date", "{{doc.date}}"], ["Valid until", "{{doc.due}}"], ["Project", "{{project.name}}"]]))}
${table(["sr", "what", "unit", "qty", "rate", "amount"], [["Advance for {{x.purpose}}", "sum", "1", "0"]], GST)}<table data-look="note"><tr><td><p>This is not a tax invoice. The tax invoice follows when the payment is received or the work is done.</p></td></tr></table><h4>Pay to</h4><p>{{company.bank}}</p>${signs(US)}`,
  },
  {
    id: "payment_request", kind: "payment_request", name: "Payment request", about: "Ask for the next stage, kindly and clearly", look: "terracotta",
    html: `<p>{{doc.date}}</p><p>To<br><strong>{{client.name}}</strong></p><p>{{client.address}}</p><h1>Stage payment is due</h1><p>Dear {{client.name}},</p><p>Good news from your site: <strong>{{x.finished_stage}}</strong> of {{project.name}} is finished. According to our agreement the next payment is now due.</p>
${table(["sr", "what", "amount"], [["Payment for this stage", "0"], ["Extra work agreed in writing", "0"]], [["pct", "GST 18%"], ["fixed", "Less: already received"], ["round", "Rounding"], ["total", "To pay by {{doc.due}}"], ["words"]])}
<h4>Pay to</h4><p>{{company.bank}}</p><p>Photos of the finished work are on your project page. Please call {{company.phone}} if you would like to see the site before paying.</p><p>Thank you for your trust.</p>${signs(US)}`,
  },
  {
    id: "receipt", kind: "receipt", name: "Payment receipt", about: "Money received, with the balance",
    html: `<h1>Receipt</h1>${facts([["Receipt no.", "{{doc.number}}"], ["Date", "{{doc.date}}"], ["Received from", "{{client.name}}"], ["Project", "{{project.name}}"], ["Paid by", "{{x.way_of_payment}}"], ["Reference", "{{x.transaction_number}}"]])}
${table(["sr", ["what", "For"], "amount"], [["{{x.stage}}", "0"]], [["total", "Received"], ["words"]])}<p>Balance still to be paid under the agreement: {{x.balance_amount}}.</p><p>Cheques count as received when the bank has credited them.</p>${signs(US)}`,
  },
  {
    id: "credit_note", kind: "credit_note", name: "Credit note", about: "Take back a part of an invoice",
    html: `<h1>Credit note</h1>${two(`<h4>To</h4><p><strong>{{client.name}}</strong></p><p>{{client.address}}</p><p>GSTIN {{client.gstin}}</p>`, facts([["Credit note no.", "{{doc.number}}"], ["Date", "{{doc.date}}"], ["Against invoice", "{{x.invoice_number}}"], ["Invoice date", "{{x.invoice_date}}"]]))}<p>Reason: {{x.reason}}</p>
${table(["sr", "what", "hsn", "unit", "qty", "rate", "amount"], [["{{x.what_is_credited}}", "9954", "sum", "1", "0"]], [["sub", "Taxable value"], ["pct", "CGST 9%"], ["pct", "SGST 9%"], ["round", "Rounding"], ["total", "Credit"], ["words"]])}${signs(US)}`,
  },
  {
    id: "ra_bill", kind: "ra_bill", name: "Running bill (RA bill)", about: "Measured work with retention and TDS", look: "blueprint",
    html: `<h1>Running account bill</h1>${two(who("To", "client"), facts([["Bill no.", "{{doc.number}}"], ["Date", "{{doc.date}}"], ["RA bill", "{{x.ra_bill_number}}"], ["Work order", "{{x.work_order_number}}"], ["Period", "{{x.period}}"]]))}
${table(["sr", ["what", "Item"], "unit", ["text", "Until last bill"], ["qty", "This bill"], "rate", "amount"], [["RCC M25 in slabs", "m³", "42", "18.5", "8400"], ["Reinforcement steel", "kg", "4100", "1850", "84"], ["Block work 200 mm", "m³", "0", "26", "7200"]], [["sub", "Value of this bill"], ["pct", "CGST 9%"], ["pct", "SGST 9%"], ["pct", "Less: retention 5%"], ["pct", "Less: TDS 1%"], ["fixed", "Less: advance recovered"], ["round", "Rounding"], ["total", "To pay"], ["words"]])}
<p>Measured together on {{x.date_of_measurement}}. The measurement sheets are attached.</p>${signs(US, "client:Checked and accepted")}`,
  },
  {
    id: "no_dues", kind: "no_dues", name: "No dues certificate", about: "Final settlement with a contractor", look: "classic",
    html: `<h1>No dues certificate</h1><p>Date: {{doc.date}}</p><p>We, <strong>{{party.name}}</strong>, {{party.address}}, carried out {{x.name_of_work}} for <strong>{{company.name}}</strong> at {{project.name}} under work order {{x.work_order_number}}.</p>
<p>We confirm that we have received {{x.final_amount}} as full and final payment for all our work, extra work and claims. Nothing more is due to us.</p><p>We also confirm that all our workers and suppliers for this work have been paid, and that we have given back all material and tools of the company.</p><p>Our duty to repair defects within the agreed period stays as it is.</p>${signs("client:For {{party.name}}", "company:Received by {{company.name}}", "witness:Witness")}`,
  },
  {
    id: "extra_work", kind: "extra_work", name: "Extra work order", about: "A change with its price and extra days", look: "terracotta",
    html: `<h1>Extra work</h1>${facts([["Number and date", "{{doc.number}}, {{doc.date}}"], ["Project", "{{project.name}}"], ["Customer", "{{client.name}}"], ["Asked for by", "{{x.asked_by}}"]])}<h2>What changes</h2><p>{{x.description_of_the_change}}</p>
${table(["sr", "what", "unit", "qty", "rate", "amount"], [["{{x.extra_item}}", "sq ft", "0", "0"]], [["sub", "Sub total"], ["pct", "GST 18%"], ["round", "Rounding"], ["total", "Price of the change"], ["words"]])}<p>The time for the project becomes <strong>{{x.extra_days}} days</strong> longer. The work starts after both sides have signed. All other terms of the agreement stay the same.</p>${signs(US, "client:Approved by the customer")}`,
  },
  {
    id: "challan", kind: "challan", name: "Delivery challan", about: "Material on its way, with vehicle", look: "plain",
    html: `<h1>Delivery challan</h1>${two(`<h4>Deliver to</h4><p><strong>{{client.name}}</strong></p><p>{{project.address}}</p>`, facts([["Challan no.", "{{doc.number}}"], ["Date", "{{doc.date}}"], ["Vehicle no.", "{{x.vehicle_number}}"], ["Driver", "{{x.driver_name_and_phone}}"], ["Order no.", "{{x.order_number}}"]]))}
<table data-smart="1"><tr><th data-role="sr">No.</th><th data-role="what">Material</th><th data-role="hsn">HSN</th><th data-role="unit">Unit</th><th data-role="qty">Sent</th><th data-role="text">Received</th></tr>${[1, 2, 3, 4].map(() => `<tr data-kind="item"><td></td><td></td><td></td><td></td><td></td><td></td></tr>`).join("")}</table><p>Reason for sending: {{x.reason}}. Remarks on damage or shortage: ______________________________</p>${signs(US, "client:Received in good order")}`,
  },
  {
    id: "measurement", kind: "measurement", name: "Measurement sheet", about: "Numbers and sizes taken on site", look: "blueprint",
    html: `<h1>Measurement sheet</h1>${facts([["Project", "{{project.name}}"], ["Contractor", "{{party.name}}"], ["Work order", "{{x.work_order_number}}"], ["Measured on", "{{doc.date}}"]])}
<table data-smart="1"><tr><th data-role="what">Item and place</th><th data-role="nos">Nos</th><th data-role="len">Length</th><th data-role="wid">Breadth</th><th data-role="high">Height</th><th data-role="qty">Quantity</th><th data-role="unit">Unit</th></tr>${Array.from({ length: 12 }, () => "<tr data-kind=\"item\"><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>").join("")}</table><p>Measured together and found correct.</p>${signs("company:Site engineer", "client:Contractor")}`,
  },
  {
    id: "site_report", kind: "site_report", name: "Daily site report", about: "Weather, people, work, material", look: "site",
    html: `<h1>Daily site report</h1>${facts([["Project", "{{project.name}}"], ["Date", "{{doc.date}}"], ["Weather", "{{x.weather}}"], ["Written by", "{{x.site_engineer}}"]])}
<h2>People on site</h2><table data-smart="1"><tr><th data-role="what">Trade</th><th data-role="text">Contractor</th><th data-role="add">Skilled</th><th data-role="add">Helpers</th></tr>${["Mason", "Bar bender", "Carpenter", "Electrician"].map((t) => `<tr data-kind="item"><td>${t}</td><td></td><td></td><td></td></tr>`).join("")}<tr data-kind="total"><td colspan="2">Together</td><td></td><td></td></tr></table>
<h2>Work done today</h2>${list("{{x.work_done}}")}<h2>Material received</h2><table><tr><th>Material</th><th>Quantity</th><th>Supplier and challan</th></tr><tr><td></td><td></td><td></td></tr><tr><td></td><td></td><td></td></tr></table>
<h2>Problems and delays</h2><p>{{x.problems}}</p><h2>Plan for tomorrow</h2><p>{{x.plan_for_tomorrow}}</p>${signs("company:Site engineer")}`,
  },
  {
    id: "minutes", kind: "minutes", name: "Minutes of meeting", about: "What was decided, who does what by when", look: "slate",
    html: `<h1>Minutes of meeting</h1>${facts([["Subject", "{{x.subject}}"], ["Date and time", "{{doc.date}}, {{x.time}}"], ["Place", "{{x.place}}"], ["Present", "{{x.people_present}}"]])}<h2>What was talked about</h2>${steps("{{x.first_point}}")}
<h2>What was decided</h2><table><tr><th>What</th><th>Who</th><th>By when</th></tr><tr><td></td><td></td><td></td></tr><tr><td></td><td></td><td></td></tr><tr><td></td><td></td><td></td></tr></table><p>Next meeting: {{x.next_meeting}}. If you see a mistake, please tell us within 3 days; after that these minutes count as agreed.</p>`,
  },
  {
    id: "instruction", kind: "instruction", name: "Site instruction", about: "Order to correct or change work on site",
    html: `<h1>Site instruction</h1>${facts([["Number and date", "{{doc.number}}, {{doc.date}}"], ["To", "{{party.name}}"], ["Site", "{{project.name}}"], ["Place in the building", "{{x.place_in_building}}"]])}<h2>What we found</h2><p>{{x.what_was_found}}</p><h2>What to do</h2><p>{{x.what_to_do}}</p><p>Please finish this by <strong>{{doc.due}}</strong> and tell the site engineer before covering the work. Correction of faulty work is not paid extra.</p>${signs(US, "client:Received by")}`,
  },
  {
    id: "handover", kind: "handover", name: "Handover certificate", about: "Keys, papers, open points", look: "terracotta",
    html: `<h1>Handover certificate</h1><p>On {{doc.date}} <strong>{{company.name}}</strong> handed over <strong>{{project.name}}</strong>, {{project.address}}, to <strong>{{client.name}}</strong>.</p><p>Both sides walked through the building together. The work is finished according to the agreement, except for the open points below.</p>
<h2>Handed over</h2><table><tr><th>What</th><th>Number</th><th>Remarks</th></tr>${["Keys of the main door", "Keys of the inside doors", "Warranty cards of fittings and equipment", "Drawings of wires and pipes as built", "Water and electricity meter readings"].map((t) => `<tr><td>${t}</td><td></td><td></td></tr>`).join("")}</table>
<h2>Open points</h2><table><tr><th>What</th><th>Where</th><th>Done by</th></tr><tr><td></td><td></td><td></td></tr><tr><td></td><td></td><td></td></tr></table><p>The defect period of {{x.defect_months}} months starts today. Please report defects to {{company.phone}}.</p>${signs(US, "client:The customer")}`,
  },
  {
    id: "completion", kind: "completion", name: "Completion certificate", about: "Work finished well, for contractors", look: "royal",
    html: `<h1 data-align="center">Certificate of completion</h1><p data-align="center">This is to certify that</p><h2 data-align="center">{{party.name}}</h2><p data-align="center">has completed the work <strong>{{x.name_of_work}}</strong><br>at {{project.name}}, {{project.address}}<br>under work order {{x.work_order_number}}, value {{x.value_of_work}}.</p>${facts([["Started", "{{x.start_date}}"], ["Finished", "{{x.finish_date}}"], ["Quality of the work", "{{x.quality}}"]])}<p>The work was inspected and accepted. The defect period of {{x.defect_months}} months counts from the day it was finished.</p><p>{{doc.date}}</p>${signs(US)}`,
  },
  {
    id: "letter", kind: "letter", name: "Letter", about: "On your letterhead",
    html: `<p>{{doc.date}}</p><p>To<br><strong>{{party.name}}</strong></p><p>{{party.address}}</p><p><strong>Subject: {{x.subject}}</strong></p><p>Dear Sir or Madam,</p><p>Write your letter here.</p><p>Yours faithfully,</p>${signs(US)}`,
  },
  {
    id: "notice", kind: "notice", name: "Notice of delay", about: "Written notice with a last date", look: "plain",
    html: `<p>{{doc.date}}</p><p>To<br><strong>{{party.name}}</strong></p><p>{{party.address}}</p><h1>Notice</h1><p><strong>Subject: delay of {{x.name_of_work}} at {{project.name}}, order {{x.work_order_number}}</strong></p><p>Dear Sir or Madam,</p>
${steps("Under the order above the work had to be finished by {{x.agreed_date}}.", "On {{x.date_of_inspection}} we found that only {{x.percent_finished}}% is finished. We told you about this on {{x.earlier_reminder}}.", "The delay causes us cost and holds up other trades.")}<p>We ask you to bring enough workers and finish the work by <strong>{{doc.due}}</strong>, and to send us your day-by-day plan within 3 days.</p><p>If this does not happen, we will use our rights under the order: deduct for the delay, have the rest done by others at your cost, and end the order. This notice does not give up any of our rights.</p>${signs(US)}`,
  },
  {
    id: "offer", kind: "offer", name: "Offer letter", about: "Job offer with salary", look: "slate",
    html: `<p>{{doc.date}}</p><p><strong>{{party.name}}</strong></p><p>{{party.address}}</p><h1>Offer of employment</h1><p>Dear {{party.name}},</p><p>We enjoyed meeting you and are glad to offer you the position of <strong>{{x.position}}</strong> at {{company.name}}.</p>${facts([["First day", "{{x.first_day_date}}"], ["Place of work", "{{x.place_of_work}}"], ["Reports to", "{{x.reports_to}}"], ["Salary per month", "{{x.monthly_salary}}"], ["Probation", "{{x.probation_months}} months"]])}<p>Please sign and send back a copy by {{doc.due}}. On the first day bring your identity proof, PAN, bank details, certificates and the relieving letter of your last employer.</p><p>Welcome to the team!</p>${signs(US, "client:Accepted by {{party.name}}")}`,
  },
  {
    id: "appointment", kind: "appointment", name: "Appointment letter", about: "Terms of employment", look: "classic",
    html: `<p>{{doc.date}}</p><p><strong>{{party.name}}</strong></p><p>{{party.address}}</p><h1>Letter of appointment</h1><p>Dear {{party.name}}, we appoint you as <strong>{{x.position}}</strong> from {{x.first_day_date}} on these terms.</p>
${steps("<strong>Place:</strong> {{x.place_of_work}}. You may be asked to work at our other sites.", "<strong>Pay:</strong> {{x.monthly_salary}} per month before deductions, paid by the 7th of the next month. Tax, provident fund and ESI are deducted as the law asks.", "<strong>Probation:</strong> {{x.probation_months}} months. During this time either side may end the work with 15 days' notice.", "<strong>Hours:</strong> {{x.working_hours}}, six days a week. Overtime as the law provides.", "<strong>Leave:</strong> {{x.leave_days}} days paid leave a year, besides national holidays.", "<strong>Duties:</strong> you follow the safety rules of the site, take care of the tools given to you, and keep drawings, prices and customer details confidential.", "<strong>Notice:</strong> after probation either side may end this employment with {{x.notice_days}} days' notice or pay in its place.")}<p>Please sign the copy of this letter to accept it.</p>${signs(US, "client:Accepted by the employee")}`,
  },
  {
    id: "experience", kind: "experience", name: "Experience letter", about: "For people who leave", look: "slate",
    html: `<p>{{doc.date}}</p><h1 data-align="center">To whom it may concern</h1><p>This is to certify that <strong>{{party.name}}</strong> worked with {{company.name}} as {{x.position}} from {{x.joining_date}} to {{x.last_working_date}}.</p><p>In this time the main duties were {{x.main_duties}}. We found the work and conduct {{x.conduct}}.</p><p>All dues are settled and there is nothing pending on either side. We wish {{party.name}} success in the future.</p>${signs(US)}`,
  },
  {
    id: "salary", kind: "salary", name: "Salary slip", about: "Earnings and deductions add up", look: "plain",
    html: `<h1>Salary slip</h1>${facts([["Name", "{{party.name}}"], ["Position", "{{x.position}}"], ["Month", "{{x.salary_month}}"], ["Days paid", "{{x.paid_days}}"], ["Bank account", "{{x.account_last_four_digits}}"]])}
${table(["sr", ["what", "Earnings"], "amount"], [["Basic pay", "0"], ["House rent allowance", "0"], ["Travel and site allowance", "0"]], [["sub", "Total earnings"], ["fixed", "Less: provident fund"], ["fixed", "Less: ESI"], ["fixed", "Less: professional tax"], ["fixed", "Less: advance"], ["total", "Net pay"], ["words"]])}<p>This slip is made by computer. Questions: {{company.phone}}.</p>${signs(US)}`,
  },
  { id: "blank", kind: "other", name: "Empty page", about: "Start from nothing, on your letterhead", html: "<p></p>" },
];

export interface ReadyClause { topic: string; name: string; html: string }
export const CLAUSES: ReadyClause[] = [
  { topic: "Price and payment", name: "Price stays firm", html: "<p>The prices are firm until the work is finished. They change only for extra work ordered in writing, or when the law changes a tax on the work.</p>" },
  { topic: "Price and payment", name: "Price follows steel and cement", html: "<p>The price is based on cement at {{x.base_cement_rate}} per bag and steel at {{x.base_steel_rate}} per tonne. If the market price of either changes by more than 5%, the difference above 5% is paid by, or given back to, the customer against the supplier's bills.</p>" },
  { topic: "Price and payment", name: "Advance", html: "<p>An advance of {{x.advance_percent}}% is paid on signing. It is recovered in equal parts from the bills until the work is 80% finished.</p>" },
  { topic: "Price and payment", name: "Interest on late payment", html: "<p>On amounts paid later than the due date, interest of {{x.interest_percent}}% a year is charged from the due date until payment.</p>" },
  { topic: "Price and payment", name: "Retention", html: "<p>{{x.retention_percent}}% of each bill is kept as retention. Half is paid when the work is accepted, the other half at the end of the defect period.</p>" },
  { topic: "Time", name: "Extension of time", html: "<p>The time for the work is extended by the days lost through extra work, late decisions or payments of the customer, orders of an authority, or events that nobody can control. The contractor reports the reason within 7 days.</p>" },
  { topic: "Time", name: "Deduction for delay", html: "<p>For each full week of delay that is the contractor's fault, {{x.delay_percent}}% of the value of the work is deducted, together at most 5%. This is a fair estimate of the loss and not a penalty.</p>" },
  { topic: "Time", name: "Events nobody can control", html: "<p>Neither side is responsible for delay caused by events it cannot control, such as flood, earthquake, fire, epidemic, war, strikes or orders of the government. If such an event lasts longer than 60 days, either side may end the agreement and the work done until then is paid.</p>" },
  { topic: "Work", name: "Extra work only in writing", html: "<p>Extra work and changes are done only after both sides have signed the description, the price and the extra time.</p>" },
  { topic: "Work", name: "Material approved first", html: "<p>Samples of tiles, paint, fittings and other visible material are shown to the customer and approved in writing before they are bought.</p>" },
  { topic: "Work", name: "Safety on site", html: "<p>Everyone on the site wears a helmet and shoes; belts are used above 2 metres. Scaffolding is checked daily. Anyone who works unsafely has to leave the site.</p>" },
  { topic: "Work", name: "Insurance", html: "<p>The contractor insures the work against fire, storm, theft and collapse until handing over, and all workers against accidents, and shows the policies before the work starts.</p>" },
  { topic: "Quality", name: "Defect period", html: "<p>For {{x.defect_months}} months after handing over the contractor repairs, free of charge and within 15 days of a written report, all defects that come from material or workmanship.</p>" },
  { topic: "Quality", name: "Checking of goods", html: "<p>Goods are counted, weighed and tested at the site. Goods that do not match the order are taken back at the supplier's cost and replaced within 3 days.</p>" },
  { topic: "Legal", name: "Settling disputes", html: "<p>Both sides first try to settle a dispute in a meeting within 15 days. If that fails, one arbitrator chosen by both decides under the Arbitration and Conciliation Act, 1996, sitting at {{x.city_of_arbitration}}.</p>" },
  { topic: "Legal", name: "Ending the agreement", html: "<p>Either side may end this agreement if the other seriously breaks it and does not put it right within {{x.days_to_correct}} days of a written notice. Work done until then is measured together and paid, less the proven cost of the breach.</p>" },
  { topic: "Legal", name: "Confidential", html: "<p>Drawings, prices and personal details are used only for this work and are not passed on to others without written permission.</p>" },
  { topic: "Legal", name: "Drawings belong to us", html: "<p>Drawings, 3D views and other designs stay the property of {{company.name}} until they are paid in full. They may not be used for another building without written permission.</p>" },
];
