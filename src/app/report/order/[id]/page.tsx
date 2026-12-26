import { Suspense } from "react";
import { OrderPaper } from "@/components/works/paper";

export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={null}>
      <OrderPaper />
    </Suspense>
  );
}
