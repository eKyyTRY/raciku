"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  Coffee,
  Percent,
  ReceiptText,
  Sparkles,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { resolvePeriodRange, resolveSnapshotAnchorDate } from "@/lib/ai/tools";
import {
  daysLeft,
  percentDelta,
  stockStatus,
} from "@/lib/calc";
import {
  generateFinancialStatements,
  historicalMenuEconomics,
} from "@/lib/engines";
import { useData } from "@/lib/store";
import {
  addJakartaDays,
  cn,
  compactRupiah,
  jakartaDateKey,
  jakartaDateLabel,
  rupiah,
} from "@/lib/utils";
import type { StoreSnapshot } from "@/types/racik";

type Kpi = {
  label: string;
  value: string;
  note: string;
  delta: number | null;
  upIsGood: boolean;
  href: string;
  icon: typeof Wallet;
  tint: string;
};

function countActiveSales(
  snapshot: StoreSnapshot,
  startDate: string,
  endDate: string,
): number {
  let count = 0;
  for (const sale of snapshot.sales) {
    if (sale.status === "voided" || sale.voidedAt) continue;
    const key = jakartaDateKey(sale.occurredAt);
    if (key >= startDate && key <= endDate) count += 1;
  }
  return count;
}

export function DashboardKpis({
  snapshot,
  period,
}: {
  snapshot: StoreSnapshot;
  period: "7d" | "30d";
}) {
  const {
    curInc,
    prevInc,
    curTxCount,
    prevTxCount,
    hasPrevData,
    avgTicket,
    lowStockCount,
    openVerifications,
    activeMenus,
  } = useMemo(() => {
    const anchorDate = resolveSnapshotAnchorDate(snapshot);
    const daysBack = period === "7d" ? 6 : 29;
    const curStart = addJakartaDays(anchorDate, -daysBack);
    const prevEnd = addJakartaDays(curStart, -1);
    const prevStart = addJakartaDays(prevEnd, -daysBack);

    const curStatements = generateFinancialStatements(snapshot, curStart, anchorDate);
    const prevStatements = generateFinancialStatements(snapshot, prevStart, prevEnd);

    const cur = curStatements.incomeStatement;
    const prev = prevStatements.incomeStatement;
    const curTx = countActiveSales(snapshot, curStart, anchorDate);
    const prevTx = countActiveSales(snapshot, prevStart, prevEnd);
    const hasPrev = prevTx > 0 || prev.revenueNet > 0;

    return {
      curInc: cur,
      prevInc: prev,
      curTxCount: curTx,
      prevTxCount: prevTx,
      hasPrevData: hasPrev,
      avgTicket: curTx > 0 ? cur.revenueNet / curTx : 0,
      lowStockCount: snapshot.ingredients.filter(
        (item) => stockStatus(item) !== "Aman",
      ).length,
      openVerifications: snapshot.verifications.filter(
        (item) => !item.resolvedAt,
      ).length,
      activeMenus: snapshot.menus.filter(
        (menu) => menu.status !== "Nonaktif",
      ).length,
    };
  }, [snapshot, period]);

  const periodTag = period === "7d" ? "vs 7 hari lalu" : "30 hari terakhir";

  const kpis: Kpi[] = [
    {
      label: "Pendapatan bersih",
      value: compactRupiah(curInc.revenueNet),
      note: hasPrevData ? periodTag : `${curTxCount} transaksi non-void`,
      delta: hasPrevData
        ? percentDelta(curInc.revenueNet, prevInc.revenueNet)
        : null,
      upIsGood: true,
      href: "/keuangan",
      icon: Wallet,
      tint: "bg-brand-tint text-brand",
    },
    {
      label: "Laba bersih",
      value: compactRupiah(curInc.netProfit),
      note: hasPrevData
        ? `Margin ${curInc.marginPct.toFixed(1).replace(".", ",")}% · ${periodTag}`
        : `Margin bersih ${curInc.marginPct.toFixed(1).replace(".", ",")}%`,
      delta:
        hasPrevData && prevInc.netProfit > 0
          ? percentDelta(curInc.netProfit, prevInc.netProfit)
          : null,
      upIsGood: true,
      href: "/keuangan",
      icon: TrendingUp,
      tint: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Transaksi",
      value: curTxCount.toLocaleString("id-ID"),
      note:
        curTxCount > 0
          ? `Rata-rata ${rupiah(Math.round(avgTicket))}/struk`
          : "Belum ada transaksi",
      delta: hasPrevData ? percentDelta(curTxCount, prevTxCount) : null,
      upIsGood: true,
      href: "/laporan",
      icon: ReceiptText,
      tint: "bg-sky-50 text-sky-700",
    },
    {
      label: "Porsi terjual",
      value: curInc.unitsSold.toLocaleString("id-ID"),
      note: `${activeMenus} menu aktif`,
      delta: hasPrevData ? percentDelta(curInc.unitsSold, prevInc.unitsSold) : null,
      upIsGood: true,
      href: "/laporan",
      icon: Coffee,
      tint: "bg-amber-50 text-amber-700",
    },
    {
      label: "Food cost aktual",
      value: `${curInc.foodCostPct.toFixed(1).replace(".", ",")}%`,
      note:
        openVerifications > 0
          ? `${openVerifications} perlu verifikasi nota`
          : curInc.foodCostPct > 40
            ? "Di atas target ideal 30–40%"
            : `${lowStockCount} bahan perlu perhatian`,
      delta: hasPrevData ? curInc.foodCostPct - prevInc.foodCostPct : null,
      upIsGood: false,
      href: openVerifications > 0 ? "/stok" : "/laporan",
      icon: Percent,
      tint: "bg-rose-50 text-rose-600",
    },
  ];

  return (
    <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5" data-tour="dashboard-kpi">
      {kpis.map((kpi) => {
        const Icon = kpi.icon;
        const delta = kpi.delta;
        const positive = delta !== null && delta >= 0;
        const good = delta === null ? true : positive === kpi.upIsGood;
        return (
          <Link
            key={kpi.label}
            href={kpi.href}
            className="card group p-4 transition last:col-span-2 hover:-translate-y-0.5 hover:border-[#f5c9a8] hover:shadow-[0_18px_34px_-26px_rgba(28,20,16,0.5)] lg:last:col-span-1"
          >
            <div className="flex items-center justify-between">
              <span
                className={cn(
                  "grid h-9 w-9 place-items-center rounded-xl",
                  kpi.tint,
                )}
              >
                <Icon size={16} />
              </span>
              {delta !== null ? (
                <span
                  className={cn(
                    "tabular flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold",
                    good
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-700",
                  )}
                >
                  {positive ? (
                    <ArrowUpRight size={10} />
                  ) : (
                    <ArrowDownRight size={10} />
                  )}
                  {Math.abs(delta).toFixed(1).replace(".", ",")}
                  {kpi.label === "Food cost aktual" ? " poin" : "%"}
                </span>
              ) : null}
            </div>
            <p className="mt-3 text-[10px] font-semibold text-muted">
              {kpi.label}
            </p>
            <p className="tabular mt-0.5 text-[17px] font-extrabold tracking-[-0.02em] text-ink">
              {kpi.value}
            </p>
            <p className="mt-1 truncate text-[9.5px] font-medium text-[#8a7a6e]">
              {kpi.note}
            </p>
          </Link>
        );
      })}
    </div>
  );
}

export function AttentionCard({ snapshot }: { snapshot: StoreSnapshot }) {
  const { forecast14 } = useData();
  const displayed = useMemo(() => {
    const openVerifications = snapshot.verifications.filter((v) => !v.resolvedAt);
    const economics = historicalMenuEconomics(
      snapshot.sales,
      snapshot.menus,
      snapshot.settings.minMargin,
    );

    const lowMargin = economics
      .filter((entry) => entry.status === "Margin rendah" || entry.status === "Rugi")
      .sort((a, b) => a.margin - b.margin);

    const lowStock = snapshot.ingredients
      .filter((item) => stockStatus(item) !== "Aman")
      .sort((a, b) => {
        const daysA = daysLeft(a) ?? 999;
        const daysB = daysLeft(b) ?? 999;
        return daysA - daysB;
      });

    const items: Array<{
      title: string;
      detail: string;
      href: string;
      tone: "danger" | "warning" | "info";
    }> = [];

    if (openVerifications.length > 0) {
      const names = [...new Set(openVerifications.map((v) => v.ingredientName))]
        .slice(0, 2)
        .join(", ");
      items.push({
        title: `${openVerifications.length} antrean verifikasi stok minus`,
        detail: `${names} — input nota beli atau opname agar HPP tetap akurat.`,
        href: "/stok",
        tone: "warning",
      });
    }

    if (
      forecast14.cashCrunchWarning.hasRisk &&
      forecast14.cashCrunchWarning.firstCrunchDate
    ) {
      items.push({
        title: forecast14.cashCrunchWarning.isCritical
          ? "Risiko defisit kas 14 hari"
          : "Proyeksi kas di bawah buffer aman",
        detail: `Perkiraan ${jakartaDateLabel(forecast14.cashCrunchWarning.firstCrunchDate)} (kurang ${rupiah(forecast14.cashCrunchWarning.shortfallAmount)}). Cek opsi di Keuangan.`,
        href: "/keuangan",
        tone: forecast14.cashCrunchWarning.isCritical ? "danger" : "warning",
      });
    }

    for (const item of lowStock.slice(0, 2)) {
      const days = daysLeft(item);
      const status = stockStatus(item);
      items.push({
        title: item.name,
        detail:
          status === "Habis"
            ? "Stok habis — kasir tetap jalan, masuk antrean verifikasi."
            : days === null
              ? "Stok di bawah batas minimum."
              : `Sisa ${item.currentStock.toLocaleString("id-ID")} ${item.usageUnit} · cukup ${days} hari.`,
        href: "/stok",
        tone: status === "Kritis" || status === "Habis" ? "danger" : "warning",
      });
    }

    for (const entry of lowMargin.slice(0, 2)) {
      items.push({
        title: entry.menu.name,
        detail:
          entry.status === "Rugi"
            ? `Rugi ${rupiah(Math.abs(entry.profitPerUnit))} per porsi.`
            : `Margin ${entry.margin.toFixed(1).replace(".", ",")}% — di bawah ambang ${snapshot.settings.minMargin}%.`,
        href: "/pricing",
        tone: entry.status === "Rugi" ? "danger" : "warning",
      });
    }

    const list = items.slice(0, 4);

    if (
      list.length === 0 &&
      snapshot.menus.length === 0 &&
      snapshot.ingredients.length === 0
    ) {
      list.push({
        title: "Belum ada data",
        detail: "Tambahkan bahan dan menu pertama untuk mulai menghitung HPP & laba.",
        href: "/menu",
        tone: "info",
      });
    } else if (list.length === 0) {
      list.push({
        title: "Semua terkendali",
        detail: "Stok aman, tidak ada verifikasi tertunda, dan proyeksi kas 14 hari sehat.",
        href: "/stok",
        tone: "info",
      });
    }
    return list;
  }, [snapshot, forecast14]);

  return (
    <section className="card p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-bold text-ink">Perlu perhatian</h2>
        <Link
          href="/stok"
          className="text-[10px] font-bold text-brand hover:text-brand-deep"
        >
          Lihat semua
        </Link>
      </div>
      <div className="mt-3 space-y-2">
        {displayed.map((item) => (
          <Link
            key={`${item.title}-${item.detail}`}
            href={item.href}
            className="flex min-h-[44px] items-start gap-2.5 rounded-2xl border border-line/80 px-3 py-2.5 transition hover:bg-brand-tint/60"
          >
            <span
              className={cn(
                "mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full",
                item.tone === "danger" && "bg-rose-50 text-rose-600",
                item.tone === "warning" && "bg-amber-50 text-amber-600",
                item.tone === "info" && "bg-emerald-50 text-emerald-700",
              )}
            >
              {item.tone === "info" ? (
                <Boxes size={12} />
              ) : (
                <AlertTriangle size={12} />
              )}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[11px] font-bold text-ink">
                {item.title}
              </span>
              <span className="mt-0.5 block text-[10px] leading-snug text-muted">
                {item.detail}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function InsightCard({ snapshot }: { snapshot: StoreSnapshot }) {
  const { forecast14 } = useData();
  const { periodLabel, top, lowest } = useMemo(() => {
    const range = resolvePeriodRange(snapshot, "30d");
    const economics = historicalMenuEconomics(
      snapshot.sales,
      snapshot.menus,
      snapshot.settings.minMargin,
    ).filter((entry) => entry.menu.status !== "Nonaktif");

    const soldRows = economics.filter((entry) => entry.unitsSold > 0);
    return {
      periodLabel: range.periodLabel,
      top: [...soldRows].sort((a, b) => b.totalProfit - a.totalProfit)[0],
      lowest: [...soldRows].sort((a, b) => a.margin - b.margin)[0],
    };
  }, [snapshot]);

  return (
    <section className="rounded-2xl bg-brand-deep p-5 text-white">
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/15">
          <Sparkles size={15} />
        </span>
        <div>
          <p className="text-[12px] font-bold text-white">
            Ringkasan Konsultan AI
          </p>
          <p className="text-[10.5px] text-white/70">{periodLabel}</p>
        </div>
      </div>

      {top ? (
        <>
          <p className="mt-4 text-[14px] font-bold leading-relaxed">
            {top.menu.name} menyumbang{" "}
            {top.contributionPct.toFixed(0)}% laba kotor (
            {top.unitsSold.toLocaleString("id-ID")} porsi, margin{" "}
            {top.margin.toFixed(1).replace(".", ",")}%).
          </p>
          <p className="mt-2 text-[11.5px] leading-relaxed text-white/80">
            {forecast14.cashCrunchWarning.hasRisk &&
            forecast14.cashCrunchWarning.firstCrunchDate
              ? `Opsi kas 14 hari: anggaran restock aman maksimal ${rupiah(forecast14.safeRestockBudget)} agar kas di atas buffer ${rupiah(forecast14.safetyBuffer)} pada ${jakartaDateLabel(forecast14.cashCrunchWarning.firstCrunchDate)}.`
              : lowest && lowest.margin < snapshot.settings.minMargin
                ? `Opsi harga: ${lowest.menu.name} bermargin ${lowest.margin.toFixed(1).replace(".", ",")}% (di bawah ${snapshot.settings.minMargin}%). Simulasikan kenaikan bertahap atau bundling di Smart Pricing.`
                : `Proyeksi kas 14 hari aman (saldo minimum ${compactRupiah(forecast14.minProjectedCash)}). Batas aman penarikan Prive saat ini ${rupiah(forecast14.safePriveLimit)}.`}
          </p>
        </>
      ) : (
        <p className="mt-4 text-[12px] leading-relaxed text-white/85">
          {snapshot.menus.length === 0
            ? "Belum ada menu. Tambahkan satu menu dan isi resepnya — perhitungan HPP dan analisis konsultan aktif setelah data tersedia."
            : "Menu dan resep sudah siap. Catat transaksi pertama di kasir agar kontribusi laba dan prediksi arus kas bisa dihitung."}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          href="/ai"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-white px-4 text-[11.5px] font-bold text-brand-deep transition hover:bg-brand-tint active:scale-[0.98]"
        >
          Tanya AI Konsultan
          <ArrowUpRight size={13} />
        </Link>
        <Link
          href="/pricing"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/25 px-4 text-[11.5px] font-semibold text-white transition hover:bg-white/10 active:scale-[0.98]"
        >
          Simulasi Harga
        </Link>
      </div>

      <p className="mt-3 text-[10px] text-white/65">
        Dihitung deterministik dari transaksi kasir, buku besar SAK EMKM &amp; prediksi kas 14 hari.
      </p>
    </section>
  );
}
