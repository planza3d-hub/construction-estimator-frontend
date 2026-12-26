import { Suspense } from "react";
import { HandoverPaper } from "@/components/works/paper";

export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={null}>
      <HandoverPaper />
    </Suspense>
  );
}
