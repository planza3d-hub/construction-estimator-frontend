"use client";

import Image from "next/image";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { formatINRCompact, formatIndian } from "@/lib/format";
import { projectPrice, STEPS, type Step } from "@/lib/stages";
import type { ProjectSummary } from "@/lib/types";
import { ArrowRight } from "@/components/brand/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip } from "@/components/ui/tooltip";
import { CountUp } from "./count-up";
import s from "./dashboard.module.css";

export function Figure({ icon: Icon, label, value, format, sub, href, loading }: {
  icon: LucideIcon; label: string; value: number | null; format: (n: number) => string;
  sub: string; href: string; loading?: boolean;
}) {
  return (
    <Tooltip content={sub}>
      <Link href={href} className={s.figure}>
        <Icon strokeWidth={1.7} aria-hidden />
        <div>
          <span>{label}</span>
          {loading ? <Skeleton className="mt-1 h-6 w-16" /> : (
            <strong>{value === null ? "—" : <CountUp value={value} format={format} />}</strong>
          )}
          <span className="sr-only">{sub}</span>
        </div>
      </Link>
    </Tooltip>
  );
}

const art: Record<Step, string> = {
  drawing: "01-drawing", priced: "02-priced", agreed: "03-agreed", site: "04-on-site", done: "05-handed-over",
};

export function Pipeline({ groups, cost }: { groups: Record<Step, ProjectSummary[]>; cost: boolean }) {
  return (
    <section aria-labelledby="way" className={s.pipeline}>
      <h2 id="way">From drawing to keys</h2>
      <ol>
        {STEPS.map(({ step, label, text }, index) => {
          const list = groups[step];
          const withCost = cost ? list.map(projectPrice).filter(p => p !== null) : [];
          const sum = withCost.reduce((n, p) => n + p, 0);
          const hint = text + (withCost.length ? ` · ${formatINRCompact(sum)} estimated` : "");
          return (
            <li key={step}>
              <Tooltip content={hint}>
                <Link href={`/projects?step=${step}`}>
                  <span className={s.miniature}>
                    <Image src={`/brand/stages/${art[step]}.png`} fill alt="" className="object-contain" sizes="(max-width: 640px) 64px, (max-width: 1600px) 12vw, 186px" />
                  </span>
                  <span>{label}</span>
                  <strong>{formatIndian(list.length)}</strong>
                </Link>
              </Tooltip>
              {index < STEPS.length - 1 && <ArrowRight aria-hidden className={s.arrow} />}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
