import type { Metadata } from "next";
import Link from "next/link";
import { Lost, lostMain, lostOther } from "@/components/common/lost";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <Lost title="This stair leads nowhere." text="There is no page at this address. The link may be old, or a letter may be missing.">
      <Link href="/dashboard" className={lostMain}>
        Open the dashboard
      </Link>
      <Link href="/" className={lostOther}>
        Go to the front page
      </Link>
    </Lost>
  );
}
