"use client";
import { useParams } from "next/navigation";
import { PageContainer } from "@/components/layout/page";
import { PlansList } from "@/components/plans/plans-list";

export default function PlansTabPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <PageContainer className="pt-2 lg:pt-4">
      <PlansList projectId={id} />
    </PageContainer>
  );
}
