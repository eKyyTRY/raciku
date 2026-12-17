import {
  DEMO_ANCHOR_DATE,
  DEMO_OPENING_CAPITAL,
  DEMO_SALES_PLAN,
  demoBaseExpenses,
  demoBasePurchases,
  demoIngredients,
  demoMenus,
  demoOwnerTransactions,
  demoRecipes,
  demoRecurringExpenses,
  demoSettings,
  mulberry32,
} from "@/lib/data";
import { buildDemoStoreSessions } from "@/lib/store-sessions";
import type { WorkspaceSeed } from "@/lib/onboarding";
import { addJakartaDays, jakartaWeekday } from "@/lib/utils";
import type {
  Expense,
  Ingredient,
  JournalEntry,
  MenuItem,
  OwnerTransaction,
  PaymentMethod,
  PurchaseRecord,
  SaleRecord,
  SalesChannel,
  StockMovement,
  StoreSnapshot,
  VerificationItem,
} from "@/types/racik";
import {
  assertJournalBalanced,
  COA,
  journalForExpense,
  journalForOpeningCapital,
  journalForOwnerTx,
  journalForPurchase,
  journalForSale,
} from "./accounting";
import {
  calculateRecipeHpp,
  calculateRecipeYieldUsage,
  deductStockForSale,
  recordPurchaseWithReconciliation,
} from "./inventory";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function pickWeighted<T>(
  items: Array<{ weight: number } & T>,
  rng: () => number,
): T {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let target = rng() * total;
  for (const item of items) {
    target -= item.weight;
    if (target <= 0) return item;
  }
  return items[items.length - 1];
}

interface PlannedSale {
  id: string;
  occurredAt: string;
  dayIndex: number;
  channel: SalesChannel;
  paymentMethod: PaymentMethod;
  mdrPct: number;
  discount: number;
  items: Array<{ menuId: string; qty: number }>;
}

interface PlannedPurchase {
  id: string;
  ingredientId: string;
  qtyPurchase: number;
  totalCost: number;
  paymentType: "tunai" | "bank" | "tempo";
  supplierName: string;
  dueDate?: string;
  occurredAt: string;
  note: string;
}

type TimelineEvent =
  | { kind: "owner_tx"; occurredAt: string; order: number; data: OwnerTransaction }
  | { kind: "purchase"; occurredAt: string; order: number; data: PlannedPurchase }
  | { kind: "expense"; occurredAt: string; order: number; data: Expense }
  | { kind: "sale"; occurredAt: string; order: number; data: PlannedSale };

function generateDemoSalesPlan(): PlannedSale[] {
  const rng = mulberry32(DEMO_SALES_PLAN.seed);
  const startDate = addJakartaDays(
    DEMO_ANCHOR_DATE,
    -(DEMO_SALES_PLAN.days - 1),
  );
  const menuMap = new Map(demoMenus.map((m) => [m.id, m]));
  const planned: PlannedSale[] = [];

  for (let dayIdx = 0; dayIdx < DEMO_SALES_PLAN.days; dayIdx++) {
    const dateKey = addJakartaDays(startDate, dayIdx);
    const weekday = jakartaWeekday(dateKey);
    const [minTx, maxTx] = DEMO_SALES_PLAN.weekdayTxRange[weekday] ?? [24, 30];
    const txCount = minTx + Math.floor(rng() * (maxTx - minTx + 1));

    for (let t = 0; t < txCount; t++) {
      const hour = pickWeighted(DEMO_SALES_PLAN.hourWeights, rng).hour;
      const minute = Math.floor(rng() * 60);
      const second = Math.floor(rng() * 60);
      const occurredAt = `${dateKey}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}+07:00`;

      const channel = pickWeighted(DEMO_SALES_PLAN.channelWeights, rng).channel;
      const paymentMethod = pickWeighted(
        DEMO_SALES_PLAN.paymentWeights,
        rng,
      ).method;
      const mdrPct =
        channel === "Ojol"
          ? (demoSettings.defaultChannelMdr.Ojol ?? 20)
          : (demoSettings.defaultChannelMdr[paymentMethod] ?? 0);

      const primaryMenuId = pickWeighted(
        DEMO_SALES_PLAN.menuWeights,
        rng,
      ).menuId;
      const primaryQty = rng() < 0.22 ? 2 : 1;
      const items: Array<{ menuId: string; qty: number }> = [
        { menuId: primaryMenuId, qty: primaryQty },
      ];

      let paired = false;
      for (const [firstId, secondId, prob] of DEMO_SALES_PLAN.coOccurrencePairs) {
        if (primaryMenuId === firstId && rng() < prob) {
          items.push({ menuId: secondId, qty: 1 });
          paired = true;
          break;
        }
      }

      if (!paired && rng() < 0.24) {
        const extraId = pickWeighted(DEMO_SALES_PLAN.menuWeights, rng).menuId;
        if (extraId !== primaryMenuId) {
          items.push({ menuId: extraId, qty: 1 });
        }
      }

      const subtotal = items.reduce(
        (sum, item) => sum + (menuMap.get(item.menuId)?.price ?? 0) * item.qty,
        0,
      );
      const discount = subtotal >= 40_000 && rng() < 0.08 ? 2_000 : 0;

      planned.push({
        id: "",
        occurredAt,
        dayIndex: dayIdx,
        channel,
        paymentMethod,
        mdrPct,
        discount,
        items,
      });
    }
  }

  planned.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  return planned.map((sale, idx) => ({
    ...sale,
    id: `s-${String(idx + 1).padStart(4, "0")}`,
  }));
}

export function buildDemoSnapshot(): StoreSnapshot {
  const plannedSales = generateDemoSalesPlan();
  const totalUsage = new Map<string, number>();
  const firstHalfUsage = new Map<string, number>();

  for (const sale of plannedSales) {
    for (const item of sale.items) {
      const recipe = demoRecipes[item.menuId];
      if (!recipe) continue;
      for (const line of recipe.lines) {
        const qty =
          calculateRecipeYieldUsage(line.qty, recipe.yieldPct) * item.qty;
        totalUsage.set(
          line.ingredientId,
          (totalUsage.get(line.ingredientId) ?? 0) + qty,
        );
        if (sale.dayIndex < 15) {
          firstHalfUsage.set(
            line.ingredientId,
            (firstHalfUsage.get(line.ingredientId) ?? 0) + qty,
          );
        }
      }
    }
  }

  const basePurchaseQty = new Map<string, number>();
  for (const pur of demoBasePurchases) {
    const ing = demoIngredients.find((i) => i.id === pur.ingredientId);
    if (!ing) continue;
    basePurchaseQty.set(
      pur.ingredientId,
      (basePurchaseQty.get(pur.ingredientId) ?? 0) +
        pur.qtyPurchase * ing.conversionFactor,
    );
  }

  const startDate = addJakartaDays(
    DEMO_ANCHOR_DATE,
    -(DEMO_SALES_PLAN.days - 1),
  );
  const openingPurchaseDate = `${startDate}T07:45:00+07:00`;
  const midRestockDate = `${addJakartaDays(startDate, 14)}T08:30:00+07:00`;

  const plannedPurchases: PlannedPurchase[] = [...demoBasePurchases];

  for (const ing of demoIngredients) {
    const usedTotal = totalUsage.get(ing.id) ?? 0;
    const usedFirst = firstHalfUsage.get(ing.id) ?? 0;
    const baseAdded = basePurchaseQty.get(ing.id) ?? 0;
    const targetEnd = ing.currentStock;

    const initialPacks = Math.max(
      1,
      Math.ceil((usedFirst + ing.minStock) / ing.conversionFactor),
    );
    const initialQty = initialPacks * ing.conversionFactor;

    plannedPurchases.push({
      id: `pur-init-${ing.id}`,
      ingredientId: ing.id,
      qtyPurchase: initialPacks,
      totalCost: initialPacks * ing.purchasePrice,
      paymentType: "tunai",
      supplierName: "Supplier Awal Kedai",
      occurredAt: openingPurchaseDate,
      note: `Stok awal ${ing.name} (${initialPacks} ${ing.purchaseUnit})`,
    });

    const remainingNeededQty =
      usedTotal + targetEnd - baseAdded - initialQty;
    if (remainingNeededQty > 0) {
      // Keep Susu UHT near target 4.000 ml (Kritis) while keeping other SKUs comfortably positive.
      const midPacks =
        ing.id === "i-susu"
          ? Math.max(1, Math.floor(remainingNeededQty / ing.conversionFactor))
          : Math.max(1, Math.ceil(remainingNeededQty / ing.conversionFactor));

      plannedPurchases.push({
        id: `pur-mid-${ing.id}`,
        ingredientId: ing.id,
        qtyPurchase: midPacks,
        totalCost: midPacks * ing.purchasePrice,
        paymentType: "tunai",
        supplierName: "Supplier Rutin Bandung",
        occurredAt: midRestockDate,
        note: `Restock pertengahan bulan ${ing.name}`,
      });
    }
  }

  const timeline: TimelineEvent[] = [
    ...demoOwnerTransactions.map((tx, idx) => ({
      kind: "owner_tx" as const,
      occurredAt: tx.occurredAt,
      order: 10 + idx,
      data: tx,
    })),
    ...plannedPurchases.map((pur, idx) => ({
      kind: "purchase" as const,
      occurredAt: pur.occurredAt,
      order: 20 + idx,
      data: pur,
    })),
    ...demoBaseExpenses.map((exp, idx) => ({
      kind: "expense" as const,
      occurredAt: exp.occurredAt,
      order: 30 + idx,
      data: exp,
    })),
    ...plannedSales.map((sale, idx) => ({
      kind: "sale" as const,
      occurredAt: sale.occurredAt,
      order: 40 + idx,
      data: sale,
    })),
  ];

  timeline.sort((a, b) => {
    const cmp = a.occurredAt.localeCompare(b.occurredAt);
    return cmp !== 0 ? cmp : a.order - b.order;
  });

  let workingIngredients: Ingredient[] = demoIngredients.map((ing) => ({
    ...ing,
    currentStock: 0,
    avgUnitCost: 0,
    lastValidAvgCost: ing.lastValidAvgCost,
    inventoryValue: 0,
    needsVerification: false,
  }));

  const sales: SaleRecord[] = [];
  const purchases: PurchaseRecord[] = [];
  const expenses: Expense[] = [];
  const ownerTransactions: OwnerTransaction[] = [];
  const movements: StockMovement[] = [];
  const journals: JournalEntry[] = [];
  let verifications: VerificationItem[] = [];

  for (const event of timeline) {
    if (event.kind === "owner_tx") {
      ownerTransactions.push(event.data);
      journals.push(journalForOwnerTx(event.data));
    } else if (event.kind === "purchase") {
      const idx = workingIngredients.findIndex(
        (i) => i.id === event.data.ingredientId,
      );
      if (idx === -1) continue;
      const result = recordPurchaseWithReconciliation({
        ingredient: workingIngredients[idx],
        qtyPurchase: event.data.qtyPurchase,
        totalCost: event.data.totalCost,
        paymentType: event.data.paymentType,
        supplierName: event.data.supplierName,
        dueDate: event.data.dueDate,
        occurredAt: event.data.occurredAt,
        purchaseId: event.data.id,
        verifications,
        note: event.data.note,
      });
      workingIngredients[idx] = result.ingredient;
      verifications = result.verifications;
      purchases.push(result.purchase);
      movements.push(result.movement);
      journals.push(
        journalForPurchase(
          result.purchase,
          result.persediaanDebit,
          result.priceVariance,
        ),
      );
    } else if (event.kind === "expense") {
      expenses.push(event.data);
      journals.push(journalForExpense(event.data));
    } else {
      const deduction = deductStockForSale({
        items: event.data.items,
        menus: demoMenus,
        recipes: demoRecipes,
        ingredients: workingIngredients,
        saleId: event.data.id,
        occurredAt: event.data.occurredAt,
      });
      workingIngredients = deduction.ingredients;
      movements.push(...deduction.newMovements);
      verifications.push(...deduction.newVerifications);

      const subtotal = deduction.itemSpecs.reduce(
        (sum, item) => sum + item.unitPrice * item.qty,
        0,
      );
      const discount = Math.min(subtotal, event.data.discount);
      const total = subtotal - discount;
      const mdrAmount = Math.round((total * event.data.mdrPct) / 100);
      const netCashIn = total - mdrAmount;

      const saleRecord: SaleRecord = {
        id: event.data.id,
        occurredAt: event.data.occurredAt,
        items: deduction.itemSpecs,
        subtotal,
        discount,
        total,
        channel: event.data.channel,
        paymentMethod: event.data.paymentMethod,
        mdrPct: event.data.mdrPct,
        mdrAmount,
        netCashIn,
        status: "completed",
        negativeStockTriggered: deduction.negativeStockTriggered,
        idempotencyKey: `demo-${event.data.id}`,
      };

      sales.push(saleRecord);
      journals.push(journalForSale(saleRecord, deduction.cogsTotal));
    }
  }

  // Ensure initial opening capital fallback if demoOwnerTransactions ever lacked it.
  if (ownerTransactions.length === 0) {
    journals.unshift(
      journalForOpeningCapital(
        DEMO_OPENING_CAPITAL,
        `${startDate}T07:00:00+07:00`,
        "otx-opening",
      ),
    );
  }

  const soldByMenu = new Map<string, number>();
  for (const sale of sales) {
    if (sale.status === "voided" || sale.voidedAt) continue;
    for (const item of sale.items) {
      soldByMenu.set(item.menuId, (soldByMenu.get(item.menuId) ?? 0) + item.qty);
    }
  }

  const menus: MenuItem[] = demoMenus.map((menu) => {
    const hppInfo = calculateRecipeHpp(demoRecipes[menu.id], workingIngredients);
    return {
      ...menu,
      hpp: hppInfo.valid ? hppInfo.hppRounded : menu.hpp,
      hppRaw: hppInfo.valid ? hppInfo.hppRaw : menu.hppRaw,
      hppCalculatedAt: `${DEMO_ANCHOR_DATE}T22:00:00+07:00`,
      sold: soldByMenu.get(menu.id) ?? 0,
    };
  });

  const { sessions: demoStoreSessions, salesWithSessions } =
    buildDemoStoreSessions(sales, workingIngredients, movements, DEMO_ANCHOR_DATE);

  return {
    menus,
    ingredients: workingIngredients,
    recipes: { ...demoRecipes },
    sales: salesWithSessions,
    purchases,
    expenses,
    recurringExpenses: [...demoRecurringExpenses],
    ownerTransactions,
    movements,
    journals,
    verifications,
    storeSessions: demoStoreSessions,
    settings: { ...demoSettings },
    businessContext: {
      story:
        "Kedai kopi di Bandung buka 08.00–22.00 dengan 3 karyawan melayani dine in, take away, dan ojol.",
      presetKey: "kopi",
      detectedCategory: demoSettings.category,
      city: demoSettings.city,
      scale: demoSettings.scale,
      employees: demoSettings.employees,
      openHours: demoSettings.openHours,
      closeHours: demoSettings.closeHours,
      salesModel: [...demoSettings.salesModel],
      suggestedYieldPct: 100,
      suggestedWastePct: demoSettings.wastePct,
      updatedAt: `${DEMO_ANCHOR_DATE}T08:00:00+07:00`,
    },
    offlineQueue: [],
    lastSyncedAt: null,
    demo: true,
  };
}

export function buildSnapshotFromOnboarding(
  seed: WorkspaceSeed,
): StoreSnapshot {
  const nowIso =
    seed.ownerTransactions[0]?.occurredAt ?? new Date().toISOString();
  const ownerTransactions =
    seed.ownerTransactions.length > 0
      ? [...seed.ownerTransactions]
      : seed.openingCapital > 0
        ? [
            {
              id: "otx-opening-seed",
              type: "setor_modal" as const,
              amount: seed.openingCapital,
              occurredAt: nowIso,
              note: `Modal awal usaha ${seed.settings.name || "Usaha Saya"}`,
            },
          ]
        : [];

  const journals: JournalEntry[] = ownerTransactions.map((tx) =>
    journalForOwnerTx(tx),
  );
  const movements: StockMovement[] = [];

  let totalInventoryValue = 0;
  for (const ing of seed.ingredients) {
    if (ing.currentStock > 0 && ing.inventoryValue > 0) {
      totalInventoryValue += ing.inventoryValue;
      movements.push({
        id: `mov-seed-${ing.id}`,
        ingredientId: ing.id,
        type: "masuk",
        qty: ing.currentStock,
        unitCost: ing.avgUnitCost,
        totalValue: ing.inventoryValue,
        balanceAfter: ing.currentStock,
        avgCostAfter: ing.avgUnitCost,
        referenceType: "seed",
        referenceId: "seed-opening-stock",
        occurredAt: nowIso,
        note: `Stok awal onboarding ${ing.name}`,
      });
    }
  }

  if (totalInventoryValue > 0) {
    journals.push(
      assertJournalBalanced({
        id: "jrn-seed-opening-stock",
        occurredAt: nowIso,
        sourceType: "purchase",
        sourceId: "seed-opening-stock",
        summary: "Nilai stok bahan baku awal dari modal usaha",
        lines: [
          {
            accountCode: "1300",
            accountName: COA["1300"].name,
            debit: totalInventoryValue,
            credit: 0,
          },
          {
            accountCode: "1100",
            accountName: COA["1100"].name,
            debit: 0,
            credit: totalInventoryValue,
          },
        ],
      }),
    );
  }

  const menus: MenuItem[] = seed.menus.map((menu) => {
    const hppInfo = calculateRecipeHpp(seed.recipes[menu.id], seed.ingredients);
    return {
      ...menu,
      hpp: hppInfo.valid ? hppInfo.hppRounded : menu.hpp,
      hppRaw: hppInfo.valid ? hppInfo.hppRaw : menu.hppRaw,
    };
  });

  return {
    menus,
    ingredients: seed.ingredients.map((ing) => ({ ...ing })),
    recipes: { ...seed.recipes },
    sales: [],
    purchases: [],
    expenses: [],
    recurringExpenses: [],
    ownerTransactions,
    movements,
    journals,
    verifications: [],
    settings: { ...seed.settings },
    businessContext: seed.businessContext ?? null,
    offlineQueue: [],
    lastSyncedAt: null,
    demo: false,
  };
}
