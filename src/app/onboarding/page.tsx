import { PageSkeleton } from "@/components/loading/page-skeleton";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { OnboardingFlow } from "@/components/onboarding-flow";
import { defaultLandingRoute } from "@/lib/security/rbac";
import { getSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Setup konteks usaha",
};

async function OnboardingEntry() {
  const session = await getSession();
  if (!session) redirect("/register");
  if (session.role !== "owner") {
    redirect(defaultLandingRoute(session.role, session.permissions));
  }

  return (
    <OnboardingFlow
      user={{
        name: session.name,
        business: session.business,
        email: session.email,
        workspaceKey: session.workspaceKey || session.email,
      }}
    />
  );
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<PageSkeleton path="/onboarding" />}>
      <OnboardingEntry />
    </Suspense>
  );
}
