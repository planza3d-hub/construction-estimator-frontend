"use client";
import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { api, setUnauthorizedHandler, tokenStore } from "./api";
import type { User, UserRole } from "./types";

interface AuthState {
  user: User | null;
  /** True once localStorage has been read on the client. */
  ready: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => void;
  setUser: (u: User) => void;
}

const AuthContext = React.createContext<AuthState | null>(null);

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const router = useRouter();
  // Read the persisted user without effects; server snapshot is "not ready".
  const ready = React.useSyncExternalStore(subscribe, () => true, () => false);
  const storedRaw = React.useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem("ce.user"),
    () => null,
  );
  const [override, setOverride] = React.useState<User | null | undefined>(undefined);
  const stored = React.useMemo(() => {
    if (!storedRaw || !tokenStore.get()) return null;
    try {
      return JSON.parse(storedRaw) as User;
    } catch {
      return null;
    }
  }, [storedRaw]);
  const user = override === undefined ? stored : override;

  const login = React.useCallback(async (email: string, password: string) => {
    const res = await api.auth.login({ email, password });
    tokenStore.set(res.token, res.user);
    setOverride(res.user);
    return res.user;
  }, []);

  const logout = React.useCallback(() => {
    tokenStore.clear();
    setOverride(null);
    qc.clear();
    router.replace("/login");
  }, [qc, router]);

  React.useEffect(() => {
    setUnauthorizedHandler((url) => {
      setOverride(null);
      qc.clear();
      router.replace(url);
    });
    return () => setUnauthorizedHandler(null);
  }, [qc, router]);

  const setUser = React.useCallback((u: User) => {
    const t = tokenStore.get();
    if (t) tokenStore.set(t, u);
    setOverride(u);
  }, []);

  const value = React.useMemo(() => ({ user, ready, login, logout, setUser }), [user, ready, login, logout, setUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

/** What each role may do. The server decides (crates/auth-token); this only hides what would be refused. */
export type Do = "projects" | "rates" | "see_cost" | "marketing" | "see_marketing" | "site" | "orders" | "pay_bills" | "payments" | "changes" | "customer" | "documents";
const EVERYTHING: Do[] = ["projects", "rates", "see_cost", "marketing", "see_marketing", "site", "orders", "pay_bills", "payments", "changes", "customer", "documents"];
const MAY: Record<UserRole, Do[]> = {
  admin: EVERYTHING,
  estimator: EVERYTHING.filter((d) => d !== "pay_bills"),
  site_engineer: ["site", "documents"],
  purchase: ["rates", "see_cost", "orders", "documents"],
  accounts: ["see_cost", "pay_bills", "payments", "documents"],
  sales: ["see_cost", "marketing", "see_marketing", "changes", "customer", "documents"],
  viewer: ["see_cost", "see_marketing"],
};

export function may(user: User | null, what: Do): boolean {
  return !!user && !!MAY[user.role]?.includes(what);
}

export function canEdit(user: User | null): boolean {
  return may(user, "projects");
}
