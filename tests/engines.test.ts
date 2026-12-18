import * as nodeModule from "node:module";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type {
  BusinessSettings,
  Expense,
  Ingredient,
  JournalEntry,
  MenuItem,
  OwnerTransaction,
  PurchaseRecord,
  Recipe,
  SaleRecord,
  StockMovement,
  StoreSnapshot,
  VerificationItem,
} from "@/types/racik";

type ResolveHook = (
  specifier: string,
  context: { parentURL?: string },
  nextResolve: (specifier: string, context: { parentURL?: string }) => unknown,
) => unknown;

const registerHooks = (
  nodeModule as unknown as {
    registerHooks?: (hooks: { resolve: ResolveHook }) => void;
  }
).registerHooks;

if (registerHooks) {
  const rootDir = process.cwd();
  registerHooks({
    resolve(specifier, context, nextResolve) {
      let target = specifier;
      if (target.startsWith("@/")) {
        target = pathToFileURL(path.join(rootDir, "src", target.slice(2))).href;
      } else if (
        (target.startsWith("./") || target.startsWith("../")) &&
        context.parentURL?.startsWith("file:")
      ) {
        const parentDir = path.dirname(fileURLToPath(context.parentURL));
        target = pathToFileURL(path.resolve(parentDir, target)).href;
      }
      if (target.startsWith("file:") && !path.extname(fileURLToPath(target))) {
        const fsPath = fileURLToPath(target);
        if (existsSync(`${fsPath}.ts`)) {
          target = pathToFileURL(`${fsPath}.ts`).href;
        } else if (existsSync(path.join(fsPath, "index.ts"))) {
          target = pathToFileURL(path.join(fsPath, "index.ts")).href;
        }
      }
      return nextResolve(target, context);
    },
  });
}

const {
  assertJournalBalanced,
  buildDemoSnapshot,
  calculateRecipeHpp,
  calculateRecipeYieldUsage,
  deductStockForSale,
  effectiveUnitCost,
  forecastCashflow,
  generateFinancialStatements,
  historicalMenuEconomics,
  journalForExpense,
  journalForOpeningCapital,
  journalForOpname,
  journalForOwnerTx,
  journalForPayableSettlement,
  journalForPurchase,
  journalForSale,
  journalForVoid,
  journalForWaste,
  recordOpnameReconciliation,
  recordPurchaseWithReconciliation,
  recordWasteMovement,
  restoreStockForVoid,
  computeObservedDailyUsage,
  syncObservedDailyUsage,
} = await import("@/lib/engines/index");
const {
  defaultUsageUnitForPurchase,
  inferUnitConversion,
} = await import("@/lib/units");

function makeIngredient(overrides: Partial<Ingredient> = {}): Ingredient {
  return {
    id: "ing-milk",
    name: "Susu UHT",
    purchaseUnit: "liter",
    usageUnit: "ml",
    conversionFactor: 1000,
    purchasePrice: 20_000,
    currentStock: 0,
    minStock: 1000,
    dailyUsage: 0,
    leadTimeDays: 1,
    safetyStock: 500,
    avgUnitCost: 0,
    lastValidAvgCost: 20,
    inventoryValue: 0,
    needsVerification: false,
    emoji: "🥛",
    tint: "#FFF7ED",
    ...overrides,
  };
}

function makeMenu(overrides: Partial<MenuItem> = {}): MenuItem {
  return {
    id: "menu-latte",
    name: "Kopi Susu",
    category: "Kopi",
    hpp: 5_000,
    price: 20_000,
    sold: 0,
    status: "Aktif",
    emoji: "☕",
    tint: "#FFF7ED",
    ...overrides,
  };
}

function makeRecipe(
  menuId: string,
  lines: Recipe["lines"],
  yieldPct = 100,
  wastePct = 0,
): Recipe {
  return { menuId, yieldPct, wastePct, lines };
}

function makeSettings(overrides: Partial<BusinessSettings> = {}): BusinessSettings {
  return {
    name: "Kedai Uji",
    owner: "Pemilik",
    category: "Kedai Kopi",
    city: "Bandung",
    scale: "Mikro",
    employees: 2,
    openHours: "08:00",
    closeHours: "22:00",
    salesModel: ["Dine in", "Take away", "Ojol"],
    targetMargin: 60,
    wastePct: 3,
    priceRounding: 500,
    minMargin: 40,
    defaultChannelMdr: { "Dine in": 0, "Take away": 0, Ojol: 20, QRIS: 0.7 },
    role: "owner",
    notifStock: true,
    notifDaily: true,
    notifAi: true,
    ...overrides,
  };
}

function makeEmptySnapshot(
  overrides: Partial<StoreSnapshot> = {},
): StoreSnapshot {
  return {
    menus: [],
    ingredients: [],
    recipes: {},
    sales: [],
    purchases: [],
    expenses: [],
    recurringExpenses: [],
    ownerTransactions: [],
    movements: [],
    journals: [],
    verifications: [],
    settings: makeSettings(),
    offlineQueue: [],
    lastSyncedAt: null,
    demo: false,
    ...overrides,
  };
}

function sumJournalLines(entry: JournalEntry): { debit: number; credit: number } {
  return entry.lines.reduce(
    (acc, l) => ({ debit: acc.debit + l.debit, credit: acc.credit + l.credit }),
    { debit: 0, credit: 0 },
  );
}

describe("1. Moving Weighted Average purchase valuation", () => {
  it("computes (oldQty*oldAvg + newQty*newPrice) / totalQty and maintains exact inventoryValue", () => {
    const baseIng = makeIngredient({
      currentStock: 0,
      avgUnitCost: 0,
      lastValidAvgCost: 18,
      inventoryValue: 0,
    });

    // Purchase 1: 2 liter (2000 ml) @ Rp 18.000/liter => Rp 36.000 total (18/ml)
    const p1 = recordPurchaseWithReconciliation({
      ingredient: baseIng,
      qtyPurchase: 2,
      totalCost: 36_000,
      paymentType: "tunai",
      supplierName: "Supplier A",
      occurredAt: "2026-11-01T08:00:00+07:00",
      purchaseId: "pur-1",
      verifications: [],
    });

    assert.equal(p1.ingredient.currentStock, 2000);
    assert.equal(p1.ingredient.inventoryValue, 36_000);
    assert.equal(p1.ingredient.avgUnitCost, 18);
    assert.equal(p1.ingredient.lastValidAvgCost, 18);
    assert.equal(p1.persediaanDebit, 36_000);
    assert.equal(p1.priceVariance, 0);
    assert.equal(p1.movement.type, "masuk");
    assert.equal(effectiveUnitCost(p1.ingredient), 18);

    // Purchase 2: 3 liter (3000 ml) @ Rp 23.000/liter => Rp 69.000 total (23/ml)
    // MWA = (2000*18 + 3000*23) / 5000 = 105000 / 5000 = 21
    const p2 = recordPurchaseWithReconciliation({
      ingredient: p1.ingredient,
      qtyPurchase: 3,
      totalCost: 69_000,
      paymentType: "tunai",
      supplierName: "Supplier B",
      occurredAt: "2026-11-02T08:00:00+07:00",
      purchaseId: "pur-2",
      verifications: p1.verifications,
    });

    assert.equal(p2.ingredient.currentStock, 5000);
    assert.equal(p2.ingredient.inventoryValue, 105_000);
    assert.equal(p2.ingredient.avgUnitCost, 21);
    assert.equal(p2.ingredient.lastValidAvgCost, 21);
    assert.equal(p2.persediaanDebit, 69_000);
    assert.equal(p2.priceVariance, 0);

    // Purchase 3: 1 liter (1000 ml) @ Rp 25.000 => (105000 + 25000) / 6000 = 21.6667
    const p3 = recordPurchaseWithReconciliation({
      ingredient: p2.ingredient,
      qtyPurchase: 1,
      totalCost: 25_000,
      paymentType: "tempo",
      supplierName: "Supplier C",
      dueDate: "2026-11-09",
      occurredAt: "2026-11-03T08:00:00+07:00",
      purchaseId: "pur-3",
      verifications: p2.verifications,
    });

    assert.equal(p3.ingredient.currentStock, 6000);
    assert.equal(p3.ingredient.inventoryValue, 130_000);
    assert.equal(p3.ingredient.avgUnitCost, 21.6667);
    assert.equal(p3.purchase.status, "belum_lunas");
    assert.equal(p3.purchase.paidAmount, 0);
  });
});

describe("2. Recipe yield stock deduction & HPP calculation", () => {
  it("deducts qty_usage / (yield_pct / 100) and settles inventoryValue cleanly at zero", () => {
    assert.equal(calculateRecipeYieldUsage(160, 80), 200);
    assert.throws(() => calculateRecipeYieldUsage(100, 0));
    assert.throws(() => calculateRecipeYieldUsage(-10, 100));

    const ing = makeIngredient({
      id: "ing-coffee",
      name: "Kopi",
      currentStock: 400,
      avgUnitCost: 50,
      lastValidAvgCost: 50,
      inventoryValue: 20_000,
    });
    const menu = makeMenu({ id: "m-1", name: "Americano", price: 18_000 });
    const recipe = makeRecipe(
      menu.id,
      [{ ingredientId: ing.id, name: ing.name, qty: 160, unit: "ml", unitCost: 50, cost: 8000 }],
      80,
      10,
    );

    // HPP planning breakdown includes wastePct (10%), while actual stock deduction uses base yield (200 ml)
    const hpp = calculateRecipeHpp(recipe, [ing]);
    assert.equal(hpp.valid, true);
    assert.equal(hpp.baseCost, 10_000); // 200 * 50
    assert.equal(hpp.wasteCost, 1_000);
    assert.equal(hpp.hppRounded, 11_000);
    assert.equal(hpp.actualStockCostPerPortion, 10_000);

    const res = deductStockForSale({
      items: [{ menuId: menu.id, qty: 2 }],
      menus: [menu],
      recipes: { [menu.id]: recipe },
      ingredients: [ing],
      saleId: "s-yield-1",
      occurredAt: "2026-11-05T10:00:00+07:00",
    });

    assert.equal(res.negativeStockTriggered, false);
    assert.equal(res.cogsTotal, 20_000); // 2 * 200 * 50 (no wastePct deducted from stock/GL)
    assert.equal(res.ingredients[0].currentStock, 0);
    assert.equal(res.ingredients[0].inventoryValue, 0);
    assert.equal(res.ingredients[0].avgUnitCost, 0);
    assert.equal(res.ingredients[0].lastValidAvgCost, 50);
    assert.equal(res.newMovements.length, 1);
    assert.equal(res.newMovements[0].qty, -400);
    assert.equal(res.newMovements[0].totalValue, -20_000);
  });

  it("blocks Nonaktif menu or invalid yield <= 0", () => {
    const ing = makeIngredient({ currentStock: 1000, avgUnitCost: 20, inventoryValue: 20_000 });
    const inactiveMenu = makeMenu({ id: "m-off", status: "Nonaktif" });
    const recipe = makeRecipe("m-off", [
      { ingredientId: ing.id, name: ing.name, qty: 100, unit: "ml", unitCost: 20, cost: 2000 },
    ]);

    assert.throws(() =>
      deductStockForSale({
        items: [{ menuId: "m-off", qty: 1 }],
        menus: [inactiveMenu],
        recipes: { "m-off": recipe },
        ingredients: [ing],
        saleId: "s-bad-1",
        occurredAt: "2026-11-05T10:00:00+07:00",
      }),
    );

    const activeMenu = makeMenu({ id: "m-bad-yield", status: "Aktif" });
    const badRecipe = makeRecipe("m-bad-yield", recipe.lines, 0, 0);
    assert.equal(calculateRecipeHpp(badRecipe, [ing]).valid, false);
    assert.throws(() =>
      deductStockForSale({
        items: [{ menuId: "m-bad-yield", qty: 1 }],
        menus: [activeMenu],
        recipes: { "m-bad-yield": badRecipe },
        ingredients: [ing],
        saleId: "s-bad-2",
        occurredAt: "2026-11-05T10:00:00+07:00",
      }),
    );
  });
});

describe("3. Non-blocking negative-stock POS checkout", () => {
  it("allows checkout below 0 using lastValidAvgCost, flags needsVerification, and queues VerificationItem", () => {
    const ing = makeIngredient({
      id: "ing-milk",
      currentStock: 100,
      avgUnitCost: 20,
      lastValidAvgCost: 20,
      inventoryValue: 2_000,
    });
    const menu = makeMenu({ id: "m-latte", price: 22_000 });
    const recipe = makeRecipe(menu.id, [
      { ingredientId: ing.id, name: ing.name, qty: 150, unit: "ml", unitCost: 20, cost: 3_000 },
    ]);

    const s1 = deductStockForSale({
      items: [{ menuId: menu.id, qty: 2 }],
      menus: [menu],
      recipes: { [menu.id]: recipe },
      ingredients: [ing],
      saleId: "s-neg-1",
      occurredAt: "2026-11-06T11:00:00+07:00",
    });

    assert.equal(s1.negativeStockTriggered, true);
    assert.equal(s1.cogsTotal, 6_000); // 300 ml * 20
    assert.equal(s1.ingredients[0].currentStock, -200);
    assert.equal(s1.ingredients[0].inventoryValue, -4_000);
    assert.equal(s1.ingredients[0].avgUnitCost, 0);
    assert.equal(s1.ingredients[0].lastValidAvgCost, 20);
    assert.equal(s1.ingredients[0].needsVerification, true);
    assert.equal(s1.newMovements[0].type, "pakai");
    assert.equal(s1.newMovements[0].qty, -300);
    assert.equal(s1.newMovements[0].totalValue, -6_000);
    assert.equal(s1.newVerifications.length, 1);
    assert.equal(s1.newVerifications[0].shortageQty, 200);
    assert.equal(s1.newVerifications[0].estimatedUnitCost, 20);
    assert.equal(s1.newVerifications[0].resolvedAt, undefined);

    // Second sale while already negative uses lastValidAvgCost (20)
    const s2 = deductStockForSale({
      items: [{ menuId: menu.id, qty: 1 }],
      menus: [menu],
      recipes: { [menu.id]: recipe },
      ingredients: s1.ingredients,
      saleId: "s-neg-2",
      occurredAt: "2026-11-06T12:00:00+07:00",
    });

    assert.equal(s2.negativeStockTriggered, true);
    assert.equal(s2.cogsTotal, 3_000); // 150 * 20
    assert.equal(s2.ingredients[0].currentStock, -350);
    assert.equal(s2.ingredients[0].inventoryValue, -7_000);
    assert.equal(s2.newVerifications[0].shortageQty, 150);
  });
});

describe("4. Delayed purchase invoice reconciliation", () => {
  function negativeMilkFixture(): {
    ing: Ingredient;
    verifications: VerificationItem[];
  } {
    return {
      ing: makeIngredient({
        id: "ing-milk",
        currentStock: -200,
        avgUnitCost: 0,
        lastValidAvgCost: 20,
        inventoryValue: -4_000,
        needsVerification: true,
      }),
      verifications: [
        {
          id: "ver-1",
          ingredientId: "ing-milk",
          ingredientName: "Susu UHT",
          saleId: "s-1",
          shortageQty: 200,
          estimatedUnitCost: 20,
          occurredAt: "2026-11-06T11:00:00+07:00",
        },
      ],
    };
  }

  it("reconciles higher purchase price with unfavorable 5110 variance and clean new avgUnitCost", () => {
    const { ing, verifications } = negativeMilkFixture();
    const res = recordPurchaseWithReconciliation({
      ingredient: ing,
      qtyPurchase: 1, // 1000 ml
      totalCost: 25_000, // Rp 25/ml (> 20/ml)
      paymentType: "tunai",
      supplierName: "PT Segar",
      occurredAt: "2026-11-07T09:00:00+07:00",
      purchaseId: "pur-hi",
      verifications,
    });

    assert.equal(res.ingredient.currentStock, 800);
    assert.equal(res.ingredient.inventoryValue, 20_000); // 800 * 25
    assert.equal(res.ingredient.avgUnitCost, 25);
    assert.equal(res.ingredient.lastValidAvgCost, 25);
    assert.equal(res.ingredient.needsVerification, false);
    assert.equal(res.persediaanDebit, 24_000); // 20000 - (-4000)
    assert.equal(res.priceVariance, 1_000); // 200 * (25 - 20)
    assert.equal(res.persediaanDebit + res.priceVariance, 25_000);
    assert.equal(res.movement.type, "reconcile");
    assert.equal(res.verifications[0].resolvedBy, "purchase");
    assert.ok(res.verifications[0].resolvedAt);

    const jrn = journalForPurchase(res.purchase, res.persediaanDebit, res.priceVariance);
    assertJournalBalanced(jrn);
    const debit5110 = jrn.lines.find((l: { accountCode: string }) => l.accountCode === "5110")?.debit ?? 0;
    assert.equal(debit5110, 1_000);
  });

  it("reconciles lower purchase price with favorable (credit) 5110 variance", () => {
    const { ing, verifications } = negativeMilkFixture();
    const res = recordPurchaseWithReconciliation({
      ingredient: ing,
      qtyPurchase: 1, // 1000 ml
      totalCost: 15_000, // Rp 15/ml (< 20/ml)
      paymentType: "tempo",
      supplierName: "PT Hemat",
      dueDate: "2026-11-14",
      occurredAt: "2026-11-07T09:00:00+07:00",
      purchaseId: "pur-lo",
      verifications,
    });

    assert.equal(res.ingredient.currentStock, 800);
    assert.equal(res.ingredient.inventoryValue, 12_000); // 800 * 15
    assert.equal(res.ingredient.avgUnitCost, 15);
    assert.equal(res.persediaanDebit, 16_000); // 12000 - (-4000)
    assert.equal(res.priceVariance, -1_000);
    assert.equal(res.persediaanDebit + res.priceVariance, 15_000);
    assert.equal(res.verifications[0].resolvedBy, "purchase");

    const jrn = journalForPurchase(res.purchase, res.persediaanDebit, res.priceVariance);
    assertJournalBalanced(jrn);
    const credit5110 = jrn.lines.find((l: { accountCode: string }) => l.accountCode === "5110")?.credit ?? 0;
    assert.equal(credit5110, 1_000);
  });

  it("handles exact zero-clearing restock and resolves VerificationItems", () => {
    const { ing, verifications } = negativeMilkFixture();
    const res = recordPurchaseWithReconciliation({
      ingredient: ing,
      qtyPurchase: 0.2, // 200 ml
      totalCost: 4_800, // Rp 24/ml
      paymentType: "tunai",
      supplierName: "PT Pas",
      occurredAt: "2026-11-07T09:00:00+07:00",
      purchaseId: "pur-zero",
      verifications,
    });

    assert.equal(res.ingredient.currentStock, 0);
    assert.equal(res.ingredient.inventoryValue, 0);
    assert.equal(res.ingredient.avgUnitCost, 0);
    assert.equal(res.ingredient.lastValidAvgCost, 24);
    assert.equal(res.ingredient.needsVerification, false);
    assert.equal(res.persediaanDebit, 4_000);
    assert.equal(res.priceVariance, 800);
    assert.equal(res.persediaanDebit + res.priceVariance, 4_800);
    assert.equal(res.verifications[0].resolvedBy, "purchase");
  });

  it("handles partial restock remaining negative and keeps needsVerification true", () => {
    const { ing, verifications } = negativeMilkFixture();
    const res = recordPurchaseWithReconciliation({
      ingredient: ing,
      qtyPurchase: 0.1, // 100 ml
      totalCost: 2_500, // Rp 25/ml
      paymentType: "tunai",
      supplierName: "PT Parsial",
      occurredAt: "2026-11-07T09:00:00+07:00",
      purchaseId: "pur-part",
      verifications,
    });

    assert.equal(res.ingredient.currentStock, -100);
    assert.equal(res.ingredient.inventoryValue, -2_000); // -4000 + 100*20
    assert.equal(res.ingredient.avgUnitCost, 0);
    assert.equal(res.ingredient.needsVerification, true);
    assert.equal(res.persediaanDebit, 2_000);
    assert.equal(res.priceVariance, 500);
    assert.equal(res.persediaanDebit + res.priceVariance, 2_500);
    assert.equal(res.verifications[0].resolvedAt, undefined);
  });
});

describe("5. Opname reconciliation & waste across all cases", () => {
  it("clears negative stock to positive via opname (Cr 5110) and resolves VerificationItems", () => {
    const ing = makeIngredient({
      currentStock: -200,
      avgUnitCost: 0,
      lastValidAvgCost: 20,
      inventoryValue: -4_000,
      needsVerification: true,
    });
    const verifications: VerificationItem[] = [
      {
        id: "ver-op-1",
        ingredientId: ing.id,
        ingredientName: ing.name,
        saleId: "s-1",
        shortageQty: 200,
        estimatedUnitCost: 20,
        occurredAt: "2026-11-06T10:00:00+07:00",
      },
    ];

    const res = recordOpnameReconciliation({
      ingredient: ing,
      countedQty: 300,
      actualUnitCost: 22,
      occurredAt: "2026-11-07T18:00:00+07:00",
      note: "Opname sore",
      verifications,
      opnameId: "opn-1",
    });

    assert.equal(res.ingredient.currentStock, 300);
    assert.equal(res.ingredient.inventoryValue, 6_600);
    assert.equal(res.ingredient.avgUnitCost, 22);
    assert.equal(res.ingredient.lastValidAvgCost, 22);
    assert.equal(res.ingredient.needsVerification, false);
    assert.equal(res.persediaanDelta, 10_600); // 6600 - (-4000)
    assert.equal(res.counterAccount, "5110");
    assert.equal(res.verifications[0].resolvedBy, "opname");

    const jrn = journalForOpname(
      ing.name,
      res.persediaanDelta,
      res.counterAccount,
      "2026-11-07T18:00:00+07:00",
      "opn-1",
    );
    assertJournalBalanced(jrn);
    assert.equal(jrn.lines.find((l: { accountCode: string }) => l.accountCode === "1300")?.debit, 10_600);
    assert.equal(jrn.lines.find((l: { accountCode: string }) => l.accountCode === "5110")?.credit, 10_600);
  });

  it("handles shrinkage (Dr 6500), surplus (Cr 5110), partial negative opname, and waste", () => {
    const posIng = makeIngredient({
      currentStock: 500,
      avgUnitCost: 20,
      lastValidAvgCost: 20,
      inventoryValue: 10_000,
    });

    // Shrinkage
    const shrink = recordOpnameReconciliation({
      ingredient: posIng,
      countedQty: 400,
      occurredAt: "2026-11-07T18:00:00+07:00",
      note: "Susut",
      verifications: [],
      opnameId: "opn-shrink",
    });
    assert.equal(shrink.ingredient.currentStock, 400);
    assert.equal(shrink.ingredient.inventoryValue, 8_000);
    assert.equal(shrink.persediaanDelta, -2_000);
    assert.equal(shrink.counterAccount, "6500");
    assertJournalBalanced(
      journalForOpname(posIng.name, shrink.persediaanDelta, shrink.counterAccount, "2026-11-07T18:00:00+07:00", "opn-shrink"),
    );

    // Surplus
    const surplus = recordOpnameReconciliation({
      ingredient: posIng,
      countedQty: 600,
      occurredAt: "2026-11-07T18:00:00+07:00",
      note: "Lebih stok",
      verifications: [],
      opnameId: "opn-surplus",
    });
    assert.equal(surplus.ingredient.currentStock, 600);
    assert.equal(surplus.ingredient.inventoryValue, 12_000);
    assert.equal(surplus.persediaanDelta, 2_000);
    assert.equal(surplus.counterAccount, "5110");
    assertJournalBalanced(
      journalForOpname(posIng.name, surplus.persediaanDelta, surplus.counterAccount, "2026-11-07T18:00:00+07:00", "opn-surplus"),
    );

    // Partial negative opname (-200 -> -50) & negative-to-zero & deeper negative
    const negIng = makeIngredient({
      currentStock: -200,
      avgUnitCost: 0,
      lastValidAvgCost: 20,
      inventoryValue: -4_000,
      needsVerification: true,
    });
    const negToZero = recordOpnameReconciliation({
      ingredient: negIng,
      countedQty: 0,
      occurredAt: "2026-11-07T18:00:00+07:00",
      note: "Kosong fisik",
      verifications: [
        {
          id: "ver-zero",
          ingredientId: negIng.id,
          ingredientName: negIng.name,
          saleId: "s-1",
          shortageQty: 200,
          estimatedUnitCost: 20,
          occurredAt: "2026-11-06T10:00:00+07:00",
        },
      ],
      opnameId: "opn-neg-zero",
    });
    assert.equal(negToZero.ingredient.currentStock, 0);
    assert.equal(negToZero.ingredient.inventoryValue, 0);
    assert.equal(negToZero.ingredient.avgUnitCost, 0);
    assert.equal(negToZero.persediaanDelta, 4_000);
    assert.equal(negToZero.counterAccount, "5110");
    assert.equal(negToZero.ingredient.needsVerification, false);
    assert.equal(negToZero.verifications[0].resolvedBy, "opname");

    const partNeg = recordOpnameReconciliation({
      ingredient: negIng,
      countedQty: -50,
      occurredAt: "2026-11-07T18:00:00+07:00",
      note: "Sebagian masih minus",
      verifications: [
        {
          id: "ver-keep",
          ingredientId: negIng.id,
          ingredientName: negIng.name,
          saleId: "s-1",
          shortageQty: 200,
          estimatedUnitCost: 20,
          occurredAt: "2026-11-06T10:00:00+07:00",
        },
      ],
      opnameId: "opn-partneg",
    });
    assert.equal(partNeg.ingredient.currentStock, -50);
    assert.equal(partNeg.ingredient.inventoryValue, -1_000);
    assert.equal(partNeg.persediaanDelta, 3_000);
    assert.equal(partNeg.counterAccount, "5110");
    assert.equal(partNeg.ingredient.needsVerification, true);
    assert.equal(partNeg.verifications[0].resolvedAt, undefined);

    const deeperNeg = recordOpnameReconciliation({
      ingredient: negIng,
      countedQty: -250,
      occurredAt: "2026-11-07T18:00:00+07:00",
      note: "Minus bertambah",
      verifications: [],
      opnameId: "opn-deeperneg",
    });
    assert.equal(deeperNeg.ingredient.currentStock, -250);
    assert.equal(deeperNeg.ingredient.inventoryValue, -5_000);
    assert.equal(deeperNeg.persediaanDelta, -1_000);
    assert.equal(deeperNeg.counterAccount, "6500");
    assert.equal(deeperNeg.ingredient.needsVerification, true);
    assertJournalBalanced(
      journalForOpname(negIng.name, deeperNeg.persediaanDelta, deeperNeg.counterAccount, "2026-11-07T18:00:00+07:00", "opn-deeperneg"),
    );

    // Waste movement
    const waste = recordWasteMovement({
      ingredient: posIng,
      qtyUsage: 50,
      occurredAt: "2026-11-07T19:00:00+07:00",
      note: "Tumpah",
      wasteId: "wst-1",
    });
    assert.equal(waste.wasteValue, 1_000);
    assert.equal(waste.ingredient.currentStock, 450);
    assert.equal(waste.ingredient.inventoryValue, 9_000);
    assert.equal(waste.movement.type, "waste");
    assertJournalBalanced(
      journalForWaste(posIng.name, waste.wasteValue, "2026-11-07T19:00:00+07:00", "wst-1"),
    );
  });
});

describe("6. Void sale stock restoration, VerificationItem resolution & journal reversal", () => {
  it("restores stock and inventoryValue 1:1, resolves void verifications, reverses journal, and is idempotent", () => {
    const ing = makeIngredient({
      currentStock: 100,
      avgUnitCost: 20,
      lastValidAvgCost: 20,
      inventoryValue: 2_000,
    });
    const menu = makeMenu({ id: "m-1", price: 25_000 });
    const recipe = makeRecipe(menu.id, [
      { ingredientId: ing.id, name: ing.name, qty: 150, unit: "ml", unitCost: 20, cost: 3_000 },
    ]);

    const saleId = "s-void-target";
    const deduction = deductStockForSale({
      items: [{ menuId: menu.id, qty: 2 }],
      menus: [menu],
      recipes: { [menu.id]: recipe },
      ingredients: [ing],
      saleId,
      occurredAt: "2026-11-08T10:00:00+07:00",
    });

    const sale: SaleRecord = {
      id: saleId,
      occurredAt: "2026-11-08T10:00:00+07:00",
      items: deduction.itemSpecs,
      subtotal: 50_000,
      discount: 5_000,
      total: 45_000,
      channel: "Ojol",
      paymentMethod: "QRIS",
      mdrPct: 20,
      mdrAmount: 9_000,
      netCashIn: 36_000,
      status: "completed",
      negativeStockTriggered: true,
    };

    const saleJournal = journalForSale(sale, deduction.cogsTotal);
    const voidedSale: SaleRecord = {
      ...sale,
      status: "voided",
      voidedAt: "2026-11-08T10:03:00+07:00",
    };

    const restored = restoreStockForVoid({
      sale: voidedSale,
      movements: deduction.newMovements,
      ingredients: deduction.ingredients,
      verifications: deduction.newVerifications,
      occurredAt: voidedSale.voidedAt!,
    });

    assert.equal(restored.restoredValue, deduction.cogsTotal);
    assert.equal(restored.ingredients[0].currentStock, 100);
    assert.equal(restored.ingredients[0].inventoryValue, 2_000);
    assert.equal(restored.ingredients[0].avgUnitCost, 20);
    assert.equal(restored.ingredients[0].needsVerification, false);
    assert.equal(restored.newMovements.length, 1);
    assert.equal(restored.newMovements[0].type, "void_restore");
    assert.equal(restored.newMovements[0].qty, 300);
    assert.equal(restored.newMovements[0].totalValue, 6_000);
    assert.equal(restored.verifications[0].resolvedBy, "void");

    // Idempotency guard when called again with void movement already present
    const secondVoid = restoreStockForVoid({
      sale: voidedSale,
      movements: [...deduction.newMovements, ...restored.newMovements],
      ingredients: restored.ingredients,
      verifications: restored.verifications,
      occurredAt: voidedSale.voidedAt!,
    });
    assert.equal(secondVoid.newMovements.length, 0);
    assert.equal(secondVoid.restoredValue, 0);

    // Journal reversal zeroes out every account impacted by the original sale
    const voidJournal = journalForVoid(voidedSale, restored.restoredValue);
    assertJournalBalanced(saleJournal);
    assertJournalBalanced(voidJournal);

    const netByAccount = new Map<string, number>();
    for (const j of [saleJournal, voidJournal]) {
      for (const l of j.lines) {
        netByAccount.set(
          l.accountCode,
          (netByAccount.get(l.accountCode) ?? 0) + l.debit - l.credit,
        );
      }
    }
    for (const [, net] of netByAccount.entries()) {
      assert.equal(net, 0);
    }

    // Statements & historicalMenuEconomics exclude voided sales
    const snapVoid = makeEmptySnapshot({
      menus: [menu],
      ingredients: restored.ingredients,
      recipes: { [menu.id]: recipe },
      sales: [voidedSale],
      journals: [
        journalForOpeningCapital(1_000_000, "2026-11-01T08:00:00+07:00", "open"),
        saleJournal,
        voidJournal,
      ],
    });
    const stVoid = generateFinancialStatements(snapVoid, "2026-11-01", "2026-11-30");
    assert.equal(stVoid.incomeStatement.revenueGross, 0);
    assert.equal(stVoid.incomeStatement.cogs, 0);
    assert.equal(stVoid.incomeStatement.unitsSold, 0);
    assert.equal(stVoid.cashFlowStatement.operating.cashFromSales, 0);
    assert.equal(stVoid.balanceSheet.isBalanced, true);
    assert.equal(stVoid.balanceSheet.assets.cash, 1_000_000);
    assert.equal(historicalMenuEconomics([voidedSale], [menu])[0].unitsSold, 0);
  });
});

describe("7. Double-entry invariants, multi-period Neraca, GL 1300 parity, Arus Kas & MDR/Tempo", () => {
  it("keeps sum(debit)===sum(credit), Neraca balanced across periods, GL 1300 === sum(inventoryValue), and Arus Kas reconciled", () => {
    const journals: JournalEntry[] = [];
    const ownerTransactions: OwnerTransaction[] = [];
    const purchases: PurchaseRecord[] = [];
    const expenses: Expense[] = [];
    const sales: SaleRecord[] = [];
    const movements: StockMovement[] = [];
    let verifications: VerificationItem[] = [];

    let ing = makeIngredient({
      id: "ing-bean",
      name: "Biji Kopi",
      purchaseUnit: "kg",
      usageUnit: "g",
      conversionFactor: 1000,
      purchasePrice: 200_000,
      currentStock: 0,
      avgUnitCost: 0,
      lastValidAvgCost: 200,
      inventoryValue: 0,
    });
    const menu = makeMenu({ id: "m-espresso", name: "Espresso", price: 15_000 });
    const recipe = makeRecipe(menu.id, [
      { ingredientId: ing.id, name: ing.name, qty: 20, unit: "g", unitCost: 200, cost: 4_000 },
    ]);

    // Period 1 (October 2026):
    // 1. Opening capital Rp 10.000.000
    const jOpen = journalForOpeningCapital(10_000_000, "2026-10-01T07:00:00+07:00", "open-1");
    journals.push(jOpen);

    // 2. Buy equipment Rp 2.000.000
    const otxAsset: OwnerTransaction = {
      id: "otx-asset-1",
      type: "beli_aset",
      amount: 2_000_000,
      occurredAt: "2026-10-02T09:00:00+07:00",
      note: "Mesin grinder",
    };
    ownerTransactions.push(otxAsset);
    journals.push(journalForOwnerTx(otxAsset));

    // 3. Tempo purchase 2 kg @ Rp 200.000/kg = Rp 400.000 (Unpaid in Oct, settled in Nov!)
    const pur1 = recordPurchaseWithReconciliation({
      ingredient: ing,
      qtyPurchase: 2,
      totalCost: 400_000,
      paymentType: "tempo",
      supplierName: "Roastery A",
      dueDate: "2026-11-05",
      occurredAt: "2026-10-03T08:00:00+07:00",
      purchaseId: "pur-oct-1",
      verifications,
    });
    ing = pur1.ingredient;
    verifications = pur1.verifications;
    purchases.push(pur1.purchase);
    movements.push(pur1.movement);
    journals.push(journalForPurchase(pur1.purchase, pur1.persediaanDebit, pur1.priceVariance));

    // 4. Tempo expense (Sewa Oct Rp 500.000, unpaid in Oct, settled in Nov)
    const expTempo: Expense = {
      id: "exp-oct-sewa",
      category: "Sewa",
      amount: 500_000,
      paymentType: "tempo",
      supplierName: "Pemilik Ruko",
      dueDate: "2026-11-10",
      paidAmount: 0,
      status: "belum_lunas",
      occurredAt: "2026-10-10T10:00:00+07:00",
      note: "Sewa Oktober tempo",
    };
    expenses.push(expTempo);
    journals.push(journalForExpense(expTempo));

    // 5. Ojol sale with discount + 20% MDR in October
    const dedOct = deductStockForSale({
      items: [{ menuId: menu.id, qty: 10 }],
      menus: [menu],
      recipes: { [menu.id]: recipe },
      ingredients: [ing],
      saleId: "s-oct-1",
      occurredAt: "2026-10-15T14:00:00+07:00",
    });
    ing = dedOct.ingredients[0];
    movements.push(...dedOct.newMovements);
    const saleOct: SaleRecord = {
      id: "s-oct-1",
      occurredAt: "2026-10-15T14:00:00+07:00",
      items: dedOct.itemSpecs,
      subtotal: 150_000,
      discount: 10_000,
      total: 140_000,
      channel: "Ojol",
      paymentMethod: "QRIS",
      mdrPct: 20,
      mdrAmount: 28_000,
      netCashIn: 112_000,
      status: "completed",
    };
    sales.push(saleOct);
    journals.push(journalForSale(saleOct, dedOct.cogsTotal));

    const snapOct = makeEmptySnapshot({
      menus: [menu],
      ingredients: [ing],
      recipes: { [menu.id]: recipe },
      sales: [...sales],
      purchases: [...purchases],
      expenses: [...expenses],
      ownerTransactions: [...ownerTransactions],
      movements: [...movements],
      journals: [...journals],
      verifications: [...verifications],
    });

    const stOct = generateFinancialStatements(snapOct, "2026-10-01", "2026-10-31");
    assert.equal(stOct.balanceSheet.isBalanced, true);
    assert.equal(stOct.balanceSheet.assets.inventory, ing.inventoryValue);
    assert.equal(stOct.balanceSheet.liabilities.accountsPayable, 900_000); // 400k + 500k
    // Accrual P&L includes tempo Sewa (500k) + MDR (28k) even though cash wasn't paid for Sewa!
    assert.equal(stOct.incomeStatement.revenueNet, 140_000);
    assert.equal(stOct.incomeStatement.cogs, 40_000);
    assert.equal(stOct.incomeStatement.totalOpex, 528_000);
    assert.equal(stOct.cashFlowStatement.operating.cashFromSales, 112_000);
    assert.equal(stOct.cashFlowStatement.operating.cashForOpex, 0);
    assert.equal(
      stOct.cashFlowStatement.openingCash + stOct.cashFlowStatement.netCashFlow,
      stOct.cashFlowStatement.closingCash,
    );
    assert.equal(
      stOct.cashFlowStatement.closingCash,
      stOct.balanceSheet.assets.cash + stOct.balanceSheet.assets.bank,
    );

    // Period 2 (November 2026):
    // 6. Settle purchase payable & expense payable, plus cash sale + waste + prive
    journals.push(
      journalForPayableSettlement("purchase", pur1.purchase.id, "Roastery A", 400_000, "2026-11-05T10:00:00+07:00"),
      journalForPayableSettlement("expense", expTempo.id, "Pemilik Ruko", 500_000, "2026-11-10T10:00:00+07:00"),
    );

    const wasteNov = recordWasteMovement({
      ingredient: ing,
      qtyUsage: 50,
      occurredAt: "2026-11-12T10:00:00+07:00",
      note: "Kopi basah",
      wasteId: "wst-nov",
    });
    ing = wasteNov.ingredient;
    movements.push(wasteNov.movement);
    journals.push(journalForWaste(ing.name, wasteNov.wasteValue, "2026-11-12T10:00:00+07:00", "wst-nov"));

    const otxPrive: OwnerTransaction = {
      id: "otx-prive-1",
      type: "prive",
      amount: 300_000,
      occurredAt: "2026-11-15T18:00:00+07:00",
      note: "Prive November",
    };
    ownerTransactions.push(otxPrive);
    journals.push(journalForOwnerTx(otxPrive));

    for (const entry of journals) {
      assertJournalBalanced(entry);
      const sums = sumJournalLines(entry);
      assert.equal(sums.debit, sums.credit);
    }

    const snapNov = makeEmptySnapshot({
      menus: [menu],
      ingredients: [ing],
      recipes: { [menu.id]: recipe },
      sales,
      purchases,
      expenses,
      ownerTransactions,
      movements,
      journals,
      verifications,
    });

    const stNov = generateFinancialStatements(snapNov, "2026-11-01", "2026-11-30");
    assert.equal(stNov.balanceSheet.isBalanced, true);
    assert.equal(stNov.balanceSheet.liabilities.accountsPayable, 0);
    assert.equal(stNov.balanceSheet.assets.inventory, ing.inventoryValue);
    assert.equal(stNov.balanceSheet.equity.ownerCapital, 10_000_000);
    assert.equal(stNov.balanceSheet.equity.ownerPrive, 300_000);
    // Multi-period cash continuity: Nov opening === Oct closing
    assert.equal(stNov.cashFlowStatement.openingCash, stOct.cashFlowStatement.closingCash);
    assert.equal(
      stNov.cashFlowStatement.openingCash + stNov.cashFlowStatement.netCashFlow,
      stNov.cashFlowStatement.closingCash,
    );
    assert.equal(
      stNov.cashFlowStatement.closingCash,
      stNov.balanceSheet.assets.cash + stNov.balanceSheet.assets.bank,
    );
  });
});

describe("8. buildDemoSnapshot() validation", () => {
  it("produces balanced Neraca, exact GL 1300 parity, complete recipes for active menus, and deterministic 30-day sales", () => {
    const snapA = buildDemoSnapshot();
    const snapB = buildDemoSnapshot();

    assert.equal(snapA.demo, true);
    assert.equal(snapA.sales.length, snapB.sales.length);
    assert.ok(snapA.sales.length >= 500, `Expected realistic 30d sales, got ${snapA.sales.length}`);

    const totalUnits = snapA.sales.reduce(
      (sum: number, s: SaleRecord) =>
        sum + s.items.reduce((is: number, it: { qty: number }) => is + it.qty, 0),
      0,
    );
    assert.ok(totalUnits >= 1000, `Expected >= 1000 units sold over 30 days, got ${totalUnits}`);

    for (const menu of snapA.menus) {
      if (menu.status !== "Nonaktif") {
        const recipe = snapA.recipes[menu.id];
        assert.ok(recipe, `Active menu ${menu.id} (${menu.name}) must have a recipe`);
        assert.ok(recipe.lines.length > 0, `Active menu ${menu.id} recipe must have lines`);
        assert.ok(recipe.yieldPct > 0);
      }
    }

    for (const entry of snapA.journals) {
      assertJournalBalanced(entry);
    }

    const dates = snapA.sales.map((s: SaleRecord) => s.occurredAt.slice(0, 10)).sort();
    const st = generateFinancialStatements(snapA, dates[0], dates[dates.length - 1]);

    assert.equal(st.balanceSheet.isBalanced, true);
    const totalIngredientValue = snapA.ingredients.reduce(
      (sum: number, ing: Ingredient) => sum + ing.inventoryValue,
      0,
    );
    assert.equal(st.balanceSheet.assets.inventory, totalIngredientValue);
    assert.equal(
      st.cashFlowStatement.openingCash + st.cashFlowStatement.netCashFlow,
      st.cashFlowStatement.closingCash,
    );
    assert.equal(
      st.cashFlowStatement.closingCash,
      st.balanceSheet.assets.cash + st.balanceSheet.assets.bank,
    );
    assert.ok(st.incomeStatement.revenueNet > 0);
    assert.ok(st.incomeStatement.cogs > 0);
  });
});

describe("9. Historical P&L immunity", () => {
  it("preserves historical sale_items revenue & COGS even after menu price and ingredient costs change", () => {
    let ing = makeIngredient({
      id: "ing-1",
      currentStock: 1000,
      avgUnitCost: 10,
      lastValidAvgCost: 10,
      inventoryValue: 10_000,
    });
    const menu = makeMenu({ id: "m-1", name: "Kopi Susu", price: 20_000, hpp: 2_000 });
    const recipe = makeRecipe(menu.id, [
      { ingredientId: ing.id, name: ing.name, qty: 200, unit: "ml", unitCost: 10, cost: 2_000 },
    ]);

    const ded = deductStockForSale({
      items: [{ menuId: menu.id, qty: 3 }],
      menus: [menu],
      recipes: { [menu.id]: recipe },
      ingredients: [ing],
      saleId: "s-hist-1",
      occurredAt: "2026-11-10T10:00:00+07:00",
    });
    ing = ded.ingredients[0];

    const sale: SaleRecord = {
      id: "s-hist-1",
      occurredAt: "2026-11-10T10:00:00+07:00",
      items: ded.itemSpecs,
      subtotal: 60_000,
      discount: 0,
      total: 60_000,
      channel: "Dine in",
      paymentMethod: "Tunai",
      mdrPct: 0,
      mdrAmount: 0,
      netCashIn: 60_000,
      status: "completed",
    };
    const journals = [
      journalForOpeningCapital(1_000_000, "2026-11-01T08:00:00+07:00", "open"),
      journalForSale(sale, ded.cogsTotal),
    ];

    // Later: dramatically change menu price, menu.hpp, menu.sold cache, and buy expensive stock
    const mutatedMenu: MenuItem = {
      ...menu,
      price: 35_000,
      hpp: 15_000,
      sold: 999,
    };
    const expensivePurchase = recordPurchaseWithReconciliation({
      ingredient: ing,
      qtyPurchase: 1,
      totalCost: 100_000, // Rp 100/ml (10x higher)
      paymentType: "tunai",
      supplierName: "Supplier Mahal",
      occurredAt: "2026-11-12T08:00:00+07:00",
      purchaseId: "pur-expensive",
      verifications: [],
    });
    journals.push(
      journalForPurchase(
        expensivePurchase.purchase,
        expensivePurchase.persediaanDebit,
        expensivePurchase.priceVariance,
      ),
    );

    const snapshot = makeEmptySnapshot({
      menus: [mutatedMenu],
      ingredients: [expensivePurchase.ingredient],
      recipes: { [mutatedMenu.id]: recipe },
      sales: [sale],
      purchases: [expensivePurchase.purchase],
      journals,
    });

    const st = generateFinancialStatements(snapshot, "2026-11-01", "2026-11-30");
    assert.equal(st.incomeStatement.revenueNet, 60_000);
    assert.equal(st.incomeStatement.cogs, 6_000);
    assert.equal(st.incomeStatement.unitsSold, 3);
    assert.equal(st.incomeStatement.netProfit, 54_000);

    const econ = historicalMenuEconomics(snapshot.sales, snapshot.menus, 40);
    assert.equal(econ[0].unitsSold, 3);
    assert.equal(econ[0].netRevenue, 60_000);
    assert.equal(econ[0].totalHpp, 6_000);
    assert.equal(econ[0].totalProfit, 54_000);
  });
});

describe("10. Cash flow forecast (7 / 14 / 30 days)", () => {
  function makeForecastSnapshot(options: {
    openingCash: number;
    withRecurring?: boolean;
    extraPurchases?: PurchaseRecord[];
    extraExpenses?: Expense[];
    lowStock?: boolean;
  }): StoreSnapshot {
    const activeIng = makeIngredient({
      id: "ing-active",
      name: "Susu UHT",
      currentStock: options.lowStock ? 600 : 20_000,
      minStock: 1_000,
      dailyUsage: 500,
      leadTimeDays: 2,
      safetyStock: 500, // ROP = 1500
      avgUnitCost: 20,
      lastValidAvgCost: 20,
      inventoryValue: options.lowStock ? 12_000 : 400_000,
      conversionFactor: 1000,
    });
    // Idle SKU with 0 dailyUsage & 0 minStock must NOT trigger false restock
    const idleIng = makeIngredient({
      id: "ing-idle",
      name: "Sirup Cadangan",
      currentStock: 0,
      minStock: 0,
      dailyUsage: 0,
      leadTimeDays: 1,
      safetyStock: 0,
      avgUnitCost: 50,
      lastValidAvgCost: 50,
      inventoryValue: 0,
    });

    const menu = makeMenu({ id: "m-1", price: 20_000 });
    const sales: SaleRecord[] = [];
    const journals: JournalEntry[] = [
      journalForOpeningCapital(options.openingCash, "2026-11-01T07:00:00+07:00", "open"),
    ];

    // Seed 30 days of steady Rp 300.000/day net cash sales ending 2026-11-30
    for (let day = 1; day <= 30; day++) {
      const dd = String(day).padStart(2, "0");
      const sale: SaleRecord = {
        id: `s-fc-${dd}`,
        occurredAt: `2026-11-${dd}T12:00:00+07:00`,
        items: [
          {
            id: `si-fc-${dd}`,
            menuId: menu.id,
            name: menu.name,
            qty: 15,
            unitPrice: 20_000,
            unitHpp: 4_000,
            cogsTotal: 60_000,
          },
        ],
        subtotal: 300_000,
        discount: 0,
        total: 300_000,
        channel: "Dine in",
        paymentMethod: "Tunai",
        mdrPct: 0,
        mdrAmount: 0,
        netCashIn: 300_000,
        status: "completed",
      };
      sales.push(sale);
    }

    const baseExpenses: Expense[] = options.extraExpenses ?? [
      {
        id: "exp-hist-1",
        category: "Listrik",
        amount: 3_000_000, // avg 100.000/day over 30d
        paymentType: "tunai",
        paidAmount: 3_000_000,
        status: "lunas",
        occurredAt: "2026-11-15T10:00:00+07:00",
        note: "Listrik Nov",
      },
    ];

    return makeEmptySnapshot({
      menus: [menu],
      ingredients: [activeIng, idleIng],
      sales,
      purchases: options.extraPurchases ?? [],
      expenses: baseExpenses,
      recurringExpenses: options.withRecurring
        ? [
            {
              id: "rec-rent",
              name: "Sewa Kedai",
              category: "Sewa",
              amount: 2_500_000,
              frequency: "bulanan",
              dayOfMonth: 5,
              active: true,
            },
          ]
        : [],
      journals,
    });
  }

  it("projects 7/14/30-day cash series, fallback opex when recurringExpenses is empty, and payable due dates", () => {
    const unpaidPurchase: PurchaseRecord = {
      id: "pur-due",
      ingredientId: "ing-active",
      ingredientName: "Susu UHT",
      qtyPurchase: 5,
      qtyUsageAdded: 5000,
      totalCost: 800_000,
      unitCostUsage: 160,
      paymentType: "tempo",
      supplierName: "PT Tempo Susu",
      dueDate: "2026-12-03",
      paidAmount: 200_000, // Rp 600.000 remaining
      status: "belum_lunas",
      occurredAt: "2026-11-25T09:00:00+07:00",
      reconciledNegativeQty: 0,
      priceVariance: 0,
    };
    const unpaidExpense: Expense = {
      id: "exp-due",
      category: "Operasional",
      amount: 400_000,
      paymentType: "tempo",
      supplierName: "Vendor Kemasan",
      dueDate: "2026-12-04",
      paidAmount: 0,
      status: "belum_lunas",
      occurredAt: "2026-11-26T09:00:00+07:00",
      note: "Tagihan kemasan",
    };

    const snapFallback = makeForecastSnapshot({
      openingCash: 5_000_000,
      withRecurring: false,
      extraPurchases: [unpaidPurchase],
      extraExpenses: [
        {
          id: "exp-hist",
          category: "Listrik",
          amount: 3_000_000,
          paymentType: "tunai",
          paidAmount: 3_000_000,
          status: "lunas",
          occurredAt: "2026-11-15T10:00:00+07:00",
          note: "Listrik Nov",
        },
        unpaidExpense,
      ],
    });

    for (const horizon of [7, 14, 30] as const) {
      const fc = forecastCashflow(snapFallback, horizon, "2026-11-30");
      assert.equal(fc.horizonDays, horizon);
      assert.equal(fc.dailySeries.length, horizon);
      assert.equal(fc.usedExpenseFallback, true);
      assert.equal(fc.startingCash, 5_000_000);

      for (let i = 0; i < fc.dailySeries.length; i++) {
        const day = fc.dailySeries[i];
        if (i === 0) {
          assert.equal(day.startingCash, fc.startingCash);
        } else {
          assert.equal(day.startingCash, fc.dailySeries[i - 1].endingCash);
        }
        assert.equal(day.endingCash, day.startingCash + day.netFlow);
        // Idle SKU never triggers restock
        assert.ok(!day.events.some((e: string) => e.includes("Sirup Cadangan")));
      }

      assert.equal(fc.endingCash, fc.dailySeries[fc.dailySeries.length - 1].endingCash);
      assert.equal(
        fc.minProjectedCash,
        Math.min(...fc.dailySeries.map((d: { endingCash: number }) => d.endingCash)),
      );
    }

    const fc7 = forecastCashflow(snapFallback, 7, "2026-11-30");
    // Unpaid purchase (600k on Dec 3) and unpaid expense (400k on Dec 4)
    const dec3 = fc7.dailySeries.find((d: { date: string }) => d.date === "2026-12-03");
    const dec4 = fc7.dailySeries.find((d: { date: string }) => d.date === "2026-12-04");
    assert.equal(dec3?.projectedPayableOut, 600_000);
    assert.equal(dec4?.projectedPayableOut, 400_000);
    // Historical opex fallback = Math.round((3_000_000 + 400_000) / 30) = 113_333
    assert.equal(dec3?.projectedExpenseOut, Math.round(3_400_000 / 30));
    assert.equal(fc7.cashCrunchWarning.hasRisk, false);
    assert.ok(fc7.safeRestockBudget > 0);
    assert.ok(fc7.safePriveLimit > 0);

    // Paid ("lunas") purchase does not create projectedPayableOut
    const snapPaid = makeForecastSnapshot({
      openingCash: 5_000_000,
      extraPurchases: [{ ...unpaidPurchase, status: "lunas", paidAmount: unpaidPurchase.totalCost }],
    });
    const fcPaid = forecastCashflow(snapPaid, 7, "2026-11-30");
    const paidDec3 = fcPaid.dailySeries.find((d: { date: string }) => d.date === "2026-12-03");
    assert.equal(paidDec3?.projectedPayableOut, 0);
  });

  it("triggers cashCrunchWarning, computes safeRestockBudget & safePriveLimit, and uses recurringExpenses when active", () => {
    const snapCrunch = makeForecastSnapshot({
      openingCash: 400_000,
      withRecurring: true,
      lowStock: true,
    });

    const fc = forecastCashflow(snapCrunch, 7, "2026-11-30");
    assert.equal(fc.usedExpenseFallback, false);
    // Dec 5 has Sewa Kedai Rp 2.500.000 => cash drops negative
    const dec5 = fc.dailySeries.find((d: { date: string }) => d.date === "2026-12-05");
    assert.equal(dec5?.projectedExpenseOut, 2_500_000);
    assert.equal(fc.cashCrunchWarning.hasRisk, true);
    assert.equal(fc.cashCrunchWarning.isCritical, true);
    assert.ok(fc.cashCrunchWarning.firstCrunchDate !== null);
    assert.ok(fc.cashCrunchWarning.shortfallAmount > 0);
    assert.equal(fc.safePriveLimit, 0);
    assert.equal(fc.safeRestockBudget, 0);
    assert.ok(fc.options.length >= 2);
  });
});

describe("11. Automatic unit conversion & real-data observed dailyUsage", () => {
  it("infers standard F&B unit conversions automatically and flags custom packaging", () => {
    assert.equal(defaultUsageUnitForPurchase("kg"), "g");
    assert.equal(defaultUsageUnitForPurchase("liter"), "ml");
    assert.equal(defaultUsageUnitForPurchase("tray"), "butir");
    assert.equal(defaultUsageUnitForPurchase("lusin"), "pcs");

    assert.deepEqual(inferUnitConversion("kg", "g").factor, 1000);
    assert.equal(inferUnitConversion("kg", "g").auto, true);
    assert.equal(inferUnitConversion("liter", "ml").factor, 1000);
    assert.equal(inferUnitConversion("tray", "butir").factor, 30);
    assert.equal(inferUnitConversion("lusin", "pcs").factor, 12);
    assert.equal(inferUnitConversion("pcs", "pcs").factor, 1);

    // Custom container requires user input
    const custom = inferUnitConversion("botol", "ml");
    assert.equal(custom.auto, false);
    assert.equal(custom.factor, null);
  });

  it("keeps dailyUsage at 0 until real usage movements exist, then averages net usage and rolls back on void", () => {
    const ing = makeIngredient({
      id: "ing-real",
      name: "Gula Pasir",
      dailyUsage: 0,
      safetyStock: 0,
      minStock: 0,
    });

    // No movements yet -> stays 0
    const before = syncObservedDailyUsage([ing], []);
    assert.equal(before[0].dailyUsage, 0);
    assert.equal(before[0].safetyStock, 0);

    // Two days of real POS usage: 180 g on Day 1, 220 g on Day 2 -> avg 200 g/hari
    const movements: StockMovement[] = [
      {
        id: "mov-1",
        ingredientId: "ing-real",
        type: "pakai",
        qty: -180,
        unitCost: 14,
        totalValue: -2520,
        balanceAfter: 820,
        avgCostAfter: 14,
        occurredAt: "2026-12-01T10:00:00+07:00",
        note: "Penjualan hari 1",
      },
      {
        id: "mov-2",
        ingredientId: "ing-real",
        type: "pakai",
        qty: -220,
        unitCost: 14,
        totalValue: -3080,
        balanceAfter: 600,
        avgCostAfter: 14,
        occurredAt: "2026-12-02T14:00:00+07:00",
        note: "Penjualan hari 2",
      },
    ];

    const obs = computeObservedDailyUsage("ing-real", movements);
    assert.equal(obs.activeDays, 2);
    assert.equal(obs.totalUsed, 400);
    assert.equal(obs.dailyUsage, 200);

    const synced = syncObservedDailyUsage([ing], movements);
    assert.equal(synced[0].dailyUsage, 200);
    assert.equal(synced[0].safetyStock, 300);

    // Voiding Day 2 sale restores 220 g -> only Day 1 (180 g) remains
    const withVoid: StockMovement[] = [
      ...movements,
      {
        id: "mov-3",
        ingredientId: "ing-real",
        type: "void_restore",
        qty: 220,
        unitCost: 14,
        totalValue: 3080,
        balanceAfter: 820,
        avgCostAfter: 14,
        occurredAt: "2026-12-02T14:03:00+07:00",
        note: "Void hari 2",
      },
    ];
    const afterVoid = syncObservedDailyUsage([ing], withVoid);
    assert.equal(afterVoid[0].dailyUsage, 180);

    // Voiding Day 1 as well drops dailyUsage back to 0
    const allVoided: StockMovement[] = [
      ...withVoid,
      {
        id: "mov-4",
        ingredientId: "ing-real",
        type: "void_restore",
        qty: 180,
        unitCost: 14,
        totalValue: 2520,
        balanceAfter: 1000,
        avgCostAfter: 14,
        occurredAt: "2026-12-01T10:02:00+07:00",
        note: "Void hari 1",
      },
    ];
    const afterAllVoided = syncObservedDailyUsage([ing], allVoided);
    assert.equal(afterAllVoided[0].dailyUsage, 0);
    assert.equal(afterAllVoided[0].safetyStock, 0);
  });
});
