"use client";
import { useParams } from "next/navigation";
import { PageContainer } from "@/components/layout/page";
import { EstimateWorkspace } from "@/components/estimate/estimate-workspace";

export default function EstimatePage() {
  const { id } = useParams<{ id: string }>();
  return (
    <PageContainer>
      <EstimateWorkspace projectId={id} />
    </PageContainer>
  );
}
