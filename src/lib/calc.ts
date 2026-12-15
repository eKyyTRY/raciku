import type {
  Expense,
  Ingredient,
  MenuItem,
  Recipe,
  SaleRecord,
} from "@/types/racik";

export const FOOD_COST_IDEAL_MIN = 0.3;
export const FOOD_COST_IDEAL_MAX = 0.4;
export const DEFAULT_MIN_MARGIN = 40;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function roundToNearest(value: number, step: number): number {
  if (step <= 0) return Math.round(value);
  return Math.round(value / step) * step;
}

export function safeNumber(value: number, fallback = 0): number {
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

export function marginPercent(price: number, hpp: number): number {
  if (price <= 0) return 0;
  return ((price - hpp) / price) * 100;
}

export function foodCostPercent(price: number, hpp: number): number {
  if (price <= 0) return 0;
  return (hpp / price) * 100;
}

export function priceForMargin(
  hpp: number,
  marginPct: number,
  rounding = 500,
): number {
  const safeMargin = clamp(marginPct, 1, 95);
  return roundToNearest(hpp / (1 - safeMargin / 100), rounding);
}

export function breakEvenUnits(
  fixedCost: number,
  price: number,
  hpp: number,
): number | null {
  const contribution = price - hpp;
  if (contribution <= 0) return null;
  return Math.ceil(fixedCost / contribution);
}

export function reorderPoint(item: Ingredient): number {
  return item.dailyUsage * item.leadTimeDays + item.safetyStock;
}

export function daysLeft(item: Ingredient): number | null {
  if (item.dailyUsage <= 0) return null;
  return Math.floor(item.currentStock / item.dailyUsage);
}

export type StockStatus = "Habis" | "Kritis" | "Menipis" | "Aman";

export function stockStatus(item: Ingredient): StockStatus {
  if (item.currentStock <= 0) return "Habis";
  const days = daysLeft(item);
  if (days !== null && days <= 2) return "Kritis";
  if (item.currentStock <= item.minStock) return "Menipis";
  return "Aman";
}

export function suggestedPurchaseQty(item: Ingredient): number {
  if (item.conversionFactor <= 0) return 0;
  const target = Math.max(
    item.minStock * 2,
    reorderPoint(item) + item.dailyUsage * 3,
  );
  return Math.max(0, Math.ceil((target - item.currentStock) / item.conversionFactor));
}

export function unitCostOf(item: Ingredient): number {
  if (item.currentStock > 0 && item.avgUnitCost > 0) return item.avgUnitCost;
  if (item.lastValidAvgCost > 0) return item.lastValidAvgCost;
  return item.conversionFactor > 0
    ? item.purchasePrice / item.conversionFactor
    : 0;
}

export type MenuEconomics = {
  menu: MenuItem;
  hpp: number;
  margin: number;
  foodCost: number;
  profitPerUnit: number;
  revenue: number;
  totalProfit: number;
  unitsSold: number;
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

function isSaleActive(sale: SaleRecord): boolean {
  return !sale.voidedAt && sale.status !== "voided";
}

export function menuEconomics(
  menus: MenuItem[],
  minMargin = DEFAULT_MIN_MARGIN,
  sales?: SaleRecord[],
): MenuEconomics[] {
  const hasRealSales = Array.isArray(sales);
  const byMenu = new Map<
    string,
    { unitsSold: number; revenue: number; totalCogs: number }
  >();

  if (hasRealSales) {
    for (const sale of sales) {
      if (!isSaleActive(sale)) continue;
      const grossLines = sale.items.reduce(
        (sum, item) => sum + item.unitPrice * item.qty,
        0,
      );
      const discount = sale.discount ?? 0;
      for (const item of sale.items) {
        if (!item.menuId) continue;
        const lineGross = item.unitPrice * item.qty;
        const discountShare =
          grossLines > 0 ? Math.round((lineGross / grossLines) * discount) : 0;
        const prev = byMenu.get(item.menuId) ?? {
          unitsSold: 0,
          revenue: 0,
          totalCogs: 0,
        };
        byMenu.set(item.menuId, {
          unitsSold: prev.unitsSold + item.qty,
          revenue: prev.revenue + Math.max(0, lineGross - discountShare),
          totalCogs: prev.totalCogs + item.cogsTotal,
        });
      }
    }
  }

  const rows = menus.map((menu) => {
    const ledger = byMenu.get(menu.id);
    const unitsSold = hasRealSales ? (ledger?.unitsSold ?? 0) : menu.sold;
    const revenue = hasRealSales
      ? (ledger?.revenue ?? 0)
      : menu.price * menu.sold;
    const totalHpp = hasRealSales
      ? (ledger?.totalCogs ?? 0)
      : menu.hpp * menu.sold;
    const totalProfit = revenue - totalHpp;
    const avgUnitRevenue = unitsSold > 0 ? revenue / unitsSold : menu.price;
    const avgUnitHpp = unitsSold > 0 ? totalHpp / unitsSold : menu.hpp;
    const margin = marginPercent(avgUnitRevenue, avgUnitHpp);
    const profitPerUnit = avgUnitRevenue - avgUnitHpp;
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
      hpp: Math.round(avgUnitHpp),
      margin,
      foodCost: foodCostPercent(avgUnitRevenue, avgUnitHpp),
      profitPerUnit: Math.round(profitPerUnit),
      revenue,
      totalProfit,
      unitsSold,
      contributionPct: 0,
      status,
    };
  });

  const positiveTotalProfit = rows.reduce(
    (sum, row) => sum + Math.max(0, row.totalProfit),
    0,
  );
  return rows.map((row) => ({
    ...row,
    contributionPct:
      positiveTotalProfit > 0 ? (row.totalProfit / positiveTotalProfit) * 100 : 0,
  }));
}

export function financeSummary(
  menus: MenuItem[],
  expenses: Array<Pick<Expense, "category" | "amount"> & { mdrAmount?: number }>,
  days = 30,
  sales?: SaleRecord[],
): FinanceSummary {
  let units = 0;
  let revenue = 0;
  let hpp = 0;
  let mdrTotal = 0;

  if (Array.isArray(sales)) {
    for (const sale of sales) {
      if (!isSaleActive(sale)) continue;
      revenue += sale.total;
      mdrTotal += sale.mdrAmount ?? 0;
      for (const item of sale.items) {
        units += item.qty;
        hpp += item.cogsTotal;
      }
    }
  } else {
    const active = menus.filter((menu) => menu.status !== "Nonaktif");
    units = active.reduce((total, menu) => total + menu.sold, 0);
    revenue = active.reduce(
      (total, menu) => total + menu.price * menu.sold,
      0,
    );
    hpp = active.reduce((total, menu) => total + menu.hpp * menu.sold, 0);
  }

  const gross = revenue - hpp;
  const opex =
    expenses.reduce((total, expense) => total + expense.amount, 0) + mdrTotal;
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
    bepPerDay: bepUnits === null ? null : Math.ceil(bepUnits / Math.max(1, days)),
    days,
  };
}

export function percentDelta(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

export function formatPercent(value: number, digits = 1): string {
  return `${value.toFixed(digits).replace(".", ",")}%`;
}
