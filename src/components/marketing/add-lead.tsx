"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { FileUp } from "lucide-react";
import { toast } from "sonner";
import { marketing } from "@/lib/marketing/api";
import { COLUMNS, guess, parseTable, toLeads, type Column } from "@/lib/marketing/csv";
import { useAct } from "@/lib/marketing/hooks";
import { SOURCE } from "@/lib/marketing/words";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

type Props = { open: boolean; onOpenChange: (o: boolean) => void };
const EMPTY = { name: "", phone: "", email: "", city: "", requirement: "", source: "manual", consent: true };

export function AddLeadDialog({ open, onOpenChange }: Props) {
  const router = useRouter();
  const [v, setV] = React.useState(EMPTY);
  const save = useAct(marketing.addLead, {
    done: (r) => (r.new ? "Lead added" : "This person is already in your list"),
    then: (r) => {
      onOpenChange(false);
      setV(EMPTY);
      router.push(`/marketing/leads?lead=${r.id}`);
    },
  });
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(v);
          }}
        >
          <DialogHeader>
            <DialogTitle>Add a lead</DialogTitle>
            <DialogDescription>For people who called, came by or were recommended to you.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" htmlFor="al-name"><Input id="al-name" value={v.name} onChange={set("name")} autoFocus required maxLength={120} /></Field>
            <Field label="Phone" htmlFor="al-phone"><Input id="al-phone" type="tel" inputMode="tel" value={v.phone} onChange={set("phone")} placeholder="98765 43210" /></Field>
            <Field label="City" htmlFor="al-city" optional><Input id="al-city" value={v.city} onChange={set("city")} /></Field>
            <Field label="Came through" htmlFor="al-source">
              <Select id="al-source" value={v.source} onChange={(s) => setV({ ...v, source: s ?? "manual" })} options={(["manual", "referral", "walk_in", "portal", "website"] as const).map((s) => ({ value: s, label: SOURCE[s] }))} />
            </Field>
            <Field label="Email" htmlFor="al-email" optional className="sm:col-span-2"><Input id="al-email" type="email" value={v.email} onChange={set("email")} /></Field>
            <Field label="What do they need?" htmlFor="al-req" optional className="sm:col-span-2">
              <Textarea id="al-req" value={v.requirement} onChange={set("requirement")} placeholder="e.g. 3 BHK house on a 30 x 40 plot" maxLength={500} />
            </Field>
          </div>
          <label className="flex items-start gap-2.5 text-[13px]">
            <Checkbox className="mt-0.5" checked={v.consent} onCheckedChange={(c) => setV({ ...v, consent: c === true })} />
            They agreed that we call and message them
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={save.isPending}>Add lead</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ImportLeadsDialog({ open, onOpenChange }: Props) {
  const [rows, setRows] = React.useState<string[][] | null>(null);
  const [map, setMap] = React.useState<Partial<Record<Column, number>>>({});
  const [consent, setConsent] = React.useState(false);
  const [problems, setProblems] = React.useState<{ row: number; error: string }[]>([]);
  const close = (o: boolean) => {
    onOpenChange(o);
    if (!o) {
      setRows(null);
      setProblems([]);
      setConsent(false);
    }
  };
  const save = useAct(marketing.importLeads, {
    done: (r) => `${r.new} added${r.known ? `, ${r.known} were already there` : ""}`,
    then: (r) => (r.errors.length ? setProblems(r.errors) : close(false)),
  });
  const read = (text: string) => {
    const t = parseTable(text);
    if (t.length < 2) return toast.error("The list needs a first line with headings and at least one person.");
    if (t.length > 5001) return toast.error("Please import at most 5,000 people at a time.");
    setRows(t);
    setMap(guess(t[0]));
    setProblems([]);
  };
  const head = rows?.[0] ?? [];
  const options = head.map((h, i) => ({ value: String(i), label: h || `Column ${i + 1}` }));
  const people = rows ? toLeads(rows.slice(1), map, consent) : [];
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import a list of leads</DialogTitle>
          <DialogDescription>In Excel choose &quot;Save as&quot; and CSV, or copy the cells and paste them here. Nobody gets a call or message because of the import.</DialogDescription>
        </DialogHeader>
        {!rows ? (
          <div className="space-y-4">
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed p-8 text-center text-sm transition focus-within:ring-2 focus-within:ring-ring hover:bg-accent/50">
              <FileUp className="size-5 text-muted-foreground" />
              <span className="font-medium">Choose a CSV file</span>
              <input
                type="file"
                accept=".csv,.txt,.tsv,text/csv"
                className="sr-only"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  if (/\.xlsx?$/i.test(f.name)) return toast.error("Please save the Excel file as CSV first.");
                  read(await f.text());
                }}
              />
            </label>
            <Field label="Or paste cells from Excel" htmlFor="il-paste">
              <Textarea id="il-paste" placeholder={"Name\tPhone\tCity\nAsha Rao\t98765 43210\tMysuru"} onChange={(e) => e.target.value.includes("\n") && read(e.target.value)} />
            </Field>
          </div>
        ) : problems.length ? (
          <div className="space-y-3">
            <p className="text-sm">These lines could not be added. Correct them in your list and import it again; people who are in already will not be added twice.</p>
            <ul className="max-h-60 divide-y overflow-y-auto rounded-lg border text-[13px]">
              {problems.map((p) => (
                <li key={p.row} className="px-3 py-2"><span className="tabular text-muted-foreground">Line {p.row + 1}:</span> {p.error}</li>
              ))}
            </ul>
            <DialogFooter><Button onClick={() => close(false)}>Close</Button></DialogFooter>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              {[...COLUMNS].reverse().map((c) => (
                <Field key={c.id} label={c.label} htmlFor={`il-${c.id}`}>
                  <Select
                    id={`il-${c.id}`}
                    value={map[c.id] === undefined ? null : String(map[c.id])}
                    onChange={(v) => setMap({ ...map, [c.id]: v === null ? undefined : Number(v) })}
                    options={options}
                    allowNone
                    noneLabel="Not in the list"
                  />
                </Field>
              ))}
            </div>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-[13px]">
                <thead className="bg-muted/60 text-left text-xs text-muted-foreground"><tr><th className="px-3 py-2 font-medium">Name</th><th className="px-3 py-2 font-medium">Phone</th><th className="px-3 py-2 font-medium">City</th><th className="px-3 py-2 font-medium">Need</th></tr></thead>
                <tbody>
                  {people.slice(0, 4).map((p, i) => (
                    <tr key={i} className="border-t"><td className="px-3 py-1.5">{p.name || "—"}</td><td className="tabular px-3 py-1.5">{p.phone || "—"}</td><td className="px-3 py-1.5">{p.city || "—"}</td><td className="max-w-48 truncate px-3 py-1.5">{p.requirement || "—"}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <label className="flex items-start gap-2.5 text-[13px]">
              <Checkbox className="mt-0.5" checked={consent} onCheckedChange={(c) => setConsent(c === true)} />
              <span>These people agreed that we call and message them. <span className="text-muted-foreground">Without this, no automatic calls and no messages to many people at once.</span></span>
            </label>
            <DialogFooter>
              <Button variant="outline" onClick={() => setRows(null)}>Choose another list</Button>
              <Button loading={save.isPending} disabled={map.phone === undefined && map.email === undefined} onClick={() => save.mutate(people)}>
                Add {people.length} {people.length === 1 ? "person" : "people"}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
