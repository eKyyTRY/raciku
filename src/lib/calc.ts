import type { MenuItem, Recipe, StockItem } from "@/lib/data";

/**
 * Rule engine deterministik Racik.
 * Semua angka bisnis dihitung di sini — bukan di LLM.
 * Uang selalu bilangan bulat rupiah; nilai mentah HPP disimpan terpisah.
 */

export const FOOD_COST_IDEAL_MIN = 0.3;
export const FOOD_COST_IDEAL_MAX = 0.4;
export const DEFAULT_MIN_MARGIN = 40;

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function roundToNearest(value: number, step: number) {
  if (step <= 0) return Math.round(value);
  return Math.round(value / step) * step;
}

export function safeNumber(value: number, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

export type HppResult = {
  subtotal: number;
  waste: number;
  hppRaw: number;
  hpp: number;
  valid: boolean;
  reason?: string;
};

export function calculateHpp(
  lines: Array<{ qty: number; unitCost: number }>,
  yieldPct: number,
  wastePct: number,
): HppResult {
  if (!Number.isFinite(yieldPct) || yieldPct <= 0) {
    return {
      subtotal: 0,
      waste: 0,
      hppRaw: 0,
      hpp: 0,
      valid: false,
      reason: "Yield harus lebih dari 0%.",
    };
  }

  const subtotal = lines.reduce(
    (total, line) => total + safeNumber(line.qty) * safeNumber(line.unitCost),
    0,
  );
  const afterYield = subtotal / (yieldPct / 100);
  const hppRaw = afterYield * (1 + safeNumber(wastePct) / 100);
  const waste = hppRaw - afterYield;

  return {
    subtotal: Math.round(subtotal),
    waste: Math.round(waste),
    hppRaw: Math.round(hppRaw * 10_000) / 10_000,
    hpp: Math.round(hppRaw),
    valid: true,
  };
}

export function calculateMenuHpp(recipe: Recipe | undefined): HppResult {
  if (!recipe || recipe.lines.length === 0) {
    return {
      subtotal: 0,
      waste: 0,
      hppRaw: 0,
      hpp: 0,
      valid: false,
      reason: "Resep belum lengkap.",
    };
  }
  return calculateHpp(recipe.lines, recipe.yieldPct, recipe.wastePct);
}

export function marginPercent(price: number, hpp: number) {
  if (price <= 0) return 0;
  return ((price - hpp) / price) * 100;
}

export function foodCostPercent(price: number, hpp: number) {
  if (price <= 0) return 0;
  return (hpp / price) * 100;
}

export function priceForMargin(hpp: number, marginPct: number, rounding = 500) {
  const safeMargin = clamp(marginPct, 1, 95);
  return roundToNearest(hpp / (1 - safeMargin / 100), rounding);
}

export function breakEvenUnits(fixedCost: number, price: number, hpp: number) {
  const contribution = price - hpp;
  if (contribution <= 0) return null;
  return Math.ceil(fixedCost / contribution);
}

export function reorderPoint(item: StockItem) {
  return item.dailyUsage * item.leadTime + item.safetyStock;
}

export function stockDays(item: StockItem) {
  if (item.dailyUsage <= 0) return null;
  return Math.floor(item.stock / item.dailyUsage);
}

export type StockStatus = "Habis" | "Kritis" | "Menipis" | "Aman";

export function stockStatus(item: StockItem): StockStatus {
  if (item.stock <= 0) return "Habis";
  const days = stockDays(item);
  if (days !== null && days <= 2) return "Kritis";
  if (item.stock <= item.minStock) return "Menipis";
  return "Aman";
}

export function suggestedPurchaseQty(item: StockItem) {
  const target = Math.max(
    item.minStock * 2,
    reorderPoint(item) + item.dailyUsage * 3,
  );
  return Math.max(0, Math.ceil((target - item.stock) / item.conversion));
}

export function unitCostOf(item: StockItem) {
  return item.conversion > 0 ? item.price / item.conversion : 0;
}

export type MenuEconomics = {
  menu: MenuItem;
  hpp: number;
  margin: number;
  foodCost: number;
  profitPerUnit: number;
  revenue: number;
  totalProfit: number;
  contributionPct: number;
  status: "Sehat" | "Margin rendah" | "Rugi" | "Nonaktif";
};

export type FinanceSummary = {
  revenue: number;
  hpp: number;
  gross: number;
  opex: number;
  net: number;
  marginPct: number;
  foodCostPct: number;
  units: number;
  avgPrice: number;
  avgHpp: number;
  contributionPerUnit: number;
  bepUnits: number | null;
  bepPerDay: number | null;
  days: number;
};

export function menuEconomics(
  menus: MenuItem[],
  minMargin = DEFAULT_MIN_MARGIN,
): MenuEconomics[] {
  const totalProfit = menus.reduce(
    (total, menu) => total + Math.max(0, menu.price - menu.hpp) * menu.sold,
    0,
  );

  return menus.map((menu) => {
    const margin = marginPercent(menu.price, menu.hpp);
    const profitPerUnit = menu.price - menu.hpp;
    const total = profitPerUnit * menu.sold;
    const status: MenuEconomics["status"] =
      menu.status === "Nonaktif"
        ? "Nonaktif"
        : profitPerUnit <= 0
          ? "Rugi"
          : margin < minMargin
            ? "Margin rendah"
            : "Sehat";

    return {
      menu,
      hpp: menu.hpp,
      margin,
      foodCost: foodCostPercent(menu.price, menu.hpp),
      profitPerUnit,
      revenue: menu.price * menu.sold,
      totalProfit: total,
      contributionPct: totalProfit > 0 ? (total / totalProfit) * 100 : 0,
      status,
    };
  });
}

export function financeSummary(
  menus: MenuItem[],
  expenses: Array<{ category: string; amount: number }>,
  days = 30,
): FinanceSummary {
  const active = menus.filter((menu) => menu.status !== "Nonaktif");
  const units = active.reduce((total, menu) => total + menu.sold, 0);
  const revenue = active.reduce(
    (total, menu) => total + menu.price * menu.sold,
    0,
  );
  const hpp = active.reduce(
    (total, menu) => total + menu.hpp * menu.sold,
    0,
  );
  const gross = revenue - hpp;
  const opex = expenses
    .filter((expense) => expense.category !== "Bahan baku")
    .reduce((total, expense) => total + expense.amount, 0);
  const net = gross - opex;
  const avgPrice = units > 0 ? revenue / units : 0;
  const avgHpp = units > 0 ? hpp / units : 0;
  const contributionPerUnit = avgPrice - avgHpp;
  const bepUnits =
    contributionPerUnit > 0 ? Math.ceil(opex / contributionPerUnit) : null;

  return {
    revenue,
    hpp,
    gross,
    opex,
    net,
    marginPct: revenue > 0 ? (net / revenue) * 100 : 0,
    foodCostPct: revenue > 0 ? (hpp / revenue) * 100 : 0,
    units,
    avgPrice,
    avgHpp,
    contributionPerUnit,
    bepUnits,
    bepPerDay: bepUnits === null ? null : Math.ceil(bepUnits / days),
    days,
  };
}

export function percentDelta(current: number, previous: number) {
  if (previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

export function formatPercent(value: number, digits = 1) {
  return `${value.toFixed(digits).replace(".", ",")}%`;
}
