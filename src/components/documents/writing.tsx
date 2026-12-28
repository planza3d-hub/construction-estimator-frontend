"use client";
// The assistant writes a new paper and the user watches it grow.
import * as React from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Sparkles, Square, X } from "lucide-react";
import { errorMessage } from "@/lib/api";
import { docs, type FileIn } from "@/lib/documents/api";
import { partial, toPaper } from "@/lib/documents/html";
import { KINDS } from "@/lib/documents/kinds";
import { pageVars, paper } from "@/lib/documents/looks";
import { make, type Making } from "@/lib/documents/make";
import { factsOf, brief } from "@/lib/documents/project";
import type { DocData } from "@/lib/documents/types";
import { partyKey } from "@/lib/documents/fields";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";
import { Letterhead, mm, sides } from "./frame";
import { MM } from "./paging";
import { StaticText } from "./static";

export interface Job extends Omit<Making, "content" | "title"> {
  title?: string;
  wish: string;
  /** The template to follow, in the small HTML. */
  model: string;
  files: FileIn[];
}
/** What the assistant wants to know, shown when the paper opens. */
export const askKey = (id: string) => `docs.ask.${id}`;

export function Writing({ job, onClose }: { job: Job; onClose: () => void }) {
  const [html, setHtml] = React.useState("");
  const [error, setError] = React.useState<unknown>(null);
  const [go, setGo] = React.useState(0);
  const [saving, setSaving] = React.useState(false);
  const stop = React.useRef<AbortController | null>(null);
  const so = React.useRef("");
  const router = useRouter();
  const q = useQueryClient();

  const finish = React.useCallback(async (text: string, whole: boolean) => {
    const p = partial(text);
    if (!p.html.replace(/<[^>]*>/g, "").trim()) throw new Error(p.problem || "The assistant gave no text. Please try again.");
    setSaving(true);
    const title = job.title?.trim() || p.title || KINDS[job.kind].name;
    const { id } = await docs.create(make({ ...job, content: toPaper(p.html), title: title.slice(0, 200) }));
    const notes = [...(p.problem ? [p.problem] : []), ...(whole || p.problem ? [] : ["You stopped the writing, so the end is missing. Tell me to finish it."]), ...p.ask];
    if (notes.length) sessionStorage.setItem(askKey(id), JSON.stringify(notes));
    void q.invalidateQueries({ queryKey: ["docs", "list"] });
    router.push(`/documents/${id}`);
  }, [job, q, router]);

  React.useEffect(() => {
    const c = new AbortController();
    stop.current = c;
    let last = 0;
    // the start waits a moment: React mounts twice while developing
    const t = setTimeout(() => {
      const facts = { ...factsOf(job.source, job.company, job.kind, job.party), ...(job.partyName ? { [partyKey(job.kind)]: job.partyName } : {}) };
      const show = (text: string) => { so.current = text; const now = performance.now(); if (now - last > 140) { last = now; setHtml(partial(text).html); } };
      docs.write({ kind: job.kind, wish: job.wish, facts: brief(job.source, facts), model: job.model, files: job.files.map(({ mime, data }) => ({ mime, data })) }, show, c.signal)
        .then((text) => { setHtml(partial(text).html); return finish(text, true); })
        .catch((e) => { if (!c.signal.aborted) { setSaving(false); setError(e); } });
    }, 50);
    return () => { clearTimeout(t); c.abort(); };
  }, [job, go, finish]);

  const page = React.useMemo(() => ({ ...job.page, company: job.company ?? undefined }), [job]);
  const facts = React.useMemo(() => ({ ...factsOf(job.source, job.company, job.kind, job.party), ...(job.partyName ? { [partyKey(job.kind)]: job.partyName } : {}) }), [job]);
  const data = React.useMemo<Pick<DocData, "content" | "page" | "fields">>(() => { let content: DocData["content"] = { type: "doc", content: [] }; try { if (html) content = toPaper(html); } catch { /* the next piece closes it */ } return { content, page, fields: facts }; }, [html, page, facts]);
  const { w, h } = paper(page);
  const view = React.useRef<HTMLDivElement>(null);
  const [scale, setScale] = React.useState(0.9);
  React.useEffect(() => { const e = view.current!; const o = new ResizeObserver(() => setScale(Math.min(1, (e.clientWidth - 32) / (w * MM)))); o.observe(e); return () => o.disconnect(); }, [w]);
  // follow the pen, unless the user looks at something further up
  const stuck = React.useRef(true), pen = React.useRef<HTMLSpanElement>(null), aim = React.useRef(0);
  React.useEffect(() => {
    if (stuck.current) requestAnimationFrame(() => {
      const e = view.current, x = pen.current;
      if (!e || !x) return;
      // the newest line stands low in the window, with the text before it above
      aim.current = Math.max(0, Math.min(e.scrollHeight - e.clientHeight, x.getBoundingClientRect().bottom - e.getBoundingClientRect().top + e.scrollTop - e.clientHeight * 0.8));
      e.scrollTop = aim.current;
    });
  }, [data]);

  const halt = () => {
    const text = so.current;
    stop.current?.abort();
    if (partial(text).html.replace(/<[^>]*>/g, "").trim().length > 40) finish(text, false).catch((e) => { setSaving(false); setError(e); }); else onClose();
  };
  return (
    <div role="dialog" aria-modal="true" aria-label="The assistant is writing" className="fixed inset-0 z-50 flex flex-col bg-[#22272b] text-white">
      <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-brand-foreground"><Sparkles className="size-4" /></span>
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className="truncate text-sm font-semibold">{error ? "That did not work" : saving ? "Opening your document" : html ? `Writing your ${KINDS[job.kind].name.toLowerCase()}` : job.files.length ? "Reading what you sent" : "Thinking about what you need"}</p>
          <p className="truncate text-xs text-white/65">{job.wish || job.files.map((f) => f.name).join(", ")}</p>
        </div>
        {!error && !saving && <Button size="sm" variant="secondary" onClick={halt}><Square className="fill-current" /> Stop</Button>}
        {!!error && <Button size="icon-sm" variant="secondary" aria-label="Close" onClick={onClose}><X /></Button>}
      </div>
      <div ref={view} className="min-h-0 flex-1 overflow-y-auto p-4" onScroll={(e) => { stuck.current = e.currentTarget.scrollTop > aim.current - 100; }}>
        {error ? (
          <div className="mx-auto mt-16 max-w-md rounded-xl bg-card text-card-foreground"><ErrorState error={error instanceof Error ? error : new Error(errorMessage(error))} onRetry={() => { setError(null); setHtml(""); so.current = ""; setGo((n) => n + 1); }} /></div>
        ) : (
          <div className="mx-auto" style={{ width: w * MM * scale }}>
            <div className="sheet relative shadow-2xl" style={{ width: mm(w), minHeight: mm(h), zoom: scale, ...pageVars(page), ...sides(page) } as React.CSSProperties}>
              <Letterhead page={page} title="" />
              <div style={{ padding: `6mm ${mm(page.margin.r)} 24mm ${mm(page.margin.l)}` }}>
                {html ? <StaticText data={data} company={job.company} /> : <div className="space-y-3 pt-2">{[45, 92, 88, 70, 94, 60].map((x, i) => <div key={i} className="h-3 animate-pulse rounded bg-zinc-200" style={{ width: `${x}%`, animationDelay: `${i * 120}ms` }} />)}</div>}
                {!saving && <span ref={pen} className="mt-1 inline-flex items-center gap-1.5 text-zinc-400"><Loader2 className="size-4 animate-spin" /></span>}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
