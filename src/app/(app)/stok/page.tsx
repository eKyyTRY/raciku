"use client";

import { LocalizedNumberInput } from "@/components/localized-number-input";

import { FormDialog } from "@/components/modal-dialog";
import { useDraftGuard } from "@/components/use-draft-guard";

import { useSettlePayable } from "@/components/use-confirmed-actions";

import { useConfirm } from "@/components/confirmation-modal";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  BookOpen,
  Boxes,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  MoreHorizontal,
  PackageCheck,
  Pencil,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  TriangleExclamationPoint,
  Wallet,
  X,
} from "lucide-react";
import {
  daysLeft,
  reorderPoint,
  stockStatus,
  suggestedPurchaseQty,
} from "@/lib/calc";
import {
  effectiveUnitCost,
  recordPurchaseWithReconciliation,
} from "@/lib/engines";
import {
  PURCHASE_UNITS,
  USAGE_UNITS,
  defaultUsageUnitForPurchase,
  inferUnitConversion,
} from "@/lib/units";
import { KpiGrid } from "@/components/kpi-card";
import { useData } from "@/lib/store";
import {
  cn,
  jakartaDateKey,
  jakartaDateLabel,
  jakartaTimeLabel,
  rupiah,
} from "@/lib/utils";
import type { Ingredient, StockMovement } from "@/types/racik";

type ModalState =
  | { mode: "purchase"; item: Ingredient; reconcileHint?: number }
  | { mode: "opname"; ingredientId?: string }
  | { mode: "waste"; item: Ingredient }
  | { mode: "price"; item: Ingredient }
  | { mode: "add" }
  | null;

const MOVEMENT_LABEL: Record<StockMovement["type"], string> = {
  masuk: "Pembelian",
  pakai: "Terpakai",
  waste: "Rusak / susut",
  opname: "Penyesuaian stok",
  reconcile: "Koreksi stok",
  void_restore: "Penjualan dibatalkan",
};

const MOVEMENT_TONE: Record<StockMovement["type"], string> = {
  masuk: "bg-emerald-50 text-emerald-700",
  pakai: "bg-rose-50 text-rose-600",
  waste: "bg-rose-50 text-rose-700",
  opname: "bg-amber-50 text-amber-700",
  reconcile: "bg-sky-50 text-sky-700",
  void_restore: "bg-emerald-50 text-emerald-700",
};

function StatusPill({
  status,
  needsVerification,
}: {
  status: ReturnType<typeof stockStatus>;
  needsVerification: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-bold",
          status === "Aman" && "bg-[#fff2e6] text-[#ea580c]",
          status === "Menipis" && "bg-[#fff4e5] text-[#b45309]",
          status === "Kritis" && "bg-rose-50 text-rose-600",
          status === "Habis" && "bg-[#f1f5f9] text-[#64748b]",
        )}
      >
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            status === "Aman" && "bg-[#f97316]",
            status === "Menipis" && "bg-[#f59e0b]",
            status === "Kritis" && "bg-rose-500",
            status === "Habis" && "bg-[#94a3b8]",
          )}
        />
        {status}
      </span>
      {needsVerification ? (
        <span className="inline-flex items-center rounded-full bg-rose-100 px-2 py-0.5 text-[12px] font-bold text-rose-700">
          Verifikasi
        </span>
      ) : null}
    </div>
  );
}

function StockCardDrawer({
  ingredient,
  movements,
  onClose,
}: {
  ingredient: Ingredient;
  movements: StockMovement[];
  onClose: () => void;
}) {
  const rows = useMemo(
    () =>
      movements
        .filter((m) => m.ingredientId === ingredient.id)
        .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)),
    [movements, ingredient.id],
  );

  const unitCostDisplay =
    ingredient.currentStock > 0 && ingredient.avgUnitCost > 0
      ? ingredient.avgUnitCost
      : ingredient.lastValidAvgCost;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stock-card-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] flex justify-end bg-brand-deep/35 backdrop-blur-sm"
    >
      <div className="flex h-full w-full max-w-[720px] flex-col bg-white shadow-[-20px_0_60px_-20px_rgba(28,20,16,0.35)]">
        <div className="flex items-start justify-between gap-4 border-b border-line p-5">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#6b5a50]">
              Riwayat perubahan stok
            </p>
            <h2
              id="stock-card-title"
              className="mt-1 flex items-center gap-2 text-[20px] font-extrabold tracking-[-0.03em] text-ink"
            >
              <span>{ingredient.emoji}</span>
              <span>{ingredient.name}</span>
            </h2>
            <div className="mt-2 flex flex-wrap gap-2 text-[12px]">
              <span className="rounded-full bg-brand-tint px-3 py-1 font-semibold text-ink">
                Stok:{" "}
                <b className="tabular">
                  {ingredient.currentStock.toLocaleString("id-ID")}{" "}
                  {ingredient.usageUnit}
                </b>
              </span>
              <span className="rounded-full bg-brand-tint px-3 py-1 font-semibold text-ink">
                {ingredient.currentStock > 0 ? "Biaya rata-rata" : "Biaya terakhir"}:{" "}
                <b className="tabular">
                  {rupiah(Math.round(unitCostDisplay))}/{ingredient.usageUnit}
                </b>
              </span>
              <span className="rounded-full bg-brand-tint px-3 py-1 font-semibold text-ink">
                Nilai Persediaan:{" "}
                <b className="tabular">{rupiah(ingredient.inventoryValue)}</b>
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup kartu stok"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-tint text-[#6b5a50] transition hover:bg-brand-soft"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {rows.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line px-4 py-12 text-center text-[12px] text-muted">
              Belum ada mutasi tercatat untuk bahan ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-separate border-spacing-0 text-left">
                <thead>
                  <tr className="text-[12px] font-bold uppercase tracking-[0.08em] text-[#6b5a50]">
                    <th className="border-b border-line pb-2.5">Tanggal</th>
                    <th className="border-b border-line pb-2.5">Tipe</th>
                    <th className="border-b border-line pb-2.5 text-right">
                      Qty
                    </th>
                    <th className="border-b border-line pb-2.5 text-right">
                      Harga/Unit
                    </th>
                    <th className="border-b border-line pb-2.5 text-right">
                      Nilai
                    </th>
                    <th className="border-b border-line pb-2.5 text-right">
                      Saldo
                    </th>
                    <th className="border-b border-line pb-2.5 text-right">
                      Avg Baru
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((mov) => (
                    <tr
                      key={mov.id}
                      className="text-[12px] hover:bg-brand-tint/40"
                    >
                      <td className="border-b border-line/70 py-2.5 align-top">
                        <p className="font-semibold text-ink">
                          {jakartaDateLabel(mov.occurredAt)}
                        </p>
                        <p className="text-[12px] text-muted">
                          {jakartaTimeLabel(mov.occurredAt)}
                        </p>
                      </td>
                      <td className="border-b border-line/70 py-2.5 align-top">
                        <span
                          className={cn(
                            "inline-block rounded-full px-2 py-0.5 text-[12px] font-bold",
                            MOVEMENT_TONE[mov.type],
                          )}
                        >
                          {MOVEMENT_LABEL[mov.type]}
                        </span>
                        <p className="mt-1 max-w-[180px] text-[12px] leading-snug text-muted">
                          {mov.note}
                        </p>
                        {mov.priceVariance !== undefined &&
                        mov.priceVariance !== 0 ? (
                          <p className="mt-0.5 text-[12px] font-bold text-brand-deep">
                            Penyesuaian biaya bahan:{" "}
                            {mov.priceVariance > 0 ? "+" : ""}
                            {rupiah(mov.priceVariance)}
                          </p>
                        ) : null}
                      </td>
                      <td
                        className={cn(
                          "tabular border-b border-line/70 py-2.5 text-right align-top font-bold",
                          mov.qty >= 0 ? "text-emerald-700" : "text-rose-600",
                        )}
                      >
                        {mov.qty > 0 ? "+" : ""}
                        {mov.qty.toLocaleString("id-ID")}
                      </td>
                      <td className="tabular border-b border-line/70 py-2.5 text-right align-top text-[#6b5a50]">
                        {rupiah(Math.round(mov.unitCost))}
                      </td>
                      <td
                        className={cn(
                          "tabular border-b border-line/70 py-2.5 text-right align-top font-semibold",
                          mov.totalValue >= 0
                            ? "text-emerald-700"
                            : "text-rose-600",
                        )}
                      >
                        {mov.totalValue > 0 ? "+" : ""}
                        {rupiah(mov.totalValue)}
                      </td>
                      <td className="tabular border-b border-line/70 py-2.5 text-right align-top font-semibold text-ink">
                        {mov.balanceAfter.toLocaleString("id-ID")}{" "}
                        {ingredient.usageUnit}
                      </td>
                      <td className="tabular border-b border-line/70 py-2.5 text-right align-top text-[#6b5a50]">
                        {mov.avgCostAfter > 0
                          ? rupiah(Math.round(mov.avgCostAfter))
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PurchaseModal({
  item,
  reconcileHint,
  onClose,
  onSubmit,
}: {
  item: Ingredient;
  reconcileHint?: number;
  onClose: () => void;
  onSubmit: (payload: {
    ingredientId: string;
    qtyPurchase: number;
    totalCost: number;
    paymentType: "tunai" | "bank" | "tempo";
    supplierName: string;
    dueDate?: string;
    note?: string;
  }) => { ok: boolean; error?: string };
}) {
  const defaultPacks = useMemo(() => {
    if (reconcileHint && reconcileHint > 0) return reconcileHint;
    if (item.currentStock < 0 && item.conversionFactor > 0) {
      return Math.max(
        1,
        Math.ceil(
          (Math.abs(item.currentStock) + item.minStock) / item.conversionFactor,
        ),
      );
    }
    return Math.max(1, suggestedPurchaseQty(item));
  }, [item, reconcileHint]);

  const [qtyStr, setQtyStr] = useState(String(defaultPacks));
  const [totalCostStr, setTotalCostStr] = useState(
    String(Math.round(defaultPacks * item.purchasePrice)),
  );
  const [paymentType, setPaymentType] = useState<"tunai" | "bank" | "tempo">("tunai");
  const [supplierName, setSupplierName] = useState("Supplier Langganan");
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return jakartaDateKey(d);
  });
  const [note, setNote] = useState(
    item.currentStock < 0 ? "Rekonsiliasi nota susulan" : "",
  );
  const [error, setError] = useState("");

  const qtyNum = Number(qtyStr);
  const totalCostNum = Number(totalCostStr);

  const preview = useMemo(() => {
    if (
      !Number.isFinite(qtyNum) ||
      qtyNum <= 0 ||
      !Number.isFinite(totalCostNum) ||
      totalCostNum < 0
    ) {
      return null;
    }
    try {
      return recordPurchaseWithReconciliation({
        ingredient: item,
        qtyPurchase: qtyNum,
        totalCost: totalCostNum,
        paymentType,
        supplierName,
        dueDate: paymentType === "tempo" ? dueDate : undefined,
        occurredAt: new Date().toISOString(),
        purchaseId: "preview",
        verifications: [],
      });
    } catch {
      return null;
    }
  }, [item, qtyNum, totalCostNum, paymentType, supplierName, dueDate]);

  function handleQtyChange(next: string) {
    const clean = next.replace(/[^\d.]/g, "");
    setQtyStr(clean);
    setError("");
    const n = Number(clean);
    if (Number.isFinite(n) && n > 0) {
      setTotalCostStr(String(Math.round(n * item.purchasePrice)));
    }
  }

  function submit() {
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError("Jumlah belanja harus lebih dari 0.");
      return;
    }
    if (!Number.isFinite(totalCostNum) || totalCostNum < 0) {
      setError("Total nota tidak valid.");
      return;
    }
    if (paymentType === "tempo" && supplierName.trim().length < 2) {
      setError("Nama supplier wajib diisi untuk belanja tempo.");
      return;
    }
    if (paymentType === "tempo" && !dueDate) {
      setError("Tanggal jatuh tempo wajib diisi.");
      return;
    }

    const res = onSubmit({
      ingredientId: item.id,
      qtyPurchase: qtyNum,
      totalCost: totalCostNum,
      paymentType,
      supplierName: supplierName.trim() || "Supplier Umum",
      dueDate: paymentType === "tempo" ? dueDate : undefined,
      note: note.trim() || undefined,
    });
    if (!res.ok) {
      setError(res.error ?? "Gagal mencatat pembelian.");
      return;
    }
    onClose();
  }

  const { dismiss } = useDraftGuard(onClose, qtyStr, totalCostStr, paymentType, supplierName, dueDate, note);

  return (
    <FormDialog titleId="purchase-modal-title" onDismiss={dismiss}>
      <div className="max-h-[92vh] w-full max-w-[460px] overflow-y-auto rounded-[26px] border border-line bg-white p-5 shadow-[0_30px_80px_-30px_rgba(28,20,16,0.55)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#6b5a50]">
              {item.name}
            </p>
            <h2
              id="purchase-modal-title"
              className="mt-1 text-[19px] font-extrabold tracking-[-0.03em] text-ink"
            >
              Belanja Stok{item.currentStock < 0 ? " & Penyesuaian" : ""}
            </h2>
            <p className="mt-1 text-[12px] text-muted">
              Stok sekarang:{" "}
              <b className="tabular text-ink">
                {item.currentStock.toLocaleString("id-ID")} {item.usageUnit}
              </b>{" "}
              · 1 {item.purchaseUnit} = {item.conversionFactor} {item.usageUnit}
            </p>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Tutup"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-tint text-[#6b5a50] transition hover:bg-brand-soft"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
                Jumlah ({item.purchaseUnit})
              </span>
              <LocalizedNumberInput
                inputMode="decimal"
                value={qtyStr}
                onChange={(e) => handleQtyChange(e.target.value)}
                className="tabular mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
                Total Nota (Rp)
              </span>
              <LocalizedNumberInput
                inputMode="numeric"
                value={totalCostStr}
                onChange={(e) => {
                  setTotalCostStr(e.target.value.replace(/[^\d]/g, ""));
                  setError("");
                }}
                className="tabular mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
              />
            </label>
          </div>

          <div>
            <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
              Cara Pembayaran
            </span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setPaymentType("tunai")}
                className={cn(
                  "h-11 rounded-xl border text-[12px] font-bold transition",
                  paymentType === "tunai"
                    ? "border-brand bg-brand-deep text-white"
                    : "border-line bg-white text-[#6b5a50] hover:bg-brand-tint",
                )}
              >
                Kas
              </button>
              <button
                type="button"
                onClick={() => setPaymentType("bank")}
                className={cn(
                  "h-11 rounded-xl border text-[12px] font-bold transition",
                  paymentType === "bank"
                    ? "border-brand bg-brand-deep text-white"
                    : "border-line bg-white text-[#6b5a50] hover:bg-brand-tint",
                )}
              >
                Bank
              </button>
              <button
                type="button"
                onClick={() => setPaymentType("tempo")}
                className={cn(
                  "h-11 rounded-xl border text-[12px] font-bold transition",
                  paymentType === "tempo"
                    ? "border-brand bg-brand-deep text-white"
                    : "border-line bg-white text-[#6b5a50] hover:bg-brand-tint",
                )}
              >
                Tempo
              </button>
            </div>
          </div>

          {paymentType === "tempo" ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="block">
                <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
                  Nama Supplier
                </span>
                <input
                  value={supplierName}
                  onChange={(e) => {
                    setSupplierName(e.target.value);
                    setError("");
                  }}
                  placeholder="PT Sumber Pangan"
                  className="mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
                />
              </label>
              <label className="block">
                <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
                  Jatuh Tempo
                </span>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => {
                    setDueDate(e.target.value);
                    setError("");
                  }}
                  className="mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
                />
              </label>
            </div>
          ) : (
            <label className="block">
              <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
                Supplier (opsional)
              </span>
              <input
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Pasar / Toko langganan"
                className="mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
              />
            </label>
          )}

          <label className="block">
            <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
              Catatan
            </span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Nomor nota / keterangan..."
              className="mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
            />
          </label>

          {preview ? (
            <div
              className={cn(
                "rounded-2xl border p-3.5 text-[12px]",
                item.currentStock < 0
                  ? "border-amber-200 bg-amber-50/70 text-[#7c2d12]"
                  : "border-line bg-brand-tint/60 text-ink",
              )}
            >
              <p className="font-bold">
                {item.currentStock < 0
                  ? "Simulasi Penyesuaian Stok Minus"
                  : "Ringkasan biaya bahan"}
              </p>
              <div className="mt-1.5 space-y-1 text-[12px]">
                <div className="flex justify-between">
                  <span>Tambahan stok</span>
                  <span className="tabular font-bold">
                    +{preview.purchase.qtyUsageAdded.toLocaleString("id-ID")}{" "}
                    {item.usageUnit}
                  </span>
                </div>
                {item.currentStock < 0 ? (
                  <>
                    <div className="flex justify-between">
                      <span>Menutup selisih stok</span>
                      <span className="tabular font-bold">
                        {preview.purchase.reconciledNegativeQty.toLocaleString(
                          "id-ID",
                        )}{" "}
                        {item.usageUnit}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Selisih biaya bahan</span>
                      <span className="tabular font-bold">
                        {preview.priceVariance > 0 ? "+" : ""}
                        {rupiah(preview.priceVariance)}
                      </span>
                    </div>
                  </>
                ) : null}
                <div className="flex justify-between">
                  <span>Saldo &amp; Avg baru</span>
                  <span className="tabular font-bold">
                    {preview.ingredient.currentStock.toLocaleString("id-ID")}{" "}
                    {item.usageUnit} ·{" "}
                    {rupiah(
                      Math.round(
                        preview.ingredient.avgUnitCost > 0
                          ? preview.ingredient.avgUnitCost
                          : preview.ingredient.lastValidAvgCost,
                      ),
                    )}
                    /{item.usageUnit}
                  </span>
                </div>
              </div>
            </div>
          ) : null}

          {error ? (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-600">
              {error}
            </p>
          ) : null}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={dismiss}
              className="h-11 flex-1 rounded-full border border-line bg-white text-[12px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={submit}
              className="h-11 flex-[1.4] rounded-full bg-brand-deep text-[12px] font-bold text-white transition hover:bg-[#7c2d12]"
            >
              Simpan Belanja
            </button>
          </div>
        </div>
      </div>
    </FormDialog>
  );
}

function OpnameModal({
  initialId,
  onClose,
  onSaved,
}: {
  initialId?: string;
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  const { ingredients } = useData();
  const [edited, setEdited] = useState(false);
  const [selectedId, setSelectedId] = useState(initialId ?? "");
  const options = useMemo(
    () => [...ingredients].sort((a, b) => a.name.localeCompare(b.name, "id")),
    [ingredients],
  );
  const item = options.find((ingredient) => ingredient.id === selectedId);

  const { dismiss, discard } = useDraftGuard(onClose, edited);

  return (
    <FormDialog titleId="opname-modal-title" onDismiss={dismiss}>
      <div className="max-h-[90dvh] w-full max-w-[430px] overflow-y-auto rounded-[26px] border border-line bg-white p-5 shadow-[0_30px_80px_-30px_rgba(28,20,16,0.55)]">
        <div className="flex items-center justify-between gap-4">
          <h2 id="opname-modal-title" className="text-[19px] font-extrabold tracking-[-0.03em] text-ink">
            Opname Fisik Stok
          </h2>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Tutup"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-tint text-[#6b5a50] transition hover:bg-brand-soft"
          >
            <X size={18} />
          </button>
        </div>
        <label className="mt-3 block">
          <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-muted">
            Bahan
          </span>
          <select
            value={item?.id ?? ""}
            onChange={async (event) => {
              const nextId = event.target.value;
              if (await discard()) {
                setEdited(false);
                setSelectedId(nextId);
              }
            }}
            disabled={!options.length}
            className="mt-1.5 h-11 w-full truncate rounded-xl border border-line bg-brand-tint/40 px-3.5 text-[13px] font-semibold text-ink outline-none focus:border-brand focus:bg-white"
          >
            <option value="" disabled>Pilih bahan</option>
            {options.map((ingredient) => (
              <option key={ingredient.id} value={ingredient.id}>
                {ingredient.name} ({ingredient.usageUnit})
              </option>
            ))}
          </select>
        </label>
        {!options.length && (
          <p className="mt-3 text-sm text-muted">Tambahkan bahan terlebih dahulu untuk melakukan opname.</p>
        )}
        {item && (
          <div onChangeCapture={() => setEdited(true)}>
            <OpnameForm key={item.id} item={item} onClose={onClose} onCancel={dismiss} onSaved={onSaved} />
          </div>
        )}
      </div>
    </FormDialog>
  );
}

function OpnameForm({
  item,
  onClose,
  onCancel,
  onSaved,
}: {
  item: Ingredient;
  onCancel: () => void;
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  const { recordOpname } = useData();
  const [countedStr, setCountedStr] = useState(
    String(Math.max(0, item.currentStock)),
  );
  const [unitCostStr, setUnitCostStr] = useState(
    String(Math.round(effectiveUnitCost(item))),
  );
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const confirm = useConfirm();
  async function submit() {
    const counted = Number(countedStr);
    if (!countedStr.trim() || !Number.isFinite(counted) || counted < 0) {
      setError("Hasil hitung fisik harus 0 atau lebih.");
      return;
    }
    const costNum =
      item.currentStock < 0 && Number(unitCostStr) > 0
        ? Number(unitCostStr)
        : undefined;
    if (counted !== item.currentStock && !await confirm({
      title: "Sesuaikan stok fisik?",
      description: `Stok ${item.name} berubah dari ${item.currentStock} menjadi ${counted} ${item.usageUnit}. Selisih akan dicatat dalam jurnal.`,
      action: "Simpan opname",
      tone: "warning",
    })) return;
    const res = recordOpname(item.id, counted, costNum, note.trim() || undefined);
    if (!res.ok) {
      setError(res.error ?? "Gagal mencatat opname.");
      return;
    }
    onSaved(item.name);
    onClose();
  }

  return (
    <div className="mt-3 space-y-3">
      <p className="text-[12px] text-muted">
        Stok sistem saat ini{" "}
        <b className="tabular text-ink">
          {item.currentStock.toLocaleString("id-ID")} {item.usageUnit}
        </b>
      </p>
      <label className="block">
        <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
          Hasil Hitung Fisik ({item.usageUnit})
        </span>
        <LocalizedNumberInput
          inputMode="decimal"
          value={countedStr}
          onChange={(e) => {
            setCountedStr(e.target.value.replace(",", ".").replace(/[^\d.]/g, ""));
            setError("");
          }}
          className="tabular mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3.5 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
        />
        <span className="mt-1 block text-[12px] text-muted">
          {item.currentStock < 0
            ? "Menyesuaikan stok dan biaya bahan setelah pemeriksaan."
            : "Selisih kurang dicatat sebagai bahan susut; selisih lebih mengurangi biaya bahan."}
        </span>
      </label>

      {item.currentStock < 0 ? (
        <label className="block">
          <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
            Estimasi Harga Satuan (Rp/{item.usageUnit})
          </span>
          <LocalizedNumberInput
            inputMode="numeric"
            value={unitCostStr}
            onChange={(e) =>
              setUnitCostStr(e.target.value.replace(/[^\d.]/g, ""))
            }
            className="tabular mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3.5 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
          />
        </label>
      ) : null}

      <label className="block">
        <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
          Catatan Opname
        </span>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Misal: Hitung ulang gudang sore"
          className="mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3.5 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
        />
      </label>

      {error ? (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-600">
          {error}
        </p>
      ) : null}

      <div className="flex gap-2.5 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="h-11 flex-1 rounded-full border border-line bg-white text-[12px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
        >
          Batal
        </button>
        <button
          type="button"
          onClick={submit}
          className="h-11 flex-[1.3] rounded-full bg-brand-deep text-[12px] font-bold text-white transition hover:bg-[#7c2d12]"
        >
          Simpan Opname
        </button>
      </div>
    </div>
  );
}

function WasteModal({
  item,
  onClose,
  onSubmit,
}: {
  item: Ingredient;
  onClose: () => void;
  onSubmit: (
    ingredientId: string,
    qtyUsage: number,
    note?: string,
  ) => { ok: boolean; error?: string };
}) {
  const [qtyStr, setQtyStr] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const qtyNum = Number(qtyStr);
  const estLoss =
    Number.isFinite(qtyNum) && qtyNum > 0
      ? Math.round(qtyNum * effectiveUnitCost(item))
      : 0;

  const confirm = useConfirm();
  async function submit() {
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError("Jumlah bahan rusak atau susut harus lebih dari 0.");
      return;
    }
    if (!await confirm({
      title: "Catat bahan rusak atau susut?",
      description: `Stok ${item.name} berkurang ${qtyNum} ${item.usageUnit}. Estimasi kerugian ${rupiah(estLoss)}.`,
      action: "Catat kerugian",
      tone: "warning",
    })) return;
    const res = onSubmit(item.id, qtyNum, note.trim() || undefined);
    if (!res.ok) {
      setError(res.error ?? "Gagal mencatat bahan rusak.");
      return;
    }
    onClose();
  }

  const { dismiss } = useDraftGuard(onClose, qtyStr, note);

  return (
    <FormDialog titleId="waste-modal-title" onDismiss={dismiss}>
      <div className="w-full max-w-[420px] rounded-[26px] border border-line bg-white p-5 shadow-[0_30px_80px_-30px_rgba(28,20,16,0.55)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#6b5a50]">
              {item.name}
            </p>
            <h2
              id="waste-modal-title"
              className="mt-1 text-[19px] font-extrabold tracking-[-0.03em] text-ink"
            >
              Catat Waste / Susut
            </h2>
            <p className="mt-1 text-[12px] text-muted">
              Nilai bahan rusak/tumpah dicatat ke Beban Susut &amp; Waste (6500).
            </p>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Tutup"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-tint text-[#6b5a50] transition hover:bg-brand-soft"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <label className="block">
            <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
              Jumlah Susut ({item.usageUnit})
            </span>
            <LocalizedNumberInput
              inputMode="decimal"
              value={qtyStr}
              onChange={(e) => {
                setQtyStr(e.target.value.replace(/[^\d.]/g, ""));
                setError("");
              }}
              placeholder={`Contoh: 250 (${item.usageUnit})`}
              className="tabular mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3.5 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
            />
          </label>

          <label className="block">
            <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
              Alasan / Catatan
            </span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Misal: Basi, tumpah saat racik, kedaluwarsa"
              className="mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3.5 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
            />
          </label>

          {estLoss > 0 ? (
            <div className="rounded-2xl bg-rose-50 px-3.5 py-2.5 text-[12px] font-semibold text-rose-700">
              Estimasi nilai susut:{" "}
              <span className="tabular font-extrabold">{rupiah(estLoss)}</span>
            </div>
          ) : null}

          {error ? (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-600">
              {error}
            </p>
          ) : null}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={dismiss}
              className="h-11 flex-1 rounded-full border border-line bg-white text-[12px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={submit}
              className="h-11 flex-[1.3] rounded-full bg-rose-600 text-[12px] font-bold text-white transition hover:bg-rose-700"
            >
              Catat Waste
            </button>
          </div>
        </div>
      </div>
    </FormDialog>
  );
}

function PriceRefModal({
  item,
  onClose,
  onSubmit,
}: {
  item: Ingredient;
  onClose: () => void;
  onSubmit: (price: number) => void;
}) {
  const [priceStr, setPriceStr] = useState(String(item.purchasePrice));
  const [error, setError] = useState("");

  function submit() {
    const num = Number(priceStr);
    if (!Number.isFinite(num) || num <= 0) {
      setError("Harga referensi harus lebih dari 0.");
      return;
    }
    onSubmit(num);
    onClose();
  }

  const { dismiss } = useDraftGuard(onClose, priceStr);

  return (
    <FormDialog titleId="price-modal-title" onDismiss={dismiss}>
      <div className="w-full max-w-[420px] rounded-[26px] border border-line bg-white p-5 shadow-[0_30px_80px_-30px_rgba(28,20,16,0.55)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#6b5a50]">
              {item.name}
            </p>
            <h2
              id="price-modal-title"
              className="mt-1 text-[19px] font-extrabold tracking-[-0.03em] text-ink"
            >
              Harga Referensi Beli
            </h2>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Tutup"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-tint text-[#6b5a50] transition hover:bg-brand-soft"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <label className="block">
            <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
              Harga Referensi per {item.purchaseUnit} (Rp)
            </span>
            <LocalizedNumberInput
              inputMode="numeric"
              value={priceStr}
              onChange={(e) => {
                setPriceStr(e.target.value.replace(/[^\d]/g, ""));
                setError("");
              }}
              className="tabular mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3.5 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
            />
            <span className="mt-1.5 block text-[12px] leading-relaxed text-muted">
              Digunakan sebagai estimasi saran belanja berikutnya. Nilai stok
              Biaya rata-rata yang sudah tercatat tetap terjaga hingga pembelian baru
              dicatat.
            </span>
          </label>

          {error ? (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-600">
              {error}
            </p>
          ) : null}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={dismiss}
              className="h-11 flex-1 rounded-full border border-line bg-white text-[12px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={submit}
              className="h-11 flex-[1.3] rounded-full bg-brand-deep text-[12px] font-bold text-white transition hover:bg-[#7c2d12]"
            >
              Simpan Harga
            </button>
          </div>
        </div>
      </div>
    </FormDialog>
  );
}

function AddIngredientModal({
  onClose,
  onAdd,
}: {
  onClose: () => void;
  onAdd: (input: {
    name: string;
    purchaseUnit: string;
    usageUnit: string;
    conversionFactor: number;
    purchasePrice: number;
    currentStock: number;
    minStock: number;
    dailyUsage: number;
    leadTimeDays: number;
    safetyStock: number;
  }) => void;
}) {
  const [name, setName] = useState("");
  const [purchaseUnit, setPurchaseUnit] = useState("kg");
  const [usageUnit, setUsageUnit] = useState("g");
  const [customConversionStr, setCustomConversionStr] = useState("1");
  const [priceStr, setPriceStr] = useState("");
  const [stockPurchaseStr, setStockPurchaseStr] = useState("0");
  const [minStr, setMinStr] = useState("0");
  const [error, setError] = useState("");

  const inferred = inferUnitConversion(purchaseUnit, usageUnit);
  const effectiveConversion = inferred.auto
    ? (inferred.factor ?? 1)
    : Number(customConversionStr);

  const stockPurchaseNum = Math.max(0, Number(stockPurchaseStr) || 0);
  const convertedStockPreview =
    Number.isFinite(effectiveConversion) && effectiveConversion > 0
      ? Math.round(stockPurchaseNum * effectiveConversion * 100) / 100
      : 0;

  function handlePurchaseUnitChange(nextPurchase: string) {
    setPurchaseUnit(nextPurchase);
    const suggestedUsage = defaultUsageUnitForPurchase(nextPurchase);
    setUsageUnit(suggestedUsage);
    const nextConv = inferUnitConversion(nextPurchase, suggestedUsage);
    if (!nextConv.auto) {
      setCustomConversionStr("1");
    }
    setError("");
  }

  function handleUsageUnitChange(nextUsage: string) {
    setUsageUnit(nextUsage);
    const nextConv = inferUnitConversion(purchaseUnit, nextUsage);
    if (!nextConv.auto) {
      setCustomConversionStr("1");
    }
    setError("");
  }

  function submit() {
    if (name.trim().length < 2) {
      setError("Nama bahan minimal 2 huruf.");
      return;
    }
    const conv = effectiveConversion;
    const price = Number(priceStr);
    if (!Number.isFinite(conv) || conv <= 0) {
      setError("Isi konversi per satuan beli harus lebih dari 0.");
      return;
    }
    if (!Number.isFinite(price) || price < 0 || priceStr.trim() === "") {
      setError("Harga beli referensi wajib diisi.");
      return;
    }
    const initialStockUsage = Math.max(0, stockPurchaseNum * conv);
    onAdd({
      name: name.trim(),
      purchaseUnit: purchaseUnit.trim() || "unit",
      usageUnit: usageUnit.trim() || "unit",
      conversionFactor: conv,
      purchasePrice: price,
      currentStock: initialStockUsage,
      minStock: Math.max(0, Number(minStr) || 0),
      // Pemakaian/hari menunggu data pemakaian nyata dari transaksi kasir
      dailyUsage: 0,
      leadTimeDays: 1,
      safetyStock: 0,
    });
    onClose();
  }

  const { dismiss } = useDraftGuard(onClose, name, purchaseUnit, usageUnit, customConversionStr, priceStr, stockPurchaseStr, minStr);

  return (
    <FormDialog titleId="add-ing-title" onDismiss={dismiss}>
      <div className="max-h-[92vh] w-full max-w-[480px] overflow-y-auto rounded-[26px] border border-line bg-white p-5 shadow-[0_30px_80px_-30px_rgba(28,20,16,0.55)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#6b5a50]">
              Master Bahan Baku
            </p>
            <h2
              id="add-ing-title"
              className="mt-1 text-[19px] font-extrabold tracking-[-0.03em] text-ink"
            >
              Tambah Bahan Baru
            </h2>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Tutup"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-tint text-[#6b5a50] transition hover:bg-brand-soft"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 space-y-3.5">
          <label className="block">
            <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
              Nama Bahan
            </span>
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError("");
              }}
              placeholder="Misal: Gula Pasir, Susu UHT, Telur Ayam"
              className="mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3.5 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
                Satuan Beli
              </span>
              <select
                value={purchaseUnit}
                onChange={(e) => handlePurchaseUnitChange(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3 text-[12px] font-semibold text-ink outline-none focus:border-brand focus:bg-white"
              >
                {PURCHASE_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
                Satuan Pakai di Resep
              </span>
              <select
                value={usageUnit}
                onChange={(e) => handleUsageUnitChange(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3 text-[12px] font-semibold text-ink outline-none focus:border-brand focus:bg-white"
              >
                {USAGE_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="rounded-2xl border border-line bg-[#fdfaf8] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-bold text-ink">
                Konversi Satuan
              </span>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[12px] font-bold",
                  inferred.auto
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-amber-50 text-amber-800",
                )}
              >
                {inferred.auto ? "Otomatis" : "Kemasan Kustom"}
              </span>
            </div>
            {inferred.auto ? (
              <p className="mt-1.5 text-[12px] font-semibold text-brand-deep">
                {inferred.hint}
              </p>
            ) : (
              <div className="mt-2 flex items-center gap-2">
                <span className="text-[12px] font-semibold text-[#6b5a50]">
                  1 {purchaseUnit} =
                </span>
                <LocalizedNumberInput
                  inputMode="decimal"
                  aria-label="Isi konversi per satuan beli"
                  value={customConversionStr}
                  onChange={(e) =>
                    setCustomConversionStr(
                      e.target.value.replace(/[^\d.]/g, ""),
                    )
                  }
                  placeholder="Misal: 500"
                  className="tabular h-10 w-24 rounded-xl border border-line bg-white px-3 text-right text-[12px] font-bold text-ink outline-none focus:border-brand"
                />
                <span className="text-[12px] font-semibold text-[#6b5a50]">
                  {usageUnit}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
                Harga per {purchaseUnit} (Rp)
              </span>
              <LocalizedNumberInput
                inputMode="numeric"
                value={priceStr}
                onChange={(e) => {
                  setPriceStr(e.target.value.replace(/[^\d]/g, ""));
                  setError("");
                }}
                placeholder="Misal: 18000"
                className="tabular mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
                Stok Awal ({purchaseUnit})
              </span>
              <LocalizedNumberInput
                inputMode="decimal"
                value={stockPurchaseStr}
                onChange={(e) =>
                  setStockPurchaseStr(e.target.value.replace(/[^\d.]/g, ""))
                }
                placeholder="0"
                className="tabular mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
              />
              <span className="mt-1 block text-[12px] text-muted">
                Masuk kartu stok:{" "}
                <b className="tabular text-ink">
                  {convertedStockPreview.toLocaleString("id-ID")} {usageUnit}
                </b>
              </span>
            </label>
          </div>

          <label className="block">
            <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
              Batas Peringatan Stok Menipis ({usageUnit}) — Opsional
            </span>
            <LocalizedNumberInput
              inputMode="numeric"
              value={minStr}
              onChange={(e) => setMinStr(e.target.value.replace(/[^\d.]/g, ""))}
              placeholder="0 (kosongkan jika belum perlu)"
              className="tabular mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
            />
          </label>

          <div className="rounded-xl border border-line bg-brand-tint/40 px-3 py-2.5 text-[12px] leading-relaxed text-[#6b5a50]">
            <strong className="font-bold text-ink">
              Pemakaian harian dihitung otomatis:
            </strong>{" "}
            Raciku menghitung pemakaian harian dan memberi saran belanja dari
            catatan penjualan.
          </div>

          {error ? (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-600">
              {error}
            </p>
          ) : null}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={dismiss}
              className="h-11 flex-1 rounded-full border border-line bg-white text-[12px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={submit}
              className="h-11 flex-[1.3] rounded-full bg-brand-deep text-[12px] font-bold text-white transition hover:bg-[#7c2d12]"
            >
              Tambah Bahan
            </button>
          </div>
        </div>
      </div>
    </FormDialog>
  );
}

export default function StokPage() {
  const {
    ingredients,
    stockMovements,
    purchases,
    verifications,
    recordPurchase,
    recordWaste,
    updateStockPrice,
    addIngredient,
    deleteIngredient,
    role,
    permissions,
  } = useData();

  const [query, setQuery] = useState("");
  const [logQuery, setLogQuery] = useState("");
  const [logType, setLogType] = useState<string>("all");
  const [logSort, setLogSort] = useState<"newest" | "value" | "qty">("newest");
  const [logPage, setLogPage] = useState(1);
  const [purchasedBatch, setPurchasedBatch] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeTone, setNoticeTone] = useState<"success" | "error">("success");
  const [modal, setModal] = useState<ModalState>(null);
  const pay = useSettlePayable(showNotice);
  const confirm = useConfirm();
  const [paymentAccount, setPaymentAccount] = useState<"1100" | "1110">("1100");
  const [stockCardIngredient, setStockCardIngredient] =
    useState<Ingredient | null>(null);

  const isOwner = role === "owner";
  const canPurchase = isOwner || permissions.recordStockPurchase;
  const canOpnameOrWaste = isOwner || permissions.recordStockOpnameAndWaste;

  const [openAction, setOpenAction] = useState<{
    item: Ingredient;
    top: number;
    right: number;
    openUpward: boolean;
  } | null>(null);
  const actionMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openAction) return;
    function handleOutside(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-stok-action-trigger]")) return;
      if (actionMenuRef.current && !actionMenuRef.current.contains(target)) {
        setOpenAction(null);
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenAction(null);
    }
    function handleScrollOrResize() {
      setOpenAction(null);
    }
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [openAction]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return ingredients.filter(
      (item) =>
        !needle ||
        item.name.toLowerCase().includes(needle) ||
        item.purchaseUnit.toLowerCase().includes(needle),
    );
  }, [ingredients, query]);

  const LOG_PAGE_SIZE = 8;
  const filteredMovements = useMemo(() => {
    const ingMap = new Map(ingredients.map((i) => [i.id, i]));
    const q = logQuery.trim().toLowerCase();
    const list = stockMovements.filter((mov) => {
      if (logType !== "all" && mov.type !== logType) return false;
      if (!q) return true;
      const ingName = ingMap.get(mov.ingredientId)?.name ?? mov.ingredientId;
      const hay = [
        ingName,
        mov.note,
        MOVEMENT_LABEL[mov.type],
        jakartaDateLabel(mov.occurredAt),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
    if (logSort === "value") {
      return [...list].sort(
        (a, b) => Math.abs(b.totalValue) - Math.abs(a.totalValue),
      );
    }
    if (logSort === "qty") {
      return [...list].sort((a, b) => Math.abs(b.qty) - Math.abs(a.qty));
    }
    return list;
  }, [stockMovements, ingredients, logQuery, logType, logSort]);

  const logTotalPages = Math.max(
    1,
    Math.ceil(filteredMovements.length / LOG_PAGE_SIZE),
  );
  const safeLogPage = Math.min(logPage, logTotalPages);
  const logStartIndex = (safeLogPage - 1) * LOG_PAGE_SIZE;
  const pagedMovements = filteredMovements.slice(
    logStartIndex,
    logStartIndex + LOG_PAGE_SIZE,
  );

  const critical = useMemo(
    () => ingredients.filter((item) => stockStatus(item) !== "Aman"),
    [ingredients],
  );

  const totalValue = useMemo(
    () => ingredients.reduce((total, item) => total + item.inventoryValue, 0),
    [ingredients],
  );

  const openVerifications = useMemo(
    () => verifications.filter((v) => !v.resolvedAt),
    [verifications],
  );

  const verificationQueue = useMemo(() => {
    const byIngredient = new Map<
      string,
      {
        ingredient: Ingredient;
        shortageTotal: number;
        openItems: typeof openVerifications;
      }
    >();

    for (const ing of ingredients) {
      if (ing.needsVerification || ing.currentStock < 0) {
        byIngredient.set(ing.id, {
          ingredient: ing,
          shortageTotal: Math.max(0, Math.abs(Math.min(0, ing.currentStock))),
          openItems: [],
        });
      }
    }

    for (const v of openVerifications) {
      const ing = ingredients.find((i) => i.id === v.ingredientId);
      if (!ing) continue;
      const existing = byIngredient.get(ing.id) ?? {
        ingredient: ing,
        shortageTotal: Math.max(0, Math.abs(Math.min(0, ing.currentStock))),
        openItems: [],
      };
      existing.openItems.push(v);
      byIngredient.set(ing.id, existing);
    }

    return [...byIngredient.values()];
  }, [ingredients, openVerifications]);

  const unpaidPurchases = useMemo(
    () => purchases.filter((p) => p.status === "belum_lunas"),
    [purchases],
  );

  const totalUnpaidPayables = useMemo(
    () =>
      unpaidPurchases.reduce(
        (sum, p) => sum + Math.max(0, p.totalCost - p.paidAmount),
        0,
      ),
    [unpaidPurchases],
  );

  const suggestions = useMemo(
    () =>
      critical
        .map((item) => {
          const qty = suggestedPurchaseQty(item);
          return {
            item,
            qty,
            cost: qty * item.purchasePrice,
          };
        })
        .filter((entry) => entry.qty > 0),
    [critical],
  );

  const suggestionTotal = useMemo(
    () => suggestions.reduce((total, entry) => total + entry.cost, 0),
    [suggestions],
  );

  function showNotice(msg: string, tone: "success" | "error" = "success") {
    setNoticeTone(tone);
    setNotice(msg);
    window.setTimeout(() => setNotice(""), 4200);
  }

  function recordAllPurchases() {
    let varianceSum = 0;
    for (const entry of suggestions) {
      const res = recordPurchase({
        ingredientId: entry.item.id,
        qtyPurchase: entry.qty,
        totalCost: entry.cost,
        paymentType: "tunai",
        supplierName: "Belanja Harian",
        note: "Pembelian dari saran stok",
      });
      if (res.ok) {
        varianceSum += res.data.priceVariance;
      }
    }
    setPurchasedBatch(true);
    showNotice(
      varianceSum !== 0
        ? `Belanja dicatat. Biaya bahan disesuaikan ${rupiah(varianceSum)}.`
        : "Semua saran belanja tunai berhasil dicatat.",
    );
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-extrabold leading-[1.1] tracking-[-0.03em] text-ink sm:text-[36px]">
            Stok &amp; Pembelian
          </h1>
          <p className="mt-1.5 text-[12.5px] font-medium text-muted">
            Pantau harga bahan, cek sisa stok, catat belanja, dan lihat riwayatnya.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {isOwner ? (
            <button
              type="button"
              onClick={() => setModal({ mode: "add" })}
              className="flex h-11 items-center gap-2 rounded-full border border-line bg-white px-4 text-[12px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
            >
              <Plus size={15} />
              Tambah Bahan
            </button>
          ) : null}
          {canOpnameOrWaste ? (
            <button
              type="button"
              onClick={() => setModal({ mode: "opname" })}
              className="flex h-11 items-center gap-2 rounded-full bg-brand-deep px-4 text-[12px] font-bold text-white transition hover:bg-[#7c2d12]"
            >
              <PackageCheck size={15} />
              Opname Fisik
            </button>
          ) : null}
          {!isOwner && !canPurchase && !canOpnameOrWaste ? (
            <span className="inline-flex h-11 items-center rounded-full border border-line bg-white px-4 text-[12px] font-bold text-[#6b5a50]">
              Akses Kasir · Baca Saja
            </span>
          ) : null}
        </div>
      </div>

      {notice ? (
        <div
          role={noticeTone === "error" ? "alert" : "status"}
          className={cn(
            "mt-4 rounded-2xl border px-4 py-3 text-[12px] font-semibold",
            noticeTone === "error"
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800",
          )}
        >
          {notice}
        </div>
      ) : null}

      {verificationQueue.length > 0 ? (
        <section className="mt-4 rounded-[20px] border border-rose-200 bg-rose-50/80 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-600 text-white">
                <TriangleExclamationPoint size={18} />
              </span>
              <div>
                <h2 className="text-[15px] font-extrabold text-rose-900">
                  Perlu Verifikasi Nota/Opname ({verificationQueue.length} bahan)
                </h2>
                <p className="mt-0.5 text-[12px] text-rose-800">
                  Kasir tetap berjalan saat stok sistem minus memakai estimasi{" "}
                  <span className="font-bold">last valid average cost</span>.
                  Catat nota belanja atau hitung stok fisik untuk menutup
                  selisih biaya bahan.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-3 grid gap-2.5 md:grid-cols-2">
            {verificationQueue.map((entry) => {
              const suggestedPacks = Math.max(
                1,
                Math.ceil(
                  (entry.shortageTotal + entry.ingredient.minStock) /
                    Math.max(1, entry.ingredient.conversionFactor),
                ),
              );
              return (
                <div
                  key={entry.ingredient.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-rose-200/80 bg-white p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[16px]"
                        style={{ backgroundColor: entry.ingredient.tint }}
                      >
                        {entry.ingredient.emoji}
                      </span>
                      <div>
                        <p className="text-[12px] font-bold text-ink">
                          {entry.ingredient.name}
                        </p>
                        <p className="text-[12px] text-rose-700">
                          Stok sistem:{" "}
                          <b className="tabular">
                            {entry.ingredient.currentStock.toLocaleString(
                              "id-ID",
                            )}{" "}
                            {entry.ingredient.usageUnit}
                          </b>{" "}
                          · Est. biaya{" "}
                          <b className="tabular">
                            {rupiah(
                              Math.round(entry.ingredient.lastValidAvgCost),
                            )}
                            /{entry.ingredient.usageUnit}
                          </b>
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[12px] font-bold text-rose-700">
                      {entry.openItems.length} antrean
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {canPurchase ? (
                      <button
                        type="button"
                        onClick={() =>
                          setModal({
                            mode: "purchase",
                            item: entry.ingredient,
                            reconcileHint: suggestedPacks,
                          })
                        }
                        className="h-11 flex-1 rounded-full bg-brand-deep px-3.5 text-[12px] font-bold text-white transition hover:bg-[#7c2d12]"
                      >
                        Catat Nota Belanja
                      </button>
                    ) : null}
                    {canOpnameOrWaste ? (
                      <button
                        type="button"
                        onClick={() =>
                          setModal({ mode: "opname", ingredientId: entry.ingredient.id })
                        }
                        className="h-11 rounded-full border border-line bg-white px-3.5 text-[12px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
                      >
                        Opname Fisik
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <KpiGrid
        items={[
          {
            label: "Total bahan",
            value: `${ingredients.length} bahan`,
            note: `${verificationQueue.length} perlu verifikasi`,
            icon: Boxes,
          },
          {
            label: "Perlu perhatian",
            value: `${critical.length} bahan`,
            note: "Mendekati batas minimum",
            icon: TriangleExclamationPoint,
          },
          {
            label: "Valuasi Persediaan",
            value: rupiah(totalValue),
            note: "Dari harga pembelian",
            icon: Wallet,
          },
          {
            label: "Utang Supplier",
            value: rupiah(totalUnpaidPayables),
            note: `${unpaidPurchases.length} nota belum lunas`,
            icon: ShoppingCart,
          },
        ]}
      />

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_320px]">
        <section className="card min-w-0 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">
                Daftar Bahan &amp; Nilai Persediaan
              </h2>
              <p className="mt-0.5 text-[12px] text-muted">
                Klik ikon kartu stok pada tiap baris untuk melihat mutasi
                                sebelumnya.
              </p>
            </div>
            <div className="relative w-full sm:w-[220px]">
              <Search
                size={14}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b5a50]"
              />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari bahan..."
                className="h-11 w-full rounded-full border border-line bg-brand-tint/60 pl-9 pr-3 text-[12px] font-medium text-ink outline-none transition placeholder:text-[#8a7a6e] focus:border-brand focus:bg-white"
              />
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] border-separate border-spacing-0 text-left">
              <thead>
                <tr className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#6b5a50]">
                  <th className="border-b border-line pb-2.5 pr-2">Bahan</th>
                  <th className="border-b border-line px-2 pb-2.5 text-right">
                    Stok
                  </th>
                  <th className="border-b border-line px-2 pb-2.5 text-right">
                    Harga Avg
                  </th>
                  <th className="border-b border-line px-2 pb-2.5 text-right">
                    Nilai Stok
                  </th>
                  <th className="border-b border-line px-2 pb-2.5 text-right">
                    Cukup
                  </th>
                  <th className="border-b border-line px-2 pb-2.5 text-right">
                    Min. Stok
                  </th>
                  <th className="border-b border-line px-2 pb-2.5">Status</th>
                  <th className="w-[108px] border-b border-line pb-2.5 pl-2 pr-1 text-right">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const status = stockStatus(item);
                  const days = daysLeft(item);
                  const isNeg = item.currentStock < 0;
                  const unitAvg =
                    item.currentStock > 0 && item.avgUnitCost > 0
                      ? item.avgUnitCost
                      : item.lastValidAvgCost;
                  const actionOpen = openAction?.item.id === item.id;

                  return (
                    <tr
                      key={item.id}
                      className="text-[12px] transition hover:bg-brand-tint/50"
                    >
                      <td className="border-b border-line/80 py-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[16px]"
                            style={{ backgroundColor: item.tint }}
                          >
                            {item.emoji}
                          </span>
                          <div>
                            <p className="text-[12px] font-bold text-ink">
                              {item.name}
                            </p>
                            <p className="mt-0.5 text-[12px] text-muted">
                              1 {item.purchaseUnit} = {item.conversionFactor}{" "}
                              {item.usageUnit} · Ref {rupiah(item.purchasePrice)} ·{" "}
                              {item.dailyUsage > 0
                                ? `Pakai ${item.dailyUsage.toLocaleString("id-ID")} ${item.usageUnit}/hari`
                                : "Pakai/hari menunggu data nyata"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td
                        className={cn(
                          "tabular border-b border-line/80 py-3 text-right font-bold",
                          isNeg ? "text-rose-600" : "text-ink",
                        )}
                      >
                        {item.currentStock.toLocaleString("id-ID")}{" "}
                        {item.usageUnit}
                      </td>
                      <td className="tabular border-b border-line/80 py-3 text-right text-[#6b5a50]">
                        <span>{rupiah(Math.round(unitAvg))}</span>
                        <span className="block text-[12px] text-muted">
                          {item.currentStock > 0 ? "Avg" : "Last valid"}
                        </span>
                      </td>
                      <td
                        className={cn(
                          "tabular border-b border-line/80 py-3 text-right font-semibold",
                          item.inventoryValue < 0
                            ? "text-rose-600"
                            : "text-ink",
                        )}
                      >
                        {rupiah(item.inventoryValue)}
                      </td>
                      <td className="border-b border-line/80 py-3 text-right">
                        <span
                          className={cn(
                            "tabular font-bold",
                            days === null
                              ? "text-[12px] font-medium text-muted"
                              : days <= 2
                                ? "text-rose-600"
                                : "text-[#6b5a50]",
                          )}
                        >
                          {days === null ? "Menunggu data" : `${days} hari`}
                        </span>
                      </td>
                      <td className="tabular border-b border-line/80 py-3 text-right text-[#6b5a50]">
                        {item.dailyUsage <= 0 && reorderPoint(item) === 0 ? (
                          <span className="text-[12px] font-medium text-muted">
                            Menunggu data
                          </span>
                        ) : (
                          reorderPoint(item).toLocaleString("id-ID")
                        )}
                      </td>
                      <td className="border-b border-line/80 py-3 pl-4">
                        <StatusPill
                          status={status}
                          needsVerification={item.needsVerification}
                        />
                      </td>
                      <td className="border-b border-line/80 py-2.5 pl-2 pr-1 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {canPurchase ? (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenAction(null);
                                setModal({ mode: "purchase", item });
                              }}
                              className="h-8 rounded-full bg-brand-deep px-3 text-[12px] font-bold text-white transition hover:bg-[#7c2d12]"
                            >
                              Belanja
                            </button>
                          ) : null}

                          <button
                            type="button"
                            data-stok-action-trigger
                            onClick={(event) => {
                              if (actionOpen) {
                                setOpenAction(null);
                                return;
                              }
                              const rect =
                                event.currentTarget.getBoundingClientRect();
                              const openUpward =
                                window.innerHeight - rect.bottom < 210;
                              setOpenAction({
                                item,
                                top: openUpward ? rect.top - 6 : rect.bottom + 6,
                                right: Math.max(12, window.innerWidth - rect.right),
                                openUpward,
                              });
                            }}
                            aria-label={`Aksi lainnya untuk ${item.name}`}
                            aria-expanded={actionOpen}
                            title="Aksi lainnya"
                            className={cn(
                              "grid h-8 w-8 place-items-center rounded-full border transition",
                              actionOpen
                                ? "border-brand bg-brand-tint text-brand-deep"
                                : "border-line bg-white text-[#6b5a50] hover:bg-brand-tint hover:text-ink",
                            )}
                          >
                            <MoreHorizontal size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {ingredients.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-10 text-center text-[12px] text-muted"
                    >
                      Belum ada bahan baku. Klik &ldquo;Tambah Bahan&rdquo;
                      untuk mulai mencatat stok.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="space-y-4">
          <section className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-ink">
                Saran Beli Besok
              </h2>
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[12px] font-bold text-amber-700">
                {suggestions.length} bahan
              </span>
            </div>

            {purchasedBatch ? (
              <div className="mt-5 grid place-items-center rounded-2xl bg-emerald-50 px-4 py-7 text-center">
                <Check size={26} className="text-emerald-600" />
                <p className="mt-2 text-[12px] font-bold text-emerald-800">
                  Pembelian batch dicatat
                </p>
                <p className="mt-1 text-[12px] text-emerald-700">
                  Biaya bahan, catatan transaksi, dan biaya resep diperbarui.
                </p>
              </div>
            ) : (
              <>
                <div className="mt-3 space-y-2">
                  {suggestions.map((entry) => (
                    <div
                      key={entry.item.id}
                      className="rounded-2xl bg-brand-tint/60 p-3"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-[15px]">
                          {entry.item.emoji}
                        </span>
                        <p className="flex-1 text-[12px] font-bold text-ink">
                          {entry.item.name}
                        </p>
                        <p className="text-[12px] font-bold text-brand">
                          {entry.qty} {entry.item.purchaseUnit}
                        </p>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[12px] text-muted">
                        <span>Estimasi nota</span>
                        <span className="tabular font-semibold text-ink">
                          {rupiah(entry.cost)}
                        </span>
                      </div>
                      {canPurchase ? (
                        <button
                          type="button"
                          onClick={() =>
                            setModal({
                              mode: "purchase",
                              item: entry.item,
                              reconcileHint: entry.qty,
                            })
                          }
                          className="mt-2 h-11 w-full rounded-full border border-line bg-white text-[12px] font-bold text-[#6b5a50] transition hover:border-brand/40 hover:text-brand"
                        >
                          Atur Nota / Belanja Tempo
                        </button>
                      ) : null}
                    </div>
                  ))}
                  {suggestions.length === 0 ? (
                    <p className="rounded-2xl bg-emerald-50 px-3 py-4 text-center text-[12px] font-semibold text-emerald-700">
                      Semua bahan masih cukup.
                    </p>
                  ) : null}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-[12px]">
                  <span className="font-semibold text-muted">
                    Total estimasi
                  </span>
                  <span className="tabular font-extrabold text-brand">
                    {rupiah(suggestionTotal)}
                  </span>
                </div>

                {canPurchase ? (
                  <button
                    type="button"
                    onClick={recordAllPurchases}
                    disabled={suggestions.length === 0}
                    className="mt-3 h-11 w-full rounded-full bg-brand-deep text-[12px] font-bold text-white transition hover:bg-[#7c2d12] disabled:opacity-40"
                  >
                    Catat Semua Belanja (Tunai)
                  </button>
                ) : null}
              </>
            )}

            <div className="mt-4 rounded-2xl bg-[#fff7ed] p-3 text-[12px] leading-relaxed text-[#9a3412]">
              Saran belanja memakai pemakaian harian, waktu pengiriman, dan
              stok cadangan. Belanja tempo masuk daftar tagihan.
            </div>
          </section>

          <section className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-ink">
                Utang Supplier
              </h2>
              <span className="rounded-full bg-brand-tint px-2.5 py-1 text-[12px] font-bold text-brand">
                {unpaidPurchases.length} nota
              </span>
            </div>

            {unpaidPurchases.length > 0 ? (
              <label className="mt-3 flex items-center justify-between gap-3 text-[12px] font-semibold text-[#6b5a50]">
                Bayar dari
                <select
                  value={paymentAccount}
                  onChange={(event) => setPaymentAccount(event.target.value as "1100" | "1110")}
                  className="h-10 rounded-xl border border-line bg-white px-3 text-[12px] text-ink"
                >
                  <option value="1100">Kas</option>
                  <option value="1110">Bank</option>
                </select>
              </label>
            ) : null}

            {unpaidPurchases.length === 0 ? (
              <p className="mt-3 rounded-2xl border border-dashed border-line px-3 py-6 text-center text-[12px] text-muted">
                Tidak ada utang belanja stok yang belum lunas.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {unpaidPurchases.map((pur) => {
                  const remaining = Math.max(0, pur.totalCost - pur.paidAmount);
                  return (
                    <div
                      key={pur.id}
                      className="rounded-2xl border border-line bg-brand-tint/40 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[12px] font-bold text-ink">
                            {pur.supplierName}
                          </p>
                          <p className="text-[12px] text-muted">
                            {pur.ingredientName} ·{" "}
                            {pur.dueDate
                              ? `Jatuh tempo ${jakartaDateLabel(pur.dueDate)}`
                              : "Tanpa jatuh tempo"}
                          </p>
                        </div>
                        <p className="tabular text-[12px] font-extrabold text-rose-600">
                          {rupiah(remaining)}
                        </p>
                      </div>
                      {isOwner ? (
                        <button
                          type="button"
                          onClick={() => pay("purchase", pur.id, pur.supplierName + " · " + pur.ingredientName, remaining, paymentAccount)}
                          className="mt-2.5 h-11 w-full rounded-full bg-brand-deep text-[12px] font-bold text-white transition hover:bg-[#7c2d12]"
                        >
                          Bayar Utang ({rupiah(remaining)})
                        </button>
                      ) : (
                        <p className="mt-2 text-[12px] font-semibold text-muted">
                          Pelunasan utang hanya dapat dilakukan Pemilik.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </aside>
      </div>

      <section className="card mt-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">
              Riwayat Pergerakan Stok
            </h2>
            <p className="mt-0.5 text-[12px] text-muted">
              Catatan perubahan bahan yang terhubung langsung ke stok utama dan laporan.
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
                value={logQuery}
                onChange={(event) => {
                  setLogQuery(event.target.value);
                  setLogPage(1);
                }}
                placeholder="Cari bahan, catatan..."
                aria-label="Cari riwayat pergerakan stok"
                className="h-10 w-[170px] rounded-full border border-line bg-brand-tint/60 pl-9 pr-3 text-[12px] font-medium text-ink outline-none transition placeholder:text-[#9b897d] focus:border-[#f5c9a8] focus:bg-white focus:ring-2 focus:ring-[#fbe0cc]/60 sm:w-[200px]"
              />
            </div>

            <div className="relative">
              <select
                value={logType}
                onChange={(event) => {
                  setLogType(event.target.value);
                  setLogPage(1);
                }}
                aria-label="Filter tipe pergerakan stok"
                className="h-10 appearance-none rounded-full border border-line bg-white pl-3.5 pr-8 text-[12px] font-semibold text-[#6b5a50] outline-none transition hover:bg-brand-tint focus:border-[#f5c9a8]"
              >
                <option value="all">Semua</option>
                <option value="masuk">{MOVEMENT_LABEL.masuk}</option>
                <option value="pakai">{MOVEMENT_LABEL.pakai}</option>
                <option value="opname">{MOVEMENT_LABEL.opname}</option>
                <option value="waste">{MOVEMENT_LABEL.waste}</option>
                <option value="reconcile">{MOVEMENT_LABEL.reconcile}</option>
                <option value="void_restore">{MOVEMENT_LABEL.void_restore}</option>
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
                setLogSort((cur) =>
                  cur === "newest"
                    ? "value"
                    : cur === "value"
                      ? "qty"
                      : "newest",
                );
                setLogPage(1);
              }}
              className="flex h-10 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-[12px] font-semibold text-[#6b5a50] transition hover:bg-brand-tint hover:text-ink"
            >
              <ArrowUpDown size={13} aria-hidden="true" />
              <span>
                {logSort === "newest"
                  ? "Urutkan"
                  : logSort === "value"
                    ? "Nilai terbesar"
                    : "Qty terbesar"}
              </span>
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[740px] border-separate border-spacing-0 text-left">
            <thead>
              <tr className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#8a7a6e]">
                <th className="border-b border-line pb-2.5 pr-2">Bahan &amp; Waktu</th>
                <th className="border-b border-line px-2 pb-2.5">Tipe</th>
                <th className="border-b border-line px-2 pb-2.5">Keterangan</th>
                <th className="border-b border-line px-2 pb-2.5 text-right">Qty</th>
                <th className="border-b border-line px-2 pb-2.5 text-right">
                  Nilai Mutasi
                </th>
                <th className="border-b border-line pb-2.5 pl-2 text-right">
                  Saldo Akhir
                </th>
              </tr>
            </thead>
            <tbody>
              {pagedMovements.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 text-center text-[12.5px] text-muted"
                  >
                    {stockMovements.length === 0
                      ? "Belum ada perubahan stok. Penjualan, pembelian, bahan rusak, dan hitung stok akan muncul di sini."
                      : "Tidak ada catatan stok yang cocok dengan pencarian atau filter."}
                  </td>
                </tr>
              ) : (
                pagedMovements.map((mov) => {
                  const ing = ingredients.find((i) => i.id === mov.ingredientId);
                  return (
                    <tr
                      key={mov.id}
                      className="text-[12px] transition hover:bg-brand-tint/45"
                    >
                      <td className="border-b border-line/80 py-3 pr-2">
                        <p className="font-bold text-ink">
                          {ing?.name ?? mov.ingredientId}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-[#6b5a50]">
                          {jakartaDateLabel(mov.occurredAt)} ·{" "}
                          {jakartaTimeLabel(mov.occurredAt)}
                        </p>
                      </td>
                      <td className="border-b border-line/80 px-2 py-3">
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2.5 py-0.5 text-[11.5px] font-bold",
                            MOVEMENT_TONE[mov.type],
                          )}
                        >
                          {MOVEMENT_LABEL[mov.type]}
                        </span>
                      </td>
                      <td className="border-b border-line/80 px-2 py-3 text-[#6b5a50]">
                        {mov.note}
                      </td>
                      <td
                        className={cn(
                          "tabular border-b border-line/80 px-2 py-3 text-right font-bold",
                          mov.qty >= 0 ? "text-emerald-700" : "text-rose-600",
                        )}
                      >
                        {mov.qty > 0 ? "+" : ""}
                        {mov.qty.toLocaleString("id-ID")} {ing?.usageUnit ?? ""}
                      </td>
                      <td
                        className={cn(
                          "tabular border-b border-line/80 px-2 py-3 text-right font-semibold",
                          mov.totalValue >= 0
                            ? "text-emerald-700"
                            : "text-rose-600",
                        )}
                      >
                        {mov.totalValue > 0 ? "+" : ""}
                        {rupiah(mov.totalValue)}
                      </td>
                      <td className="tabular border-b border-line/80 py-3 pl-2 text-right font-bold text-ink">
                        {mov.balanceAfter.toLocaleString("id-ID")}{" "}
                        {ing?.usageUnit ?? ""}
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
              {filteredMovements.length === 0 ? 0 : logStartIndex + 1}–
              {Math.min(logStartIndex + LOG_PAGE_SIZE, filteredMovements.length)}
            </strong>{" "}
            dari <strong className="text-ink">{filteredMovements.length}</strong>{" "}
            catatan
          </p>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLogPage((p) => Math.max(1, p - 1))}
              disabled={safeLogPage <= 1}
              aria-label="Halaman riwayat stok sebelumnya"
              className="grid h-9 w-9 place-items-center rounded-full border border-line bg-white text-[#6b5a50] transition hover:bg-brand-tint disabled:opacity-40"
            >
              <ChevronLeft size={15} aria-hidden="true" />
            </button>
            <span className="tabular grid h-9 min-w-9 place-items-center rounded-full bg-brand-deep px-2.5 text-[12px] font-bold text-white">
              {safeLogPage}
            </span>
            <button
              type="button"
              onClick={() => setLogPage((p) => Math.min(logTotalPages, p + 1))}
              disabled={safeLogPage >= logTotalPages}
              aria-label="Halaman riwayat stok berikutnya"
              className="grid h-9 w-9 place-items-center rounded-full border border-line bg-white text-[#6b5a50] transition hover:bg-brand-tint disabled:opacity-40"
            >
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>

          <p>{LOG_PAGE_SIZE} catatan per halaman</p>
        </div>
      </section>

      {modal?.mode === "purchase" ? (
        <PurchaseModal
          item={modal.item}
          reconcileHint={modal.reconcileHint}
          onClose={() => setModal(null)}
          onSubmit={(payload) => {
            const res = recordPurchase(payload);
            if (res.ok) {
              setPurchasedBatch(false);
              showNotice(
                res.data.priceVariance !== 0
                  ? `Belanja ${modal.item.name} dicatat dan stok minus diperiksa (selisih biaya ${rupiah(res.data.priceVariance)}).`
                  : `Belanja ${modal.item.name} berhasil dicatat.`,
              );
              return { ok: true };
            }
            return { ok: false, error: res.error };
          }}
        />
      ) : null}

      {modal?.mode === "opname" ? (
        <OpnameModal
          initialId={modal.ingredientId}
          onClose={() => setModal(null)}
          onSaved={(name) => showNotice(`Opname fisik ${name} berhasil dicatat.`)}
        />
      ) : null}

      {modal?.mode === "waste" ? (
        <WasteModal
          item={modal.item}
          onClose={() => setModal(null)}
          onSubmit={(id, qty, noteText) => {
            const res = recordWaste(id, qty, noteText);
            if (res.ok) {
              showNotice(
                `${modal.item.name} dicatat sebagai bahan rusak (${rupiah(res.data.wasteValue)}).`,
              );
              return { ok: true };
            }
            return { ok: false, error: res.error };
          }}
        />
      ) : null}

      {modal?.mode === "price" ? (
        <PriceRefModal
          item={modal.item}
          onClose={() => setModal(null)}
          onSubmit={(price) => {
            updateStockPrice(modal.item.id, price);
            showNotice(`Harga referensi ${modal.item.name} diperbarui.`);
          }}
        />
      ) : null}

      {modal?.mode === "add" ? (
        <AddIngredientModal
          onClose={() => setModal(null)}
          onAdd={(input) => {
            addIngredient(input);
            showNotice(`Bahan ${input.name} berhasil ditambahkan.`);
          }}
        />
      ) : null}

      {openAction ? (
        <div
          ref={actionMenuRef}
          role="menu"
          style={{
            top: openAction.top,
            right: openAction.right,
            transform: openAction.openUpward ? "translateY(-100%)" : undefined,
          }}
          className="fixed z-50 w-52 rounded-2xl border border-line bg-white p-1.5 text-left shadow-[0_20px_44px_-18px_rgba(28,20,16,0.35)]"
        >
          {canOpnameOrWaste ? (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const targetItem = openAction.item;
                  setOpenAction(null);
                  setModal({ mode: "opname", ingredientId: targetItem.id });
                }}
                className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-[12px] font-semibold text-ink transition hover:bg-brand-tint hover:text-brand-deep"
              >
                <ClipboardCheck size={14} className="shrink-0 text-[#6b5a50]" />
                <span>Hitung stok (Opname)</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const targetItem = openAction.item;
                  setOpenAction(null);
                  setModal({ mode: "waste", item: targetItem });
                }}
                className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-[12px] font-semibold text-ink transition hover:bg-rose-50 hover:text-rose-700"
              >
                <Trash2 size={14} className="shrink-0 text-rose-500" />
                <span>Catat bahan rusak / susut</span>
              </button>
            </>
          ) : null}
          {isOwner ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const targetItem = openAction.item;
                setOpenAction(null);
                setModal({ mode: "price", item: targetItem });
              }}
              className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold text-ink transition hover:bg-brand-tint hover:text-brand-deep"
            >
              <Pencil size={14} className="shrink-0 text-[#6b5a50]" />
              <span>Ubah harga referensi</span>
            </button>
          ) : null}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const targetItem = openAction.item;
              setOpenAction(null);
              setStockCardIngredient(targetItem);
            }}
            className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold text-ink transition hover:bg-brand-tint hover:text-brand-deep"
          >
            <BookOpen size={14} className="shrink-0 text-[#6b5a50]" />
            <span>Kartu stok &amp; riwayat</span>
          </button>
          {isOwner ? (
            <>
              <div className="my-1 border-t border-line/80" />
              <button
                type="button"
                role="menuitem"
                onClick={async () => {
                  const targetItem = openAction.item;
                  setOpenAction(null);
                  const ok = await confirm({
                    title: `Hapus bahan "${targetItem.name}"?`,
                    description:
                      "Bahan akan dihapus dari daftar stok aktif. Riwayat transaksi dan mutasi sebelumnya tetap tersimpan untuk pembukuan.",
                    action: "Hapus bahan",
                    tone: "danger",
                  });
                  if (!ok) return;
                  const res = deleteIngredient(targetItem.id);
                  if (!res.ok) {
                    showNotice(res.error, "error");
                    return;
                  }
                  showNotice(`Bahan "${res.data.name}" berhasil dihapus.`);
                }}
                className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-50"
              >
                <Trash2 size={14} className="shrink-0 text-rose-600" />
                <span>Hapus bahan</span>
              </button>
            </>
          ) : null}
        </div>
      ) : null}

      {stockCardIngredient ? (
        <StockCardDrawer
          ingredient={
            ingredients.find((i) => i.id === stockCardIngredient.id) ??
            stockCardIngredient
          }
          movements={stockMovements}
          onClose={() => setStockCardIngredient(null)}
        />
      ) : null}
    </>
  );
}
