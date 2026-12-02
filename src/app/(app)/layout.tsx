export const instant = false;

import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getSession } from "@/lib/session";

async function AuthenticatedShell({ children }: { children: ReactNode }) {
  const user = await getSession();
  if (!user) redirect("/login");

  return <AppShell user={user}>{children}</AppShell>;
}

function ShellSkeleton() {
  return (
    <div className="min-h-screen p-4 sm:p-6">
      <div className="mx-auto flex max-w-[1560px] gap-6">
        <div className="hidden h-[calc(100vh-48px)] w-[236px] animate-pulse rounded-3xl bg-white/60 lg:block" />
        <div className="flex-1 space-y-4">
          <div className="h-11 w-full animate-pulse rounded-full bg-white/70" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={index}
                className="h-28 animate-pulse rounded-2xl bg-white/70"
              />
            ))}
          </div>
          <div className="h-[320px] animate-pulse rounded-3xl bg-white/60" />
        </div>
      </div>
    </div>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
