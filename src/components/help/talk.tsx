"use client";
// The conversation about one request, for the person and for the team.
import * as React from "react";
import { Check, CheckCheck, Lock, Paperclip, Send, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Avatar } from "@/components/layout/user-menu";
import { useChange } from "@/hooks/help";
import { formatDateTime, formatRelative } from "@/lib/format";
import { help } from "@/lib/help/api";
import type { Message, Talk, Where } from "@/lib/help/types";
import { cn } from "@/lib/utils";
import { KeptFiles, pasted, PickList, TAKES, usePicks } from "./files";

const EVENTS: Record<string, string> = { solved: "marked this as solved", reopened: "opened this again", working: "is working on it", waiting: "waits for an answer" };

/** Addresses in a text can be clicked; nothing else in it is read as code. */
function Words({ text }: { text: string }) {
  return (
    <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">
      {text.split(/(https?:\/\/[^\s<>"]+)/g).map((t, i) => (i % 2 ? <a key={i} href={t} target="_blank" rel="noreferrer nofollow" className="underline underline-offset-2">{t}</a> : t))}
    </p>
  );
}

function Bubble({ m, mine, where, first }: { m: Message; mine: boolean; where: Where; first: boolean }) {
  const note = m.by === "note";
  return (
    <li className={cn("flex gap-3", mine && "flex-row-reverse", first ? "mt-6 first:mt-0" : "mt-1.5")}>
      <div className="w-8 shrink-0">{first && <Avatar name={m.name} className={m.by === "person" ? "bg-muted text-foreground" : undefined} />}</div>
      <div className={cn("flex min-w-0 max-w-[min(38rem,85%)] flex-col gap-2", mine ? "items-end" : "items-start")}>
        {first && <p className="px-1 text-xs text-muted-foreground"><span className="font-medium text-foreground">{m.name}</span>{note && ", note for the team"} <time dateTime={m.at} title={formatDateTime(m.at)}>{formatRelative(m.at)}</time></p>}
        {m.text && (
          <div className={cn("rounded-2xl px-4 py-2.5", note ? "border border-dashed border-warning/60 bg-warning-soft text-warning-soft-foreground" : mine ? "bg-[#14181c] text-white dark:bg-[#33393e]" : "bg-muted", first && (mine ? "rounded-tr-md" : "rounded-tl-md"))}>
            <Words text={m.text} />
          </div>
        )}
        <KeptFiles where={where} files={m.files} />
      </div>
    </li>
  );
}

export function Messages({ talk, where, team }: { talk: Talk; where: Where; team?: boolean }) {
  const end = React.useRef<HTMLDivElement>(null);
  const n = talk.messages.length;
  const seen = React.useRef(n);
  React.useEffect(() => {
    if (n > seen.current) end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    seen.current = n;
  }, [n]);
  const words = talk.messages.filter((m) => m.by !== "event");
  const lastMine = words.findLast((m) => m.by === (team ? "team" : "person"));
  return (
    <>
      <ol>
        {talk.messages.map((m, i) => {
          if (m.by === "event") return <li key={m.id} className="my-6 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />{m.text === "solved" && <Check className="size-3.5 text-success" />}{m.name} {EVENTS[m.text] ?? m.text}, {formatRelative(m.at)}<span className="h-px flex-1 bg-border" /></li>;
          // sent without a description: the title says it all
          if (!m.text && !m.files.length) return null;
          const p = talk.messages[i - 1];
          return <Bubble key={m.id} m={m} where={where} mine={team ? m.by !== "person" : m.by === "person"} first={!p || p.by !== m.by || p.name !== m.name || Date.parse(m.at) - Date.parse(p.at) > 600_000} />;
        })}
      </ol>
      {team && lastMine && lastMine === words.at(-1) && (
        <p className="mt-1.5 flex items-center justify-end gap-1 pr-11 text-xs text-muted-foreground">{talk.seen_by_person ? <><CheckCheck className="size-3.5 text-info" /> Read</> : <><Check className="size-3.5" /> Not read yet</>}</p>
      )}
      <div ref={end} />
    </>
  );
}

export function Reply({ where, team, name, solved }: { where: Where; team?: boolean; name?: string; solved?: boolean }) {
  const [text, setText] = React.useState("");
  const [mode, setMode] = React.useState<"answer" | "note">("answer");
  const picks = usePicks();
  const file = React.useRef<HTMLInputElement>(null);
  const note = !!team && mode === "note";
  const send = useChange((done: boolean) => help.say(where, { text, note, solved: done }, picks.list.map((p) => p.file)), { then: () => (setText(""), picks.clear()) });
  const ready = (!!text.trim() || picks.list.length > 0) && !send.isPending;
  return (
    <form
      onSubmit={(e) => (e.preventDefault(), ready && send.mutate(false))}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => (e.preventDefault(), picks.add(e.dataTransfer.files))}
      className={cn("space-y-3 rounded-2xl border bg-card p-3 shadow-sm transition focus-within:border-ring", note && "border-dashed border-warning/60 bg-warning-soft/40")}
    >
      {team && <Segmented size="xs" aria-label="Who sees it" value={mode} onChange={setMode} options={[{ value: "answer", label: `Answer ${name?.split(" ")[0] ?? ""}` }, { value: "note", label: "Note for the team", icon: <Lock className="size-3" /> }]} />}
      <Textarea
        aria-label={note ? "Note" : "Your message"}
        value={text}
        maxLength={8000}
        onChange={(e) => setText(e.target.value)}
        onPaste={(e) => pasted(e, picks.add)}
        onKeyDown={(e) => e.key === "Enter" && (e.ctrlKey || e.metaKey) && (e.preventDefault(), ready && send.mutate(false))}
        placeholder={note ? "Only the team sees this" : solved && !team ? "Not solved? Write and we look at it again" : "Write a message, or paste a picture"}
        className="field-sizing-content max-h-72 min-h-16 resize-none border-0 bg-transparent px-1.5 text-[15px] shadow-none focus-visible:ring-0"
      />
      <PickList picks={picks} />
      <div className="flex items-center gap-2">
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Add files" onClick={() => file.current?.click()}><Paperclip /></Button>
        <input ref={file} type="file" multiple accept={TAKES} className="sr-only" tabIndex={-1} aria-label="Add files" onChange={(e) => (picks.add(e.target.files ?? []), (e.target.value = ""))} />
        <span className="hidden flex-1 text-xs text-muted-foreground sm:block">Ctrl + Enter sends</span>
        <span className="flex-1 sm:hidden" />
        {team && !note && <Button type="button" variant="outline" size="sm" disabled={!ready} onClick={() => send.mutate(true)}><Check /> Send and solve</Button>}
        <Button type="submit" size="sm" disabled={!ready} loading={send.isPending}>{!send.isPending && <Send />} {note ? "Keep note" : "Send"}</Button>
      </div>
    </form>
  );
}

const SAID = ["", "Not good", "Could be better", "All right", "Good", "Excellent"];

/** Asked once the request is solved. */
export function Stars({ where, talk }: { where: Where; talk: Talk }) {
  const [over, setOver] = React.useState(0);
  const [n, setN] = React.useState(0);
  const [note, setNote] = React.useState("");
  const rate = useChange(() => help.stars(where, n, note), { done: "Thank you" });
  if (talk.stars) return <p className="flex items-center justify-center gap-2 rounded-2xl border p-4 text-sm text-muted-foreground"><StarRow n={talk.stars} /> Thank you for telling us.</p>;
  const on = over || n;
  return (
    <div className="rounded-2xl border bg-card p-6 text-center">
      <h3 className="font-semibold">How was our help?</h3>
      <div role="radiogroup" aria-label="Stars" className="mt-3 flex justify-center gap-1" onPointerLeave={() => setOver(0)}>
        {[1, 2, 3, 4, 5].map((i) => (
          <button key={i} type="button" role="radio" aria-checked={n === i} aria-label={`${i}, ${SAID[i]}`} onPointerEnter={() => setOver(i)} onClick={() => setN(i)} className="rounded-md p-1 transition-transform hover:scale-115 focus-visible:outline-2 focus-visible:outline-ring">
            <Star className={cn("size-8 transition-colors", i <= on ? "fill-brand text-brand" : "text-border")} />
          </button>
        ))}
      </div>
      <p className="mt-1 h-5 text-sm text-muted-foreground">{SAID[on]}</p>
      {n > 0 && (
        <form className="mx-auto mt-3 flex max-w-md flex-col gap-2" onSubmit={(e) => (e.preventDefault(), rate.mutate(undefined))}>
          <Textarea aria-label="Remark" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} placeholder={n < 4 ? "What should have gone better?" : "Anything to add? (optional)"} />
          <Button type="submit" loading={rate.isPending}>Send</Button>
        </form>
      )}
    </div>
  );
}

export function StarRow({ n }: { n: number }) {
  return <span className="inline-flex" role="img" aria-label={`${n} of 5 stars`}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} className={cn("size-3.5", i <= n ? "fill-brand text-brand" : "text-border")} />)}</span>;
}
