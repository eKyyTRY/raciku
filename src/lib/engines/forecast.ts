import { clamp, reorderPoint, suggestedPurchaseQty } from "@/lib/calc";
import {
  addJakartaDays,
  jakartaDateKey,
  jakartaDateLabel,
  jakartaWeekday,
  rupiah,
} from "@/lib/utils";
import type {
  CashflowConsultantOption,
  CashflowForecast,
  CashflowForecastDay,
  StoreSnapshot,
} from "@/types/racik";
import { historicalMenuEconomics } from "./accounting";
import { effectiveUnitCost } from "./inventory";

function daysInJakartaMonth(dateKey: string): number {
  const [yStr, mStr] = dateKey.split("-");
  const year = Number.parseInt(yStr, 10);
  const month = Number.parseInt(mStr, 10);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function dayNumberFromKey(dateKey: string): number {
  return Number.parseInt(dateKey.slice(8, 10), 10);
}

function resolveAnchorDate(snapshot: StoreSnapshot, asOfDate?: string): string {
  if (asOfDate) return jakartaDateKey(asOfDate);
  if (snapshot.demo) {
    let latest = "";
    for (const s of snapshot.sales) {
      const k = jakartaDateKey(s.occurredAt);
      if (k > latest) latest = k;
    }
    for (const j of snapshot.journals) {
      const k = jakartaDateKey(j.occurredAt);
      if (k > latest) latest = k;
    }
    if (latest) return latest;
  }
  return jakartaDateKey();
}

export function forecastCashflow(
  snapshot: StoreSnapshot,
  horizonDays: 7 | 14 | 30,
  asOfDate?: string,
): CashflowForecast {
  const anchorDate = resolveAnchorDate(snapshot, asOfDate);
  const windowStart = addJakartaDays(anchorDate, -29);

  let startingCash = 0;
  for (const entry of snapshot.journals) {
    if (jakartaDateKey(entry.occurredAt) > anchorDate) continue;
    for (const line of entry.lines) {
      if (line.accountCode === "1100" || line.accountCode === "1110") {
        startingCash += line.debit - line.credit;
      }
    }
  }

  // Aggregate daily netCashIn across last 30 days to derive weekday patterns.
  const dailyCashInMap = new Map<string, number>();
  for (const sale of snapshot.sales) {
    if (sale.status === "voided" || sale.voidedAt) continue;
    const dKey = jakartaDateKey(sale.occurredAt);
    if (dKey < windowStart || dKey > anchorDate) continue;
    dailyCashInMap.set(dKey, (dailyCashInMap.get(dKey) ?? 0) + sale.netCashIn);
  }

  const weekdaySums = new Array<number>(7).fill(0);
  const weekdayCounts = new Array<number>(7).fill(0);
  let total30d = 0;
  let activeDays = 0;

  for (const [dKey, amount] of dailyCashInMap.entries()) {
    const wd = jakartaWeekday(dKey);
    weekdaySums[wd] += amount;
    weekdayCounts[wd] += 1;
    total30d += amount;
    activeDays += 1;
  }

  const overallAvg = activeDays > 0 ? total30d / activeDays : 0;
  const weekdayAvg = weekdaySums.map((sum, wd) =>
    weekdayCounts[wd] > 0 ? sum / weekdayCounts[wd] : overallAvg,
  );

  const activeRecurring = snapshot.recurringExpenses.filter((r) => r.active);
  const usedExpenseFallback = activeRecurring.length === 0;

  let fallbackDailyOpex = 0;
  if (usedExpenseFallback) {
    let opex30d = 0;
    for (const exp of snapshot.expenses) {
      const dKey = jakartaDateKey(exp.occurredAt);
      if (dKey >= windowStart && dKey <= anchorDate) {
        opex30d += exp.amount;
      }
    }
    fallbackDailyOpex = Math.round(opex30d / 30);
  }

  const projStock = new Map<string, number>(
    snapshot.ingredients.map((ing) => [ing.id, ing.currentStock]),
  );

  const dailySeries: CashflowForecastDay[] = [];
  let runningCash = startingCash;
  let runningBeforeRestock = startingCash;
  let minCashBeforeRestock = startingCash;
  let totalRestockOut = 0;
  let totalOutflow = 0;
  let largestSingleRestock = 0;
  let largestRestockName = "";

  for (let d = 1; d <= horizonDays; d++) {
    const date = addJakartaDays(anchorDate, d);
    const weekday = jakartaWeekday(date);
    const dayNum = dayNumberFromKey(date);
    const monthDays = daysInJakartaMonth(date);

    const projectedCashIn = Math.round(weekdayAvg[weekday]);
    const dayActivityFactor =
      overallAvg > 0 ? clamp(weekdayAvg[weekday] / overallAvg, 0.7, 1.4) : 1;

    let projectedRestockOut = 0;
    let projectedExpenseOut = 0;
    let projectedPayableOut = 0;
    const events: string[] = [];

    for (const ing of snapshot.ingredients) {
      if (ing.dailyUsage <= 0 && ing.minStock <= 0) continue;
      if (ing.conversionFactor <= 0) continue;

      let stock =
        (projStock.get(ing.id) ?? 0) - ing.dailyUsage * dayActivityFactor;

      if (stock <= reorderPoint(ing)) {
        const orderPacks = Math.max(
          1,
          suggestedPurchaseQty({ ...ing, currentStock: stock }),
        );
        const addedQty = orderPacks * ing.conversionFactor;
        const restockCost = Math.round(addedQty * effectiveUnitCost(ing));
        if (restockCost > 0) {
          projectedRestockOut += restockCost;
          events.push(`Restock ${ing.name} (${orderPacks} ${ing.purchaseUnit})`);
          if (restockCost > largestSingleRestock) {
            largestSingleRestock = restockCost;
            largestRestockName = ing.name;
          }
        }
        stock += addedQty;
      }

      projStock.set(ing.id, stock);
    }

    if (usedExpenseFallback) {
      if (fallbackDailyOpex > 0) {
        projectedExpenseOut += fallbackDailyOpex;
      }
    } else {
      for (const rec of activeRecurring) {
        if (rec.frequency === "bulanan") {
          const targetDom = Math.min(rec.dayOfMonth ?? 1, monthDays);
          if (dayNum === targetDom) {
            const amt = Math.round(rec.amount);
            projectedExpenseOut += amt;
            events.push(`${rec.name} (${rupiah(amt)})`);
          }
        } else if (rec.frequency === "mingguan") {
          const targetDow = rec.dayOfWeek ?? 1;
          if (weekday === targetDow) {
            const amt = Math.round(rec.amount);
            projectedExpenseOut += amt;
            events.push(`${rec.name} (${rupiah(amt)})`);
          }
        }
      }
    }

    for (const pur of snapshot.purchases) {
      if (pur.status === "belum_lunas" && pur.dueDate === date) {
        const remaining = Math.max(0, pur.totalCost - pur.paidAmount);
        if (remaining > 0) {
          projectedPayableOut += remaining;
          events.push(`Jatuh tempo ${pur.supplierName} (${pur.ingredientName})`);
        }
      }
    }

    for (const exp of snapshot.expenses) {
      if (exp.status === "belum_lunas" && exp.dueDate === date) {
        const remaining = Math.max(0, exp.amount - exp.paidAmount);
        if (remaining > 0) {
          projectedPayableOut += remaining;
          events.push(`Jatuh tempo ${exp.supplierName || exp.category}`);
        }
      }
    }

    const dayOutflow =
      projectedRestockOut + projectedExpenseOut + projectedPayableOut;
    const netFlow = projectedCashIn - dayOutflow;
    const dayStartCash = runningCash;
    const endingCash = dayStartCash + netFlow;

    runningBeforeRestock +=
      projectedCashIn - projectedExpenseOut - projectedPayableOut;
    if (runningBeforeRestock < minCashBeforeRestock) {
      minCashBeforeRestock = runningBeforeRestock;
    }

    totalRestockOut += projectedRestockOut;
    totalOutflow += dayOutflow;
    runningCash = endingCash;

    dailySeries.push({
      date,
      label: jakartaDateLabel(date),
      startingCash: dayStartCash,
      projectedCashIn,
      projectedRestockOut,
      projectedExpenseOut,
      projectedPayableOut,
      netFlow,
      endingCash,
      events,
    });
  }

  const avgDailyOutflow = totalOutflow / horizonDays;
  const hasActivity = activeDays > 0 || totalOutflow > 0;
  const safetyBuffer = hasActivity
    ? Math.max(500_000, Math.round(avgDailyOutflow * 3))
    : 0;

  const minProjectedCash =
    dailySeries.length > 0
      ? Math.min(...dailySeries.map((d) => d.endingCash))
      : startingCash;
  const endingCash =
    dailySeries.length > 0
      ? dailySeries[dailySeries.length - 1].endingCash
      : startingCash;

  const crunchDay = dailySeries.find((d) => d.endingCash < safetyBuffer) ?? null;
  const hasRisk = minProjectedCash < safetyBuffer;
  const isCritical = minProjectedCash < 0;
  const shortfallAmount = hasRisk ? safetyBuffer - minProjectedCash : 0;

  const safeRestockBudget = Math.max(
    0,
    Math.min(minCashBeforeRestock, runningBeforeRestock) - safetyBuffer,
  );
  const safePriveLimit = Math.max(0, minProjectedCash - safetyBuffer);

  const options: CashflowConsultantOption[] = [];

  if (totalRestockOut > 0) {
    const tempoImpact = largestSingleRestock > 0 ? largestSingleRestock : Math.round(totalRestockOut * 0.4);
    options.push({
      id: "opt-stagger-restock",
      title: largestRestockName
        ? `Opsi 1: Ajukan tempo 7 hari untuk restock ${largestRestockName}`
        : "Opsi 1: Pecah jadwal belanja stok mingguan agar kas tidak menumpuk di satu hari",
      impactRp: tempoImpact,
      tradeoff:
        "Menunda keluarnya kas saat ini sehingga buffer tetap aman, namun menambah Utang Supplier yang wajib disisihkan dari omzet akhir pekan.",
      actionLabel: "Simulasikan Belanja Tempo",
    });
  }

  options.push({
    id: "opt-prive-cap",
    title:
      safePriveLimit > 0
        ? `Opsi ${options.length + 1}: Batasi penarikan Prive maksimal ${rupiah(safePriveLimit)}`
        : `Opsi ${options.length + 1}: Tunda penarikan Prive selama ${horizonDays} hari ke depan`,
    impactRp: hasRisk ? shortfallAmount : safePriveLimit,
    tradeoff:
      safePriveLimit > 0
        ? `Menjaga cadangan kas minimal 3 hari operasional (${rupiah(safetyBuffer)}) tetap utuh menghadapi tanggal jatuh tempo.`
        : "Menghindari defisit kas sebelum arus masuk penjualan menutup tagihan rutin.",
    actionLabel: "Atur Batas Prive",
  });

  const economics = historicalMenuEconomics(
    snapshot.sales,
    snapshot.menus,
    snapshot.settings.minMargin,
  );
  const weakMenu = economics
    .filter((row) => row.menu.status !== "Nonaktif" && row.unitsSold > 0)
    .sort((a, b) => a.margin - b.margin)[0];

  if (weakMenu) {
    const avgDailyUnits = Math.max(1, Math.round(weakMenu.unitsSold / 30));
    const suggestedLift = 2000;
    const projectedGain = avgDailyUnits * suggestedLift * horizonDays;
    options.push({
      id: "opt-menu-margin",
      title: `Opsi ${options.length + 1}: Evaluasi harga atau paket bundling ${weakMenu.menu.name}`,
      impactRp: projectedGain,
      tradeoff: `Margin ${weakMenu.menu.name} saat ini ${weakMenu.margin.toFixed(1)}%. Kenaikan Rp 2.000/porsi berpotensi menambah kas, namun perlu paket promo agar volume terjaga.`,
      actionLabel: "Buka Smart Pricing",
    });
  }

  return {
    horizonDays,
    asOfDate: anchorDate,
    startingCash,
    endingCash,
    minProjectedCash,
    safetyBuffer,
    cashCrunchWarning: {
      hasRisk,
      isCritical,
      firstCrunchDate: crunchDay ? crunchDay.date : null,
      shortfallAmount,
    },
    safeRestockBudget,
    safePriveLimit,
    usedExpenseFallback,
    dailySeries,
    options,
  };
}
