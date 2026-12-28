"use client";
import * as React from "react";
import type { Editor, JSONContent } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import type { Company, Doc, Kind, Page, Remark } from "@/lib/documents/types";
import type { Source } from "@/lib/documents/project";
import type { Party } from "@/lib/works/types";
import type { Role } from "@/lib/documents/smart";
import type { Live } from "./live";

export type Panel = "fill" | "ai" | "page" | "outline" | "clauses" | "remarks" | "versions" | "send";
export type PagePart = "look" | "head" | "foot" | "cover" | "mark";
export interface Note {
  who: "me" | "ai" | "note";
  text: string;
}
export interface Desk {
  doc: Doc;
  /** The role may work with documents. */
  can: boolean;
  /** The text can be changed right now. */
  edit: boolean;
  kind: Kind;
  title: string;
  page: Page;
  values: Record<string, string>;
  own: string[];
  remarks: Remark[];
  total: number | null;
  company: Company | null;
  source: Source;
  editor: Editor | null;
  live: Live | null;
  /** Fields on the paper, in reading order. */
  keys: string[];
  missing: string[];
  panel: Panel | null;
  part: PagePart;
  field: string | null;
  talk: Note[];
  setTalk: React.Dispatch<React.SetStateAction<Note[]>>;
  open: (p: Panel | null, more?: { part?: PagePart; field?: string }) => void;
  setKind: (k: Kind) => void;
  setPage: (p: Partial<Page>) => void;
  setField: (key: string, v: string) => void;
  setProject: (id: string | null) => void;
  setParty: (p: Party) => void;
  setRemarks: (r: Remark[]) => void;
  /** Puts the unsaved changes away; false when that did not work. */
  save: () => Promise<boolean>;
  /** The paper as the service gave it back after a step. */
  renew: (d: Doc) => void;
  print: () => void;
  word: () => void;
  letterhead: () => void;
  template: () => void;
  /** Something the ribbon asks a panel to do; each has its own number. */
  cue: { what: "check" | "remark"; n: number } | null;
  tell: (what: "check" | "remark") => void;
}
export const DeskContext = React.createContext<Desk | null>(null);
export const useDesk = () => React.useContext(DeskContext)!;

/** Puts whole pieces on the page: in place of an empty line, else after the piece with the cursor. */
export function insertBlocks(editor: Editor, blocks: JSONContent[]) {
  const { state } = editor, $from = state.selection.$from;
  const nodes = blocks.map((b) => editor.schema.nodeFromJSON(b));
  const depth = $from.depth ? 1 : 0;
  const block = depth ? $from.node(1) : null;
  const from = depth ? $from.before(1) : $from.pos, to = depth ? $from.after(1) : $from.pos + (state.selection.empty ? 0 : ($from.nodeAfter?.nodeSize ?? 0));
  const tr = state.tr, empty = block?.type.name === "paragraph" && block.content.size === 0;
  const at = empty ? from : to;
  tr.replaceWith(at, to, nodes);
  const end = at + nodes.reduce((n, x) => n + x.nodeSize, 0);
  // a place to go on writing below
  if (end >= tr.doc.content.size && nodes[nodes.length - 1]?.type.name !== "paragraph") tr.insert(end, editor.schema.nodes.paragraph.create());
  const inside = nodes[0]?.type.name === "table" ? at + 3 : end;
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(inside, tr.doc.content.size)), nodes[0]?.type.name === "table" ? 1 : -1));
  editor.view.dispatch(tr.scrollIntoView());
  editor.view.focus();
}

/** The table around the cursor. */
export function tableAt(editor: Editor) {
  const $from = editor.state.selection.$from;
  for (let d = $from.depth - 1; d > 0; d--) if ($from.node(d).type.name === "table") {
    const row = $from.node(d + 1), k = $from.index(d + 1);
    let col = 0;
    for (let i = 0; i < Math.min(k, row.childCount); i++) col += row.child(i).attrs.colspan;
    return { table: $from.node(d), pos: $from.before(d), row: $from.index(d), col, cell: row.child(Math.min(k, row.childCount - 1)) };
  }
  return null;
}
/** What a column means for the sums. */
export function setRole(editor: Editor, role: Role | null) {
  const t = tableAt(editor);
  if (!t) return;
  let pos = t.pos + 2, col = 0;
  const first = t.table.child(0), tr = editor.state.tr;
  for (let i = 0; i < first.childCount; i++) {
    const c = first.child(i);
    if (t.col >= col && t.col < col + c.attrs.colspan) { tr.setNodeMarkup(pos, null, { ...c.attrs, role }); break; }
    col += c.attrs.colspan; pos += c.nodeSize;
  }
  if (!t.table.attrs.smart) tr.setNodeMarkup(t.pos, null, { ...t.table.attrs, smart: "1" });
  editor.view.dispatch(tr);
}
