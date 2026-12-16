"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import {
  Check,
  ChefHat,
  Copy,
  Pencil,
  Plus,
  Power,
  Search,
  BookMarked,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { AddMenuModal } from "@/components/add-menu-modal";
import { MenuImage, MenuImageInput } from "@/components/menu-image";
import {
  daysLeft,
  foodCostPercent,
  marginPercent,
  stockStatus,
} from "@/lib/calc";
import { calculateRecipeHpp, effectiveUnitCost } from "@/lib/engines";
import {
  categoriesFor,
  getRecommendedIngredientsForMenu,
  getRecommendedMenusForContext,
  type RecommendedIngredientDraft,
  type RecommendedMenuDraft,
} from "@/lib/onboarding";
import {
  PURCHASE_UNITS,
  USAGE_UNITS,
  defaultUsageUnitForPurchase,
  inferUnitConversion,
} from "@/lib/units";
import { useData } from "@/lib/store";
import { cn, rupiah } from "@/lib/utils";
import type {
  BusinessContext,
  Ingredient,
  MenuItem,
  Recipe,
  RecipeLine,
} from "@/types/racik";

function StatusPill({ status }: { status: MenuItem["status"] }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold",
        status === "Aktif" && "bg-[#fff2e6] text-[#c2410c]",
        status === "Margin rendah" && "bg-[#fff4e5] text-[#b45309]",
        status === "Nonaktif" && "bg-[#f1f5f9] text-[#475569]",
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          status === "Aktif" && "bg-[#ea580c]",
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
  ingredients,
  minMargin,
  defaultWastePct,
  businessContext,
  readOnly,
  initialEditing,
  onSaveRecipe,
  onUpdateMenu,
  onToggleStatus,
  onAddIngredient,
  onDuplicate,
  onDelete,
}: {
  menu: MenuItem;
  recipe?: Recipe;
  ingredients: Ingredient[];
  minMargin: number;
  defaultWastePct: number;
  businessContext: BusinessContext | null;
  readOnly: boolean;
  initialEditing: boolean;
  onSaveRecipe: (patch: Partial<Recipe>) => void;
  onUpdateMenu: (patch: Partial<MenuItem>) => void;
  onToggleStatus: () => void;
  onAddIngredient: (input: {
    name: string;
    purchaseUnit: string;
    usageUnit: string;
    conversionFactor: number;
    purchasePrice: number;
    currentStock: number;
  }) => Ingredient;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const [lines, setLines] = useState<RecipeLine[]>(recipe?.lines ?? []);
  const [yieldPct, setYieldPct] = useState(recipe?.yieldPct ?? 100);
  const [wastePct, setWastePct] = useState(recipe?.wastePct ?? defaultWastePct);
  const [price, setPrice] = useState(menu.price);
  const [imageData, setImageData] = useState<string | undefined>(menu.imageData);
  const [imageProcessing, setImageProcessing] = useState(false);
  const [editing, setEditing] = useState(!readOnly && initialEditing);
  const [error, setError] = useState("");
  const [newIngredientId, setNewIngredientId] = useState("");
  const [showRecipeSuggestions, setShowRecipeSuggestions] = useState(false);

  // Inline new-ingredient form state
  const [showNewIng, setShowNewIng] = useState(false);
  const [newIngName, setNewIngName] = useState("");
  const [newIngPurchaseUnit, setNewIngPurchaseUnit] = useState("kg");
  const [newIngUsageUnit, setNewIngUsageUnit] = useState("g");
  const [newIngConversion, setNewIngConversion] = useState("1000");
  const [newIngPrice, setNewIngPrice] = useState("");
  const [newIngStock, setNewIngStock] = useState("0");
  const [newIngQtyInRecipe, setNewIngQtyInRecipe] = useState("10");

  const inlineInferred = inferUnitConversion(
    newIngPurchaseUnit,
    newIngUsageUnit,
  );
  const effectiveInlineConv = inlineInferred.auto
    ? (inlineInferred.factor ?? 1)
    : Number(newIngConversion);

  const breakdown = calculateRecipeHpp(
    { menuId: menu.id, yieldPct, wastePct, lines },
    ingredients,
  );
  const hpp = breakdown.valid ? breakdown.hppRounded : menu.hpp;
  const margin = marginPercent(price, hpp);
  const foodCost = foodCostPercent(price, hpp);
  const profit = price - hpp;
  const hasRecipe = Boolean(recipe && recipe.lines.length > 0);

  const contextSuggestions = useMemo(
    () =>
      getRecommendedIngredientsForMenu(
        menu.name,
        menu.category,
        businessContext,
      ),
    [menu.name, menu.category, businessContext],
  );

  function applyRecommendedIngredient(rec: RecommendedIngredientDraft) {
    const existingMaster = ingredients.find(
      (item) =>
        item.name.trim().toLowerCase() === rec.name.trim().toLowerCase(),
    );
    if (existingMaster) {
      const unitCost = effectiveUnitCost(existingMaster);
      setLines((current) => {
        const idx = current.findIndex(
          (l) => l.ingredientId === existingMaster.id,
        );
        if (idx >= 0) {
          return current.map((l, i) =>
            i === idx
              ? {
                  ...l,
                  qty: rec.qtyUsage,
                  unitCost,
                  cost: Math.round(rec.qtyUsage * unitCost),
                }
              : l,
          );
        }
        return [
          ...current,
          {
            ingredientId: existingMaster.id,
            name: existingMaster.name,
            qty: rec.qtyUsage,
            unit: existingMaster.usageUnit,
            unitCost,
            cost: Math.round(rec.qtyUsage * unitCost),
          },
        ];
      });
      return;
    }

    // Pre-fill inline ingredient form with currentStock = 0 so user can review reference price
    setNewIngName(rec.name);
    setNewIngPurchaseUnit(rec.purchaseUnit);
    setNewIngUsageUnit(rec.usageUnit);
    setNewIngConversion(String(rec.conversionFactor));
    setNewIngPrice(String(rec.refPurchasePrice));
    setNewIngStock("0");
    setNewIngQtyInRecipe(String(rec.qtyUsage));
    setShowNewIng(true);
  }

  function startRecipe() {
    if (readOnly) return;
    onSaveRecipe({
      yieldPct: 100,
      wastePct: defaultWastePct,
      lines: [],
    });
    setEditing(true);
  }

  function cancelEdit() {
    setLines(recipe?.lines ?? []);
    setYieldPct(recipe?.yieldPct ?? 100);
    setWastePct(recipe?.wastePct ?? defaultWastePct);
    setPrice(menu.price);
    setImageData(menu.imageData);
    setEditing(false);
    setShowNewIng(false);
    setError("");
  }

  function updateLine(index: number, patch: Partial<RecipeLine>) {
    setLines((current) =>
      current.map((line, lineIndex) => {
        if (lineIndex !== index) return line;
        const next = { ...line, ...patch };
        next.cost = Math.round(next.qty * next.unitCost);
        return next;
      }),
    );
  }

  function addIngredientLine() {
    const item = ingredients.find((entry) => entry.id === newIngredientId);
    if (!item) return;
    const existingIndex = lines.findIndex(
      (line) => line.ingredientId === item.id,
    );
    if (existingIndex >= 0) {
      updateLine(existingIndex, { qty: lines[existingIndex].qty + 1 });
      setNewIngredientId("");
      return;
    }
    const unitCost = effectiveUnitCost(item);
    setLines((current) => [
      ...current,
      {
        ingredientId: item.id,
        name: item.name,
        qty: 1,
        unit: item.usageUnit,
        unitCost,
        cost: Math.round(unitCost),
      },
    ]);
    setNewIngredientId("");
  }

  function handleCreateInlineIngredient() {
    const cleanName = newIngName.trim();
    const conv = effectiveInlineConv;
    const pPrice = Number(newIngPrice);
    const initStock = Math.max(0, Number(newIngStock) || 0);
    const recipeQty = Math.max(0.1, Number(newIngQtyInRecipe) || 1);

    if (!cleanName) {
      setError("Nama bahan baru wajib diisi.");
      return;
    }
    if (!Number.isFinite(conv) || conv <= 0) {
      setError("Isi konversi per satuan beli harus lebih dari 0.");
      return;
    }
    if (!Number.isFinite(pPrice) || pPrice <= 0) {
      setError("Harga beli bahan baru harus lebih dari 0.");
      return;
    }

    const created = onAddIngredient({
      name: cleanName,
      purchaseUnit: newIngPurchaseUnit.trim() || "unit",
      usageUnit: newIngUsageUnit.trim() || "unit",
      conversionFactor: conv,
      purchasePrice: pPrice,
      currentStock: initStock,
    });
    const unitCost = effectiveUnitCost(created);

    setLines((current) => [
      ...current,
      {
        ingredientId: created.id,
        name: created.name,
        qty: recipeQty,
        unit: created.usageUnit,
        unitCost,
        cost: Math.round(recipeQty * unitCost),
      },
    ]);

    setNewIngName("");
    setNewIngPrice("");
    setNewIngStock("0");
    setShowNewIng(false);
    setError("");
  }

  function removeLine(index: number) {
    setLines((current) => current.filter((_, lineIndex) => lineIndex !== index));
  }

  function save() {
    if (imageProcessing) {
      setError("Tunggu sampai gambar selesai diproses.");
      return;
    }
    if (yieldPct <= 0 || yieldPct > 100) {
      setError("Yield harus antara 1% sampai 100%.");
      return;
    }
    if (lines.some((line) => !Number.isFinite(line.qty) || line.qty <= 0)) {
      setError("Pastikan takaran setiap bahan lebih dari 0.");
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
    if (price !== menu.price || imageData !== menu.imageData) {
      onUpdateMenu({ price, imageData: imageData ?? "" });
    }
    setEditing(false);
    setShowNewIng(false);
    setError("");
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <MenuImage
            imageData={imageData}
            emoji={menu.emoji}
            tint={menu.tint}
            className="h-14 w-14 rounded-2xl text-[26px]"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[19px] font-extrabold tracking-[-0.03em] text-ink">
                {menu.name}
              </h2>
              <StatusPill status={menu.status} />
            </div>
            <p className="mt-1 text-[10.5px] font-medium text-muted">
              {menu.category} · Terjual {menu.sold.toLocaleString("id-ID")} porsi · Yield{" "}
              {yieldPct}% · Waste {wastePct}%
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {readOnly ? (
            <span className="inline-flex min-h-[36px] items-center rounded-full border border-line bg-brand-tint/60 px-3 text-[10.5px] font-bold text-[#6b5a50]">
              Mode Baca Kasir
            </span>
          ) : editing ? (
            <>
              <button
                type="button"
                onClick={cancelEdit}
                className="min-h-[44px] rounded-full border border-line bg-white px-4 text-[11px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={save}
                disabled={imageProcessing}
                className="flex min-h-[44px] items-center gap-1.5 rounded-full bg-brand-deep px-4 text-[11px] font-bold text-white transition hover:bg-[#7c2d12] disabled:cursor-wait disabled:opacity-60"
              >
                <Check size={14} />
                Simpan Resep
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="flex min-h-[44px] items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-[11px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
              >
                <Pencil size={13} />
                Edit menu &amp; resep
              </button>
              <button
                type="button"
                onClick={onDuplicate}
                aria-label="Duplikasi menu"
                title="Duplikasi menu"
                className="grid h-11 w-11 place-items-center rounded-full border border-line bg-white text-[#6b5a50] transition hover:bg-brand-tint hover:text-brand"
              >
                <Copy size={14} />
              </button>
              <button
                type="button"
                onClick={onToggleStatus}
                aria-label={
                  menu.status === "Nonaktif" ? "Aktifkan menu" : "Nonaktifkan menu"
                }
                title={
                  menu.status === "Nonaktif" ? "Aktifkan menu" : "Nonaktifkan menu"
                }
                className="grid h-11 w-11 place-items-center rounded-full border border-line bg-white text-[#6b5a50] transition hover:bg-brand-tint hover:text-brand"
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
                className="grid h-11 w-11 place-items-center rounded-full border border-line bg-white text-[#6b5a50] transition hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 size={14} />
              </button>
            </>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
                  { label: "Biaya bahan / porsi", value: rupiah(hpp) },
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
                  aria-label="Harga jual menu"
                  className="tabular h-8 w-[84px] rounded-lg border border-line bg-white px-2 text-right text-[12px] font-extrabold outline-none focus:border-[#f5c9a8]"
                />
              </span>
            ) : (
              rupiah(price)
            ),
          },
          { label: "Food cost", value: `${foodCost.toFixed(1).replace(".", ",")}%` },
          {
            label: "Margin",
            value: (
              <span className={margin < minMargin ? "text-amber-700" : ""}>
                {margin.toFixed(1).replace(".", ",")}%
              </span>
            ),
          },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl bg-brand-tint/70 p-3">
            <p className="text-[9.5px] font-semibold text-muted">{item.label}</p>
            <p className="tabular mt-1 text-[13.5px] font-extrabold text-ink">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {margin < minMargin ? (
        <p className="mt-2.5 rounded-xl bg-amber-50 px-3 py-2 text-[10.5px] font-semibold text-amber-800">
          Margin {margin.toFixed(1).replace(".", ",")}% di bawah ambang usaha {minMargin}%. Menu
          tetap bisa dijual di kasir, tetapi ditandai untuk evaluasi harga.
        </p>
      ) : null}

      {!hasRecipe && !editing ? (
        <div className="mt-4 grid min-h-[220px] place-items-center rounded-2xl bg-brand-tint/60 p-8 text-center">
          <div>
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-white text-brand shadow-sm">
              <ChefHat size={24} />
            </div>
            <h3 className="mt-4 text-[15px] font-bold text-ink">
              Resep belum lengkap
            </h3>
            <p className="mx-auto mt-1.5 max-w-[290px] text-[11px] leading-relaxed text-muted">
              Tambahkan bahan dan takaran agar biaya bahan dihitung dan stok berkurang otomatis saat transaksi.
            </p>
            {!readOnly ? (
              <button
                type="button"
                onClick={startRecipe}
                className="mt-4 min-h-[44px] rounded-full bg-brand-deep px-4 text-[11px] font-bold text-white"
              >
                Lengkapi Resep
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {hasRecipe || editing ? (
        <>
          {editing ? (
            <div className="mt-4 grid gap-2.5 rounded-2xl border border-line p-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-[9.5px] font-bold uppercase tracking-[0.1em] text-[#8a7a6e]">
                  Bahan yang dapat dipakai (%)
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
                  className="tabular mt-1 h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[11.5px] font-semibold outline-none focus:border-[#f5c9a8]"
                />
              </label>
              <label className="block">
                <span className="text-[9.5px] font-bold uppercase tracking-[0.1em] text-[#8a7a6e]">
                  Cadangan bahan (%)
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
                  className="tabular mt-1 h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[11.5px] font-semibold outline-none focus:border-[#f5c9a8]"
                />
              </label>
            </div>
          ) : null}

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] border-separate border-spacing-0 text-left">
              <thead>
                <tr className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-[#8a7a6e]">
                  <th className="border-b border-line pb-2.5">Bahan</th>
                  <th className="border-b border-line pb-2.5 text-right">Takaran</th>
                  <th className="border-b border-line pb-2.5 text-right">
                    Biaya per satuan
                  </th>
                  <th className="border-b border-line pb-2.5 text-right">Biaya</th>
                  <th className="border-b border-line pb-2.5 pl-4">Stok</th>
                  {editing ? (
                    <th className="w-10 border-b border-line pb-2.5" />
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {lines.map((line, index) => {
                  const ing = ingredients.find(
                    (item) => item.id === line.ingredientId,
                  );
                  const liveUnitCost = ing ? effectiveUnitCost(ing) : line.unitCost;
                  const lineCost = Math.round(line.qty * liveUnitCost);
                  const days = ing ? daysLeft(ing) : null;
                  const status = ing ? stockStatus(ing) : null;
                  return (
                    <tr key={`${line.ingredientId}-${index}`} className="text-[11px]">
                      <td className="border-b border-line/80 py-2.5 font-semibold text-ink">
                        {ing?.name ?? line.name}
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
                                  unitCost: liveUnitCost,
                                });
                              }}
                              aria-label={`Takaran ${ing?.name ?? line.name}`}
                              className="tabular h-8 w-16 rounded-lg border border-line bg-white px-2 text-right text-[11px] font-semibold outline-none focus:border-[#f5c9a8] focus:ring-2 focus:ring-[#fbe0cc]/50"
                            />
                            <span className="text-[9.5px] text-muted">
                              {ing?.usageUnit ?? line.unit}
                            </span>
                          </div>
                        ) : (
                          <span className="tabular text-[#6b5a50]">
                            {line.qty} {ing?.usageUnit ?? line.unit}
                          </span>
                        )}
                      </td>
                      <td className="tabular border-b border-line/80 py-2.5 text-right text-[#6b5a50]">
                        {rupiah(Math.round(liveUnitCost))}
                      </td>
                      <td className="tabular border-b border-line/80 py-2.5 text-right font-bold text-ink">
                        {rupiah(lineCost)}
                      </td>
                      <td className="border-b border-line/80 py-2.5 pl-4">
                        {ing && status ? (
                          <span
                            className={cn(
                              "text-[10px] font-semibold",
                              status === "Aman"
                                ? "text-[#6b5a50]"
                                : status === "Menipis"
                                  ? "text-amber-700"
                                  : "text-rose-600",
                            )}
                          >
                            {ing.currentStock < 0
                              ? `${ing.currentStock} ${ing.usageUnit} (minus)`
                              : days === null
                                ? status
                                : `${days} hari`}
                          </span>
                        ) : (
                          <span className="text-[10px] text-[#b3a196]">—</span>
                        )}
                      </td>
                      {editing ? (
                        <td className="border-b border-line/80 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => removeLine(index)}
                            aria-label={`Hapus ${line.name}`}
                            className="inline-grid h-11 w-11 place-items-center rounded-full text-[#8a7a6e] hover:bg-rose-50 hover:text-rose-600"
                          >
                            <X size={14} />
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
            <div className="mt-3 space-y-2.5 rounded-2xl bg-brand-tint/50 p-3">
              {contextSuggestions.ingredients.length > 0 ? (
                <div>
                  <button
                    type="button"
                    aria-expanded={showRecipeSuggestions}
                    onClick={() => setShowRecipeSuggestions((shown) => !shown)}
                    className="min-h-10 rounded-full border border-line bg-white px-3.5 text-[10.5px] font-semibold text-[#6b5a50] transition hover:bg-brand-tint"
                  >
                    <BookMarked size={12} className="mr-1.5 inline text-brand" />
                    {showRecipeSuggestions ? "Sembunyikan saran bahan" : "Lihat saran bahan"}
                  </button>
                  {showRecipeSuggestions ? (
                    <div className="mt-2 rounded-xl border border-[#f2dccb] bg-[#fff8f2] p-2.5">
                      <p className="text-[10.5px] font-bold text-brand-deep">
                        Saran bahan dan takaran
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {contextSuggestions.ingredients.map((rec) => {
                          const already = lines.some(
                            (line) => line.name.trim().toLowerCase() === rec.name.trim().toLowerCase(),
                          );
                          return (
                            <button
                              key={rec.key}
                              type="button"
                              disabled={already}
                              onClick={() => applyRecommendedIngredient(rec)}
                              className={cn(
                                "min-h-[44px] rounded-full border px-3 text-[10.5px] font-bold transition",
                                already
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : "border-line bg-white text-ink hover:border-brand hover:bg-brand-tint",
                              )}
                            >
                              {already ? "✓ " : "+ "}
                              {rec.name} ({rec.qtyUsage} {rec.usageUnit})
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div>
                <p className="text-[10.5px] font-bold text-ink">Input resep sendiri</p>
                <p className="text-[10px] text-muted">Pilih bahan, masukkan takaran per porsi, atau buat bahan baru bila belum ada di daftar.</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={newIngredientId}
                  onChange={(event) => setNewIngredientId(event.target.value)}
                  aria-label="Pilih bahan dari master"
                  className="h-10 min-w-[190px] flex-1 rounded-xl border border-line bg-white px-3 text-[11px] font-semibold text-ink outline-none focus:border-[#f5c9a8]"
                >
                  <option value="">Pilih bahan dari master…</option>
                  {ingredients.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {rupiah(Math.round(effectiveUnitCost(item)))}/
                      {item.usageUnit}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={addIngredientLine}
                  disabled={!newIngredientId}
                  className="flex h-10 items-center gap-1.5 rounded-full bg-brand-deep px-4 text-[11px] font-bold text-white disabled:opacity-40"
                >
                  <Plus size={13} />
                  Tambah bahan
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewIng((prev) => !prev)}
                  className="flex h-10 items-center gap-1 rounded-full border border-line bg-white px-3.5 text-[11px] font-bold text-brand-deep hover:bg-brand-tint"
                >
                  <Plus size={13} />
                  {showNewIng ? "Tutup form bahan" : "Bahan baru"}
                </button>
              </div>

              {showNewIng ? (
                <div className="rounded-xl border border-line bg-white p-3">
                  <p className="text-[10.5px] font-bold text-ink">
                    Tambah bahan baru ke master stok &amp; resep
                  </p>
                  <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
                    <input
                      value={newIngName}
                      onChange={(e) => setNewIngName(e.target.value)}
                      placeholder="Nama bahan (mis. Sirup Vanila)"
                      className="h-9 rounded-lg border border-line px-2.5 text-[11px] font-medium outline-none focus:border-[#f5c9a8] sm:col-span-2"
                    />
                    <input
                      inputMode="numeric"
                      value={newIngPrice}
                      onChange={(e) =>
                        setNewIngPrice(e.target.value.replace(/[^\d]/g, ""))
                      }
                      placeholder="Harga beli (Rp)"
                      className="tabular h-9 rounded-lg border border-line px-2.5 text-[11px] font-semibold outline-none focus:border-[#f5c9a8]"
                    />
                    <select
                      value={newIngPurchaseUnit}
                      onChange={(e) => {
                        const nextP = e.target.value;
                        const nextU = defaultUsageUnitForPurchase(nextP);
                        setNewIngPurchaseUnit(nextP);
                        setNewIngUsageUnit(nextU);
                        const conv = inferUnitConversion(nextP, nextU);
                        if (conv.factor !== null) {
                          setNewIngConversion(String(conv.factor));
                        }
                      }}
                      aria-label="Satuan beli bahan baru"
                      className="h-9 rounded-lg border border-line bg-white px-2.5 text-[11px] font-medium outline-none focus:border-[#f5c9a8]"
                    >
                      {PURCHASE_UNITS.map((u) => (
                        <option key={u} value={u}>
                          Beli: {u}
                        </option>
                      ))}
                    </select>
                    <select
                      value={newIngUsageUnit}
                      onChange={(e) => {
                        const nextU = e.target.value;
                        setNewIngUsageUnit(nextU);
                        const conv = inferUnitConversion(
                          newIngPurchaseUnit,
                          nextU,
                        );
                        if (conv.factor !== null) {
                          setNewIngConversion(String(conv.factor));
                        }
                      }}
                      aria-label="Satuan pakai bahan baru"
                      className="h-9 rounded-lg border border-line bg-white px-2.5 text-[11px] font-medium outline-none focus:border-[#f5c9a8]"
                    >
                      {USAGE_UNITS.map((u) => (
                        <option key={u} value={u}>
                          Pakai: {u}
                        </option>
                      ))}
                    </select>
                    {inlineInferred.auto ? (
                      <div className="flex h-9 items-center rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 text-[10.5px] font-bold text-emerald-800">
                        {inlineInferred.hint}
                      </div>
                    ) : (
                      <input
                        type="number"
                        min="1"
                        value={newIngConversion}
                        onChange={(e) => setNewIngConversion(e.target.value)}
                        placeholder={`Isi ${newIngUsageUnit} / ${newIngPurchaseUnit}`}
                        className="tabular h-9 rounded-lg border border-line px-2.5 text-[11px] font-semibold outline-none focus:border-[#f5c9a8]"
                      />
                    )}
                    <input
                      type="number"
                      min="0"
                      value={newIngStock}
                      onChange={(e) => setNewIngStock(e.target.value)}
                      placeholder="Stok awal (satuan pakai)"
                      className="tabular h-9 rounded-lg border border-line px-2.5 text-[11px] font-semibold outline-none focus:border-[#f5c9a8]"
                    />
                    <input
                      type="number"
                      min="0.1"
                      step="0.1"
                      value={newIngQtyInRecipe}
                      onChange={(e) => setNewIngQtyInRecipe(e.target.value)}
                      placeholder="Takaran resep"
                      className="tabular h-9 rounded-lg border border-line px-2.5 text-[11px] font-semibold outline-none focus:border-[#f5c9a8]"
                    />
                    <button
                      type="button"
                      onClick={handleCreateInlineIngredient}
                      className="h-9 rounded-full bg-brand px-3 text-[11px] font-bold text-white hover:bg-brand-deep"
                    >
                      Simpan &amp; Pakai
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_250px]">
            <div className="rounded-2xl bg-brand-tint/60 p-3.5">
              <div className="flex items-center gap-2 text-[10.5px] font-semibold text-brand-deep">
                <BookMarked size={13} />
                Biaya bahan &amp; hasil pakai
              </div>
              <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted">
                Margin saat ini{" "}
                <b className="text-ink">
                  {margin.toFixed(1).replace(".", ",")}%
                </b>{" "}
                (laba {rupiah(profit)}/porsi). Saat kasir mencatat transaksi, stok bahan dipotong sesuai takaran dibagi yield ({yieldPct}%), sedangkan waste {wastePct}% menjadi cadangan perencanaan harga.
              </p>
            </div>
            <div className="rounded-2xl border border-line p-3.5">
              <div className="flex justify-between text-[10.5px] text-muted">
                <span>Biaya sebelum susut ({yieldPct}%)</span>
                <span className="tabular font-semibold text-ink">
                  {rupiah(Math.round(breakdown.baseCost))}
                </span>
              </div>
              <div className="mt-1.5 flex justify-between text-[10.5px] text-muted">
                <span>Cadangan waste {wastePct}%</span>
                <span className="tabular font-semibold text-ink">
                  {rupiah(Math.round(breakdown.wasteCost))}
                </span>
              </div>
              <div className="mt-1.5 flex justify-between text-[10.5px] text-muted">
                <span>Potongan stok riil kasir</span>
                <span className="tabular font-semibold text-ink">
                  {rupiah(breakdown.actualStockCostPerPortion)}
                </span>
              </div>
              <div className="mt-2 flex justify-between border-t border-line pt-2 text-[11.5px] font-bold">
                <span>Biaya bahan / porsi</span>
                <span className="tabular text-brand">{rupiah(hpp)}</span>
              </div>
            </div>
          </div>
        </>
      ) : null}

      {editing && !readOnly ? (
        <div className="mt-4">
          <MenuImageInput
            imageData={imageData}
            onChange={setImageData}
            onProcessingChange={setImageProcessing}
          />
        </div>
      ) : null}

      {error ? (
        <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-[10.5px] font-semibold text-rose-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function MenuPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    menus,
    ingredients,
    recipes,
    settings,
    businessContext,
    role,
    hydrated,
    addMenu,
    updateMenu,
    toggleMenuStatus,
    updateRecipe,
    addIngredient,
    duplicateMenu,
    deleteMenu,
  } = useData();
  const isOwner = role === "owner";
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Semua");
  const [selectedId, setSelectedId] = useState("");
  const [autoEditMenuId, setAutoEditMenuId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [selectedDraft, setSelectedDraft] =
    useState<RecommendedMenuDraft | null>(null);

  const recommendedMenus = useMemo(
    () =>
      getRecommendedMenusForContext(
        businessContext,
        settings.category,
        menus.map((m) => m.name),
      ),
    [businessContext, settings.category, menus],
  );

  const queryId = searchParams.get("id") ?? "";
  const activeMenuId = selectedId || queryId || (menus[0]?.id ?? "");

  function selectMenu(id: string) {
    setSelectedId(id);
    setAutoEditMenuId(null);
    if (queryId && queryId !== id) {
      router.replace(id ? `/menu?id=${encodeURIComponent(id)}` : "/menu", {
        scroll: false,
      });
    }
  }

  const categoryOptions = useMemo(() => {
    const fromMenus = menus
      .map((menu) => menu.category.trim())
      .filter(Boolean);
    const fromContext = categoriesFor(settings.category);
    return [...new Set([...fromMenus, ...fromContext])];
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
    menus.find((menu) => menu.id === activeMenuId) ?? menus[0] ?? null;

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#8a7a6e]">
            Resep → HPP Moving Average → Harga
          </p>
          <h1 className="mt-1 text-[28px] font-extrabold leading-none tracking-[-0.045em] text-ink sm:text-[32px]">
            Menu &amp; Resep
          </h1>
          <p className="mt-2 text-[11px] font-medium text-muted">
            Kelola bahan, takaran, yield, waste, dan HPP per porsi.
          </p>
        </div>

        {isOwner ? (
          <button
            type="button"
            onClick={() => {
              setSelectedDraft(null);
              setAddOpen(true);
            }}
            className="flex h-11 items-center gap-2 rounded-full bg-brand-deep px-4 text-[11.5px] font-bold text-white shadow-[0_16px_30px_-18px_rgba(154,52,18,0.85)] transition hover:bg-[#7c2d12]"
          >
            <Plus size={16} strokeWidth={2.4} />
            Tambah Menu
          </button>
        ) : (
          <span className="inline-flex h-11 items-center rounded-full border border-line bg-white px-4 text-[11px] font-bold text-[#6b5a50]">
            Akses Kasir · Baca Saja
          </span>
        )}
      </div>

      {isOwner && menus.length === 0 ? (
        <section className="card mt-5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-tint px-3 py-1 text-[10px] font-bold text-brand-deep">
                <BookMarked size={12} />
                Rekomendasi dari Konteks Usaha
              </span>
              <h2 className="mt-2 text-[17px] font-extrabold text-ink">
                Mulai susun menu &amp; resep pertamamu
              </h2>
              <p className="mt-1 max-w-[640px] text-[11.5px] leading-relaxed text-muted">
                {businessContext?.story
                  ? `Berdasarkan deskripsi usahamu (“${businessContext.story}”), pilih template rekomendasi di bawah untuk menyusun takaran bahan secara cepat, atau klik Tambah Menu untuk input dari nol.`
                  : "Stok dan menu sengaja tidak diisi otomatis agar pembukuan riil. Pilih salah satu rekomendasi di bawah atau tambah menu dari nol."}
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {recommendedMenus.slice(0, 6).map((draft) => (
              <div
                key={draft.key}
                className="flex flex-col justify-between rounded-2xl border border-line bg-[#fdfaf8] p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-extrabold text-ink">
                      {draft.name}
                    </p>
                    <span className="rounded-full bg-brand-tint px-2 py-0.5 text-[9.5px] font-bold text-brand-deep">
                      {draft.category}
                    </span>
                  </div>
                  <p className="mt-1 text-[10.5px] text-[#6b5a50]">
                    Saran bahan:{" "}
                    {draft.ingredients
                      .map((i) => `${i.name} (${i.qtyUsage} ${i.usageUnit})`)
                      .join(", ")}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/70 pt-2.5">
                  <span className="tabular text-[11px] font-bold text-ink">
                    Ref jual {rupiah(draft.suggestedPrice)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDraft(draft);
                      setAddOpen(true);
                    }}
                    className="min-h-[44px] rounded-full bg-brand-deep px-3.5 text-[11px] font-bold text-white transition hover:bg-[#7c2d12]"
                  >
                    Susun Resep
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <div className="mt-5 grid items-start gap-4 xl:grid-cols-[0.85fr_1.35fr]">
        <section className="card min-w-0 p-4">
          <div className="relative">
            <Search
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9b897d]"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari menu..."
              aria-label="Cari menu"
              className="h-10 w-full rounded-full border border-line bg-brand-tint/60 pl-9 pr-3 text-[11.5px] font-medium text-ink outline-none transition placeholder:text-[#9b897d] focus:border-[#f5c9a8] focus:bg-white focus:ring-2 focus:ring-[#fbe0cc]/60"
            />
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {["Semua", ...categoryOptions].map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setCategory(item)}
                className={cn(
                  "min-h-[44px] rounded-full px-3.5 py-1.5 text-[10.5px] font-bold transition",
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
              const margin = Math.round(marginPercent(item.price, item.hpp));
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectMenu(item.id)}
                  className={cn(
                    "flex min-h-[52px] w-full items-center gap-3 rounded-2xl p-2.5 text-left transition",
                    active
                      ? "bg-brand-deep text-white shadow-[0_12px_24px_-18px_rgba(154,52,18,0.85)]"
                      : "hover:bg-brand-tint",
                  )}
                >
                  <MenuImage
                    imageData={item.imageData}
                    emoji={item.emoji}
                    tint={active ? "rgba(255,255,255,0.14)" : item.tint}
                    className="h-10 w-10 rounded-xl text-[18px]"
                  />
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block truncate text-[12px] font-bold",
                        active ? "text-white" : "text-ink",
                      )}
                    >
                      {item.name}
                    </span>
                    <span
                      className={cn(
                        "mt-0.5 block text-[10px] font-medium",
                        active ? "text-white/75" : "text-muted",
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
                        "text-[9.5px] font-bold",
                        active ? "text-white/70" : "text-amber-700",
                      )}
                    >
                      Belum
                    </span>
                  )}
                </button>
              );
            })}

            {filtered.length === 0 && menus.length > 0 ? (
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
              key={`${selected.id}-${hydrated ? "ready" : "loading"}-${autoEditMenuId === selected.id ? "edit" : "view"}-${isOwner ? "owner" : "cashier"}`}
              menu={selected}
              recipe={recipes[selected.id]}
              ingredients={ingredients}
              minMargin={settings.minMargin}
              defaultWastePct={settings.wastePct}
              businessContext={businessContext}
              readOnly={!isOwner}
              initialEditing={autoEditMenuId === selected.id}
              onSaveRecipe={(patch) => updateRecipe(selected.id, patch)}
              onUpdateMenu={(patch) => updateMenu(selected.id, patch)}
              onToggleStatus={() => toggleMenuStatus(selected.id)}
              onAddIngredient={addIngredient}
              onDuplicate={() => duplicateMenu(selected.id)}
              onDelete={() => {
                deleteMenu(selected.id);
                selectMenu("");
              }}
            />
          ) : (
            <div className="grid min-h-[420px] place-items-center text-[11px] text-muted">
              Pilih menu untuk melihat atau menyusun resep.
            </div>
          )}
        </section>
      </div>

      {isOwner ? (
        <AddMenuModal
          key={
            addOpen
              ? `open-${selectedDraft?.key ?? "blank"}`
              : "closed"
          }
          open={addOpen}
          onClose={() => {
            setAddOpen(false);
            setSelectedDraft(null);
          }}
          onAdd={(menu, recipe) => {
            addMenu(menu, recipe);
            setSelectedId(menu.id);
          }}
          categories={categoryOptions}
          ingredients={ingredients}
          defaultWastePct={settings.wastePct}
          minMargin={settings.minMargin}
          initialDraft={selectedDraft}
          onCreatedAndOpenRecipe={(menuId) => {
            setSelectedId(menuId);
            setAutoEditMenuId(menuId);
          }}
        />
      ) : null}
    </>
  );
}

export default function MenuPage() {
  return (
    <Suspense fallback={null}>
      <MenuPageInner />
    </Suspense>
  );
}
