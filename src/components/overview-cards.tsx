"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { ArrowUpRight, Plus } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { resolveSnapshotAnchorDate } from "@/lib/ai/tools";
import {
  daysLeft,
  marginPercent,
  percentDelta,
  stockStatus,
} from "@/lib/calc";
import { historicalMenuEconomics } from "@/lib/engines";
import {
  addJakartaDays,
  cn,
  compactRupiah,
  jakartaDateKey,
  jakartaWeekday,
  rupiah,
} from "@/lib/utils";
import type { Ingredient, MenuItem, SaleRecord, StoreSnapshot } from "@/types/racik";
import { MenuImage } from "@/components/menu-image";

function CardHeader({
  title,
  action,
}: {
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-[15px] font-bold tracking-[-0.015em] text-ink">
        {title}
      </h2>
      {action ?? null}
    </div>
  );
}

function EmptyHint({
  text,
  href,
  cta,
}: {
  text: string;
  href: string;
  cta: string;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-line px-4 py-8 text-center">
      <p className="max-w-[220px] text-[11px] leading-relaxed text-muted">
        {text}
      </p>
      <Link
        href={href}
        className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-brand-tint px-4 text-[11px] font-bold text-brand-deep transition hover:bg-brand-soft"
      >
        <Plus size={12} />
        {cta}
      </Link>
    </div>
  );
}

type SalesTooltipProps = {
  active?: boolean;
  payload?: Array<{ value?: number; payload?: { dateLabel?: string; txCount?: number } }>;
  label?: string;
};

function SalesTooltip({ active, payload, label }: SalesTooltipProps) {
  const value = payload?.[0]?.value;
  const meta = payload?.[0]?.payload;
  if (!active || value === undefined) return null;

  return (
    <div className="rounded-xl border border-line bg-white px-3 py-2 shadow-[0_12px_30px_-16px_rgba(28,20,16,0.45)]">
      <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-muted">
        {meta?.dateLabel ?? label}
      </p>
      <p className="mt-0.5 text-[13px] font-extrabold text-ink tabular">
        {rupiah(value * 1000)}
      </p>
      {meta?.txCount !== undefined ? (
        <p className="mt-0.5 text-[9.5px] text-muted tabular">
          {meta.txCount} transaksi
        </p>
      ) : null}
    </div>
  );
}

export function RadarCard({ menus }: { menus: MenuItem[] }) {
  const { averageMargin, activeMenus, radarData } = useMemo(() => {
    const avg =
      menus.length > 0
        ? Math.round(
            menus.reduce(
              (total, item) => total + marginPercent(item.price, item.hpp),
              0,
            ) / menus.length,
          )
        : 0;
    const active = menus.filter((item) => item.status !== "Nonaktif").length;

    const counts = new Map<string, number>();
    for (const menu of menus) {
      counts.set(menu.category, (counts.get(menu.category) ?? 0) + 1);
    }
    const data = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([category, value]) => ({ subject: category, value }));

    return { averageMargin: avg, activeMenus: active, radarData: data };
  }, [menus]);

  return (
    <section className="card flex h-full flex-col p-5">
      <CardHeader
        title="Distribusi Menu"
        action={
          <Link
            href="/menu"
            className="flex items-center gap-1 text-[10px] font-bold text-brand transition hover:text-brand-deep"
          >
            Resep
            <ArrowUpRight size={12} />
          </Link>
        }
      />
      <div className="mt-1 min-h-[228px] flex-1">
        {radarData.length >= 3 ? (
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radarData} cx="50%" cy="50%" outerRadius="68%">
              <PolarGrid stroke="#f1e2d6" />
              <PolarAngleAxis
                dataKey="subject"
                tick={{ fill: "#8a7a6e", fontSize: 10 }}
              />
              <Radar
                name="Menu"
                dataKey="value"
                stroke="#ea580c"
                strokeWidth={2}
                fill="#f97316"
                fillOpacity={0.14}
                dot={{ r: 2.6, fill: "#ea580c", strokeWidth: 0 }}
                isAnimationActive={false}
              />
            </RadarChart>
          </ResponsiveContainer>
        ) : radarData.length > 0 ? (
          <div className="flex h-full flex-col justify-center gap-3 px-1">
            {radarData.map((entry) => (
              <div key={entry.subject}>
                <div className="flex items-center justify-between text-[10.5px] font-semibold">
                  <span className="text-[#6b5a50]">{entry.subject}</span>
                  <span className="tabular text-ink">{entry.value} menu</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-brand-soft">
                  <div
                    className="h-full rounded-full bg-brand"
                    style={{
                      width: `${(entry.value / menus.length) * 100}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex h-full items-center justify-center">
            <EmptyHint
              text="Belum ada menu untuk dipetakan."
              href="/menu"
              cta="Tambah menu"
            />
          </div>
        )}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 border-t border-line pt-3">
        <div>
          <p className="text-[9.5px] font-medium text-muted">Total menu</p>
          <p className="tabular mt-0.5 text-[15px] font-extrabold">{menus.length}</p>
        </div>
        <div>
          <p className="text-[9.5px] font-medium text-muted">Rata-rata margin</p>
          <p className="tabular mt-0.5 text-[15px] font-extrabold">{averageMargin}%</p>
        </div>
        <div>
          <p className="text-[9.5px] font-medium text-muted">Menu aktif</p>
          <p className="tabular mt-0.5 text-[15px] font-extrabold">{activeMenus}</p>
        </div>
      </div>
    </section>
  );
}

export function TopSellersCard({
  menus,
  sales,
  ingredients,
  minMargin,
}: {
  menus: MenuItem[];
  sales: SaleRecord[];
  ingredients: Ingredient[];
  minMargin: number;
}) {
  const topSellers = useMemo(
    () =>
      historicalMenuEconomics(sales, menus, minMargin)
        .filter((row) => row.menu.status !== "Nonaktif" && row.unitsSold > 0)
        .sort((a, b) => b.unitsSold - a.unitsSold)
        .slice(0, 3),
    [sales, menus, minMargin],
  );

  const lowStockItems = useMemo(
    () =>
      ingredients
        .filter((item) => stockStatus(item) !== "Aman" || item.needsVerification)
        .sort((a, b) => {
          if (a.needsVerification !== b.needsVerification) {
            return a.needsVerification ? -1 : 1;
          }
          const daysA = daysLeft(a) ?? 999;
          const daysB = daysLeft(b) ?? 999;
          return daysA - daysB;
        })
        .slice(0, 3),
    [ingredients],
  );

  return (
    <section className="card flex h-full flex-col p-5">
      <CardHeader
        title="Menu Terlaris"
        action={
          <Link
            href="/laporan"
            className="flex items-center gap-1 text-[10px] font-bold text-brand transition hover:text-brand-deep"
          >
            Lihat semua
            <ArrowUpRight size={12} />
          </Link>
        }
      />

      {topSellers.length === 0 ? (
        <div className="mt-3 flex flex-1">
          <EmptyHint
            text="Belum ada transaksi. Menu terlaris dihitung dari penjualan kasir."
            href="/kasir"
            cta="Buka kasir"
          />
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-3 gap-2.5">
          {topSellers.map((row) => (
            <div
              key={row.menu.id}
              className="rounded-2xl p-2.5"
              style={{ backgroundColor: row.menu.tint }}
            >
              <MenuImage
                imageData={row.menu.imageData}
                emoji={row.menu.emoji}
                tint="rgba(255,255,255,0.75)"
                className="h-10 w-10 rounded-xl text-[20px] shadow-[0_6px_14px_-10px_rgba(28,20,16,0.4)]"
              />
              <p className="mt-2 line-clamp-2 text-[10.5px] font-bold leading-tight text-ink">
                {row.menu.name}
              </p>
              <p className="tabular mt-1 text-[9.5px] font-medium text-[#6b5a50]">
                {row.unitsSold.toLocaleString("id-ID")} porsi
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 border-t border-line pt-3">
        <div className="flex items-center justify-between">
          <h3 className="text-[12px] font-bold text-ink">Stok Perlu Perhatian</h3>
          <Link
            href="/stok"
            className="flex items-center gap-1 text-[10px] font-bold text-brand transition hover:text-brand-deep"
          >
            Kelola
            <ArrowUpRight size={12} />
          </Link>
        </div>
        <div className="mt-1.5 space-y-1.5">
          {ingredients.length === 0 ? (
            <p className="rounded-xl bg-brand-tint/60 px-2.5 py-2 text-[10px] font-semibold text-[#6b5a50]">
              Belum ada bahan. Tambahkan dari halaman Stok.
            </p>
          ) : lowStockItems.length === 0 ? (
            <p className="rounded-xl bg-emerald-50 px-2.5 py-2 text-[10px] font-semibold text-emerald-700">
              Semua bahan di atas batas aman.
            </p>
          ) : (
            lowStockItems.map((item) => {
              const days = daysLeft(item);
              const status = stockStatus(item);
              const critical =
                item.needsVerification || status === "Kritis" || status === "Habis";
              return (
                <Link
                  key={item.id}
                  href="/stok"
                  className="flex items-center gap-2 rounded-xl px-1.5 py-1.5 transition hover:bg-brand-tint/70"
                >
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      critical ? "bg-rose-500" : "bg-amber-400",
                    )}
                  />
                  <span className="flex-1 truncate text-[11px] font-medium text-[#5c4a40]">
                    {item.name}
                  </span>
                  <span
                    className={cn(
                      "tabular text-[10px] font-bold",
                      critical ? "text-rose-600" : "text-amber-700",
                    )}
                  >
                    {item.needsVerification
                      ? "Perlu verifikasi"
                      : days === null
                        ? status
                        : `${days} hari`}
                  </span>
                </Link>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}

type DayPoint = {
  day: string;
  dateLabel: string;
  value: number;
  rawTotal: number;
  txCount: number;
};

const WEEKDAYS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

function buildDailySeries(
  sales: SaleRecord[],
  endKey: string,
): { series: DayPoint[]; total7: number; prevTotal7: number } {
  const valid = sales.filter((sale) => sale.status !== "voided" && !sale.voidedAt);
  const dailyTotals = new Map<string, { total: number; count: number }>();

  for (const sale of valid) {
    const key = jakartaDateKey(sale.occurredAt);
    const prev = dailyTotals.get(key) ?? { total: 0, count: 0 };
    dailyTotals.set(key, {
      total: prev.total + sale.total,
      count: prev.count + 1,
    });
  }

  let total7 = 0;
  let prevTotal7 = 0;

  const series: DayPoint[] = Array.from({ length: 7 }, (_, index) => {
    const dateKey = addJakartaDays(endKey, -(6 - index));
    const prevKey = addJakartaDays(endKey, -(13 - index));
    const bucket = dailyTotals.get(dateKey) ?? { total: 0, count: 0 };
    const prevBucket = dailyTotals.get(prevKey) ?? { total: 0, count: 0 };

    total7 += bucket.total;
    prevTotal7 += prevBucket.total;

    const wd = jakartaWeekday(dateKey);
    return {
      day: WEEKDAYS[wd] ?? "Sen",
      dateLabel: dateKey,
      value: Math.round(bucket.total / 1000),
      rawTotal: bucket.total,
      txCount: bucket.count,
    };
  });

  return { series, total7, prevTotal7 };
}

export function SalesCard({ snapshot }: { snapshot: StoreSnapshot }) {
  const { hasSales, series, total7, delta, maxValue } = useMemo(() => {
    const validSales = snapshot.sales.filter(
      (sale) => sale.status !== "voided" && !sale.voidedAt,
    );
    const anchor = resolveSnapshotAnchorDate(snapshot);
    const has = validSales.length > 0;
    const built = buildDailySeries(validSales, anchor);
    return {
      hasSales: has,
      series: built.series,
      total7: built.total7,
      delta: has ? percentDelta(built.total7, built.prevTotal7) : null,
      maxValue: Math.max(500, ...built.series.map((point) => point.value)),
    };
  }, [snapshot]);

  return (
    <section className="card flex h-full flex-col p-5">
      <CardHeader
        title="Penjualan 7 Hari Terakhir"
        action={
          <Link
            href="/laporan"
            className="flex items-center gap-1 text-[10px] font-bold text-brand transition hover:text-brand-deep"
          >
            Analitik
            <ArrowUpRight size={12} />
          </Link>
        }
      />
      <div className="mt-2 min-h-[228px] flex-1">
        {!hasSales ? (
          <div className="flex h-full items-center justify-center">
            <EmptyHint
              text="Belum ada transaksi. Grafik muncul setelah penjualan pertama di kasir."
              href="/kasir"
              cta="Buka kasir"
            />
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={series}
              margin={{ top: 12, right: 8, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f97316" stopOpacity={0.26} />
                  <stop offset="100%" stopColor="#f97316" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                stroke="#f4e9e0"
                strokeDasharray="3 4"
              />
              <XAxis
                dataKey="day"
                axisLine={false}
                tickLine={false}
                dy={7}
                tick={{ fill: "#8a7a6e", fontSize: 10 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                width={42}
                domain={[0, Math.ceil(maxValue * 1.18)]}
                tick={{ fill: "#8a7a6e", fontSize: 10 }}
                tickFormatter={(value: number) =>
                  value === 0
                    ? "0"
                    : value >= 1000
                      ? `${(value / 1000).toFixed(1).replace(".", ",")} jt`
                      : `${value} rb`
                }
              />
              <Tooltip
                content={<SalesTooltip />}
                cursor={{ stroke: "#fdba74", strokeDasharray: "3 3" }}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke="#ea580c"
                strokeWidth={2.4}
                fill="url(#salesFill)"
                isAnimationActive={false}
                activeDot={{
                  r: 5,
                  fill: "#ea580c",
                  stroke: "#ffffff",
                  strokeWidth: 2,
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between border-t border-line pt-3">
        <div>
          <p className="text-[9.5px] font-medium text-muted">Total 7 hari</p>
          <p className="tabular mt-0.5 text-[15px] font-extrabold">
            {compactRupiah(total7)}
          </p>
        </div>
        {!hasSales ? (
          <span className="rounded-full bg-brand-tint px-2.5 py-1 text-[10px] font-bold text-[#6b5a50]">
            Menunggu transaksi
          </span>
        ) : delta !== null ? (
          <span
            className={cn(
              "tabular rounded-full px-2.5 py-1 text-[10px] font-bold",
              delta >= 0
                ? "bg-emerald-50 text-emerald-700"
                : "bg-amber-50 text-amber-700",
            )}
          >
            {delta >= 0 ? "+" : ""}
            {delta.toFixed(1).replace(".", ",")}% vs 7 hari lalu
          </span>
        ) : (
          <span className="rounded-full bg-brand-tint px-2.5 py-1 text-[10px] font-bold text-[#6b5a50]">
            Minggu pertama berjalan
          </span>
        )}
      </div>
    </section>
  );
}
