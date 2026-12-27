"use client";
import { useSearchParams } from "next/navigation";
import { StudioEditor } from "./editor";
import { StudioHome } from "./home";

export function CreatePage() {
  const id = useSearchParams().get("design");
  return id ? <StudioEditor key={id} id={id} /> : <StudioHome />;
}
