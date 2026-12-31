"use client";
// Small parts shared by the pages of a site.
import * as React from "react";
import { useParams } from "next/navigation";
import { Camera, HardHat, ImageOff, Loader2 } from "lucide-react";
import { useAuth, may } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { works } from "@/lib/works/api";
import { useUpdateProject } from "@/hooks/queries";
import { useDo, useFile, useSite } from "@/lib/works/hooks";
import type { Site, Stage } from "@/lib/works/types";
import { today } from "@/lib/works/words";
import { PageContainer } from "@/components/layout/page";
import { ProjectModel } from "@/components/common/home-model";
import { Button } from "@/components/ui/button";
import { PermitNotice } from "@/components/permit/notice";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";

/** A page of the site; before the work has started it offers to start it. */
export function SitePage({ title, description, actions, children }: { title: string; description: string; actions?: React.ReactNode; children: (s: { id: string; site: Site; stages: Stage[] }) => React.ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const site = useSite(id);
  const [on, setOn] = React.useState(today);
  const update = useUpdateProject(id);
  // the customer said yes: the project counts as approved
  const start = useDo(() => works.start(id, on || null), { done: "The site is open", then: () => may(user, "projects") && update.mutate({ status: "approved" }) });
  const mayStart = may(user, "site") || may(user, "customer") || may(user, "payments") || may(user, "orders");
  return (
    <PageContainer>
      {site.isError ? (
        <Card><ErrorState error={site.error} onRetry={() => site.refetch()} /></Card>
      ) : site.isPending ? (
        <div className="space-y-4" aria-busy>
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      ) : !site.data.started ? (
        <>
          <PermitNotice id={id} started={false} />
          <Card className="overflow-hidden rounded-2xl">
            <EmptyState
              icon={<HardHat />}
              picture={<ProjectModel id={id} className="absolute inset-x-6 bottom-6 top-8" />}
              title="Has the customer said yes?"
              description="Start the site to follow the work: stages and photos, payments, extra work, contractors, quality checks and a page for the customer."
              action={
                mayStart ? (
                  <form
                    className="flex flex-wrap items-end gap-2 text-left"
                    onSubmit={(e) => {
                      e.preventDefault();
                      start.mutate(undefined);
                    }}
                  >
                    <Field label="Work starts on" htmlFor="site-on">
                      <Input id="site-on" type="date" className="w-44" value={on} onChange={(e) => setOn(e.target.value)} />
                    </Field>
                    <Button type="submit" loading={start.isPending}>
                      {!start.isPending && <HardHat />} Start the site
                    </Button>
                  </form>
                ) : (
                  <p className="text-sm text-muted-foreground">Your role can&apos;t start a site. Ask an admin.</p>
                )
              }
            />
          </Card>
        </>
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
              <p className="text-sm text-muted-foreground">{description}</p>
            </div>
            {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
          </div>
          {title === "Progress" && <PermitNotice id={id} started />}
          {children({ id, site: site.data.site, stages: site.data.stages })}
        </>
      )}
    </PageContainer>
  );
}

/** A stored picture. */
export function FileImage({ id, alt, className }: { id: string; alt: string; className?: string }) {
  const url = useFile(id);
  if (!url) return <span className={cn("flex items-center justify-center bg-muted text-muted-foreground", className)}><ImageOff className="size-4 opacity-40" /></span>;
  // eslint-disable-next-line @next/next/no-img-element -- fetched with the sign-in, so a local object URL
  return <img src={url} alt={alt} className={cn("bg-muted object-cover", className)} />;
}

/** Choose or take photos. On a phone the camera is offered. */
export function PhotoInput({ files, onFiles, multiple = true, id }: { files: File[]; onFiles: (f: File[]) => void; multiple?: boolean; id?: string }) {
  const urls = React.useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  React.useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return (
    <label
      className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-4 text-center text-sm transition focus-within:ring-2 focus-within:ring-ring hover:border-primary/50 hover:bg-accent/40"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const got = [...e.dataTransfer.files].filter((f) => f.type.startsWith("image/"));
        if (got.length) onFiles(multiple ? [...files, ...got].slice(0, 20) : got.slice(0, 1));
      }}
    >
      {files.length ? (
        <span className="flex flex-wrap justify-center gap-1.5">
          {urls.map((u, i) => (
            // eslint-disable-next-line @next/next/no-img-element -- a local object URL
            <img key={u} src={u} alt={files[i].name} className="h-16 rounded-md object-cover" />
          ))}
        </span>
      ) : (
        <Camera className="size-5 text-muted-foreground" />
      )}
      <span className="font-medium">{files.length ? (multiple ? "Add more" : "Choose another") : multiple ? "Take or choose photos" : "Take or choose a photo"}</span>
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple={multiple}
        className="sr-only"
        onChange={(e) => {
          const got = [...(e.target.files ?? [])];
          e.target.value = "";
          if (got.length) onFiles(multiple ? [...files, ...got].slice(0, 20) : got.slice(0, 1));
        }}
      />
    </label>
  );
}

export function Tick({ checked, onChange, children, disabled }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <label className="flex items-start gap-2.5 text-[13px]">
      <Checkbox className="mt-0.5" checked={checked} disabled={disabled} onCheckedChange={(c) => onChange(c === true)} />
      <span>{children}</span>
    </label>
  );
}

export function Waiting() {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground" aria-busy>
      <Loader2 className="size-4 animate-spin" /> Loading…
    </div>
  );
}

/** Loading, a failure or the content. */
export function Load<T>({ q, children }: { q: { data?: T; isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown }; children: (d: T) => React.ReactNode }) {
  if (q.isError && q.data === undefined) return <Card><ErrorState error={q.error} onRetry={() => void q.refetch()} /></Card>;
  if (q.data === undefined) return <Card><Waiting /></Card>;
  return <>{children(q.data)}</>;
}
