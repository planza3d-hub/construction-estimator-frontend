"use client";
import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FormProvider, useForm, useWatch, type FieldErrors, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Eye, Save } from "lucide-react";
import type { Issue, Project, ProjectIntake } from "@/lib/types";
import { api, ApiError, errorMessage } from "@/lib/api";
import { canEdit, useAuth } from "@/lib/auth";
import {
  fieldLabel,
  intakeSchema,
  issuesByField,
  normalizeIntake,
  stepForField,
  WIZARD_STEPS,
} from "@/lib/intake";
import { useIntakeOptions, usePlans, useResolveLocation, useSaveIntake } from "@/hooks/queries";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Callout } from "@/components/ui/callout";
import { Kbd } from "@/components/ui/kbd";
import { IssueList } from "@/components/common/issue-list";
import { WizardContext, type WizardContextValue } from "./context";
import { Stepper, type StepStatus } from "./stepper";
import { SaveStatus, type SaveState } from "./save-status";
import { LocationStep } from "./steps/location";
import { PropertyStep } from "./steps/property";
import { BuildingStep } from "./steps/building";
import { StructureStep } from "./steps/structure";
import { MaterialsStep } from "./steps/materials";
import { FinishesStep } from "./steps/finishes";
import { ServicesStep } from "./steps/services";
import { CostStep } from "./steps/cost";
import { ReviewStep } from "./steps/review";

const AUTOSAVE_MS = 1200;
const LAST = WIZARD_STEPS.length - 1;

/** Count leaf errors in an RHF error tree. */
function countErrors(node: unknown): number {
  if (!node || typeof node !== "object") return 0;
  if ("message" in node && typeof (node as { message?: unknown }).message === "string" && "type" in node) return 1;
  return Object.values(node as Record<string, unknown>).reduce<number>((n, v) => n + countErrors(v), 0);
}

/** First dotted path with an error (depth-first). */
function firstErrorPath(node: unknown, prefix = ""): string | null {
  if (!node || typeof node !== "object") return null;
  if ("message" in node && "type" in node) return prefix || null;
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    if (k === "ref" || k === "root") continue;
    const p = firstErrorPath(v, prefix ? `${prefix}.${k}` : k);
    if (p) return p;
  }
  return null;
}

function parseStep(v: string | null): number {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= WIZARD_STEPS.length ? n - 1 : 0;
}

export function IntakeWizard({ project }: { project: Project }) {
  const { user } = useAuth();
  const readOnly = !canEdit(user);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const topRef = React.useRef<HTMLDivElement>(null);

  const [defaults] = React.useState(() => normalizeIntake(project.intake));
  const form = useForm<ProjectIntake>({
    defaultValues: defaults,
    resolver: zodResolver(intakeSchema as never) as unknown as Resolver<ProjectIntake>,
    mode: "onChange",
  });
  const { control, formState, trigger, getValues } = form;

  // ---------------------------------------------------------------- step routing
  const [step, setStepState] = React.useState(() => parseStep(searchParams.get("step")));
  const [visited, setVisited] = React.useState<Set<number>>(() =>
    project.intake ? new Set(WIZARD_STEPS.map((_, i) => i)) : new Set([parseStep(searchParams.get("step"))]),
  );
  const goToStep = React.useCallback(
    (i: number) => {
      const next = Math.max(0, Math.min(LAST, i));
      setStepState(next);
      setVisited((v) => (v.has(next) ? v : new Set(v).add(next)));
      const qs = new URLSearchParams(searchParams.toString());
      qs.set("step", String(next + 1));
      router.replace(`${pathname}?${qs.toString()}`, { scroll: false });
      topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    [pathname, router, searchParams],
  );

  // ---------------------------------------------------------------- reference data
  const options = useIntakeOptions();
  const [stateCode, city] = useWatch({ control, name: ["location.state_code", "location.city"] });
  const resolved = useResolveLocation(stateCode, city);

  // ---------------------------------------------------------------- server issues
  const plans = usePlans(project.id);
  const initialCheck = useQuery({
    queryKey: ["intake-validate", project.id, project.updated_at, plans.dataUpdatedAt],
    queryFn: () => api.reference.validate(defaults, plans.data),
    enabled: !!project.intake && plans.isSuccess,
    staleTime: Infinity,
    retry: false,
  });
  const [savedIssues, setSavedIssues] = React.useState<Issue[] | null>(null);
  const told = React.useMemo(() => savedIssues ?? initialCheck.data ?? [], [savedIssues, initialCheck.data]);

  // ---------------------------------------------------------------- save / autosave
  const save = useSaveIntake(project.id);
  const values = useWatch({ control });
  const json = React.useMemo(() => JSON.stringify(values), [values]);
  const [savedJson, setSavedJson] = React.useState(() => JSON.stringify(defaults));
  const [failedJson, setFailedJson] = React.useState<string | null>(null);
  const [savedAt, setSavedAt] = React.useState<string | null>(project.intake ? project.updated_at : null);
  const dirty = json !== savedJson;
  // what was just answered is no longer a mistake, even before it is saved
  const issues = React.useMemo(() => {
    if (json === savedJson) return told;
    const [now, then] = [JSON.parse(json), JSON.parse(savedJson)];
    const at = (o: unknown, path: string) => JSON.stringify(path.split(".").reduce<unknown>((v, k) => (v as Record<string, unknown> | null | undefined)?.[k], o));
    return told.filter((i) => !i.field || at(now, i.field) === at(then, i.field));
  }, [told, json, savedJson]);
  const issueMap = React.useMemo(() => issuesByField(issues), [issues]);

  const doSave = React.useCallback(
    async (mode: "auto" | "manual") => {
      if (readOnly) return false;
      const payload = getValues();
      const snapshot = JSON.stringify(payload);
      if (mode === "manual") {
        const ok = await trigger();
        if (!ok) {
          toast.error("Fix the highlighted fields before saving");
          return false;
        }
      } else if (!intakeSchema.safeParse(payload).success) {
        return false; // keep the draft locally until it is valid enough to send
      }
      try {
        const res = await save.mutateAsync(payload);
        setSavedJson(snapshot);
        setFailedJson(null);
        setSavedIssues(res.issues);
        setSavedAt(new Date().toISOString());
        if (mode === "manual") {
          const errs = res.issues.filter((i) => i.severity === "error").length;
          if (errs > 0) toast.warning(`Saved with ${errs} issue${errs > 1 ? "s" : ""} to resolve`);
          else toast.success("Requirements saved");
        }
        return true;
      } catch (e) {
        setFailedJson(snapshot);
        if (e instanceof ApiError && e.issues.length > 0) setSavedIssues(e.issues);
        if (mode === "manual" || !(e instanceof ApiError && e.isNetwork)) {
          toast.error("Couldn't save requirements", { description: errorMessage(e) });
        }
        return false;
      }
    },
    [getValues, readOnly, save, trigger],
  );

  React.useEffect(() => {
    if (!dirty || save.isPending || readOnly || json === failedJson) return;
    const t = window.setTimeout(() => void doSave("auto"), AUTOSAVE_MS);
    return () => window.clearTimeout(t);
  }, [json, dirty, save.isPending, readOnly, failedJson, doSave]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void doSave("manual");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doSave]);

  React.useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const saveState: SaveState = save.isPending ? "saving" : dirty ? (json === failedJson ? "error" : "unsaved") : "saved";

  // ---------------------------------------------------------------- step status
  const errors: FieldErrors<ProjectIntake> = formState.errors;
  const status: StepStatus[] = WIZARD_STEPS.map((s, i) => {
    const clientErrors = s.sections.reduce((n, sec) => n + countErrors(errors[sec]), 0);
    const own = issues.filter((iss) => stepForField(iss.field) === i);
    const serverErrors = own.filter((x) => x.severity === "error").length;
    const warnings = own.filter((x) => x.severity === "warning").length;
    const errs = clientErrors + serverErrors;
    return { errors: errs, warnings, complete: visited.has(i) && i !== step && errs === 0 };
  });

  const ctx: WizardContextValue = {
    issueMap,
    options: options.data,
    site: resolved.data?.site ?? null,
    siteExact: resolved.data?.exact_match ?? null,
    siteLoading: resolved.isLoading,
    goToStep,
    readOnly,
  };

  const def = WIZARD_STEPS[step];
  const generalIssues = issues.filter((i) => stepForField(i.field) === -1);
  const errorCount = issues.filter((i) => i.severity === "error").length;

  const jumpToFirstError = () => {
    const p = firstErrorPath(errors);
    const s = stepForField(p);
    if (s >= 0) goToStep(s);
  };

  return (
    <FormProvider {...form}>
      <WizardContext.Provider value={ctx}>
        <div ref={topRef} className="scroll-mt-20 space-y-6">
          {/* Title + save bar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Requirements</h2>
              <p className="text-[13px] text-muted-foreground">
                Recommended values are filled in. Change only what differs; it is saved by itself.
              </p>
            </div>
            <div className="flex items-center gap-3">
              {readOnly ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Eye className="size-3.5" /> View only
                </span>
              ) : (
                <>
                  <SaveStatus state={saveState} savedAt={savedAt} />
                  <Button
                    size="sm"
                    variant={dirty ? "default" : "outline"}
                    onClick={() => void doSave("manual")}
                    loading={save.isPending}
                    className="gap-2"
                  >
                    {!save.isPending && <Save />}
                    Save
                    <Kbd className="hidden border-current/20 bg-transparent text-current opacity-70 sm:inline-flex">Ctrl S</Kbd>
                  </Button>
                </>
              )}
            </div>
          </div>

          {options.isError && (
            <Callout tone="danger" title="Couldn't load the option lists">
              Dropdowns may be empty until the server is reachable. {errorMessage(options.error)}
            </Callout>
          )}

          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[248px_minmax(0,1fr)]">
            <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
              <Stepper steps={WIZARD_STEPS} current={step} status={status} onSelect={goToStep} />
              {issues.length > 0 && (
                <Card className="hidden p-3 lg:block">
                  <div className="mb-1 flex items-center justify-between px-1">
                    <p className="text-xs font-semibold">Checks</p>
                    <span className="text-[11px] text-muted-foreground">
                      {errorCount > 0 ? `${errorCount} to fix` : "No blockers"}
                    </span>
                  </div>
                  <div className="max-h-72 overflow-y-auto">
                    <IssueList
                      issues={issues.slice(0, 30)}
                      fieldLabel={fieldLabel}
                      onSelect={(i) => {
                        const s = stepForField(i.field);
                        if (s >= 0) goToStep(s);
                      }}
                    />
                  </div>
                </Card>
              )}
            </aside>

            <Card className="min-w-0 overflow-hidden">
              <div className="flex items-start justify-between gap-4 border-b px-5 py-4 sm:px-6">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    {step < LAST ? `Step ${step + 1} of ${LAST}` : "Final check"}
                  </p>
                  <h3 className="text-base font-semibold tracking-tight">{def.title}</h3>
                </div>
                {status[step]?.errors > 0 && (
                  <Button variant="soft" size="xs" onClick={jumpToFirstError}>
                    {status[step].errors} to fix
                  </Button>
                )}
              </div>
              <fieldset disabled={readOnly} className="min-w-0 px-5 py-6 sm:px-6">
                {step === 0 && <LocationStep />}
                {step === 1 && <PropertyStep />}
                {step === 2 && <BuildingStep />}
                {step === 3 && <StructureStep />}
                {step === 4 && <MaterialsStep />}
                {step === 5 && <FinishesStep />}
                {step === 6 && <ServicesStep />}
                {step === 7 && <CostStep />}
                {step === 8 && <ReviewStep issues={issues} />}
                {step !== 8 && generalIssues.length > 0 && step === 0 && (
                  <div className="mt-8">
                    <IssueList issues={generalIssues} />
                  </div>
                )}
              </fieldset>
              <div className="flex items-center justify-between gap-3 border-t bg-muted/30 px-5 py-3 sm:px-6">
                <Button variant="ghost" size="sm" onClick={() => goToStep(step - 1)} disabled={step === 0}>
                  <ArrowLeft /> Back
                </Button>
                {step < LAST ? (
                  <Button size="sm" onClick={() => goToStep(step + 1)}>
                    {step === LAST - 1 ? "Review" : `Next: ${WIZARD_STEPS[step + 1].title}`} <ArrowRight />
                  </Button>
                ) : (
                  !readOnly && (
                    <Button size="sm" loading={save.isPending} onClick={() => void doSave("manual").then((ok) => ok && router.push(`/projects/${project.id}`))}>
                      Done <ArrowRight />
                    </Button>
                  )
                )}
              </div>
            </Card>
          </div>
        </div>
      </WizardContext.Provider>
    </FormProvider>
  );
}
