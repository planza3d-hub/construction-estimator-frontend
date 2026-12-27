"use client";
import * as React from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { fromLocalInput, toLocalInput } from "@/lib/marketing/words";
import { sk, studio, useTargets } from "@/lib/studio/api";
import { loadAll } from "@/lib/studio/assets";
import { type Finding, captionText } from "@/lib/studio/design";
import { usesAi } from "@/lib/studio/draw";
import { still } from "@/lib/studio/film";
import { type Brand, CHANNEL, type Channel, type Design, type Post, SIZE } from "@/lib/studio/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { CHANNEL_ICON } from "./home";

type Way = "post" | "story" | "text";

/** Where, how and when. Nothing goes out before the last button is pressed. */
export function PostDialog({ d, brand, list, save, onClose, onVideo }: { d: Design; brand: Brand; list: Finding[]; save: () => Promise<void>; onClose: () => void; onVideo: (go: (b: Blob, seconds: number) => Promise<void>) => void }) {
  const q = useQueryClient(), t = useTargets().data;
  const [on, setOn] = React.useState<Partial<Record<Channel, boolean>>>({});
  const [insta, setInsta] = React.useState<Way>("post"), [face, setFace] = React.useState<Way>("post");
  const [title, setTitle] = React.useState((d.scenes[0].headline || d.title).replace(/[<>\n]/g, " ").slice(0, 100));
  const [later, setLater] = React.useState(false);
  const [at, setAt] = React.useState(() => { const x = new Date(Date.now() + 864e5); x.setHours(18, 30, 0, 0); return toLocalInput(x.toISOString()); });
  const video = d.kind === "video", tall = d.format === "story", text = captionText(d);

  /** Why a network cannot take this design; null when it can. */
  const no = (c: Channel): React.ReactNode => {
    if (!t) return null;
    if (c === "youtube") return !video ? "Takes only videos" : !t.youtube ? <NotYet /> : null;
    if (c === "facebook") return !t.facebook ? <NotYet /> : video && !tall ? "Takes reels in the tall shape 9:16. Change the shape under Look." : null;
    if (!t.instagram) return t.instagram_note ?? <NotYet />;
    if (!video && !t.public) return "Instagram fetches pictures from the internet, and this server has no public address yet. Download the picture and post it from your phone. Reels work.";
    return text.length > 2200 ? "The text is longer than 2,200 characters." : null;
  };
  const channels = (["instagram", "facebook", "youtube"] as Channel[]).map((id) => ({ id, name: t?.[id] ?? null, no: no(id) }));
  const chosen = channels.filter((c) => on[c.id] && !c.no).map((c) => c.id);
  const textOnly = chosen.length > 0 && chosen.every((c) => c === "facebook" && face === "text");
  const stop = list.find((x) => x.level === "stop" && !(textOnly && x.scene !== undefined));
  const [bad, setBad] = React.useState(0);
  React.useEffect(() => { const c = () => setBad(later && new Date(at).getTime() < Date.now() ? 1 : 0); c(); const i = window.setInterval(c, 20_000); return () => window.clearInterval(i); }, [later, at]);

  const form = (c: Channel): Post["form"] => (c === "facebook" && face === "text" ? "text" : c === "instagram" && insta === "story" ? "story" : video ? "video" : d.scenes.length > 1 ? "carousel" : "photo");
  const queue = async (media: string[]) => {
    await save();
    const failed: string[] = [];
    let ok = 0;
    for (const channel of chosen) {
      const f = form(channel);
      try {
        await studio.post({ piece: d.id, channel, form: f, media: f === "text" ? [] : media, title, caption: text, alt_text: d.alt, ai: f !== "text" && usesAi(d), at: later ? fromLocalInput(at) : null });
        ok++;
      } catch (e) { failed.push(`${CHANNEL[channel]}: ${errorMessage(e)}`); }
    }
    void q.invalidateQueries({ queryKey: sk.posts });
    failed.forEach((x) => toast.error(x, { duration: 12_000 }));
    if (ok) toast.success(later ? "Planned. You find it under Create, Posts." : "On its way. Under Create, Posts you see when it is out.");
  };
  const go = useMutation({
    mutationFn: async () => {
      if (textOnly) { await queue([]); return onClose(); }
      if (video) {
        const [w, h] = SIZE[d.format];
        onVideo(async (blob, seconds) => { const m = await studio.addMedia({ file: blob, name: `${d.title}.mp4`, width: w, height: h, seconds, origin: "made" }); await queue([m.id]); });
        return onClose();
      }
      const a = await loadAll(d, brand.logo), [w, h] = SIZE[d.format], ids: string[] = [];
      for (const i of d.scenes.keys()) ids.push((await studio.addMedia({ file: await still(d, i, a, brand, { quality: 0.94 }), name: `${d.title} ${i + 1}.jpg`, width: w, height: h, origin: "made" })).id);
      await queue(ids);
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const whenText = later && at ? new Date(at).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "now";
  return (
    <Dialog open onOpenChange={(o) => !o && !go.isPending && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>Post it</DialogTitle><DialogDescription>Everyone can see it once it is out.</DialogDescription></DialogHeader>
        {!t ? <Skeleton className="h-44" /> : (
          <div className="space-y-2">
            {channels.map((c) => { const I = CHANNEL_ICON[c.id], active = !!on[c.id] && !c.no; return (
              <div key={c.id} className={cn("rounded-xl border p-3.5 transition", active && "border-brand bg-primary-soft/40")}>
                <label className={cn("flex items-start gap-3", c.no ? "text-muted-foreground" : "cursor-pointer")}>
                  <Checkbox checked={active} disabled={!!c.no} onCheckedChange={(x) => setOn({ ...on, [c.id]: x === true })} aria-label={CHANNEL[c.id]} className="mt-0.5" />
                  <I className="mt-0.5 size-4 shrink-0" />
                  <span className="min-w-0 flex-1 text-sm"><span className="font-medium">{CHANNEL[c.id]}</span>{c.name && <span className="text-muted-foreground"> · {c.id === "instagram" && !c.name.startsWith("@") ? "@" : ""}{c.name}</span>}{c.no && <span className="block text-[13px]">{c.no}</span>}</span>
                </label>
                {active && c.id === "instagram" && tall && (video || d.scenes.length === 1) && <Segmented aria-label="Instagram as" className="ml-7 mt-2.5" value={insta} onChange={setInsta} options={[{ value: "post", label: video ? "Reel" : "Post" }, { value: "story", label: "Story, 24 hours" }]} />}
                {active && c.id === "facebook" && <Segmented aria-label="Facebook as" className="ml-7 mt-2.5" value={face} onChange={setFace} options={[{ value: "post", label: video ? "Reel" : d.scenes.length > 1 ? "All pictures" : "With the picture" }, { value: "text", label: "Only the text" }]} />}
                {active && c.id === "youtube" && <Field className="ml-7 mt-2.5" label="Title on YouTube" htmlFor="yt-title"><Input id="yt-title" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value.replace(/[<>]/g, ""))} /></Field>}
              </div>); })}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Segmented aria-label="When" value={later ? "later" : "now"} onChange={(x) => setLater(x === "later")} options={[{ value: "now", label: "Now" }, { value: "later", label: "Later" }]} />
          {later && <Input type="datetime-local" aria-label="Date and time" className="w-auto" value={at} min={toLocalInput(new Date().toISOString())} onChange={(e) => setAt(e.target.value)} />}
          {later && <span className="text-xs text-muted-foreground">{bad ? "This time is over." : "The server must be running at that time."}</span>}
        </div>
        <p className="max-h-28 overflow-y-auto whitespace-pre-wrap rounded-xl bg-muted/60 p-3 text-[13px]">{text || "No text yet. Write it under Post text."}</p>
        {stop && <Callout tone="danger">{stop.text}</Callout>}
        <DialogFooter>
          <Button variant="outline" disabled={go.isPending} onClick={onClose}>Cancel</Button>
          <Button loading={go.isPending} disabled={!chosen.length || !!stop || !!bad || (later && !at) || (chosen.includes("youtube") && !title.trim())} onClick={() => go.mutate()}>{!go.isPending && <Send />} {chosen.length ? `${later ? "Plan" : "Post"} on ${new Intl.ListFormat("en").format(chosen.map((c) => CHANNEL[c]))}${later ? `, ${whenText}` : " now"}` : "Choose where"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
const NotYet = () => <>Not connected. <Link href="/marketing/setup" className="underline underline-offset-2">Set up</Link></>;
