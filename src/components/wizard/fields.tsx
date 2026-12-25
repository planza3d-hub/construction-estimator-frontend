"use client";
import * as React from "react";
import { useController, useFormContext, type FieldPath } from "react-hook-form";
import { Check } from "lucide-react";
import type { OptionKey, ProjectIntake } from "@/lib/types";
import { cn } from "@/lib/utils";
import { FIELD_LABELS } from "@/lib/intake";
import { optionList } from "@/hooks/queries";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { NumberInput } from "./number-input";
import { useServerIssue, useWizard } from "./context";

export type IntakePath = FieldPath<ProjectIntake>;

function fid(name: string): string {
  return `intake-${name.replace(/\./g, "-")}`;
}

function useBound(name: IntakePath) {
  const { control } = useFormContext<ProjectIntake>();
  const { field, fieldState } = useController({ name, control });
  const server = useServerIssue(name);
  const error = fieldState.error?.message ?? server.error;
  return { field, error, warning: server.warning, id: fid(name) };
}

interface BaseProps {
  name: IntakePath;
  label?: React.ReactNode;
  hint?: React.ReactNode;
  className?: string;
  optional?: boolean;
}

export function NumberField({
  name,
  label,
  hint,
  className,
  optional,
  unit,
  scale,
  nullable,
  placeholder,
  integer,
}: BaseProps & { unit?: React.ReactNode; scale?: number; nullable?: boolean; placeholder?: string; integer?: boolean }) {
  const { field, error, warning, id } = useBound(name);
  const { readOnly } = useWizard();
  return (
    <Field
      label={label ?? FIELD_LABELS[name]}
      htmlFor={id}
      hint={hint}
      error={error}
      warning={warning}
      className={className}
      optional={optional}
    >
      <NumberInput
        id={id}
        value={field.value as number | null}
        onChange={field.onChange}
        onBlur={field.onBlur}
        unit={unit}
        scale={scale}
        nullable={nullable}
        placeholder={placeholder}
        invalid={!!error}
        integer={integer}
        disabled={readOnly}
        aria-label={typeof label === "string" && label ? undefined : FIELD_LABELS[name] ?? name}
      />
    </Field>
  );
}

export function TextField({
  name,
  label,
  hint,
  className,
  optional,
  placeholder,
  type = "text",
  inputMode,
  maxLength,
}: BaseProps & {
  placeholder?: string;
  type?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  maxLength?: number;
}) {
  const { field, error, warning, id } = useBound(name);
  const { readOnly } = useWizard();
  return (
    <Field label={label ?? FIELD_LABELS[name]} htmlFor={id} hint={hint} error={error} warning={warning} className={className} optional={optional}>
      <Input
        id={id}
        type={type}
        inputMode={inputMode}
        maxLength={maxLength}
        placeholder={placeholder}
        value={(field.value as string | null) ?? ""}
        onChange={(e) => field.onChange(e.target.value === "" ? null : e.target.value)}
        onBlur={field.onBlur}
        aria-invalid={!!error || undefined}
        disabled={readOnly}
      />
    </Field>
  );
}

export function SelectField({
  name,
  label,
  hint,
  className,
  optional,
  optionKey,
  allowNone,
  noneLabel,
  placeholder,
}: BaseProps & { optionKey: OptionKey; allowNone?: boolean; noneLabel?: string; placeholder?: string }) {
  const { field, error, warning, id } = useBound(name);
  const { options, readOnly } = useWizard();
  return (
    <Field label={label ?? FIELD_LABELS[name]} htmlFor={id} hint={hint} error={error} warning={warning} className={className} optional={optional}>
      <Select
        id={id}
        value={field.value as string | null}
        onChange={field.onChange}
        options={optionList(options, optionKey)}
        allowNone={allowNone}
        noneLabel={noneLabel}
        placeholder={placeholder}
        invalid={!!error}
        disabled={readOnly}
      />
    </Field>
  );
}

/** A labelled row with a switch on the right. */
export function SwitchField({
  name,
  label,
  description,
  className,
}: {
  name: IntakePath;
  label?: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
}) {
  const { field, error, warning, id } = useBound(name);
  const { readOnly } = useWizard();
  return (
    <div className={cn("flex items-start justify-between gap-4 rounded-xl border bg-card px-4 py-3", className)}>
      <div className="min-w-0 space-y-0.5">
        <label htmlFor={id} className="text-[13px] font-medium">
          {label ?? FIELD_LABELS[name]}
        </label>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
        {(error || warning) && (
          <p className={cn("text-xs font-medium", error ? "text-danger" : "text-warning-soft-foreground")}>{error ?? warning}</p>
        )}
      </div>
      <Switch
        id={id}
        checked={!!field.value}
        onCheckedChange={(v) => field.onChange(v)}
        disabled={readOnly}
        className="mt-0.5"
      />
    </div>
  );
}

export interface ChoiceCardItem {
  value: string;
  label: string;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
}

/** Visual single-select cards (radiogroup semantics). */
export function ChoiceCards({
  value,
  onChange,
  items,
  columns = "sm:grid-cols-2 lg:grid-cols-3",
  ariaLabel,
  disabled,
  invalid,
}: {
  value: string | null | undefined;
  onChange: (v: string) => void;
  items: ChoiceCardItem[];
  columns?: string;
  ariaLabel: string;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const selectedIndex = items.findIndex((i) => i.value === value);
  const onKey = (e: React.KeyboardEvent, idx: number) => {
    const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = (idx + delta + items.length) % items.length;
    refs.current[next]?.focus();
    onChange(items[next].value);
  };
  return (
    <div role="radiogroup" aria-label={ariaLabel} aria-invalid={invalid || undefined} className={cn("grid grid-cols-1 gap-3", columns)}>
      {items.map((item, idx) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            ref={(el) => {
              refs.current[idx] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active || (selectedIndex === -1 && idx === 0) ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(item.value)}
            onKeyDown={(e) => onKey(e, idx)}
            className={cn(
              "group relative flex items-start gap-3 rounded-xl border bg-card p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60",
              active
                ? "border-primary bg-primary-soft/40 shadow-sm ring-1 ring-primary/40"
                : "hover:border-primary/40 hover:bg-accent/40",
            )}
          >
            {item.icon && (
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-lg transition [&_svg]:size-[18px]",
                  active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground group-hover:text-foreground",
                )}
              >
                {item.icon}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-[13px] font-semibold">
                {item.label}
                {item.badge}
              </span>
              {item.description && <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{item.description}</span>}
            </span>
            <span
              className={cn(
                "flex size-5 shrink-0 items-center justify-center rounded-full border transition",
                active ? "border-primary bg-primary text-primary-foreground" : "border-input",
              )}
              aria-hidden
            >
              {active && <Check className="size-3" strokeWidth={3} />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** ChoiceCards bound to an intake path. */
export function ChoiceCardsField({
  name,
  items,
  columns,
  label,
  hint,
}: {
  name: IntakePath;
  items: ChoiceCardItem[];
  columns?: string;
  label?: React.ReactNode;
  hint?: React.ReactNode;
}) {
  const { field, error, warning } = useBound(name);
  const { readOnly } = useWizard();
  const text = (typeof label === "string" && label) || FIELD_LABELS[name] || name;
  return (
    <Field label={label ?? FIELD_LABELS[name]} hint={hint} error={error} warning={warning}>
      <ChoiceCards
        value={field.value as string | null}
        onChange={field.onChange}
        items={items}
        columns={columns}
        ariaLabel={text}
        disabled={readOnly}
        invalid={!!error}
      />
    </Field>
  );
}

/** Section block inside a step. */
export function Section({
  title,
  description,
  children,
  aside,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  aside?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-4", className)}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
          {description && <p className="mt-0.5 text-[13px] text-muted-foreground">{description}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function FieldGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3", className)}>{children}</div>;
}
