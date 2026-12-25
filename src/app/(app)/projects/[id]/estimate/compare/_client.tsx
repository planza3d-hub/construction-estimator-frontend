"use client";
import { useParams } from "next/navigation";
import { PageContainer } from "@/components/layout/page";
import { CompareView } from "@/components/estimate/compare-view";

export default function ComparePage() {
  const { id } = useParams<{ id: string }>();
  return (
    <PageContainer>
      <CompareView projectId={id} />
    </PageContainer>
  );
}
