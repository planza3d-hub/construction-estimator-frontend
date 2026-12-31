// The papers that go in with the drawings. Which ones an office wants differs;
// the list starts from bye-law 2.9.4 of the Model Building Bye-Laws and the
// lists of the state portals.
import { num, type Facts, type Setup } from "./types";

export interface PaperInfo {
  key: string;
  title: string;
  why: string;
  /** "always", "if": the office may ask; "no": nothing in the project points to it. */
  need: "always" | "if" | "no";
  group: "land" | "people" | "building" | "clearance";
  from: string;
  /** A form of the app that serves for it. */
  form?: string;
}
export const PAPER_GROUPS = { land: "The land", people: "People", building: "The building", clearance: "Clearances for special cases" } as const;

const MODEL = (n: string) => `Model Building Bye-Laws 2016, ${n}`;
const PORTAL = "State portals";

export function papersOf(f: Facts, s: Setup): PaperInfo[] {
  const wide = s.roads.some((r) => r.planned && r.planned > r.width);
  const cellar = f.floors.some((x) => x.storeys.some((q) => q.number < 0));
  const tall = f.heights.roof > 15;
  const local = f.place.papers;
  const land: PaperInfo[] = [
    { key: "title_deed", title: "Title deed with its site plan", why: "Shows who owns the plot and its size. Sale, gift or lease deed, registered.", need: "always", group: "land", from: MODEL("2.9.4") },
    { key: "encumbrance", title: "Encumbrance certificate", why: "Shows that nobody else has a claim on the plot. Offices usually want a recent one.", need: "always", group: "land", from: PORTAL },
    local.includes("ekhata")
      ? { key: "ekhata", title: "e-Khata", why: "The digital property record of the city corporation. The owner’s name and plot size must match the deed.", need: "always", group: "land", from: "Bengaluru, Nambike Nakshe" }
      : { key: "property_record", title: "Property record", why: "Khata, patta, 7/12 extract, property card or mutation: the name differs by state.", need: "always", group: "land", from: PORTAL },
    { key: "tax_receipt", title: "Property tax receipt of this year", why: "Shows that no tax is due on the plot.", need: "always", group: "land", from: MODEL("2.9.4 vi") },
    { key: "survey", title: "Survey sketch of the plot", why: "Measured sides and the neighbours’ numbers. The site plan must match it.", need: "always", group: "land", from: PORTAL },
    { key: "layout", title: "Approval of the layout", why: "Shows that your plot belongs to an approved layout. Without it the plot itself needs approval first.", need: "always", group: "land", from: MODEL("2.9.4 xii") },
    { key: "conversion", title: "Order for non-agricultural use", why: "Only for land that was farm land before.", need: "if", group: "land", from: PORTAL },
    { key: "land_use", title: "Clearance for the land use", why: "Only when the master plan shows another use for this area.", need: f.usage === "commercial" || f.usage === "mixed" ? "always" : "if", group: "land", from: MODEL("2.9.4 i") },
    { key: "lessor", title: "Consent of the lessor", why: "Only for leased plots.", need: "if", group: "land", from: MODEL("2.9.4 xi") },
    ...(local.includes("betterment") ? [{ key: "betterment", title: "Receipt for betterment charges", why: "Bengaluru asks for it on plots that were taken into the city later.", need: "if" as const, group: "land" as const, from: "Bengaluru, city corporation" }] : []),
    { key: "road_widening", title: "Undertaking for road widening", why: wide ? "The road in front becomes wider in the master plan, so part of the plot goes to it." : "Only when the master plan makes your road wider.", need: wide ? "always" : "no", group: "land", from: MODEL("appendix B"), form: "b" },
  ];
  const people: PaperInfo[] = [
    { key: "owner_id", title: "Identity and address of the owner", why: "Of every owner named in the deed. Some offices want photos too.", need: "always", group: "people", from: PORTAL },
    { key: "licence", title: "Licence of the architect or engineer", why: "Must be valid on the day you apply.", need: "always", group: "people", from: MODEL("2.11.1") },
    { key: "affidavit", title: "Affidavit of the professional", why: "On stamp paper, before a notary.", need: "always", group: "people", from: MODEL("2.9.4 viii"), form: "a5" },
    { key: "authority_letter", title: "Letter of authority", why: "Only when someone else applies for the owner.", need: "if", group: "people", from: PORTAL },
    ...(local.includes("affidavit_mortgage") ? [{ key: "affidavit_mortgage", title: "Undertaking with mortgage of a part", why: `Part of the floor area is pledged to the office until the occupancy certificate. Small houses can be free of it: ask the office for a plot of ${num(f.plot.area, 0)} m².`, need: "if" as const, group: "people" as const, from: f.place.name }] : []),
  ];
  const building: PaperInfo[] = [
    { key: "drawings", title: "Signed drawings", why: "Signed by the owner and the architect. On paper: 4 copies, 6 when the fire service has to see them, one of them laminated.", need: "always", group: "building", from: MODEL("2.9.2") },
    { key: "structure_certificate", title: "Structural safety certificate", why: "Signed by a structural engineer, with the structural drawings where the office wants them.", need: "always", group: "building", from: MODEL("Form-3, structural safety") },
    { key: "soil_report", title: "Soil report", why: "Usual for three floors and more, and on poor ground.", need: f.floors.reduce((n, x) => n + x.storeys.filter((q) => q.number >= 0).length, 0) >= 3 ? "always" : "if", group: "building", from: PORTAL },
    { key: "fee", title: "Receipt for the fee", why: "The portal works out the fee once the drawings are accepted.", need: "always", group: "building", from: MODEL("2.13") },
    { key: "basement_bond", title: "Indemnity bond for the basement", why: cellar ? "Covers damage to the neighbours while you dig." : "Only with a basement.", need: cellar ? "always" : "no", group: "building", from: MODEL("appendix B-1") },
  ];
  const clearance: PaperInfo[] = [
    { key: "fire", title: "Fire service", why: tall ? `The building is ${num(f.heights.roof)} m high. Above 15 m the fire service has to agree.` : "For buildings above 15 m and for public buildings.", need: tall ? "always" : "no", group: "clearance", from: MODEL("2.9.4 v") },
    { key: "aviation", title: "Airports Authority", why: "Near an airport, for the height.", need: "if", group: "clearance", from: MODEL("2.9.4 vii") },
    { key: "heritage", title: "Monuments and heritage", why: "Within 300 m of a protected monument, or in a heritage area.", need: "if", group: "clearance", from: MODEL("2.9.4 xiv, xv") },
    { key: "electric", title: "Electricity company", why: s.line.near ? "There is a power line near the building." : "Only near a power line.", need: s.line.near ? "always" : "no", group: "clearance", from: MODEL("Table 2.3") },
    { key: "environment", title: "Lake, coast, forest or railway", why: "When the plot lies next to one of them.", need: "if", group: "clearance", from: PORTAL },
  ];
  return [...land, ...people, ...building, ...clearance];
}
