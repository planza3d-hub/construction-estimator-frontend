"use client";
import { Suspense } from "react";
import { useParams } from "next/navigation";
import { PermitWorkspace } from "@/components/permit/workspace";

export default function ApprovalPage() {
  const { id } = useParams<{ id: string }>();
  return <Suspense><PermitWorkspace id={id} /></Suspense>;
}
