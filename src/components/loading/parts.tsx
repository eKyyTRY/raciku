import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import "../kpi-card.css";

export function LoadingRegion({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" data-skeleton={label}>
      <span className="sr-only">Memuat {label.startsWith("/") ? "halaman" : label}…</span>
      <div aria-busy="true" aria-hidden="true" className="pointer-events-none min-w-0 motion-safe:animate-pulse">
        {children}
      </div>
    </div>
  );
}

export function Block({ size = "h-3 w-full" }: { size?: string }) {
  return (
    <div
      className={cn(
        "max-w-full shrink-0 bg-[#ede3dc]",
        !size.includes("rounded-") && "rounded-lg",
        size,
      )}
    />
  );
}

export function Repeat({ count, children }: { count: number; children: ReactNode }) {
  return Array.from({ length: count }, (_, index) => <Fragment key={index}>{children}</Fragment>);
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("card min-w-0 space-y-4 p-4 sm:p-5", className)}>{children}</div>;
}

export function Pills({ count = 3, wide = false }: { count?: number; wide?: boolean }) {
  return (
    <div className="flex min-w-0 flex-wrap gap-2">
      <Repeat count={count}>
        <Block size={wide ? "h-11 w-28 rounded-full" : "h-10 w-20 rounded-full"} />
      </Repeat>
    </div>
  );
}

export function Fields({ count, columns = false }: { count: number; columns?: boolean }) {
  return (
    <div className={cn("grid gap-4", columns && "sm:grid-cols-2")}>
      <Repeat count={count}>
        <div className="min-w-0 space-y-2">
          <Block size="h-3 w-24" />
          <Block size="h-11 rounded-xl" />
        </div>
      </Repeat>
    </div>
  );
}

export function Rows({ count = 5, icon = false }: { count?: number; icon?: boolean }) {
  return (
    <div className="divide-y divide-line/70">
      <Repeat count={count}>
        <div className="flex min-h-14 items-center gap-3 py-2.5">
          {icon && <Block size="size-10 rounded-xl" />}
          <div className="min-w-0 flex-1 space-y-2">
            <Block size="h-3 w-3/5" />
            <Block size="h-2.5 w-2/5" />
          </div>
          <Block size={icon ? "size-4" : "h-3 w-1/5"} />
        </div>
      </Repeat>
    </div>
  );
}

export function Heading({
  children,
  actions = 1,
  eyebrow = false,
  dashboard = false,
}: {
  children?: ReactNode;
  actions?: number;
  eyebrow?: boolean;
  dashboard?: boolean;
}) {
  return (
    <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
      <div className="w-full max-w-sm space-y-2">
        {eyebrow && <Block size="h-3 w-52" />}
        <Block size={dashboard ? "h-8 w-44" : "h-9 w-56"} />
        <Block size={dashboard ? "h-3 w-60" : "h-3 w-full"} />
      </div>
      {children ?? <Pills count={actions} wide />}
    </div>
  );
}

export function Metrics({ count, compact = false }: { count: number; compact?: boolean }) {
  return (
    <div className="kpi-group">
      <div className={cn("kpi-grid", compact && "kpi-compact")} data-count={count}>
        <Repeat count={count}>
          <div className="kpi-tile">
            {!compact && <Block size="size-[34px] rounded-xl" />}
            <div className="kpi-body space-y-2">
              <Block size="h-3 w-2/3" />
              <Block size={compact ? "h-5 w-3/4" : "h-6 w-3/4"} />
              {!compact && <Block size="h-3 w-4/5" />}
            </div>
          </div>
        </Repeat>
      </div>
    </div>
  );
}

export function Chart() {
  return (
    <Panel>
      <Block size="h-5 w-40" />
      <div className="flex h-52 items-end justify-between gap-2 border-b border-line pt-4">
        {["h-1/3", "h-2/3", "h-1/2", "h-3/4", "h-2/5", "h-4/5", "h-1/2"].map((height, i) => (
          <Block key={i} size={height + " w-[11%] rounded-b-none"} />
        ))}
      </div>
      <Block size="h-3 w-4/5" />
    </Panel>
  );
}

export function AccountListLoading() {
  return (
    <LoadingRegion label="daftar akun">
      <div className="mt-4 space-y-3.5">
        <Repeat count={3}>
          <div className="rounded-2xl border border-line px-4 pb-4">
            <Rows count={1} icon />
            <Block size="mt-1 h-3 w-3/4" />
          </div>
        </Repeat>
      </div>
    </LoadingRegion>
  );
}
