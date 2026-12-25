"use client";
import { useParams } from "next/navigation";
import { DesignStudio } from "@/components/design/design-studio";

export default function DesignStudioPage() {
  const { id } = useParams<{ id: string }>();
  return <DesignStudio projectId={id} />;
}
