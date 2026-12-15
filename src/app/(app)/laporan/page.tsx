"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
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
import { resolveSnapshotAnchorDate } from "@/lib/ai/tools";
import { MenuImage } from "@/components/menu-image";
import {
  historicalMenuEconomics,
  type HistoricalMenuEconomicsRow,
} from "@/lib/engines";
import { useData } from "@/lib/store";
import {
  addJakartaDays,
  cn,
  compactRupiah,
  jakartaDateKey,
  jakartaDateLabel,
  jakartaHour,
  jakartaWeekday,
  rupiah,
} from "@/lib/utils";

type PeriodRange = "7d" | "30d" | "all";

const DAY_NAMES = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const CHANNEL_COLORS = ["#ea580c", "#f97316", "#f59e0b", "#9a3412", "#fdba74"];

function menuEngineeringLabel(
  entry: HistoricalMenuEconomicsRow,
  avgVolume: number,
  minMargin: number,
): { label: string; tone: string } {
  if (entry.menu.status === "Nonaktif") {
    return { label: "Nonaktif", tone: "bg-slate-100 text-slate-600" };
  }
  if (entry.unitsSold === 0) {
    return { label: "Belum terjual", tone: "bg-slate-100 text-slate-600" };
  }
  if (entry.status === "Rugi") {
    return { label: "Rugi — revisi resep/harga", tone: "bg-rose-50 text-rose-700" };
  }
  const highPop = entry.unitsSold >= avgVolume;
  const highMargin = entry.margin >= minMargin;
  if (highPop && highMargin) {
    return { label: "Bintang (Pertahankan)", tone: "bg-emerald-50 text-emerald-700" };
  }
  if (highPop && !highMargin) {
    return { label: "Laris Margin Tipis", tone: "bg-amber-50 text-amber-700" };
  }
  if (!highPop && highMargin) {
    return { label: "Potensial (Dorong Promo)", tone: "bg-sky-50 text-sky-700" };
  }
  return { label: "Evaluasi Harga / Menu", tone: "bg-amber-50 text-amber-700" };
}

export default function LaporanPage() {
  const { snapshot, menus, settings } = useData();
  const [range, setRange] = useState<PeriodRange>("30d");

  const anchorDate = useMemo(
    () => resolveSnapshotAnchorDate(snapshot),
    [snapshot],
  );

  const nonVoidSales = useMemo(
    () =>
      snapshot.sales.filter(
        (sale) => sale.status !== "voided" && !sale.voidedAt,
      ),
    [snapshot.sales],
  );

  const { startDate, endDate, periodLabel, periodDays } = useMemo(() => {
    if (range === "7d") {
      const start = addJakartaDays(anchorDate, -6);
      return {
        startDate: start,
        endDate: anchorDate,
        periodLabel: `${jakartaDateLabel(start)} – ${jakartaDateLabel(anchorDate)}`,
        periodDays: 7,
      };
    }
    if (range === "all") {
      let earliest = anchorDate;
      for (const s of nonVoidSales) {
        const k = jakartaDateKey(s.occurredAt);
        if (k < earliest) earliest = k;
      }
      const startMs = new Date(`${earliest}T12:00:00+07:00`).getTime();
      const endMs = new Date(`${anchorDate}T12:00:00+07:00`).getTime();
      const days = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);
      return {
        startDate: earliest,
        endDate: anchorDate,
        periodLabel: `${jakartaDateLabel(earliest)} – ${jakartaDateLabel(anchorDate)}`,
        periodDays: days,
      };
    }
    const start = addJakartaDays(anchorDate, -29);
    return {
      startDate: start,
      endDate: anchorDate,
      periodLabel: `${jakartaDateLabel(start)} – ${jakartaDateLabel(anchorDate)}`,
      periodDays: 30,
    };
  }, [anchorDate, nonVoidSales, range]);

  const filteredSales = useMemo(
    () =>
      nonVoidSales.filter((sale) => {
        const k = jakartaDateKey(sale.occurredAt);
        return k >= startDate && k <= endDate;
      }),
    [nonVoidSales, startDate, endDate],
  );

  const kpis = useMemo(() => {
    let grossRevenue = 0;
    let discountTotal = 0;
    let netRevenue = 0;
    let mdrTotal = 0;
    let netCashIn = 0;
    let totalUnits = 0;
    let totalCogs = 0;

    for (const sale of filteredSales) {
      grossRevenue += sale.subtotal;
      discountTotal += sale.discount;
      netRevenue += sale.total;
      mdrTotal += sale.mdrAmount;
      netCashIn += sale.netCashIn;
      for (const item of sale.items) {
        totalUnits += item.qty;
        totalCogs += item.cogsTotal;
      }
    }

    const txCount = filteredSales.length;
    const avgTicket = txCount > 0 ? netRevenue / txCount : 0;
    const foodCostPct = netRevenue > 0 ? (totalCogs / netRevenue) * 100 : 0;

    return {
      grossRevenue,
      discountTotal,
      netRevenue,
      mdrTotal,
      netCashIn,
      totalUnits,
      totalCogs,
      txCount,
      avgTicket,
      foodCostPct,
    };
  }, [filteredSales]);

  const dailySeries = useMemo(() => {
    if (filteredSales.length === 0) return [];
    const byDay = new Map<string, { revenue: number; tx: number; units: number }>();
    for (const sale of filteredSales) {
      const key = jakartaDateKey(sale.occurredAt);
      const prev = byDay.get(key) ?? { revenue: 0, tx: 0, units: 0 };
      const units = sale.items.reduce((s, item) => s + item.qty, 0);
      byDay.set(key, {
        revenue: prev.revenue + sale.total,
        tx: prev.tx + 1,
        units: prev.units + units,
      });
    }

    const chartDays = range === "7d" ? 7 : Math.min(periodDays, 30);
    const chartStart = addJakartaDays(endDate, -(chartDays - 1));
    const result: Array<{
      dateKey: string;
      day: string;
      revenue: number;
      tx: number;
      units: number;
    }> = [];

    for (let i = 0; i < chartDays; i++) {
      const dateKey = addJakartaDays(chartStart, i);
      const row = byDay.get(dateKey) ?? { revenue: 0, tx: 0, units: 0 };
      const shortDay =
        chartDays <= 7
          ? DAY_NAMES[(jakartaWeekday(dateKey) + 6) % 7]
          : `${dateKey.slice(8, 10)}/${dateKey.slice(5, 7)}`;
      result.push({
        dateKey,
        day: shortDay,
        revenue: row.revenue,
        tx: row.tx,
        units: row.units,
      });
    }
    return result;
  }, [endDate, filteredSales, periodDays, range]);

  const channelBreakdown = useMemo(() => {
    if (filteredSales.length === 0) return [];
    const map = new Map<
      string,
      {
        name: string;
        txCount: number;
        gross: number;
        discount: number;
        mdr: number;
        netCashIn: number;
      }
    >();

    for (const sale of filteredSales) {
      const prev = map.get(sale.channel) ?? {
        name: sale.channel,
        txCount: 0,
        gross: 0,
        discount: 0,
        mdr: 0,
        netCashIn: 0,
      };
      map.set(sale.channel, {
        name: sale.channel,
        txCount: prev.txCount + 1,
        gross: prev.gross + sale.subtotal,
        discount: prev.discount + sale.discount,
        mdr: prev.mdr + sale.mdrAmount,
        netCashIn: prev.netCashIn + sale.netCashIn,
      });
    }

    const totalNet = filteredSales.reduce((s, x) => s + x.total, 0);
    return [...map.values()]
      .sort((a, b) => b.netCashIn - a.netCashIn)
      .map((entry, idx) => ({
        ...entry,
        sharePct:
          totalNet > 0
            ? Math.round(((entry.gross - entry.discount) / totalNet) * 100)
            : 0,
        color: CHANNEL_COLORS[idx % CHANNEL_COLORS.length],
      }));
  }, [filteredSales]);

  const { heatmap, heatmapMax, peakHourText } = useMemo(() => {
    if (filteredSales.length === 0) {
      return { heatmap: null, heatmapMax: 1, peakHourText: "—" };
    }
    const hours = Array.from({ length: 14 }, (_, idx) => 8 + idx);
    const grid = Array.from({ length: 7 }, () => new Array<number>(14).fill(0));
    const hourTotals = new Array<number>(14).fill(0);

    for (const sale of filteredSales) {
      const wdIdx = (jakartaWeekday(sale.occurredAt) + 6) % 7;
      const hr = jakartaHour(sale.occurredAt);
      const hrIdx = hr - 8;
      if (hrIdx < 0 || hrIdx >= 14) continue;
      const qty = sale.items.reduce((s, item) => s + item.qty, 0);
      grid[wdIdx][hrIdx] += qty;
      hourTotals[hrIdx] += qty;
    }

    let maxCell = 1;
    const rows = DAY_NAMES.map((day, dIdx) => ({
      day,
      cells: hours.map((h, hIdx) => {
        const val = grid[dIdx][hIdx];
        if (val > maxCell) maxCell = val;
        return {
          hour: String(h).padStart(2, "0"),
          value: val,
        };
      }),
    }));

    let bestHourIdx = 0;
    for (let i = 1; i < hourTotals.length; i++) {
      if (hourTotals[i] > hourTotals[bestHourIdx]) bestHourIdx = i;
    }
    const peakHour = hours[bestHourIdx];
    const peakText =
      hourTotals[bestHourIdx] > 0
        ? `Puncak ${String(peakHour).padStart(2, "0")}.00–${String(peakHour + 1).padStart(2, "0")}.00 (${hourTotals[bestHourIdx]} porsi)`
        : "Belum ada puncak";

    return { heatmap: rows, heatmapMax: maxCell, peakHourText: peakText };
  }, [filteredSales]);

  const basketPairs = useMemo(() => {
    if (filteredSales.length === 0) return [];
    const counts = new Map<string, number>();
    for (const sale of filteredSales) {
      const names = [...new Set(sale.items.map((item) => item.name))].sort();
      for (let i = 0; i < names.length; i++) {
        for (let j = i + 1; j < names.length; j++) {
          const key = `${names[i]} + ${names[j]}`;
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([pair, count]) => ({ pair, count }));
  }, [filteredSales]);

  const economics = useMemo(
    () =>
      historicalMenuEconomics(filteredSales, menus, settings.minMargin).sort(
        (a, b) => b.totalProfit - a.totalProfit,
      ),
    [filteredSales, menus, settings.minMargin],
  );

  const topMenus = useMemo(
    () =>
      [...economics]
        .filter((e) => e.unitsSold > 0)
        .sort((a, b) => b.unitsSold - a.unitsSold)
        .slice(0, 5),
    [economics],
  );

  const avgMenuVolume = useMemo(() => {
    const soldRows = economics.filter((e) => e.unitsSold > 0);
    if (soldRows.length === 0) return 0;
    return (
      soldRows.reduce((s, r) => s + r.unitsSold, 0) / soldRows.length
    );
  }, [economics]);

  const hasSales = filteredSales.length > 0;

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#6b5a50]">
            {periodLabel} · {settings.name}
          </p>
          <h1 className="mt-1 text-[28px] font-extrabold leading-none tracking-[-0.045em] text-ink sm:text-[32px]">
            Laporan Penjualan
          </h1>
          <p className="mt-2 text-[11px] font-medium text-muted">
            Tren aktual, profitabilitas channel setelah MDR, jam ramai, dan
            matriks menu dari transaksi non-void.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-line bg-white/80 p-1">
          {(
            [
              ["7d", "7 Hari"],
              ["30d", "30 Hari"],
              ["all", "Semua"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setRange(id)}
              className={cn(
                "h-11 rounded-full px-3.5 text-[11px] font-bold transition",
                range === id
                  ? "bg-brand-deep text-white"
                  : "text-[#6b5a50] hover:bg-brand-tint",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: "Omzet Bersih",
            value: compactRupiah(kpis.netRevenue),
            note: hasSales
              ? `Kas masuk ${compactRupiah(kpis.netCashIn)} (stlh MDR)`
              : "Belum ada transaksi",
            icon: Wallet,
            tint: "bg-brand-tint text-brand",
          },
          {
            label: "Transaksi",
            value: kpis.txCount.toLocaleString("id-ID"),
            note:
              kpis.txCount > 0
                ? `Rata-rata ${rupiah(Math.round(kpis.avgTicket))}`
                : "Belum ada transaksi",
            icon: ReceiptText,
            tint: "bg-sky-50 text-sky-600",
          },
          {
            label: "Porsi Terjual",
            value: kpis.totalUnits.toLocaleString("id-ID"),
            note:
              kpis.totalUnits > 0
                ? `Rata-rata ${(kpis.totalUnits / Math.max(1, periodDays)).toFixed(1).replace(".", ",")}/hari`
                : "Belum ada penjualan",
            icon: TrendingUp,
            tint: "bg-emerald-50 text-emerald-600",
          },
          {
            label: "Food Cost Aktual",
            value: `${kpis.foodCostPct.toFixed(1).replace(".", ",")}%`,
            note:
              kpis.netRevenue === 0
                ? "Belum ada data"
                : kpis.foodCostPct > 40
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
            <p className="mt-3 text-[10px] font-semibold text-muted">
              {item.label}
            </p>
            <p className="tabular mt-1 text-[15px] font-extrabold text-ink">
              {item.value}
            </p>
            <p className="mt-1 text-[9.5px] font-medium text-brand">
              {item.note}
            </p>
          </div>
        ))}
      </div>

      {!hasSales ? (
        <section className="card mt-4 flex flex-col items-center px-6 py-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-tint text-brand">
            <TrendingUp size={20} />
          </span>
          <h2 className="mt-3 text-[15px] font-bold text-ink">
            Belum ada penjualan tercatat pada periode ini
          </h2>
          <p className="mt-1.5 max-w-[380px] text-[11px] leading-relaxed text-muted">
            Semua grafik tren, channel, jam ramai, keranjang belanja, dan
            profitabilitas dihitung murni dari transaksi Kasir yang aktif.
          </p>
          <Link
            href="/kasir"
            className="mt-4 inline-flex h-11 items-center rounded-full bg-brand-deep px-5 text-[11px] font-bold text-white transition hover:bg-[#7c2d12]"
          >
            Buka Kasir
          </Link>
        </section>
      ) : (
        <>
          <div className="mt-4 grid gap-4 xl:grid-cols-[1.35fr_0.85fr]">
            <section className="card min-w-0 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[15px] font-bold text-ink">
                  Tren Penjualan Harian
                </h2>
                <span className="flex items-center gap-1.5 text-[10px] font-semibold text-muted">
                  <Clock3 size={12} className="text-brand" />
                  {dailySeries.length} hari · Zona Asia/Jakarta
                </span>
              </div>
              <div className="mt-3 h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={dailySeries}
                    margin={{ top: 8, right: 6, left: 0, bottom: 0 }}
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
                      tick={{ fill: "#6b5a50", fontSize: 9.5 }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      width={46}
                      tick={{ fill: "#6b5a50", fontSize: 9.5 }}
                      tickFormatter={(value: number) =>
                        value === 0 ? "0" : compactRupiah(value).replace("Rp ", "")
                      }
                    />
                    <Tooltip
                      cursor={{ fill: "#fff8f2" }}
                      formatter={(value) => [rupiah(Number(value)), "Omzet Bersih"]}
                      labelFormatter={(_, payload) => {
                        const item = payload?.[0]?.payload as
                          | { dateKey?: string; tx?: number; units?: number }
                          | undefined;
                        if (!item?.dateKey) return "";
                        return `${jakartaDateLabel(item.dateKey)} · ${item.tx} transaksi (${item.units} porsi)`;
                      }}
                    />
                    <Bar
                      dataKey="revenue"
                      fill="#ea580c"
                      radius={[6, 6, 0, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="card min-w-0 p-5">
              <h2 className="text-[15px] font-bold text-ink">
                Profitabilitas Channel
              </h2>
              <p className="mt-0.5 text-[10px] text-muted">
                Memisahkan Gross, Diskon, komisi MDR, dan Kas Bersih Masuk.
              </p>
              <div className="mt-1 h-[160px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={channelBreakdown}
                      dataKey="netCashIn"
                      nameKey="name"
                      innerRadius={42}
                      outerRadius={66}
                      paddingAngle={3}
                      isAnimationActive={false}
                    >
                      {channelBreakdown.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value) => [rupiah(Number(value)), "Net Cash In"]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[300px] text-left text-[10px]">
                  <thead>
                    <tr className="border-b border-line text-[9px] font-bold uppercase text-[#6b5a50]">
                      <th className="pb-1.5">Channel</th>
                      <th className="pb-1.5 text-right">Gross</th>
                      <th className="pb-1.5 text-right">Diskon</th>
                      <th className="pb-1.5 text-right">MDR</th>
                      <th className="pb-1.5 text-right">Net Kas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {channelBreakdown.map((ch) => (
                      <tr key={ch.name} className="border-b border-line/60">
                        <td className="py-1.5 font-semibold text-ink">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: ch.color }}
                            />
                            {ch.name}
                          </span>
                          <span className="block text-[9px] font-normal text-muted">
                            {ch.txCount} tx ({ch.sharePct}%)
                          </span>
                        </td>
                        <td className="tabular py-1.5 text-right text-[#6b5a50]">
                          {compactRupiah(ch.gross)}
                        </td>
                        <td className="tabular py-1.5 text-right text-amber-700">
                          {ch.discount > 0 ? `-${compactRupiah(ch.discount)}` : "0"}
                        </td>
                        <td className="tabular py-1.5 text-right text-rose-600">
                          {ch.mdr > 0 ? `-${compactRupiah(ch.mdr)}` : "0"}
                        </td>
                        <td className="tabular py-1.5 text-right font-bold text-ink">
                          {compactRupiah(ch.netCashIn)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {heatmap ? (
            <section className="card mt-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[15px] font-bold text-ink">
                  Heatmap Jam Ramai (7×14)
                </h2>
                <span className="text-[10px] font-semibold text-brand">
                  {peakHourText}
                </span>
              </div>
              <div className="mt-3 overflow-x-auto">
                <div className="min-w-[700px]">
                  <div className="flex items-center gap-1 pl-10">
                    {heatmap[0].cells.map((hour) => (
                      <span
                        key={hour.hour}
                        className="w-[42px] text-center text-[8.5px] font-bold text-[#6b5a50]"
                      >
                        {hour.hour}
                      </span>
                    ))}
                  </div>
                  {heatmap.map((row) => (
                    <div key={row.day} className="mt-1 flex items-center gap-1">
                      <span className="w-9 text-[9.5px] font-bold text-[#6b5a50]">
                        {row.day}
                      </span>
                      {row.cells.map((cell) => {
                        const intensity = cell.value / heatmapMax;
                        const alpha = cell.value === 0 ? 0.04 : 0.12 + intensity * 0.84;
                        return (
                          <div
                            key={`${row.day}-${cell.hour}`}
                            title={`${row.day} ${cell.hour}.00 · ${cell.value} porsi`}
                            className="tabular grid h-7 w-[42px] place-items-center rounded-md text-[8.5px] font-bold"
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
              <div className="mt-3 flex items-center gap-2 text-[9px] text-muted">
                <span>Sepi</span>
                <span className="h-2 w-24 rounded-full bg-[linear-gradient(90deg,#fff3ea,#ea580c)]" />
                <span>Ramai</span>
                <span className="ml-auto">Angka = porsi terjual per jam</span>
              </div>
            </section>
          ) : null}

          <div className="mt-4 grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
            <section className="card min-w-0 p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-bold text-ink">
                  Menu Terlaris
                </h2>
                <span className="text-[10px] font-semibold text-muted">
                  Dari sale_items periode ini
                </span>
              </div>
              <div className="mt-3 space-y-1">
                {topMenus.map((row, index) => (
                  <div
                    key={row.menu.id}
                    className="flex items-center gap-2.5 rounded-xl px-2 py-2 transition hover:bg-brand-tint/70"
                  >
                    <span className="w-4 text-[10px] font-bold text-[#6b5a50]">
                      {index + 1}
                    </span>
                    <MenuImage
                      imageData={row.menu.imageData}
                      emoji={row.menu.emoji}
                      tint={row.menu.tint}
                      className="h-8 w-8 rounded-lg text-[14px]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-bold text-ink">
                        {row.menu.name}
                      </p>
                      <p className="text-[9.5px] text-muted">
                        {row.unitsSold.toLocaleString("id-ID")} porsi terjual ·
                        margin {row.margin.toFixed(1).replace(".", ",")}%
                      </p>
                    </div>
                    <p className="tabular text-[11px] font-extrabold text-ink">
                      {compactRupiah(row.netRevenue)}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="card min-w-0 p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-bold text-ink">
                  Analisis Keranjang
                </h2>
                <span className="rounded-full bg-brand-tint px-2.5 py-1 text-[9px] font-bold text-brand">
                  Sering dibeli bersama
                </span>
              </div>
              {basketPairs.length === 0 ? (
                <p className="mt-3 rounded-2xl border border-dashed border-line px-4 py-8 text-center text-[10.5px] text-muted">
                  Belum ada transaksi dengan kombinasi 2+ menu berbeda pada
                  periode ini.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {basketPairs.map((entry) => (
                    <div
                      key={entry.pair}
                      className="flex items-center gap-2 rounded-xl bg-brand-tint/50 px-3 py-2.5"
                    >
                      <span className="min-w-0 flex-1 text-[10.5px] font-semibold text-[#5c4a40]">
                        {entry.pair}
                      </span>
                      <span className="tabular rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-brand">
                        {entry.count}×
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <p className="mt-3 text-[9.5px] leading-relaxed text-muted">
                Rekomendasi bundling: pasangkan menu terlaris dengan menu
                bermargin tinggi atau snack pendamping.
              </p>
            </section>
          </div>
        </>
      )}

      <section className="card mt-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-bold text-ink">
              Matriks Profitabilitas &amp; Menu Engineering
            </h2>
            <p className="mt-0.5 text-[10px] text-muted">
              Dihitung dari harga jual &amp; HPP Average yang terkunci pada tiap
              baris sale_items (ambang margin {settings.minMargin}%).
            </p>
          </div>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[880px] border-separate border-spacing-0 text-left">
            <thead>
              <tr className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-[#6b5a50]">
                <th className="border-b border-line pb-2.5">Menu</th>
                <th className="border-b border-line pb-2.5 text-right">
                  HPP Avg
                </th>
                <th className="border-b border-line pb-2.5 text-right">
                  Harga
                </th>
                <th className="border-b border-line pb-2.5 text-right">
                  Margin
                </th>
                <th className="border-b border-line pb-2.5 text-right">
                  Terjual
                </th>
                <th className="border-b border-line pb-2.5 text-right">
                  Laba Kotor
                </th>
                <th className="border-b border-line pb-2.5 text-right">
                  Laba Stlh MDR
                </th>
                <th className="border-b border-line pb-2.5 pl-4">
                  Klasifikasi
                </th>
              </tr>
            </thead>
            <tbody>
              {economics.map((entry) => {
                const badge = menuEngineeringLabel(
                  entry,
                  avgMenuVolume,
                  settings.minMargin,
                );
                return (
                  <tr key={entry.menu.id} className="text-[11px]">
                    <td className="border-b border-line/80 py-2.5">
                      <div className="flex items-center gap-2">
                        <MenuImage
                          imageData={entry.menu.imageData}
                          emoji={entry.menu.emoji}
                          tint={entry.menu.tint}
                          className="h-7 w-7 rounded-lg text-[15px]"
                        />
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
                      {entry.unitsSold.toLocaleString("id-ID")}
                    </td>
                    <td className="border-b border-line/80 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <span className="tabular font-semibold text-ink">
                          {compactRupiah(entry.totalProfit)}
                        </span>
                        <span className="text-[9.5px] text-muted">
                          {entry.contributionPct.toFixed(0)}%
                        </span>
                      </div>
                    </td>
                    <td className="tabular border-b border-line/80 py-2.5 text-right font-semibold text-[#6b5a50]">
                      {compactRupiah(entry.profitAfterMdr)}
                    </td>
                    <td className="border-b border-line/80 py-2.5 pl-4">
                      <span
                        className={cn(
                          "inline-block rounded-full px-2.5 py-0.5 text-[9px] font-bold",
                          badge.tone,
                        )}
                      >
                        {badge.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {economics.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-8 text-center text-[11px] text-muted"
                  >
                    Belum ada menu terdaftar.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
