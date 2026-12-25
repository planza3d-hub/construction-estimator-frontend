"use client";
import * as React from "react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import type { Project } from "@/lib/types";
import { useUpdateProject } from "@/hooks/queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function RenameProjectDialog({
  project,
  open,
  onOpenChange,
}: {
  project: Project;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open && <RenameForm project={project} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function RenameForm({ project, onDone }: { project: Project; onDone: () => void }) {
  const [name, setName] = React.useState(project.name);
  const [client, setClient] = React.useState(project.client_name ?? "");
  const update = useUpdateProject(project.id);
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        update.mutate(
          { name: name.trim(), client_name: client.trim() },
          {
            onSuccess: () => {
              toast.success("Project updated");
              onDone();
            },
            onError: (err) => toast.error("Couldn't update project", { description: errorMessage(err) }),
          },
        );
      }}
    >
      <DialogHeader>
        <DialogTitle>Edit project details</DialogTitle>
        <DialogDescription>Name and client appear on exports and reports.</DialogDescription>
      </DialogHeader>
      <Field label="Project name" htmlFor="rn-name" error={!name.trim() ? "Name is required" : null}>
        <Input id="rn-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </Field>
      <Field label="Client name" htmlFor="rn-client" optional>
        <Input id="rn-client" value={client} onChange={(e) => setClient(e.target.value)} />
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={update.isPending} disabled={!name.trim()}>
          Save changes
        </Button>
      </DialogFooter>
    </form>
  );
}
