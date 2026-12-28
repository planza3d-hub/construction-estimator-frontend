"use client";
// The assistant beside the paper: changes on request, a check, and quick help
// for marked text. It never changes anything by itself: the user accepts.
import * as React from "react";
import type { Editor, JSONContent } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { ArrowUp, Bold, Check, ChevronDown, Italic, Languages, Loader2, MessageSquarePlus, ScanSearch, Sparkles, Square, Underline, Wrench, X } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { docs } from "@/lib/documents/api";
import { partyKey } from "@/lib/documents/fields";
import { toBlocks, toHtml } from "@/lib/documents/html";
import { useAi } from "@/lib/documents/hooks";
import { KINDS } from "@/lib/documents/kinds";
import { brief } from "@/lib/documents/project";
import type { AiFinding } from "@/lib/documents/types";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { useDesk } from "./desk-context";
import { decide, goTo, inFigure, proposals, propose, proposeBlocks } from "./live";

const LANGUAGES = ["English", "ಕನ್ನಡ (Kannada)", "हिन्दी (Hindi)", "தமிழ் (Tamil)", "తెలుగు (Telugu)", "മലയാളം (Malayalam)", "मराठी (Marathi)", "ગુજરાતી (Gujarati)", "বাংলা (Bengali)", "ਪੰਜਾਬੀ (Punjabi)"];
const LEVEL = { must: { name: "Fix before sending", cls: "bg-danger" }, should: { name: "Better to change", cls: "bg-warning" }, could: { name: "Idea", cls: "bg-info" } } as const;

export function AiPanel() {
  const { editor, edit, kind, values, source, talk, setTalk, cue, open } = useDesk();
  const ai = useAi();
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState<"" | "edit" | "check">("");
  const [found, setFound] = React.useState<{ list: AiFinding[]; sent: PmNode } | null>(null);
  const stop = React.useRef<AbortController | null>(null);
  const end = React.useRef<HTMLDivElement>(null);
  const waiting = useEditorState({ editor, selector: ({ editor: e }) => (e ? proposals(e) : []) }) ?? [];
  React.useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [talk, busy, found]);
  React.useEffect(() => () => stop.current?.abort(), []);

  const start = (what: "edit" | "check") => { stop.current?.abort(); const c = new AbortController(); stop.current = c; setBusy(what); return c.signal; };
  const failed = (e: unknown, s: AbortSignal) => { if (!s.aborted) setTalk((t) => [...t, { who: "note", text: errorMessage(e) }]); };
  const send = async (wish: string, say = wish) => {
    if (!editor || !wish.trim() || busy) return;
    const s = start("edit"), sent = editor.state.doc;
    setText("");
    setTalk((t) => [...t, { who: "me", text: say }]);
    try {
      const r = await docs.edit({ paper: toHtml(editor.getJSON(), true), wish, facts: brief(source, values), talk: talk.filter((x) => x.who !== "note").slice(-8).map((x) => `${x.who === "me" ? "User" : "Assistant"}: ${x.text}`).join("\n") }, s);
      const n = edit ? propose(editor, r.changes, sent) : 0;
      setTalk((t) => [...t, { who: "ai", text: [r.reply, ...r.ask.map((q) => `• ${q}`)].filter(Boolean).join("\n") }, ...(r.changes.length && !edit ? [{ who: "note" as const, text: "This document is finished. Open it again to change it." }] : r.changes.length && !n ? [{ who: "note" as const, text: "You changed these places in the meantime. Please ask again." }] : [])]);
    } catch (e) { failed(e, s); } finally { if (stop.current?.signal === s) setBusy(""); }
  };
  const check = React.useCallback(async () => {
    if (!editor) return;
    const s = start("check"), sent = editor.state.doc;
    setFound(null);
    try {
      const r = await docs.check({ kind, paper: toHtml(editor.getJSON(), true), facts: brief(source, values), side: `We are ${values["company.name"] || "the construction company"}. The other side is the ${KINDS[kind].party.toLowerCase()}${values[partyKey(kind)] ? `, ${values[partyKey(kind)]}` : ""}. The software puts in the document number by itself when the document is finished, so "Draft" as number is right for now and no finding.` }, s);
      setTalk((t) => [...t, { who: "ai", text: r.summary }]);
      const order = ["must", "should", "could"];
      setFound({ sent, list: r.findings.sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level)) });
    } catch (e) { failed(e, s); } finally { if (stop.current?.signal === s) setBusy(""); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, kind, source, values]);
  // the button "Check" of the ribbon
  const done = React.useRef(0);
  React.useEffect(() => { if (cue?.what === "check" && cue.n !== done.current && ai && editor) { done.current = cue.n; void check(); } }, [cue, ai, editor, check]);

  const see = (f: AiFinding) => { if (!editor || !f.block || !found) return; let pos = -1, i = 0; found.sent.forEach((n, off) => { if (++i === f.block) { pos = off; const now: number[] = []; editor.state.doc.forEach((m, o) => { if (m.eq(n)) now.push(o); }); if (now.length) pos = now.sort((a, b) => Math.abs(a - off) - Math.abs(b - off))[0]; } }); if (pos >= 0) goTo(editor, pos); };
  const fix = (f: AiFinding) => { if (!editor || !f.fix || !found) return; if (!propose(editor, [{ ...f.fix, what: f.title }], found.sent)) return void toast.info("This place was changed in the meantime. Check the document again."); setFound({ ...found, list: found.list.filter((x) => x !== f) }); };
  if (ai === false) return <Callout title="The assistant is not switched on yet">It needs a Claude API key in backend/.env. Everything else works without it.</Callout>;
  const quick: [string, string][] = [["Shorter", "Make the whole document shorter and clearer. Keep every fact, amount and right."], ["More formal", "Make the wording of the whole document more formal and precise. Keep every fact and amount."], ["Simple words", "Use simple words that a home owner without legal knowledge understands. Keep the meaning."], ["What is missing?", "What is missing in this document for its purpose? Add the missing parts."]];
  return (
    <div className="flex min-h-full flex-col gap-4">
      <div className="flex-1 space-y-3" aria-live="polite">
        {!talk.length && !busy && (
          <div className="space-y-3">
            <p className="text-sm">Tell me what to change. You see every change on the page first and decide.</p>
            <button type="button" onClick={() => void check()} className="flex w-full items-center gap-3 rounded-xl bg-[#14181c] p-3.5 text-left text-white transition hover:bg-black dark:bg-white/10"><span className="flex size-9 items-center justify-center rounded-full bg-brand text-brand-foreground"><ScanSearch className="size-4" /></span><span><span className="block text-sm font-semibold">Check the document</span><span className="block text-xs text-white/70">Risks, missing terms, wrong sums and dates</span></span></button>
          </div>
        )}
        {talk.map((n, i) => <p key={i} className={cn("whitespace-pre-line rounded-xl px-3 py-2 text-[13px] leading-relaxed", n.who === "me" ? "ml-8 bg-primary-soft text-primary-soft-foreground" : n.who === "note" ? "border border-warning/40 text-muted-foreground" : "bg-muted")}>{n.text}</p>)}
        {found && (
          <ul className="space-y-2.5">
            {found.list.map((f, i) => (
              <li key={i} className="rounded-xl border p-3 text-[13px]">
                <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground"><span className={cn("size-2 rounded-full", LEVEL[f.level].cls)} />{LEVEL[f.level].name}</p>
                <p className="mt-1 font-semibold">{f.title}</p><p className="mt-0.5 text-muted-foreground">{f.why}</p>
                {(f.block || f.fix) && <div className="mt-2 flex gap-2">{f.block && <Button size="xs" variant="outline" onClick={() => see(f)}>Show</Button>}{f.fix && edit && <Button size="xs" onClick={() => fix(f)}><Wrench /> Suggest a change</Button>}</div>}
              </li>
            ))}
          </ul>
        )}
        {busy && <p className="flex items-center gap-2 text-[13px] text-muted-foreground"><Loader2 className="size-4 animate-spin" /> {busy === "check" ? "Reading every line, a moment" : "Working on it"}<button type="button" onClick={() => { stop.current?.abort(); setBusy(""); }} className="ml-auto flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-accent"><Square className="size-3 fill-current" /> Stop</button></p>}
        <div ref={end} />
      </div>
      <div className="sticky -bottom-4 -mx-4 -mb-4 space-y-2.5 border-t bg-card px-4 pb-3 pt-3">
        {waiting.length > 0 && editor && (
          <div className="rounded-xl border border-brand bg-primary-soft/50 p-2.5">
            <div className="flex items-center gap-2 text-[13px] font-semibold"><span className="flex-1">{waiting.length} {waiting.length === 1 ? "change" : "changes"} on the page</span><Button size="xs" variant="ghost" onClick={() => decide(editor, waiting.map((p) => p.id), false)}>None</Button><Button size="xs" onClick={() => decide(editor, waiting.map((p) => p.id), true)}><Check /> Take all</Button></div>
            <ul className="mt-1.5 max-h-44 space-y-0.5 overflow-y-auto">{waiting.map((p) => <li key={p.id} className="flex items-center gap-1 text-xs"><button type="button" className="min-w-0 flex-1 truncate rounded px-1 py-1 text-left hover:bg-accent" title={p.what} onClick={() => goTo(editor, p.from)}>{p.what || "Change"}</button><Button size="icon-xs" variant="ghost" aria-label="Leave it out" onClick={() => decide(editor, [p.id], false)}><X /></Button><Button size="icon-xs" variant="ghost" aria-label="Take it" onClick={() => decide(editor, [p.id], true)}><Check /></Button></li>)}</ul>
          </div>
        )}
        <div className="flex flex-wrap gap-1.5">
          {talk.length > 0 && <Chip onClick={() => void check()}>Check it</Chip>}
          {quick.map(([n, w]) => <Chip key={n} disabled={!edit} onClick={() => void send(w, n)}>{n}</Chip>)}
          <label className="relative"><span className="sr-only">Translate the document</span><Languages className="pointer-events-none absolute left-2 top-1.5 size-3.5" /><select disabled={!edit || !!busy} value="" onChange={(e) => void send(`Translate the whole document into ${e.target.value}: every heading, paragraph, list and table, also the labels. Keep fields, numbers, names, codes and units as they are.`, `Translate into ${e.target.value}`)} className="h-6.5 rounded-full border bg-card pl-7 pr-1 text-xs"><option value="">Translate</option>{LANGUAGES.map((l) => <option key={l}>{l}</option>)}</select></label>
        </div>
        <form className="flex items-end gap-2 pb-1" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
          <textarea aria-label="Tell the assistant" rows={2} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(text); } }} placeholder="Add 5% retention for one year…" className="min-w-0 flex-1 resize-none rounded-xl border bg-background px-3 py-2 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          <Button type="submit" size="icon" aria-label="Send" disabled={!text.trim() || !!busy || !editor}><ArrowUp /></Button>
        </form>
        <p className="pb-1 text-[11px] text-muted-foreground">It can be wrong. Read legal and tax points with your advocate or accountant. {!edit && <button type="button" className="underline" onClick={() => open("send")}>This document is locked.</button>}</p>
      </div>
    </div>
  );
}
const Chip = ({ children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" {...p} className="h-6.5 rounded-full border px-2.5 text-xs transition hover:border-foreground/50 disabled:opacity-40">{children}</button>;

// ---------------------------------------------------------------- marked text

/** Rewrites what is marked. Inside one paragraph only the marked words, else whole pieces. */
async function rewrite(editor: Editor, how: string, facts: string, signal: AbortSignal) {
  const { doc, selection: { from, to, $from, $to } } = editor.state;
  const inline = $from.sameParent($to) && $from.parent.isTextblock;
  const first = $from.index(0), last = $to.index(0);
  const pieces: JSONContent[] = [];
  if (inline) pieces.push({ type: "paragraph", content: ($from.parent.slice($from.parentOffset, $to.parentOffset).content.toJSON() ?? []) as JSONContent[] });
  else for (let i = first; i <= last; i++) pieces.push(doc.child(i).toJSON());
  const { html } = await docs.change({ text: toHtml({ type: "doc", content: pieces }), how, facts }, signal);
  const blocks = toBlocks(html);
  if (!editor.state.doc.eq(doc)) throw new Error("The text was changed in the meantime. Please mark it again.");
  if (inline) {
    const words = blocks.flatMap((b, i) => [...(i ? [{ type: "text", text: " " }] : []), ...(b.content?.every((c) => c.type === "text" || c.type === "field" || c.type === "hardBreak") ? b.content : [])]);
    if (!words.length) throw new Error("The assistant gave nothing that fits here. Please try again.");
    // the whole piece with only these words changed, so that it is shown in its place
    const tr = editor.state.tr.replaceWith(from, to, words.map((w) => editor.schema.nodeFromJSON(w)));
    const at = doc.resolve(from).before(1);
    proposeBlocks(editor, at, at + doc.child(first).nodeSize, [tr.doc.child(first).toJSON()], how);
  } else {
    let a = 0;
    for (let i = 0; i < first; i++) a += doc.child(i).nodeSize;
    let b = a;
    for (let i = first; i <= last; i++) b += doc.child(i).nodeSize;
    proposeBlocks(editor, a, b, blocks, how);
  }
}
const HOW: [string, string][] = [["Better", "Improve the wording: clear, correct, professional. Same meaning, same facts, about the same length."], ["Shorter", "Say it in about half the words. Keep every fact and amount."], ["Longer", "Write it out in more detail with what is usual in construction in India. Invent no facts."], ["Formal", "Make it formal and precise, as in a contract."], ["Simple", "Use simple everyday words. Keep the meaning."]];

export function MarkedMenu({ editor }: { editor: Editor }) {
  const { values, source, edit, open, tell } = useDesk();
  const ai = useAi();
  const [busy, setBusy] = React.useState(false);
  const [own, setOwn] = React.useState("");
  const stop = React.useRef<AbortController | null>(null);
  const waiting = useEditorState({ editor, selector: ({ editor: e }) => proposals(e) });
  const run = async (how: string) => {
    if (busy || !how.trim()) return;
    stop.current = new AbortController();
    setBusy(true);
    try { await rewrite(editor, how, brief(source, values, false), stop.current.signal); setOwn(""); } catch (e) { if (!stop.current.signal.aborted) toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  if (!edit) return null;
  return (
    <>
      <BubbleMenu editor={editor} updateDelay={180} options={{ placement: "top", offset: 8, flip: true, shift: { padding: 8 } }} shouldShow={({ editor: e, state }) => e.isEditable && !state.selection.empty && !!state.selection.$from.parent.isTextblock && !proposals(e).length && !inFigure(state)} className="z-40">
        <div className="flex max-w-[34rem] flex-wrap items-center gap-0.5 rounded-xl border bg-popover p-1 text-popover-foreground shadow-xl" onMouseDown={(e) => { if (!(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLSelectElement)) e.preventDefault(); }}>
          {busy ? <p className="flex items-center gap-2 px-2 py-1 text-[13px]"><Loader2 className="size-4 animate-spin" /> Writing <button type="button" className="ml-2 rounded px-1.5 hover:bg-accent" onClick={() => { stop.current?.abort(); setBusy(false); }}>Stop</button></p> : (
            <>
              {ai && <>
                <Sparkles className="ml-1.5 size-4 text-[#a87a00] dark:text-brand" />
                {HOW.map(([n, h]) => <button key={n} type="button" onClick={() => void run(h)} className="h-7 rounded-md px-2 text-xs font-medium hover:bg-accent">{n}</button>)}
                <label className="relative flex items-center"><span className="sr-only">Translate</span><select value="" onChange={(e) => void run(`Translate into ${e.target.value}. Keep fields, numbers, names and units as they are.`)} className="h-7 w-[5.4rem] appearance-none rounded-md bg-transparent pl-2 pr-5 text-xs font-medium hover:bg-accent"><option value="">Translate</option>{LANGUAGES.map((l) => <option key={l}>{l}</option>)}</select><ChevronDown className="pointer-events-none absolute right-1 size-3 opacity-60" /></label>
              </>}
              <span className="mx-1 h-5 w-px bg-border" />
              <Small name="Bold" on={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}><Bold /></Small><Small name="Italic" on={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic /></Small><Small name="Underline" on={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}><Underline /></Small>
              <Small name="Remark for your team" onClick={() => { open("remarks"); tell("remark"); }}><MessageSquarePlus /></Small>
              {ai && <form className="flex w-full gap-1 border-t pt-1" onSubmit={(e) => { e.preventDefault(); void run(own); }}><input aria-label="Say how to change it" value={own} onChange={(e) => setOwn(e.target.value)} maxLength={2000} placeholder="Or say how to change it…" className="h-7 flex-1 bg-transparent px-2 text-xs outline-none" /><Button size="icon-xs" type="submit" aria-label="Change it" disabled={!own.trim()}><ArrowUp /></Button></form>}
            </>
          )}
        </div>
      </BubbleMenu>
      {waiting.length > 0 && (
        <div role="status" className="absolute bottom-14 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border bg-popover py-1.5 pl-4 pr-1.5 text-[13px] font-medium text-popover-foreground shadow-xl">
          <button type="button" className="hover:underline" onClick={() => goTo(editor, waiting[0].from)}>{waiting.length} {waiting.length === 1 ? "change" : "changes"} to decide</button>
          <Button size="xs" variant="ghost" onClick={() => decide(editor, waiting.map((p) => p.id), false)}>None</Button><Button size="xs" className="rounded-full" onClick={() => decide(editor, waiting.map((p) => p.id), true)}><Check /> Take {waiting.length === 1 ? "it" : "all"}</Button>
        </div>
      )}
    </>
  );
}
const Small = ({ name, on, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { name: string; on?: boolean }) => <button type="button" aria-label={name} title={name} aria-pressed={on} {...p} className="flex size-7 items-center justify-center rounded-md hover:bg-accent aria-pressed:bg-primary-soft [&_svg]:size-3.5" />;
