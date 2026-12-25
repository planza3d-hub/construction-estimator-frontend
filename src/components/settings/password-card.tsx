"use client";
import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

const EMPTY = { current: "", next: "", again: "" };

/** Same rule the server applies. */
export function passwordProblem(p: string): string | undefined {
  if (p.length < 8) return "At least 8 characters";
  if (!/[0-9]/.test(p) || !/\p{L}/u.test(p)) return "Use letters and at least one number";
  return undefined;
}

export function PasswordCard() {
  const [v, setV] = React.useState(EMPTY);
  const problem = v.next ? passwordProblem(v.next) : undefined;
  const mismatch = v.again && v.again !== v.next ? "The two passwords don't match" : undefined;
  const change = useMutation({
    mutationFn: () => api.auth.changePassword({ current: v.current, new: v.next }),
    onSuccess: () => {
      setV(EMPTY);
      toast.success("Password changed");
    },
    onError: (e) => toast.error("Couldn't change the password", { description: errorMessage(e) }),
  });
  const ready = !!v.current && !!v.next && v.again === v.next && !problem;
  const input = (key: keyof typeof EMPTY, autoComplete: string) => (
    <Input id={`pw-${key}`} type="password" autoComplete={autoComplete} value={v[key]} onChange={(e) => setV((s) => ({ ...s, [key]: e.target.value }))} />
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>Password</CardTitle>
        <CardDescription>Change the password you sign in with.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (ready) change.mutate();
          }}
        >
          <Field label="Current password" htmlFor="pw-current">
            {input("current", "current-password")}
          </Field>
          <Field label="New password" htmlFor="pw-next" error={problem}>
            {input("next", "new-password")}
          </Field>
          <Field label="New password again" htmlFor="pw-again" error={mismatch}>
            {input("again", "new-password")}
          </Field>
          <div className="sm:col-span-3">
            <Button type="submit" disabled={!ready} loading={change.isPending}>
              Change password
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
