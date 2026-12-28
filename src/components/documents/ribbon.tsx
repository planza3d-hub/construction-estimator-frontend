"use client";
import * as React from "react";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart, Baseline, Bold, BookMarked, Calculator, ChevronDown, Columns3, Eraser, FileInput, FileStack, FolderKanban, Highlighter, History, Image as ImageIcon, IndentDecrease, IndentIncrease,
  Italic, LayoutPanelTop, Link2, List, ListOrdered, ListTree, MessageSquarePlus, Minus, PaintBucket, Paintbrush, PanelBottom, PanelTop, PenLine, Percent, PictureInPicture2, Plus, Quote, Redo2, Rows3, Search, SeparatorHorizontal, Sigma, SpellCheck2, Strikethrough, Subscript, Superscript, Table2, TableCellsMerge, TableCellsSplit, TextCursorInput, Trash2, Type, Underline, Undo2, Variable, Sparkles, StickyNote, Maximize, Droplets, Frame,
} from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { FIELDS, fieldName, newKey } from "@/lib/documents/fields";
import { toBlocks } from "@/lib/documents/html";
import { FONTS, LOOKS, MARGINS } from "@/lib/documents/looks";
import { boqTable, extraTable, materialTable, payTable, summaryTable } from "@/lib/documents/project";
import { ROLES, type Role, type RowKind } from "@/lib/documents/smart";
import type { LookKey, Page, Slot } from "@/lib/documents/types";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip } from "@/components/ui/tooltip";
import { Swatches } from "./colours";
import { insertBlocks, setRole, tableAt, useDesk } from "./desk-context";
import { addLine } from "./live";
import { pickFile, upload } from "./pick";

type Icon = React.ComponentType<{ className?: string }>;
const stay = (e: React.MouseEvent) => e.preventDefault();
const flat = "inline-flex h-8 min-w-8 shrink-0 items-center justify-center gap-1 rounded-md px-1.5 text-[13px] transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-35 aria-pressed:bg-primary-soft aria-pressed:text-primary-soft-foreground [&_svg]:size-4";

export const Tool = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: Icon; name: string; keys?: string; on?: boolean; menu?: boolean; text?: string }>(function Tool({ icon: I, name, keys, on, menu, text, className, ...p }, ref) {
  return (
    <Tooltip content={name} shortcut={keys} side="bottom">
      <button ref={ref} type="button" aria-label={name} aria-pressed={on === undefined ? undefined : on} onMouseDown={stay} className={cn(flat, className)} {...p}><I />{text && <span>{text}</span>}{menu && <ChevronDown className="!size-3 opacity-60" />}</button>
    </Tooltip>
  );
});
/** Picture above, word below: what is put on the page. */
const Big = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: Icon; name: string; menu?: boolean; on?: boolean }>(function Big({ icon: I, name, menu, on, className, ...p }, ref) {
  return <button ref={ref} type="button" onMouseDown={stay} aria-pressed={on} className={cn("inline-flex h-14 min-w-14 shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-medium leading-none transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-35 aria-pressed:bg-primary-soft aria-pressed:text-primary-soft-foreground [&>svg]:size-[18px]", className)} {...p}><I /><span className="flex items-center gap-0.5 whitespace-nowrap">{name}{menu && <ChevronDown className="size-3 opacity-60" />}</span></button>;
});
const Group = ({ children, label }: { children: React.ReactNode; label: string }) => <div role="group" aria-label={label} className="flex items-center gap-0.5 border-r px-2 first:pl-0 last:border-0 max-md:shrink-0">{children}</div>;

export type Tab = "home" | "insert" | "page" | "table" | "review";
export const TABS: [Tab, string][] = [["home", "Home"], ["insert", "Insert"], ["page", "Page"], ["table", "Table"], ["review", "Review"]];

export function Ribbon({ tab, onFind }: { tab: Tab; onFind: () => void }) {
  const { editor, edit } = useDesk();
  if (!editor || !edit) return null;
  return <div role="toolbar" aria-label="Tools" className="flex min-h-[4.25rem] items-center gap-y-1 border-b bg-card px-3 py-1 max-md:min-h-12 max-md:overflow-x-auto max-md:[scrollbar-width:none] md:flex-wrap">{tab === "home" ? <Home e={editor} onFind={onFind} /> : tab === "insert" ? <Insert e={editor} /> : tab === "page" ? <PageTab /> : tab === "table" ? <TableTab e={editor} /> : <Review e={editor} />}</div>;
}

// ---------------------------------------------------------------- home

const PT = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48];
const pt = (v: string | null | undefined) => (v ? Math.round(parseFloat(v) * (v.endsWith("px") ? 0.75 : 1) * 10) / 10 : null);
function Home({ e, onFind }: { e: Editor; onFind: () => void }) {
  const { page } = useDesk();
  const s = useEditorState({
    editor: e,
    selector: ({ editor: x }) => {
      const t = x.getAttributes("textStyle"), level = x.isActive("heading") ? Number(x.getAttributes("heading").level) : 0, block = x.getAttributes(level ? "heading" : "paragraph");
      return {
        bold: x.isActive("bold"), italic: x.isActive("italic"), underline: x.isActive("underline"), strike: x.isActive("strike"), sub: x.isActive("subscript"), sup: x.isActive("superscript"),
        font: (t.fontFamily as string | undefined)?.split(",")[0].replace(/["']/g, "") ?? null, size: pt(t.fontSize), color: (t.color as string) ?? null, mark: x.isActive("highlight") ? ((x.getAttributes("highlight").color as string) ?? "#fff59d") : null,
        level, align: (["center", "right", "justify"].find((a) => x.isActive({ textAlign: a })) ?? "left") as string, bullet: x.isActive("bulletList"), ordered: x.isActive("orderedList"), before: (block.before as number | null) ?? null, after: (block.after as number | null) ?? null, quote: x.isActive("blockquote"),
        undo: x.can().undo(), redo: x.can().redo(), link: x.isActive("link") ? (x.getAttributes("link").href as string) : null,
      };
    },
  });
  const [brush, setBrush] = React.useState(false);
  const run = () => e.chain().focus();
  const base = s.level ? page.text * [1, 1.95, 1.24, 1.06, 1][s.level] : page.text, size = s.size ?? Math.round(base * 10) / 10;
  const setSize = (n: number) => run().setFontSize(`${n}pt`).run();
  const block = (a: Record<string, unknown>) => run().updateAttributes("paragraph", a).updateAttributes("heading", a).run();
  // copies how the marked text looks to the next text that is marked
  React.useEffect(() => {
    if (!brush) return;
    const marks = e.state.storedMarks ?? e.state.selection.$from.marks(), from = e.state.selection.from, dom = e.view.dom;
    const end = () => setTimeout(() => {
      const { from: a, to: b, empty } = e.state.selection;
      if (empty || a === from) return;
      const tr = e.state.tr;
      for (const m of Object.values(e.schema.marks)) if (m.name !== "remark" && m.name !== "link") tr.removeMark(a, b, m);
      for (const m of marks) if (m.type.name !== "remark" && m.type.name !== "link") tr.addMark(a, b, m);
      e.view.dispatch(tr);
      setBrush(false);
    });
    dom.classList.add("cursor-copy");
    dom.addEventListener("mouseup", end);
    return () => { dom.classList.remove("cursor-copy"); dom.removeEventListener("mouseup", end); };
  }, [brush, e]);
  return (
    <>
      <Group label="Undo"><Tool icon={Undo2} name="Undo" keys="Ctrl Z" disabled={!s.undo} onClick={() => run().undo().run()} /><Tool icon={Redo2} name="Redo" keys="Ctrl Y" disabled={!s.redo} onClick={() => run().redo().run()} /><Tool icon={Paintbrush} name="Copy the look to other text" on={brush} onClick={() => setBrush(!brush)} /></Group>
      <Group label="Style">
        <DropdownMenu>
          <DropdownMenuTrigger asChild><button type="button" onMouseDown={stay} aria-label="Style" className={cn(flat, "w-32 justify-between border bg-background px-2.5")}><span className="truncate">{["Text", "Title", "Heading", "Subheading", "Small heading"][s.level]}</span><ChevronDown className="!size-3 opacity-60" /></button></DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            {[["Text", 0, "text-sm"], ["Title", 1, "text-xl font-bold"], ["Heading", 2, "text-base font-bold"], ["Subheading", 3, "text-sm font-bold"], ["Small heading", 4, "text-[13px] font-semibold text-muted-foreground"]].map(([n, l, c]) => <DropdownMenuItem key={n} onSelect={() => (l ? run().setHeading({ level: l as 1 | 2 | 3 | 4 }).run() : run().setParagraph().run())}><span className={String(c)} style={{ fontFamily: l ? page.headFont : page.font }}>{n}</span></DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
        <select aria-label="Font" value={s.font ?? ""} onChange={(x) => (x.target.value ? run().setFontFamily(x.target.value).run() : run().unsetFontFamily().run())} className="h-8 w-32 rounded-md border bg-background px-1.5 text-[13px]">
          <option value="">{s.level ? page.headFont : page.font}</option>{FONTS.map((f) => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}
        </select>
        <select aria-label="Size" value={PT.includes(size) ? size : ""} onChange={(x) => setSize(Number(x.target.value))} className="tabular h-8 w-15 rounded-md border bg-background px-1 text-[13px]">
          {!PT.includes(size) && <option value="">{size}</option>}{PT.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </Group>
      <Group label="Letters">
        <Tool icon={Bold} name="Bold" keys="Ctrl B" on={s.bold} onClick={() => run().toggleBold().run()} />
        <Tool icon={Italic} name="Italic" keys="Ctrl I" on={s.italic} onClick={() => run().toggleItalic().run()} />
        <Tool icon={Underline} name="Underline" keys="Ctrl U" on={s.underline} onClick={() => run().toggleUnderline().run()} />
        <Popover><PopoverTrigger asChild><button type="button" onMouseDown={stay} aria-label="Colour of the text" title="Colour of the text" className={flat}><span className="flex flex-col items-center"><Baseline /><span className="-mt-0.5 h-1 w-4 rounded-sm" style={{ background: s.color ?? "#14181c" }} /></span></button></PopoverTrigger><PopoverContent><Swatches label="Colour of the text" value={s.color} clear="Automatic" onChange={(c) => (c ? run().setColor(c).run() : run().unsetColor().run())} /></PopoverContent></Popover>
        <Popover><PopoverTrigger asChild><button type="button" onMouseDown={stay} aria-label="Marker" title="Marker" className={flat}><span className="flex flex-col items-center"><Highlighter /><span className="-mt-0.5 h-1 w-4 rounded-sm border border-black/10" style={{ background: s.mark ?? "#fff59d" }} /></span></button></PopoverTrigger><PopoverContent><Swatches label="Marker" light value={s.mark} clear="No marker" onChange={(c) => (c ? run().setHighlight({ color: c }).run() : run().unsetHighlight().run())} /></PopoverContent></Popover>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Tool icon={Type} name="More for letters" menu /></DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem onSelect={() => run().toggleStrike().run()}><Strikethrough /> Crossed out</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => run().unsetSuperscript().toggleSubscript().run()}><Subscript /> Lower: H₂O</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => run().unsetSubscript().toggleSuperscript().run()}><Superscript /> Raised: m²</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => run().toggleBlockquote().run()}><Quote /> Quotation</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => run().unsetAllMarks().run()}><Eraser /> Clear all formatting</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </Group>
      <Group label="Paragraph">
        {([["left", AlignLeft, "Left"], ["center", AlignCenter, "Centre"], ["right", AlignRight, "Right"], ["justify", AlignJustify, "Both sides"]] as const).map(([a, I, n]) => <Tool key={a} icon={I} name={n} on={s.align === a} onClick={() => run().setTextAlign(a).run()} />)}
        <Tool icon={List} name="List with points" on={s.bullet} onClick={() => run().toggleBulletList().run()} />
        <Tool icon={ListOrdered} name="Numbered list" on={s.ordered} onClick={() => run().toggleOrderedList().run()} />
        <Tool icon={IndentDecrease} name="Move left" onClick={() => { if (!run().liftListItem("listItem").run()) block({ indent: Math.max(0, (Number(e.getAttributes("paragraph").indent) || 0) - 1) }); }} />
        <Tool icon={IndentIncrease} name="Move right" onClick={() => { if (!run().sinkListItem("listItem").run() && !e.isActive("listItem")) block({ indent: Math.min(8, (Number(e.getAttributes("paragraph").indent) || 0) + 1) }); }} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Tool icon={SeparatorHorizontal} name="Space around the paragraph" menu /></DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>Space above</DropdownMenuLabel>{[null, 6, 12, 24, 48].map((n) => <DropdownMenuItem key={`b${n}`} onSelect={() => block({ before: n })}><span className={cn(s.before === n && "font-semibold")}>{n === null ? "Usual" : `${n} pt`}</span></DropdownMenuItem>)}
            <DropdownMenuSeparator /><DropdownMenuLabel>Space below</DropdownMenuLabel>{[null, 0, 6, 12, 24].map((n) => <DropdownMenuItem key={`a${n}`} onSelect={() => block({ after: n })}><span className={cn(s.after === n && "font-semibold")}>{n === null ? "Usual" : `${n} pt`}</span></DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
      </Group>
      <Group label="Find"><LinkTool e={e} href={s.link} /><Tool icon={Search} name="Find and replace" keys="Ctrl F" onClick={onFind} /></Group>
    </>
  );
}

function LinkTool({ e, href }: { e: Editor; href: string | null }) {
  const [open, setOpen] = React.useState(false);
  const [v, setV] = React.useState("");
  const put = (x: React.FormEvent) => {
    x.preventDefault();
    const url = /^(https?:|mailto:|tel:)/i.test(v.trim()) ? v.trim() : /@/.test(v) ? `mailto:${v.trim()}` : `https://${v.trim()}`;
    if (e.state.selection.empty && !href) e.chain().focus().insertContent({ type: "text", text: v.trim(), marks: [{ type: "link", attrs: { href: url } }] }).run();
    else e.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) setV(href ?? ""); }}>
      <PopoverTrigger asChild><button type="button" onMouseDown={stay} aria-label="Link" title="Link" aria-pressed={!!href} className={flat}><Link2 /></button></PopoverTrigger>
      <PopoverContent className="w-72"><form onSubmit={put} className="flex gap-2"><Input aria-label="Address of the link" autoFocus value={v} onChange={(x) => setV(x.target.value)} placeholder="www.example.com" className="h-8" /><Button size="sm" type="submit" disabled={!v.trim()}>Set</Button></form>{href && <button type="button" className="mt-2 text-xs text-muted-foreground hover:underline" onClick={() => { e.chain().focus().extendMarkRange("link").unsetLink().run(); setOpen(false); }}>Remove the link</button>}</PopoverContent>
    </Popover>
  );
}

// ---------------------------------------------------------------- insert

const th = (r: Role, n: string) => `<th data-role="${r}">${n}</th>`;
const sumRow = (k: RowKind, n: string, span: number) => `<tr data-kind="${k}"><td colspan="${span}">${n}</td><td></td></tr>`;
const PRICES: { name: string; about: string; html: string }[] = [
  { name: "Quantity × rate", about: "One GST for the whole table", html: `<table data-smart="1"><tr>${th("sr", "No.")}${th("what", "Description")}${th("unit", "Unit")}${th("qty", "Qty")}${th("rate", "Rate (₹)")}${th("amount", "Amount (₹)")}</tr>${'<tr data-kind="item"><td></td><td></td><td></td><td></td><td></td><td></td></tr>'.repeat(2)}${sumRow("sub", "Sub total", 5)}${sumRow("pct", "GST 18%", 5)}${sumRow("total", "Total", 5)}<tr data-kind="words"><td colspan="6"></td></tr></table>` },
  { name: "GST for each line", about: "With HSN or SAC code, as on tax invoices", html: `<table data-smart="1"><tr>${th("sr", "No.")}${th("what", "Description")}${th("hsn", "HSN/SAC")}${th("unit", "Unit")}${th("qty", "Qty")}${th("rate", "Rate (₹)")}${th("gst", "GST %")}${th("amount", "Amount (₹)")}</tr>${'<tr data-kind="item"><td></td><td></td><td></td><td></td><td></td><td></td><td>18</td><td></td></tr>'.repeat(2)}${sumRow("sub", "Sub total", 7)}${sumRow("linetax", "GST", 7)}${sumRow("total", "Total", 7)}<tr data-kind="words"><td colspan="8"></td></tr></table>` },
  { name: "Only amounts", about: "Lump sums, one per line", html: `<table data-smart="1"><tr>${th("sr", "No.")}${th("what", "Description")}${th("amount", "Amount (₹)")}</tr>${'<tr data-kind="item"><td></td><td></td><td></td></tr>'.repeat(3)}${sumRow("total", "Total", 2)}</table>` },
  { name: "Payment stages", about: "Shares in % of the price table", html: `<table data-smart="1" data-base="sum"><tr>${th("sr", "No.")}${th("what", "Stage")}${th("share", "Share %")}${th("amount", "Amount (₹)")}</tr>${[["On signing", 10], ["Foundation finished", 30], ["Roof slab cast", 30], ["Handing over", 30]].map(([a, b]) => `<tr data-kind="item"><td></td><td>${a}</td><td>${b}</td><td></td></tr>`).join("")}${sumRow("total", "Total", 3)}</table>` },
];
const SIGNS: [string, Slot[]][] = [
  ["Your company and the other side", [{ id: "s1", who: "company", label: "For {{company.name}}" }, { id: "s2", who: "client", label: "Accepted" }]],
  ["Only your company", [{ id: "s1", who: "company", label: "For {{company.name}}" }]],
  ["Both sides with two witnesses", [{ id: "s1", who: "company", label: "For {{company.name}}" }, { id: "s2", who: "client", label: "Customer" }, { id: "s3", who: "witness", label: "Witness 1" }, { id: "s4", who: "witness", label: "Witness 2" }]],
];
const NOTE = '<table data-look="note"><tr><td><p>What should stand out</p></td></tr></table>';

export async function putPicture(e: Editor, f: File) {
  try { insertBlocks(e, [{ type: "image", attrs: { src: await upload(f, f.name), width: 60, side: "center", alt: "" } }]); } catch (x) { toast.error(errorMessage(x)); }
}
/** Everything that can be put on the page; also behind "/". */
export function useInserts(): { id: string; name: string; words: string; icon: Icon; run: (e: Editor) => void }[] {
  const { source, open } = useDesk();
  const html = (h: string) => (e: Editor) => insertBlocks(e, toBlocks(h));
  const est = source.estimate;
  return [
    { id: "h1", name: "Title", words: "heading", icon: Type, run: (e) => e.chain().focus().setHeading({ level: 1 }).run() },
    { id: "h2", name: "Heading", words: "chapter", icon: Type, run: (e) => e.chain().focus().setHeading({ level: 2 }).run() },
    { id: "ul", name: "List", words: "points bullets", icon: List, run: (e) => e.chain().focus().toggleBulletList().run() },
    { id: "ol", name: "Numbered list", words: "steps", icon: ListOrdered, run: (e) => e.chain().focus().toggleOrderedList().run() },
    ...PRICES.map((p, i) => ({ id: `p${i}`, name: p.name, words: `price table boq invoice ${p.about}`, icon: Calculator, run: html(p.html) })),
    ...(est?.boq.length ? [{ id: "boq", name: "Bill of quantities of the project", words: "boq estimate items", icon: FolderKanban, run: html(boqTable(est)) }] : []),
    ...(est?.by_work_head.length ? [{ id: "sum", name: "Estimate, part by part", words: "price summary", icon: FolderKanban, run: html(summaryTable(est)) }] : []),
    ...(est?.materials.length ? [{ id: "mat", name: "Materials to buy", words: "cement steel purchase", icon: FolderKanban, run: html(materialTable(est)) }] : []),
    ...(source.money?.payments.length ? [{ id: "pay", name: "Payment plan of the customer", words: "stages money", icon: FolderKanban, run: html(payTable(source.money)) }] : []),
    ...source.extra.slice(0, 6).map((c) => ({ id: `x${c.id}`, name: `Extra work: ${c.title}`, words: "variation", icon: FolderKanban, run: html(extraTable(c)) })),
    { id: "table", name: "Empty table", words: "grid rows columns", icon: Table2, run: html(`<table><tr><th></th><th></th><th></th></tr>${"<tr><td></td><td></td><td></td></tr>".repeat(2)}</table>`) },
    { id: "pic", name: "Picture", words: "photo image", icon: ImageIcon, run: (e) => pickFile("image/png,image/jpeg,image/webp", true, (f) => void (async () => { for (const x of f) await putPicture(e, x); })()) },
    { id: "sign", name: "Place to sign", words: "signature", icon: PenLine, run: (e) => insertBlocks(e, [{ type: "signs", attrs: { slots: SIGNS[0][1] } }]) },
    { id: "clause", name: "Clause from the library", words: "terms", icon: BookMarked, run: () => open("clauses") },
    { id: "note", name: "Box that stands out", words: "note hint", icon: StickyNote, run: html(NOTE) },
    { id: "break", name: "New page", words: "break", icon: FileStack, run: (e) => insertBlocks(e, [{ type: "pageBreak" }, { type: "paragraph" }]) },
    { id: "toc", name: "List of contents", words: "toc index", icon: ListTree, run: (e) => insertBlocks(e, [{ type: "contents" }]) },
    { id: "hr", name: "Line", words: "rule", icon: Minus, run: (e) => insertBlocks(e, [{ type: "horizontalRule" }]) },
  ];
}
function Insert({ e }: { e: Editor }) {
  const { open } = useDesk();
  const all = useInserts(), one = (id: string) => () => all.find((x) => x.id === id)!.run(e);
  const mine = all.filter((x) => x.icon === FolderKanban);
  return (
    <>
      <Group label="Tables">
        <GridPick e={e} />
        <DropdownMenu><DropdownMenuTrigger asChild><Big icon={Calculator} name="Price table" menu /></DropdownMenuTrigger><DropdownMenuContent align="start" className="w-72">{PRICES.map((p, i) => <DropdownMenuItem key={p.name} onSelect={one(`p${i}`)}><span><span className="block font-medium">{p.name}</span><span className="block text-xs text-muted-foreground">{p.about}</span></span></DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>
        <DropdownMenu><DropdownMenuTrigger asChild><Big icon={FolderKanban} name="From the project" menu disabled={!mine.length} title={mine.length ? undefined : "Choose a project with an estimate under Fill in"} /></DropdownMenuTrigger><DropdownMenuContent align="start" className="w-72">{mine.map((x) => <DropdownMenuItem key={x.id} onSelect={() => x.run(e)}>{x.name}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>
      </Group>
      <Group label="Text">
        <FieldPick e={e} />
        <Big icon={BookMarked} name="Clause" onClick={() => open("clauses")} />
        <DropdownMenu><DropdownMenuTrigger asChild><Big icon={PenLine} name="Signature" menu /></DropdownMenuTrigger><DropdownMenuContent align="start" className="w-64">{SIGNS.map(([n, slots]) => <DropdownMenuItem key={n} onSelect={() => insertBlocks(e, [{ type: "signs", attrs: { slots } }])}>{n}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>
      </Group>
      <Group label="Pieces"><Big icon={ImageIcon} name="Picture" onClick={one("pic")} /><Big icon={StickyNote} name="Note box" onClick={one("note")} /><Big icon={Minus} name="Line" onClick={one("hr")} /><Symbols e={e} /></Group>
      <Group label="Pages"><Big icon={FileStack} name="New page" onClick={one("break")} /><Big icon={ListTree} name="Contents" onClick={one("toc")} /><Big icon={LayoutPanelTop} name="Cover" onClick={() => open("page", { part: "cover" })} /></Group>
    </>
  );
}
function Symbols({ e }: { e: Editor }) {
  return <Popover><PopoverTrigger asChild><Big icon={Sigma} name="Symbol" menu /></PopoverTrigger><PopoverContent className="grid w-60 grid-cols-8 gap-1">{[..."₹²³°±×÷½¼¾≤≥≈∅Ø√µ§©®™•→✓✗☐☑“”–—…"].map((c) => <button key={c} type="button" aria-label={`Insert ${c}`} onMouseDown={stay} onClick={() => e.chain().focus().insertContent(c).run()} className="flex size-6 items-center justify-center rounded hover:bg-accent">{c}</button>)}</PopoverContent></Popover>;
}
function GridPick({ e }: { e: Editor }) {
  const [at, setAt] = React.useState<[number, number]>([3, 3]);
  const [open, setOpen] = React.useState(false);
  const put = (r: number, c: number) => { setOpen(false); insertBlocks(e, toBlocks(`<table><tr>${"<th></th>".repeat(c)}</tr>${`<tr>${"<td></td>".repeat(c)}</tr>`.repeat(Math.max(1, r - 1))}</table>`)); };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><Big icon={Table2} name="Table" menu /></PopoverTrigger>
      <PopoverContent>
        <div className="grid grid-cols-8 gap-1">{Array.from({ length: 64 }, (_, i) => { const r = Math.floor(i / 8) + 1, c = (i % 8) + 1; return <button key={i} type="button" aria-label={`${r} rows, ${c} columns`} onMouseEnter={() => setAt([r, c])} onFocus={() => setAt([r, c])} onClick={() => put(r, c)} className={cn("size-4.5 rounded-[3px] border", r <= at[0] && c <= at[1] ? "border-foreground/50 bg-brand" : "bg-muted")} />; })}</div>
        <p className="mt-2 text-center text-xs text-muted-foreground">{at[0]} rows, {at[1]} columns</p>
      </PopoverContent>
    </Popover>
  );
}
function FieldPick({ e }: { e: Editor }) {
  const { keys, open } = useDesk();
  const [q, setQ] = React.useState("");
  const [on, setOn] = React.useState(false);
  const own = keys.filter((k) => k.startsWith("x."));
  const put = (key: string) => { setOn(false); e.chain().focus().insertContent({ type: "field", attrs: { key } }).run(); if (key.startsWith("x.") && !own.includes(key)) open("fill", { field: key }); };
  const groups = [...(own.length ? [{ group: "On this document", items: own.map((k) => [k, fieldName(k)] as [string, string]) }] : []), ...FIELDS].map((g) => ({ ...g, items: g.items.filter(([, n]) => n.toLowerCase().includes(q.trim().toLowerCase())) })).filter((g) => g.items.length);
  return (
    <Popover open={on} onOpenChange={(o) => { setOn(o); setQ(""); }}>
      <PopoverTrigger asChild><Big icon={Variable} name="Field" menu /></PopoverTrigger>
      <PopoverContent className="w-72 p-2">
        <Input autoFocus aria-label="Search a field, or name a new one" placeholder="Search, or name a new one" value={q} onChange={(x) => setQ(x.target.value)} className="mb-2 h-8" />
        <div className="max-h-72 overflow-y-auto">
          {groups.map((g) => <div key={g.group} className="mb-1.5"><p className="px-2 py-1 text-[11px] font-semibold text-muted-foreground">{g.group}</p>{g.items.map(([k, n]) => <button key={k} type="button" onClick={() => put(k)} className="block w-full rounded-md px-2 py-1 text-left text-[13px] hover:bg-accent">{n}</button>)}</div>)}
          {q.trim() && <button type="button" onClick={() => put(newKey(q.trim()))} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] font-medium hover:bg-accent"><Plus className="size-4" /> New field “{q.trim()}”</button>}
        </div>
        <p className="border-t px-2 pt-2 text-[11px] text-muted-foreground">A field is filled in once and stands wherever you put it.</p>
      </PopoverContent>
    </Popover>
  );
}

// ---------------------------------------------------------------- page

function PageTab() {
  const { page, setPage, open } = useDesk();
  const pick = "h-8 rounded-md border bg-background px-1.5 text-[13px]";
  const same = MARGINS.find((m) => JSON.stringify(m.m) === JSON.stringify(page.margin));
  const [more, setMore] = React.useState(false);
  return (
    <>
      <Group label="Look">
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Big icon={Paintbrush} name="Look" menu /></DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="grid w-[25rem] grid-cols-2 gap-1">
            {(Object.keys(LOOKS) as LookKey[]).map((k) => { const l = LOOKS[k]; return <DropdownMenuItem key={k} className={cn("items-stretch gap-3", page.look === k && "bg-primary-soft")} onSelect={() => setPage({ look: k, accent: l.accent, font: l.font, headFont: l.headFont, ...(page.head.style === "picture" ? {} : { head: { ...page.head, style: l.head } }), ...(page.foot.style === "picture" ? {} : { foot: { ...page.foot, style: l.foot } }) })}><span className="w-2 shrink-0 rounded" style={{ background: l.accent }} /><span><span className="block font-semibold" style={{ fontFamily: l.headFont }}>{l.name}</span><span className="block text-xs text-muted-foreground">{l.about}</span></span></DropdownMenuItem>; })}
          </DropdownMenuContent>
        </DropdownMenu>
        <Popover><PopoverTrigger asChild><button type="button" className="inline-flex h-14 min-w-14 flex-col items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-medium leading-none hover:bg-accent"><span className="size-[18px] rounded-full border border-black/15" style={{ background: page.accent }} />Colour</button></PopoverTrigger><PopoverContent><Swatches label="Colour of the document" value={page.accent} onChange={(c) => c && setPage({ accent: c })} /></PopoverContent></Popover>
      </Group>
      <Group label="Fonts">
        <div className="grid grid-cols-[auto_8.5rem_auto_4rem] items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
          <label htmlFor="rb-hf">Headings</label><select id="rb-hf" className={cn(pick, "h-6.5 text-xs text-foreground")} value={page.headFont} onChange={(x) => setPage({ headFont: x.target.value })}>{FONTS.map((f) => <option key={f}>{f}</option>)}</select>
          <label htmlFor="rb-sz">Size</label><select id="rb-sz" className={cn(pick, "h-6.5 text-xs text-foreground")} value={page.text} onChange={(x) => setPage({ text: Number(x.target.value) })}>{[8, 9, 9.5, 10, 10.5, 11, 11.5, 12, 13, 14].map((n) => <option key={n} value={n}>{n} pt</option>)}</select>
          <label htmlFor="rb-tf">Text</label><select id="rb-tf" className={cn(pick, "h-6.5 text-xs text-foreground")} value={page.font} onChange={(x) => setPage({ font: x.target.value })}>{FONTS.map((f) => <option key={f}>{f}</option>)}</select>
          <label htmlFor="rb-ln">Lines</label><select id="rb-ln" className={cn(pick, "h-6.5 text-xs text-foreground")} value={page.line} onChange={(x) => setPage({ line: Number(x.target.value) })}>{[1.15, 1.25, 1.4, 1.55, 1.75, 2].map((n) => <option key={n} value={n}>{n}</option>)}</select>
        </div>
      </Group>
      <Group label="Paper">
        <div className="flex flex-col gap-1">
          <select aria-label="Size of the paper" className={cn(pick, "h-6.5 w-28 text-xs")} value={page.size} onChange={(x) => setPage({ size: x.target.value as Page["size"] })}>{["A4", "A5", "A3", "Letter", "Legal"].map((n) => <option key={n}>{n}</option>)}</select>
          <select aria-label="Direction of the paper" className={cn(pick, "h-6.5 w-28 text-xs")} value={page.wide ? "1" : ""} onChange={(x) => setPage({ wide: !!x.target.value })}><option value="">Upright</option><option value="1">Lying</option></select>
        </div>
        <Popover open={more} onOpenChange={setMore}>
          <PopoverTrigger asChild><Big icon={Maximize} name="Margins" menu /></PopoverTrigger>
          <PopoverContent className="w-64 space-y-1">
            {MARGINS.map((m) => <button key={m.name} type="button" onClick={() => { setPage({ margin: { ...m.m } }); setMore(false); }} className={cn("flex w-full justify-between rounded-md px-2 py-1.5 text-[13px] hover:bg-accent", same === m && "bg-primary-soft font-medium")}><span>{m.name}</span><span className="text-xs text-muted-foreground">{m.m.l} mm at the left</span></button>)}
            <div className="grid grid-cols-4 gap-2 border-t pt-2">{([["t", "Top"], ["r", "Right"], ["b", "Bottom"], ["l", "Left"]] as const).map(([k, n]) => <label key={k} className="text-[11px] text-muted-foreground">{n}<Input type="number" min={5} max={60} value={page.margin[k]} onChange={(x) => { const v = Number(x.target.value); if (v >= 5 && v <= 60) setPage({ margin: { ...page.margin, [k]: v } }); }} className="h-8 px-1.5 text-xs text-foreground" /></label>)}</div>
          </PopoverContent>
        </Popover>
      </Group>
      <Group label="Around the text">
        <Big icon={PanelTop} name="Letterhead" onClick={() => open("page", { part: "head" })} />
        <Big icon={PanelBottom} name="Foot" onClick={() => open("page", { part: "foot" })} />
        <Big icon={LayoutPanelTop} name="Cover" on={!!page.cover} onClick={() => open("page", { part: "cover" })} />
        <Big icon={Droplets} name="Watermark" on={!!page.mark} onClick={() => open("page", { part: "mark" })} />
        <Big icon={Frame} name="Border" on={page.border} onClick={() => setPage({ border: !page.border })} />
      </Group>
    </>
  );
}

// ---------------------------------------------------------------- table

const TABLE_LOOKS: [string, string][] = [["", "As the document"], ["grid", "Lines around all cells"], ["lines", "Lines between rows"], ["stripes", "Every other row coloured"], ["facts", "Name and value"], ["bare", "Without lines"], ["note", "Box that stands out"]];
function TableTab({ e }: { e: Editor }) {
  const { total } = useDesk();
  const s = useEditorState({ editor: e, selector: ({ editor: x }) => { const t = tableAt(x); return t ? { smart: !!t.table.attrs.smart, look: (t.table.attrs.look as string) ?? "", base: (t.table.attrs.base as string) ?? "", role: (() => { let c = 0; for (let i = 0; i < t.table.child(0).childCount; i++) { const h = t.table.child(0).child(i); if (t.col >= c && t.col < c + h.attrs.colspan) return (h.attrs.role as string) ?? ""; c += h.attrs.colspan; } return ""; })(), share: (() => { let y = false; t.table.child(0).forEach((h) => { if (h.attrs.role === "share") y = true; }); return y; })(), fill: (t.cell.attrs.fill as string) ?? null, valign: (t.cell.attrs.valign as string) ?? "top", merge: x.can().mergeCells(), split: x.can().splitCell() } : null; } });
  const run = () => e.chain().focus();
  if (!s) return <p className="flex h-10 items-center gap-2 px-1 text-[13px] text-muted-foreground"><Table2 className="size-4" /> Click into a table to change it. New tables are under Insert.</p>;
  const line = (k: RowKind | null) => () => { addLine(e, k); e.view.focus(); };
  return (
    <>
      <Group label="Rows">
        <Big icon={Plus} name="Line" onClick={line(s.smart ? "item" : null)} />
        {s.smart && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Big icon={Sigma} name="Sums" menu /></DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-64">
              {([["section", "Heading for a part"], ["sub", "Sub total"], ["pct", "Percent: GST, discount, TDS"], ["linetax", "GST of all lines"], ["fixed", "Fixed amount: advance, transport"], ["round", "Rounding to full rupees"], ["total", "Total"], ["words", "Total in words"]] as [RowKind, string][]).map(([k, n]) => <DropdownMenuItem key={k} onSelect={line(k)}>{n}</DropdownMenuItem>)}
              <DropdownMenuSeparator /><p className="px-2 py-1.5 text-xs text-muted-foreground">The words decide: “Less: TDS 2%” or “Discount 5%” is taken off, “GST 18%” is added.</p>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <DropdownMenu><DropdownMenuTrigger asChild><Big icon={Rows3} name="Row" menu /></DropdownMenuTrigger><DropdownMenuContent align="start"><DropdownMenuItem onSelect={() => { addLine(e, null, "before"); e.view.focus(); }}>Add above</DropdownMenuItem><DropdownMenuItem onSelect={line(null)}>Add below</DropdownMenuItem><DropdownMenuItem onSelect={() => run().deleteRow().run()}><Trash2 /> Delete the row</DropdownMenuItem><DropdownMenuItem onSelect={() => run().toggleHeaderRow().run()}>First row as heading, on or off</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
        <DropdownMenu><DropdownMenuTrigger asChild><Big icon={Columns3} name="Column" menu /></DropdownMenuTrigger><DropdownMenuContent align="start"><DropdownMenuItem onSelect={() => run().addColumnBefore().run()}>Add at the left</DropdownMenuItem><DropdownMenuItem onSelect={() => run().addColumnAfter().run()}>Add at the right</DropdownMenuItem><DropdownMenuItem onSelect={() => run().deleteColumn().run()}><Trash2 /> Delete the column</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
      </Group>
      <Group label="Cells">
        <Tool icon={TableCellsMerge} name="Join the marked cells" disabled={!s.merge} onClick={() => run().mergeCells().run()} />
        <Tool icon={TableCellsSplit} name="Split the cell" disabled={!s.split} onClick={() => run().splitCell().run()} />
        <Popover><PopoverTrigger asChild><button type="button" onMouseDown={stay} aria-label="Colour of the cell" title="Colour of the cell" className={flat}><PaintBucket /></button></PopoverTrigger><PopoverContent><Swatches label="Colour of the cell" light value={s.fill} clear="No colour" onChange={(c) => run().setCellAttribute("fill", c).run()} /></PopoverContent></Popover>
        {([["top", AlignVerticalJustifyStart, "Text at the top"], ["middle", AlignVerticalJustifyCenter, "Text in the middle"], ["bottom", AlignVerticalJustifyEnd, "Text at the bottom"]] as const).map(([v, I, n]) => <Tool key={v} icon={I} name={n} on={s.valign === v} onClick={() => run().setCellAttribute("valign", v === "top" ? null : v).run()} />)}
      </Group>
      <Group label="Table">
        <div className="grid grid-cols-[auto_11rem] items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
          <label htmlFor="rb-tl">Look</label><select id="rb-tl" className="h-6.5 rounded-md border bg-background px-1.5 text-xs text-foreground" value={s.look} onChange={(x) => run().updateAttributes("table", { look: x.target.value || null }).run()}>{TABLE_LOOKS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
          <label htmlFor="rb-cr">This column is</label><select id="rb-cr" className="h-6.5 rounded-md border bg-background px-1.5 text-xs text-foreground" value={s.role} onChange={(x) => setRole(e, (x.target.value || null) as Role | null)}><option value="">Text only</option>{(Object.entries(ROLES) as [Role, { name: string }][]).filter(([k]) => k !== "text").map(([k, r]) => <option key={k} value={k}>{r.name}</option>)}</select>
        </div>
        {s.share && <ShareOf e={e} base={s.base} total={total} />}
        <Big icon={Trash2} name="Delete" onClick={() => run().deleteTable().run()} />
      </Group>
    </>
  );
}
function ShareOf({ e, base, total }: { e: Editor; base: string; total: number | null }) {
  const fixed = !!base && base !== "sum" && !/^[a-z]+\./.test(base);
  const set = (v: string | null) => e.chain().updateAttributes("table", { base: v }).run();
  return (
    <label className="ml-2 flex flex-col gap-1 text-[11px] text-muted-foreground"><span className="flex items-center gap-1"><Percent className="size-3" /> The shares are parts of</span>
      <span className="flex gap-1"><select aria-label="The shares are parts of" className="h-6.5 rounded-md border bg-background px-1.5 text-xs text-foreground" value={fixed ? "fixed" : base || "sum"} onChange={(x) => set(x.target.value === "fixed" ? String(total ?? 0) : x.target.value)}><option value="sum">the price table</option><option value="fixed">an amount</option>{base && !fixed && base !== "sum" && <option value={base}>{fieldName(base)}</option>}</select>{fixed && <Input aria-label="Amount" defaultValue={base} onBlur={(x) => set(x.target.value || "0")} className="h-6.5 w-24 px-1.5 text-xs text-foreground" />}</span>
    </label>
  );
}

// ---------------------------------------------------------------- review

function Review({ e }: { e: Editor }) {
  const { open, panel, remarks, tell, template } = useDesk();
  const empty = useEditorState({ editor: e, selector: ({ editor: x }) => x.state.selection.empty });
  return (
    <>
      <Group label="Assistant"><Big icon={SpellCheck2} name="Check the document" on={panel === "ai"} onClick={() => { open("ai"); tell("check"); }} /><Big icon={Sparkles} name="Assistant" onClick={() => open("ai")} /></Group>
      <Group label="Remarks"><Big icon={MessageSquarePlus} name="Remark" disabled={empty} title={empty ? "Mark some text first" : undefined} onClick={() => { open("remarks"); tell("remark"); }} /><Big icon={PictureInPicture2} name={`All remarks${remarks.length ? ` (${remarks.filter((r) => !r.done).length})` : ""}`} onClick={() => open("remarks")} /></Group>
      <Group label="Order"><Big icon={ListTree} name="Outline" onClick={() => open("outline")} /><Big icon={History} name="Versions" onClick={() => open("versions")} /><Big icon={TextCursorInput} name="Fields" onClick={() => open("fill")} /></Group>
      <Group label="Template"><Big icon={FileInput} name="Save as template" onClick={template} /></Group>
    </>
  );
}
