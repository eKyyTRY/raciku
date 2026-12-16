"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { BookMarked, BookOpenCheck, Plus, ReceiptText, Users } from "lucide-react";
import { AddMenuModal } from "@/components/add-menu-modal";
import {
  AttentionCard,
  DashboardKpis,
  InsightCard,
} from "@/components/dashboard-insights";
import { MenuTable } from "@/components/menu-table";
import {
  RadarCard,
  SalesCard,
  TopSellersCard,
} from "@/components/overview-cards";
import { resolvePeriodRange } from "@/lib/ai/tools";
import { categoriesFor } from "@/lib/onboarding";
import { useData } from "@/lib/store";
import { cn } from "@/lib/utils";

export default function DashboardPage() {
  const router = useRouter();
  const {
    snapshot,
    menus,
    ingredients,
    recipes,
    sales,
    settings,
    businessContext,
    demo,
    addMenu,
    toggleMenuStatus,
    duplicateMenu,
    deleteMenu,
  } = useData();
  const [addOpen, setAddOpen] = useState(false);
  const [period, setPeriod] = useState<"7d" | "30d">("30d");

  const categoryOptions = useMemo(() => {
    const unique = [...new Set(menus.map((menu) => menu.category))];
    return unique.length > 0 ? unique : categoriesFor(settings.category);
  }, [menus, settings.category]);

  const { periodLabel } = useMemo(
    () => resolvePeriodRange(snapshot, period),
    [snapshot, period],
  );

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4" data-tour="dashboard-header">
        <div>
          <h1 className="text-[26px] font-extrabold leading-none tracking-[-0.035em] text-ink sm:text-[30px]">
            Dashboard
          </h1>
          <p className="mt-1.5 text-[12px] font-medium text-muted">
            {settings.name} · {demo ? `Data demo · ${periodLabel}` : periodLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Rentang periode dashboard"
            className="flex h-11 items-center rounded-full border border-line bg-white p-1"
          >
            {(
              [
                { id: "7d", label: "7 Hari" },
                { id: "30d", label: "30 Hari" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                aria-pressed={period === opt.id}
                className={cn(
                  "h-9 rounded-full px-3.5 text-[11.5px] font-bold transition",
                  period === opt.id
                    ? "bg-brand-deep text-white"
                    : "text-[#6b5a50] hover:text-ink",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Link
            href="/kasir"
            prefetch
            className="inline-flex h-11 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[12px] font-bold text-ink transition hover:border-brand/40 hover:bg-brand-tint active:scale-[0.98]"
          >
            <ReceiptText size={15} className="text-brand-deep" />
            Buka Kasir
          </Link>

          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("racik:start-tour"))}
            className="flex h-11 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[12px] font-bold text-ink transition hover:border-brand/40 hover:bg-brand-tint active:scale-[0.98]"
          >
            <BookOpenCheck size={15} className="text-brand-deep" />
            Panduan
          </button>

          <button
            type="button"
            onClick={() => setAddOpen(true)}
            data-tour="dashboard-add-menu"
            className="flex h-11 items-center gap-1.5 rounded-full bg-brand-deep px-4 text-[12px] font-bold text-white transition hover:bg-[#7c2d12] active:scale-[0.98]"
          >
            <Plus size={16} strokeWidth={2.4} />
            Tambah Menu
          </button>
        </div>
      </div>

      {!demo && menus.length === 0 ? (
        <section className="card mt-4 border-[#f2dccb] bg-[#fff8f2] p-5" data-tour="dashboard-setup">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-[680px]">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[10px] font-bold text-brand-deep">
                <BookOpenCheck size={13} />
                Konteks Usaha Aktif · Stok &amp; Menu Mulai dari 0
              </span>
              <h2 className="mt-2 text-[17px] font-extrabold text-ink">
                Workspace bersih siap diisi data riil tokomu
              </h2>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[#6b5a50]">
                {businessContext?.story
                  ? `Konteks tersimpan: “${businessContext.story}”. Gunakan rekomendasi bahan & takaran berbasis konteks saat menyusun resep pertama, lalu buat akun Kasir terpisah untuk operasional harian.`
                  : "Mulai tambahkan resep menu dan stok bahan riil agar perhitungan HPP Moving Average dan laporan SAK EMKM akurat sejak hari pertama."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/menu"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-brand-deep px-4 text-[11.5px] font-bold text-white transition hover:bg-[#7c2d12]"
              >
                <BookMarked size={14} />
                Susun Menu dengan Rekomendasi
              </Link>
              <Link
                href="/akses"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[11.5px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
              >
                <Users size={14} />
                Buat Akun Kasir
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      <DashboardKpis snapshot={snapshot} period={period} />

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-[0.95fr_1.12fr_1.08fr]">
        <RadarCard menus={menus} />
        <TopSellersCard
          menus={menus}
          sales={sales}
          ingredients={ingredients}
          minMargin={settings.minMargin}
        />
        <div className="md:col-span-2 xl:col-span-1">
          <SalesCard snapshot={snapshot} />
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
        <AttentionCard snapshot={snapshot} />
        <InsightCard snapshot={snapshot} />
      </div>

      <MenuTable
        menus={menus}
        categories={["Semua", ...categoryOptions]}
        recipes={recipes}
        onToggleStatus={toggleMenuStatus}
        onDuplicate={duplicateMenu}
        onDelete={deleteMenu}
      />

      <p className="mt-5 text-center text-[10px] font-medium text-[#9b897d]">
        {demo
          ? "Data contoh Kedai Kopi Senja · seluruh KPI, grafik, dan alert dihitung dari transaksi & jurnal SAK EMKM"
          : "Semua angka dihitung deterministik dari resep, transaksi kasir, dan kartu stok Moving Weighted Average"}
      </p>

      <AddMenuModal
        key={addOpen ? "open" : "closed"}
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onAdd={addMenu}
        categories={categoryOptions}
        ingredients={ingredients}
        defaultWastePct={settings.wastePct}
        minMargin={settings.minMargin}
        onCreatedAndOpenRecipe={(menuId) =>
          router.push(`/menu?id=${encodeURIComponent(menuId)}`)
        }
      />
    </>
  );
}
