"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Lock,
  Search,
  Store,
  X,
} from "lucide-react";
import { computeSessionMetrics } from "@/lib/store-sessions";
import {
  cn,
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

export function OpenStoreModal({
  ingredients,
  nextShiftNumber,
  onClose,
  onConfirm,
}: {
  ingredients: Ingredient[];
  nextShiftNumber: number;
  onClose: () => void;
  onConfirm: (payload: {
    openingNote?: string;
    flaggedIngredientIds: string[];
  }) => void;
}) {
  const [query, setQuery] = useState("");
  const [flaggedIds, setFlaggedIds] = useState<string[]>([]);
  const [note, setNote] = useState("");

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ingredients;
    return ingredients.filter((i) => i.name.toLowerCase().includes(q));
  }, [ingredients, query]);

  function toggleFlag(id: string) {
    setFlaggedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="open-store-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-brand-deep/35 p-3 backdrop-blur-sm sm:items-center sm:p-5"
    >
      <div className="flex max-h-[90vh] w-full max-w-[600px] flex-col overflow-hidden rounded-[26px] border border-line bg-white shadow-[0_30px_80px_-30px_rgba(28,20,16,0.55)]">
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-tint px-2.5 py-0.5 text-[11.5px] font-bold text-brand-deep">
              <Store size={12} aria-hidden="true" />
              Shift {nextShiftNumber} hari ini
            </span>
            <h2
              id="open-store-title"
              className="mt-1.5 text-[20px] font-extrabold tracking-[-0.025em] text-ink"
            >
              Konfirmasi stok sebelum buka toko
            </h2>
            <p className="mt-0.5 text-[12px] text-[#6b5a50]">
              Cek cepat daftar stok saat ini. Catatan ini disimpan sebagai memori sesi dan tidak menambah log mutasi stok.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela buka toko"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-tint text-[#6b5a50] transition hover:bg-brand-soft hover:text-ink"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {ingredients.length > 6 ? (
            <div className="relative mb-3">
              <Search
                size={14}
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b5a50]"
              />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari bahan..."
                aria-label="Cari bahan untuk konfirmasi stok"
                className="h-10 w-full rounded-full border border-line bg-brand-tint/40 pl-9 pr-3 text-[12px] font-medium text-ink outline-none focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15"
              />
            </div>
          ) : null}

          {ingredients.length === 0 ? (
            <div className="rounded-2xl border border-line bg-[#fdfaf8] p-4 text-[12.5px] text-[#6b5a50]">
              Belum ada bahan di daftar stok. Anda tetap bisa membuka toko dan menambahkan bahan nanti.
            </div>
          ) : (
            <div className="divide-y divide-line/80 rounded-2xl border border-line bg-[#fdfaf8]">
              {filtered.map((item) => {
                const flagged = flaggedIds.includes(item.id);
                const isLow = item.currentStock <= item.minStock;
                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-bold text-ink">
                        {item.name}
                      </p>
                      <p className="text-[11.5px] text-[#6b5a50]">
                        Stok saat ini:{" "}
                        <strong
                          className={cn(
                            "tabular",
                            item.currentStock < 0
                              ? "text-rose-700"
                              : isLow
                                ? "text-amber-800"
                                : "text-ink",
                          )}
                        >
                          {item.currentStock.toLocaleString("id-ID")}{" "}
                          {item.usageUnit}
                        </strong>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleFlag(item.id)}
                      aria-pressed={flagged}
                      className={cn(
                        "inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 text-[11.5px] font-semibold transition",
                        flagged
                          ? "border-amber-400 bg-amber-50 text-amber-900"
                          : "border-line bg-white text-[#6b5a50] hover:bg-brand-tint hover:text-ink",
                      )}
                    >
                      {flagged ? (
                        <>
                          <AlertTriangle size={13} aria-hidden="true" />
                          Ditandai perlu cek
                        </>
                      ) : (
                        <>
                          <Check size={13} aria-hidden="true" />
                          Sesuai
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <label className="mt-4 block">
            <span className="text-[12.5px] font-semibold text-ink">
              Catatan pembuka (opsional)
            </span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: Shift pagi, susu baru datang 2 dus"
              maxLength={240}
              className="mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-[12.5px] font-medium text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-[#fdfaf8] px-5 py-3.5">
          <p className="text-[11.5px] text-[#6b5a50]">
            {flaggedIds.length > 0
              ? `${flaggedIds.length} bahan ditandai untuk dicek nanti.`
              : `${ingredients.length} bahan siap dikonfirmasi.`}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-full border border-line bg-white px-4 text-[12px] font-semibold text-[#6b5a50] transition hover:bg-brand-tint hover:text-ink"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() =>
                onConfirm({
                  openingNote: note.trim() || undefined,
                  flaggedIngredientIds: flaggedIds,
                })
              }
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-brand-deep px-5 text-[12.5px] font-bold text-white transition hover:bg-[#7c2d12]"
            >
              <CheckCircle2 size={15} aria-hidden="true" />
              Konfirmasi &amp; Buka Toko
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CloseStoreModal({
  session,
  sales,
  ingredients,
  movements,
  onClose,
  onConfirm,
}: {
  session: StoreSession;
  sales: SaleRecord[];
  ingredients: Ingredient[];
  movements: StockMovement[];
  onClose: () => void;
  onConfirm: (closingNote?: string) => void;
}) {
  const [note, setNote] = useState("");

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const liveMetrics = useMemo(
    () => computeSessionMetrics(session, sales, ingredients, movements),
    [session, sales, ingredients, movements],
  );
  const usedCount = liveMetrics.closingStock.filter(
    (s) => s.usedInSalesQty > 0,
  ).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="close-store-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-brand-deep/35 p-3 backdrop-blur-sm sm:items-center sm:p-5"
    >
      <div className="w-full max-w-[480px] overflow-hidden rounded-[26px] border border-line bg-white shadow-[0_30px_80px_-30px_rgba(28,20,16,0.55)]">
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11.5px] font-bold text-amber-900">
              <Lock size={12} aria-hidden="true" />
              Shift {session.shiftNumber} · {jakartaDateLabel(session.dateKey)}
            </span>
            <h2
              id="close-store-title"
              className="mt-1.5 text-[20px] font-extrabold tracking-[-0.025em] text-ink"
            >
              Tutup toko sekarang?
            </h2>
            <p className="mt-0.5 text-[12px] text-[#6b5a50]">
              Kasir akan terkunci dan ringkasan pendapatan serta pemakaian stok sesi ini langsung tersimpan.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Batal tutup toko"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-tint text-[#6b5a50] transition hover:bg-brand-soft hover:text-ink"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-line bg-[#fdfaf8] p-3">
              <p className="text-[11px] font-medium text-[#6b5a50]">Transaksi</p>
              <p className="tabular mt-1 text-[16px] font-extrabold text-ink">
                {liveMetrics.summary.saleCount}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-[#fdfaf8] p-3">
              <p className="text-[11px] font-medium text-[#6b5a50]">Omzet bersih</p>
              <p className="tabular mt-1 text-[14px] font-extrabold text-brand-deep">
                {rupiah(liveMetrics.summary.netRevenue)}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-[#fdfaf8] p-3">
              <p className="text-[11px] font-medium text-[#6b5a50]">Bahan dipakai</p>
              <p className="tabular mt-1 text-[16px] font-extrabold text-ink">
                {usedCount}
              </p>
            </div>
          </div>

          <label className="block">
            <span className="text-[12.5px] font-semibold text-ink">
              Catatan penutup (opsional)
            </span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: Laci kas cocok, sisa susu cukup sampai besok"
              maxLength={240}
              className="mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-[12.5px] font-medium text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
          </label>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line bg-[#fdfaf8] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-full border border-line bg-white px-4 text-[12px] font-semibold text-[#6b5a50] transition hover:bg-brand-tint hover:text-ink"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => onConfirm(note.trim() || undefined)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-brand-deep px-5 text-[12.5px] font-bold text-white transition hover:bg-[#7c2d12]"
          >
            <Lock size={14} aria-hidden="true" />
            Tutup Toko &amp; Lihat Ringkasan
          </button>
        </div>
      </div>
    </div>
  );
}

export function SessionSummaryModal({
  session,
  sales,
  ingredients,
  movements,
  isOwner,
  onClose,
}: {
  session: StoreSession;
  sales: SaleRecord[];
  ingredients: Ingredient[];
  movements: StockMovement[];
  isOwner: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const computed = useMemo(() => {
    if (session.status === "closed" && session.summary && session.closingStock) {
      return {
        summary: session.summary,
        closingStock: session.closingStock,
      };
    }
    return computeSessionMetrics(session, sales, ingredients, movements);
  }, [session, sales, ingredients, movements]);

  const { summary, closingStock } = computed;
  const paymentEntries = Object.entries(summary.byPayment).sort(
    (a, b) => b[1] - a[1],
  );
  const flaggedCount = closingStock.filter((item) => item.flagged).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-summary-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-brand-deep/35 p-3 backdrop-blur-sm sm:items-center sm:p-5"
    >
      <div className="flex max-h-[90vh] w-full max-w-[760px] flex-col overflow-hidden rounded-[26px] border border-line bg-white shadow-[0_30px_80px_-30px_rgba(28,20,16,0.55)]">
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-bold",
                  session.status === "open"
                    ? "bg-emerald-50 text-emerald-800"
                    : "bg-brand-tint text-brand-deep",
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    session.status === "open" ? "bg-emerald-600" : "bg-brand",
                  )}
                />
                {session.status === "open" ? "Sedang Buka" : "Selesai"}
              </span>
              <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#6b5a50]">
                <Clock size={12} aria-hidden="true" />
                {jakartaDateLabel(session.dateKey)} · Shift {session.shiftNumber}
              </span>
            </div>
            <h2
              id="session-summary-title"
              className="mt-1.5 text-[20px] font-extrabold tracking-[-0.025em] text-ink"
            >
              Ringkasan Pendapatan &amp; Stok Sesi
            </h2>
            <p className="mt-0.5 text-[12px] text-[#6b5a50]">
              Dibuka {jakartaTimeLabel(session.openedAt)} oleh {session.openedByName}
              {session.closedAt
                ? ` · Ditutup ${jakartaTimeLabel(session.closedAt)} oleh ${session.closedByName ?? session.openedByName}`
                : " · Sesi masih berlangsung"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup ringkasan sesi"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-tint text-[#6b5a50] transition hover:bg-brand-soft hover:text-ink"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Revenue Summary */}
          <div>
            <h3 className="text-[13.5px] font-bold text-ink">
              Ringkasan pendapatan
            </h3>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-line bg-[#fdfaf8] p-3">
                <p className="text-[11px] font-medium text-[#6b5a50]">Omzet bersih</p>
                <p className="tabular mt-1 text-[16px] font-extrabold text-ink">
                  {rupiah(summary.netRevenue)}
                </p>
                <p className="mt-0.5 text-[11px] text-[#6b5a50]">
                  {summary.saleCount} transaksi · {summary.unitsSold} porsi
                </p>
              </div>
              <div className="rounded-xl border border-line bg-[#fdfaf8] p-3">
                <p className="text-[11px] font-medium text-[#6b5a50]">Kas bersih masuk</p>
                <p className="tabular mt-1 text-[16px] font-extrabold text-emerald-800">
                  {rupiah(summary.netCashIn)}
                </p>
                <p className="mt-0.5 text-[11px] text-[#6b5a50]">
                  Potongan MDR {rupiah(summary.mdrTotal)}
                </p>
              </div>
              {isOwner ? (
                <>
                  <div className="rounded-xl border border-line bg-[#fdfaf8] p-3">
                    <p className="text-[11px] font-medium text-[#6b5a50]">Modal bahan (HPP)</p>
                    <p className="tabular mt-1 text-[16px] font-extrabold text-ink">
                      {rupiah(summary.cogsTotal)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6b5a50]">
                      Dari resep terjual
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-brand-tint/60 p-3">
                    <p className="text-[11px] font-medium text-brand-deep">Laba kotor sesi</p>
                    <p className="tabular mt-1 text-[16px] font-extrabold text-brand-deep">
                      {rupiah(summary.grossProfit)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6b5a50]">
                      {summary.voidedCount > 0
                        ? `${summary.voidedCount} transaksi dibatalkan`
                        : "Tidak ada pembatalan"}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="rounded-xl border border-line bg-[#fdfaf8] p-3">
                    <p className="text-[11px] font-medium text-[#6b5a50]">Total diskon</p>
                    <p className="tabular mt-1 text-[16px] font-extrabold text-ink">
                      {rupiah(summary.discountTotal)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-[#fdfaf8] p-3">
                    <p className="text-[11px] font-medium text-[#6b5a50]">Dibatalkan</p>
                    <p className="tabular mt-1 text-[16px] font-extrabold text-ink">
                      {summary.voidedCount} struk
                    </p>
                  </div>
                </>
              )}
            </div>

            {paymentEntries.length > 0 ? (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {paymentEntries.map(([method, amount]) => (
                  <span
                    key={method}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1 text-[12px] font-semibold text-ink"
                  >
                    <span className="text-[#6b5a50]">{method}:</span>
                    <span className="tabular font-bold">{rupiah(amount)}</span>
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          {/* Stock Comparison Table */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[13.5px] font-bold text-ink">
                  Ringkasan stok sesi (memori sesi)
                </h3>
                <p className="text-[11.5px] text-[#6b5a50]">
                  Pemakaian transaksi terhubung langsung ke stok utama. Catatan awal/akhir sesi tidak menambah log mutasi stok.
                </p>
              </div>
              {flaggedCount > 0 ? (
                <Link
                  href="/stok"
                  onClick={onClose}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 text-[11.5px] font-bold text-amber-900 hover:bg-amber-100"
                >
                  <AlertTriangle size={13} aria-hidden="true" />
                  {flaggedCount} bahan ditandai · Cek Stok
                </Link>
              ) : null}
            </div>

            <div className="mt-2.5 overflow-x-auto rounded-2xl border border-line">
              <table className="w-full min-w-[520px] border-separate border-spacing-0 text-left text-[12px]">
                <thead>
                  <tr className="bg-[#fdfaf8] text-[11px] font-bold text-[#6b5a50]">
                    <th className="border-b border-line px-3.5 py-2.5">Bahan</th>
                    <th className="border-b border-line px-3 py-2.5 text-right">
                      Stok awal
                    </th>
                    <th className="border-b border-line px-3 py-2.5 text-right">
                      Terpakai kasir
                    </th>
                    <th className="border-b border-line px-3 py-2.5 text-right">
                      Belanja / koreksi
                    </th>
                    <th className="border-b border-line px-3.5 py-2.5 text-right">
                      Sisa akhir
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {closingStock.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-6 text-center text-[#6b5a50]"
                      >
                        Tidak ada bahan yang tercatat pada sesi ini.
                      </td>
                    </tr>
                  ) : (
                    closingStock.map((row) => (
                      <tr
                        key={row.ingredientId}
                        className="transition hover:bg-brand-tint/40"
                      >
                        <td className="border-b border-line/70 px-3.5 py-2.5 font-semibold text-ink">
                          <span>{row.name}</span>
                          {row.flagged ? (
                            <span className="ml-2 inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                              Perlu cek
                            </span>
                          ) : null}
                        </td>
                        <td className="tabular border-b border-line/70 px-3 py-2.5 text-right text-[#6b5a50]">
                          {row.openingQty.toLocaleString("id-ID")} {row.usageUnit}
                        </td>
                        <td
                          className={cn(
                            "tabular border-b border-line/70 px-3 py-2.5 text-right font-bold",
                            row.usedInSalesQty > 0 ? "text-brand-deep" : "text-[#6b5a50]",
                          )}
                        >
                          {row.usedInSalesQty > 0
                            ? `-${row.usedInSalesQty.toLocaleString("id-ID")} ${row.usageUnit}`
                            : "0"}
                        </td>
                        <td className="tabular border-b border-line/70 px-3 py-2.5 text-right text-[#6b5a50]">
                          {row.otherDeltaQty !== 0
                            ? `${row.otherDeltaQty > 0 ? "+" : ""}${row.otherDeltaQty.toLocaleString("id-ID")} ${row.usageUnit}`
                            : "-"}
                        </td>
                        <td
                          className={cn(
                            "tabular border-b border-line/70 px-3.5 py-2.5 text-right font-bold",
                            row.closingQty < 0 ? "text-rose-700" : "text-ink",
                          )}
                        >
                          {row.closingQty.toLocaleString("id-ID")} {row.usageUnit}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {session.openingNote || session.closingNote ? (
            <div className="rounded-xl border border-line bg-[#fdfaf8] p-3 text-[12px] text-[#6b5a50]">
              {session.openingNote ? (
                <p>
                  <strong className="text-ink">Catatan buka:</strong>{" "}
                  {session.openingNote}
                </p>
              ) : null}
              {session.closingNote ? (
                <p className="mt-1">
                  <strong className="text-ink">Catatan tutup:</strong>{" "}
                  {session.closingNote}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-end border-t border-line bg-[#fdfaf8] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-full bg-brand-deep px-5 text-[12.5px] font-bold text-white transition hover:bg-[#7c2d12]"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
