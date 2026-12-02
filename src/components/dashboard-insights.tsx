"use client";

import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  Coffee,
  Percent,
  ReceiptText,
  Sparkles,
  TrendingUp,
  TriangleExclamationPoint,
  Wallet,
} from "lucide-react";
import {
  financeSummary,
  menuEconomics,
  percentDelta,
  stockDays,
  stockStatus,
} from "@/lib/calc";
import type {
  BusinessSettings,
  Expense,
  MenuItem,
  StockItem,
} from "@/lib/data";
import { cn, compactRupiah, rupiah } from "@/lib/utils";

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

export function DashboardKpis({
  menus,
  stock,
  expenses,
  demo,
}: {
  menus: MenuItem[];
  stock: StockItem[];
  expenses: Expense[];
  demo: boolean;
}) {
  const finance = financeSummary(menus, expenses);
  const transactions =
    finance.units > 0 ? Math.round(finance.units / 1.8) : 0;
  const avgTicket = transactions > 0 ? finance.revenue / transactions : 0;
  const lowStock = stock.filter((item) => stockStatus(item) !== "Aman").length;

  const kpis: Kpi[] = [
    {
      label: "Pendapatan",
      value: compactRupiah(finance.revenue),
      note: demo ? "vs bulan lalu" : "belum ada pembanding",
      delta: demo ? percentDelta(finance.revenue, finance.revenue / 1.084) : null,
      upIsGood: true,
      href: "/keuangan",
      icon: Wallet,
      tint: "bg-brand-tint text-brand",
    },
    {
      label: "Laba bersih",
      value: compactRupiah(finance.net),
      note: demo ? "vs bulan lalu" : "belum ada pembanding",
      delta: demo ? percentDelta(finance.net, finance.net / 1.05) : null,
      upIsGood: true,
      href: "/keuangan",
      icon: TrendingUp,
      tint: "bg-emerald-50 text-emerald-600",
    },
    {
      label: "Transaksi",
      value: transactions.toLocaleString("id-ID"),
      note:
        transactions > 0
          ? `Rata-rata ${rupiah(Math.round(avgTicket))}`
          : "Belum ada transaksi",
      delta: demo ? 6 : null,
      upIsGood: true,
      href: "/laporan",
      icon: ReceiptText,
      tint: "bg-sky-50 text-sky-600",
    },
    {
      label: "Porsi terjual",
      value: finance.units.toLocaleString("id-ID"),
      note: `${menus.filter((menu) => menu.status === "Aktif").length} menu aktif`,
      delta: demo ? 6 : null,
      upIsGood: true,
      href: "/laporan",
      icon: Coffee,
      tint: "bg-amber-50 text-amber-600",
    },
    {
      label: "Food cost",
      value: `${finance.foodCostPct.toFixed(1).replace(".", ",")}%`,
      note:
        finance.foodCostPct > 40
          ? "Di atas target 30–40%"
          : `${lowStock} bahan perlu perhatian`,
      delta: demo ? 2.1 : null,
      upIsGood: false,
      href: "/laporan",
      icon: Percent,
      tint: "bg-rose-50 text-rose-600",
    },
  ];

  return (
    <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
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
                    "flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[8.5px] font-bold",
                    good
                      ? "bg-emerald-50 text-emerald-600"
                      : "bg-amber-50 text-amber-600",
                  )}
                >
                  {positive ? (
                    <ArrowUpRight size={10} />
                  ) : (
                    <ArrowDownRight size={10} />
                  )}
                  {Math.abs(delta).toFixed(1).replace(".", ",")}
                  {kpi.label === "Food cost" ? " poin" : "%"}
                </span>
              ) : null}
            </div>
            <p className="mt-3 text-[9.5px] font-semibold text-muted">
              {kpi.label}
            </p>
            <p className="mt-0.5 text-[17px] font-extrabold tracking-[-0.02em] text-ink">
              {kpi.value}
            </p>
            <p className="mt-1 truncate text-[9px] font-medium text-[#a3938a]">
              {kpi.note}
            </p>
          </Link>
        );
      })}
    </div>
  );
}

export function AttentionCard({
  menus,
  stock,
  settings,
}: {
  menus: MenuItem[];
  stock: StockItem[];
  settings: BusinessSettings;
}) {
  const economics = menuEconomics(menus, settings.minMargin);
  const lowMargin = economics
    .filter((entry) => entry.status === "Margin rendah" || entry.status === "Rugi")
    .sort((a, b) => a.margin - b.margin);
  const lowStock = stock
    .filter((item) => stockStatus(item) !== "Aman")
    .sort((a, b) => {
      const daysA = stockDays(a) ?? 999;
      const daysB = stockDays(b) ?? 999;
      return daysA - daysB;
    });

  const items: Array<{
    title: string;
    detail: string;
    href: string;
    tone: "danger" | "warning" | "info";
  }> = [];

  for (const item of lowStock.slice(0, 2)) {
    const days = stockDays(item);
    items.push({
      title: item.name,
      detail:
        stockStatus(item) === "Habis"
          ? "Stok habis — transaksi akan ditolak"
          : days === null
            ? "Stok di bawah batas minimum"
            : `Sisa ${item.stock.toLocaleString("id-ID")} ${item.usageUnit} · cukup ${days} hari`,
      href: "/stok",
      tone: stockStatus(item) === "Kritis" || stockStatus(item) === "Habis"
        ? "danger"
        : "warning",
    });
  }

  for (const entry of lowMargin.slice(0, 2)) {
    items.push({
      title: entry.menu.name,
      detail:
        entry.status === "Rugi"
          ? `Rugi ${rupiah(Math.abs(entry.profitPerUnit))} per porsi`
          : `Margin ${entry.margin.toFixed(1).replace(".", ",")}% — di bawah ambang ${settings.minMargin}%`,
      href: "/pricing",
      tone: entry.status === "Rugi" ? "danger" : "warning",
    });
  }

  if (items.length === 0 && menus.length === 0 && stock.length === 0) {
    items.push({
      title: "Belum ada data",
      detail: "Tambahkan menu pertama dan isi resepnya untuk mulai menghitung.",
      href: "/menu",
      tone: "info",
    });
  } else if (items.length === 0) {
    items.push({
      title: "Semua terkendali",
      detail: "Stok aman dan tidak ada menu rugi.",
      href: "/stok",
      tone: "info",
    });
  }

  return (
    <section className="card p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-bold text-ink">Perlu perhatian</h2>
        <Link
          href="/stok"
          className="text-[9.5px] font-bold text-brand hover:text-brand-deep"
        >
          Lihat semua
        </Link>
      </div>
      <div className="mt-3 space-y-2">
        {items.map((item) => (
          <Link
            key={`${item.title}-${item.detail}`}
            href={item.href}
            className="flex items-start gap-2.5 rounded-2xl border border-line/80 px-3 py-2.5 transition hover:bg-brand-tint/60"
          >
            <span
              className={cn(
                "mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full",
                item.tone === "danger" && "bg-rose-50 text-rose-600",
                item.tone === "warning" && "bg-amber-50 text-amber-600",
                item.tone === "info" && "bg-emerald-50 text-emerald-600",
              )}
            >
              {item.tone === "info" ? (
                <Boxes size={12} />
              ) : (
                <TriangleExclamationPoint size={12} />
              )}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[10.5px] font-bold text-ink">
                {item.title}
              </span>
              <span className="mt-0.5 block text-[9.5px] leading-snug text-muted">
                {item.detail}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function InsightCard({
  menus,
  settings,
  demo,
}: {
  menus: MenuItem[];
  settings: BusinessSettings;
  demo: boolean;
}) {
  const economics = menuEconomics(menus, settings.minMargin).filter(
    (entry) => entry.menu.status !== "Nonaktif",
  );
  const top = [...economics].sort((a, b) => b.totalProfit - a.totalProfit)[0];
  const lowest = [...economics].sort((a, b) => a.margin - b.margin)[0];
  const hasSales = economics.some((entry) => entry.menu.sold > 0);

  return (
    <section className="relative overflow-hidden rounded-[22px] bg-[linear-gradient(135deg,#0b3b3a_0%,#7c2d12_58%,#ea580c_100%)] p-5 text-white">
      <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/10 blur-2xl" />
      <div className="relative">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-white/15">
            <Sparkles size={15} />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/55">
              Insight AI
            </p>
            <p className="text-[9px] text-white/45">
              {demo ? "Periode November 2026" : "Periode berjalan"}
            </p>
          </div>
        </div>

        {top && hasSales ? (
          <>
            <p className="mt-4 text-[13px] font-bold leading-relaxed">
              {top.menu.name} menyumbang{" "}
              {top.contributionPct.toFixed(0)}% laba kotor dengan margin{" "}
              {top.margin.toFixed(1).replace(".", ",")}%.
            </p>
            <p className="mt-1.5 text-[10px] leading-relaxed text-white/65">
              {lowest && lowest.margin < settings.minMargin
                ? `${lowest.menu.name} hanya bermargin ${lowest.margin.toFixed(1).replace(".", ",")}%. Pertimbangkan harga baru di Smart Pricing atau evaluasi resepnya.`
                : "Tidak ada menu yang margin-nya di bawah ambang usaha. Pertahankan kualitas dan visibilitas menu utama."}
            </p>
          </>
        ) : (
          <p className="mt-4 text-[11px] leading-relaxed text-white/70">
            {menus.length === 0
              ? "Belum ada menu. Tambahkan satu menu dan isi resepnya — insight pertama muncul setelah HPP terhitung."
              : "Menu sudah siap. Catat penjualan pertama di kasir agar kontribusi laba tiap menu bisa dibandingkan."}
          </p>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            href="/ai"
            className="flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-[10px] font-bold text-brand-deep transition hover:bg-brand-tint"
          >
            Tanya AI
            <ArrowUpRight size={12} />
          </Link>
          <Link
            href="/pricing"
            className="flex h-9 items-center gap-1.5 rounded-full border border-white/25 px-3.5 text-[10px] font-bold text-white transition hover:bg-white/10"
          >
            Simulasi harga
          </Link>
        </div>

        <p className="mt-3 text-[8.5px] text-white/35">
          Angka dari rule engine · sumber: data menu & penjualan
        </p>
      </div>
    </section>
  );
}
