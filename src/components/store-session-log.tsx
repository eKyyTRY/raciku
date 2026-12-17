"use client";

import { useMemo, useState } from "react";
import {
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { SessionSummaryModal } from "@/components/store-session-modals";
import { computeSessionMetrics } from "@/lib/store-sessions";
import {
  addJakartaDays,
  cn,
  jakartaDateKey,
  jakartaDateLabel,
  jakartaTimeLabel,
  rupiah,
} from "@/lib/utils";
import type {
  Ingredient,
  SaleRecord,
  StockMovement,
  StoreSession,
} from "@/types/racik";

const PAGE_SIZE = 6;

type PeriodFilter = "all" | "today" | "7d" | "30d";
type StatusFilter = "all" | "open" | "closed";
type SortMode = "newest" | "revenue" | "sales";

export function StoreSessionLog({
  sessions,
  sales,
  ingredients,
  movements,
  anchorDate,
  isOwner,
}: {
  sessions: StoreSession[];
  sales: SaleRecord[];
  ingredients: Ingredient[];
  movements: StockMovement[];
  anchorDate?: string;
  isOwner: boolean;
}) {
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState<PeriodFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<SortMode>("newest");
  const [page, setPage] = useState(1);
  const [inspecting, setInspecting] = useState<StoreSession | null>(null);

  const todayKey = anchorDate ?? jakartaDateKey(new Date());

  const enriched = useMemo(() => {
    return sessions.map((session) => {
      const metrics =
        session.status === "closed" && session.summary && session.closingStock
          ? { summary: session.summary, closingStock: session.closingStock }
          : computeSessionMetrics(session, sales, ingredients, movements);
      const usedIngredientsCount = metrics.closingStock.filter(
        (item) => item.usedInSalesQty > 0,
      ).length;
      const flaggedCount = metrics.closingStock.filter((item) => item.flagged).length;

      return {
        session,
        summary: metrics.summary,
        usedIngredientsCount,
        flaggedCount,
        dateLabel: jakartaDateLabel(session.dateKey),
      };
    });
  }, [sessions, sales, ingredients, movements]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const minDate7 = addJakartaDays(todayKey, -6);
    const minDate30 = addJakartaDays(todayKey, -29);

    const list = enriched.filter((row) => {
      if (statusFilter !== "all" && row.session.status !== statusFilter) {
        return false;
      }
      if (period === "today" && row.session.dateKey !== todayKey) return false;
      if (period === "7d" && row.session.dateKey < minDate7) return false;
      if (period === "30d" && row.session.dateKey < minDate30) return false;

      if (!q) return true;
      const hay = [
        row.dateLabel,
        row.session.dateKey,
        `shift ${row.session.shiftNumber}`,
        row.session.openedByName,
        row.session.closedByName ?? "",
        row.session.openingNote ?? "",
        row.session.closingNote ?? "",
        row.session.status === "open" ? "sedang buka" : "selesai",
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    if (sort === "revenue") {
      return [...list].sort(
        (a, b) => b.summary.netRevenue - a.summary.netRevenue,
      );
    }
    if (sort === "sales") {
      return [...list].sort((a, b) => b.summary.saleCount - a.summary.saleCount);
    }
    return [...list].sort((a, b) =>
      b.session.openedAt.localeCompare(a.session.openedAt),
    );
  }, [enriched, query, period, statusFilter, sort, todayKey]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const rows = filtered.slice(startIndex, startIndex + PAGE_SIZE);

  return (
    <>
      <section id="riwayat-sesi" className="card mt-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">
              Riwayat Sesi Toko
            </h2>
            <p className="mt-0.5 text-[12px] text-[#6b5a50]">
              Catatan buka dan tutup toko beserta ringkasan pendapatan dan stok sesi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                size={14}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9b897d]"
              />
              <input
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
                placeholder="Cari sesi, staf..."
                aria-label="Cari riwayat sesi toko"
                className="h-10 w-[165px] rounded-full border border-line bg-brand-tint/60 pl-9 pr-3 text-[12px] font-medium text-ink outline-none transition placeholder:text-[#9b897d] focus:border-[#f5c9a8] focus:bg-white focus:ring-2 focus:ring-[#fbe0cc]/60 sm:w-[195px]"
              />
            </div>

            <div className="relative">
              <select
                value={period}
                onChange={(event) => {
                  setPeriod(event.target.value as PeriodFilter);
                  setPage(1);
                }}
                aria-label="Filter periode sesi"
                className="h-10 appearance-none rounded-full border border-line bg-white pl-3.5 pr-8 text-[12px] font-semibold text-[#6b5a50] outline-none transition hover:bg-brand-tint focus:border-[#f5c9a8]"
              >
                <option value="all">Semua</option>
                <option value="today">Hari Ini</option>
                <option value="7d">7 Hari</option>
                <option value="30d">30 Hari</option>
              </select>
              <ChevronDown
                size={13}
                aria-hidden="true"
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#9b897d]"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setSort((cur) =>
                  cur === "newest"
                    ? "revenue"
                    : cur === "revenue"
                      ? "sales"
                      : "newest",
                );
                setPage(1);
              }}
              className="flex h-10 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-[12px] font-semibold text-[#6b5a50] transition hover:bg-brand-tint hover:text-ink"
            >
              <ArrowUpDown size={13} aria-hidden="true" />
              <span>
                {sort === "newest"
                  ? "Urutkan"
                  : sort === "revenue"
                    ? "Omzet tertinggi"
                    : "Transaksi terbanyak"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusFilter((cur) =>
                  cur === "all" ? "open" : cur === "open" ? "closed" : "all",
                );
                setPage(1);
              }}
              className="flex h-10 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-[12px] font-semibold text-[#6b5a50] transition hover:bg-brand-tint hover:text-ink"
            >
              <SlidersHorizontal size={13} aria-hidden="true" />
              <span>
                {statusFilter === "all"
                  ? "Status"
                  : statusFilter === "open"
                    ? "Sedang Buka"
                    : "Selesai"}
              </span>
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[740px] border-separate border-spacing-0 text-left">
            <thead>
              <tr className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#8a7a6e]">
                <th className="border-b border-line pb-2.5 pr-2">
                  Sesi &amp; Tanggal
                </th>
                <th className="border-b border-line px-2 pb-2.5">
                  Penanggung Jawab
                </th>
                <th className="border-b border-line px-2 pb-2.5 text-right">
                  Transaksi
                </th>
                <th className="border-b border-line px-2 pb-2.5 text-right">
                  Pendapatan
                </th>
                <th className="border-b border-line px-2 pb-2.5 text-right">
                  Stok Terpakai
                </th>
                <th className="border-b border-line px-2 pb-2.5">Status</th>
                <th className="w-24 border-b border-line pb-2.5 pl-2 pr-1 text-right">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-[12.5px] text-[#6b5a50]"
                  >
                    {sessions.length === 0
                      ? "Belum ada sesi buka/tutup toko yang tercatat. Mulai buka toko di halaman Kasir."
                      : "Tidak ada sesi yang cocok dengan pencarian atau filter."}
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const isOpen = row.session.status === "open";
                  return (
                    <tr
                      key={row.session.id}
                      className="text-[12px] transition hover:bg-brand-tint/45"
                    >
                      <td className="border-b border-line/80 py-3 pr-2">
                        <div className="flex items-center gap-3">
                          <span
                            className={cn(
                              "tabular grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[12px] font-extrabold",
                              isOpen
                                ? "bg-emerald-50 text-emerald-800"
                                : "bg-[#ffe8d5] text-brand-deep",
                            )}
                          >
                            S{row.session.shiftNumber}
                          </span>
                          <div className="min-w-0">
                            <p className="font-bold text-ink">
                              {row.dateLabel} · Shift {row.session.shiftNumber}
                            </p>
                            <p className="mt-0.5 text-[11.5px] text-[#6b5a50]">
                              Buka {jakartaTimeLabel(row.session.openedAt)}
                              {row.session.closedAt
                                ? ` · Tutup ${jakartaTimeLabel(row.session.closedAt)}`
                                : " · Masih berlangsung"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="border-b border-line/80 px-2 py-3">
                        <span className="inline-flex rounded-full bg-brand-tint/70 px-2.5 py-1 text-[11.5px] font-semibold text-ink">
                          {row.session.openedByName}
                        </span>
                      </td>
                      <td className="tabular border-b border-line/80 px-2 py-3 text-right font-semibold text-ink">
                        {row.summary.saleCount} struk
                        <span className="block text-[11px] font-normal text-[#6b5a50]">
                          {row.summary.unitsSold} porsi
                        </span>
                      </td>
                      <td className="tabular border-b border-line/80 px-2 py-3 text-right font-bold text-ink">
                        {rupiah(row.summary.netRevenue)}
                      </td>
                      <td className="tabular border-b border-line/80 px-2 py-3 text-right font-semibold text-[#6b5a50]">
                        {row.usedIngredientsCount} bahan
                        {row.flaggedCount > 0 ? (
                          <span className="block text-[10.5px] font-bold text-amber-800">
                            {row.flaggedCount} ditandai
                          </span>
                        ) : null}
                      </td>
                      <td className="border-b border-line/80 px-2 py-3">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-bold",
                            isOpen
                              ? "bg-emerald-50 text-emerald-800"
                              : "bg-[#fff2e6] text-[#c2410c]",
                          )}
                        >
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full",
                              isOpen ? "bg-emerald-600" : "bg-[#ea580c]",
                            )}
                          />
                          {isOpen ? "Sedang Buka" : "Selesai"}
                        </span>
                      </td>
                      <td className="border-b border-line/80 py-3 pl-2 pr-1 text-right">
                        <button
                          type="button"
                          onClick={() => setInspecting(row.session)}
                          aria-label={`Lihat ringkasan ${row.dateLabel} Shift ${row.session.shiftNumber}`}
                          title="Lihat ringkasan pendapatan & stok"
                          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-[11.5px] font-semibold text-[#6b5a50] transition hover:border-brand/40 hover:bg-brand-tint hover:text-brand-deep"
                        >
                          <Eye size={14} aria-hidden="true" />
                          <span>Detail</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#6b5a50]">
          <p className="tabular">
            Menampilkan{" "}
            <strong className="text-ink">
              {filtered.length === 0 ? 0 : startIndex + 1}–
              {Math.min(startIndex + PAGE_SIZE, filtered.length)}
            </strong>{" "}
            dari <strong className="text-ink">{filtered.length}</strong> sesi
          </p>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              aria-label="Halaman sebelumnya"
              className="grid h-9 w-9 place-items-center rounded-full border border-line bg-white text-[#6b5a50] transition hover:bg-brand-tint disabled:opacity-40"
            >
              <ChevronLeft size={15} aria-hidden="true" />
            </button>
            <span className="tabular grid h-9 min-w-9 place-items-center rounded-full bg-brand-deep px-2.5 text-[12px] font-bold text-white">
              {safePage}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              aria-label="Halaman berikutnya"
              className="grid h-9 w-9 place-items-center rounded-full border border-line bg-white text-[#6b5a50] transition hover:bg-brand-tint disabled:opacity-40"
            >
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>

          <p>{PAGE_SIZE} sesi per halaman</p>
        </div>
      </section>

      {inspecting ? (
        <SessionSummaryModal
          session={inspecting}
          sales={sales}
          ingredients={ingredients}
          movements={movements}
          isOwner={isOwner}
          onClose={() => setInspecting(null)}
        />
      ) : null}
    </>
  );
}
