import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { OnboardingFlow } from "@/components/onboarding-flow";
import { getSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Setup usaha",
};

async function OnboardingEntry() {
  const session = await getSession();
  if (!session) redirect("/register");

  return (
    <OnboardingFlow
      user={{
        name: session.name,
        business: session.business,
        email: session.email,
      }}
    />
  );
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#fdfaf8]" />}>
      <OnboardingEntry />
    </Suspense>
  );
}
