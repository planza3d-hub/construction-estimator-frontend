import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/login-form";
import { BlueprintPanel } from "@/components/auth/blueprint-panel";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Suspense fallback={null}>
          <LoginForm />
        </Suspense>
      </div>
      <BlueprintPanel />
    </div>
  );
}
