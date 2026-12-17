import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import "./kpi-card.css";

export type KpiItem = {
  label: string;
  value: ReactNode;
  note?: string;
  icon?: LucideIcon;
  href?: string;
  delta?: number | null;
  deltaSuffix?: string;
  warning?: boolean;
};

function KpiCard({
  label, value, note, icon: Icon, href, delta, deltaSuffix = "%",
  warning,
}: KpiItem) {
  const longValue = typeof value === "string" && value.length > 11;
  const content = (
    <>
      {Icon && (
        <span className="kpi-icon" aria-hidden>
          <Icon size={18} strokeWidth={2} />
        </span>
      )}
      {href && <ArrowUpRight className="kpi-arrow" size={16} aria-hidden />}
      <div className="kpi-body">
        <p className="kpi-label">{label}</p>
        <div className={cn("kpi-value tabular", longValue && "kpi-value-long")}>{value}</div>
        {(note || delta != null) && (
          <div className="kpi-detail">
            {delta != null && (
              <span className="inline-flex items-center gap-1 font-bold tabular text-ink">
                {delta !== 0 && (delta > 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />)}
                <span className="sr-only">{delta > 0 ? "Naik " : delta < 0 ? "Turun " : ""}</span>
                {Math.abs(delta).toFixed(1).replace(".", ",")}{deltaSuffix}
              </span>
            )}
            {note && <span className={warning ? "font-bold text-ink" : undefined}>{note}</span>}
          </div>
        )}
      </div>
    </>
  );

  return href
    ? <Link href={href} className="kpi-tile">{content}</Link>
    : <div className="kpi-tile">{content}</div>;
}

export function KpiGrid({ items, tourId, compact = false }: {
  items: KpiItem[];
  tourId?: string;
  compact?: boolean;
}) {
  return (
    <div className="kpi-group" data-tour={tourId}>
      <div className={cn("kpi-grid", compact && "kpi-compact")} data-count={items.length}>
        {items.map((item) => <KpiCard key={item.label} {...item} />)}
      </div>
    </div>
  );
}
