"use client";

import Link from "next/link";
import { CircleHelp, ClipboardList, Headphones, LifeBuoy } from "lucide-react";
import { Bell } from "@/components/brand/icons";
import { useBadge } from "@/hooks/help";
import { useHelp } from "@/components/help/provider";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export function Notifications() {
  const { data, isError } = useBadge();
  const { ask } = useHelp();
  const count = (data?.mine ?? 0) + (data?.desk ?? 0);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="header-tool relative" aria-label={count ? `Notifications, ${count} unread` : "Notifications"}>
          <Bell aria-hidden strokeWidth={1.8} />
          {!!count && <span className="absolute top-1 right-1 size-2.5 rounded-full border border-background bg-danger" />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 p-2">
        <DropdownMenuLabel className="text-base font-bold text-foreground">Notifications</DropdownMenuLabel>
        {isError ? <p className="px-2 pb-2 text-sm text-muted-foreground">Support updates unavailable.</p> :
          data && !count && <p className="px-2 pb-2 text-sm text-muted-foreground">No new support messages</p>}
        {!!data?.mine && <DropdownMenuItem asChild><Link href="/help"><CircleHelp /> Support replies ({data.mine})</Link></DropdownMenuItem>}
        {!!data?.desk && <DropdownMenuItem asChild><Link href="/help/desk"><Headphones /> Help requests ({data.desk})</Link></DropdownMenuItem>}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild><Link href="/dashboard#waiting"><ClipboardList /> Needs attention</Link></DropdownMenuItem>
        <DropdownMenuItem onSelect={() => ask()}><LifeBuoy /> Get help or report a problem</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
