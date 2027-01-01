"use client";
import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useTheme } from "next-themes";
import { ChevronDown, Moon, RotateCw, Sun } from "lucide-react";
import { canEdit, may, useAuth } from "@/lib/auth";
import { formatINR, formatINRCompact, formatIndian } from "@/lib/format";
import { projectArea, projectPrice, STEPS, type Step } from "@/lib/stages";
import type { ProjectSummary } from "@/lib/types";
import { ArrowRight, Cube, Expand, Layers, Plus } from "@/components/brand/icons";
import { ProjectModel } from "@/components/common/home-model";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import s from "./dashboard.module.css";

export interface Shown {
  project: ProjectSummary;
  step: Step | null;
  progress: number | null;
}

function Courtyard({ night }: { night: boolean }) {
  return (
    <div className={s.courtyard}>
      <div className={s.dimensions} aria-hidden />
      <div className={s.house}>
        <Image src={night ? "/brand/hero/courtyard-night.png" : "/brand/hero/courtyard-day.png"}
          alt="Illustration of a courtyard home with a tiled porch and tropical planting" fill
          className="object-contain" sizes="(max-width: 720px) 93vw, (max-width: 1700px) 58vw, 960px" loading="eager" fetchPriority="high" />
      </div>
    </div>
  );
}

export function Scene({ list, loading, onRetry }: { list: Shown[]; loading: boolean; onRetry?: () => void }) {
  const { user } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const [selected, select] = React.useState<string>();
  const [model, setModel] = React.useState(false);
  const [apart, setApart] = React.useState(false);
  const night = resolvedTheme === "dark";
  const shown = list.find(x => x.project.id === selected) ?? list[0];
  const p = shown?.project;
  const area = p ? projectArea(p) : null;
  const cost = may(user, "see_cost") && !!p && projectPrice(p) !== null;
  const preview = !!p && model;
  const step = STEPS.find(x => x.step === shown?.step);
  const label = preview ? "Show courtyard illustration" : "Show project model";
  const swap = () => {
    setModel(!model);
    setApart(false);
  };
  const artwork = () => preview ? (
    <ProjectModel key={p.id} id={p.id} name={p.name} light={night ? "night" : "day"} turns open={apart} className={s.model} />
  ) : <Courtyard night={night} />;
  return (
    <section className={s.hero} aria-label="Project overview">
      <div className={s.copy}>
        {loading ? (
          <div className="grid animate-pulse gap-5" role="status" aria-label="Loading recent projects">
            <Skeleton className="h-4 w-32" /><Skeleton className="h-12 w-4/5" /><Skeleton className="h-8 w-1/2" />
          </div>
        ) : onRetry ? (
          <div role="status">
            <span className={s.eyebrow}>Your workspace</span>
            <h2 className={s.name}>Projects unavailable</h2>
            <p className={s.subtitle}>We couldn’t load your projects. We’ll keep trying automatically.</p>
            <div className={s.actions}>
              <button type="button" onClick={onRetry}><RotateCw /> Try again</button>
            </div>
          </div>
        ) : p ? (
          <>
            {list.length > 1 ? (
              <DropdownMenu>
                <DropdownMenuTrigger type="button" className={s.eyebrow} aria-label="Choose a recent project">Recent project <ChevronDown size={17} /></DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="max-h-[50dvh] w-72 overflow-y-auto">
                  {list.map(({ project }) => (
                    <DropdownMenuItem key={project.id} onSelect={() => { select(project.id); setApart(false); }}
                      className={project.id === p.id ? "bg-primary-soft text-primary-soft-foreground" : ""}>
                      <span className="truncate">{project.name}</span><span className="ml-auto truncate text-xs">{project.city}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : <span className={s.eyebrow}>Recent project</span>}
            <div aria-live="polite">
              <h2 title={p.name} className={s.name}>{p.name}</h2>
              <p className={s.subtitle}>{[p.city, area && area > 0 ? formatIndian(area) + " sq ft" : p.floors ? p.floors + (p.floors === 1 ? " floor" : " floors") : null].filter(Boolean).join("   ·   ")}</p>
              {cost ? (
                <div className={s.estimate} title={[formatINR(p.latest_total), p.latest_estimate_at && new Date(p.latest_estimate_at).toLocaleDateString("en-IN")].filter(Boolean).join(" · ")}>
                  <strong>{formatINRCompact(p.latest_total).replace(/ L$/, " lakh")}</strong>
                  <p>Estimated cost</p>
                </div>
              ) : step && (
                <div className={s.estimate}><strong>{step.label}</strong>
                  <p>{shown.progress != null ? `${shown.progress}% built` : step.text}</p>
                </div>
              )}
            </div>
            <div className={s.actions}>
              <Link href={`/projects/${p.id}`}>Open project <ArrowRight /></Link>
              <Link href={`/design/${p.id}?view=3d`}><Cube /> View in 3D</Link>
            </div>
          </>
        ) : (
          <>
            <span className={s.eyebrow}>Your workspace</span>
            <h2 className={s.name}>{canEdit(user) ? "Start a project" : "No active projects"}</h2>
            <p className={s.subtitle}>{canEdit(user) ? "Use a drawing or start with the size of your plot." : "Your recent projects will appear here."}</p>
            <div className={s.actions}>
              {canEdit(user) && <Link href="/projects?new=1"><Plus /> New project</Link>}
              <Link href={canEdit(user) ? "/planner" : "/projects"}>{canEdit(user) ? "Plan maker" : "All projects"} <ArrowRight /></Link>
            </div>
          </>
        )}
      </div>
      <div className={s.art}>
        {artwork()}
        {p && <span className={s.caption}>{preview ? "Project model" : "Illustration"}</span>}
      </div>
      <div className={s.tools}>
        {preview && (p.floors ?? 0) > 1 && <button type="button" onClick={() => setApart(!apart)} aria-pressed={apart}>{apart ? "Stack floors" : "Lift floors"}</button>}
        {p && <button type="button" aria-label={label} title={label} aria-pressed={preview} onClick={swap}><Layers /></button>}
        <Dialog>
          <DialogTrigger className={s.expand} title="Expand preview" aria-label="Expand preview"><Expand /></DialogTrigger>
          <DialogContent className="max-w-6xl overflow-hidden">
            <DialogTitle>{preview ? p.name : "Courtyard house"}</DialogTitle>
            <DialogDescription>{preview ? "Drag or use the arrow keys to rotate the model." : "Illustration only. The dimensions are examples."}</DialogDescription>
            <div className={s.enlarged}>{artwork()}</div>
            <div className="flex flex-wrap gap-3">
              {p && <button type="button" className={s.switch} onClick={swap}><Layers />{label}</button>}
              <button type="button" className={s.switch} onClick={() => setTheme(night ? "light" : "dark")}>{night ? <Sun /> : <Moon />} {night ? "Light theme" : "Dark theme"}</button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </section>
  );
}
