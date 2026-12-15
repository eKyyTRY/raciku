"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Download,
  FileText,
  Landmark,
  Plus,
  Receipt,
  ShieldAlert,
  Trash2,
  TriangleExclamationPoint,
  Wallet,
  X,
} from "lucide-react";
import { resolveSnapshotAnchorDate } from "@/lib/ai/tools";
import { COA, forecastCashflow, generateFinancialStatements } from "@/lib/engines";
import { useData } from "@/lib/store";
import {
  addJakartaDays,
  cn,
  compactRupiah,
  jakartaDateKey,
  jakartaDateLabel,
  jakartaTimeLabel,
  rupiah,
} from "@/lib/utils";
import type { AccountCode, Expense, JournalEntry, OwnerTransaction, RecurringExpense } from "@/types/racik";

type PeriodFilter = "7d" | "30d" | "month" | "all";
type FinanceTab = "laba_rugi" | "perubahan_ekuitas" | "neraca" | "arus_kas" | "calk" | "akun" | "prediksi" | "audit";
type AuditSubTab = "jurnal" | "kartu_stok" | "aktivitas";
type ActionModal = "expense" | "payables" | "owner_tx" | "recurring" | null;
type CashFlowReportRow = {
  kind: "headline" | "section" | "subheading" | "item" | "total" | "spacer";
  label: string;
  amount?: number;
};
type PrintableFinancialRow = {
  kind: CashFlowReportRow["kind"];
  label: string;
  detail?: string;
  amount?: number;
};

const FINANCIAL_REPORT_NAMES: Partial<Record<FinanceTab, string>> = {
  laba_rugi: "Laporan Laba Rugi",
  perubahan_ekuitas: "Laporan Perubahan Ekuitas",
  neraca: "Neraca",
  arus_kas: "Laporan Arus Kas",
  calk: "Catatan atas Laporan Keuangan",
};

const ACCOUNT_PARENT_OPTIONS: Array<{ code: AccountCode; label: string }> = [
  { code: "1100", label: "Kas" },
  { code: "1110", label: "Bank" },
  { code: "1300", label: "Persediaan bahan" },
  { code: "1500", label: "Peralatan usaha" },
  { code: "2100", label: "Utang usaha" },
  { code: "3100", label: "Modal pemilik" },
  { code: "3200", label: "Penarikan pemilik" },
  { code: "4100", label: "Penjualan" },
  { code: "4200", label: "Diskon penjualan" },
  { code: "5100", label: "Biaya bahan terjual" },
  { code: "5110", label: "Penyesuaian biaya bahan" },
  { code: "6100", label: "Gaji" },
  { code: "6200", label: "Sewa" },
  { code: "6300", label: "Listrik, air, dan utilitas" },
  { code: "6400", label: "Biaya layanan pembayaran" },
  { code: "6500", label: "Bahan rusak atau susut" },
  { code: "6900", label: "Biaya usaha lainnya" },
];

const ACCOUNT_GROUP_LABELS: Record<(typeof COA)[AccountCode]["group"], string> = {
  asset: "Aset",
  liability: "Kewajiban",
  equity: "Modal",
  revenue: "Pendapatan",
  cogs: "Biaya bahan",
  opex: "Biaya usaha",
};

const OPEX_COLORS = [
  "#ea580c",
  "#f97316",
  "#f59e0b",
  "#9a3412",
  "#fb923c",
  "#fdba74",
  "#fed7aa",
];

const JOURNAL_SOURCE_LABELS: Record<JournalEntry["sourceType"], string> = {
  opening: "Saldo awal",
  sale: "Penjualan",
  void: "Pembatalan penjualan",
  purchase: "Pembelian",
  payable_settlement: "Pelunasan tagihan",
  expense: "Biaya usaha",
  owner_tx: "Transaksi pemilik",
  waste: "Bahan rusak / susut",
  opname: "Penyesuaian stok",
};

function csvCell(value: string | number) {
  return typeof value === "number" ? String(value) : `"${value.replace(/"/g, '""')}"`;
}

function reportCurrency(amount: number): string {
  const value = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Math.abs(amount));
  return amount < 0 ? `(Rp. ${value})` : `Rp. ${value}`;
}

function ExpenseModal({
  onClose,
  onSave,
}: {
  onClose: () => void;
  onSave: (input: {
    category: Expense["category"];
    amount: number;
    paymentType: "tunai" | "bank" | "tempo";
    supplierName?: string;
    dueDate?: string;
    note: string;
  }) => { ok: boolean; error?: string };
}) {
  const [category, setCategory] = useState<Expense["category"]>("Operasional");
  const [amountStr, setAmountStr] = useState("");
  const [paymentType, setPaymentType] = useState<"tunai" | "bank" | "tempo">("tunai");
  const [supplierName, setSupplierName] = useState("");
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return jakartaDateKey(d);
  });
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  function submit() {
    const amount = Number(amountStr);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Nominal biaya harus lebih dari 0.");
      return;
    }
    if (paymentType === "tempo" && !dueDate) {
      setError("Tanggal jatuh tempo wajib diisi untuk biaya tempo.");
      return;
    }
    const res = onSave({
      category,
      amount,
      paymentType,
      supplierName: supplierName.trim() || undefined,
      dueDate: paymentType === "tempo" ? dueDate : undefined,
      note: note.trim() || category,
    });
    if (!res.ok) {
      setError(res.error ?? "Gagal mencatat biaya.");
      return;
    }
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-brand-deep/35 p-3 backdrop-blur-sm sm:items-center sm:p-5"
    >
      <div className="max-h-[92vh] w-full max-w-[450px] overflow-y-auto rounded-[26px] border border-line bg-white p-5 shadow-[0_30px_80px_-30px_rgba(28,20,16,0.55)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6b5a50]">
              Operasional Harian
            </p>
            <h2
              id="expense-modal-title"
              className="mt-1 text-[19px] font-extrabold tracking-[-0.03em] text-ink"
            >
              Catat Biaya Usaha
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-tint text-[#6b5a50]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
                Kategori
              </span>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as Expense["category"])
                }
                className="mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3 text-[12px] font-semibold outline-none"
              >
                {[
                  "Gaji",
                  "Sewa",
                  "Listrik",
                  "Marketing",
                  "Operasional",
                  "Lainnya",
                ].map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
                Nominal (Rp)
              </span>
              <input
                inputMode="numeric"
                value={amountStr}
                onChange={(e) => {
                  setAmountStr(e.target.value.replace(/[^\d]/g, ""));
                  setError("");
                }}
                placeholder="150000"
                className="tabular mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
              />
            </label>
          </div>

          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
              Pembayaran
            </span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setPaymentType("tunai")}
                className={cn(
                  "h-11 rounded-xl border text-[11px] font-bold transition",
                  paymentType === "tunai"
                    ? "border-brand bg-brand-deep text-white"
                    : "border-line bg-white text-[#6b5a50]",
                )}
              >
                Kas
              </button>
              <button
                type="button"
                onClick={() => setPaymentType("bank")}
                className={cn(
                  "h-11 rounded-xl border text-[11px] font-bold transition",
                  paymentType === "bank"
                    ? "border-brand bg-brand-deep text-white"
                    : "border-line bg-white text-[#6b5a50]",
                )}
              >
                Bank
              </button>
              <button
                type="button"
                onClick={() => setPaymentType("tempo")}
                className={cn(
                  "h-11 rounded-xl border text-[11px] font-bold transition",
                  paymentType === "tempo"
                    ? "border-brand bg-brand-deep text-white"
                    : "border-line bg-white text-[#6b5a50]",
                )}
              >
                Tempo
              </button>
            </div>
          </div>

          {paymentType === "tempo" ? (
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
                  Vendor / Penerima
                </span>
                <input
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="PLN / Pemilik Ruko"
                  className="mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3 text-[12px] font-semibold outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
                  Jatuh Tempo
                </span>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3 text-[12px] font-semibold outline-none"
                />
              </label>
            </div>
          ) : null}

          <label className="block">
            <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
              Keterangan
            </span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Misal: Token listrik kedai bulan ini"
              className="mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3.5 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
            />
          </label>

          {error ? (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-[10.5px] font-semibold text-rose-600">
              {error}
            </p>
          ) : null}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-11 flex-1 rounded-full border border-line bg-white text-[11px] font-bold text-[#6b5a50]"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={submit}
              className="h-11 flex-[1.3] rounded-full bg-brand-deep text-[11px] font-bold text-white transition hover:bg-[#7c2d12]"
            >
              Simpan Biaya
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function PayablesModal({
  onClose,
  onNotice,
}: {
  onClose: () => void;
  onNotice: (msg: string) => void;
}) {
  const { purchases, expenses, settlePayable } = useData();
  const [paymentAccount, setPaymentAccount] = useState<"1100" | "1110">("1100");
  const unpaidPurchases = purchases.filter((p) => p.status === "belum_lunas");
  const unpaidExpenses = expenses.filter((e) => e.status === "belum_lunas");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="payables-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-brand-deep/35 p-3 backdrop-blur-sm sm:items-center sm:p-5"
    >
      <div className="max-h-[90vh] w-full max-w-[520px] overflow-y-auto rounded-[26px] border border-line bg-white p-5 shadow-[0_30px_80px_-30px_rgba(28,20,16,0.55)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6b5a50]">
              Tagihan Usaha
            </p>
            <h2
              id="payables-modal-title"
              className="mt-1 text-[19px] font-extrabold tracking-[-0.03em] text-ink"
            >
              Bayar Utang Supplier
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-tint text-[#6b5a50]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {(unpaidPurchases.length > 0 || unpaidExpenses.length > 0) ? (
            <fieldset>
              <legend className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
                Bayar dari
              </legend>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {([ ["1100", "Kas"], ["1110", "Bank"] ] as const).map(([account, label]) => (
                  <button
                    key={account}
                    type="button"
                    onClick={() => setPaymentAccount(account)}
                    className={cn(
                      "h-11 rounded-xl border text-[11px] font-bold transition",
                      paymentAccount === account
                        ? "border-brand bg-brand-deep text-white"
                        : "border-line bg-white text-[#6b5a50]",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
          ) : null}
          {unpaidPurchases.length === 0 && unpaidExpenses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-[11px] text-muted">
              Semua utang supplier &amp; biaya tempo sudah lunas.
            </div>
          ) : (
            <>
              {unpaidPurchases.map((pur) => {
                const rem = Math.max(0, pur.totalCost - pur.paidAmount);
                return (
                  <div
                    key={pur.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-brand-tint/40 p-3.5"
                  >
                    <div>
                      <p className="text-[12px] font-bold text-ink">
                        {pur.supplierName} · {pur.ingredientName}
                      </p>
                      <p className="text-[10px] text-muted">
                        Belanja stok ·{" "}
                        {pur.dueDate
                          ? `Jatuh tempo ${jakartaDateLabel(pur.dueDate)}`
                          : "Tanpa tanggal jatuh tempo"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const res = settlePayable("purchase", pur.id, undefined, undefined, paymentAccount);
                        if (res.ok) {
                          onNotice(
                            `Utang ${pur.supplierName} (${rupiah(res.data.paidAmount)}) dilunasi.`,
                          );
                        }
                      }}
                      className="tabular h-11 rounded-full bg-brand-deep px-4 text-[11px] font-bold text-white transition hover:bg-[#7c2d12]"
                    >
                      Lunasi {rupiah(rem)}
                    </button>
                  </div>
                );
              })}

              {unpaidExpenses.map((exp) => {
                const rem = Math.max(0, exp.amount - exp.paidAmount);
                return (
                  <div
                    key={exp.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-brand-tint/40 p-3.5"
                  >
                    <div>
                      <p className="text-[12px] font-bold text-ink">
                        {exp.supplierName || exp.category} · {exp.note}
                      </p>
                      <p className="text-[10px] text-muted">
                        Biaya {exp.category} ·{" "}
                        {exp.dueDate
                          ? `Jatuh tempo ${jakartaDateLabel(exp.dueDate)}`
                          : "Tempo"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const res = settlePayable("expense", exp.id, undefined, undefined, paymentAccount);
                        if (res.ok) {
                          onNotice(
                            `Tagihan ${exp.supplierName || exp.category} (${rupiah(res.data.paidAmount)}) dilunasi.`,
                          );
                        }
                      }}
                      className="tabular h-11 rounded-full bg-brand-deep px-4 text-[11px] font-bold text-white transition hover:bg-[#7c2d12]"
                    >
                      Lunasi {rupiah(rem)}
                    </button>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function OwnerTxModal({
  safePriveLimit,
  onClose,
  onSave,
}: {
  safePriveLimit: number;
  onClose: () => void;
  onSave: (input: {
    type: OwnerTransaction["type"];
    amount: number;
    note: string;
    paymentAccount: "1100" | "1110";
  }) => { ok: boolean; error?: string };
}) {
  const [txType, setTxType] = useState<OwnerTransaction["type"]>("prive");
  const [paymentAccount, setPaymentAccount] = useState<"1100" | "1110">("1100");
  const [amountStr, setAmountStr] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  function submit() {
    const amount = Number(amountStr);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Nominal harus lebih dari 0.");
      return;
    }
    const res = onSave({
      type: txType,
      amount,
      paymentAccount,
      note:
        note.trim() ||
        (txType === "setor_modal"
          ? "Setor modal pemilik"
          : txType === "prive"
            ? "Penarikan prive pemilik"
            : "Pembelian peralatan usaha"),
    });
    if (!res.ok) {
      setError(res.error ?? "Gagal mencatat transaksi pemilik.");
      return;
    }
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-tx-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-brand-deep/35 p-3 backdrop-blur-sm sm:items-center sm:p-5"
    >
      <div className="max-h-[92vh] w-full max-w-[460px] overflow-y-auto rounded-[26px] border border-line bg-white p-5 shadow-[0_30px_80px_-30px_rgba(28,20,16,0.55)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6b5a50]">
              Modal, Prive &amp; Aset Tetap
            </p>
            <h2
              id="owner-tx-title"
              className="mt-1 text-[19px] font-extrabold tracking-[-0.03em] text-ink"
            >
              Tarik / Setor Uang Pemilik
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-tint text-[#6b5a50]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["prive", "Tarik Prive"],
                ["setor_modal", "Setor Modal"],
                ["beli_aset", "Beli Aset"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTxType(id)}
                className={cn(
                  "h-11 rounded-xl border px-2 text-[10.5px] font-bold transition",
                  txType === id
                    ? "border-brand bg-brand-deep text-white"
                    : "border-line bg-white text-[#6b5a50]",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <fieldset>
            <legend className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
              Masuk atau keluar dari
            </legend>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {([ ["1100", "Kas"], ["1110", "Bank"] ] as const).map(([account, label]) => (
                <button
                  key={account}
                  type="button"
                  onClick={() => setPaymentAccount(account)}
                  className={cn(
                    "h-11 rounded-xl border text-[11px] font-bold transition",
                    paymentAccount === account
                      ? "border-brand bg-brand-deep text-white"
                      : "border-line bg-white text-[#6b5a50]",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          {txType === "prive" ? (
            <div className="rounded-2xl bg-amber-50/80 p-3 text-[10.5px] text-[#9a3412]">
              Batas tarik uang yang disarankan (14 hari):{" "}
              <b className="tabular">{rupiah(safePriveLimit)}</b> agar saldo
              agar biaya tiga hari ke depan tetap tersedia.
            </div>
          ) : null}

          <label className="block">
            <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
              Nominal (Rp)
            </span>
            <input
              inputMode="numeric"
              value={amountStr}
              onChange={(e) => {
                setAmountStr(e.target.value.replace(/[^\d]/g, ""));
                setError("");
              }}
              placeholder="500000"
              className="tabular mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3.5 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
            />
          </label>

          <label className="block">
            <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
              Catatan
            </span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                txType === "beli_aset"
                  ? "Misal: Beli grinder kopi baru"
                  : txType === "setor_modal"
                    ? "Misal: Tambahan kas operasional"
                    : "Misal: Pengambilan pribadi pemilik"
              }
              className="mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3.5 text-[12px] font-semibold outline-none focus:border-brand focus:bg-white"
            />
          </label>

          {error ? (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-[10.5px] font-semibold text-rose-600">
              {error}
            </p>
          ) : null}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-11 flex-1 rounded-full border border-line bg-white text-[11px] font-bold text-[#6b5a50]"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={submit}
              className="h-11 flex-[1.3] rounded-full bg-brand-deep text-[11px] font-bold text-white transition hover:bg-[#7c2d12]"
            >
              Simpan Transaksi
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function RecurringModal({ onClose }: { onClose: () => void }) {
  const { recurringExpenses, upsertRecurringExpense, deleteRecurringExpense } =
    useData();
  const [name, setName] = useState("");
  const [category, setCategory] =
    useState<RecurringExpense["category"]>("Sewa");
  const [amountStr, setAmountStr] = useState("");
  const [frequency, setFrequency] =
    useState<RecurringExpense["frequency"]>("bulanan");
  const [dayStr, setDayStr] = useState("1");
  const [error, setError] = useState("");

  function addItem() {
    const amount = Number(amountStr);
    if (name.trim().length < 2) {
      setError("Nama biaya rutin minimal 2 huruf.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Nominal harus lebih dari 0.");
      return;
    }
    const dayNum = Math.max(1, Math.min(31, Number(dayStr) || 1));
    upsertRecurringExpense({
      name: name.trim(),
      category,
      amount: Math.round(amount),
      frequency,
      dayOfMonth: frequency === "bulanan" ? dayNum : undefined,
      dayOfWeek: frequency === "mingguan" ? dayNum % 7 : undefined,
      active: true,
    });
    setName("");
    setAmountStr("");
    setError("");
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="recurring-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-brand-deep/35 p-3 backdrop-blur-sm sm:items-center sm:p-5"
    >
      <div className="max-h-[92vh] w-full max-w-[540px] overflow-y-auto rounded-[26px] border border-line bg-white p-5 shadow-[0_30px_80px_-30px_rgba(28,20,16,0.55)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6b5a50]">
              Jadwal Prediksi Arus Kas
            </p>
            <h2
              id="recurring-modal-title"
              className="mt-1 text-[19px] font-extrabold tracking-[-0.03em] text-ink"
            >
              Atur Biaya Rutin
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-tint text-[#6b5a50]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 space-y-2.5">
          {recurringExpenses.map((rec) => (
            <div
              key={rec.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-brand-tint/40 p-3"
            >
              <div className="min-w-0 flex-1">
                <p className="text-[11.5px] font-bold text-ink">{rec.name}</p>
                <p className="text-[10px] text-muted">
                  {rec.category} · {rupiah(rec.amount)} ·{" "}
                  {rec.frequency === "bulanan"
                    ? `Tiap tgl ${rec.dayOfMonth ?? 1}`
                    : `Mingguan (hari ke-${rec.dayOfWeek ?? 1})`}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    upsertRecurringExpense({ ...rec, active: !rec.active })
                  }
                  className={cn(
                    "h-11 rounded-full px-3 text-[10px] font-bold",
                    rec.active
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-slate-100 text-slate-600",
                  )}
                >
                  {rec.active ? "Aktif" : "Nonaktif"}
                </button>
                <button
                  type="button"
                  onClick={() => deleteRecurringExpense(rec.id)}
                  aria-label={`Hapus ${rec.name}`}
                  className="grid h-11 w-11 place-items-center rounded-full border border-line bg-white text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-2xl border border-line p-4">
          <p className="text-[11px] font-bold text-ink">
            Tambah Jadwal Biaya Rutin
          </p>
          <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError("");
              }}
              placeholder="Nama (misal: Sewa Ruko)"
              className="h-11 rounded-xl border border-line bg-brand-tint/40 px-3 text-[12px] font-semibold outline-none"
            />
            <select
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as RecurringExpense["category"])
              }
              className="h-11 rounded-xl border border-line bg-brand-tint/40 px-3 text-[12px] font-semibold outline-none"
            >
              {["Gaji", "Sewa", "Listrik", "Marketing", "Operasional", "Lainnya"].map(
                (c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ),
              )}
            </select>
            <input
              inputMode="numeric"
              value={amountStr}
              onChange={(e) =>
                setAmountStr(e.target.value.replace(/[^\d]/g, ""))
              }
              placeholder="Nominal (Rp)"
              className="tabular h-11 rounded-xl border border-line bg-brand-tint/40 px-3 text-[12px] font-semibold outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={frequency}
                onChange={(e) =>
                  setFrequency(e.target.value as "bulanan" | "mingguan")
                }
                className="h-11 rounded-xl border border-line bg-brand-tint/40 px-2.5 text-[11.5px] font-semibold outline-none"
              >
                <option value="bulanan">Bulanan</option>
                <option value="mingguan">Mingguan</option>
              </select>
              <input
                inputMode="numeric"
                value={dayStr}
                onChange={(e) =>
                  setDayStr(e.target.value.replace(/[^\d]/g, ""))
                }
                placeholder={frequency === "bulanan" ? "Tgl (1-31)" : "Hari (0-6)"}
                className="tabular h-11 rounded-xl border border-line bg-brand-tint/40 px-3 text-[12px] font-semibold outline-none"
              />
            </div>
          </div>
          {error ? (
            <p className="mt-2 text-[10.5px] font-semibold text-rose-600">
              {error}
            </p>
          ) : null}
          <button
            type="button"
            onClick={addItem}
            className="mt-3 h-11 w-full rounded-full bg-brand-deep text-[11px] font-bold text-white transition hover:bg-[#7c2d12]"
          >
            + Tambah Jadwal
          </button>
        </div>
      </div>
    </div>
  );
}

export default function KeuanganPage() {
  const {
    snapshot,
    settings,
    purchases,
    expenses,
    journals,
    customAccounts,
    stockMovements,
    ingredients,
    addExpense,
    addOwnerTransaction,
    addCustomAccount,
  } = useData();

  const [period, setPeriod] = useState<PeriodFilter>("30d");
  const [tab, setTab] = useState<FinanceTab>("laba_rugi");
  const [horizon, setHorizon] = useState<7 | 14 | 30>(14);
  const [auditSubTab, setAuditSubTab] = useState<AuditSubTab>("jurnal");
  const [modal, setModal] = useState<ActionModal>(null);
  const [notice, setNotice] = useState("");
  const [accountFormOpen, setAccountFormOpen] = useState(false);
  const [accountName, setAccountName] = useState("");
  const [accountParentCode, setAccountParentCode] = useState<AccountCode>("6900");
  const [accountError, setAccountError] = useState("");

  const isOwner = settings.role === "owner";

  const anchorDate = useMemo(
    () => resolveSnapshotAnchorDate(snapshot),
    [snapshot],
  );

  const { periodStart, periodEnd, periodLabel } = useMemo(() => {
    if (period === "7d") {
      const start = addJakartaDays(anchorDate, -6);
      return {
        periodStart: start,
        periodEnd: anchorDate,
        periodLabel: `7 hari terakhir (${jakartaDateLabel(start)} – ${jakartaDateLabel(anchorDate)})`,
      };
    }
    if (period === "month") {
      const start = `${anchorDate.slice(0, 8)}01`;
      return {
        periodStart: start,
        periodEnd: anchorDate,
        periodLabel: `Bulan berjalan (${jakartaDateLabel(start)} – ${jakartaDateLabel(anchorDate)})`,
      };
    }
    if (period === "all") {
      let earliest = anchorDate;
      for (const j of journals) {
        const k = jakartaDateKey(j.occurredAt);
        if (k < earliest) earliest = k;
      }
      return {
        periodStart: earliest,
        periodEnd: anchorDate,
        periodLabel: `Semua periode (${jakartaDateLabel(earliest)} – ${jakartaDateLabel(anchorDate)})`,
      };
    }
    const start = addJakartaDays(anchorDate, -29);
    return {
      periodStart: start,
      periodEnd: anchorDate,
      periodLabel: `30 hari terakhir (${jakartaDateLabel(start)} – ${jakartaDateLabel(anchorDate)})`,
    };
  }, [anchorDate, journals, period]);

  const statements = useMemo(
    () => generateFinancialStatements(snapshot, periodStart, periodEnd),
    [snapshot, periodStart, periodEnd],
  );

  const forecast = useMemo(
    () => forecastCashflow(snapshot, horizon, anchorDate),
    [snapshot, horizon, anchorDate],
  );

  const { incomeStatement, equityStatement, cashFlowStatement, balanceSheet } = statements;
  const cashFlowReportRows = useMemo(() => {
    const inPeriod = journals.filter((entry) => {
      const date = jakartaDateKey(entry.occurredAt);
      return date >= periodStart && date <= periodEnd;
    });
    const cashDelta = (entry: (typeof inPeriod)[number]) =>
      entry.lines.reduce(
        (sum, line) => line.accountCode === "1100" || line.accountCode === "1110" ? sum + line.debit - line.credit : sum,
        0,
      );
    const purchaseIds = new Set(snapshot.purchases.map((purchase) => purchase.id));
    const expenseCategories = new Map<string, Expense["category"]>(
      snapshot.expenses.map((expense) => [expense.id, expense.category] as const),
    );
    const inventoryCash = inPeriod
      .filter((entry) =>
        entry.sourceType === "purchase" ||
        (entry.sourceType === "payable_settlement" && purchaseIds.has(entry.sourceId)),
      )
      .reduce((sum, entry) => sum + cashDelta(entry), 0);
    const expenseCashEntries = inPeriod.filter((entry) =>
      (entry.sourceType === "expense" || entry.sourceType === "payable_settlement") &&
      expenseCategories.has(entry.sourceId),
    );
    const wagesCash = expenseCashEntries
      .filter((entry) => expenseCategories.get(entry.sourceId) === "Gaji")
      .reduce((sum, entry) => sum + cashDelta(entry), 0);
    const otherOpexCash = expenseCashEntries
      .filter((entry) => expenseCategories.get(entry.sourceId) !== "Gaji")
      .reduce((sum, entry) => sum + cashDelta(entry), 0);

    const rows: CashFlowReportRow[] = [
      { kind: "headline", label: "Laba Bersih", amount: incomeStatement.netProfit },
      { kind: "spacer", label: "" },
      { kind: "section", label: "AKTIVITAS OPERASIONAL:" },
      { kind: "subheading", label: "Penerimaan Kas dari" },
      { kind: "item", label: "Penerimaan dari Customer", amount: cashFlowStatement.operating.cashFromSales },
      { kind: "item", label: "Penerimaan dari operasional lain", amount: 0 },
      { kind: "subheading", label: "Pengeluaran Kas untuk" },
      { kind: "item", label: "Pembelian inventori dan pembayaran supplier", amount: inventoryCash },
      { kind: "item", label: "Pengeluaran administrasi dan operasi umum", amount: otherOpexCash },
      { kind: "item", label: "Pembayaran gaji", amount: wagesCash },
      { kind: "item", label: "Beban bunga", amount: 0 },
      { kind: "item", label: "Pajak usaha", amount: 0 },
      { kind: "total", label: "Jumlah arus kas dari aktivitas operasional", amount: cashFlowStatement.operating.netOperating },
      { kind: "spacer", label: "" },
      { kind: "section", label: "AKTIVITAS INVESTASI:" },
      { kind: "subheading", label: "Penerimaan kas dari" },
      { kind: "item", label: "Penjualan properti dan peralatan", amount: 0 },
      { kind: "item", label: "Penagihan pokok pinjaman", amount: 0 },
      { kind: "item", label: "Penjualan sekuritas investasi", amount: 0 },
      { kind: "subheading", label: "Pengeluaran kas untuk" },
      { kind: "item", label: "Pembelian properti dan peralatan", amount: cashFlowStatement.investing.cashForEquipment },
      { kind: "item", label: "Memberikan pinjaman kepada entitas lain", amount: 0 },
      { kind: "item", label: "Pembelian sekuritas investasi", amount: 0 },
      { kind: "total", label: "Jumlah arus kas dari aktivitas investasi", amount: cashFlowStatement.investing.netInvesting },
      { kind: "spacer", label: "" },
      { kind: "section", label: "AKTIVITAS PENDANAAN:" },
      { kind: "subheading", label: "Penerimaan kas dari" },
      { kind: "item", label: "Setoran modal pemilik", amount: cashFlowStatement.financing.cashFromOwnerCapital },
      { kind: "item", label: "Pinjaman", amount: 0 },
      { kind: "subheading", label: "Pengeluaran kas untuk" },
      { kind: "item", label: "Pembelian kembali saham", amount: 0 },
      { kind: "item", label: "Melunasi hutang", amount: 0 },
      { kind: "item", label: "Penarikan prive pemilik", amount: cashFlowStatement.financing.cashToOwnerPrive },
      { kind: "total", label: "Jumlah arus kas dari aktivitas pendanaan", amount: cashFlowStatement.financing.netFinancing },
      { kind: "spacer", label: "" },
      { kind: "total", label: "Kenaikan / (Penurunan) Kas Bersih", amount: cashFlowStatement.netCashFlow },
      { kind: "item", label: "Saldo kas awal periode", amount: cashFlowStatement.openingCash },
      { kind: "total", label: "Saldo kas akhir periode", amount: cashFlowStatement.closingCash },
    ];
    return rows;
  }, [journals, periodStart, periodEnd, snapshot.purchases, snapshot.expenses, incomeStatement.netProfit, cashFlowStatement]);

  const calkRows: Array<{ section: string; detail: string; amount?: number }> = [
    { section: "Informasi usaha", detail: `${settings.name} · ${settings.category} · ${[settings.city, settings.province, settings.country].filter(Boolean).join(", ")}` },
    { section: "Periode laporan", detail: periodLabel },
    { section: "Dasar pencatatan", detail: "Catatan ini merangkum transaksi yang dicatat di aplikasi. Cocokkan dengan bukti transaksi sebelum dipakai untuk pelaporan resmi." },
    { section: "Kas", detail: "Uang tunai yang tersedia pada akhir periode.", amount: balanceSheet.assets.cash },
    { section: "Bank", detail: "Saldo pembayaran non-tunai dan dana di rekening pada akhir periode.", amount: balanceSheet.assets.bank },
    { section: "Persediaan", detail: balanceSheet.hasNegativeInventory ? "Ada bahan dengan jumlah minus yang perlu diperiksa." : "Nilai persediaan bahan pada akhir periode.", amount: balanceSheet.assets.inventory },
    { section: "Peralatan", detail: "Nilai peralatan yang telah dicatat.", amount: balanceSheet.assets.equipment },
    { section: "Tagihan belum dibayar", detail: "Utang supplier dan biaya yang belum dilunasi.", amount: balanceSheet.liabilities.accountsPayable },
    { section: "Penjualan bersih", detail: "Penjualan setelah diskon pada periode ini.", amount: incomeStatement.revenueNet },
    { section: "Laba / (rugi)", detail: "Hasil usaha selama periode ini.", amount: incomeStatement.netProfit },
  ];

  const accountRows = [
    ...Object.values(COA).map((account) => ({
      code: account.code,
      name: account.name,
      group: ACCOUNT_GROUP_LABELS[account.group],
      parent: "Akun utama",
      kind: "Bawaan",
    })),
    ...customAccounts.map((account) => ({
      code: account.code,
      name: account.name,
      group: ACCOUNT_GROUP_LABELS[COA[account.parentCode].group],
      parent: `${account.parentCode} · ${COA[account.parentCode].name}`,
      kind: "Tambahan",
    })),
  ].sort((a, b) => a.group.localeCompare(b.group, "id-ID") || a.code.localeCompare(b.code, "id-ID"));

  const printableStatementRows = tab === "laba_rugi"
    ? incomeStatement.rows
    : tab === "perubahan_ekuitas"
      ? equityStatement.rows
      : tab === "neraca"
        ? balanceSheet.rows
        : [];
  const printableRows: PrintableFinancialRow[] = tab === "arus_kas"
    ? cashFlowReportRows
    : tab === "calk"
      ? calkRows.map((row) => ({ kind: "item", label: row.section, detail: row.detail, amount: row.amount }))
      : printableStatementRows.map((row) => ({
          kind: row.isTotal ? "total" : "item",
          label: row.label,
          amount: row.amount,
        }));

  const unpaidCount = useMemo(
    () =>
      purchases.filter((p) => p.status === "belum_lunas").length +
      expenses.filter((e) => e.status === "belum_lunas").length,
    [purchases, expenses],
  );

  const costComposition = useMemo(() => {
    const cogsVal = Math.max(
      0,
      incomeStatement.cogs + incomeStatement.cogsAdjustment,
    );
    return [
              { name: "Biaya bahan", value: cogsVal, color: "#ea580c" },
      ...incomeStatement.opexBreakdown.map((op, idx) => ({
        name: op.label,
        value: Math.max(0, op.amount),
        color: OPEX_COLORS[(idx + 1) % OPEX_COLORS.length],
      })),
    ].filter((row) => row.value > 0);
  }, [incomeStatement]);

  const costTotal = costComposition.reduce((s, r) => s + r.value, 0);

  const cashflowChartData = useMemo(
    () => [
      {
        name: "Operasi",
        nilai: cashFlowStatement.operating.netOperating,
        fill: "#ea580c",
      },
      {
        name: "Investasi",
        nilai: cashFlowStatement.investing.netInvesting,
        fill: "#f59e0b",
      },
      {
        name: "Pendanaan",
        nilai: cashFlowStatement.financing.netFinancing,
        fill: "#9a3412",
      },
    ],
    [cashFlowStatement],
  );

  function showNotice(msg: string) {
    setNotice(msg);
    window.setTimeout(() => setNotice(""), 3200);
  }

  function saveAccount() {
    const result = addCustomAccount({ name: accountName, parentCode: accountParentCode });
    if (!result.ok) {
      setAccountError(result.error);
      return;
    }
    setAccountName("");
    setAccountParentCode("6900");
    setAccountError("");
    setAccountFormOpen(false);
    showNotice(`Akun “${result.data.name}” ditambahkan.`);
  }

  function exportCsv() {
    const reportName = FINANCIAL_REPORT_NAMES[tab];
    if (!reportName) return;
    const statementRows = tab === "laba_rugi"
      ? incomeStatement.rows
      : tab === "perubahan_ekuitas"
        ? equityStatement.rows
        : tab === "neraca"
          ? balanceSheet.rows
          : tab === "arus_kas"
            ? cashFlowStatement.rows
            : [];
    const rows: Array<Array<string | number>> = [
      [settings.name, "", ""],
      ["LAPORAN KEUANGAN", "", ""],
      [reportName.toLocaleUpperCase("id-ID"), "", ""],
      [tab === "neraca" ? "Tanggal laporan" : "Periode", tab === "neraca" ? jakartaDateLabel(balanceSheet.asOfDate) : periodLabel, ""],
      ["", "", ""],
      ...(tab === "calk"
        ? [["No.", "Catatan", "Keterangan", "Jumlah (Rp)"]]
        : [["No.", "Uraian", "Jumlah (Rp)"]]),
      ...(tab === "calk"
        ? calkRows.map((row, index): Array<string | number> => [index + 1, row.section, row.detail, row.amount ?? ""])
        : statementRows.map((row, index): Array<string | number> => [index + 1, row.label, row.amount])),
    ];

    const columnCount = tab === "calk" ? 4 : 3;
    const csv = rows
      .map((row) => [...row, ...Array(Math.max(0, columnCount - row.length)).fill("")].map(csvCell).join(","))
      .join("\r\n");
    const blob = new Blob([`\ufeff${csv}`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${tab}-${settings.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")}-${periodEnd}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#6b5a50]">
            {periodLabel} · {settings.name}
          </p>
          <h1 className="mt-1 text-[28px] font-extrabold leading-none tracking-[-0.045em] text-ink sm:text-[32px]">
            Keuangan
          </h1>
          <p className="mt-2 text-[11px] font-medium text-muted">
            Laporan usaha dan prediksi kas dari transaksi yang tercatat.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportCsv}
            disabled={!["laba_rugi", "perubahan_ekuitas", "neraca", "arus_kas", "calk"].includes(tab)}
            className="flex h-11 items-center gap-2 rounded-full border border-line bg-white px-4 text-[11px] font-bold text-[#6b5a50] transition hover:bg-brand-tint disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Download size={15} />
            Unduh Laporan CSV
          </button>
          {FINANCIAL_REPORT_NAMES[tab] ? (
            <button
              type="button"
              onClick={() => window.print()}
              className="flex h-11 items-center gap-2 rounded-full bg-brand-deep px-4 text-[11px] font-bold text-white transition hover:bg-[#7c2d12]"
            >
              <FileText size={15} />
              Cetak / Simpan PDF
            </button>
          ) : null}
        </div>
      </div>

      <article className="financial-print-report hidden print:block" aria-label={`${FINANCIAL_REPORT_NAMES[tab] ?? "Laporan keuangan"} untuk dicetak`}>
        <header className="financial-report-heading">
          <strong>{settings.name}</strong>
          <strong>{FINANCIAL_REPORT_NAMES[tab] ?? "Laporan Keuangan"}</strong>
          <span>{tab === "neraca" ? `Posisi per ${jakartaDateLabel(balanceSheet.asOfDate)}` : `Periode ${periodLabel}`}</span>
          <span>{[settings.city, settings.province, settings.country].filter(Boolean).join(", ")}</span>
        </header>
        {printableRows.map((row, index) => {
          if (row.kind === "spacer") return <div key={`spacer-${index}`} className="financial-report-spacer" />;
          if (row.kind === "section") {
            return <h2 key={row.label} className="financial-report-section">{row.label}</h2>;
          }
          const rowClass = row.kind === "headline"
            ? "financial-report-row financial-report-profit"
            : row.kind === "subheading"
              ? "financial-report-row financial-report-subheading"
              : row.kind === "total"
                ? "financial-report-row financial-report-total"
                : "financial-report-row financial-report-item";
          return (
            <div key={`${row.kind}-${row.label}-${index}`} className={rowClass}>
              <span>
                {row.label}{row.kind === "subheading" ? ":" : ""}
                {row.detail ? <small className="financial-report-detail">{row.detail}</small> : null}
              </span>
              {row.amount !== undefined ? <strong>{reportCurrency(row.amount)}</strong> : null}
            </div>
          );
        })}
      </article>

      {notice ? (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[11px] font-semibold text-emerald-800 print:hidden">
          {notice}
        </div>
      ) : null}

      {/* Layperson operational action bar */}
      <section className="card mt-4 p-4 print:hidden">
        {isOwner ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11.5px] font-bold text-ink">
                Catat Transaksi Keuangan Harian
              </p>
              <p className="text-[10px] text-muted">
                Transaksi yang dicatat akan memperbarui laporan secara otomatis.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setModal("expense")}
                className="flex h-11 items-center gap-1.5 rounded-full bg-brand-deep px-4 text-[11px] font-bold text-white transition hover:bg-[#7c2d12]"
              >
                <Plus size={14} />
                Catat Biaya
              </button>
              <button
                type="button"
                onClick={() => setModal("payables")}
                className="flex h-11 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[11px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
              >
                <Receipt size={14} />
                Bayar Utang Supplier
                {unpaidCount > 0 ? (
                  <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[9.5px] font-bold text-rose-700">
                    {unpaidCount}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                onClick={() => setModal("owner_tx")}
                className="flex h-11 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[11px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
              >
                <Landmark size={14} />
                Tarik / Setor Uang Pemilik
              </button>
              <button
                type="button"
                onClick={() => setModal("recurring")}
                className="flex h-11 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[11px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
              >
                <CalendarClock size={14} />
                Atur Biaya Rutin
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 text-[11px] font-semibold text-amber-800">
            <ShieldAlert size={16} className="shrink-0 text-amber-600" />
            <span>
              Mode Kasir aktif — pencatatan biaya tempo, pelunasan utang,
              prive pemilik, dan biaya rutin hanya tersedia untuk peran Pemilik.
            </span>
          </div>
        )}
      </section>

      {/* Period selector & summary KPIs */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap gap-1.5 rounded-full border border-line bg-white/80 p-1">
          {(
            [
              ["7d", "7 Hari"],
              ["30d", "30 Hari"],
              ["month", "Bulan Ini"],
              ["all", "Semua"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPeriod(id)}
              className={cn(
                "h-11 rounded-full px-3.5 text-[11px] font-bold transition",
                period === id
                  ? "bg-brand-deep text-white"
                  : "text-[#6b5a50] hover:bg-brand-tint",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          {
            label: "Penjualan Bersih",
            value: compactRupiah(incomeStatement.revenueNet),
            note: `${incomeStatement.unitsSold.toLocaleString("id-ID")} porsi terjual`,
            icon: Wallet,
            tint: "bg-brand-tint text-brand",
            up: true,
          },
          {
            label: "Laba Bersih",
            value: compactRupiah(incomeStatement.netProfit),
            note: `Margin ${incomeStatement.marginPct.toFixed(1).replace(".", ",")}%`,
            icon: ArrowUpRight,
            tint: "bg-emerald-50 text-emerald-600",
            up: incomeStatement.netProfit >= 0,
          },
          {
            label: "Kas",
            value: compactRupiah(balanceSheet.assets.cash),
            note: "Saldo akhir periode",
            icon: Landmark,
            tint: "bg-sky-50 text-sky-600",
            up: balanceSheet.assets.cash >= 0,
          },
          {
            label: "Bank",
            value: compactRupiah(balanceSheet.assets.bank),
            note: "Saldo akhir periode",
            icon: Landmark,
            tint: "bg-stone-100 text-stone-600",
            up: balanceSheet.assets.bank >= 0,
          },
          {
            label: "Utang Supplier",
            value: compactRupiah(balanceSheet.liabilities.accountsPayable),
            note: balanceSheet.isBalanced
              ? "Neraca seimbang"
              : "Perlu cek jurnal",
            icon: ArrowDownRight,
            tint: "bg-amber-50 text-amber-600",
            up: balanceSheet.liabilities.accountsPayable === 0,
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
            <p
              className={cn(
                "mt-0.5 text-[9.5px] font-medium",
                item.up ? "text-brand" : "text-amber-700",
              )}
            >
              {item.note}
            </p>
          </div>
        ))}
      </div>

      {/* Navigation Tabs */}
      <div className="mt-5 flex flex-wrap gap-2 print:hidden">
        {(
          [
            ["laba_rugi", "Laba Rugi"],
            ["perubahan_ekuitas", "Perubahan Ekuitas"],
            ["neraca", "Neraca"],
            ["arus_kas", "Arus Kas"],
            ["calk", "CaLK"],
            ["akun", "Daftar Akun"],
            ["prediksi", `Prediksi ${horizon} Hari`],
            ["audit", "Jurnal & Aktivitas"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              "h-11 rounded-full border px-4 text-[11px] font-bold transition",
              tab === id
                ? "border-brand-deep bg-brand-deep text-white"
                : "border-line bg-white text-[#6b5a50] hover:bg-brand-tint",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Laporan Laba Rugi */}
      {tab === "laba_rugi" ? (
        <div className="mt-4 grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
          <section className="card min-w-0 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-bold text-ink">
                  Laporan Laba Rugi
                </h2>
                <p className="mt-0.5 text-[10px] text-muted">
                  Menggunakan harga jual dan biaya bahan saat transaksi.
                </p>
              </div>
              <span className="rounded-full bg-brand-tint px-3 py-1 text-[9.5px] font-bold text-brand">
                {periodLabel}
              </span>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[460px] border-separate border-spacing-0 text-left">
                <thead>
                  <tr className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#6b5a50]">
                    <th className="border-b border-line px-2 py-2">Uraian</th>
                    <th className="border-b border-line px-2 py-2 text-right">Jumlah (Rp)</th>
                  </tr>
                </thead>
                <tbody>
                  {incomeStatement.rows.map((row) => (
                    <tr
                      key={row.label}
                      className={row.isTotal ? "bg-brand-tint/50" : ""}
                    >
                      <td className="border-b border-line/80 px-2 py-3">
                        <p
                          className={cn(
                            "text-[11.5px]",
                            row.isTotal
                              ? "font-extrabold text-ink"
                              : "font-semibold text-[#5c4a40]",
                          )}
                        >
                          {row.label}
                        </p>
                      </td>
                      <td
                        className={cn(
                          "tabular border-b border-line/80 px-2 py-3 text-right text-[12px]",
                          row.isTotal ? "font-extrabold" : "font-bold",
                          row.amount < 0 ? "text-rose-600" : "text-ink",
                        )}
                      >
                        {rupiah(row.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-brand-tint p-3.5">
              <div>
                <p className="text-[10px] font-semibold text-muted">
                  Titik Impas
                </p>
                <p className="tabular text-[13px] font-extrabold text-ink">
                  {incomeStatement.revenueNet === 0
                    ? "Belum ada transaksi"
                    : incomeStatement.bepUnits === null
                      ? "Harga jual belum menutup biaya bahan"
                      : `${incomeStatement.bepUnits.toLocaleString("id-ID")} porsi (${incomeStatement.bepPerDay ?? 0} porsi/hari)`}
                </p>
              </div>
              <p className="tabular text-[10px] font-bold text-brand">
                Biaya bahan {incomeStatement.foodCostPct.toFixed(1).replace(".", ",")}%
              </p>
            </div>
          </section>

          <section className="card min-w-0 p-5">
            <h2 className="text-[16px] font-bold text-ink">
              Biaya Bahan &amp; Biaya Usaha
            </h2>
            {costComposition.length === 0 ? (
              <div className="mt-4 grid h-[220px] place-items-center rounded-2xl border border-dashed border-line px-4 text-center text-[11px] text-muted">
                Belum ada biaya bahan atau biaya usaha pada periode ini.
              </div>
            ) : (
              <>
                <div className="mt-2 h-[200px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={costComposition}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={48}
                        outerRadius={74}
                        paddingAngle={3}
                        isAnimationActive={false}
                      >
                        {costComposition.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value) => [rupiah(Number(value)), "Biaya"]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-2 space-y-2">
                  {costComposition.map((item) => (
                    <div
                      key={item.name}
                      className="flex items-center gap-2 text-[10.5px]"
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="flex-1 text-[#6b5a50]">{item.name}</span>
                      <span className="tabular font-bold text-ink">
                        {rupiah(item.value)} (
                        {costTotal > 0
                          ? Math.round((item.value / costTotal) * 100)
                          : 0}
                        %)
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>
      ) : null}

      {/* Tab 2: Laporan Arus Kas Metode Langsung */}
      {tab === "arus_kas" ? (
        <div className="mt-4 grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
          <section className="card min-w-0 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-bold text-ink">
                  Laporan Arus Kas (Metode Langsung)
                </h2>
                <p className="mt-0.5 text-[10px] text-muted">
                  Uang yang benar-benar masuk dan keluar selama periode ini.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-[9.5px] font-bold text-emerald-700">
                <CheckCircle2 size={12} />
                Saldo Awal + Bersih ={" "}
                {rupiah(cashFlowStatement.closingCash)}
              </span>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[460px] border-separate border-spacing-0 text-left">
                <thead>
                  <tr className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#6b5a50]">
                    <th className="border-b border-line px-2 py-2">Uraian</th>
                    <th className="border-b border-line px-2 py-2 text-right">Jumlah (Rp)</th>
                  </tr>
                </thead>
                <tbody>
                  {cashFlowStatement.rows.map((row) => (
                    <tr
                      key={row.label}
                      className={row.isTotal ? "bg-brand-tint/50" : ""}
                    >
                      <td className="border-b border-line/80 px-2 py-3">
                        <p
                          className={cn(
                            "text-[11.5px]",
                            row.isTotal
                              ? "font-extrabold text-ink"
                              : "font-semibold text-[#5c4a40]",
                          )}
                        >
                          {row.label}
                        </p>
                      </td>
                      <td
                        className={cn(
                          "tabular border-b border-line/80 px-2 py-3 text-right text-[12px]",
                          row.isTotal ? "font-extrabold" : "font-bold",
                          row.amount < 0 ? "text-rose-600" : "text-ink",
                        )}
                      >
                        {rupiah(row.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card min-w-0 p-5">
            <h2 className="text-[16px] font-bold text-ink">
              Ringkasan 3 Aktivitas Arus Kas
            </h2>
            <p className="mt-0.5 text-[10px] text-muted">
              Perbandingan kas bersih dari Operasi, Investasi, dan Pendanaan.
            </p>
            <div className="mt-4 h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={cashflowChartData}
                  margin={{ top: 10, right: 8, left: 4, bottom: 0 }}
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="#f4e9e0"
                    strokeDasharray="3 4"
                  />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#6b5a50", fontSize: 10.5 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    width={48}
                    tick={{ fill: "#6b5a50", fontSize: 9.5 }}
                    tickFormatter={(v: number) =>
                      v === 0 ? "0" : compactRupiah(v).replace("Rp ", "")
                    }
                  />
                  <ReferenceLine y={0} stroke="#efe3da" />
                  <Tooltip
                    formatter={(value) => [rupiah(Number(value)), "Arus Kas"]}
                  />
                  <Bar
                    dataKey="nilai"
                    radius={[6, 6, 0, 0]}
                    isAnimationActive={false}
                  >
                    {cashflowChartData.map((d) => (
                      <Cell key={d.name} fill={d.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      ) : null}

      {/* Tab 3: Neraca Ringkas */}
      {tab === "neraca" ? (
        <section className="card mt-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-bold text-ink">
                Neraca · {jakartaDateLabel(balanceSheet.asOfDate)}
              </h2>
              <p className="mt-0.5 text-[10px] text-muted">
                Ringkasan aset, tagihan, dan modal usaha.
              </p>
            </div>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-bold",
                balanceSheet.isBalanced
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-rose-50 text-rose-700",
              )}
            >
              <CheckCircle2 size={13} />
              {balanceSheet.isBalanced
                ? "Seimbang"
                : "Perlu periksa catatan transaksi"}
            </span>
          </div>

          {balanceSheet.hasNegativeInventory ? (
            <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-[10.5px] text-[#9a3412]">
              <TriangleExclamationPoint size={16} className="mt-0.5 shrink-0" />
              <span>
                Sebagian stok tercatat minus. Periksa dan sesuaikan jumlah bahan di{" "}
                <Link href="/stok" className="font-bold underline">
                  halaman Stok
                </Link>
                .
              </span>
            </div>
          ) : null}

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[480px] border-separate border-spacing-0 text-left">
              <thead>
                <tr className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#6b5a50]">
                  <th className="border-b border-line px-2 py-2">Uraian</th>
                  <th className="border-b border-line px-2 py-2 text-right">Jumlah (Rp)</th>
                </tr>
              </thead>
              <tbody>
                {balanceSheet.rows.map((row) => (
                  <tr
                    key={row.label}
                    className={row.isTotal ? "bg-brand-tint/50" : ""}
                  >
                    <td className="border-b border-line/80 px-2 py-3">
                      <p
                        className={cn(
                          "text-[11.5px]",
                          row.isTotal
                            ? "font-extrabold text-ink"
                            : "font-semibold text-[#5c4a40]",
                        )}
                      >
                        {row.label}
                      </p>
                    </td>
                    <td
                      className={cn(
                        "tabular border-b border-line/80 px-2 py-3 text-right text-[12px]",
                        row.isTotal ? "font-extrabold" : "font-bold",
                        row.amount < 0 ? "text-rose-600" : "text-ink",
                      )}
                    >
                      {rupiah(row.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {tab === "perubahan_ekuitas" ? (
        <section className="card mt-4 p-5">
          <div>
            <h2 className="text-[16px] font-bold text-ink">Laporan Perubahan Ekuitas</h2>
            <p className="mt-1 text-[11px] text-muted">Perubahan hak pemilik selama {periodLabel}.</p>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[460px] border-separate border-spacing-0 text-left">
              <thead>
                <tr className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#6b5a50]">
                  <th className="border-b border-line px-2 py-2">Uraian</th>
                  <th className="border-b border-line px-2 py-2 text-right">Jumlah (Rp)</th>
                </tr>
              </thead>
              <tbody>
                {equityStatement.rows.map((row) => (
                  <tr key={row.label} className={row.isTotal ? "bg-brand-tint/50" : ""}>
                    <td className={cn("border-b border-line/80 px-2 py-3 text-[12px]", row.isTotal ? "font-extrabold text-ink" : "font-medium text-[#5c4a40]")}>
                      {row.label}
                    </td>
                    <td className={cn("tabular border-b border-line/80 px-2 py-3 text-right text-[12px]", row.isTotal ? "font-extrabold" : "font-semibold", row.amount < 0 ? "text-rose-600" : "text-ink")}>
                      {rupiah(row.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {tab === "calk" ? (
        <section className="card mt-4 p-5">
          <div>
            <h2 className="text-[16px] font-bold text-ink">Catatan atas Laporan Keuangan</h2>
            <p className="mt-1 text-[11px] text-muted">Rincian singkat untuk membantu membaca angka laporan.</p>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[540px] border-separate border-spacing-0 text-left">
              <thead>
                <tr className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#6b5a50]">
                  <th className="border-b border-line px-2 py-2">Catatan</th>
                  <th className="border-b border-line px-2 py-2">Keterangan</th>
                  <th className="border-b border-line px-2 py-2 text-right">Jumlah (Rp)</th>
                </tr>
              </thead>
              <tbody>
                {calkRows.map((row, index) => (
                  <tr key={row.section} className={index % 2 === 1 ? "bg-brand-tint/30" : ""}>
                    <td className="border-b border-line/80 px-2 py-3 align-top text-[11.5px] font-semibold text-ink">{index + 1}. {row.section}</td>
                    <td className="border-b border-line/80 px-2 py-3 text-[11px] leading-relaxed text-[#5c4a40]">{row.detail}</td>
                    <td className="tabular border-b border-line/80 px-2 py-3 text-right text-[11.5px] font-semibold text-ink">{row.amount === undefined ? "—" : rupiah(row.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {tab === "akun" ? (
        <section className="card mt-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-bold text-ink">Daftar Akun</h2>
              <p className="mt-1 max-w-[620px] text-[11px] leading-relaxed text-muted">
                Akun bawaan dan akun tambahan usaha. Akun tambahan dibuat di bawah kelompok akun yang sesuai agar laporan tetap rapi.
              </p>
            </div>
            {isOwner ? (
              <button
                type="button"
                onClick={() => {
                  setAccountError("");
                  setAccountFormOpen((open) => !open);
                }}
                className="flex min-h-11 items-center gap-2 rounded-full bg-brand-deep px-4 text-[11px] font-bold text-white transition hover:bg-[#7c2d12]"
              >
                <Plus size={15} /> Tambah akun
              </button>
            ) : null}
          </div>

          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-3 text-[10.5px] leading-relaxed text-amber-900">
            Akun tambahan disimpan sebagai subakun. Jurnal otomatis dan saldo laporan tetap tercatat pada kelompok akun induknya.
          </div>

          {accountFormOpen && isOwner ? (
            <div className="mt-4 rounded-2xl border border-line bg-brand-tint/40 p-4">
              <h3 className="text-[12px] font-bold text-ink">Tambah akun baru</h3>
              <p className="mt-1 text-[10.5px] text-muted">Pilih kelompok yang paling sesuai; kode akun dibuat otomatis.</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <label>
                  <span className="text-[10.5px] font-semibold text-[#6b5a50]">Nama akun</span>
                  <input
                    value={accountName}
                    maxLength={60}
                    onChange={(event) => {
                      setAccountName(event.target.value);
                      setAccountError("");
                    }}
                    placeholder="Contoh: Promosi media sosial"
                    className="mt-1 h-11 w-full rounded-lg border border-line bg-white px-3 text-[11.5px] outline-none focus:border-brand"
                  />
                </label>
                <label>
                  <span className="text-[10.5px] font-semibold text-[#6b5a50]">Kelompok akun</span>
                  <select
                    value={accountParentCode}
                    onChange={(event) => setAccountParentCode(event.target.value as AccountCode)}
                    className="mt-1 h-11 w-full rounded-lg border border-line bg-white px-3 text-[11.5px] outline-none focus:border-brand"
                  >
                    {ACCOUNT_PARENT_OPTIONS.map((option) => (
                      <option key={option.code} value={option.code}>{option.label}</option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={saveAccount}
                  className="min-h-11 rounded-full bg-brand-deep px-5 text-[11px] font-bold text-white"
                >
                  Simpan akun
                </button>
              </div>
              {accountError ? <p role="alert" className="mt-2 text-[10.5px] font-semibold text-rose-700">{accountError}</p> : null}
            </div>
          ) : null}

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[620px] border-separate border-spacing-0 text-left">
              <thead>
                <tr className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#6b5a50]">
                  <th className="border-b border-line px-2 py-2">Kode</th>
                  <th className="border-b border-line px-2 py-2">Nama akun</th>
                  <th className="border-b border-line px-2 py-2">Kelompok</th>
                  <th className="border-b border-line px-2 py-2">Jenis</th>
                </tr>
              </thead>
              <tbody>
                {accountRows.map((account) => (
                  <tr key={account.code}>
                    <td className="tabular border-b border-line/80 px-2 py-3 text-[11px] font-semibold text-muted">{account.code}</td>
                    <td className="border-b border-line/80 px-2 py-3 text-[11.5px] font-semibold text-ink">
                      {account.name}
                      {account.kind === "Tambahan" ? <span className="mt-0.5 block text-[10px] font-normal text-muted">Induk: {account.parent}</span> : null}
                    </td>
                    <td className="border-b border-line/80 px-2 py-3 text-[11px] text-[#5c4a40]">{account.group}</td>
                    <td className="border-b border-line/80 px-2 py-3 text-[10.5px] text-muted">{account.kind}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Tab 4: Prediksi Arus Kas */}
      {tab === "prediksi" ? (
        <div className="mt-4 space-y-4">
          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-bold text-ink">
                  Prediksi Arus Kas {horizon} Hari ke Depan
                </h2>
                <p className="mt-0.5 text-[10.5px] text-muted">
                  Menggabungkan pola omzet harian, estimasi restock mendekati
                  belanja stok, biaya rutin, dan tagihan jatuh tempo.
                </p>
              </div>
              <div className="flex gap-1.5 rounded-full border border-line bg-brand-tint/40 p-1">
                {([7, 14, 30] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setHorizon(h)}
                    className={cn(
                      "h-11 rounded-full px-3.5 text-[11px] font-bold transition",
                      horizon === h
                        ? "bg-brand-deep text-white"
                        : "text-[#6b5a50] hover:bg-white",
                    )}
                  >
                    {h} Hari
                  </button>
                ))}
              </div>
            </div>

            {forecast.usedExpenseFallback ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-[10.5px] text-[#9a3412]">
                <span>
                  Jadwal Biaya Rutin belum diisi — prediksi memakai rata-rata
                  biaya operasional historis.
                </span>
                {isOwner ? (
                  <button
                    type="button"
                    onClick={() => setModal("recurring")}
                    className="min-h-[44px] rounded-full bg-white px-4 text-[10.5px] font-bold text-brand-deep shadow-xs"
                  >
                    Atur Biaya Rutin
                  </button>
                ) : null}
              </div>
            ) : null}

            {forecast.cashCrunchWarning.hasRisk ? (
              <div
                className={cn(
                  "mt-3 flex items-start gap-2.5 rounded-2xl border p-3.5 text-[11px]",
                  forecast.cashCrunchWarning.isCritical
                    ? "border-rose-300 bg-rose-50 text-rose-900"
                    : "border-amber-300 bg-amber-50 text-amber-900",
                )}
              >
                <TriangleExclamationPoint
                  size={17}
                  className="mt-0.5 shrink-0"
                />
                <div>
                  <p className="font-extrabold">
                    {forecast.cashCrunchWarning.isCritical
                      ? "Peringatan Risiko Kas Negatif (Cash Crunch)"
                      : "Waspada Pengetatan Kas di Bawah Buffer Aman"}
                  </p>
                  <p className="mt-0.5">
                    Proyeksi kas turun di bawah kebutuhan tiga hari (
                    {rupiah(forecast.safetyBuffer)}) mulai{" "}
                    <b>
                      {forecast.cashCrunchWarning.firstCrunchDate
                        ? jakartaDateLabel(
                            forecast.cashCrunchWarning.firstCrunchDate,
                          )
                        : "periode ini"}
                    </b>{" "}
                    dengan selisih{" "}
                    <b className="tabular">
                      {rupiah(forecast.cashCrunchWarning.shortfallAmount)}
                    </b>
                    . Pertimbangkan opsi konsultan di bawah ini.
                  </p>
                </div>
              </div>
            ) : null}

            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                {
                  label: "Saldo Kas Awal",
                  value: rupiah(forecast.startingCash),
                  note: `Per ${jakartaDateLabel(forecast.asOfDate)}`,
                },
                {
                  label: "Titik Kas Terendah",
                  value: rupiah(forecast.minProjectedCash),
                  note: `Buffer aman: ${rupiah(forecast.safetyBuffer)}`,
                },
                {
                  label: "Batas Aman Belanja Stok",
                  value: rupiah(forecast.safeRestockBudget),
                  note: "Budget restock tanpa ganggu buffer",
                },
                {
                  label: "Batas Aman Prive Pemilik",
                  value: rupiah(forecast.safePriveLimit),
                  note: "Maksimal tarik prive yang aman",
                },
              ].map((card) => (
                <div
                  key={card.label}
                  className="rounded-2xl border border-line bg-brand-tint/40 p-3.5"
                >
                  <p className="text-[10px] font-semibold text-muted">
                    {card.label}
                  </p>
                  <p className="tabular mt-1 text-[14.5px] font-extrabold text-ink">
                    {card.value}
                  </p>
                  <p className="mt-0.5 text-[9.5px] text-muted">{card.note}</p>
                </div>
              ))}
            </div>

            <div className="mt-5 h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={forecast.dailySeries}
                  margin={{ top: 10, right: 8, left: 4, bottom: 0 }}
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="#f4e9e0"
                    strokeDasharray="3 4"
                  />
                  <XAxis
                    dataKey="date"
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: string) => `${v.slice(8, 10)}/${v.slice(5, 7)}`}
                    tick={{ fill: "#6b5a50", fontSize: 9.5 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    width={52}
                    tick={{ fill: "#6b5a50", fontSize: 9.5 }}
                    tickFormatter={(v: number) =>
                      v === 0 ? "0" : compactRupiah(v).replace("Rp ", "")
                    }
                  />
                  <ReferenceLine
                    y={forecast.safetyBuffer}
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                    label={{
                      value: "Buffer 3 Hari",
                      fill: "#b45309",
                      fontSize: 9.5,
                      position: "insideTopRight",
                    }}
                  />
                  <Tooltip
                    formatter={(value) => [
                      rupiah(Number(value)),
                      "Proyeksi Saldo Kas",
                    ]}
                    labelFormatter={(_, payload) => {
                      const d = payload?.[0]?.payload as
                        | (typeof forecast.dailySeries)[number]
                        | undefined;
                      if (!d) return "";
                      return `${d.label} · Masuk ${compactRupiah(d.projectedCashIn)} | Keluar ${compactRupiah(d.projectedRestockOut + d.projectedExpenseOut + d.projectedPayableOut)}`;
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="endingCash"
                    stroke="#ea580c"
                    strokeWidth={2.5}
                    fill="#ffe8d5"
                    fillOpacity={0.65}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Consultant Options */}
          <section className="card p-5">
            <h3 className="text-[15px] font-bold text-ink">
              Opsi Konsultan &amp; Simulasi Trade-off
            </h3>
            <p className="mt-0.5 text-[10.5px] text-muted">
              Pilih skenario yang paling sesuai dengan kondisi kas dan target
              penjualan toko Anda.
            </p>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              {forecast.options.map((opt) => (
                <div
                  key={opt.id}
                  className="flex flex-col justify-between rounded-2xl border border-line bg-brand-tint/40 p-4"
                >
                  <div>
                    <p className="text-[12px] font-extrabold text-ink">
                      {opt.title}
                    </p>
                    <p className="tabular mt-1.5 text-[11px] font-bold text-brand">
                      Estimasi dampak kas: {rupiah(opt.impactRp)}
                    </p>
                    <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted">
                      Trade-off: {opt.tradeoff}
                    </p>
                  </div>
                  <div className="mt-3">
                    {opt.id === "opt-menu-margin" ? (
                      <Link
                        href="/pricing"
                        className="inline-flex h-11 w-full items-center justify-center rounded-full border border-line bg-white px-3 text-[10.5px] font-bold text-brand-deep transition hover:bg-brand-tint"
                      >
                        {opt.actionLabel}
                      </Link>
                    ) : opt.id === "opt-stagger-restock" ? (
                      <Link
                        href="/stok"
                        className="inline-flex h-11 w-full items-center justify-center rounded-full border border-line bg-white px-3 text-[10.5px] font-bold text-brand-deep transition hover:bg-brand-tint"
                      >
                        {opt.actionLabel}
                      </Link>
                    ) : isOwner ? (
                      <button
                        type="button"
                        onClick={() => setModal("owner_tx")}
                        className="h-11 w-full rounded-full border border-line bg-white px-3 text-[10.5px] font-bold text-brand-deep transition hover:bg-brand-tint"
                      >
                        {opt.actionLabel}
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Forecast daily schedule */}
          <section className="card p-5">
            <h3 className="text-[15px] font-bold text-ink">
              Rincian Proyeksi Harian
            </h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[780px] border-separate border-spacing-0 text-left text-[11px]">
                <thead>
                  <tr className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-[#6b5a50]">
                    <th className="border-b border-line pb-2">Tanggal</th>
                    <th className="border-b border-line pb-2 text-right">
                      Kas Masuk
                    </th>
                    <th className="border-b border-line pb-2 text-right">
                      Belanja stok
                    </th>
                    <th className="border-b border-line pb-2 text-right">
                      Biaya Rutin
                    </th>
                    <th className="border-b border-line pb-2 text-right">
                      Jatuh Tempo
                    </th>
                    <th className="border-b border-line pb-2 text-right">
                      Saldo Akhir
                    </th>
                    <th className="border-b border-line pb-2 pl-4">
                      Agenda Kas
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {forecast.dailySeries.map((day) => (
                    <tr key={day.date} className="hover:bg-brand-tint/40">
                      <td className="border-b border-line/70 py-2.5 font-semibold text-ink">
                        {day.label}
                      </td>
                      <td className="tabular border-b border-line/70 py-2.5 text-right text-emerald-700">
                        +{compactRupiah(day.projectedCashIn)}
                      </td>
                      <td className="tabular border-b border-line/70 py-2.5 text-right text-[#6b5a50]">
                        {day.projectedRestockOut > 0
                          ? `-${compactRupiah(day.projectedRestockOut)}`
                          : "—"}
                      </td>
                      <td className="tabular border-b border-line/70 py-2.5 text-right text-[#6b5a50]">
                        {day.projectedExpenseOut > 0
                          ? `-${compactRupiah(day.projectedExpenseOut)}`
                          : "—"}
                      </td>
                      <td className="tabular border-b border-line/70 py-2.5 text-right text-rose-600">
                        {day.projectedPayableOut > 0
                          ? `-${compactRupiah(day.projectedPayableOut)}`
                          : "—"}
                      </td>
                      <td
                        className={cn(
                          "tabular border-b border-line/70 py-2.5 text-right font-extrabold",
                          day.endingCash < forecast.safetyBuffer
                            ? "text-rose-600"
                            : "text-ink",
                        )}
                      >
                        {rupiah(day.endingCash)}
                      </td>
                      <td className="border-b border-line/70 py-2.5 pl-4 text-[10px] text-muted">
                        {day.events.length > 0 ? day.events.join(", ") : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}

      {/* Catatan transaksi dan perubahan stok */}
      {tab === "audit" ? (
        <section className="card mt-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-bold text-ink">
                Lihat Catatan Transaksi &amp; Stok
              </h2>
              <p className="mt-0.5 text-[10.5px] text-muted">
                Catatan transaksi, perubahan stok, dan aktivitas pengguna.
              </p>
            </div>
            <div className="flex gap-1.5 rounded-full border border-line bg-brand-tint/40 p-1">
              <button
                type="button"
                onClick={() => setAuditSubTab("jurnal")}
                className={cn(
                  "flex h-11 items-center gap-1.5 rounded-full px-3.5 text-[11px] font-bold transition",
                  auditSubTab === "jurnal"
                    ? "bg-brand-deep text-white"
                    : "text-[#6b5a50]",
                )}
              >
                <BookOpen size={13} />
                Jurnal ({journals.length})
              </button>
              <button
                type="button"
                onClick={() => setAuditSubTab("kartu_stok")}
                className={cn(
                  "flex h-11 items-center gap-1.5 rounded-full px-3.5 text-[11px] font-bold transition",
                  auditSubTab === "kartu_stok"
                    ? "bg-brand-deep text-white"
                    : "text-[#6b5a50]",
                )}
              >
                <Receipt size={13} />
                Kartu Stok ({stockMovements.length})
              </button>
              <button
                type="button"
                onClick={() => setAuditSubTab("aktivitas")}
                className={cn(
                  "flex h-11 items-center gap-1.5 rounded-full px-3.5 text-[11px] font-bold transition",
                  auditSubTab === "aktivitas"
                    ? "bg-brand-deep text-white"
                    : "text-[#6b5a50]",
                )}
              >
                <ShieldAlert size={13} />
                Aktivitas ({snapshot.activityLog?.length ?? 0})
              </button>
            </div>
          </div>

          {auditSubTab === "jurnal" ? (
            <div className="mt-4 space-y-3">
              {journals.slice(0, 40).map((entry) => {
                const sumD = entry.lines.reduce((s, l) => s + l.debit, 0);
                const sumC = entry.lines.reduce((s, l) => s + l.credit, 0);
                return (
                  <div
                    key={entry.id}
                    className="rounded-2xl border border-line p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="rounded-full bg-brand-tint px-2 py-0.5 text-[9.5px] font-bold uppercase text-brand">
                          {JOURNAL_SOURCE_LABELS[entry.sourceType]}
                        </span>
                        <span className="ml-2 text-[11.5px] font-bold text-ink">
                          {entry.summary}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-muted">
                        <span>
                          {jakartaDateLabel(entry.occurredAt)}{" "}
                          {jakartaTimeLabel(entry.occurredAt)}
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 font-bold",
                            sumD === sumC
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-rose-50 text-rose-700",
                          )}
                        >
                          {sumD === sumC ? "Seimbang" : "Selisih"}
                        </span>
                      </div>
                    </div>
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full min-w-[420px] text-[10.5px]">
                        <thead>
                          <tr className="border-b border-line text-[9px] uppercase text-[#6b5a50]">
                            <th className="pb-1 text-left">Akun</th>
                            <th className="pb-1 text-right">Debit</th>
                            <th className="pb-1 text-right">Kredit</th>
                          </tr>
                        </thead>
                        <tbody>
                          {entry.lines.map((line, i) => (
                            <tr key={`${entry.id}-${i}`}>
                              <td className="py-1 text-[#5c4a40]">
                                <span className="font-mono text-[10px] font-bold text-ink">
                                  {line.accountCode}
                                </span>{" "}
                                {line.accountName}
                              </td>
                              <td className="tabular py-1 text-right font-semibold text-ink">
                                {line.debit > 0 ? rupiah(line.debit) : "—"}
                              </td>
                              <td className="tabular py-1 text-right font-semibold text-ink">
                                {line.credit > 0 ? rupiah(line.credit) : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
              {journals.length > 40 ? (
                <p className="text-center text-[10.5px] text-muted">
                  Menampilkan 40 jurnal terbaru dari {journals.length} entri.
                </p>
              ) : null}
            </div>
          ) : auditSubTab === "kartu_stok" ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[760px] border-separate border-spacing-0 text-left text-[11px]">
                <thead>
                  <tr className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-[#6b5a50]">
                    <th className="border-b border-line pb-2">Waktu</th>
                    <th className="border-b border-line pb-2">Bahan</th>
                    <th className="border-b border-line pb-2">Tipe</th>
                    <th className="border-b border-line pb-2 text-right">Qty</th>
                    <th className="border-b border-line pb-2 text-right">
                      Biaya per unit
                    </th>
                    <th className="border-b border-line pb-2 text-right">
                      Nilai Persediaan
                    </th>
                    <th className="border-b border-line pb-2 text-right">
                      Saldo Akhir
                    </th>
                    <th className="border-b border-line pb-2 text-right">
                      Avg Baru
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {stockMovements.slice(0, 50).map((mov) => {
                    const ing = ingredients.find(
                      (i) => i.id === mov.ingredientId,
                    );
                    return (
                      <tr key={mov.id}>
                        <td className="border-b border-line/70 py-2 text-muted">
                          {jakartaDateLabel(mov.occurredAt)}
                        </td>
                        <td className="border-b border-line/70 py-2 font-semibold text-ink">
                          {ing?.name ?? mov.ingredientId}
                        </td>
                        <td className="border-b border-line/70 py-2 uppercase text-[9.5px] font-bold text-brand">
                          {mov.type}
                        </td>
                        <td
                          className={cn(
                            "tabular border-b border-line/70 py-2 text-right font-bold",
                            mov.qty >= 0 ? "text-emerald-700" : "text-rose-600",
                          )}
                        >
                          {mov.qty > 0 ? "+" : ""}
                          {mov.qty.toLocaleString("id-ID")}
                        </td>
                        <td className="tabular border-b border-line/70 py-2 text-right text-[#6b5a50]">
                          {rupiah(Math.round(mov.unitCost))}
                        </td>
                        <td className="tabular border-b border-line/70 py-2 text-right font-semibold text-ink">
                          {rupiah(mov.totalValue)}
                        </td>
                        <td className="tabular border-b border-line/70 py-2 text-right text-ink">
                          {mov.balanceAfter.toLocaleString("id-ID")}
                        </td>
                        <td className="tabular border-b border-line/70 py-2 text-right text-[#6b5a50]">
                          {mov.avgCostAfter > 0
                            ? rupiah(Math.round(mov.avgCostAfter))
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              {(snapshot.activityLog ?? []).length === 0 ? (
                <p className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-[11px] text-muted">
                  Aktivitas per akun akan tercatat mulai dari transaksi berikutnya.
                </p>
              ) : (
                <table className="w-full min-w-[680px] border-separate border-spacing-0 text-left text-[11px]">
                  <thead>
                    <tr className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-[#6b5a50]">
                      <th className="border-b border-line pb-2">Waktu</th>
                      <th className="border-b border-line pb-2">Akun</th>
                      <th className="border-b border-line pb-2">Aktivitas</th>
                      <th className="border-b border-line pb-2">Keterangan</th>
                      <th className="border-b border-line pb-2">ID transaksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(snapshot.activityLog ?? []).slice(0, 500).map((entry) => {
                      const actionLabels: Record<
                        typeof entry.action,
                        string
                      > = {
                        sale_created: "Penjualan",
                        sale_voided: "Void penjualan",
                        purchase_recorded: "Belanja stok",
                        stock_opname: "Opname stok",
                        stock_waste: "Bahan rusak",
                      };
                      return (
                        <tr key={entry.id}>
                          <td className="border-b border-line/70 py-2.5 text-muted">
                            {jakartaDateLabel(entry.occurredAt)}{" "}
                            {jakartaTimeLabel(entry.occurredAt)}
                          </td>
                          <td className="border-b border-line/70 py-2.5 font-semibold text-ink">
                            {entry.actorEmail || "Akun lama"}
                          </td>
                          <td className="border-b border-line/70 py-2.5 font-bold text-brand-deep">
                            {actionLabels[entry.action]}
                          </td>
                          <td className="border-b border-line/70 py-2.5 text-[#6b5a50]">
                            {entry.description}
                          </td>
                          <td className="border-b border-line/70 py-2.5 font-mono text-[9.5px] text-muted">
                            {entry.entityId}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
              {(snapshot.activityLog?.length ?? 0) > 500 ? (
                <p className="mt-3 text-center text-[10.5px] text-muted">
                  Menampilkan 500 aktivitas terbaru.
                </p>
              ) : null}
            </div>
          )}
        </section>
      ) : null}

      {modal === "expense" ? (
        <ExpenseModal
          onClose={() => setModal(null)}
          onSave={(input) => {
            const res = addExpense(input);
            if (res.ok) {
              showNotice(
                `Biaya ${input.category} (${rupiah(input.amount)}) tercatat.`,
              );
              return { ok: true };
            }
            return { ok: false, error: res.error };
          }}
        />
      ) : null}

      {modal === "payables" ? (
        <PayablesModal
          onClose={() => setModal(null)}
          onNotice={showNotice}
        />
      ) : null}

      {modal === "owner_tx" ? (
        <OwnerTxModal
          safePriveLimit={forecast.safePriveLimit}
          onClose={() => setModal(null)}
          onSave={(input) => {
            const res = addOwnerTransaction(input);
            if (res.ok) {
              showNotice(`Transaksi pemilik (${rupiah(input.amount)}) tercatat.`);
              return { ok: true };
            }
            return { ok: false, error: res.error };
          }}
        />
      ) : null}

      {modal === "recurring" ? (
        <RecurringModal onClose={() => setModal(null)} />
      ) : null}
    </>
  );
}
