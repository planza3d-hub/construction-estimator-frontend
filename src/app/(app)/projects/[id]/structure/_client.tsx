"use client";
import { Suspense } from "react";
import { useParams } from "next/navigation";
import { StructureWorkspace } from "@/components/structure/workspace";

export default function StructurePage() {
  const { id } = useParams<{ id: string }>();
  return <Suspense><StructureWorkspace id={id} /></Suspense>;
}
