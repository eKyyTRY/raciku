"use client";

import { useMemo, useState } from "react";
import {
  Boxes,
  Check,
  ClipboardCheck,
  PackageCheck,
  Pencil,
  Search,
  ShoppingCart,
  TriangleExclamationPoint,
  Wallet,
  X,
} from "lucide-react";
import {
  reorderPoint,
  stockDays,
  stockStatus,
  suggestedPurchaseQty,
  unitCostOf,
} from "@/lib/calc";
import type { StockItem, StockMovement } from "@/lib/data";
import { useData } from "@/lib/store";
import { cn, rupiah } from "@/lib/utils";

type ModalMode = "opname" | "price" | "purchase";

function StatusPill({ status }: { status: ReturnType<typeof stockStatus> }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[9.5px] font-bold",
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
  );
}

function MovementRow({ movement }: { movement: StockMovement }) {
  const labels: Record<StockMovement["type"], string> = {
    masuk: "Masuk",
    pakai: "Pakai",
    waste: "Rusak",
    opname: "Opname",
  };
  const tone =
    movement.type === "masuk"
      ? "bg-emerald-50 text-emerald-600"
      : movement.type === "opname"
        ? "bg-amber-50 text-amber-600"
        : "bg-rose-50 text-rose-600";

  return (
    <div className="flex items-center gap-2.5 rounded-xl px-1.5 py-2">
      <span className={cn("rounded-full px-2 py-0.5 text-[8.5px] font-bold", tone)}>
        {labels[movement.type]}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[10px] font-semibold text-ink">
          {movement.note}
        </p>
        <p className="text-[8.5px] text-muted">
          {new Date(movement.occurredAt).toLocaleString("id-ID", {
            day: "2-digit",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </p>
      </div>
      <span
        className={cn(
          "tabular text-[10px] font-bold",
          movement.qty >= 0 ? "text-emerald-600" : "text-rose-500",
        )}
      >
        {movement.qty > 0 ? "+" : ""}
        {movement.qty.toLocaleString("id-ID")}
      </span>
    </div>
  );
}

function StockModal({
  item,
  mode,
  onClose,
  onPrice,
  onOpname,
  onPurchase,
}: {
  item: StockItem;
  mode: ModalMode;
  onClose: () => void;
  onPrice: (price: number) => void;
  onOpname: (counted: number) => void;
  onPurchase: (qty: number, price: number) => void;
}) {
  const [value, setValue] = useState(
    mode === "opname"
      ? String(item.stock)
      : mode === "price"
        ? String(item.price)
        : String(Math.max(1, suggestedPurchaseQty(item))),
  );
  const [price, setPrice] = useState(String(item.price));
  const [error, setError] = useState("");

  const title =
    mode === "opname"
      ? "Opname Stok"
      : mode === "price"
        ? "Ubah Harga Beli"
        : "Catat Pembelian";

  function submit() {
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0) {
      setError("Nilai harus berupa angka 0 atau lebih.");
      return;
    }
    if (mode === "opname") {
      onOpname(number);
    } else if (mode === "price") {
      if (number <= 0) {
        setError("Harga beli harus lebih dari 0.");
        return;
      }
      onPrice(number);
    } else {
      if (number <= 0) {
        setError("Jumlah pembelian harus lebih dari 0.");
        return;
      }
      onPurchase(number, Number(price) || item.price);
    }
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stock-modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-brand-deep/35 p-3 backdrop-blur-sm sm:items-center sm:p-5"
    >
      <div className="w-full max-w-[420px] rounded-[26px] border border-line bg-white p-5 shadow-[0_30px_80px_-30px_rgba(28,20,16,0.55)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#a3938a]">
              {item.name}
            </p>
            <h2
              id="stock-modal-title"
              className="mt-1 text-[19px] font-extrabold tracking-[-0.03em] text-ink"
            >
              {title}
            </h2>
            <p className="mt-1 text-[10px] leading-relaxed text-muted">
              Stok saat ini {item.stock.toLocaleString("id-ID")} {item.usageUnit}{" "}
              · {item.purchaseUnit} → {item.usageUnit} (×{item.conversion})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-tint text-[#6b5a50] transition hover:bg-brand-soft"
          >
            <X size={16} />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {mode === "opname" ? (
            <label className="block">
              <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#a3938a]">
                Hasil hitung fisik ({item.usageUnit})
              </span>
              <input
                inputMode="numeric"
                value={value}
                onChange={(event) => {
                  setValue(event.target.value.replace(/[^\d.]/g, ""));
                  setError("");
                }}
                className="tabular mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3.5 text-[12px] font-semibold outline-none focus:border-[#f5c9a8] focus:bg-white"
              />
              <span className="mt-1 block text-[9px] text-muted">
                Selisih dicatat sebagai susut, riwayat tidak ditimpa.
              </span>
            </label>
          ) : null}

          {mode === "price" ? (
            <label className="block">
              <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#a3938a]">
                Harga beli per {item.purchaseUnit}
              </span>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-[#a3938a]">
                  Rp
                </span>
                <input
                  inputMode="numeric"
                  value={value}
                  onChange={(event) => {
                    setValue(event.target.value.replace(/[^\d]/g, ""));
                    setError("");
                  }}
                  className="tabular h-11 w-full rounded-xl border border-line bg-brand-tint/40 pl-9 pr-3.5 text-[12px] font-semibold outline-none focus:border-[#f5c9a8] focus:bg-white"
                />
              </div>
              <span className="mt-1 block text-[9px] text-muted">
                HPP semua menu yang memakai bahan ini dihitung ulang.
              </span>
            </label>
          ) : null}

          {mode === "purchase" ? (
            <>
              <label className="block">
                <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#a3938a]">
                  Jumlah beli ({item.purchaseUnit})
                </span>
                <input
                  inputMode="decimal"
                  value={value}
                  onChange={(event) => {
                    setValue(event.target.value.replace(/[^\d.]/g, ""));
                    setError("");
                  }}
                  className="tabular mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3.5 text-[12px] font-semibold outline-none focus:border-[#f5c9a8] focus:bg-white"
                />
              </label>
              <label className="block">
                <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#a3938a]">
                  Harga beli per {item.purchaseUnit}
                </span>
                <div className="relative mt-1.5">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-[#a3938a]">
                    Rp
                  </span>
                  <input
                    inputMode="numeric"
                    value={price}
                    onChange={(event) => {
                      setPrice(event.target.value.replace(/[^\d]/g, ""));
                      setError("");
                    }}
                    className="tabular h-11 w-full rounded-xl border border-line bg-brand-tint/40 pl-9 pr-3.5 text-[12px] font-semibold outline-none focus:border-[#f5c9a8] focus:bg-white"
                  />
                </div>
              </label>
            </>
          ) : null}

          {error ? (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-[10px] font-semibold text-rose-600">
              {error}
            </p>
          ) : null}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-11 flex-1 rounded-full border border-line bg-white text-[11px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={submit}
              className="h-11 flex-[1.3] rounded-full bg-brand-deep text-[11px] font-bold text-white transition hover:bg-[#7c2d12]"
            >
              Simpan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function StokPage() {
  const {
    stock,
    movements,
    settings,
    recordPurchase,
    recordOpname,
    updateStockPrice,
  } = useData();
  const [query, setQuery] = useState("");
  const [purchased, setPurchased] = useState(false);
  const [modal, setModal] = useState<{ item: StockItem; mode: ModalMode } | null>(
    null,
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return stock.filter(
      (item) =>
        !needle ||
        item.name.toLowerCase().includes(needle) ||
        item.purchaseUnit.toLowerCase().includes(needle),
    );
  }, [stock, query]);

  const critical = stock.filter((item) => stockStatus(item) !== "Aman");

  const totalValue = stock.reduce(
    (total, item) => total + (item.stock / item.conversion) * item.price,
    0,
  );

  const suggestions = critical
    .map((item) => {
      const qty = suggestedPurchaseQty(item);
      return {
        item,
        qty,
        cost: qty * item.price,
      };
    })
    .filter((entry) => entry.qty > 0);

  const suggestionTotal = suggestions.reduce(
    (total, entry) => total + entry.cost,
    0,
  );

  function recordAllPurchases() {
    suggestions.forEach((entry) =>
      recordPurchase(entry.item.id, entry.qty),
    );
    setPurchased(true);
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#a3938a]">
            Stok bahan · {stock.length} SKU · ambang margin {settings.minMargin}%
          </p>
          <h1 className="mt-1 text-[28px] font-extrabold leading-none tracking-[-0.045em] text-ink sm:text-[32px]">
            Stok &amp; Pembelian
          </h1>
          <p className="mt-2 text-[11px] font-medium text-muted">
            Pantau sisa bahan, hari tersisa, dan saran beli.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            const first = stock[0];
            if (first) setModal({ item: first, mode: "opname" });
          }}
          className="flex h-11 items-center gap-2 rounded-full border border-line bg-white/80 px-4 text-[11px] font-bold text-[#6b5a50] transition hover:bg-white"
        >
          <PackageCheck size={15} />
          Opname Stok
        </button>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: "Total bahan",
            value: `${stock.length} SKU`,
            icon: Boxes,
            tint: "bg-brand-tint text-brand",
          },
          {
            label: "Perlu perhatian",
            value: `${critical.length} bahan`,
            icon: TriangleExclamationPoint,
            tint: "bg-amber-50 text-amber-600",
          },
          {
            label: "Nilai stok",
            value: rupiah(totalValue),
            icon: Wallet,
            tint: "bg-sky-50 text-sky-600",
          },
          {
            label: "Saran beli",
            value: rupiah(suggestionTotal),
            icon: ShoppingCart,
            tint: "bg-emerald-50 text-emerald-600",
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
          </div>
        ))}
      </div>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1.45fr)_300px]">
        <section className="card min-w-0 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">
              Daftar Bahan
            </h2>
            <div className="relative">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#a3938a]"
              />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari bahan..."
                className="h-9 w-[190px] rounded-full border border-line bg-brand-tint/60 pl-9 pr-3 text-[11px] font-medium text-ink outline-none transition placeholder:text-[#b3a196] focus:border-[#f5c9a8] focus:bg-white"
              />
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[780px] border-separate border-spacing-0 text-left">
              <thead>
                <tr className="text-[9px] font-bold uppercase tracking-[0.08em] text-[#a3938a]">
                  <th className="border-b border-line pb-2.5">Bahan</th>
                  <th className="border-b border-line pb-2.5 text-right">
                    Stok
                  </th>
                  <th className="border-b border-line pb-2.5 text-right">
                    Min.
                  </th>
                  <th className="border-b border-line pb-2.5 text-right">
                    Cukup
                  </th>
                  <th className="border-b border-line pb-2.5 text-right">
                    ROP
                  </th>
                  <th className="border-b border-line pb-2.5 pl-5">Status</th>
                  <th className="border-b border-line pb-2.5 text-right">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const status = stockStatus(item);
                  const days = stockDays(item);
                  return (
                    <tr
                      key={item.id}
                      className="text-[11px] transition hover:bg-brand-tint/60"
                    >
                      <td className="border-b border-line/80 py-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="grid h-9 w-9 place-items-center rounded-xl text-[16px]"
                            style={{ backgroundColor: item.tint }}
                          >
                            {item.emoji}
                          </span>
                          <div>
                            <p className="text-[11.5px] font-bold text-ink">
                              {item.name}
                            </p>
                            <p className="mt-0.5 text-[9px] text-muted">
                              {item.purchaseUnit} → {item.usageUnit} ·{" "}
                              {rupiah(Math.round(unitCostOf(item)))}
                              /{item.usageUnit}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="tabular border-b border-line/80 py-3 text-right font-semibold text-ink">
                        {item.stock.toLocaleString("id-ID")} {item.usageUnit}
                      </td>
                      <td className="tabular border-b border-line/80 py-3 text-right text-[#6b5a50]">
                        {item.minStock.toLocaleString("id-ID")}
                      </td>
                      <td className="border-b border-line/80 py-3 text-right">
                        <span
                          className={cn(
                            "font-bold",
                            days !== null && days <= 2
                              ? "text-rose-500"
                              : "text-[#6b5a50]",
                          )}
                        >
                          {days === null ? "—" : `${days} hari`}
                        </span>
                      </td>
                      <td className="tabular border-b border-line/80 py-3 text-right text-[#6b5a50]">
                        {reorderPoint(item).toLocaleString("id-ID")}
                      </td>
                      <td className="border-b border-line/80 py-3 pl-5">
                        <StatusPill status={status} />
                      </td>
                      <td className="border-b border-line/80 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setModal({ item, mode: "price" })
                            }
                            aria-label={`Ubah harga ${item.name}`}
                            title="Ubah harga beli"
                            className="grid h-8 w-8 place-items-center rounded-full border border-line bg-white text-[#6b5a50] transition hover:bg-brand-tint hover:text-brand"
                          >
                            <Pencil size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setModal({ item, mode: "opname" })
                            }
                            aria-label={`Opname ${item.name}`}
                            title="Opname stok"
                            className="grid h-8 w-8 place-items-center rounded-full border border-line bg-white text-[#6b5a50] transition hover:bg-brand-tint hover:text-brand"
                          >
                            <ClipboardCheck size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => recordPurchase(item.id, 1)}
                            className="h-8 rounded-full border border-line bg-white px-2.5 text-[9px] font-bold text-[#6b5a50] transition hover:bg-brand-tint hover:text-brand"
                          >
                            +1 {item.purchaseUnit}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {stock.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-10 text-center text-[11px] text-muted"
                    >
                      Belum ada bahan. Data bahan dibuat saat onboarding, atau
                      lengkapi resep menu di halaman Menu &amp; Resep.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-ink">Saran Beli Besok</h2>
            <span className="rounded-full bg-amber-50 px-2 py-1 text-[9px] font-bold text-amber-600">
              {suggestions.length} bahan
            </span>
          </div>

          {purchased ? (
            <div className="mt-6 grid place-items-center rounded-2xl bg-emerald-50 px-4 py-8 text-center">
              <Check size={26} className="text-emerald-600" />
              <p className="mt-2 text-[12px] font-bold text-emerald-700">
                Pembelian dicatat
              </p>
              <p className="mt-1 text-[10px] text-emerald-600">
                Stok dan HPP terkait sudah diperbarui.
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
                      <span className="text-[15px]">{entry.item.emoji}</span>
                      <p className="flex-1 text-[10.5px] font-bold text-ink">
                        {entry.item.name}
                      </p>
                      <p className="text-[9px] font-bold text-brand">
                        {entry.qty} {entry.item.purchaseUnit}
                      </p>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[9.5px] text-muted">
                      <span>Estimasi biaya</span>
                      <span className="font-semibold text-ink">
                        {rupiah(entry.cost)}
                      </span>
                    </div>
                  </div>
                ))}
                {suggestions.length === 0 ? (
                  <p className="rounded-2xl bg-emerald-50 px-3 py-4 text-center text-[10px] font-semibold text-emerald-700">
                    Semua bahan di atas batas aman.
                  </p>
                ) : null}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-[11px]">
                <span className="font-semibold text-muted">Total estimasi</span>
                <span className="font-extrabold text-brand">
                  {rupiah(suggestionTotal)}
                </span>
              </div>

              <button
                type="button"
                onClick={recordAllPurchases}
                disabled={suggestions.length === 0}
                className="mt-3 h-10 w-full rounded-full bg-brand-deep text-[10.5px] font-bold text-white transition hover:bg-[#7c2d12] disabled:opacity-40"
              >
                Catat Pembelian
              </button>
            </>
          )}

          <div className="mt-4 rounded-2xl bg-[#fff7ed] p-3 text-[9.5px] leading-relaxed text-[#9a3412]">
            ROP dihitung dari pemakaian harian × lead time + safety stock.
            Sesuaikan lead time tiap supplier agar saran beli makin akurat.
          </div>
        </aside>
      </div>

      <section className="card mt-4 p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-bold text-ink">
            Riwayat pergerakan stok
          </h2>
          <span className="text-[9.5px] font-semibold text-muted">
            {movements.length} entri · append-only
          </span>
        </div>
        {movements.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed border-line px-4 py-8 text-center text-[10px] text-muted">
            Belum ada pergerakan. Transaksi kasir, pembelian, dan opname akan
            muncul di sini.
          </p>
        ) : (
          <div className="mt-2 divide-y divide-line/70">
            {movements.slice(0, 8).map((movement) => (
              <MovementRow key={movement.id} movement={movement} />
            ))}
          </div>
        )}
      </section>

      {modal ? (
        <StockModal
          key={`${modal.item.id}-${modal.mode}`}
          item={modal.item}
          mode={modal.mode}
          onClose={() => setModal(null)}
          onPrice={(price) => updateStockPrice(modal.item.id, price)}
          onOpname={(counted) => recordOpname(modal.item.id, counted)}
          onPurchase={(qty, price) =>
            recordPurchase(modal.item.id, qty, price)
          }
        />
      ) : null}
    </>
  );
}
