import { Suspense } from "react";
import ClientPage from "./_client";

export const instant = false;

// The report reads ?print / options from the URL (useSearchParams), which needs a
// Suspense boundary so the production build can render the shell ahead of the browser.
export default function Page() {
  return (
    <Suspense fallback={null}>
      <ClientPage />
    </Suspense>
  );
}
