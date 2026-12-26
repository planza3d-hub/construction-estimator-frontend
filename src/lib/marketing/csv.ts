import type { NewLead } from "./types";

/** Rows of a CSV or of cells copied from Excel, with quotes respected. */
export function parseTable(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, "");
  const head = t.split(/\r?\n/, 1)[0];
  const sep = [",", ";", "\t"].map((c) => [c, head.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === sep) {
      row.push(cell.trim());
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

export type Column = "name" | "phone" | "email" | "city" | "requirement";
export const COLUMNS: { id: Column; label: string; words: RegExp }[] = [
  { id: "phone", label: "Phone", words: /phone|mobile|contact|whats|number|फोन/i },
  { id: "email", label: "Email", words: /mail/i },
  { id: "city", label: "City", words: /city|location|place|area|town/i },
  { id: "requirement", label: "What they need", words: /require|need|interest|project|service|type|remark|message|note/i },
  { id: "name", label: "Name", words: /name|customer|client|person/i },
];

/** Which column holds what, from the headings. */
export function guess(head: string[]): Partial<Record<Column, number>> {
  const out: Partial<Record<Column, number>> = {};
  const used = new Set<number>();
  for (const c of COLUMNS) {
    const i = head.findIndex((h, n) => !used.has(n) && c.words.test(h));
    if (i >= 0) {
      out[c.id] = i;
      used.add(i);
    }
  }
  return out;
}

export function toLeads(rows: string[][], map: Partial<Record<Column, number>>, consent: boolean): NewLead[] {
  const at = (r: string[], c: Column) => (map[c] === undefined ? "" : (r[map[c]] ?? ""));
  return rows.map((r) => ({
    name: at(r, "name"),
    // Excel turns long numbers into 9.87654E+09 or 9876543210.0
    phone: /^[\d.]+e\+?\d+$/i.test(at(r, "phone")) ? String(Number(at(r, "phone"))) : at(r, "phone").replace(/\.0$/, ""),
    email: at(r, "email"),
    city: at(r, "city"),
    requirement: at(r, "requirement"),
    source: "import",
    consent,
  }));
}

/** A cell that a spreadsheet will not run as a formula. */
const cell = (v: unknown) => {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=@\t\r-]/.test(s) || /^\+(?!\d+$)/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (head: string[], rows: unknown[][]) => "\uFEFF" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
