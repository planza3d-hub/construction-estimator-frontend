"use client";
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { UserPlus, Users } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { qk } from "@/lib/query-keys";
import { formatDate } from "@/lib/format";
import type { UpdateUserRequest, User } from "@/lib/types";
import { useAuth } from "@/lib/auth";
import { humanize } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { TableSkeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Table, TableContainer, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Avatar } from "@/components/layout/user-menu";
import { passwordProblem } from "./password-card";

const ROLES = [
  { value: "admin", label: "Admin", does: "Everything, also people and connections" },
  { value: "estimator", label: "Estimator", does: "Plans, designs, estimates and all work on the site; cannot approve or pay contractors' bills" },
  { value: "site_engineer", label: "Site engineer", does: "Progress, photos, measured work and quality; sees no prices" },
  { value: "purchase", label: "Purchase", does: "Rates, contractors and work orders" },
  { value: "accounts", label: "Accounts", does: "Customer payments; approves and pays contractors' bills" },
  { value: "sales", label: "Sales", does: "Leads and marketing, extra work and the customer page" },
  { value: "viewer", label: "Viewer", does: "Looks at everything, changes nothing" },
];

const schema = z.object({
  name: z.string().trim().min(2, "Enter a name"),
  email: z.email("Enter a valid email"),
  password: z
    .string()
    .min(8, "At least 8 characters")
    .regex(/[A-Z]/, "Include an uppercase letter")
    .regex(/[0-9]/, "Include a number"),
  role: z.enum(["admin", "estimator", "site_engineer", "purchase", "accounts", "sales", "viewer"]),
});
type Values = z.infer<typeof schema>;

const roleVariant = { admin: "primary", estimator: "info", site_engineer: "warning", purchase: "success", accounts: "success", sales: "info", viewer: "neutral" } as const;

export function UsersCard() {
  const users = useQuery({ queryKey: qk.users, queryFn: api.users.list });
  const { user: me } = useAuth();
  const [open, setOpen] = React.useState(false);
  const [resetting, setResetting] = React.useState<User | null>(null);
  const [closing, setClosing] = React.useState<User | null>(null);
  const update = useUpdateUser();
  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div className="space-y-1">
          <CardTitle>Team</CardTitle>
          <CardDescription>People who can sign in to this workspace.</CardDescription>
        </div>
        <Button size="sm" onClick={() => setOpen(true)}>
          <UserPlus /> Add user
        </Button>
      </CardHeader>
      <div className="border-t">
        {users.isPending ? (
          <TableSkeleton rows={4} cols={4} />
        ) : users.isError ? (
          <ErrorState compact error={users.error} onRetry={() => users.refetch()} />
        ) : users.data.length === 0 ? (
          <EmptyState compact icon={<Users />} title="No users" />
        ) : (
          <TableContainer>
            <Table>
              <THead>
                <tr>
                  <TH>User</TH>
                  <TH>Role</TH>
                  <TH numeric>Added</TH>
                  <TH numeric>Actions</TH>
                </tr>
              </THead>
              <TBody>
                {users.data.map((u) => (
                  <TR key={u.id}>
                    <TD>
                      <div className="flex items-center gap-3">
                        <Avatar name={u.name} />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{u.name}</p>
                          <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                        </div>
                      </div>
                    </TD>
                    <TD>
                      <div className="flex items-center gap-2">
                        <Badge variant={roleVariant[u.role]}>{humanize(u.role)}</Badge>
                        {!u.active && <Badge variant="neutral">Deactivated</Badge>}
                      </div>
                    </TD>
                    <TD numeric className="text-muted-foreground">
                      {formatDate(u.created_at)}
                    </TD>
                    <TD numeric>
                      {u.id !== me?.id && (
                        <div className="flex items-center justify-end gap-2">
                          <div className="w-36">
                            <Select
                              id={`role-${u.id}`}
                              value={u.role}
                              onChange={(v) => v && v !== u.role && update.mutate({ user: u, change: { role: v as User["role"] } })}
                              options={ROLES}
                            />
                          </div>
                          <Button size="sm" variant="outline" onClick={() => setResetting(u)}>
                            Reset password
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => (u.active ? setClosing(u) : update.mutate({ user: u, change: { active: true } }))}>
                            {u.active ? "Deactivate" : "Reactivate"}
                          </Button>
                        </div>
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableContainer>
        )}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>{open && <AddUserForm onDone={() => setOpen(false)} />}</DialogContent>
      </Dialog>
      <Dialog open={!!resetting} onOpenChange={(o) => !o && setResetting(null)}>
        <DialogContent>{resetting && <ResetPasswordForm user={resetting} onDone={() => setResetting(null)} />}</DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!closing}
        onOpenChange={(o) => !o && setClosing(null)}
        title={`Deactivate ${closing?.name ?? "user"}?`}
        description="They are signed out at once and can't sign in again until you reactivate them. Their projects stay."
        confirmLabel="Deactivate"
        destructive
        loading={update.isPending}
        onConfirm={() => closing && update.mutate({ user: closing, change: { active: false } }, { onSettled: () => setClosing(null) })}
      />
    </Card>
  );
}

function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ user, change }: { user: User; change: UpdateUserRequest }) => api.users.update(user.id, change),
    onSuccess: (u) => {
      qc.setQueryData<User[]>(qk.users, (list) => list?.map((x) => (x.id === u.id ? u : x)));
      toast.success(`${u.name} updated`);
    },
    onError: (e) => toast.error("Couldn't update the user", { description: errorMessage(e) }),
  });
}

function ResetPasswordForm({ user, onDone }: { user: User; onDone: () => void }) {
  const [password, setPassword] = React.useState("");
  const update = useUpdateUser();
  const problem = password ? passwordProblem(password) : undefined;
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (password && !problem) update.mutate({ user, change: { password } }, { onSuccess: onDone });
      }}
    >
      <DialogHeader>
        <DialogTitle>Reset password</DialogTitle>
        <DialogDescription>Set a temporary password for {user.name}. They can change it under Settings.</DialogDescription>
      </DialogHeader>
      <Field label="Temporary password" htmlFor="r-pass" error={problem}>
        <Input id="r-pass" type="password" autoComplete="new-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!password || !!problem} loading={update.isPending}>
          Reset password
        </Button>
      </DialogFooter>
    </form>
  );
}

function AddUserForm({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", password: "", role: "estimator" },
  });
  const create = useMutation({
    mutationFn: (v: Values) => api.users.create(v),
    onSuccess: (u) => {
      qc.setQueryData<User[]>(qk.users, (list) => (list ? [...list, u] : [u]));
      toast.success(`${u.name} added`);
      onDone();
    },
    onError: (e) => toast.error("Couldn't add user", { description: errorMessage(e) }),
  });
  const errs = form.formState.errors;
  const role = useWatch({ control: form.control, name: "role" });
  return (
    <form className="grid gap-4" onSubmit={form.handleSubmit((v) => create.mutate(v))} noValidate>
      <DialogHeader>
        <DialogTitle>Add user</DialogTitle>
        <DialogDescription>Share the temporary password securely; they can change it later.</DialogDescription>
      </DialogHeader>
      <Field label="Full name" htmlFor="u-name" error={errs.name?.message}>
        <Input id="u-name" autoFocus aria-invalid={!!errs.name} {...form.register("name")} />
      </Field>
      <Field label="Email" htmlFor="u-email" error={errs.email?.message}>
        <Input id="u-email" type="email" aria-invalid={!!errs.email} {...form.register("email")} />
      </Field>
      <Field label="Temporary password" htmlFor="u-pass" error={errs.password?.message} hint="8+ characters with an uppercase letter and a number">
        <Input id="u-pass" type="password" autoComplete="new-password" aria-invalid={!!errs.password} {...form.register("password")} />
      </Field>
      <Field label="Role" htmlFor="u-role" hint={ROLES.find((r) => r.value === role)?.does}>
        <Controller
          control={form.control}
          name="role"
          render={({ field }) => (
            <Select id="u-role" value={field.value} onChange={(v) => v && field.onChange(v)} options={ROLES} />
          )}
        />
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={create.isPending}>
          Add user
        </Button>
      </DialogFooter>
    </form>
  );
}
