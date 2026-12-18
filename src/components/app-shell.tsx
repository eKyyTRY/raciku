"use client";

import { ConfirmationProvider } from "@/components/confirmation-modal";

import { useContext, useEffect, useState, type ReactNode } from "react";
import { AppTour } from "@/components/app-tour";
import { MobileNav } from "@/components/mobile-nav";
import { usePathname } from "next/navigation";
import { PageSkeleton } from "./loading/page-skeleton";
import { Destination, PendingPage } from "@/components/nav-progress";
import { OfflineBanner } from "@/components/offline-banner";
import { PwaRegister } from "@/components/pwa-register";
import { RoleGuard } from "@/components/role-guard";
import { Sidebar } from "@/components/sidebar";
import { Topbar } from "@/components/topbar";
import type { SessionUser } from "@/lib/session";
import { DataProvider, useData } from "@/lib/store";

export function AppShell({
  user,
  children,
}: {
  user: SessionUser;
  children: ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    function openTourSidebar() {
      setSidebarOpen(true);
    }
    window.addEventListener("racik:open-tour-sidebar", openTourSidebar);
    return () => window.removeEventListener("racik:open-tour-sidebar", openTourSidebar);
  }, []);

  return (
    <ConfirmationProvider>
      <DataProvider user={user}>
        <PwaRegister />
        <div className="min-h-screen overflow-x-clip">
          <div className="flex min-h-screen w-full">
            <Sidebar
              open={sidebarOpen}
              onClose={() => setSidebarOpen(false)}
              user={user}
            />

            <main className="min-w-0 flex-1 print:p-0">
              <div
                data-app-topbar
                className="sticky top-0 z-30 border-b border-line/60 bg-[#fdfaf8]/95 px-4 py-2.5 backdrop-blur-md sm:px-6 lg:px-8 lg:py-3 print:hidden"
              >
                <Topbar
                  user={user}
                  menuOpen={sidebarOpen}
                  onMenu={() => setSidebarOpen(true)}
                />
              </div>
              <div className="w-full px-4 pb-24 pt-3 sm:px-6 lg:px-8 lg:pb-8 lg:pt-4 print:p-0">
                <OfflineBanner />
                <WorkspaceContent>
                  <RoleGuard>{children}</RoleGuard>
                </WorkspaceContent>
              </div>
            </main>
          </div>
          <MobileNav />
        </div>
        <AppTour workspaceKey={user.workspaceKey || user.email} />
      </DataProvider>
    </ConfirmationProvider>
  );
}

function WorkspaceContent({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const destination = useContext(Destination);
  const { hydrated, demo } = useData();
  if (!hydrated) return <PageSkeleton path={destination ?? pathname} demo={demo} />;
  return (
    <PendingPage path={destination} demo={demo}>
      {children}
    </PendingPage>
  );
}
