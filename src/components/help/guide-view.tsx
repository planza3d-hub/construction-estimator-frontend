"use client";
import Link from "next/link";
import { ArrowRight, Info, MessageCircleQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { TOPICS, type Guide } from "@/lib/help/guides";

/** One guide, step by step. `signedIn` = its page can be opened from here. */
export function GuideSheet({ guide, close, ask, signedIn }: { guide: Guide | null; close: () => void; ask: (g: Guide) => void; signedIn?: boolean }) {
  return (
    <Sheet open={!!guide} onOpenChange={(o) => !o && close()}>
      <SheetContent className="sm:max-w-lg">
        {guide && (
          <>
            <SheetHeader>
              <SheetDescription>{TOPICS.find((t) => t.id === guide.topic)?.name}</SheetDescription>
              <SheetTitle className="font-display text-2xl leading-tight">{guide.title}</SheetTitle>
            </SheetHeader>
            <SheetBody className="space-y-7">
              <ol>
                {guide.steps.map((s, i) => (
                  <li key={i} className="relative flex gap-4 pb-6 last:pb-0">
                    {i < guide.steps.length - 1 && <span aria-hidden className="absolute bottom-0 left-[13.5px] top-7 w-px bg-border" />}
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand text-[13px] font-semibold tabular text-brand-foreground">{i + 1}</span>
                    <p className="pt-0.5 text-[15px] leading-relaxed">{s}</p>
                  </li>
                ))}
              </ol>
              {guide.note && <p className="flex gap-2.5 rounded-lg bg-muted p-3.5 text-[13px] leading-relaxed"><Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> {guide.note}</p>}
              {signedIn && guide.go && <Button asChild size="lg"><Link href={guide.go.href} onClick={close}>{guide.go.label} <ArrowRight /></Link></Button>}
            </SheetBody>
            <div className="flex items-center justify-between gap-3 border-t p-4 sm:px-6">
              <p className="text-sm text-muted-foreground">Didn’t help?</p>
              <Button variant="outline" onClick={() => ask(guide)}><MessageCircleQuestion /> Ask us</Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
