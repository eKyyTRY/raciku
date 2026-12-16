"use client";

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { BookMarked, Check, Plus, Trash2, X } from "lucide-react";
import { calculateHpp, marginPercent } from "@/lib/calc";
import { effectiveUnitCost } from "@/lib/engines";
import {
  getRecommendedIngredientsForMenu,
  getRecommendedMenusForContext,
  type RecommendedIngredientDraft,
  type RecommendedMenuDraft,
} from "@/lib/onboarding";
import { useData } from "@/lib/store";
import { cn, rupiah } from "@/lib/utils";
import { MenuImageInput } from "@/components/menu-image";
import {
  PURCHASE_UNITS,
  USAGE_UNITS,
  defaultUsageUnitForPurchase,
  inferUnitConversion,
} from "@/lib/units";
import type {
  Ingredient,
  MenuItem,
  MenuStatus,
  Recipe,
  RecipeLine,
} from "@/types/racik";

type AddMenuModalProps = {
  open: boolean;
  onClose: () => void;
  onAdd: (menu: MenuItem, recipe?: Recipe) => void;
  categories?: string[];
  ingredients?: Ingredient[];
  defaultWastePct?: number;
  minMargin?: number;
  initialDraft?: RecommendedMenuDraft | null;
  onCreatedAndOpenRecipe?: (menuId: string) => void;
};

const FALLBACK_CATEGORIES = ["Makanan", "Minuman", "Snack"];

function styleForCategory(category: string, name: string) {
  const lower = category.toLowerCase();
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "MN";

  if (/(kopi|teh|jus|minum|boba|susu|bar)/.test(lower)) {
    return { emoji: initials, tint: "#e0f2fe" };
  }
  if (/(roti|pastry|kue|cake|bakery|dessert|bolu)/.test(lower)) {
    return { emoji: initials, tint: "#fff7d6" };
  }
  if (/snack/.test(lower)) {
    return { emoji: initials, tint: "#fff7d6" };
  }
  return { emoji: initials, tint: "#ffe8d5" };
}

function makeMenuId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `menu-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `menu-${Date.now()}`;
}

export function AddMenuModal({
  open,
  onClose,
  onAdd,
  categories,
  ingredients: propIngredients,
  defaultWastePct = 5,
  minMargin = 40,
  initialDraft = null,
  onCreatedAndOpenRecipe,
}: AddMenuModalProps) {
  const {
    menus,
    ingredients: storeIngredients,
    businessContext,
    settings,
    addIngredient,
  } = useData();

  const ingredients = propIngredients ?? storeIngredients;

  const baseOptions = useMemo(() => {
    const list =
      categories && categories.length > 0 ? [...categories] : [...FALLBACK_CATEGORIES];
    if (initialDraft?.category && !list.includes(initialDraft.category)) {
      list.unshift(initialDraft.category);
    }
    return list;
  }, [categories, initialDraft]);

  const [extraCategories, setExtraCategories] = useState<string[]>([]);
  const options = useMemo(
    () => [...new Set([...baseOptions, ...extraCategories])],
    [baseOptions, extraCategories],
  );

  const [name, setName] = useState(initialDraft?.name ?? "");
  const [category, setCategory] = useState(
    initialDraft?.category ?? baseOptions[0] ?? "Makanan",
  );
  const [addingCategory, setAddingCategory] = useState(false);
  const [customCategoryInput, setCustomCategoryInput] = useState("");
  const [mode, setMode] = useState<"recipe" | "estimate">("recipe");
  const [manualHpp, setManualHpp] = useState("");
  const [price, setPrice] = useState(
    initialDraft?.suggestedPrice ? String(initialDraft.suggestedPrice) : "",
  );
  const [imageData, setImageData] = useState<string | undefined>();
  const [imageProcessing, setImageProcessing] = useState(false);
  const [wastePct, setWastePct] = useState(
    String(initialDraft?.wastePct ?? defaultWastePct),
  );
  const [lines, setLines] = useState<RecipeLine[]>([]);
  const [pickIngId, setPickIngId] = useState(ingredients[0]?.id ?? "");
  const effectivePickIngId = pickIngId || ingredients[0]?.id || "";
  const [pickQty, setPickQty] = useState("10");
  const [showManualIngredient, setShowManualIngredient] = useState(false);
  const [manualIngredientName, setManualIngredientName] = useState("");
  const [manualPurchaseUnit, setManualPurchaseUnit] = useState("kg");
  const [manualUsageUnit, setManualUsageUnit] = useState("g");
  const [manualConversion, setManualConversion] = useState("1000");
  const [manualPurchasePrice, setManualPurchasePrice] = useState("");
  const [manualRecipeQty, setManualRecipeQty] = useState("10");
  const [showMenuSuggestions, setShowMenuSuggestions] = useState(false);
  const [showIngredientSuggestions, setShowIngredientSuggestions] = useState(false);
  const [refPrices, setRefPrices] = useState<Record<string, string>>({});
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  const recommendedMenus = useMemo(
    () =>
      getRecommendedMenusForContext(
        businessContext,
        settings.category,
        menus.map((m) => m.name),
      ).slice(0, 6),
    [businessContext, settings.category, menus],
  );

  const ingredientSuggestions = useMemo(
    () => getRecommendedIngredientsForMenu(name, category, businessContext),
    [name, category, businessContext],
  );

  if (!open) return null;

  const wasteNumber = Math.max(0, Number(wastePct) || 0);
  const recipeCalc = calculateHpp(lines, 100, wasteNumber);
  const hppNumber =
    mode === "recipe" && lines.length > 0
      ? recipeCalc.hpp
      : Math.max(0, Number(manualHpp) || 0);
  const priceNumber = Math.max(0, Number(price) || 0);
  const margin = Math.round(marginPercent(priceNumber, hppNumber));

  function applyMenuDraft(draft: RecommendedMenuDraft) {
    setName(draft.name);
    if (!options.includes(draft.category)) {
      setExtraCategories((prev) => [...prev, draft.category]);
    }
    setCategory(draft.category);
    setPrice(String(draft.suggestedPrice));
    setWastePct(String(draft.wastePct));
    setMode("recipe");
    setError("");
  }

  function upsertLineFromIngredient(ing: Ingredient, qty: number) {
    const unitCost = effectiveUnitCost(ing);
    setLines((current) => {
      const existing = current.findIndex((l) => l.ingredientId === ing.id);
      if (existing >= 0) {
        return current.map((l, idx) =>
          idx === existing
            ? {
                ...l,
                qty,
                unitCost,
                cost: Math.round(qty * unitCost),
              }
            : l,
        );
      }
      return [
        ...current,
        {
          ingredientId: ing.id,
          name: ing.name,
          qty,
          unit: ing.usageUnit,
          unitCost,
          cost: Math.round(qty * unitCost),
        },
      ];
    });
    setError("");
  }

  function handleUseRecommendedIngredient(rec: RecommendedIngredientDraft) {
    const existingMaster = ingredients.find(
      (item) => item.name.trim().toLowerCase() === rec.name.trim().toLowerCase(),
    );
    if (existingMaster) {
      upsertLineFromIngredient(existingMaster, rec.qtyUsage);
      return;
    }

    const customPrice = Number(
      (refPrices[rec.key] ?? String(rec.refPurchasePrice)).replace(/[^\d]/g, ""),
    );
    const purchasePrice =
      Number.isFinite(customPrice) && customPrice > 0
        ? customPrice
        : rec.refPurchasePrice;

    const created = addIngredient({
      name: rec.name,
      purchaseUnit: rec.purchaseUnit,
      usageUnit: rec.usageUnit,
      conversionFactor: rec.conversionFactor,
      purchasePrice,
      currentStock: 0,
      tint: rec.tint,
    });
    upsertLineFromIngredient(created, rec.qtyUsage);
  }

  function handleUseAllRecommendedIngredients() {
    for (const rec of ingredientSuggestions.ingredients) {
      const alreadyInLines = lines.some(
        (line) => line.name.trim().toLowerCase() === rec.name.trim().toLowerCase(),
      );
      if (!alreadyInLines) {
        handleUseRecommendedIngredient(rec);
      }
    }
    if (!price && ingredientSuggestions.suggestedPrice) {
      setPrice(String(ingredientSuggestions.suggestedPrice));
    }
  }

  function addLine() {
    const ing = ingredients.find((item) => item.id === effectivePickIngId);
    const qty = Number(pickQty);
    if (!ing || !Number.isFinite(qty) || qty <= 0) return;

    const unitCost = effectiveUnitCost(ing);
    setLines((current) => {
      const existing = current.findIndex((l) => l.ingredientId === ing.id);
      if (existing >= 0) {
        return current.map((l, idx) =>
          idx === existing
            ? {
                ...l,
                qty: l.qty + qty,
                unitCost,
                cost: Math.round((l.qty + qty) * unitCost),
              }
            : l,
        );
      }
      return [
        ...current,
        {
          ingredientId: ing.id,
          name: ing.name,
          qty,
          unit: ing.usageUnit,
          unitCost,
          cost: Math.round(qty * unitCost),
        },
      ];
    });
    setError("");
  }

  function addManualIngredient() {
    const cleanName = manualIngredientName.trim();
    const qty = Number(manualRecipeQty);
    const purchasePrice = Number(manualPurchasePrice.replace(/[^\d]/g, ""));
    const inferred = inferUnitConversion(manualPurchaseUnit, manualUsageUnit);
    const conversionFactor = (inferred.auto ? inferred.factor : Number(manualConversion)) ?? 0;
    if (!cleanName) {
      setError("Isi nama bahan terlebih dahulu.");
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setError("Takaran resep harus lebih dari 0.");
      return;
    }
    if (!Number.isFinite(purchasePrice) || purchasePrice <= 0) {
      setError("Isi harga beli bahan agar biaya resep bisa dihitung.");
      return;
    }
    if (!Number.isFinite(conversionFactor) || conversionFactor <= 0) {
      setError("Isi jumlah satuan pakai dalam satu satuan beli.");
      return;
    }

    const existing = ingredients.find(
      (item) => item.name.trim().toLocaleLowerCase("id-ID") === cleanName.toLocaleLowerCase("id-ID"),
    );
    if (existing) {
      upsertLineFromIngredient(existing, qty);
    } else {
      const created = addIngredient({
        name: cleanName,
        purchaseUnit: manualPurchaseUnit,
        usageUnit: manualUsageUnit,
        conversionFactor,
        purchasePrice,
        currentStock: 0,
      });
      upsertLineFromIngredient(created, qty);
    }
    setManualIngredientName("");
    setManualPurchasePrice("");
    setShowManualIngredient(false);
    setError("");
  }

  function submitMenu(openRecipeEditorAfter: boolean) {
    if (imageProcessing) {
      setError("Tunggu sampai gambar selesai diproses.");
      return;
    }
    if (!name.trim()) {
      setError("Nama menu wajib diisi.");
      return;
    }
    if (priceNumber <= 0) {
      setError("Harga jual harus lebih dari 0.");
      return;
    }
    if (mode === "recipe" && lines.length === 0 && !openRecipeEditorAfter) {
      setError(
        "Tambahkan minimal 1 bahan resep (bisa klik dari rekomendasi di atas), atau klik 'Simpan & Isi Resep'.",
      );
      return;
    }
    if (priceNumber <= hppNumber) {
      setError("Harga jual harus lebih besar dari HPP.");
      return;
    }

    const finalCategory =
      addingCategory && customCategoryInput.trim()
        ? customCategoryInput.trim().slice(0, 40)
        : category;
    const menuId = makeMenuId();
    const style = styleForCategory(finalCategory, name);
    const status: MenuStatus = margin < minMargin ? "Margin rendah" : "Aktif";

    const recipe: Recipe | undefined =
      lines.length > 0
        ? {
            menuId,
            yieldPct: 100,
            wastePct: wasteNumber,
            lines,
          }
        : undefined;

    onAdd(
      {
        id: menuId,
        name: name.trim(),
        category: finalCategory,
        imageData,
        hpp: hppNumber,
        hppRaw:
          mode === "recipe" && lines.length > 0 ? recipeCalc.hppRaw : hppNumber,
        hppCalculatedAt: new Date().toISOString(),
        price: priceNumber,
        sold: 0,
        status,
        emoji: style.emoji,
        tint: style.tint,
      },
      recipe,
    );
    onClose();
    if (openRecipeEditorAfter && onCreatedAndOpenRecipe) {
      onCreatedAndOpenRecipe(menuId);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitMenu(false);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-menu-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-brand-deep/35 p-3 backdrop-blur-sm sm:items-center sm:p-5"
    >
      <div className="max-h-[90vh] w-full max-w-[560px] overflow-y-auto rounded-[26px] border border-line bg-white p-5 shadow-[0_30px_80px_-30px_rgba(28,20,16,0.55)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="add-menu-title"
              className="text-[19px] font-extrabold tracking-[-0.03em] text-ink"
            >
              Tambah Menu &amp; Resep
            </h2>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Gunakan rekomendasi dari konteks usahamu atau input bahan sendiri.
              Bahan baru dibuat dengan stok awal 0 (tanpa angka fiktif).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-tint text-[#6b5a50] transition hover:bg-brand-soft hover:text-brand-deep"
          >
            <X size={16} />
          </button>
        </div>

        {recommendedMenus.length > 0 ? (
          <div className="mt-3">
            <button
              type="button"
              aria-expanded={showMenuSuggestions}
              onClick={() => setShowMenuSuggestions((shown) => !shown)}
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-white px-3.5 text-[10.5px] font-semibold text-[#6b5a50] transition hover:bg-brand-tint"
            >
              <BookMarked size={13} className="text-brand" />
              {showMenuSuggestions ? "Sembunyikan saran menu" : "Lihat saran menu"}
            </button>
            {showMenuSuggestions ? (
              <div className="mt-2 rounded-2xl border border-[#f2dccb] bg-[#fff8f2] p-3">
                <p className="text-[10.5px] font-bold text-brand-deep">
                  Saran untuk {businessContext?.detectedCategory ?? settings.category}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {recommendedMenus.map((draft) => (
                    <button
                      key={draft.key}
                      type="button"
                      onClick={() => applyMenuDraft(draft)}
                      className={cn(
                        "min-h-[44px] rounded-full border px-3 py-1.5 text-left text-[11px] font-semibold transition",
                        name.trim().toLowerCase() === draft.name.toLowerCase()
                          ? "border-brand bg-brand-deep text-white"
                          : "border-line bg-white text-ink hover:border-[#f5c9a8] hover:bg-brand-tint",
                      )}
                    >
                      {draft.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-[9.5px] font-extrabold uppercase tracking-[0.14em] text-[#6b5a50]">
                Nama Menu
              </span>
              <input
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setError("");
                }}
                placeholder="Contoh: Es Kopi Susu Gula Aren"
                autoFocus
                className="mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3.5 text-[12px] font-medium text-ink outline-none transition placeholder:text-[#9c897d] focus:border-[#f5c9a8] focus:bg-white focus:ring-4 focus:ring-[#fbe0cc]/40"
              />
            </label>

            <div>
              <label className="block">
                <span className="text-[9.5px] font-extrabold uppercase tracking-[0.14em] text-[#6b5a50]">
                  Kategori
                </span>
                <select
                  value={addingCategory ? "__custom__" : category}
                  onChange={(event) => {
                    const val = event.target.value;
                    if (val === "__custom__") {
                      setAddingCategory(true);
                      setCustomCategoryInput("");
                    } else {
                      setAddingCategory(false);
                      setCategory(val);
                    }
                  }}
                  className="mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3.5 text-[12px] font-semibold text-ink outline-none transition focus:border-[#f5c9a8] focus:bg-white focus:ring-4 focus:ring-[#fbe0cc]/40"
                >
                  {options.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                  <option value="__custom__">+ Tambah kategori baru…</option>
                </select>
              </label>

              {addingCategory ? (
                <div className="mt-2 flex items-center gap-1.5">
                  <input
                    value={customCategoryInput}
                    onChange={(event) => setCustomCategoryInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        const cleaned = customCategoryInput.trim().slice(0, 40);
                        if (!cleaned) return;
                        setExtraCategories((prev) =>
                          prev.includes(cleaned) ? prev : [...prev, cleaned],
                        );
                        setCategory(cleaned);
                        setAddingCategory(false);
                        setCustomCategoryInput("");
                      }
                    }}
                    placeholder="Nama kategori baru (mis. Matcha)"
                    aria-label="Nama kategori menu baru"
                    className="h-10 flex-1 rounded-xl border border-line bg-white px-3 text-[11.5px] font-medium text-ink outline-none focus:border-brand focus:ring-2 focus:ring-[#fbe0cc]/60"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const cleaned = customCategoryInput.trim().slice(0, 40);
                      if (!cleaned) return;
                      setExtraCategories((prev) =>
                        prev.includes(cleaned) ? prev : [...prev, cleaned],
                      );
                      setCategory(cleaned);
                      setAddingCategory(false);
                      setCustomCategoryInput("");
                    }}
                    className="h-10 rounded-xl bg-brand-deep px-3 text-[11px] font-bold text-white transition hover:bg-[#7c2d12]"
                  >
                    Pakai
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingCategory(false);
                      setCustomCategoryInput("");
                    }}
                    aria-label="Batal tambah kategori"
                    className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-white text-muted hover:text-ink"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          <MenuImageInput
            imageData={imageData}
            onChange={setImageData}
            onProcessingChange={setImageProcessing}
          />

          <div className="flex rounded-full border border-line bg-brand-tint/50 p-1">
            <button
              type="button"
              onClick={() => setMode("recipe")}
              className={cn(
                "min-h-[44px] flex-1 rounded-full text-[11px] font-bold transition",
                mode === "recipe"
                  ? "bg-brand-deep text-white"
                  : "text-[#6b5a50]",
              )}
            >
              Susun Resep ({lines.length})
            </button>
            <button
              type="button"
              onClick={() => setMode("estimate")}
              className={cn(
                "min-h-[44px] flex-1 rounded-full text-[11px] font-bold transition",
                mode === "estimate"
                  ? "bg-brand-deep text-white"
                  : "text-[#6b5a50]",
              )}
            >
              Estimasi HPP Manual
            </button>
          </div>

          {mode === "recipe" ? (
            <div className="space-y-3 rounded-2xl border border-line bg-brand-tint/30 p-3">
              {ingredientSuggestions.ingredients.length > 0 ? (
                <div>
                  <button
                    type="button"
                    aria-expanded={showIngredientSuggestions}
                    onClick={() => setShowIngredientSuggestions((shown) => !shown)}
                    className="min-h-10 rounded-full border border-line bg-white px-3.5 text-[10.5px] font-semibold text-[#6b5a50] transition hover:bg-brand-tint"
                  >
                    <BookMarked size={12} className="mr-1.5 inline text-brand" />
                    {showIngredientSuggestions ? "Sembunyikan saran bahan" : "Lihat saran bahan"}
                  </button>
                  {showIngredientSuggestions ? (
                    <div className="mt-2 rounded-xl border border-[#f2dccb] bg-white p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold text-ink">
                        Rekomendasi Bahan &amp; Takaran Resep
                        {ingredientSuggestions.matchedMenuName
                          ? ` (${ingredientSuggestions.matchedMenuName})`
                          : ""}
                      </p>
                      <p className="text-[10px] text-[#6b5a50]">
                        Bahan baru otomatis dicatat ke master dengan stok 0; sesuaikan harga beli referensi bila perlu.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleUseAllRecommendedIngredients}
                      className="min-h-[44px] rounded-full bg-brand-tint px-3.5 text-[10.5px] font-bold text-brand-deep transition hover:bg-brand-soft"
                    >
                      Pakai Semua Rekomendasi
                    </button>
                  </div>

                  <div className="mt-2.5 space-y-2">
                    {ingredientSuggestions.ingredients.map((rec) => {
                      const existingMaster = ingredients.find(
                        (item) =>
                          item.name.trim().toLowerCase() ===
                          rec.name.trim().toLowerCase(),
                      );
                      const alreadyInLines = lines.some(
                        (line) =>
                          line.name.trim().toLowerCase() ===
                          rec.name.trim().toLowerCase(),
                      );
                      const priceVal =
                        refPrices[rec.key] ?? String(rec.refPurchasePrice);

                      return (
                        <div
                          key={rec.key}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line/80 bg-[#fdfaf8] px-3 py-2 text-[11px]"
                        >
                          <div className="min-w-[140px] flex-1">
                            <p className="font-bold text-ink">
                              {rec.name}{" "}
                              <span className="font-semibold text-brand-deep">
                                · {rec.qtyUsage} {rec.usageUnit}/porsi
                              </span>
                            </p>
                            <p className="text-[10px] text-[#6b5a50]">
                              {existingMaster
                                ? `Sudah di master (${rupiah(Math.round(effectiveUnitCost(existingMaster)))}/${existingMaster.usageUnit})`
                                : `Konversi 1 ${rec.purchaseUnit} = ${rec.conversionFactor} ${rec.usageUnit}`}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {!existingMaster ? (
                              <label className="flex items-center gap-1 rounded-lg border border-line bg-white px-2">
                                <span className="text-[10px] font-bold text-[#6b5a50]">
                                  Rp
                                </span>
                                <input
                                  inputMode="numeric"
                                  aria-label={`Harga referensi ${rec.name} per ${rec.purchaseUnit}`}
                                  value={priceVal}
                                  onChange={(e) =>
                                    setRefPrices((prev) => ({
                                      ...prev,
                                      [rec.key]: e.target.value.replace(
                                        /[^\d]/g,
                                        "",
                                      ),
                                    }))
                                  }
                                  className="tabular h-9 w-20 bg-transparent text-right text-[11px] font-bold text-ink outline-none"
                                />
                                <span className="text-[9.5px] text-[#6b5a50]">
                                  /{rec.purchaseUnit}
                                </span>
                              </label>
                            ) : null}

                            <button
                              type="button"
                              disabled={alreadyInLines}
                              onClick={() => handleUseRecommendedIngredient(rec)}
                              className={cn(
                                "min-h-[44px] rounded-full px-3 text-[10.5px] font-bold transition",
                                alreadyInLines
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-brand-deep text-white hover:bg-[#7c2d12]",
                              )}
                            >
                              {alreadyInLines
                                ? "Dipakai"
                                : existingMaster
                                  ? "+ Pakai"
                                  : "+ Buat (Stok 0) & Pakai"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                  ) : null}
                </div>
              ) : null}

              <div className="rounded-xl border border-line bg-white p-3">
                <div className="mb-2">
                  <p className="text-[11px] font-bold text-ink">
                    Input resep sendiri
                  </p>
                  <p className="text-[10px] text-[#6b5a50]">
                    Pilih bahan yang sudah dicatat atau tambahkan bahan baru.
                  </p>
                </div>
                {ingredients.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={effectivePickIngId}
                      onChange={(event) => setPickIngId(event.target.value)}
                      aria-label="Pilih bahan resep dari master"
                      className="min-h-[44px] min-w-[150px] flex-1 rounded-xl border border-line bg-white px-2.5 text-[11px] font-semibold text-ink outline-none"
                    >
                      {ingredients.map((ing) => (
                        <option key={ing.id} value={ing.id}>
                          {ing.name} ({ing.usageUnit})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="0.1"
                      step="0.1"
                      value={pickQty}
                      onChange={(event) => setPickQty(event.target.value)}
                      aria-label="Takaran bahan"
                      className="tabular min-h-[44px] w-20 rounded-xl border border-line bg-white px-2.5 text-right text-[11px] font-semibold text-ink outline-none"
                    />
                    <button
                      type="button"
                      onClick={addLine}
                      className="flex min-h-[44px] items-center gap-1 rounded-full bg-brand-deep px-3.5 text-[11px] font-bold text-white"
                    >
                      <Plus size={13} />
                      Tambahkan
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowManualIngredient((current) => !current)}
                      className="min-h-[44px] rounded-full border border-line bg-white px-3.5 text-[11px] font-bold text-brand-deep hover:bg-brand-tint"
                    >
                      {showManualIngredient ? "Tutup" : "+ Bahan baru"}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowManualIngredient(true)}
                    className="min-h-[44px] rounded-full bg-brand-deep px-4 text-[11px] font-bold text-white"
                  >
                    + Tambah bahan pertama
                  </button>
                )}

                {showManualIngredient ? (
                  <div className="mt-3 rounded-xl bg-brand-tint/50 p-3">
                    <p className="text-[10px] font-semibold text-[#6b5a50]">
                      Bahan baru akan dicatat dengan stok 0. Tambahkan stok dari
                      halaman Stok setelah menyimpan.
                    </p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <input
                        value={manualIngredientName}
                        onChange={(event) => setManualIngredientName(event.target.value)}
                        placeholder="Nama bahan"
                        aria-label="Nama bahan baru"
                        className="h-10 rounded-lg border border-line bg-white px-3 text-[11px] font-medium outline-none focus:border-[#f5c9a8]"
                      />
                      <input
                        inputMode="numeric"
                        value={manualPurchasePrice}
                        onChange={(event) => setManualPurchasePrice(event.target.value.replace(/[^\d]/g, ""))}
                        placeholder="Harga beli (Rp)"
                        aria-label="Harga beli bahan baru"
                        className="tabular h-10 rounded-lg border border-line bg-white px-3 text-[11px] font-medium outline-none focus:border-[#f5c9a8]"
                      />
                      <select
                        value={manualPurchaseUnit}
                        onChange={(event) => {
                          const nextUnit = event.target.value;
                          const nextUsage = defaultUsageUnitForPurchase(nextUnit);
                          setManualPurchaseUnit(nextUnit);
                          setManualUsageUnit(nextUsage);
                          const conversion = inferUnitConversion(nextUnit, nextUsage);
                          if (conversion.factor !== null) setManualConversion(String(conversion.factor));
                        }}
                        aria-label="Satuan beli bahan baru"
                        className="h-10 rounded-lg border border-line bg-white px-3 text-[11px] font-medium"
                      >
                        {PURCHASE_UNITS.map((unit) => (
                          <option key={unit} value={unit}>Beli: {unit}</option>
                        ))}
                      </select>
                      <select
                        value={manualUsageUnit}
                        onChange={(event) => {
                          const nextUnit = event.target.value;
                          setManualUsageUnit(nextUnit);
                          const conversion = inferUnitConversion(manualPurchaseUnit, nextUnit);
                          if (conversion.factor !== null) setManualConversion(String(conversion.factor));
                        }}
                        aria-label="Satuan pakai bahan baru"
                        className="h-10 rounded-lg border border-line bg-white px-3 text-[11px] font-medium"
                      >
                        {USAGE_UNITS.map((unit) => (
                          <option key={unit} value={unit}>Pakai: {unit}</option>
                        ))}
                      </select>
                      {inferUnitConversion(manualPurchaseUnit, manualUsageUnit).auto ? (
                        <p className="flex min-h-10 items-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-[10px] font-semibold text-emerald-800 sm:col-span-2">
                          {inferUnitConversion(manualPurchaseUnit, manualUsageUnit).hint}
                        </p>
                      ) : (
                        <label className="sm:col-span-2">
                          <span className="text-[10px] font-semibold text-[#6b5a50]">
                            Isi jumlah {manualUsageUnit} dalam 1 {manualPurchaseUnit}
                          </span>
                          <input
                            type="number"
                            min="0.001"
                            step="any"
                            value={manualConversion}
                            onChange={(event) => setManualConversion(event.target.value)}
                            className="mt-1 h-10 w-full rounded-lg border border-line bg-white px-3 text-[11px] font-medium"
                          />
                        </label>
                      )}
                      <label>
                        <span className="text-[10px] font-semibold text-[#6b5a50]">
                          Takaran di resep ({manualUsageUnit})
                        </span>
                        <input
                          type="number"
                          min="0.001"
                          step="any"
                          value={manualRecipeQty}
                          onChange={(event) => setManualRecipeQty(event.target.value)}
                          className="mt-1 h-10 w-full rounded-lg border border-line bg-white px-3 text-[11px] font-medium"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={addManualIngredient}
                        className="mt-4 min-h-10 rounded-full bg-brand-deep px-4 text-[11px] font-bold text-white"
                      >
                        Simpan bahan &amp; pakai
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>

              {lines.length > 0 ? (
                <div className="space-y-1.5">
                  {lines.map((line) => (
                    <div
                      key={line.ingredientId}
                      className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-[11px]"
                    >
                      <span className="font-semibold text-ink">
                        {line.name}{" "}
                        <span className="text-muted">
                          ({line.qty} {line.unit})
                        </span>
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="tabular font-bold text-ink">
                          {rupiah(line.cost)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setLines((cur) =>
                              cur.filter(
                                (l) => l.ingredientId !== line.ingredientId,
                              ),
                            )
                          }
                          aria-label={`Hapus ${line.name}`}
                          className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full text-[#6b5a50] transition hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[10.5px] text-muted">
                  Klik salah satu bahan rekomendasi di atas atau pilih dari master stok untuk menghitung HPP otomatis.
                </p>
              )}

              <div className="flex items-center justify-between text-[10.5px] text-muted">
                <span>Waste allowance (%)</span>
                <input
                  type="number"
                  min="0"
                  max="50"
                  value={wastePct}
                  onChange={(event) => setWastePct(event.target.value)}
                  className="tabular min-h-[44px] w-20 rounded-lg border border-line bg-white px-2.5 text-right text-[11px] font-bold text-ink outline-none"
                />
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[9.5px] font-extrabold uppercase tracking-[0.14em] text-[#6b5a50]">
                {mode === "recipe" && lines.length > 0
                  ? "HPP Resep (Otomatis)"
                  : "Estimasi HPP / Porsi"}
              </span>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-[#6b5a50]">
                  Rp
                </span>
                {mode === "recipe" && lines.length > 0 ? (
                  <div className="tabular flex h-11 w-full items-center rounded-xl border border-line bg-brand-tint/70 pl-9 pr-3 text-[12px] font-bold text-ink">
                    {hppNumber.toLocaleString("id-ID")}
                  </div>
                ) : (
                  <input
                    inputMode="numeric"
                    value={manualHpp}
                    onChange={(event) => {
                      setManualHpp(event.target.value.replace(/[^\d]/g, ""));
                      setError("");
                    }}
                    placeholder="0"
                    className="tabular h-11 w-full rounded-xl border border-line bg-brand-tint/40 pl-9 pr-3 text-[12px] font-semibold text-ink outline-none transition placeholder:text-[#9c897d] focus:border-[#f5c9a8] focus:bg-white focus:ring-4 focus:ring-[#fbe0cc]/40"
                  />
                )}
              </div>
            </label>

            <label className="block">
              <span className="text-[9.5px] font-extrabold uppercase tracking-[0.14em] text-[#6b5a50]">
                Harga Jual
              </span>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-[#6b5a50]">
                  Rp
                </span>
                <input
                  inputMode="numeric"
                  value={price}
                  onChange={(event) => {
                    setPrice(event.target.value.replace(/[^\d]/g, ""));
                    setError("");
                  }}
                  placeholder="22000"
                  className="tabular h-11 w-full rounded-xl border border-line bg-brand-tint/40 pl-9 pr-3 text-[12px] font-semibold text-ink outline-none transition placeholder:text-[#9c897d] focus:border-[#f5c9a8] focus:bg-white focus:ring-4 focus:ring-[#fbe0cc]/40"
                />
              </div>
            </label>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-brand-tint px-3.5 py-2.5">
            <div>
              <p className="text-[9.5px] font-semibold text-muted">
                Margin otomatis
              </p>
              <p
                className={cn(
                  "tabular mt-0.5 text-[16px] font-extrabold",
                  priceNumber > 0
                    ? margin >= minMargin
                      ? "text-brand"
                      : "text-amber-700"
                    : "text-[#9c897d]",
                )}
              >
                {priceNumber > 0 ? `${margin}%` : "—"}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[9.5px] font-semibold text-muted">
                Laba / porsi
              </p>
              <p
                className={cn(
                  "tabular mt-0.5 text-[12px] font-bold",
                  priceNumber > 0 ? "text-ink" : "text-[#9c897d]",
                )}
              >
                {priceNumber > 0 ? rupiah(priceNumber - hppNumber) : "—"}
              </p>
            </div>
          </div>

          {error ? (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-[10.5px] font-semibold text-rose-600">
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] flex-1 rounded-full border border-line bg-white px-4 text-[11.5px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
            >
              Batal
            </button>
            {onCreatedAndOpenRecipe && lines.length === 0 ? (
              <button
                type="button"
                onClick={() => submitMenu(true)}
              disabled={imageProcessing}
                className="min-h-[44px] flex-[1.3] rounded-full border border-brand-deep bg-brand-tint px-4 text-[11px] font-bold text-brand-deep transition hover:bg-brand-soft"
              >
                Simpan &amp; Isi Resep
              </button>
            ) : null}
            <button
              type="submit"
              disabled={imageProcessing}
              className="flex min-h-[44px] flex-[1.3] items-center justify-center gap-1.5 rounded-full bg-brand-deep px-4 text-[11.5px] font-bold text-white transition hover:bg-[#7c2d12] disabled:cursor-wait disabled:opacity-60"
            >
              <Check size={15} />
              Simpan Menu
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
