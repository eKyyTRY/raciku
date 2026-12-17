"use client";

import { MenuAssignments } from "@/components/menu-modifiers";
import type { Assignments } from "@/lib/modifiers";

import { SegmentedControl } from "@/components/segmented-control";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState, useTransition } from "react";
import type { FormEvent } from "react";
import { ArrowLeft, BookMarked, Check, Plus, Trash2, X } from "lucide-react";
import { useMenuOptions } from "../use-menu-options";
import { calculateHpp, marginPercent } from "@/lib/calc";
import { effectiveUnitCost } from "@/lib/engines";
import {
  getRecommendedIngredientsForMenu,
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
  MenuStatus,
  Recipe,
  RecipeLine,
} from "@/types/racik";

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

function RupiahInput({ label, value, placeholder, onChange }: {
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block min-w-0">
      <span className="text-xs font-extrabold uppercase tracking-[0.1em] text-muted">
        {label}
      </span>
      <span className="relative mt-1.5 block">
        <span aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted">
          Rp
        </span>
        <input
          inputMode="numeric"
          value={value}
          onChange={(event) => onChange(event.target.value.replace(/\D/g, ""))}
          placeholder={placeholder}
          className="tabular h-12 w-full rounded-xl border border-line bg-brand-tint/40 pl-10 pr-3 text-base font-bold text-ink outline-none transition placeholder:font-medium placeholder:text-muted focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15"
        />
      </span>
    </label>
  );
}

export default function AddMenuPage() {
  return (
    <Suspense fallback={null}>
      <AddMenuEntry />
    </Suspense>
  );
}

function AddMenuEntry() {
  const params = useSearchParams();
  const { bfcacheId } = useRouter();
  const { hydrated } = useData();
  const template = params.get("template");
  const fromDashboard = params.get("from") === "dashboard";

  if (!hydrated) return <p role="status" className="py-8 text-sm text-muted">Memuat data menu…</p>;

  return (
    <MenuForm
      key={`${bfcacheId}:${template ?? "new"}`}
      template={template}
      returnTo={fromDashboard ? "/dashboard" : "/menu"}
    />
  );
}

function MenuForm({
  template,
  returnTo,
}: {
  template: string | null;
  returnTo: "/dashboard" | "/menu";
}) {
  const router = useRouter();
  const [saving, startSaving] = useTransition();
  const { ingredients, businessContext, settings, addIngredient, addMenu } = useData();
  const { categoryOptions: categories, recommendedMenus } = useMenuOptions();
  const initialDraft = recommendedMenus.find((draft) => draft.key === template);
  const { wastePct: defaultWastePct, minMargin } = settings;

  const baseOptions = useMemo(() => {
    const list =
      categories.length > 0 ? [...categories] : [...FALLBACK_CATEGORIES];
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
  const [changes, setChanges] = useState<Assignments>({});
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

  const ingredientSuggestions = useMemo(
    () => getRecommendedIngredientsForMenu(name, category, businessContext),
    [name, category, businessContext],
  );

  const wasteNumber = Math.max(0, Number(wastePct) || 0);
  const recipeCalc = calculateHpp(lines, 100, wasteNumber);
  const hasRecipe = mode === "recipe" && lines.length > 0;
  const hppNumber = mode === "recipe" ? recipeCalc.hpp : Number(manualHpp);
  const hasHpp = hasRecipe || (mode === "estimate" && manualHpp !== "");
  const priceNumber = Math.max(0, Number(price) || 0);
  const canPreviewMargin = hasHpp && priceNumber > 0;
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
    if (saving) return;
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
        "Tambahkan minimal satu bahan atau pilih Simpan & Isi Resep untuk melengkapinya nanti.",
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
      hasRecipe
        ? {
            menuId,
            yieldPct: 100,
            wastePct: wasteNumber,
            lines,
          }
        : undefined;

    addMenu(
      {
        id: menuId,
        name: name.trim(),
        category: finalCategory,
        imageData,
        hpp: hppNumber,
        hppRaw: hasRecipe ? recipeCalc.hppRaw : hppNumber,
        hppCalculatedAt: new Date().toISOString(),
        price: priceNumber,
        sold: 0,
        status,
        emoji: style.emoji,
        tint: style.tint,
      },
      recipe,
      changes,
    );
    const detailUrl = `/menu?id=${encodeURIComponent(menuId)}`;
    const destination = returnTo === "/dashboard" ? returnTo : detailUrl;
    startSaving(() => {
      router.replace(openRecipeEditorAfter ? `${detailUrl}&edit=1` : destination);
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitMenu(false);
  }

  return (
    <div className="w-full py-5 sm:py-7">
      <Link href={returnTo} replace className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-muted hover:text-brand-deep">
        <ArrowLeft size={16} />
        {returnTo === "/dashboard" ? "Dashboard" : "Menu & Resep"}
      </Link>
      <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-tight text-ink sm:text-[34px]">
        Tambah Menu &amp; Resep
      </h1>

      <form onSubmit={handleSubmit} className="mt-6 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(340px,30%)]">
        <div className="min-w-0 space-y-5">
          <section className="card grid min-w-0 grid-cols-1 gap-5 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-ink">Detail menu</h2>
              {recommendedMenus.length > 0 && (
                <button
                  type="button"
                  aria-expanded={showMenuSuggestions}
                  onClick={() => setShowMenuSuggestions((shown) => !shown)}
                  className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-white px-3.5 text-[12px] font-semibold text-[#6b5a50] transition hover:bg-brand-tint"
                >
                  <BookMarked size={13} className="text-brand" />
                  {showMenuSuggestions ? "Sembunyikan saran menu" : "Lihat saran menu"}
                </button>
              )}
            </div>
            {showMenuSuggestions && recommendedMenus.length > 0 && (
              <div className="mt-2 rounded-2xl border border-[#f2dccb] bg-[#fff8f2] p-3">
                <p className="text-[12px] font-bold text-brand-deep">
                  Saran untuk {businessContext?.detectedCategory ?? settings.category}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {recommendedMenus.map((draft) => (
                    <button
                      key={draft.key}
                      type="button"
                      onClick={() => applyMenuDraft(draft)}
                      className={cn(
                        "min-h-[44px] rounded-full border px-3 py-1.5 text-left text-[12px] font-semibold transition",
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
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-[12px] font-extrabold uppercase tracking-[0.14em] text-[#6b5a50]">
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
                  <span className="text-[12px] font-extrabold uppercase tracking-[0.14em] text-[#6b5a50]">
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
                      className="h-10 flex-1 rounded-xl border border-line bg-white px-3 text-[12px] font-medium text-ink outline-none focus:border-brand focus:ring-2 focus:ring-[#fbe0cc]/60"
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
                      className="h-10 rounded-xl bg-brand-deep px-3 text-[12px] font-bold text-white transition hover:bg-[#7c2d12]"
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
            <MenuAssignments category={addingCategory ? customCategoryInput.trim() : category} changes={changes} setChanges={setChanges} />

          </section>
          <section className="card space-y-4 p-4 sm:p-6">
            <h2 className="text-lg font-extrabold text-ink">Biaya per porsi</h2>
            <SegmentedControl
              label="Biaya per porsi"
              value={mode}
              onChange={setMode}
              stretch
              tinted
              options={[
                ["recipe", "Susun Resep (" + lines.length + ")"],
                ["estimate", "Estimasi HPP Manual"],
              ]}
            />

            {mode === "recipe" ? (
              <div className="space-y-4">
                {ingredientSuggestions.ingredients.length > 0 ? (
                  <div>
                    <button
                      type="button"
                      aria-expanded={showIngredientSuggestions}
                      onClick={() => setShowIngredientSuggestions((shown) => !shown)}
                      className="min-h-10 rounded-full border border-line bg-white px-3.5 text-[12px] font-semibold text-[#6b5a50] transition hover:bg-brand-tint"
                    >
                      <BookMarked size={12} className="mr-1.5 inline text-brand" />
                      {showIngredientSuggestions ? "Sembunyikan saran bahan" : "Lihat saran bahan"}
                    </button>
                    {showIngredientSuggestions ? (
                      <div className="mt-2 rounded-xl border border-[#f2dccb] bg-white p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-[12px] font-bold text-ink">
                              Rekomendasi Bahan &amp; Takaran Resep
                              {ingredientSuggestions.matchedMenuName
                                ? ` (${ingredientSuggestions.matchedMenuName})`
                                : ""}
                            </p>
                            <p className="text-[12px] text-[#6b5a50]">
                              Bahan baru otomatis dicatat ke master dengan stok 0; sesuaikan harga beli referensi bila perlu.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={handleUseAllRecommendedIngredients}
                            className="min-h-[44px] rounded-full bg-brand-tint px-3.5 text-[12px] font-bold text-brand-deep transition hover:bg-brand-soft"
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
                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line/80 bg-[#fdfaf8] px-3 py-2 text-[12px]"
                              >
                                <div className="min-w-[140px] flex-1">
                                  <p className="font-bold text-ink">
                                    {rec.name}{" "}
                                    <span className="font-semibold text-brand-deep">
                                      · {rec.qtyUsage} {rec.usageUnit}/porsi
                                    </span>
                                  </p>
                                  <p className="text-[12px] text-[#6b5a50]">
                                    {existingMaster
                                      ? `Sudah di master (${rupiah(Math.round(effectiveUnitCost(existingMaster)))}/${existingMaster.usageUnit})`
                                      : `Konversi 1 ${rec.purchaseUnit} = ${rec.conversionFactor} ${rec.usageUnit}`}
                                  </p>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  {!existingMaster ? (
                                    <label className="flex items-center gap-1 rounded-lg border border-line bg-white px-2">
                                      <span className="text-[12px] font-bold text-[#6b5a50]">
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
                                        className="tabular h-9 w-20 bg-transparent text-right text-[12px] font-bold text-ink outline-none"
                                      />
                                      <span className="text-[12px] text-[#6b5a50]">
                                        /{rec.purchaseUnit}
                                      </span>
                                    </label>
                                  ) : null}

                                  <button
                                    type="button"
                                    disabled={alreadyInLines}
                                    onClick={() => handleUseRecommendedIngredient(rec)}
                                    className={cn(
                                      "min-h-[44px] rounded-full px-3 text-[12px] font-bold transition",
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
                    <p className="text-[12px] font-bold text-ink">
                      Bahan resep
                    </p>
                    <p className="text-[12px] text-[#6b5a50]">
                      Pilih bahan dari stok atau tambah bahan baru dengan stok awal 0.
                    </p>
                  </div>
                  {ingredients.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={effectivePickIngId}
                        onChange={(event) => setPickIngId(event.target.value)}
                        aria-label="Pilih bahan resep dari master"
                        className="min-h-[44px] min-w-[150px] flex-1 rounded-xl border border-line bg-white px-2.5 text-[12px] font-semibold text-ink outline-none"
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
                        className="tabular min-h-[44px] w-20 rounded-xl border border-line bg-white px-2.5 text-right text-[12px] font-semibold text-ink outline-none"
                      />
                      <button
                        type="button"
                        onClick={addLine}
                        className="flex min-h-[44px] items-center gap-1 rounded-full bg-brand-deep px-3.5 text-[12px] font-bold text-white"
                      >
                        <Plus size={13} />
                        Tambahkan
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowManualIngredient((current) => !current)}
                        className="min-h-[44px] rounded-full border border-line bg-white px-3.5 text-[12px] font-bold text-brand-deep hover:bg-brand-tint"
                      >
                        {showManualIngredient ? "Tutup" : "+ Bahan baru"}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowManualIngredient(true)}
                      className="min-h-[44px] rounded-full bg-brand-deep px-4 text-[12px] font-bold text-white"
                    >
                      + Tambah bahan pertama
                    </button>
                  )}

                  {showManualIngredient ? (
                    <div className="mt-3 rounded-xl bg-brand-tint/50 p-3">
                      <p className="text-[12px] font-semibold text-[#6b5a50]">
                        Bahan baru akan dicatat dengan stok 0. Tambahkan stok dari
                        halaman Stok setelah menyimpan.
                      </p>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <input
                          value={manualIngredientName}
                          onChange={(event) => setManualIngredientName(event.target.value)}
                          placeholder="Nama bahan"
                          aria-label="Nama bahan baru"
                          className="h-10 rounded-lg border border-line bg-white px-3 text-[12px] font-medium outline-none focus:border-[#f5c9a8]"
                        />
                        <input
                          inputMode="numeric"
                          value={manualPurchasePrice}
                          onChange={(event) => setManualPurchasePrice(event.target.value.replace(/[^\d]/g, ""))}
                          placeholder="Harga beli (Rp)"
                          aria-label="Harga beli bahan baru"
                          className="tabular h-10 rounded-lg border border-line bg-white px-3 text-[12px] font-medium outline-none focus:border-[#f5c9a8]"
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
                          className="h-10 rounded-lg border border-line bg-white px-3 text-[12px] font-medium"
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
                          className="h-10 rounded-lg border border-line bg-white px-3 text-[12px] font-medium"
                        >
                          {USAGE_UNITS.map((unit) => (
                            <option key={unit} value={unit}>Pakai: {unit}</option>
                          ))}
                        </select>
                        {inferUnitConversion(manualPurchaseUnit, manualUsageUnit).auto ? (
                          <p className="flex min-h-10 items-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-[12px] font-semibold text-emerald-800 sm:col-span-2">
                            {inferUnitConversion(manualPurchaseUnit, manualUsageUnit).hint}
                          </p>
                        ) : (
                          <label className="sm:col-span-2">
                            <span className="text-[12px] font-semibold text-[#6b5a50]">
                              Isi jumlah {manualUsageUnit} dalam 1 {manualPurchaseUnit}
                            </span>
                            <input
                              type="number"
                              min="0.001"
                              step="any"
                              value={manualConversion}
                              onChange={(event) => setManualConversion(event.target.value)}
                              className="mt-1 h-10 w-full rounded-lg border border-line bg-white px-3 text-[12px] font-medium"
                            />
                          </label>
                        )}
                        <label>
                          <span className="text-[12px] font-semibold text-[#6b5a50]">
                            Takaran di resep ({manualUsageUnit})
                          </span>
                          <input
                            type="number"
                            min="0.001"
                            step="any"
                            value={manualRecipeQty}
                            onChange={(event) => setManualRecipeQty(event.target.value)}
                            className="mt-1 h-10 w-full rounded-lg border border-line bg-white px-3 text-[12px] font-medium"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={addManualIngredient}
                          className="mt-4 min-h-10 rounded-full bg-brand-deep px-4 text-[12px] font-bold text-white"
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
                        className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-[12px]"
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
                  <p className="text-[12px] text-muted">
                    Tambahkan bahan dan takarannya untuk menghitung HPP otomatis.
                  </p>
                )}

                <div className="flex items-center justify-between text-[12px] text-muted">
                  <label htmlFor="menu-waste">Toleransi susut (%)</label>
                  <input
                    id="menu-waste"
                    type="number"
                    min="0"
                    max="50"
                    value={wastePct}
                    onChange={(event) => setWastePct(event.target.value)}
                    className="tabular min-h-[44px] w-20 rounded-lg border border-line bg-white px-2.5 text-right text-[12px] font-bold text-ink outline-none"
                  />
                </div>
              </div>
            ) : (
              <div className="grid items-center gap-4 sm:grid-cols-2 sm:gap-6">
                <RupiahInput
                  label="Estimasi HPP per porsi"
                  value={manualHpp}
                  placeholder="0"
                  onChange={(value) => {
                    setManualHpp(value);
                    setError("");
                  }}
                />
                <div className="space-y-1 text-sm leading-relaxed text-muted">
                  <p>Masukkan total biaya bahan dan kemasan untuk satu porsi.</p>
                  <p className="font-semibold text-ink">Bahan Rp8.000 + kemasan Rp1.000 = HPP Rp9.000.</p>
                </div>
                {lines.length > 0 && (
                  <p className="text-sm text-amber-800 sm:col-span-2">
                    Mode manual hanya menyimpan estimasi HPP. Pilih Susun Resep untuk menyimpan {lines.length} bahan yang sudah dimasukkan.
                  </p>
                )}
              </div>
            )}
          </section>
        </div>

        <section className="card min-w-0 space-y-4 p-4 sm:p-6 xl:sticky xl:top-24">
          <h2 className="text-lg font-extrabold text-ink">Harga dan margin</h2>
          <RupiahInput
            label="Harga jual per porsi"
            value={price}
            placeholder="22000"
            onChange={(value) => {
              setPrice(value);
              setError("");
            }}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-sm">
            <span className="font-medium text-muted">
              {mode === "recipe" ? "HPP dari resep" : "HPP manual"}
            </span>
            <output className="tabular font-bold text-ink">
              {hasHpp ? rupiah(hppNumber) : "—"}
            </output>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-tint px-3.5 py-3">
            <div>
              <p className="text-[12px] font-semibold text-muted">
                Margin otomatis
              </p>
              <p
                className={cn(
                  "tabular mt-0.5 text-[16px] font-extrabold",
                  canPreviewMargin
                    ? margin >= minMargin
                      ? "text-brand"
                      : "text-amber-700"
                    : "text-[#9c897d]",
                )}
              >
                {canPreviewMargin ? `${margin}%` : "—"}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[12px] font-semibold text-muted">
                Laba / porsi
              </p>
              <p
                className={cn(
                  "tabular mt-0.5 text-[12px] font-bold",
                  canPreviewMargin ? "text-ink" : "text-[#9c897d]",
                )}
              >
                {canPreviewMargin ? rupiah(priceNumber - hppNumber) : "—"}
              </p>
            </div>
          </div>

          {error ? (
            <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-600">
              {error}
            </p>
          ) : null}

          <div className="grid gap-2 pt-1">
            <button
              type="submit"
              disabled={imageProcessing || saving}
              className="flex min-h-11 items-center justify-center gap-2 rounded-full bg-brand-deep px-4 text-sm font-bold text-white transition hover:bg-[#7c2d12] disabled:cursor-wait disabled:opacity-60"
            >
              <Check size={16} />
              {saving ? "Menyimpan…" : "Simpan Menu"}
            </button>
            {!hasRecipe && (
              <button
                type="button"
                onClick={() => submitMenu(true)}
                disabled={imageProcessing || saving}
                className="min-h-11 rounded-full border border-brand-deep px-4 text-sm font-bold text-brand-deep transition hover:bg-brand-tint disabled:opacity-60"
              >
                Simpan &amp; Isi Resep
              </button>
            )}
            <Link href={returnTo} replace className="grid min-h-11 place-items-center rounded-full text-sm font-semibold text-muted hover:bg-brand-tint">
              Batal
            </Link>
          </div>
        </section>
      </form>
    </div>
  );
}
