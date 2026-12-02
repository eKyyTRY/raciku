"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowUpRight,
  Clock3,
  ReceiptText,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  channelData,
  hourlySales,
  salesData,
  type MenuItem,
} from "@/lib/data";
import {
  financeSummary,
  menuEconomics,
  type MenuEconomics,
} from "@/lib/calc";
import { useData } from "@/lib/store";
import { cn, compactRupiah, rupiah } from "@/lib/utils";

const dayNames = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const dayFactors = [0.92, 1, 1.05, 1.16, 1.08, 1.32, 1.2];

const basketPairs = [
  { pair: "Es Kopi Susu Gula Aren + Croissant Cokelat", count: 42 },
  { pair: "Americano + Donat Gula", count: 28 },
  { pair: "Matcha Latte + Banana Cake", count: 21 },
  { pair: "Es Kopi Susu Pandan + Roti Bakar", count: 19 },
];

function MenuRow({ menu, index }: { menu: MenuItem; index: number }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl px-1.5 py-2 transition hover:bg-brand-tint/70">
      <span className="w-4 text-[9px] font-bold text-[#c9b8ad]">
        {index + 1}
      </span>
      <span
        className="grid h-8 w-8 place-items-center rounded-lg text-[14px]"
        style={{ backgroundColor: menu.tint }}
      >
        {menu.emoji}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[10.5px] font-bold text-ink">{menu.name}</p>
        <p className="text-[9px] text-muted">{menu.sold} porsi terjual</p>
      </div>
      <p className="text-[10px] font-extrabold text-ink">
        {compactRupiah(menu.sold * menu.price)}
      </p>
    </div>
  );
}

function recommendation(entry: MenuEconomics, minMargin: number) {
  if (entry.status === "Nonaktif") return "Nonaktif";
  if (entry.menu.sold === 0) return "Belum terjual";
  if (entry.status === "Rugi") return "Hapus / ganti resep";
  if (entry.margin < minMargin) return "Evaluasi harga";
  if (entry.contributionPct >= 15) return "Pertahankan";
  return "Dorong promosi";
}

export default function LaporanPage() {
  const { menus, expenses, settings, sales, demo } = useData();
  const finance = financeSummary(menus, expenses);
  const economics = menuEconomics(menus, settings.minMargin);
  const topMenus = [...menus].sort((a, b) => b.sold - a.sold).slice(0, 5);
  const transactions =
    finance.units > 0 ? Math.round(finance.units / 1.8) : 0;
  const avgTicket = transactions > 0 ? finance.revenue / transactions : 0;

  const validSales = useMemo(
    () => sales.filter((sale) => !sale.voidedAt),
    [sales],
  );
  const hasSales = validSales.length > 0;
  const showCharts = demo || hasSales;

  const trendData = useMemo(() => {
    if (demo) return salesData;
    if (!hasSales) return null;
    const anchor = validSales
      .map((sale) => sale.occurredAt.slice(0, 10))
      .sort()
      .at(-1);
    if (!anchor) return null;
    const end = new Date(`${anchor}T12:00:00`);
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(end);
      date.setDate(end.getDate() - (6 - index));
      const key = date.toISOString().slice(0, 10);
      const total = validSales
        .filter((sale) => sale.occurredAt.slice(0, 10) === key)
        .reduce((sum, sale) => sum + sale.total, 0);
      return {
        day: dayNames[(date.getDay() + 6) % 7],
        value: Math.round(total / 1000),
      };
    });
  }, [demo, hasSales, validSales]);

  const channelSeries = useMemo(() => {
    if (demo) return channelData;
    if (!hasSales) return null;
    const counts = new Map<string, number>();
    for (const sale of validSales) {
      counts.set(sale.channel, (counts.get(sale.channel) ?? 0) + 1);
    }
    const colors = ["#ea580c", "#f97316", "#fdba74", "#fed7aa"];
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name, count], index) => ({
        name,
        value: Math.round((count / validSales.length) * 100),
        color: colors[index % colors.length],
      }));
  }, [demo, hasSales, validSales]);

  const hourly = useMemo(() => {
    if (demo) return hourlySales;
    if (!hasSales) return null;
    return Array.from({ length: 14 }, (_, index) => 8 + index).map((hour) => ({
      hour: String(hour).padStart(2, "0"),
      value: validSales
        .filter((sale) => Number(sale.occurredAt.slice(11, 13)) === hour)
        .reduce(
          (sum, sale) =>
            sum + sale.items.reduce((total, item) => total + item.qty, 0),
          0,
        ),
    }));
  }, [demo, hasSales, validSales]);

  const heatmap = useMemo(() => {
    if (demo) {
      return dayNames.map((day, dayIndex) => ({
        day,
        cells: hourlySales.map((hour) => ({
          hour: hour.hour,
          value: Math.max(
            1,
            Math.round(
              hour.value *
                dayFactors[dayIndex] *
                (1 + ((dayIndex + Number(hour.hour)) % 3) * 0.03),
            ),
          ),
        })),
      }));
    }
    if (!hourly) return null;
    return dayNames.map((day, dayIndex) => ({
      day,
      cells: hourly.map((hour) => ({
        hour: hour.hour,
        value: validSales
          .filter((sale) => {
            const weekday = (new Date(`${sale.occurredAt.slice(0, 10)}T12:00:00`).getDay() + 6) % 7;
            return weekday === dayIndex && Number(sale.occurredAt.slice(11, 13)) === Number(hour.hour);
          })
          .reduce(
            (sum, sale) =>
              sum + sale.items.reduce((total, item) => total + item.qty, 0),
            0,
          ),
      })),
    }));
  }, [demo, hourly, validSales]);

  const heatmapMax = heatmap
    ? Math.max(1, ...heatmap.flatMap((row) => row.cells.map((cell) => cell.value)))
    : 1;

  const pairs = useMemo(() => {
    if (demo) return basketPairs;
    if (!hasSales) return null;
    const counts = new Map<string, number>();
    for (const sale of validSales) {
      const names = [...new Set(sale.items.map((item) => item.name))].sort();
      for (let i = 0; i < names.length; i += 1) {
        for (let j = i + 1; j < names.length; j += 1) {
          const key = `${names[i]} + ${names[j]}`;
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([pair, count]) => ({ pair, count }));
  }, [demo, hasSales, validSales]);

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#a3938a]">
            {demo
              ? "1–30 November 2026"
              : "Periode berjalan"} · {settings.name}
          </p>
          <h1 className="mt-1 text-[28px] font-extrabold leading-none tracking-[-0.045em] text-ink sm:text-[32px]">
            Laporan Penjualan
          </h1>
          <p className="mt-2 text-[11px] font-medium text-muted">
            Tren, jam ramai, channel, dan menu paling menguntungkan.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-full bg-white/70 px-3.5 py-2 text-[10px] font-semibold text-[#6b5a50]">
          <Clock3 size={13} className="text-brand" />
          30 hari terakhir
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: "Omzet",
            value: compactRupiah(finance.revenue),
            note: demo
              ? "+8,4% vs bulan lalu"
              : hasSales
                ? "dari transaksi tercatat"
                : "Belum ada transaksi",
            icon: Wallet,
            tint: "bg-brand-tint text-brand",
          },
          {
            label: "Transaksi",
            value: transactions.toLocaleString("id-ID"),
            note:
              transactions > 0
                ? `Rata-rata ${rupiah(Math.round(avgTicket))}`
                : "Belum ada transaksi",
            icon: ReceiptText,
            tint: "bg-sky-50 text-sky-600",
          },
          {
            label: "Porsi terjual",
            value: finance.units.toLocaleString("id-ID"),
            note:
              finance.units > 0
                ? `Rata-rata ${Math.round(finance.units / 30)}/hari`
                : "Belum ada penjualan",
            icon: TrendingUp,
            tint: "bg-emerald-50 text-emerald-600",
          },
          {
            label: "Food cost",
            value: `${finance.foodCostPct.toFixed(1).replace(".", ",")}%`,
            note:
              finance.revenue === 0
                ? "Belum ada data"
                : finance.foodCostPct > 40
                  ? "Di atas target 30–40%"
                  : "Dalam target 30–40%",
            icon: ArrowUpRight,
            tint: "bg-amber-50 text-amber-600",
          },
        ].map((item) => (
          <div key={item.label} className="card p-4">
            <div
              className={cn(
                "grid h-9 w-9 place-items-center rounded-xl",
                item.tint,
              )}
            >
              <item.icon size={16} />
            </div>
            <p className="mt-3 text-[9.5px] font-semibold text-muted">
              {item.label}
            </p>
            <p className="mt-1 text-[15px] font-extrabold text-ink">
              {item.value}
            </p>
            <p className="mt-1 text-[9px] font-medium text-brand">{item.note}</p>
          </div>
        ))}
      </div>

      {!showCharts ? (
        <section className="card mt-4 flex flex-col items-center px-6 py-10 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-tint text-brand">
            <TrendingUp size={20} />
          </span>
          <h2 className="mt-3 text-[14px] font-bold text-ink">
            Belum ada penjualan tercatat
          </h2>
          <p className="mt-1.5 max-w-[360px] text-[11px] leading-relaxed text-muted">
            Grafik tren, channel, dan jam ramai dihitung dari transaksi kasir.
            Catat penjualan pertama untuk melihat polanya.
          </p>
          <a
            href="/kasir"
            className="mt-4 inline-flex h-9 items-center rounded-full bg-brand-deep px-4 text-[10.5px] font-bold text-white transition hover:bg-[#7c2d12]"
          >
            Buka kasir
          </a>
        </section>
      ) : null}

      <div
        className={cn(
          "mt-4 grid gap-4 xl:grid-cols-[1.45fr_0.75fr]",
          !showCharts && "hidden",
        )}
      >
        <section className="card min-w-0 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-ink">
              Tren penjualan harian
            </h2>
            <span className="text-[9.5px] font-semibold text-brand">
              +8,4% vs bulan lalu
            </span>
          </div>
          <div className="mt-2 h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={trendData ?? []}
                margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="#f4e9e0"
                  strokeDasharray="3 4"
                />
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  dy={6}
                  tick={{ fill: "#a3938a", fontSize: 9.5 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={40}
                  tick={{ fill: "#a3938a", fontSize: 9.5 }}
                  tickFormatter={(value: number) =>
                    value === 0
                      ? "0"
                      : `${(value / 1000).toLocaleString("id-ID", {
                          maximumFractionDigits: 1,
                        })} jt`
                  }
                />
                <Tooltip
                  cursor={{ fill: "#fff8f2" }}
                  formatter={(value) => [rupiah(Number(value) * 1000), "Omzet"]}
                  labelFormatter={(label) => `${label}`}
                />
                <Bar
                  dataKey="value"
                  fill="#ea580c"
                  radius={[6, 6, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card min-w-0 p-5">
          <h2 className="text-[15px] font-bold text-ink">Channel penjualan</h2>
          <div className="mt-1 h-[190px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={channelSeries ?? []}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={72}
                  paddingAngle={3}
                  isAnimationActive={false}
                >
                  {(channelSeries ?? []).map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => [`${value}%`, "Porsi"]} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5">
            {(channelSeries ?? []).map((item) => (
              <div
                key={item.name}
                className="flex items-center gap-2 text-[10px]"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span className="flex-1 text-muted">{item.name}</span>
                <span className="font-bold text-ink">{item.value}%</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[9px] leading-relaxed text-muted">
            Ojol dipisah karena komisi memotong laba bersih.
          </p>
        </section>
      </div>

      <section className={cn("card mt-4 p-5", !heatmap && "hidden")}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-bold text-ink">
            Heatmap jam ramai
          </h2>
          <span className="text-[9.5px] font-semibold text-muted">
            {demo ? "Puncak 12.00–13.00 · 18.00–19.00" : "Dari transaksi tercatat"}
          </span>
        </div>
        <div className="mt-3 overflow-x-auto">
          <div className="min-w-[720px]">
            <div className="flex items-center gap-1 pl-10">
              {(hourly ?? []).map((hour) => (
                <span
                  key={hour.hour}
                  className="w-[42px] text-center text-[8px] font-bold text-[#a3938a]"
                >
                  {hour.hour}
                </span>
              ))}
            </div>
            {(heatmap ?? []).map((row) => (
              <div key={row.day} className="mt-1 flex items-center gap-1">
                <span className="w-9 text-[9px] font-bold text-[#a3938a]">
                  {row.day}
                </span>
                {row.cells.map((cell) => {
                  const intensity = cell.value / heatmapMax;
                  const alpha = 0.08 + intensity * 0.88;
                  return (
                    <div
                      key={`${row.day}-${cell.hour}`}
                      title={`${row.day} ${cell.hour}.00 · ${cell.value} porsi`}
                      className="grid h-7 w-[42px] place-items-center rounded-md text-[8px] font-bold"
                      style={{
                        backgroundColor: `rgba(234, 88, 12, ${alpha})`,
                        color: intensity > 0.55 ? "#ffffff" : "#9a3412",
                      }}
                    >
                      {cell.value}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2 text-[8.5px] text-muted">
          <span>Sepi</span>
          <span className="h-2 w-24 rounded-full bg-[linear-gradient(90deg,#fff3ea,#ea580c)]" />
          <span>Ramai</span>
          <span className="ml-auto">Angka = porsi terjual per jam</span>
        </div>
      </section>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="card min-w-0 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-ink">Menu terlaris</h2>
            <span className="text-[9.5px] font-semibold text-muted">
              Berdasarkan qty
            </span>
          </div>
          <div className="mt-2 space-y-0.5">
            {topMenus.map((menu, index) => (
              <MenuRow key={menu.id} menu={menu} index={index} />
            ))}
          </div>
        </section>

        <section className={cn("card min-w-0 p-5", !pairs && "hidden")}>
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-ink">
              Analisis keranjang
            </h2>
            <span className="rounded-full bg-brand-tint px-2 py-1 text-[8.5px] font-bold text-brand">
              Sering dibeli bersama
            </span>
          </div>
          <div className="mt-3 space-y-2">
            {(pairs ?? []).map((entry) => (
              <div
                key={entry.pair}
                className="flex items-center gap-2 rounded-xl bg-brand-tint/50 px-3 py-2"
              >
                <span className="min-w-0 flex-1 text-[10px] font-semibold text-[#5c4a40]">
                  {entry.pair}
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[9px] font-bold text-brand">
                  {entry.count}×
                </span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[9px] leading-relaxed text-muted">
            Dasar rekomendasi bundling: pasangkan menu dengan margin tinggi ke
            menu yang sering dibeli bersama.
          </p>
        </section>
      </div>

      <section className="card mt-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-bold text-ink">
            Profitabilitas menu
          </h2>
          <span className="text-[9.5px] font-semibold text-muted">
            Ambang margin {settings.minMargin}%
          </span>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[860px] border-separate border-spacing-0 text-left">
            <thead>
              <tr className="text-[9px] font-bold uppercase tracking-[0.08em] text-[#a3938a]">
                <th className="border-b border-line pb-2.5">Menu</th>
                <th className="border-b border-line pb-2.5 text-right">HPP</th>
                <th className="border-b border-line pb-2.5 text-right">Harga</th>
                <th className="border-b border-line pb-2.5 text-right">Margin</th>
                <th className="border-b border-line pb-2.5 text-right">
                  Terjual
                </th>
                <th className="border-b border-line pb-2.5 text-right">
                  Kontribusi laba
                </th>
                <th className="border-b border-line pb-2.5 pl-5">Tindakan</th>
              </tr>
            </thead>
            <tbody>
              {[...economics]
                .sort((a, b) => b.totalProfit - a.totalProfit)
                .map((entry) => (
                  <tr key={entry.menu.id} className="text-[10.5px]">
                    <td className="border-b border-line/80 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[14px]">{entry.menu.emoji}</span>
                        <span className="font-semibold text-ink">
                          {entry.menu.name}
                        </span>
                      </div>
                    </td>
                    <td className="tabular border-b border-line/80 py-2.5 text-right text-[#6b5a50]">
                      {rupiah(entry.hpp)}
                    </td>
                    <td className="tabular border-b border-line/80 py-2.5 text-right text-[#6b5a50]">
                      {rupiah(entry.menu.price)}
                    </td>
                    <td
                      className={cn(
                        "tabular border-b border-line/80 py-2.5 text-right font-bold",
                        entry.margin < settings.minMargin
                          ? "text-amber-600"
                          : "text-ink",
                      )}
                    >
                      {entry.margin.toFixed(1).replace(".", ",")}%
                    </td>
                    <td className="tabular border-b border-line/80 py-2.5 text-right text-[#6b5a50]">
                      {entry.menu.sold}
                    </td>
                    <td className="border-b border-line/80 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <span className="tabular font-semibold text-ink">
                          {compactRupiah(entry.totalProfit)}
                        </span>
                        <span className="text-[9px] text-muted">
                          {entry.contributionPct.toFixed(0)}%
                        </span>
                      </div>
                    </td>
                    <td className="border-b border-line/80 py-2.5 pl-5">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[8.5px] font-bold",
                          entry.status === "Rugi"
                            ? "bg-rose-50 text-rose-600"
                            : entry.margin < settings.minMargin
                              ? "bg-amber-50 text-amber-600"
                              : "bg-emerald-50 text-emerald-600",
                        )}
                      >
                        {recommendation(entry, settings.minMargin)}
                      </span>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
