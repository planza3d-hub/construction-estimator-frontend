import type { Kind, Status } from "./types";

export type Group = "Win the job" | "Buy and hire" | "Bills and money" | "On site" | "Letters" | "People";
/** The service has the same list (rules.rs) with who may read each kind. */
export const KINDS: Record<Kind, { name: string; group: Group; money?: true; people?: true; /** what the other side is called */ party: string; /** what due_on means */ due?: string; words: string }> = {
  proposal: { name: "Proposal", group: "Win the job", money: true, party: "Customer", due: "Valid until", words: "offer pitch presentation" },
  quotation: { name: "Quotation", group: "Win the job", money: true, party: "Customer", due: "Valid until", words: "quote estimate price offer rate" },
  boq: { name: "Bill of quantities", group: "Win the job", money: true, party: "Customer", due: "Valid until", words: "boq estimate items material" },
  agreement: { name: "Construction agreement", group: "Win the job", money: true, party: "Customer", words: "contract agreement owner contractor" },
  intent: { name: "Letter of intent", group: "Win the job", money: true, party: "Contractor", words: "loi" },
  purchase_order: { name: "Purchase order", group: "Buy and hire", money: true, party: "Supplier", due: "Deliver by", words: "po buy cement steel order supplier" },
  enquiry: { name: "Price enquiry", group: "Buy and hire", party: "Supplier", due: "Answer by", words: "rfq enquiry quotation request supplier" },
  comparison: { name: "Quotation comparison", group: "Buy and hire", money: true, party: "Suppliers", words: "compare vendors comparative statement" },
  work_order: { name: "Work order", group: "Buy and hire", money: true, party: "Contractor", due: "Finish by", words: "wo contractor labour job" },
  subcontract: { name: "Subcontract agreement", group: "Buy and hire", money: true, party: "Contractor", words: "contract subcontractor labour agreement" },
  invoice: { name: "Tax invoice", group: "Bills and money", money: true, party: "Customer", due: "Pay by", words: "gst bill invoice" },
  proforma: { name: "Proforma invoice", group: "Bills and money", money: true, party: "Customer", due: "Valid until", words: "pi advance invoice" },
  payment_request: { name: "Payment request", group: "Bills and money", money: true, party: "Customer", due: "Pay by", words: "demand stage payment due" },
  receipt: { name: "Payment receipt", group: "Bills and money", money: true, party: "Customer", words: "received money cash" },
  credit_note: { name: "Credit note", group: "Bills and money", money: true, party: "Customer", words: "return refund" },
  ra_bill: { name: "Running bill", group: "Bills and money", money: true, party: "Customer", words: "ra bill running account measurement" },
  no_dues: { name: "No dues certificate", group: "Bills and money", money: true, party: "Contractor", words: "ndc final settlement" },
  extra_work: { name: "Extra work order", group: "On site", money: true, party: "Customer", words: "variation change order additional" },
  challan: { name: "Delivery challan", group: "On site", party: "Receiver", words: "dc delivery note material" },
  measurement: { name: "Measurement sheet", group: "On site", party: "Contractor", words: "mb book quantity" },
  site_report: { name: "Daily site report", group: "On site", party: "Customer", words: "dpr dsr progress daily labour" },
  minutes: { name: "Minutes of meeting", group: "On site", party: "Customer", words: "mom meeting notes" },
  instruction: { name: "Site instruction", group: "On site", party: "Contractor", due: "Do by", words: "si order instruction defect" },
  handover: { name: "Handover certificate", group: "On site", party: "Customer", words: "handing over keys possession" },
  completion: { name: "Completion certificate", group: "On site", party: "Contractor", words: "completion warranty certificate" },
  letter: { name: "Letter", group: "Letters", party: "To", words: "cover general" },
  notice: { name: "Notice", group: "Letters", party: "To", due: "Answer by", words: "delay warning breach reminder" },
  offer: { name: "Offer letter", group: "People", people: true, party: "Employee", due: "Accept by", words: "job hr" },
  appointment: { name: "Appointment letter", group: "People", people: true, party: "Employee", words: "job hr employment contract" },
  experience: { name: "Experience letter", group: "People", people: true, party: "Employee", words: "relieving hr" },
  salary: { name: "Salary slip", group: "People", people: true, party: "Employee", words: "payslip wages hr" },
  other: { name: "Document", group: "Letters", party: "To", words: "blank other" },
};
export const GROUPS: Group[] = ["Win the job", "Buy and hire", "Bills and money", "On site", "Letters", "People"];
export const kindKeys = Object.keys(KINDS) as Kind[];

export const STATUS: Record<Status, { name: string; tone: "plain" | "warning" | "info" | "success" | "danger" }> = {
  draft: { name: "Draft", tone: "plain" },
  review: { name: "Waiting for approval", tone: "warning" },
  final: { name: "Finished", tone: "info" },
  sent: { name: "Sent", tone: "info" },
  signed: { name: "Signed", tone: "success" },
  declined: { name: "Change asked", tone: "danger" },
  cancelled: { name: "Cancelled", tone: "danger" },
};

/** Papers where a lawyer or accountant should look once at the wording. */
export const CHECK_WITH: Partial<Record<Kind, string>> = {
  agreement: "Let a local advocate read the wording once before you use it. Stamp duty differs from state to state.",
  subcontract: "Let a local advocate read the wording once before you use it. Stamp duty differs from state to state.",
  notice: "Let an advocate read a notice that may lead to a dispute.",
  invoice: "Let your accountant confirm the GST rate, the HSN or SAC codes and the place of supply once.",
  credit_note: "Let your accountant confirm the GST on it.",
  appointment: "Let someone who knows labour law in your state read the wording once.",
};
