"use client";

import { createContext, Suspense, useLayoutEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { publicPages } from "./loading/public";
import { PageSkeleton } from "./loading/page-skeleton";
import { workspaceKey } from "./loading/workspace";

type Pending = { path: string; insideWorkspace: boolean };
export const Destination = createContext<string | null>(null);

// Covers the wait before the destination's native loading boundary arrives.
// Query and hash changes keep the current page and its form state visible.
function TransitionListener({ update }: { update: (pending: Pending | null) => void }) {
  const pathname = usePathname();
  useLayoutEffect(() => {
    let show: number | undefined;
    let expire: number | undefined;
    function clear() {
      window.clearTimeout(show);
      window.clearTimeout(expire);
      update(null);
    }
    function start(event: Event) {
      clear();
      const path = (event as CustomEvent<string>).detail;
      if (path === pathname || (!workspaceKey(path) && !Object.hasOwn(publicPages, path))) return;
      const insideWorkspace = Boolean(workspaceKey(pathname) && workspaceKey(path));
      // Skip cached navigations without delaying the actual route.
      show = window.setTimeout(() => update({ path, insideWorkspace }), 100);
      expire = window.setTimeout(clear, 15000);
    }
    window.addEventListener("racik:navigate", start);
    return () => {
      window.removeEventListener("racik:navigate", start);
      clear();
    };
  }, [pathname, update]);
  return null;
}

export function PendingPage({
  path,
  children,
  shell = false,
  demo = false,
}: {
  path: string | null;
  children: ReactNode;
  shell?: boolean;
  demo?: boolean;
}) {
  // Keep Next's router mounted so a cancelled navigation preserves the prior screen.
  return (
    <>
      {path && <PageSkeleton path={path} shell={shell} demo={demo} />}
      <div className={path ? "hidden" : "contents"}>{children}</div>
    </>
  );
}

export function NavProgress({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  return (
    <>
      <Suspense fallback={null}>
        <TransitionListener update={setPending} />
      </Suspense>
      <Destination.Provider value={pending?.insideWorkspace ? pending.path : null}>
        <PendingPage path={pending && !pending.insideWorkspace ? pending.path : null} shell>
          {children}
        </PendingPage>
      </Destination.Provider>
    </>
  );
}
