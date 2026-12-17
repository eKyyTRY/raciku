export const instant = false;

import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { FullPageLoading } from "@/components/loading/page-skeleton";
import { AppShell } from "@/components/app-shell";
import { getSession } from "@/lib/session";

async function AuthenticatedShell({ children }: { children: ReactNode }) {
  const user = await getSession();
  if (!user) redirect("/login");

  return <AppShell user={user}>{children}</AppShell>;
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<FullPageLoading />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
