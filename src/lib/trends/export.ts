// The build sheet as a page to print and as a table for Excel.
import type { Line, Sheet } from "./spec";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const save = (b: Blob, name: string) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
const fileName = (t: string) => t.replace(/[^\p{L}\p{N}-]+/gu, "_");

export function csvOf(s: Sheet): string {
  const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const row = (kind: string, l: Line) => [kind, l.name, l.finish, l.color.toUpperCase(), (l.second ?? "").toUpperCase(), l.size, l.at].map(cell).join(",");
  return ["﻿" + ["Part", "Name", "Finish", "Colour", "Second colour", "Size (mm)", "Place"].map(cell).join(","), ...s.surfaces.map((l) => row("Surface", l)), ...s.pieces.map((l) => row("Piece", l))].join("\r\n");
}
export const saveCsv = (s: Sheet) => save(new Blob([csvOf(s)], { type: "text/csv;charset=utf-8" }), `${fileName(s.title)}_build_sheet.csv`);

/** Opens the sheet in a window of its own, ready to print. False when the browser blocks windows. */
export function printSheet(s: Sheet, picture: string | null): boolean {
  const w = window.open("", "_blank");
  if (!w) return false;
  const line = (l: Line) => `<tr><td><i style="background:${esc(l.color)}"></i>${l.second ? `<i style="background:${esc(l.second)}"></i>` : ""}</td><td><b>${esc(l.name)}</b></td><td>${esc(l.finish)}</td><td>${esc(l.color.toUpperCase())}${l.second ? `<br>${esc(l.second.toUpperCase())}` : ""}</td><td>${esc(l.size)}</td><td>${esc(l.at)}</td></tr>`;
  const table = (head: string, list: Line[]) => (list.length ? `<h2>${head}</h2><table><thead><tr><th></th><th>Name</th><th>Finish</th><th>Colour</th><th>Size, mm</th><th>Place</th></tr></thead><tbody>${list.map(line).join("")}</tbody></table>` : "");
  w.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(s.title)} – build sheet</title><style>body{font:13px/1.45 system-ui,sans-serif;color:#14181c;margin:28px;max-width:960px}h1{font-size:26px;margin:0}h2{font-size:16px;margin:24px 0 6px}img{width:100%;max-height:420px;object-fit:cover;border-radius:10px;margin:16px 0 0}table{border-collapse:collapse;width:100%}th{text-align:left;font-weight:600;border-bottom:2px solid #14181c;padding:5px 8px}td{border-bottom:1px solid #ddd;padding:5px 8px;vertical-align:top}i{display:inline-block;width:20px;height:20px;border-radius:4px;margin-right:3px;border:1px solid #0003;print-color-adjust:exact;-webkit-print-color-adjust:exact}tr{break-inside:avoid}p{margin:4px 0;color:#555}</style></head><body><h1>${esc(s.title)}</h1><p>${esc(s.size)}</p>${picture ? `<img src="${esc(new URL(picture, location.href).href)}" alt="">` : ""}${table("Surfaces and finishes", s.surfaces)}${table("Pieces", s.pieces)}<p style="margin-top:18px">Sizes are width × depth × height, unless they are for the house front. Places are measured to the middle of the piece from the left and the lower wall of the plan. Colour codes are for the screen: match them with a paint or laminate card before ordering.</p></body></html>`);
  w.document.close();
  const go = () => setTimeout(() => w.print(), 150);
  const img = w.document.images[0];
  if (img && !img.complete) {
    img.onload = go;
    img.onerror = go;
  } else go();
  return true;
}
