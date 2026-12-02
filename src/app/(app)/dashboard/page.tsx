"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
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
import { useData } from "@/lib/store";
import { categoriesFor } from "@/lib/onboarding";

export default function DashboardPage() {
  const { menus, stock, expenses, settings, sales, demo, addMenu } = useData();
  const [addOpen, setAddOpen] = useState(false);

  const categoryOptions = useMemo(() => {
    const unique = [...new Set(menus.map((menu) => menu.category))];
    return unique.length > 0 ? unique : categoriesFor(settings.category);
  }, [menus, settings.category]);

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#a3938a]">
            {demo
              ? "Data demo · periode November 2026"
              : "Data tersimpan di perangkat ini"}
          </p>
          <h1 className="mt-1 text-[28px] font-extrabold leading-none tracking-[-0.045em] text-ink sm:text-[32px]">
            Dashboard
          </h1>
          <p className="mt-2 text-[11px] font-medium text-muted">
            {settings.name} · ringkasan operasional bulan ini
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="flex h-11 items-center gap-2 rounded-full bg-brand-deep px-4 text-[11.5px] font-bold text-white shadow-[0_16px_30px_-18px_rgba(11,59,58,0.9)] transition hover:bg-[#7c2d12]"
        >
          <Plus size={16} strokeWidth={2.4} />
          Tambah Menu
        </button>
      </div>

      <DashboardKpis menus={menus} stock={stock} expenses={expenses} demo={demo} />

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-[0.95fr_1.12fr_1.08fr]">
        <RadarCard menus={menus} />
        <TopSellersCard menus={menus} stock={stock} />
        <div className="md:col-span-2 xl:col-span-1">
          <SalesCard sales={sales} demo={demo} />
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
        <AttentionCard menus={menus} stock={stock} settings={settings} />
        <InsightCard menus={menus} settings={settings} demo={demo} />
      </div>

      <MenuTable menus={menus} categories={["Semua", ...categoryOptions]} />

      <p className="mt-5 text-center text-[9.5px] font-medium text-[#b3a196]">
        {demo
          ? "Data contoh untuk prototype Racik · HPP dan margin dihitung otomatis"
          : "Semua angka dihitung dari resep dan transaksi yang kamu input"}
      </p>

      <AddMenuModal
        key={addOpen ? "open" : "closed"}
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onAdd={addMenu}
        categories={categoryOptions}
      />
    </>
  );
}
