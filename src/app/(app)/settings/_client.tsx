"use client";
import * as React from "react";
import Image from "next/image";
import { useTheme } from "next-themes";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Laptop, Moon, Server, Sun, XCircle } from "lucide-react";
import { API_URL, api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { APP_NAME, humanize } from "@/lib/utils";
import { PageContainer } from "@/components/layout/page";
import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar } from "@/components/layout/user-menu";
import { PasswordCard } from "@/components/settings/password-card";
import { UsersCard } from "@/components/settings/users-card";
import { cn } from "@/lib/utils";

function subscribe() {
  return () => {};
}

export default function SettingsPage() {
  const { user, setUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const mounted = React.useSyncExternalStore(subscribe, () => true, () => false);
  const me = useQuery({ queryKey: ["auth", "me"], queryFn: api.auth.me });
  const health = useQuery({ queryKey: ["health"], queryFn: api.health, retry: false });
  const profile = me.data ?? user;

  React.useEffect(() => {
    if (me.data && (me.data.name !== user?.name || me.data.role !== user?.role)) setUser(me.data);
  }, [me.data, user, setUser]);

  return (
    <PageContainer className="max-w-5xl">
      <PageHeader title="Settings" description="Your profile, appearance and workspace members." />

      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>Managed by your administrator.</CardDescription>
        </CardHeader>
        <CardContent>
          {profile ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <Avatar name={profile.name} className="size-14 text-base" />
              <div className="grid flex-1 gap-4 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-muted-foreground">Name</p>
                  <p className="font-medium">{profile.name}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Email</p>
                  <p className="truncate font-medium">{profile.email}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Role</p>
                  <Badge variant="primary">{humanize(profile.role)}</Badge>
                  <p className="mt-1 text-[11px] text-muted-foreground">Member since {formatDate(profile.created_at)}</p>
                </div>
              </div>
            </div>
          ) : (
            <Skeleton className="h-14 w-full" />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>Choose how {APP_NAME} looks on this device.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid max-w-2xl grid-cols-3 gap-2 sm:gap-4" role="radiogroup" aria-label="Theme">
            {[
              { value: "light", label: "Light", icon: Sun },
              { value: "dark", label: "Dark", icon: Moon },
              { value: "system", label: "System", icon: Laptop },
            ].map((t) => {
              const active = mounted && theme === t.value;
              return (
                <label
                  key={t.value}
                  className={cn(
                    "flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-xl border text-sm font-medium transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-ring",
                    active ? "border-primary bg-primary-soft text-primary-soft-foreground ring-1 ring-primary" : "hover:bg-accent",
                  )}
                >
                  <input className="sr-only" type="radio" name="theme" value={t.value} checked={active} onChange={() => setTheme(t.value)} />
                  <span aria-hidden className="relative block aspect-[2/1] overflow-hidden border-b">
                    {t.value !== "dark" && <Image src="/brand/hero/courtyard-day.png" fill sizes="(max-width: 720px) 28vw, 218px" alt="" className="bg-[#f4ece2] object-contain p-1" />}
                    {t.value !== "light" && <Image src="/brand/hero/courtyard-night.png" fill sizes="(max-width: 720px) 28vw, 218px" alt="" className="bg-[#121a23] object-contain p-1" style={t.value === "system" ? { clipPath: "inset(0 0 0 50%)" } : undefined} />}
                  </span>
                  <span className="flex min-h-11 items-center justify-center gap-2 text-xs sm:text-sm"><t.icon className="hidden size-4 min-[400px]:block" /> {t.label}</span>
                </label>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Server className="size-4 text-primary" /> API connection
            </CardTitle>
            <CardDescription className="font-mono text-xs wrap-anywhere">{API_URL}</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => health.refetch()} loading={health.isFetching}>
            Check
          </Button>
        </CardHeader>
        <CardContent>
          {health.isPending ? (
            <Skeleton className="h-5 w-48" />
          ) : health.isError ? (
            <p className="flex items-center gap-2 text-sm text-danger">
              <XCircle className="size-4" /> Unreachable
            </p>
          ) : health.data.status === "degraded" ? (
            <p className="flex items-center gap-2 text-sm text-danger">
              <XCircle className="size-4" /> Not responding:{" "}
              {Object.entries(health.data.services ?? {})
                .filter(([, up]) => !up)
                .map(([name]) => name)
                .join(", ")}
            </p>
          ) : (
            <p className="flex items-center gap-2 text-sm">
              <CheckCircle2 className="size-4 text-success" /> Connected · version{" "}
              <span className="font-mono">{health.data.version}</span>
            </p>
          )}
        </CardContent>
      </Card>

      <PasswordCard />

      {profile?.role === "admin" && <UsersCard />}
    </PageContainer>
  );
}
