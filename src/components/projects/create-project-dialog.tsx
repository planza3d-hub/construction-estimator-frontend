"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowRight } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "@/lib/api";
import { qk } from "@/lib/query-keys";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const schema = z.object({
  name: z.string().trim().min(2, "Give the project a name (at least 2 characters)").max(120),
  client_name: z.string().trim().max(120).optional(),
});
type Values = z.infer<typeof schema>;

export function CreateProjectDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>{open && <CreateForm onCancel={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}

function CreateForm({ onCancel }: { onCancel: () => void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: "", client_name: "" } });
  const create = useMutation({
    mutationFn: (v: Values) => api.projects.create({ name: v.name, client_name: v.client_name || undefined }),
    onSuccess: (p) => {
      qc.setQueryData(qk.projects.detail(p.id), p);
      qc.invalidateQueries({ queryKey: qk.projects.list() });
      toast.success("Project created", { description: "Let's capture the requirements." });
      router.push(`/projects/${p.id}/requirements`);
    },
    onError: (e) => toast.error("Couldn't create project", { description: errorMessage(e) }),
  });

  return (
    <form className="grid gap-5" onSubmit={form.handleSubmit((v) => create.mutate(v))} noValidate>
      <DialogHeader>
        <DialogTitle>New project</DialogTitle>
        <DialogDescription>
          Start with a name. You&apos;ll set location, building type and specifications in the next step.
        </DialogDescription>
      </DialogHeader>
      <Field label="Project name" htmlFor="np-name" error={form.formState.errors.name?.message}>
        <Input
          id="np-name"
          placeholder="e.g. Riverside Residency – Tower B"
          autoFocus
          aria-invalid={!!form.formState.errors.name}
          {...form.register("name")}
        />
      </Field>
      <Field label="Client name" htmlFor="np-client" optional error={form.formState.errors.client_name?.message}>
        <Input id="np-client" placeholder="e.g. Sunrise Developers" {...form.register("client_name")} />
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={create.isPending}>
          Continue to requirements {!create.isPending && <ArrowRight />}
        </Button>
      </DialogFooter>
    </form>
  );
}
