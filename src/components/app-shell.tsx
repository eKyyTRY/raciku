"use client";

import { useState, type ReactNode } from "react";
import { Sidebar } from "@/components/sidebar";
import { Topbar } from "@/components/topbar";
import { OfflineBanner } from "@/components/offline-banner";
import { PwaRegister } from "@/components/pwa-register";
import { DataProvider } from "@/lib/store";
import type { SessionUser } from "@/lib/session";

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
      <PwaRegister />
      <div className="min-h-screen">
        <div className="mx-auto flex min-h-screen w-full max-w-[1560px]">
          <Sidebar
            open={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
            user={user}
          />

          <main className="min-w-0 flex-1 px-4 pb-8 pt-4 sm:px-6 lg:px-8 lg:pt-6 print:p-0">
            <Topbar user={user} onMenu={() => setSidebarOpen(true)} />
            <OfflineBanner />
            {children}
          </main>
        </div>
      </div>
    </DataProvider>
  );
}
