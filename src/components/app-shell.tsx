"use client";

import { useState, type ReactNode } from "react";
import { AppTour } from "@/components/app-tour";
import { MobileNav } from "@/components/mobile-nav";
import { NavProgress } from "@/components/nav-progress";
import { OfflineBanner } from "@/components/offline-banner";
import { PwaRegister } from "@/components/pwa-register";
import { RoleGuard } from "@/components/role-guard";
import { Sidebar } from "@/components/sidebar";
import { Topbar } from "@/components/topbar";
import type { SessionUser } from "@/lib/session";
import { DataProvider } from "@/lib/store";

export function AppShell({
  user,
  children,
}: {
  user: SessionUser;
  children: ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <DataProvider user={user}>
      <NavProgress />
      <PwaRegister />
      <div className="min-h-screen overflow-x-clip">
        <div className="mx-auto flex min-h-screen w-full max-w-[1560px]">
          <Sidebar
            open={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
            user={user}
          />

          <main className="min-w-0 flex-1 px-4 pb-24 pt-4 sm:px-6 lg:px-8 lg:pb-8 lg:pt-6 print:p-0">
            <Topbar
              user={user}
              menuOpen={sidebarOpen}
              onMenu={() => setSidebarOpen(true)}
            />
            <OfflineBanner />
            <RoleGuard>{children}</RoleGuard>
          </main>
        </div>
        <MobileNav />
      </div>
      <AppTour workspaceKey={user.workspaceKey || user.email} />
    </DataProvider>
  );
}
