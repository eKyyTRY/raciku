"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight, Ellipsis, Plus } from "lucide-react";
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
import { menuMargin, salesData } from "@/lib/data";
import type { MenuItem, SaleRecord, StockItem } from "@/lib/data";
import { stockDays, stockStatus } from "@/lib/calc";
import { cn, compactRupiah, rupiah } from "@/lib/utils";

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
      {action ?? (
        <button
          type="button"
          aria-label={`Opsi ${title}`}
          className="grid h-8 w-8 place-items-center rounded-full text-[#a3938a] transition hover:bg-brand-tint hover:text-brand"
        >
          <Ellipsis size={17} />
        </button>
      )}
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
        className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-full bg-brand-tint px-3 text-[10px] font-bold text-brand-deep transition hover:bg-brand-soft"
      >
        <Plus size={12} />
        {cta}
      </Link>
    </div>
  );
}

type SalesTooltipProps = {
  active?: boolean;
  payload?: Array<{ value?: number }>;
  label?: string;
};

function SalesTooltip({ active, payload, label }: SalesTooltipProps) {
  const value = payload?.[0]?.value;
  if (!active || value === undefined) return null;

  return (
    <div className="rounded-xl border border-line bg-white px-3 py-2 shadow-[0_12px_30px_-16px_rgba(28,20,16,0.45)]">
      <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-muted">
        {label}
      </p>
      <p className="mt-0.5 text-[13px] font-extrabold text-ink">
        {rupiah(value * 1000)}
      </p>
    </div>
  );
}

export function RadarCard({ menus }: { menus: MenuItem[] }) {
  const averageMargin =
    menus.length > 0
      ? Math.round(
          menus.reduce((total, item) => total + menuMargin(item), 0) /
            menus.length,
        )
      : 0;
  const activeMenus = menus.filter((item) => item.status === "Aktif").length;

  const counts = new Map<string, number>();
  for (const menu of menus) {
    counts.set(menu.category, (counts.get(menu.category) ?? 0) + 1);
  }
  const radarData = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([category, value]) => ({ subject: category, value }));

  return (
    <section className="card flex h-full flex-col p-5">
      <CardHeader title="Distribusi Menu" />
      <div className="mt-1 min-h-[228px] flex-1">
        {radarData.length >= 3 ? (
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radarData} cx="50%" cy="50%" outerRadius="68%">
              <PolarGrid stroke="#f1e2d6" />
              <PolarAngleAxis
                dataKey="subject"
                tick={{ fill: "#a08d81", fontSize: 9.5 }}
              />
              <Radar
                name="Menu"
                dataKey="value"
                stroke="#ea580c"
                strokeWidth={2}
                fill="#f97316"
                fillOpacity={0.13}
                dot={{ r: 2.6, fill: "#ea580c", strokeWidth: 0 }}
                isAnimationActive={false}
              />
            </RadarChart>
          </ResponsiveContainer>
        ) : radarData.length > 0 ? (
          <div className="flex h-full flex-col justify-center gap-3 px-1">
            {radarData.map((entry) => (
              <div key={entry.subject}>
                <div className="flex items-center justify-between text-[10px] font-semibold">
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
          <p className="text-[9px] font-medium text-muted">Total menu</p>
          <p className="mt-0.5 text-[15px] font-extrabold">{menus.length}</p>
        </div>
        <div>
          <p className="text-[9px] font-medium text-muted">Rata-rata margin</p>
          <p className="mt-0.5 text-[15px] font-extrabold">{averageMargin}%</p>
        </div>
        <div>
          <p className="text-[9px] font-medium text-muted">Menu aktif</p>
          <p className="mt-0.5 text-[15px] font-extrabold">{activeMenus}</p>
        </div>
      </div>
    </section>
  );
}

export function TopSellersCard({
  menus,
  stock,
}: {
  menus: MenuItem[];
  stock: StockItem[];
}) {
  const topSellers = [...menus]
    .filter((menu) => menu.status !== "Nonaktif")
    .sort((a, b) => b.sold - a.sold)
    .slice(0, 3);
  const lowStockItems = stock
    .filter((item) => stockStatus(item) !== "Aman")
    .sort((a, b) => {
      const daysA = stockDays(a) ?? 999;
      const daysB = stockDays(b) ?? 999;
      return daysA - daysB;
    })
    .slice(0, 3);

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
            text="Belum ada menu. Menu terlaris muncul setelah kamu berjualan."
            href="/menu"
            cta="Tambah menu"
          />
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-3 gap-2.5">
          {topSellers.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl p-2.5"
              style={{ backgroundColor: item.tint }}
            >
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/70 text-[20px] shadow-[0_6px_14px_-10px_rgba(28,20,16,0.4)]">
                {item.emoji}
              </div>
              <p className="mt-2 line-clamp-2 text-[10.5px] font-bold leading-tight text-ink">
                {item.name}
              </p>
              <p className="mt-1 text-[9.5px] font-medium text-[#7a675c]">
                {item.sold > 0 ? `${item.sold} porsi` : "Belum terjual"}
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 border-t border-line pt-3">
        <div className="flex items-center justify-between">
          <h3 className="text-[12px] font-bold text-ink">Bahan Menipis</h3>
          <Link
            href="/stok"
            className="flex items-center gap-1 text-[10px] font-bold text-brand transition hover:text-brand-deep"
          >
            Kelola
            <ArrowUpRight size={12} />
          </Link>
        </div>
        <div className="mt-1.5 space-y-1.5">
          {stock.length === 0 ? (
            <p className="rounded-xl bg-brand-tint/60 px-2.5 py-2 text-[10px] font-semibold text-[#7a675c]">
              Belum ada bahan. Tambahkan dari halaman Stok.
            </p>
          ) : lowStockItems.length === 0 ? (
            <p className="rounded-xl bg-emerald-50 px-2.5 py-2 text-[10px] font-semibold text-emerald-700">
              Semua bahan di atas batas aman.
            </p>
          ) : (
            lowStockItems.map((item) => {
              const days = stockDays(item);
              const critical =
                stockStatus(item) === "Kritis" || stockStatus(item) === "Habis";
              return (
                <Link
                  key={item.id}
                  href="/stok"
                  className="flex items-center gap-2 rounded-xl px-1 py-1 transition hover:bg-brand-tint/70"
                >
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      critical ? "bg-rose-500" : "bg-amber-400",
                    )}
                  />
                  <span className="flex-1 text-[11px] font-medium text-[#5c4a40]">
                    {item.name}
                  </span>
                  <span
                    className={cn(
                      "text-[10px] font-bold",
                      critical ? "text-rose-500" : "text-amber-600",
                    )}
                  >
                    {days === null ? stockStatus(item) : `${days} hari`}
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

type DayPoint = { day: string; value: number };

const WEEKDAYS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

function buildDailySeries(sales: SaleRecord[], endKey: string): DayPoint[] {
  const end = new Date(`${endKey}T12:00:00`);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(end);
    date.setDate(end.getDate() - (6 - index));
    const key = date.toISOString().slice(0, 10);
    const total = sales
      .filter(
        (sale) => !sale.voidedAt && sale.occurredAt.slice(0, 10) === key,
      )
      .reduce((sum, sale) => sum + sale.total, 0);
    return { day: WEEKDAYS[date.getDay()], value: Math.round(total / 1000) };
  });
}

export function SalesCard({
  sales,
  demo,
}: {
  sales: SaleRecord[];
  demo: boolean;
}) {
  const valid = sales.filter((sale) => !sale.voidedAt);
  const anchor = valid
    .map((sale) => sale.occurredAt.slice(0, 10))
    .sort()
    .at(-1);

  const series: DayPoint[] | null =
    !demo && anchor ? buildDailySeries(valid, anchor) : null;
  const chartData = demo ? salesData : series;
  const total7 = demo
    ? 13_990_000
    : series
      ? series.reduce((sum, point) => sum + point.value, 0) * 1000
      : 0;
  const maxValue = series
    ? Math.max(1000, ...series.map((point) => point.value))
    : 3200;

  return (
    <section className="card flex h-full flex-col p-5">
      <CardHeader title="Total Penjualan" />
      <div className="mt-2 min-h-[228px] flex-1">
        {chartData === null ? (
          <div className="flex h-full items-center justify-center">
            <EmptyHint
              text="Belum ada transaksi. Grafik muncul setelah kasir pertama."
              href="/kasir"
              cta="Buka kasir"
            />
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={chartData ?? []}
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
                tick={{ fill: "#a3938a", fontSize: 9.5 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                width={38}
                domain={[0, Math.ceil(maxValue * 1.2)]}
                tick={{ fill: "#a3938a", fontSize: 9.5 }}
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
          <p className="text-[9px] font-medium text-muted">Total 7 hari</p>
          <p className="mt-0.5 text-[15px] font-extrabold">
            {demo ? "Rp 13,99 jt" : compactRupiah(total7)}
          </p>
        </div>
        {demo ? (
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-600">
            +8,4% vs minggu lalu
          </span>
        ) : chartData === null ? (
          <span className="rounded-full bg-brand-tint px-2.5 py-1 text-[10px] font-bold text-[#7a675c]">
            Menunggu transaksi
          </span>
        ) : null}
      </div>
    </section>
  );
}
