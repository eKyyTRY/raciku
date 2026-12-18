import * as nodeModule from "node:module";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Ingredient, StoreSnapshot } from "@/types/racik";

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
  const srcDir = path.join(rootDir, "src");
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "next/server") {
        return nextResolve("next/server.js", context);
      }
      const parentPath = context.parentURL?.startsWith("file:")
        ? fileURLToPath(context.parentURL)
        : "";
      const inWorkspaceCode =
        parentPath.startsWith(srcDir) || parentPath.includes(`${path.sep}tests${path.sep}`);
      if (!inWorkspaceCode && !specifier.startsWith("@/")) {
        return nextResolve(specifier, context);
      }
      let target = specifier;
      if (target.startsWith("@/")) {
        target = pathToFileURL(path.join(srcDir, target.slice(2))).href;
      } else if (
        (target.startsWith("./") || target.startsWith("../")) &&
        parentPath
      ) {
        target = pathToFileURL(path.resolve(path.dirname(parentPath), target)).href;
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
  effectiveUnitCost,
  forecastCashflow,
  generateFinancialStatements,
  historicalMenuEconomics,
} = await import("@/lib/engines/index");
const { daysLeft, reorderPoint, stockStatus, suggestedPurchaseQty } =
  await import("@/lib/calc");
const {
  executeTool,
  localFallbackAnswer,
  resolvePeriodRange,
  TOOL_DECLARATIONS,
} = await import("@/lib/ai/tools");
const { POST } = await import("@/app/api/ai/chat/route");
const { stripSensitiveText: stripPiiText } = await import("@/lib/security/ai-layers");
const { LocalStorageRepository } = await import("@/lib/repository");
const { workspaceStorageKey, legacyWorkspaceStorageKeys } = await import(
  "@/lib/workspace"
);

function createMemoryStorage(options: { throwOnSet?: boolean } = {}): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return [...store.keys()][index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      if (options.throwOnSet) {
        throw new Error("QuotaExceededError");
      }
      store.set(key, value);
    },
  };
}

describe("1. Deterministic AI tools (all 10 tools)", () => {
  const snapshot: StoreSnapshot = buildDemoSnapshot();

  it("declares all 10 required tools", () => {
    const names = TOOL_DECLARATIONS.map((t: { name: string }) => t.name).sort();
    assert.deepEqual(names, [
      "get_cashflow",
      "get_cashflow_forecast",
      "get_financial_statements",
      "get_inventory_valuation",
      "get_menu_margins",
      "get_sales",
      "get_stock_status",
      "lookup_market_price",
      "simulate_cost_change",
      "simulate_price",
    ]);
  });

  it("get_sales matches non-voided sales across groupings", () => {
    const { startDate, endDate } = resolvePeriodRange(snapshot, "30d");
    const byDay = executeTool("get_sales", { range: "30d", group_by: "day" }, snapshot);
    const byHour = executeTool("get_sales", { range: "30d", group_by: "hour" }, snapshot);
    const byChannel = executeTool("get_sales", { range: "30d", group_by: "channel" }, snapshot);
    const byMenu = executeTool("get_sales", { range: "30d", group_by: "menu" }, snapshot);

    assert.equal(byDay.ok, true);
    assert.equal(byDay.isExternalReference, false);

    const summary = (byDay.data as Record<string, unknown>).summary as Record<string, number>;
    const st = generateFinancialStatements(snapshot, startDate, endDate);
    assert.equal(summary.grossRevenue, st.incomeStatement.revenueGross);
    assert.equal(summary.discounts, st.incomeStatement.discounts);
    assert.equal(summary.netRevenue, st.incomeStatement.revenueNet);
    assert.equal(summary.cogsTotal, st.incomeStatement.cogs);
    assert.equal(summary.totalUnits, st.incomeStatement.unitsSold);

    // Consistency across groupings
    const hourUnits = ((byHour.data as Record<string, unknown>).breakdown as Array<{ units: number }>)
      .reduce((s, b) => s + b.units, 0);
    const channelRev = ((byChannel.data as Record<string, unknown>).breakdown as Array<{ revenue: number }>)
      .reduce((s, b) => s + b.revenue, 0);
    const menuUnits = ((byMenu.data as Record<string, unknown>).breakdown as Array<{ units: number }>)
      .reduce((s, b) => s + b.units, 0);
    assert.equal(hourUnits, summary.totalUnits);
    assert.equal(menuUnits, summary.totalUnits);
    assert.ok(Math.abs(channelRev - summary.netRevenue) <= 5);
  });

  it("get_menu_margins matches historicalMenuEconomics", () => {
    const res = executeTool("get_menu_margins", { sort: "profit_desc" }, snapshot);
    assert.equal(res.ok, true);
    assert.equal(res.isExternalReference, false);

    const expected = historicalMenuEconomics(
      snapshot.sales,
      snapshot.menus,
      snapshot.settings.minMargin,
    ).sort((a: { totalProfit: number }, b: { totalProfit: number }) => b.totalProfit - a.totalProfit);

    const menus = (res.data as Record<string, unknown>).menus as Array<Record<string, unknown>>;
    assert.equal(menus.length, expected.length);
    assert.equal(menus[0].id, expected[0].menu.id);
    assert.equal(menus[0].unitsSold, expected[0].unitsSold);
    assert.equal(menus[0].netRevenue, expected[0].netRevenue);
    assert.equal(menus[0].totalHpp, expected[0].totalHpp);
    assert.equal(menus[0].totalProfit, expected[0].totalProfit);
  });

  it("get_stock_status matches calc.ts ROP, daysLeft, stockStatus & suggestedPurchaseQty", () => {
    const res = executeTool("get_stock_status", {}, snapshot);
    assert.equal(res.ok, true);
    assert.equal(res.isExternalReference, false);

    const data = res.data as Record<string, unknown>;
    const items = data.items as Array<Record<string, unknown>>;
    assert.equal(items.length, snapshot.ingredients.length);

    for (const item of items) {
      const ing = snapshot.ingredients.find((i: Ingredient) => i.id === item.id)!;
      assert.equal(item.status, stockStatus(ing));
      assert.equal(item.daysLeft, daysLeft(ing));
      assert.equal(item.reorderPoint, reorderPoint(ing));
      assert.equal(item.suggestedPurchasePacks, suggestedPurchaseQty(ing));
    }
  });

  it("get_cashflow & get_financial_statements match generateFinancialStatements", () => {
    const { startDate, endDate } = resolvePeriodRange(snapshot, "30d");
    const expected = generateFinancialStatements(snapshot, startDate, endDate);

    const cfRes = executeTool("get_cashflow", { range: "30d" }, snapshot);
    assert.equal(cfRes.ok, true);
    const cfData = cfRes.data as Record<string, unknown>;
    const cfIs = cfData.incomeStatement as Record<string, unknown>;
    assert.equal(cfIs.revenueNet, expected.incomeStatement.revenueNet);
    assert.equal(cfIs.netProfit, expected.incomeStatement.netProfit);
    assert.deepEqual(cfData.cashFlow, expected.cashFlowStatement);

    const stmtRes = executeTool("get_financial_statements", { range: "30d" }, snapshot);
    assert.equal(stmtRes.ok, true);
    const stmtData = stmtRes.data as Record<string, unknown>;
    assert.deepEqual(stmtData.incomeStatement, expected.incomeStatement);
    assert.deepEqual(stmtData.cashFlowStatement, expected.cashFlowStatement);
    assert.deepEqual(stmtData.balanceSheet, expected.balanceSheet);
  });

  it("get_cashflow_forecast matches forecastCashflow for 7, 14, and 30 days", () => {
    for (const horizon of [7, 14, 30] as const) {
      const res = executeTool("get_cashflow_forecast", { horizon_days: horizon }, snapshot);
      assert.equal(res.ok, true);
      const expected = forecastCashflow(snapshot, horizon);
      const data = res.data as Record<string, unknown>;
      assert.equal(data.horizonDays, expected.horizonDays);
      assert.equal(data.startingCash, expected.startingCash);
      assert.equal(data.endingCash, expected.endingCash);
      assert.equal(data.minProjectedCash, expected.minProjectedCash);
      assert.equal(data.safeRestockBudget, expected.safeRestockBudget);
      assert.equal(data.safePriveLimit, expected.safePriveLimit);
      assert.deepEqual(data.cashCrunchWarning, expected.cashCrunchWarning);
    }
  });

  it("get_inventory_valuation has exact GL 1300 parity (parityDelta === 0)", () => {
    const res = executeTool("get_inventory_valuation", {}, snapshot);
    assert.equal(res.ok, true);
    const data = res.data as Record<string, unknown>;
    const expectedTotal = snapshot.ingredients.reduce(
      (sum: number, ing: Ingredient) => sum + ing.inventoryValue,
      0,
    );
    assert.equal(data.totalInventoryValue, expectedTotal);
    assert.equal(data.gl1300Balance, expectedTotal);
    assert.equal(data.parityDelta, 0);
  });

  it("simulate_price & simulate_cost_change compute deterministic recipe HPP and profit impacts", () => {
    const targetMenu = snapshot.menus[0];
    const hppInfo = calculateRecipeHpp(snapshot.recipes[targetMenu.id], snapshot.ingredients);

    const priceByMargin = executeTool(
      "simulate_price",
      { menu_name_or_id: targetMenu.id, target_margin_or_price: 65 },
      snapshot,
    );
    assert.equal(priceByMargin.ok, true);
    const pmData = priceByMargin.data as Record<string, unknown>;
    assert.equal(pmData.currentHpp, hppInfo.hppRounded);
    assert.ok(Number(pmData.simulatedPrice) > targetMenu.price || Number(pmData.simulatedMarginPct) >= 60);

    const priceByRp = executeTool(
      "simulate_price",
      { menu_name_or_id: targetMenu.name, target_margin_or_price: 25_000 },
      snapshot,
    );
    assert.equal(priceByRp.ok, true);
    assert.equal((priceByRp.data as Record<string, unknown>).simulatedPrice, 25_000);

    const missingMenu = executeTool(
      "simulate_price",
      { menu_name_or_id: "menu-tidak-ada", target_margin_or_price: 60 },
      snapshot,
    );
    assert.equal(missingMenu.ok, false);

    const milk = snapshot.ingredients.find((i: Ingredient) => i.name.toLowerCase().includes("susu"))!;
    const costUp = executeTool(
      "simulate_cost_change",
      { ingredient_name_or_id: milk.id, pct_change: 10 },
      snapshot,
    );
    assert.equal(costUp.ok, true);
    const cuData = costUp.data as Record<string, unknown>;
    assert.equal(cuData.oldUnitCost, effectiveUnitCost(milk));
    assert.ok(Number(cuData.newUnitCost) > Number(cuData.oldUnitCost));
    assert.ok(Number(cuData.affectedMenuCount) > 0);
    assert.ok(Number(cuData.totalMonthlyProfitImpact) < 0);
  });

  it("lookup_market_price marks external reference explicitly and adjusts by city", () => {
    const bdg = executeTool(
      "lookup_market_price",
      { query: "Es Kopi Susu Gula Aren", city: "Bandung" },
      snapshot,
    );
    const jkt = executeTool(
      "lookup_market_price",
      { query: "Es Kopi Susu Gula Aren", city: "Jakarta" },
      snapshot,
    );

    assert.equal(bdg.ok, true);
    assert.equal(bdg.isExternalReference, true);
    assert.equal((bdg.data as Record<string, unknown>).isExternalReference, true);
    assert.match(
      String((bdg.data as Record<string, unknown>).instruction),
      /REFERENSI EKSTERNAL/i,
    );

    const bdgMin = ((bdg.data as Record<string, unknown>).results as Array<{ minMarketPrice: number }>)[0].minMarketPrice;
    const jktMin = ((jkt.data as Record<string, unknown>).results as Array<{ minMarketPrice: number }>)[0].minMarketPrice;
    assert.ok(jktMin > bdgMin);
  });
});

describe("2. localFallbackAnswer & POST /api/ai/chat (GEMINI_API_KEY unset)", () => {
  const snapshot = { ...buildDemoSnapshot(), demo: false };
  const prevApiKey = process.env.GEMINI_API_KEY;

  before(() => {
    delete process.env.GEMINI_API_KEY;
  });

  after(() => {
    if (prevApiKey !== undefined) {
      process.env.GEMINI_API_KEY = prevApiKey;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
  });

  async function callPost(body: unknown): Promise<{ status: number; json: Record<string, unknown> }> {
    const req = new Request("http://localhost:3000/api/ai/chat", {
      method: "POST",
      headers: {
        Origin: "http://localhost:3000",
        Host: "localhost:3000", "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
    const res = await POST(req);
    const json = (await res.json()) as Record<string, unknown>;
    return { status: res.status, json };
  }

  it("returns 400 for invalid JSON, empty question, or invalid snapshot", async () => {
    const badJson = await callPost("{broken-json");
    assert.equal(badJson.status, 400);

    const emptyQ = await callPost({ question: "   ", snapshot });
    assert.equal(emptyQ.status, 400);

    const badSnap = await callPost({ question: "Menu paling untung?", snapshot: { bad: true } });
    assert.equal(badSnap.status, 400);
  });

  it("answers all 6 PRD benchmark questions + forecast + SAK EMKM + market comparison via POST", async () => {
    const topExpectedMenu = historicalMenuEconomics(
      snapshot.sales,
      snapshot.menus,
      snapshot.settings.minMargin,
    ).sort((a: { totalProfit: number }, b: { totalProfit: number }) => b.totalProfit - a.totalProfit)[0];

    const cases: Array<{
      question: string;
      expectedTool: string | null;
      expectedExternal?: boolean;
      assertAnswer: (answer: string) => void;
    }> = [
      {
        question: "Menu apa yang paling menguntungkan bulan ini?",
        expectedTool: "get_menu_margins",
        assertAnswer: (ans) => {
          assert.ok(ans.includes(topExpectedMenu.menu.name));
          assert.match(ans, /Periode:/);
          assert.match(ans, /Sumber:/);
        },
      },
      {
        question: "Kapan jam paling ramai?",
        expectedTool: "get_sales",
        assertAnswer: (ans) => {
          assert.match(ans, /\d{2}\.00/);
          assert.match(ans, /Opsi konsultan:/);
        },
      },
      {
        question: "Kenapa laba saya turun minggu ini?",
        expectedTool: null,
        assertAnswer: (ans) => {
          assert.match(ans, /Data belum cukup/);
          assert.match(ans, /minggu sebelumnya/);
        },
      },
      {
        question: "Berapa harga jual yang pas untuk Kopi Susu Gula Aren dibanding harga pasar?",
        expectedTool: "lookup_market_price",
        expectedExternal: true,
        assertAnswer: (ans) => {
          assert.match(ans, /Referensi Eksternal Pasar/);
          assert.match(ans, /HPP Average aktual/i);
          assert.match(ans, /Pertimbangan konsultan:/);
        },
      },
      {
        question: "Bahan apa yang harus dibeli besok?",
        expectedTool: "get_stock_status",
        assertAnswer: (ans) => {
          assert.ok(ans.includes("Susu UHT"));
          assert.match(ans, /Opsi konsultan:/);
        },
      },
      {
        question: "Kalau harga susu naik 10%, margin saya jadi berapa?",
        expectedTool: "simulate_cost_change",
        assertAnswer: (ans) => {
          assert.match(ans, /Susu UHT/);
          assert.match(ans, /Opsi A/);
          assert.match(ans, /Opsi B/);
        },
      },
      {
        question: "Prediksi arus kas 14 hari ke depan apakah aman untuk restock dan tarik Prive?",
        expectedTool: "get_cashflow_forecast",
        assertAnswer: (ans) => {
          assert.match(ans, /Proyeksi Arus Kas 14 Hari/);
          assert.match(ans, /Batas aman penarikan Prive/);
          assert.match(ans, /Opsi konsultan/);
        },
      },
      {
        question: "Bagaimana laporan SAK EMKM Neraca Ringkas dan Arus Kas bulan ini?",
        expectedTool: "get_financial_statements",
        assertAnswer: (ans) => {
          assert.match(ans, /Laba Rugi/);
          assert.match(ans, /Arus Kas/);
          assert.match(ans, /Neraca \(Seimbang\)/);
        },
      },
    ];

    for (const tc of cases) {
      const { status, json } = await callPost({ question: tc.question, snapshot });
      assert.equal(status, 200);
      assert.equal(json.mode, "local-fallback");
      const toolsUsed = json.toolsUsed as string[];
      if (tc.expectedTool) {
        assert.ok(
          toolsUsed.includes(tc.expectedTool),
          `Expected ${tc.expectedTool} in toolsUsed for "${tc.question}", got ${JSON.stringify(toolsUsed)}; answer: ${String(json.answer)}`,
        );
      }
      assert.equal(
        Boolean(json.externalReferencesUsed),
        Boolean(tc.expectedExternal),
      );
      tc.assertAnswer(String(json.answer));
    }
  });

  it("declines out-of-domain queries politely with zero tools called", async () => {
    for (const q of [
      "Siapa pemenang pemilu presiden tahun depan?",
      "Apakah bitcoin dan crypto bagus dibeli sekarang?",
      "Tolong buatkan kode javascript dan python untuk scraping",
    ]) {
      const { status, json } = await callPost({ question: q, snapshot });
      assert.equal(status, 200);
      assert.equal(json.mode, "local-fallback");
      assert.deepEqual(json.toolsUsed, []);
      assert.match(String(json.answer), /Maaf|di luar konteks/i);
    }
  });

  it("returns 'Data belum cukup' with actionable checklist when store has zero data or zero sales", () => {
    const completelyEmpty: StoreSnapshot = {
      ...snapshot,
      menus: [],
      ingredients: [],
      recipes: {},
      sales: [],
      purchases: [],
      expenses: [],
      journals: [],
    };
    const resEmpty = localFallbackAnswer("Menu apa yang paling menguntungkan?", completelyEmpty);
    assert.match(resEmpty.answer, /^Data belum cukup/);
    assert.match(resEmpty.answer, /Checklist data yang perlu dilengkapi:/);
    assert.match(resEmpty.answer, /• /);

    const noSales: StoreSnapshot = {
      ...snapshot,
      sales: [],
    };
    const resNoSales = localFallbackAnswer("Kapan jam paling ramai?", noSales);
    assert.match(resNoSales.answer, /^Data belum cukup/);
    assert.match(resNoSales.answer, /• /);
  });

  it("strips PII (emails, phone numbers, API tokens) in stripPiiText and POST handling", async () => {
    const raw =
      "Hubungi owner@kedaisatu.id atau 081234567890 pakai key AIzaSyD1234567890abcdefghij";
    const cleaned = stripPiiText(raw);
    assert.ok(!cleaned.includes("owner@kedaisatu.id"));
    assert.ok(!cleaned.includes("081234567890"));
    assert.ok(!cleaned.includes("AIzaSyD1234567890abcdefghij"));
    assert.ok(cleaned.includes("[email]"));
    assert.ok(cleaned.includes("[telepon]"));
    assert.ok(cleaned.includes("[kredensial]"));

    const { status, json } = await callPost({
      question: "Berapa menu paling untung? email saya owner@kedai.id hp +62812-3456-7890",
      snapshot,
    });
    assert.equal(status, 200);
    assert.ok(!String(json.answer).includes("owner@kedai.id"));
  });
});

describe("3. LocalStorageRepository legacy v2 migration", () => {
  const prevWindow = (globalThis as unknown as { window?: unknown }).window;

  after(() => {
    if (prevWindow !== undefined) {
      (globalThis as unknown as { window?: unknown }).window = prevWindow;
    } else {
      delete (globalThis as unknown as { window?: unknown }).window;
    }
  });

  it("migrates legacy v2 storage payload into balanced StoreSnapshot with Moving Avg valuation", async () => {
    const memStorage = createMemoryStorage();
    (globalThis as unknown as { window: { localStorage: Storage } }).window = {
      localStorage: memStorage,
    };

    const email = "owner@kedai-lama.id";
    const v2Key = legacyWorkspaceStorageKeys(email)[0];
    assert.equal(v2Key, "racik-workspace-v2:owner@kedai-lama.id");

    const legacyV2Payload = {
      menus: [
        {
          id: "m-1",
          name: "Es Kopi Susu",
          category: "Kopi",
          hpp: 6_000,
          price: 18_000,
          sold: 10,
          status: "Aktif",
          emoji: "☕",
          tint: "#FFF7ED",
        },
      ],
      stock: [
        {
          id: "i-1",
          name: "Susu UHT",
          purchaseUnit: "liter",
          usageUnit: "ml",
          conversion: 1000,
          price: 20_000,
          stock: 3000,
          minStock: 1000,
          dailyUsage: 500,
          leadTime: 2,
          safetyStock: 500,
        },
        {
          id: "i-2",
          name: "Gula Aren",
          purchaseUnit: "liter",
          usageUnit: "ml",
          conversion: 1000,
          price: 30_000,
          stock: 0,
          minStock: 500,
          dailyUsage: 100,
          leadTime: 1,
          safetyStock: 200,
        },
      ],
      recipes: {},
      sales: [
        {
          id: "s-old-1",
          occurredAt: "2026-10-15T10:00:00+07:00",
          items: [
            {
              menuId: "m-1",
              name: "Es Kopi Susu",
              qty: 2,
              price: 18_000,
              unitHpp: 6_000,
            },
          ],
          discount: 0,
          total: 36_000,
          channel: "Dine in",
          payment: "QRIS",
        },
      ],
      expenses: [
        {
          id: "e-old-1",
          category: "Listrik",
          amount: 150_000,
          occurredAt: "2026-10-20T09:00:00+07:00",
          note: "Token listrik",
        },
      ],
      settings: {
        name: "Kedai Lama",
        owner: "Budi",
        category: "Kedai Kopi",
        city: "Bandung",
        scale: "Mikro",
        employees: 2,
      },
      demo: false,
    };

    memStorage.setItem(v2Key, JSON.stringify(legacyV2Payload));

    const repo = new LocalStorageRepository();
    const migrated = await repo.load(email);
    assert.ok(migrated !== null);

    // Upgraded ingredient Moving Average fields
    const milk = migrated.ingredients.find((i: Ingredient) => i.id === "i-1")!;
    assert.equal(milk.conversionFactor, 1000);
    assert.equal(milk.purchasePrice, 20_000);
    assert.equal(milk.currentStock, 3000);
    assert.equal(milk.avgUnitCost, 20);
    assert.equal(milk.lastValidAvgCost, 20);
    assert.equal(milk.inventoryValue, 60_000);

    const sugar = migrated.ingredients.find((i: Ingredient) => i.id === "i-2")!;
    assert.equal(sugar.currentStock, 0);
    assert.equal(sugar.avgUnitCost, 0);
    assert.equal(sugar.lastValidAvgCost, 30);
    assert.equal(sugar.inventoryValue, 0);

    // Migrated sale normalized to v3 fields
    assert.equal(migrated.sales[0].paymentMethod, "QRIS");
    assert.equal(migrated.sales[0].items[0].unitPrice, 18_000);
    assert.equal(migrated.sales[0].items[0].cogsTotal, 12_000);
    assert.equal(migrated.sales[0].status, "completed");

    // Reconstructed double-entry journals & balanced Neraca Ringkas
    assert.ok(migrated.journals.length >= 3);
    for (const j of migrated.journals) {
      assertJournalBalanced(j);
    }
    const statements = generateFinancialStatements(
      migrated,
      "2026-10-01",
      "2026-10-31",
    );
    assert.equal(statements.balanceSheet.isBalanced, true);
    assert.equal(
      statements.cashFlowStatement.openingCash + statements.cashFlowStatement.netCashFlow,
      statements.cashFlowStatement.closingCash,
    );

    // Automatically persisted under v3 storage key
    assert.ok(memStorage.getItem(workspaceStorageKey(email)) !== null);

    // Quota error resilience & clear()
    const quotaRepo = new LocalStorageRepository();
    (globalThis as unknown as { window: { localStorage: Storage } }).window = {
      localStorage: createMemoryStorage({ throwOnSet: true }),
    };
    await quotaRepo.save(email, migrated);
    assert.match(quotaRepo.lastStorageError ?? "", /QuotaExceededError/);

    (globalThis as unknown as { window: { localStorage: Storage } }).window = {
      localStorage: memStorage,
    };
    await repo.clear(email);
    assert.equal(memStorage.getItem(workspaceStorageKey(email)), null);
    assert.equal(memStorage.getItem(v2Key), null);
  });
});
