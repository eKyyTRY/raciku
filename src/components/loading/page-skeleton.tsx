"use client";

import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { Block, LoadingRegion, Rows } from "./parts";
import { publicPages } from "./public";
import { workspaceKey, workspacePages } from "./workspace";

export function PageSkeleton({
  path,
  shell = false,
  demo = false,
}: {
  path: string;
  shell?: boolean;
  demo?: boolean;
}) {
  const key = workspaceKey(path);
  if (!key) {
    const Page = Object.hasOwn(publicPages, path) ? publicPages[path as keyof typeof publicPages] : null;
    return Page ? (
      <LoadingRegion label={path}>
        <Page />
      </LoadingRegion>
    ) : null;
  }
  const Page = workspacePages[key];
  const content = <Page demo={demo} />;
  return (
    <LoadingRegion label={path}>
      {shell ? (
        <div className="flex min-h-screen">
          <div className="hidden w-64 shrink-0 border-r border-line bg-white/50 px-4 py-5 lg:block">
            <Block size="mb-6 h-10 w-36" />
            <Rows icon count={10} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-2.5 sm:px-6 lg:px-8 lg:py-3">
              <Block size="h-11 min-w-0 max-w-sm flex-1 rounded-full" />
              <Block size="h-11 w-20 rounded-full sm:w-40" />
            </div>
            <div className="px-4 pb-24 pt-3 sm:px-6 lg:px-8 lg:pt-4">{content}</div>
          </div>
          <div className="fixed inset-x-0 bottom-0 flex justify-around border-t border-line bg-white p-3 lg:hidden">
            {[1, 2, 3, 4, 5].map((i) => (
              <Block key={i} size="size-9" />
            ))}
          </div>
        </div>
      ) : (
        content
      )}
    </LoadingRegion>
  );
}

function CurrentPage({ shell }: { shell: boolean }) {
  return <PageSkeleton path={usePathname()} shell={shell} />;
}

// Only the modifier editor has a dynamic path that may suspend usePathname.
export function RouteLoading({ shell = false }: { shell?: boolean }) {
  return (
    <Suspense fallback={<PageSkeleton path="/menu/modifier/tambah" shell={shell} />}>
      <CurrentPage shell={shell} />
    </Suspense>
  );
}

export function FullPageLoading() {
  return <RouteLoading shell />;
}
