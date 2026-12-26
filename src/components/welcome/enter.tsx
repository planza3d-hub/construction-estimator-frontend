"use client";
import * as React from "react";
import Link from "next/link";
import { tokenStore } from "@/lib/api";
import { inApp } from "./brand";

const never = () => () => {};

/** The way in: people who are already signed in go straight to their work. */
export function Enter({ className }: { className?: string }) {
  const signedIn = React.useSyncExternalStore(never, () => !!tokenStore.get(), () => false);
  return (
    <Link href={inApp(signedIn ? "/dashboard" : "/login")} className={className}>
      {signedIn ? "Dashboard" : "Sign in"}
    </Link>
  );
}
