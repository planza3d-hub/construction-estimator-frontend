"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowRight, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { ApiError, errorMessage, tokenStore } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { APP_NAME, COPY_LABEL } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Callout } from "@/components/ui/callout";
import { LogoMark } from "@/components/common/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";

const schema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});
type Values = z.infer<typeof schema>;

function safeNext(next: string | null): string {
  return next && next !== "/" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") ? next : "/dashboard";
}

export function LoginForm() {
  const { login } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [show, setShow] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });

  React.useEffect(() => {
    if (tokenStore.get()) router.replace(next);
  }, [router, next]);

  const onSubmit = async (v: Values) => {
    setError(null);
    try {
      await login(v.email, v.password);
      router.replace(next);
    } catch (e) {
      setError(
        e instanceof ApiError && (e.status === 401 || e.status === 400)
          ? "That email and password combination didn't work."
          : errorMessage(e),
      );
    }
  };

  const errs = form.formState.errors;

  return (
    <>
      <div className="flex items-center justify-between">
        <Link href="/" className="flex min-h-11 items-center gap-2.5 rounded-md">
          <LogoMark />
          <span className="font-display text-lg font-bold tracking-tight [font-stretch:116%]">{APP_NAME}</span>
        </Link>
        <ThemeToggle />
      </div>
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
        {COPY_LABEL && <Callout tone="warning" title={COPY_LABEL} className="mb-6">This is not your real workspace. Your usual sign-in does not work here.</Callout>}
        <h1 className="text-4xl font-semibold tracking-tight">Welcome back</h1>
        <p className="mt-2 text-sm text-muted-foreground">Sign in to your designs and estimates.</p>
        <form className="mt-8 grid gap-5" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          {error && <Callout tone="danger">{error}</Callout>}
          <Field label="Work email" htmlFor="email" error={errs.email?.message}>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="email"
                type="email"
                autoComplete="email"
                autoFocus
                placeholder="you@company.com"
                className="h-11 pl-9"
                aria-invalid={!!errs.email}
                {...form.register("email")}
              />
            </div>
          </Field>
          <Field label="Password" htmlFor="password" error={errs.password?.message}>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="password"
                type={show ? "text" : "password"}
                autoComplete="current-password"
                className="h-11 pl-9 pr-10"
                aria-invalid={!!errs.password}
                {...form.register("password")}
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                aria-label={show ? "Hide password" : "Show password"}
                className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </Field>
          <Button type="submit" size="lg" className="mt-1 h-11" loading={form.formState.isSubmitting}>
            Sign in {!form.formState.isSubmitting && <ArrowRight />}
          </Button>
        </form>
        <p className="mt-8 text-xs text-muted-foreground">
          Access is managed by your administrator. Contact them to get an account or reset your password.{" "}
          <Link href="/support?from=login" className="font-medium text-foreground underline underline-offset-4">Can’t sign in?</Link>
        </p>
      </div>
      <p className="text-xs text-muted-foreground">© {APP_NAME}</p>
    </>
  );
}
