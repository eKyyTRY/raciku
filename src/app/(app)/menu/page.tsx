"use client";

import { useMemo, useState } from "react";
import {
  Check,
  ChefHat,
  Copy,
  Pencil,
  Plus,
  Power,
  Search,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { AddMenuModal } from "@/components/add-menu-modal";
import { categoriesFor } from "@/lib/onboarding";
import {
  menuMargin,
  type MenuItem,
  type Recipe,
  type RecipeLine,
  type StockItem,
} from "@/lib/data";
import {
  calculateHpp,
  foodCostPercent,
  marginPercent,
  stockDays,
  stockStatus,
  unitCostOf,
} from "@/lib/calc";
import { useData } from "@/lib/store";
import { cn, rupiah } from "@/lib/utils";

function StatusPill({ status }: { status: MenuItem["status"] }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[9.5px] font-bold",
        status === "Aktif" && "bg-[#fff2e6] text-[#ea580c]",
        status === "Margin rendah" && "bg-[#fff4e5] text-[#b45309]",
        status === "Nonaktif" && "bg-[#f1f5f9] text-[#64748b]",
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          status === "Aktif" && "bg-[#f97316]",
          status === "Margin rendah" && "bg-[#f59e0b]",
          status === "Nonaktif" && "bg-[#94a3b8]",
        )}
      />
      {status}
    </span>
  );
}

function RecipeDetail({
  menu,
  recipe,
  stock,
  minMargin,
  onSaveRecipe,
  onUpdateMenu,
  onDuplicate,
  onDelete,
}: {
  menu: MenuItem;
  recipe?: Recipe;
  stock: StockItem[];
  minMargin: number;
  onSaveRecipe: (patch: Partial<Recipe>) => void;
  onUpdateMenu: (patch: Partial<MenuItem>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const [lines, setLines] = useState<RecipeLine[]>(recipe?.lines ?? []);
  const [yieldPct, setYieldPct] = useState(recipe?.yieldPct ?? 100);
  const [wastePct, setWastePct] = useState(recipe?.wastePct ?? 5);
  const [price, setPrice] = useState(menu.price);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [newIngredientId, setNewIngredientId] = useState("");

  const result = calculateHpp(lines, yieldPct, wastePct);
  const hpp = result.hpp;
  const margin = marginPercent(price, hpp);
  const foodCost = foodCostPercent(price, hpp);
  const profit = price - hpp;
  const hasRecipe = Boolean(recipe && recipe.lines.length > 0);

  function startRecipe() {
    onSaveRecipe({
      yieldPct: 100,
      wastePct: 5,
      lines: [],
    });
    setEditing(true);
  }

  function cancelEdit() {
    setLines(recipe?.lines ?? []);
    setYieldPct(recipe?.yieldPct ?? 100);
    setWastePct(recipe?.wastePct ?? 5);
    setPrice(menu.price);
    setEditing(false);
    setError("");
  }

  function updateLine(index: number, patch: Partial<RecipeLine>) {
    setLines((current) =>
      current.map((line, lineIndex) => {
        if (lineIndex !== index) return line;
        const next = { ...line, ...patch };
        next.cost = next.qty * next.unitCost;
        return next;
      }),
    );
  }

  function addIngredient() {
    const item = stock.find((entry) => entry.id === newIngredientId);
    if (!item) return;
    const existingIndex = lines.findIndex(
      (line) => line.ingredientId === item.id,
    );
    if (existingIndex >= 0) {
      updateLine(existingIndex, { qty: lines[existingIndex].qty + 1 });
      setNewIngredientId("");
      return;
    }
    const unitCost = unitCostOf(item);
    setLines((current) => [
      ...current,
      {
        ingredientId: item.id,
        name: item.name,
        qty: 1,
        unit: item.usageUnit,
        unitCost,
        cost: unitCost,
      },
    ]);
    setNewIngredientId("");
  }

  function removeLine(index: number) {
    setLines((current) => current.filter((_, lineIndex) => lineIndex !== index));
  }

  function save() {
    if (yieldPct <= 0) {
      setError("Yield harus lebih dari 0%.");
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      setError("Harga jual harus lebih dari 0.");
      return;
    }
    if (price <= hpp) {
      setError(
        `Harga jual ${rupiah(price)} masih di bawah HPP ${rupiah(hpp)}. Naikkan harga atau kurangi biaya bahan.`,
      );
      return;
    }
    onSaveRecipe({ lines, yieldPct, wastePct });
    if (price !== menu.price) onUpdateMenu({ price });
    setEditing(false);
    setError("");
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="grid h-14 w-14 place-items-center rounded-2xl text-[26px]"
            style={{ backgroundColor: menu.tint }}
          >
            {menu.emoji}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[19px] font-extrabold tracking-[-0.03em] text-ink">
                {menu.name}
              </h2>
              <StatusPill status={menu.status} />
            </div>
            <p className="mt-1 text-[10.5px] font-medium text-muted">
              {menu.category} · Terjual {menu.sold} porsi · Yield{" "}
              {yieldPct}% · Waste {wastePct}%
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {editing ? (
            <>
              <button
                type="button"
                onClick={cancelEdit}
                className="h-9 rounded-full border border-line bg-white px-3.5 text-[10.5px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={save}
                className="flex h-9 items-center gap-1.5 rounded-full bg-brand-deep px-3.5 text-[10.5px] font-bold text-white transition hover:bg-[#7c2d12]"
              >
                <Check size={14} />
                Simpan
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-[10.5px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
              >
                <Pencil size={13} />
                Edit resep
              </button>
              <button
                type="button"
                onClick={onDuplicate}
                aria-label="Duplikasi menu"
                title="Duplikasi menu"
                className="grid h-9 w-9 place-items-center rounded-full border border-line bg-white text-[#6b5a50] transition hover:bg-brand-tint hover:text-brand"
              >
                <Copy size={14} />
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateMenu({
                    status: menu.status === "Nonaktif" ? "Aktif" : "Nonaktif",
                  })
                }
                aria-label={
                  menu.status === "Nonaktif" ? "Aktifkan menu" : "Nonaktifkan menu"
                }
                title={
                  menu.status === "Nonaktif" ? "Aktifkan menu" : "Nonaktifkan menu"
                }
                className="grid h-9 w-9 place-items-center rounded-full border border-line bg-white text-[#6b5a50] transition hover:bg-brand-tint hover:text-brand"
              >
                <Power size={14} />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (
                    window.confirm(
                      `Hapus ${menu.name}? Riwayat transaksi tetap tersimpan.`,
                    )
                  ) {
                    onDelete();
                  }
                }}
                aria-label="Hapus menu"
                title="Hapus menu"
                className="grid h-9 w-9 place-items-center rounded-full border border-line bg-white text-[#a3938a] transition hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 size={14} />
              </button>
            </>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          { label: "HPP / porsi", value: rupiah(hpp) },
          {
            label: "Harga jual",
            value: editing ? (
              <span className="flex items-center gap-1">
                <span className="text-[10px] text-muted">Rp</span>
                <input
                  inputMode="numeric"
                  value={price}
                  onChange={(event) => {
                    setPrice(Number(event.target.value.replace(/[^\d]/g, "")) || 0);
                    setError("");
                  }}
                  className="tabular h-7 w-[76px] rounded-lg border border-line bg-white px-1.5 text-right text-[12px] font-extrabold outline-none focus:border-[#f5c9a8]"
                />
              </span>
            ) : (
              rupiah(price)
            ),
          },
          { label: "Food cost", value: `${foodCost.toFixed(1)}%` },
          {
            label: "Margin",
            value: (
              <span className={margin < minMargin ? "text-amber-600" : ""}>
                {margin.toFixed(1)}%
              </span>
            ),
          },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl bg-brand-tint/70 p-3">
            <p className="text-[9px] font-semibold text-muted">{item.label}</p>
            <p className="mt-1 text-[13px] font-extrabold text-ink">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {margin < minMargin ? (
        <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[10px] font-semibold text-amber-700">
          Margin {margin.toFixed(1)}% di bawah ambang usaha {minMargin}%. Menu
          tetap bisa dijual, tetapi ditandai dan disarankan evaluasi harga.
        </p>
      ) : null}

      {!hasRecipe ? (
        <div className="mt-4 grid min-h-[220px] place-items-center rounded-2xl bg-brand-tint/60 p-8 text-center">
          <div>
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-white text-brand shadow-sm">
              <ChefHat size={24} />
            </div>
            <h3 className="mt-4 text-[15px] font-bold text-ink">
              Resep belum lengkap
            </h3>
            <p className="mx-auto mt-1.5 max-w-[280px] text-[11px] leading-relaxed text-muted">
              Tambahkan bahan dan takaran agar HPP menu ini bisa dihitung
              otomatis.
            </p>
            <button
              type="button"
              onClick={startRecipe}
              className="mt-4 h-10 rounded-full bg-brand-deep px-4 text-[11px] font-bold text-white"
            >
              Lengkapi Resep
            </button>
          </div>
        </div>
      ) : null}

      {hasRecipe || editing ? (
        <>
          {editing ? (
            <div className="mt-4 grid gap-2.5 rounded-2xl border border-line p-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-[9px] font-bold uppercase tracking-[0.1em] text-[#a3938a]">
                  Yield (%)
                </span>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={yieldPct}
                  onChange={(event) => {
                    setYieldPct(Number(event.target.value) || 0);
                    setError("");
                  }}
                  className="tabular mt-1 h-8 w-full rounded-lg border border-line bg-white px-2 text-[11px] font-semibold outline-none focus:border-[#f5c9a8]"
                />
              </label>
              <label className="block">
                <span className="text-[9px] font-bold uppercase tracking-[0.1em] text-[#a3938a]">
                  Waste (%)
                </span>
                <input
                  type="number"
                  min="0"
                  max="50"
                  value={wastePct}
                  onChange={(event) => {
                    setWastePct(Number(event.target.value) || 0);
                    setError("");
                  }}
                  className="tabular mt-1 h-8 w-full rounded-lg border border-line bg-white px-2 text-[11px] font-semibold outline-none focus:border-[#f5c9a8]"
                />
              </label>
            </div>
          ) : null}

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] border-separate border-spacing-0 text-left">
              <thead>
                <tr className="text-[9px] font-bold uppercase tracking-[0.08em] text-[#a3938a]">
                  <th className="border-b border-line pb-2.5">Bahan</th>
                  <th className="border-b border-line pb-2.5 text-right">Qty</th>
                  <th className="border-b border-line pb-2.5 text-right">
                    Harga satuan
                  </th>
                  <th className="border-b border-line pb-2.5 text-right">Biaya</th>
                  <th className="border-b border-line pb-2.5 pl-4">Stok</th>
                  {editing ? (
                    <th className="w-8 border-b border-line pb-2.5" />
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {lines.map((line, index) => {
                  const stockItem = stock.find(
                    (item) => item.id === line.ingredientId,
                  );
                  const days = stockItem ? stockDays(stockItem) : null;
                  return (
                    <tr key={`${line.ingredientId}-${index}`} className="text-[11px]">
                      <td className="border-b border-line/80 py-2.5 font-semibold text-ink">
                        {line.name}
                      </td>
                      <td className="border-b border-line/80 py-2.5 text-right">
                        {editing ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min="0"
                              step="0.1"
                              value={line.qty}
                              onChange={(event) => {
                                const qty = Number(event.target.value);
                                updateLine(index, {
                                  qty: Number.isFinite(qty) ? qty : 0,
                                });
                              }}
                              className="tabular h-8 w-16 rounded-lg border border-line bg-white px-2 text-right text-[11px] font-semibold outline-none focus:border-[#f5c9a8] focus:ring-2 focus:ring-[#fbe0cc]/50"
                            />
                            <span className="text-[9.5px] text-muted">
                              {line.unit}
                            </span>
                          </div>
                        ) : (
                          <span className="tabular text-[#6b5a50]">
                            {line.qty} {line.unit}
                          </span>
                        )}
                      </td>
                      <td className="tabular border-b border-line/80 py-2.5 text-right text-[#6b5a50]">
                        {rupiah(line.unitCost)}
                      </td>
                      <td className="tabular border-b border-line/80 py-2.5 text-right font-bold text-ink">
                        {rupiah(line.qty * line.unitCost)}
                      </td>
                      <td className="border-b border-line/80 py-2.5 pl-4">
                        {stockItem ? (
                          <span
                            className={cn(
                              "text-[9.5px] font-semibold",
                              stockStatus(stockItem) === "Aman"
                                ? "text-[#6b5a50]"
                                : stockStatus(stockItem) === "Menipis"
                                  ? "text-amber-600"
                                  : "text-rose-500",
                            )}
                          >
                            {days === null
                              ? stockStatus(stockItem)
                              : `${days} hari`}
                          </span>
                        ) : (
                          <span className="text-[9.5px] text-[#c9b8ad]">—</span>
                        )}
                      </td>
                      {editing ? (
                        <td className="border-b border-line/80 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => removeLine(index)}
                            aria-label={`Hapus ${line.name}`}
                            className="grid h-7 w-7 place-items-center rounded-full text-[#c9b8ad] hover:bg-rose-50 hover:text-rose-500"
                          >
                            <X size={12} />
                          </button>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {editing ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-brand-tint/50 p-2.5">
              <select
                value={newIngredientId}
                onChange={(event) => setNewIngredientId(event.target.value)}
                className="h-9 min-w-[190px] flex-1 rounded-xl border border-line bg-white px-2.5 text-[10.5px] font-semibold text-ink outline-none focus:border-[#f5c9a8]"
              >
                <option value="">Pilih bahan dari master…</option>
                {stock.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {rupiah(item.price)}/{item.purchaseUnit}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={addIngredient}
                disabled={!newIngredientId}
                className="flex h-9 items-center gap-1.5 rounded-full bg-brand-deep px-3.5 text-[10px] font-bold text-white disabled:opacity-40"
              >
                <Plus size={13} />
                Tambah bahan
              </button>
            </div>
          ) : null}

          <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_220px]">
            <div className="rounded-2xl bg-brand-tint/60 p-3.5">
              <div className="flex items-center gap-2 text-[10px] font-semibold text-brand">
                <Sparkles size={13} />
                HPP dihitung ulang otomatis saat qty berubah
              </div>
              <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
                Margin saat ini {margin.toFixed(1)}%. Laba per porsi{" "}
                {rupiah(profit)}. Jika harga bahan naik, Racik menghitung ulang
                HPP semua menu terkait.
              </p>
            </div>
            <div className="rounded-2xl border border-line p-3.5">
              <div className="flex justify-between text-[10px] text-muted">
                <span>Subtotal bahan</span>
                <span className="tabular font-semibold text-ink">
                  {rupiah(result.subtotal)}
                </span>
              </div>
              <div className="mt-1.5 flex justify-between text-[10px] text-muted">
                <span>Waste {wastePct}%</span>
                <span className="tabular font-semibold text-ink">
                  {rupiah(result.waste)}
                </span>
              </div>
              <div className="mt-1.5 flex justify-between text-[10px] text-muted">
                <span>Yield</span>
                <span className="tabular font-semibold text-ink">
                  {yieldPct}%
                </span>
              </div>
              <div className="mt-2 flex justify-between border-t border-line pt-2 text-[11px] font-bold">
                <span>HPP / porsi</span>
                <span className="tabular text-brand">{rupiah(hpp)}</span>
              </div>
            </div>
          </div>
        </>
      ) : null}

      {error ? (
        <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-[10.5px] font-semibold text-rose-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export default function MenuPage() {
  const {
    menus,
    stock,
    recipes,
    settings,
    addMenu,
    updateMenu,
    updateRecipe,
    duplicateMenu,
    deleteMenu,
  } = useData();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Semua");
  const [selectedId, setSelectedId] = useState(menus[0]?.id ?? "");
  const [addOpen, setAddOpen] = useState(false);

  const categoryOptions = useMemo(() => {
    const unique = [...new Set(menus.map((menu) => menu.category))];
    return unique.length > 0 ? unique : categoriesFor(settings.category);
  }, [menus, settings.category]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return menus.filter((menu) => {
      const matchesCategory =
        category === "Semua" || menu.category === category;
      const matchesQuery =
        !needle ||
        menu.name.toLowerCase().includes(needle) ||
        menu.category.toLowerCase().includes(needle);
      return matchesCategory && matchesQuery;
    });
  }, [menus, query, category]);

  const selected =
    menus.find((menu) => menu.id === selectedId) ?? menus[0] ?? null;

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#a3938a]">
            Resep → HPP → harga
          </p>
          <h1 className="mt-1 text-[28px] font-extrabold leading-none tracking-[-0.045em] text-ink sm:text-[32px]">
            Menu &amp; Resep
          </h1>
          <p className="mt-2 text-[11px] font-medium text-muted">
            Kelola bahan, takaran, dan HPP per porsi.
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

      <div className="mt-5 grid items-start gap-4 xl:grid-cols-[0.85fr_1.35fr]">
        <section className="card min-w-0 p-4">
          <div className="relative">
            <Search
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#a3938a]"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari menu..."
              className="h-10 w-full rounded-full border border-line bg-brand-tint/60 pl-9 pr-3 text-[11.5px] font-medium text-ink outline-none transition placeholder:text-[#b3a196] focus:border-[#f5c9a8] focus:bg-white focus:ring-2 focus:ring-[#fbe0cc]/60"
            />
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {["Semua", ...categoryOptions].map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setCategory(item)}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[9.5px] font-bold transition",
                  category === item
                    ? "bg-brand-deep text-white"
                    : "bg-brand-tint text-[#6b5a50] hover:bg-brand-soft",
                )}
              >
                {item}
              </button>
            ))}
          </div>

          {menus.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-line px-4 py-10 text-center">
              <p className="text-[11px] leading-relaxed text-muted">
                Belum ada menu. Tambahkan menu pertamamu lewat tombol di atas
                untuk mulai menghitung HPP.
              </p>
            </div>
          ) : null}

          <div className="no-scrollbar mt-3 max-h-[640px] space-y-1 overflow-y-auto pr-0.5">
            {filtered.map((item) => {
              const active = item.id === selected?.id;
              const margin = menuMargin(item);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition",
                    active
                      ? "bg-brand-deep text-white shadow-[0_12px_24px_-18px_rgba(11,59,58,0.9)]"
                      : "hover:bg-brand-tint",
                  )}
                >
                  <span
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[18px]"
                    style={{
                      backgroundColor: active ? "rgba(255,255,255,0.14)" : item.tint,
                    }}
                  >
                    {item.emoji}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block truncate text-[11.5px] font-bold",
                        active ? "text-white" : "text-ink",
                      )}
                    >
                      {item.name}
                    </span>
                    <span
                      className={cn(
                        "mt-0.5 block text-[9.5px] font-medium",
                        active ? "text-white/60" : "text-muted",
                      )}
                    >
                      {item.category} · {margin}% margin
                    </span>
                  </span>
                  {recipes[item.id]?.lines.length ? (
                    <Check
                      size={14}
                      className={active ? "text-emerald-300" : "text-brand"}
                    />
                  ) : (
                    <span
                      className={cn(
                        "text-[9px] font-bold",
                        active ? "text-white/50" : "text-amber-600",
                      )}
                    >
                      Belum
                    </span>
                  )}
                </button>
              );
            })}

            {filtered.length === 0 ? (
              <div className="py-10 text-center">
                <UtensilsCrossed
                  size={22}
                  className="mx-auto text-[#c9b8ad]"
                />
                <p className="mt-2 text-[11px] font-bold text-ink">
                  Menu tidak ditemukan
                </p>
              </div>
            ) : null}
          </div>
        </section>

        <section className="card min-w-0 p-5">
          {selected ? (
            <RecipeDetail
              key={selected.id}
              menu={selected}
              recipe={recipes[selected.id]}
              stock={stock}
              minMargin={settings.minMargin}
              onSaveRecipe={(patch) => updateRecipe(selected.id, patch)}
              onUpdateMenu={(patch) => updateMenu(selected.id, patch)}
              onDuplicate={() => duplicateMenu(selected.id)}
              onDelete={() => {
                deleteMenu(selected.id);
                setSelectedId("");
              }}
            />
          ) : (
            <div className="grid min-h-[420px] place-items-center text-[11px] text-muted">
              Pilih menu untuk melihat resep.
            </div>
          )}
        </section>
      </div>

      <AddMenuModal
        key={addOpen ? "open" : "closed"}
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onAdd={(menu) => {
          addMenu(menu);
          setSelectedId(menu.id);
        }}
        categories={categoryOptions}
      />
    </>
  );
}
