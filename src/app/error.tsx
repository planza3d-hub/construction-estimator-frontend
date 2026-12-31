"use client";
import { useEffect } from "react";
import { trail } from "@/lib/help/trail";
import Link from "next/link";
import { Lost, lostMain, lostOther } from "@/components/common/lost";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
    trail(error instanceof Error ? `${error.name}: ${error.message}` : String(error));
  }, [error]);
  return (
    <Lost title="This page didn’t load." text="Something went wrong on this screen. Try again; if it keeps happening, go back to the dashboard.">
      <button type="button" onClick={() => retry()} className={lostMain}>
        Try again
      </button>
      {/* A full load, so a broken screen cannot carry over. */}
      <a href="/dashboard" className={lostOther}>
        Go to the dashboard
      </a>
      <Link href="/support?from=error" className={lostOther}>
        Report it
      </Link>
    </Lost>
  );
}
