"use client";
// Help for people who are not signed in: the form, and the page behind the link.
import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { LogoMark } from "@/components/common/logo";
import { ErrorState } from "@/components/ui/states";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { useTalk } from "@/hooks/help";
import { ApiError, errorMessage } from "@/lib/api";
import { help } from "@/lib/help/api";
import type { Guide } from "@/lib/help/guides";
import { here } from "@/lib/help/trail";
import type { Context } from "@/lib/help/types";
import { APP_NAME } from "@/lib/utils";
import { AskForm, EMPTY, Sent, type Draft } from "./ask-form";
import { usePicks } from "./files";
import { GuideSheet } from "./guide-view";
import { Loading, RequestView } from "./request";

function Frame({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="side-menu flex h-14 items-center gap-3 px-4 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5 rounded-md font-display font-bold tracking-tight"><LogoMark /> {APP_NAME} <span className="font-sans text-sm font-normal text-white/70">Help</span></Link>
        <span className="flex-1" />
        {action}
        <span className="[&_button]:text-white [&_button:hover]:bg-white/10"><ThemeToggle /></span>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:px-6 sm:py-14">{children}</main>
    </div>
  );
}

export function OpenAsk() {
  const from = useSearchParams().get("from");
  const [draft, setDraft] = React.useState<Draft>(() => (from === "login" ? { ...EMPTY, kind: "account", area: "Signing in" } : EMPTY));
  const [guide, setGuide] = React.useState<Guide | null>(null);
  const [context, setContext] = React.useState<Context>({});
  const picks = usePicks();
  // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows it
  React.useEffect(() => setContext(here(from === "login" ? "/login" : undefined)), [from]);
  const send = useMutation({ mutationFn: () => help.askOpen({ ...draft, context }, picks.list.map((p) => p.file)), onSuccess: () => (setDraft({ ...EMPTY, name: draft.name, email: draft.email, phone: draft.phone }), picks.clear()) });
  return (
    <Frame action={<Link href="/login" className="rounded-md px-2 text-sm font-medium text-white/80 hover:text-white">Sign in</Link>}>
      {send.data ? <Sent made={send.data} open more={send.reset} /> : (
        <>
          <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{from === "login" ? "Can’t sign in? We’ll help." : "How can we help?"}</h1>
          <p className="mb-8 mt-3 text-[15px] text-muted-foreground">Tell us what is wrong. You get a private link where the answer appears.</p>
          <AskForm open draft={draft} set={(d) => setDraft((x) => ({ ...x, ...d }))} picks={picks} send={() => send.mutate()} sending={send.isPending} error={send.isError ? errorMessage(send.error) : null} context={context} openGuide={setGuide} />
        </>
      )}
      <GuideSheet guide={guide} close={() => setGuide(null)} ask={() => setGuide(null)} />
    </Frame>
  );
}

export function OpenRequest() {
  const { key } = useParams<{ key: string }>();
  const where = React.useMemo(() => ({ key }), [key]);
  const q = useTalk(where);
  const copy = () => navigator.clipboard.writeText(window.location.href).then(() => toast.success("Link copied"), () => toast.error("Copy the address from the browser"));
  const gone = q.error instanceof ApiError && q.error.status === 404;
  return (
    <Frame action={q.data && <Button size="sm" variant="ghost" className="text-white hover:bg-white/10 hover:text-white" onClick={copy}><Copy /> Copy link</Button>}>
      {q.data ? (
        <>
          <p className="mb-8 rounded-lg bg-primary-soft px-4 py-3 text-[13px] text-primary-soft-foreground">Keep this link. It opens your request without a password, so share it with nobody else.</p>
          <RequestView where={where} talk={q.data} />
        </>
      ) : q.isError ? <ErrorState error={q.error} title={gone ? "This link opens nothing" : undefined} onRetry={gone ? undefined : () => void q.refetch()} /> : <Loading />}
    </Frame>
  );
}
