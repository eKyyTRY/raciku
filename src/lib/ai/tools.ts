import {
  foodCostPercent,
  marginPercent,
  priceForMargin,
  reorderPoint,
  stockStatus,
  suggestedPurchaseQty,
  daysLeft,
} from "@/lib/calc";
import {
  calculateRecipeHpp,
  effectiveUnitCost,
  forecastCashflow,
  generateFinancialStatements,
  historicalMenuEconomics,
} from "@/lib/engines";
import {
  addJakartaDays,
  jakartaDateKey,
  jakartaDateLabel,
  jakartaHour,
  jakartaWeekday,
  rupiah,
} from "@/lib/utils";
import type {
  Ingredient,
  MenuItem,
  SaleRecord,
  StoreSnapshot,
} from "@/types/racik";

export interface GeminiFunctionDeclaration {
  name: string;
  description: string;
  parameters: {
    type: "OBJECT";
    properties: Record<
      string,
      {
        type: "STRING" | "NUMBER" | "INTEGER" | "BOOLEAN";
        description: string;
        enum?: string[];
      }
    >;
    required?: string[];
  };
}

export interface ChatHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ToolExecutionResult {
  ok: boolean;
  tool: string;
  periodLabel: string;
  isExternalReference: boolean;
  data?: Record<string, unknown>;
  error?: string;
}

export interface AiRawToolResult {
  tool: string;
  data: unknown;
  periodLabel: string;
  isExternalReference: boolean;
}

export interface AiChatResponse {
  answer: string;
  mode: "gemini" | "local-fallback";
  toolsUsed: string[];
  externalReferencesUsed: boolean;
  periodLabel: string;
  rawResults?: AiRawToolResult[];
}

export const TOOL_DECLARATIONS: GeminiFunctionDeclaration[] = [
  {
    name: "get_sales",
    description:
      "Ambil rekap penjualan aktual non-void dari kasir berdasarkan rentang waktu dan pengelompokan (hari, jam, channel, menu, pembayaran, atau hari dalam seminggu).",
    parameters: {
      type: "OBJECT",
      properties: {
        range: {
          type: "STRING",
          description: "Rentang waktu data: today, 7d, 14d, 30d, atau all.",
          enum: ["today", "7d", "14d", "30d", "all"],
        },
        group_by: {
          type: "STRING",
          description:
            "Pengelompokan output: day, hour, channel, menu, payment, atau weekday.",
          enum: ["day", "hour", "channel", "menu", "payment", "weekday"],
        },
      },
      required: ["range", "group_by"],
    },
  },
  {
    name: "get_menu_margins",
    description:
      "Hitung margin, food cost, profit per porsi, volume terjual, dan kontribusi laba per menu berdasarkan transaksi sale_items dan HPP Average.",
    parameters: {
      type: "OBJECT",
      properties: {
        sort: {
          type: "STRING",
          description:
            "Urutan hasil: profit_desc, margin_asc, margin_desc, atau sold_desc.",
          enum: ["profit_desc", "margin_asc", "margin_desc", "sold_desc"],
        },
      },
      required: ["sort"],
    },
  },
  {
    name: "get_stock_status",
    description:
      "Periksa status seluruh bahan baku: sisa stok, estimasi hari habis, ROP, bahan kritis/habis, saran jumlah belanja, dan antrean verifikasi stok minus.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "get_cashflow",
    description:
      "Ambil ringkasan laba rugi, arus kas metode langsung, utang supplier belum lunas, dan perbandingan minggu ini vs minggu sebelumnya.",
    parameters: {
      type: "OBJECT",
      properties: {
        range: {
          type: "STRING",
          description: "Rentang waktu: today, 7d, 14d, 30d, atau all.",
          enum: ["today", "7d", "14d", "30d", "all"],
        },
      },
      required: ["range"],
    },
  },
  {
    name: "simulate_price",
    description:
      "Simulasikan harga jual atau target margin untuk satu menu tertentu memakai HPP Average aktual dan dampak laba terhadap volume histori.",
    parameters: {
      type: "OBJECT",
      properties: {
        menu_name_or_id: {
          type: "STRING",
          description: "Nama menu atau ID menu yang akan disimulasikan.",
        },
        target_margin_or_price: {
          type: "NUMBER",
          description:
            "Jika <= 95 dianggap target margin (%), jika > 100 dianggap target harga jual (Rupiah).",
        },
      },
      required: ["menu_name_or_id", "target_margin_or_price"],
    },
  },
  {
    name: "get_financial_statements",
    description:
      "Hasilkan 3 laporan SAK EMKM lengkap: Laporan Laba Rugi, Laporan Arus Kas Metode Langsung (Operasi, Investasi, Pendanaan), dan Neraca Ringkas.",
    parameters: {
      type: "OBJECT",
      properties: {
        range: {
          type: "STRING",
          description: "Rentang periode: today, 7d, 14d, 30d, atau all.",
          enum: ["today", "7d", "14d", "30d", "all"],
        },
      },
      required: ["range"],
    },
  },
  {
    name: "get_cashflow_forecast",
    description:
      "Prediksi arus kas 7, 14, atau 30 hari ke depan termasuk potensi cash crunch, budget restock aman, batas aman Prive pemilik, dan opsi konsultan.",
    parameters: {
      type: "OBJECT",
      properties: {
        horizon_days: {
          type: "INTEGER",
          description: "Horizon prediksi hari ke depan: 7, 14, atau 30.",
        },
      },
      required: ["horizon_days"],
    },
  },
  {
    name: "get_inventory_valuation",
    description:
      "Hitung valuasi persediaan bahan baku dengan Moving Weighted Average, paritas dengan akun GL 1300, dan jumlah verifikasi nota/opname yang terbuka.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "simulate_cost_change",
    description:
      "Simulasikan dampak kenaikan atau penurunan harga satu bahan baku (% perubahan) terhadap HPP semua menu terkait, margin, dan laba bulanan.",
    parameters: {
      type: "OBJECT",
      properties: {
        ingredient_name_or_id: {
          type: "STRING",
          description: "Nama atau ID bahan baku (misal: Susu UHT, Kopi blend).",
        },
        pct_change: {
          type: "NUMBER",
          description: "Persentase perubahan biaya bahan (contoh: 10 untuk +10%, -5 untuk -5%).",
        },
      },
      required: ["ingredient_name_or_id", "pct_change"],
    },
  },
  {
    name: "lookup_market_price",
    description:
      "Referensi eksternal kisaran harga pasar UMKM F&B Indonesia untuk pembanding harga jual menu atau harga beli bahan baku. Wajib ditimbang terhadap HPP internal, volume, margin, dan arus kas toko.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: {
          type: "STRING",
          description: "Nama menu atau bahan baku yang dicari kisaran harga pasarnya.",
        },
        city: {
          type: "STRING",
          description: "Kota/daerah usaha (opsional, misal Bandung, Jakarta).",
        },
      },
      required: ["query"],
    },
  },
];

const WEEKDAY_NAMES = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

function formatSignedDelta(amount: number): string {
  if (amount > 0) return `+${rupiah(amount)}`;
  if (amount < 0) return `-${rupiah(Math.abs(amount))}`;
  return rupiah(0);
}

export function resolveSnapshotAnchorDate(snapshot: StoreSnapshot): string {
  let latest = "";
  for (const s of snapshot.sales) {
    const k = jakartaDateKey(s.occurredAt);
    if (k > latest) latest = k;
  }
  if (snapshot.demo) {
    for (const j of snapshot.journals) {
      const k = jakartaDateKey(j.occurredAt);
      if (k > latest) latest = k;
    }
    if (latest) return latest;
  }
  const today = jakartaDateKey();
  return latest && latest > today ? latest : snapshot.demo && latest ? latest : today;
}

function resolveSnapshotEarliestDate(
  snapshot: StoreSnapshot,
  anchorDate: string,
): string {
  let earliest = anchorDate;
  for (const j of snapshot.journals) {
    const k = jakartaDateKey(j.occurredAt);
    if (k < earliest) earliest = k;
  }
  for (const s of snapshot.sales) {
    const k = jakartaDateKey(s.occurredAt);
    if (k < earliest) earliest = k;
  }
  return earliest;
}

export function resolvePeriodRange(
  snapshot: StoreSnapshot,
  rawRange?: unknown,
): { startDate: string; endDate: string; periodLabel: string } {
  const anchorDate = resolveSnapshotAnchorDate(snapshot);
  const range = typeof rawRange === "string" ? rawRange.toLowerCase() : "30d";

  if (range === "today" || range === "hari_ini") {
    return {
      startDate: anchorDate,
      endDate: anchorDate,
      periodLabel: `Hari ini (${jakartaDateLabel(anchorDate)})`,
    };
  }
  if (range === "7d" || range === "7_hari") {
    const startDate = addJakartaDays(anchorDate, -6);
    return {
      startDate,
      endDate: anchorDate,
      periodLabel: `7 hari terakhir (${jakartaDateLabel(startDate)} – ${jakartaDateLabel(anchorDate)})`,
    };
  }
  if (range === "14d" || range === "14_hari") {
    const startDate = addJakartaDays(anchorDate, -13);
    return {
      startDate,
      endDate: anchorDate,
      periodLabel: `14 hari terakhir (${jakartaDateLabel(startDate)} – ${jakartaDateLabel(anchorDate)})`,
    };
  }
  if (range === "all" || range === "semua") {
    const startDate = resolveSnapshotEarliestDate(snapshot, anchorDate);
    return {
      startDate,
      endDate: anchorDate,
      periodLabel: `Seluruh periode (${jakartaDateLabel(startDate)} – ${jakartaDateLabel(anchorDate)})`,
    };
  }

  const startDate = addJakartaDays(anchorDate, -29);
  return {
    startDate,
    endDate: anchorDate,
    periodLabel: `30 hari terakhir (${jakartaDateLabel(startDate)} – ${jakartaDateLabel(anchorDate)})`,
  };
}

function activeSalesInRange(
  sales: SaleRecord[],
  startDate: string,
  endDate: string,
): SaleRecord[] {
  return sales.filter((sale) => {
    if (sale.status === "voided" || sale.voidedAt) return false;
    const key = jakartaDateKey(sale.occurredAt);
    return key >= startDate && key <= endDate;
  });
}

function formatPct(value: number, digits = 1): string {
  return `${value.toFixed(digits).replace(".", ",")}%`;
}

const MENU_QUERY_STOPWORDS = new Set([
  "es",
  "hot",
  "ice",
  "iced",
  "menu",
  "minuman",
  "makanan",
  "snack",
  "untuk",
  "yang",
  "harga",
  "jual",
  "pas",
  "dibanding",
  "banding",
  "pasar",
  "simulasi",
  "berapa",
  "apa",
  "dengan",
  "tolong",
  "cek",
  "resep",
  "buat",
  "baru",
  "dan",
  "atau",
  "di",
  "ke",
]);

function findMenuByQuery(
  menus: MenuItem[],
  query: string,
): MenuItem | undefined {
  const clean = query.trim().toLowerCase();
  if (!clean) return undefined;
  const byId = menus.find((m) => m.id.toLowerCase() === clean);
  if (byId) return byId;
  const exactName = menus.find((m) => m.name.toLowerCase() === clean);
  if (exactName) return exactName;

  const includesName = menus
    .filter((m) => m.name.toLowerCase().includes(clean))
    .sort((a, b) => a.name.length - b.name.length)[0];
  if (includesName) return includesName;

  const containedInQuery = menus
    .filter((m) => clean.includes(m.name.toLowerCase()))
    .sort((a, b) => b.name.length - a.name.length)[0];
  if (containedInQuery) return containedInQuery;

  // Require all meaningful query tokens to appear in the menu name so "Kopi Luwak" never matches "Es Kopi Susu Gula Aren".
  const tokens = clean
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !MENU_QUERY_STOPWORDS.has(t));
  if (tokens.length === 0) return undefined;

  return menus
    .filter((menu) => {
      const lower = menu.name.toLowerCase();
      return tokens.every((t) => lower.includes(t));
    })
    .sort((a, b) => a.name.length - b.name.length)[0];
}

function findIngredientByQuery(
  ingredients: Ingredient[],
  query: string,
): Ingredient | undefined {
  const clean = query.trim().toLowerCase();
  if (!clean) return undefined;
  const byId = ingredients.find((i) => i.id.toLowerCase() === clean);
  if (byId) return byId;
  const exactName = ingredients.find((i) => i.name.toLowerCase() === clean);
  if (exactName) return exactName;

  const includesName = ingredients
    .filter((i) => i.name.toLowerCase().includes(clean))
    .sort((a, b) => a.name.length - b.name.length)[0];
  if (includesName) return includesName;

  const containedInQuery = ingredients
    .filter((i) => clean.includes(i.name.toLowerCase()))
    .sort((a, b) => b.name.length - a.name.length)[0];
  if (containedInQuery) return containedInQuery;

  const tokens = clean
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !MENU_QUERY_STOPWORDS.has(t));
  if (tokens.length === 0) return undefined;

  return ingredients
    .filter((ing) => {
      const lower = ing.name.toLowerCase();
      return tokens.every((t) => lower.includes(t));
    })
    .sort((a, b) => a.name.length - b.name.length)[0];
}

interface MarketBenchmarkEntry {
  keywords: string[];
  label: string;
  kind: "menu" | "ingredient";
  unit: string;
  minPrice: number;
  maxPrice: number;
  typicalMarginNote: string;
}

const MARKET_BENCHMARKS: MarketBenchmarkEntry[] = [
  {
    keywords: ["kopi susu", "gula aren", "es kopi susu"],
    label: "Es Kopi Susu Gula Aren",
    kind: "menu",
    unit: "cup 12–16/22 oz",
    minPrice: 18_000,
    maxPrice: 25_000,
    typicalMarginNote: "Tier kedai UMKM umumnya di Rp 18.000–25.000; ojol sering dinaikkan 15–20% untuk tutup MDR.",
  },
  {
    keywords: ["americano"],
    label: "Americano (Hot/Iced)",
    kind: "menu",
    unit: "cup",
    minPrice: 15_000,
    maxPrice: 22_000,
    typicalMarginNote: "Menu kopi hitam margin tinggi (food cost umumnya < 25%).",
  },
  {
    keywords: ["matcha", "matcha latte"],
    label: "Matcha Latte / Strawberry",
    kind: "menu",
    unit: "cup",
    minPrice: 22_000,
    maxPrice: 30_000,
    typicalMarginNote: "Bubuk matcha berkualitas cukup mahal, jaga porsi agar food cost tetap di bawah 38%.",
  },
  {
    keywords: ["manual brew", "v60", "tubruk"],
    label: "Manual Brew / Kopi Tubruk",
    kind: "menu",
    unit: "cup",
    minPrice: 12_000,
    maxPrice: 28_000,
    typicalMarginNote: "Kopi tubruk Rp 10.000–15.000; manual brew single origin Rp 22.000–32.000.",
  },
  {
    keywords: ["cokelat", "chocolate"],
    label: "Cokelat Panas / Es Cokelat",
    kind: "menu",
    unit: "cup",
    minPrice: 18_000,
    maxPrice: 25_000,
    typicalMarginNote: "Segmen non-kopi populer dengan kisaran harga sejajar kopi susu.",
  },
  {
    keywords: ["teh tarik", "lemon tea", "es teh"],
    label: "Minuman Teh Kedai",
    kind: "menu",
    unit: "cup",
    minPrice: 12_000,
    maxPrice: 20_000,
    typicalMarginNote: "Warung makan Rp 5.000–8.000, kedai kopi Rp 14.000–20.000.",
  },
  {
    keywords: ["croissant", "pastry"],
    label: "Croissant Butter / Cokelat",
    kind: "menu",
    unit: "pcs",
    minPrice: 18_000,
    maxPrice: 28_000,
    typicalMarginNote: "Sering dijadikan item bundling dengan kopi; margin lebih tipis dibanding minuman.",
  },
  {
    keywords: ["roti bakar", "banana cake", "brownies", "donat"],
    label: "Snack & Bakery Kedai",
    kind: "menu",
    unit: "porsi",
    minPrice: 12_000,
    maxPrice: 22_000,
    typicalMarginNote: "Cocok untuk menaikkan average basket size bersama minuman utama.",
  },
  {
    keywords: ["nasi goreng", "ayam geprek", "nasi ayam"],
    label: "Menu Makanan Utama Warung/Kafe",
    kind: "menu",
    unit: "porsi",
    minPrice: 18_000,
    maxPrice: 30_000,
    typicalMarginNote: "Food cost makanan berat umumnya 35–45%, lebih tinggi dari minuman.",
  },
  {
    keywords: ["susu uht", "susu"],
    label: "Susu UHT Full Cream",
    kind: "ingredient",
    unit: "liter",
    minPrice: 17_000,
    maxPrice: 21_500,
    typicalMarginNote: "Pembelian karton/grosir biasanya lebih hemat Rp 1.000–2.000/liter dibanding eceran.",
  },
  {
    keywords: ["kopi blend", "arabika", "biji kopi"],
    label: "Biji Kopi Espresso Blend",
    kind: "ingredient",
    unit: "kg",
    minPrice: 165_000,
    maxPrice: 240_000,
    typicalMarginNote: "Harga roastery UMKM lokal bervariasi tergantung rasio arabika/robusta.",
  },
  {
    keywords: ["gula aren"],
    label: "Gula Aren Cair",
    kind: "ingredient",
    unit: "liter",
    minPrice: 22_000,
    maxPrice: 32_000,
    typicalMarginNote: "Perhatikan viskositas & kemurnian untuk konsistensi takaran.",
  },
  {
    keywords: ["cup", "gelas", "kemasan"],
    label: "Cup 22 oz + Lid / Kemasan",
    kind: "ingredient",
    unit: "pcs",
    minPrice: 1_100,
    maxPrice: 2_000,
    typicalMarginNote: "Cetak sablon custom biasanya membutuhkan MOQ 500–1.000 pcs.",
  },
];

function cityPriceMultiplier(city?: string): { factor: number; note: string } {
  const lower = (city ?? "").toLowerCase();
  if (!lower || lower === "—") {
    return { factor: 1, note: "Rata-rata kota besar Indonesia" };
  }
  if (/jakarta|bali|denpasar|tangerang|bekasi/.test(lower)) {
    return {
      factor: 1.08,
      note: `Penyesuaian pasar ${city} (umumnya 5–10% lebih tinggi dari rata-rata nasional)`,
    };
  }
  if (/bandung|surabaya|yogyakarta|semarang|medan/.test(lower)) {
    return { factor: 1, note: `Benchmark pasar UMKM area ${city}` };
  }
  return {
    factor: 0.94,
    note: `Penyesuaian pasar kota ${city} (umumnya sedikit lebih kompetitif)`,
  };
}

export function executeTool(
  name: string,
  args: Record<string, unknown>,
  snapshot: StoreSnapshot,
): ToolExecutionResult {
  const { startDate, endDate, periodLabel } = resolvePeriodRange(
    snapshot,
    args.range,
  );

  switch (name) {
    case "get_sales": {
      const groupBy =
        typeof args.group_by === "string" ? args.group_by : "day";
      const validSales = activeSalesInRange(snapshot.sales, startDate, endDate);

      let totalUnits = 0;
      let grossRevenue = 0;
      let discounts = 0;
      let netRevenue = 0;
      let mdrTotal = 0;
      let netCashIn = 0;
      let cogsTotal = 0;

      const buckets = new Map<
        string,
        { key: string; transactions: number; units: number; revenue: number; cogs: number }
      >();

      const addBucket = (
        key: string,
        units: number,
        revenue: number,
        cogs: number,
        txInc: number,
      ) => {
        const prev = buckets.get(key) ?? {
          key,
          transactions: 0,
          units: 0,
          revenue: 0,
          cogs: 0,
        };
        buckets.set(key, {
          key,
          transactions: prev.transactions + txInc,
          units: prev.units + units,
          revenue: prev.revenue + revenue,
          cogs: prev.cogs + cogs,
        });
      };

      for (const sale of validSales) {
        const saleUnits = sale.items.reduce((s, item) => s + item.qty, 0);
        const saleCogs = sale.items.reduce((s, item) => s + item.cogsTotal, 0);

        totalUnits += saleUnits;
        grossRevenue += sale.subtotal;
        discounts += sale.discount;
        netRevenue += sale.total;
        mdrTotal += sale.mdrAmount;
        netCashIn += sale.netCashIn;
        cogsTotal += saleCogs;

        if (groupBy === "hour") {
          const hour = String(jakartaHour(sale.occurredAt)).padStart(2, "0");
          addBucket(`${hour}.00`, saleUnits, sale.total, saleCogs, 1);
        } else if (groupBy === "channel") {
          addBucket(sale.channel, saleUnits, sale.total, saleCogs, 1);
        } else if (groupBy === "payment") {
          addBucket(sale.paymentMethod, saleUnits, sale.total, saleCogs, 1);
        } else if (groupBy === "weekday") {
          const wd = WEEKDAY_NAMES[jakartaWeekday(sale.occurredAt)] ?? "Senin";
          addBucket(wd, saleUnits, sale.total, saleCogs, 1);
        } else if (groupBy === "menu") {
          const grossLines = sale.items.reduce(
            (s, i) => s + i.unitPrice * i.qty,
            0,
          );
          for (const item of sale.items) {
            const lineGross = item.unitPrice * item.qty;
            const discShare =
              grossLines > 0
                ? Math.round((lineGross / grossLines) * sale.discount)
                : 0;
            addBucket(
              item.name,
              item.qty,
              Math.max(0, lineGross - discShare),
              item.cogsTotal,
              0,
            );
          }
        } else {
          const dKey = jakartaDateKey(sale.occurredAt);
          addBucket(dKey, saleUnits, sale.total, saleCogs, 1);
        }
      }

      const breakdown = [...buckets.values()].sort((a, b) => {
        if (groupBy === "day") return a.key.localeCompare(b.key);
        if (groupBy === "hour") return b.units - a.units;
        return b.revenue - a.revenue;
      });

      return {
        ok: true,
        tool: name,
        periodLabel,
        isExternalReference: false,
        data: {
          groupBy,
          summary: {
            txCount: validSales.length,
            totalUnits,
            grossRevenue,
            discounts,
            netRevenue,
            mdrTotal,
            netCashIn,
            cogsTotal,
            grossProfit: netRevenue - cogsTotal,
          },
          breakdown,
        },
      };
    }

    case "get_menu_margins": {
      const sort =
        typeof args.sort === "string" ? args.sort : "profit_desc";
      const rows = historicalMenuEconomics(
        snapshot.sales,
        snapshot.menus,
        snapshot.settings.minMargin,
      ).map((row) => {
        const recipe = snapshot.recipes[row.menu.id];
        const currentHppInfo = calculateRecipeHpp(recipe, snapshot.ingredients);
        const currentHpp = currentHppInfo.valid
          ? currentHppInfo.hppRounded
          : row.menu.hpp;
        return {
          id: row.menu.id,
          name: row.menu.name,
          category: row.menu.category,
          status: row.menu.status,
          price: row.menu.price,
          currentRecipeHpp: currentHpp,
          historicalAvgHpp: row.hpp,
          marginPct: Number(row.margin.toFixed(1)),
          foodCostPct: Number(row.foodCost.toFixed(1)),
          profitPerUnit: row.profitPerUnit,
          unitsSold: row.unitsSold,
          netRevenue: row.netRevenue,
          totalHpp: row.totalHpp,
          totalProfit: row.totalProfit,
          profitAfterMdr: row.profitAfterMdr,
          contributionPct: Number(row.contributionPct.toFixed(1)),
          healthStatus: row.status,
        };
      });

      rows.sort((a, b) => {
        if (sort === "margin_asc") return a.marginPct - b.marginPct;
        if (sort === "margin_desc") return b.marginPct - a.marginPct;
        if (sort === "sold_desc") return b.unitsSold - a.unitsSold;
        return b.totalProfit - a.totalProfit;
      });

      return {
        ok: true,
        tool: name,
        periodLabel: resolvePeriodRange(snapshot, "all").periodLabel,
        isExternalReference: false,
        data: {
          sort,
          minMarginThreshold: snapshot.settings.minMargin,
          totalMenus: rows.length,
          menus: rows,
        },
      };
    }

    case "get_stock_status": {
      const items = snapshot.ingredients.map((ing) => {
        const status = stockStatus(ing);
        const days = daysLeft(ing);
        const rop = reorderPoint(ing);
        const suggestedQty = suggestedPurchaseQty(ing);
        const estimatedCost = Math.round(suggestedQty * ing.purchasePrice);
        return {
          id: ing.id,
          name: ing.name,
          currentStock: ing.currentStock,
          usageUnit: ing.usageUnit,
          purchaseUnit: ing.purchaseUnit,
          conversionFactor: ing.conversionFactor,
          avgUnitCost: ing.avgUnitCost,
          lastValidAvgCost: ing.lastValidAvgCost,
          purchasePrice: ing.purchasePrice,
          inventoryValue: ing.inventoryValue,
          minStock: ing.minStock,
          reorderPoint: rop,
          daysLeft: days,
          status,
          needsVerification: ing.needsVerification,
          suggestedPurchasePacks: suggestedQty,
          estimatedRestockCost: estimatedCost,
        };
      });

      const priorityRank: Record<string, number> = {
        Habis: 0,
        Kritis: 1,
        Menipis: 2,
        Aman: 3,
      };
      items.sort((a, b) => {
        const rankDiff = priorityRank[a.status] - priorityRank[b.status];
        if (rankDiff !== 0) return rankDiff;
        return (a.daysLeft ?? 999) - (b.daysLeft ?? 999);
      });

      const criticalOrLow = items.filter((i) => i.status !== "Aman");
      const openVerifications = snapshot.verifications.filter(
        (v) => !v.resolvedAt,
      );
      const estimatedRestockTotal = criticalOrLow.reduce(
        (sum, i) => sum + i.estimatedRestockCost,
        0,
      );

      return {
        ok: true,
        tool: name,
        periodLabel: `Posisi stok per ${jakartaDateLabel(resolveSnapshotAnchorDate(snapshot))}`,
        isExternalReference: false,
        data: {
          totalIngredients: items.length,
          criticalCount: criticalOrLow.length,
          negativeStockCount: items.filter((i) => i.currentStock < 0).length,
          openVerificationsCount: openVerifications.length,
          estimatedRestockTotal,
          criticalOrLow,
          items,
          openVerifications,
        },
      };
    }

    case "get_cashflow": {
      const statements = generateFinancialStatements(snapshot, startDate, endDate);
      const anchorDate = resolveSnapshotAnchorDate(snapshot);
      const thisWeekStart = addJakartaDays(anchorDate, -6);
      const prevWeekStart = addJakartaDays(anchorDate, -13);
      const prevWeekEnd = addJakartaDays(anchorDate, -7);

      const thisWeekStmt = generateFinancialStatements(
        snapshot,
        thisWeekStart,
        anchorDate,
      );
      const prevWeekStmt = generateFinancialStatements(
        snapshot,
        prevWeekStart,
        prevWeekEnd,
      );

      const unpaidPurchases = snapshot.purchases
        .filter((p) => p.status === "belum_lunas")
        .map((p) => ({
          id: p.id,
          supplierName: p.supplierName,
          label: p.ingredientName,
          remaining: Math.max(0, p.totalCost - p.paidAmount),
          dueDate: p.dueDate ?? null,
        }));
      const unpaidExpenses = snapshot.expenses
        .filter((e) => e.status === "belum_lunas")
        .map((e) => ({
          id: e.id,
          supplierName: e.supplierName ?? e.category,
          label: e.note,
          remaining: Math.max(0, e.amount - e.paidAmount),
          dueDate: e.dueDate ?? null,
        }));

      return {
        ok: true,
        tool: name,
        periodLabel,
        isExternalReference: false,
        data: {
          incomeStatement: {
            revenueGross: statements.incomeStatement.revenueGross,
            discounts: statements.incomeStatement.discounts,
            revenueNet: statements.incomeStatement.revenueNet,
            cogs: statements.incomeStatement.cogs,
            cogsAdjustment: statements.incomeStatement.cogsAdjustment,
            grossProfit: statements.incomeStatement.grossProfit,
            totalOpex: statements.incomeStatement.totalOpex,
            netProfit: statements.incomeStatement.netProfit,
            marginPct: Number(statements.incomeStatement.marginPct.toFixed(1)),
            foodCostPct: Number(
              statements.incomeStatement.foodCostPct.toFixed(1),
            ),
            unitsSold: statements.incomeStatement.unitsSold,
            bepUnits: statements.incomeStatement.bepUnits,
            bepPerDay: statements.incomeStatement.bepPerDay,
          },
          cashFlow: statements.cashFlowStatement,
          unpaidPayables: {
            total:
              unpaidPurchases.reduce((s, p) => s + p.remaining, 0) +
              unpaidExpenses.reduce((s, e) => s + e.remaining, 0),
            items: [...unpaidPurchases, ...unpaidExpenses],
          },
          weekOverWeek: {
            thisWeek: {
              label: `${jakartaDateLabel(thisWeekStart)} – ${jakartaDateLabel(anchorDate)}`,
              revenueNet: thisWeekStmt.incomeStatement.revenueNet,
              cogs: thisWeekStmt.incomeStatement.cogs + thisWeekStmt.incomeStatement.cogsAdjustment,
              grossProfit: thisWeekStmt.incomeStatement.grossProfit,
              netProfit: thisWeekStmt.incomeStatement.netProfit,
              foodCostPct: Number(
                thisWeekStmt.incomeStatement.foodCostPct.toFixed(1),
              ),
              unitsSold: thisWeekStmt.incomeStatement.unitsSold,
            },
            prevWeek: {
              label: `${jakartaDateLabel(prevWeekStart)} – ${jakartaDateLabel(prevWeekEnd)}`,
              revenueNet: prevWeekStmt.incomeStatement.revenueNet,
              cogs: prevWeekStmt.incomeStatement.cogs + prevWeekStmt.incomeStatement.cogsAdjustment,
              grossProfit: prevWeekStmt.incomeStatement.grossProfit,
              netProfit: prevWeekStmt.incomeStatement.netProfit,
              foodCostPct: Number(
                prevWeekStmt.incomeStatement.foodCostPct.toFixed(1),
              ),
              unitsSold: prevWeekStmt.incomeStatement.unitsSold,
            },
          },
        },
      };
    }

    case "simulate_price": {
      const query =
        typeof args.menu_name_or_id === "string" ? args.menu_name_or_id : "";
      const menu = findMenuByQuery(snapshot.menus, query);
      if (!menu) {
        return {
          ok: false,
          tool: name,
          periodLabel,
          isExternalReference: false,
          error: `Menu "${query}" tidak ditemukan di daftar menu toko.`,
        };
      }

      const recipe = snapshot.recipes[menu.id];
      const hppInfo = calculateRecipeHpp(recipe, snapshot.ingredients);
      const currentHpp = hppInfo.valid ? hppInfo.hppRounded : menu.hpp;
      const rawTarget = Number(args.target_margin_or_price);
      const targetVal = Number.isFinite(rawTarget) && rawTarget > 0
        ? rawTarget
        : snapshot.settings.targetMargin;

      const isTargetMargin = targetVal <= 100;
      const marginPctTarget = isTargetMargin
        ? targetVal < 1
          ? targetVal * 100
          : targetVal
        : null;
      const simulatedPrice =
        marginPctTarget !== null
          ? priceForMargin(
              currentHpp,
              marginPctTarget,
              snapshot.settings.priceRounding,
            )
          : Math.round(targetVal);

      const actualMargin = marginPercent(simulatedPrice, currentHpp);
      const currentMargin = marginPercent(menu.price, currentHpp);
      const eco = historicalMenuEconomics(
        snapshot.sales,
        [menu],
        snapshot.settings.minMargin,
      )[0];
      const units30d = eco?.unitsSold ?? 0;
      const ojolMdr = snapshot.settings.defaultChannelMdr.Ojol ?? 20;
      const ojolNetPrice = Math.round(simulatedPrice * (1 - ojolMdr / 100));

      return {
        ok: true,
        tool: name,
        periodLabel,
        isExternalReference: false,
        data: {
          menuId: menu.id,
          menuName: menu.name,
          currentHpp,
          currentPrice: menu.price,
          currentMarginPct: Number(currentMargin.toFixed(1)),
          currentProfitPerUnit: menu.price - currentHpp,
          simulatedPrice,
          simulatedMarginPct: Number(actualMargin.toFixed(1)),
          simulatedFoodCostPct: Number(
            foodCostPercent(simulatedPrice, currentHpp).toFixed(1),
          ),
          simulatedProfitPerUnit: simulatedPrice - currentHpp,
          ojolMdrPct: ojolMdr,
          ojolNetProfitPerUnit: ojolNetPrice - currentHpp,
          historicalUnitsSold: units30d,
          projectedProfitDelta: (simulatedPrice - menu.price) * units30d,
          scenarios: {
            ekonomis45: priceForMargin(
              currentHpp,
              45,
              snapshot.settings.priceRounding,
            ),
            standar: priceForMargin(
              currentHpp,
              snapshot.settings.targetMargin,
              snapshot.settings.priceRounding,
            ),
            premium70: priceForMargin(
              currentHpp,
              70,
              snapshot.settings.priceRounding,
            ),
          },
        },
      };
    }

    case "get_financial_statements": {
      const statements = generateFinancialStatements(snapshot, startDate, endDate);
      return {
        ok: true,
        tool: name,
        periodLabel,
        isExternalReference: false,
        data: {
          incomeStatement: statements.incomeStatement,
          cashFlowStatement: statements.cashFlowStatement,
          balanceSheet: statements.balanceSheet,
          journalCount: snapshot.journals.length,
        },
      };
    }

    case "get_cashflow_forecast": {
      const rawDays = Number(args.horizon_days);
      const horizonDays: 7 | 14 | 30 =
        rawDays === 7 || rawDays === 14 || rawDays === 30
          ? rawDays
          : rawDays > 21
            ? 30
            : rawDays <= 10
              ? 7
              : 14;
      const forecast = forecastCashflow(snapshot, horizonDays);
      return {
        ok: true,
        tool: name,
        periodLabel: `Prediksi ${horizonDays} hari dari ${jakartaDateLabel(forecast.asOfDate)}`,
        isExternalReference: false,
        data: {
          horizonDays: forecast.horizonDays,
          asOfDate: forecast.asOfDate,
          startingCash: forecast.startingCash,
          endingCash: forecast.endingCash,
          minProjectedCash: forecast.minProjectedCash,
          safetyBuffer: forecast.safetyBuffer,
          cashCrunchWarning: forecast.cashCrunchWarning,
          safeRestockBudget: forecast.safeRestockBudget,
          safePriveLimit: forecast.safePriveLimit,
          usedExpenseFallback: forecast.usedExpenseFallback,
          options: forecast.options,
          dailySeries: forecast.dailySeries,
        },
      };
    }

    case "get_inventory_valuation": {
      let totalInventoryValue = 0;
      const items = snapshot.ingredients.map((ing) => {
        totalInventoryValue += ing.inventoryValue;
        return {
          id: ing.id,
          name: ing.name,
          currentStock: ing.currentStock,
          usageUnit: ing.usageUnit,
          avgUnitCost: ing.avgUnitCost,
          lastValidAvgCost: ing.lastValidAvgCost,
          effectiveUnitCost: effectiveUnitCost(ing),
          inventoryValue: ing.inventoryValue,
          needsVerification: ing.needsVerification,
        };
      });

      let gl1300Balance = 0;
      for (const entry of snapshot.journals) {
        for (const line of entry.lines) {
          if (line.accountCode === "1300") {
            gl1300Balance += line.debit - line.credit;
          }
        }
      }

      const openVerifications = snapshot.verifications.filter(
        (v) => !v.resolvedAt,
      );

      return {
        ok: true,
        tool: name,
        periodLabel: `Valuasi Moving Weighted Average per ${jakartaDateLabel(resolveSnapshotAnchorDate(snapshot))}`,
        isExternalReference: false,
        data: {
          totalInventoryValue,
          gl1300Balance,
          parityDelta: gl1300Balance - totalInventoryValue,
          openVerificationsCount: openVerifications.length,
          items,
        },
      };
    }

    case "simulate_cost_change": {
      const query =
        typeof args.ingredient_name_or_id === "string"
          ? args.ingredient_name_or_id
          : "";
      const pctChange = Number(args.pct_change);
      if (!Number.isFinite(pctChange)) {
        return {
          ok: false,
          tool: name,
          periodLabel,
          isExternalReference: false,
          error: "Persentase perubahan biaya tidak valid.",
        };
      }

      const ing = findIngredientByQuery(snapshot.ingredients, query);
      if (!ing) {
        return {
          ok: false,
          tool: name,
          periodLabel,
          isExternalReference: false,
          error: `Bahan "${query}" tidak ditemukan di master stok.`,
        };
      }

      const oldUnitCost = effectiveUnitCost(ing);
      const factor = 1 + pctChange / 100;
      const newUnitCost = Math.max(0, Math.round(oldUnitCost * factor * 10_000) / 10_000);
      const simulatedIngredients: Ingredient[] = snapshot.ingredients.map((item) =>
        item.id === ing.id
          ? {
              ...item,
              avgUnitCost: item.currentStock > 0 ? newUnitCost : item.avgUnitCost,
              lastValidAvgCost: newUnitCost,
            }
          : item,
      );

      const ecoByMenu = new Map(
        historicalMenuEconomics(
          snapshot.sales,
          snapshot.menus,
          snapshot.settings.minMargin,
        ).map((row) => [row.menu.id, row]),
      );

      const affectedMenus = snapshot.menus
        .filter((menu) =>
          snapshot.recipes[menu.id]?.lines.some(
            (line) => line.ingredientId === ing.id,
          ),
        )
        .map((menu) => {
          const recipe = snapshot.recipes[menu.id];
          const oldHppInfo = calculateRecipeHpp(recipe, snapshot.ingredients);
          const newHppInfo = calculateRecipeHpp(recipe, simulatedIngredients);
          const oldHpp = oldHppInfo.valid ? oldHppInfo.hppRounded : menu.hpp;
          const newHpp = newHppInfo.valid ? newHppInfo.hppRounded : menu.hpp;
          const oldMargin = marginPercent(menu.price, oldHpp);
          const newMargin = marginPercent(menu.price, newHpp);
          const unitsSold = ecoByMenu.get(menu.id)?.unitsSold ?? 0;
          const profitImpact = (oldHpp - newHpp) * unitsSold;
          const suggestedPrice = priceForMargin(
            newHpp,
            snapshot.settings.targetMargin,
            snapshot.settings.priceRounding,
          );
          return {
            menuId: menu.id,
            menuName: menu.name,
            price: menu.price,
            oldHpp,
            newHpp,
            hppDelta: newHpp - oldHpp,
            oldMarginPct: Number(oldMargin.toFixed(1)),
            newMarginPct: Number(newMargin.toFixed(1)),
            unitsSold,
            monthlyProfitImpact: profitImpact,
            suggestedPriceForTargetMargin: suggestedPrice,
          };
        })
        .sort((a, b) => b.unitsSold - a.unitsSold);

      const totalProfitImpact = affectedMenus.reduce(
        (sum, m) => sum + m.monthlyProfitImpact,
        0,
      );

      return {
        ok: true,
        tool: name,
        periodLabel,
        isExternalReference: false,
        data: {
          ingredientId: ing.id,
          ingredientName: ing.name,
          usageUnit: ing.usageUnit,
          purchaseUnit: ing.purchaseUnit,
          pctChange,
          oldUnitCost,
          newUnitCost,
          oldPurchasePriceRef: ing.purchasePrice,
          simulatedPurchasePriceRef: Math.round(ing.purchasePrice * factor),
          affectedMenuCount: affectedMenus.length,
          totalMonthlyProfitImpact: totalProfitImpact,
          affectedMenus,
        },
      };
    }

    case "lookup_market_price": {
      const query = typeof args.query === "string" ? args.query.trim() : "";
      const city =
        typeof args.city === "string" && args.city.trim()
          ? args.city.trim()
          : snapshot.settings.city;
      const lower = query.toLowerCase();
      const { factor, note: cityNote } = cityPriceMultiplier(city);

      const matches = MARKET_BENCHMARKS.filter((entry) =>
        entry.keywords.some((kw) => lower.includes(kw) || kw.includes(lower)),
      );

      const roundedStep = 500;
      const roundBench = (v: number) =>
        Math.round((v * factor) / roundedStep) * roundedStep;

      const results =
        matches.length > 0
          ? matches.map((m) => ({
              label: m.label,
              kind: m.kind,
              unit: m.unit,
              minMarketPrice: roundBench(m.minPrice),
              maxMarketPrice: roundBench(m.maxPrice),
              note: m.typicalMarginNote,
            }))
          : [
              {
                label: query || "Menu/Bahan F&B UMKM",
                kind: "menu",
                unit: "porsi",
                minMarketPrice: roundBench(15_000),
                maxMarketPrice: roundBench(28_000),
                note: "Kisaran umum minuman/makanan kafe UMKM Indonesia (benchmark kategori umum).",
              },
            ];

      return {
        ok: true,
        tool: name,
        periodLabel: `Referensi eksternal UMKM F&B (${city && city !== "—" ? city : "Indonesia"})`,
        isExternalReference: true,
        data: {
          isExternalReference: true,
          sourceLabel: "Benchmark Harga Pasar UMKM F&B Indonesia (Referensi Eksternal)",
          cityNote,
          results,
          instruction:
            "ANGKA INI ADALAH REFERENSI EKSTERNAL (bukan catatan kasir/stok toko). Timbang bersama HPP Average internal, volume penjualan aktual, target margin, dan kondisi arus kas sebelum menentukan harga.",
        },
      };
    }

    default:
      return {
        ok: false,
        tool: name,
        periodLabel,
        isExternalReference: false,
        error: `Tool "${name}" tidak dikenali.`,
      };
  }
}

const OFF_DOMAIN_PATTERNS: RegExp[] = [
  /\b(politik|presiden|pemilu|pilkada|partai|parlemen|dpr|menteri)\b/i,
  /\b(saham|ihsg|crypto|kripto|bitcoin|ethereum|nft|forex)\b/i,
  /\b(coding|koding|javascript|python|typescript|algoritma)\b/i,
  /\b(piala dunia|skor pertandingan|sepak bola|timnas|olimpiade|motogp|formula 1|klasemen liga)\b/i,
  /\b(zodiak|ramalan|horoskop|shio|tarot|primbon)\b/i,
  /\b(cuaca|prakiraan hujan|gempa|berita hari ini|gosip|selebriti|drakor)\b/i,
  /\b(meretas|retas|hack(?:ing|er)?|bobol|crack(?:ing)?|phishing|ddos|exploit|malware|ransomware|curi data|sabotase|cuci uang|palsukan pajak)\b/i,
];

function extractCandidateItemFromPricingQuestion(question: string): string | null {
  const patterns = [
    /(?:harga jual|simulasi harga|harga pasar)\s+(?:yang pas\s+)?(?:untuk|menu|produk)?\s*([a-z0-9\s-]+?)(?=\s+(?:dibanding|dengan|vs|di|target|sebesar|rp)\b|\s*(?:\d+%|[?!.,]|$))/i,
    /(?:banding(?:kan)?\s+harga\s+(?:jual\s+)?)(?:untuk|menu|produk)?\s*([a-z0-9\s-]+?)(?=\s+(?:dibanding|dengan|vs|di|harga pasar|pasar|rp)\b|\s*(?:\d+%|[?!.,]|$))/i,
    /(?:untuk|menu|produk)\s+([a-z0-9\s-]+?)(?=\s+(?:dibanding|dengan|vs|harga pasar|target|di|rp)\b|\s*(?:\d+%|[?!.,]|$))/i,
    /(?:^|\s)harga\s+(?:jual\s+)?([a-z0-9\s-]+?)(?=\s+(?:dibanding|dengan|vs|harga pasar|pasar|target)\b|\s*(?:\d+%|[?!.,]|$))/i,
  ];

  const genericPhrases = new Set([
    "menu",
    "menu baru",
    "produk baru",
    "menu ini",
    "menu saya",
    "semua menu",
    "harga pasar",
    "harga jual",
    "harga",
    "pasar",
    "kompetitor",
  ]);

  for (const re of patterns) {
    const match = question.match(re);
    if (!match?.[1]) continue;
    const candidate = match[1].trim().replace(/\s+/g, " ");
    const lower = candidate.toLowerCase();
    if (candidate.length >= 3 && !genericPhrases.has(lower)) {
      return candidate;
    }
  }
  return null;
}

function extractCandidateIngredientFromCostQuestion(question: string): string | null {
  const patterns = [
    /harga\s+(?:bahan\s+)?([a-z0-9\s-]+?)\s+(?:naik|turun|berubah)/i,
    /(?:kenaikan|penurunan)\s+harga\s+(?:bahan\s+)?([a-z0-9\s-]+?)(?=\s*(?:\d|%|[?!.,]|$))/i,
    /simulasi\s+(?:biaya|harga)\s+bahan\s+([a-z0-9\s-]+?)(?=\s+(?:naik|turun)\b|\s*(?:\d|%|[?!.,]|$))/i,
  ];

  for (const re of patterns) {
    const match = question.match(re);
    if (match?.[1]) {
      const candidate = match[1].trim().replace(/\s+/g, " ");
      if (candidate.length >= 2) return candidate;
    }
  }
  return null;
}

const BUSINESS_DOMAIN_WORDS = [
  "menu",
  "kopi",
  "matcha",
  "roti",
  "croissant",
  "harga",
  "margin",
  "hpp",
  "untung",
  "laba",
  "rugi",
  "omzet",
  "penjualan",
  "jual",
  "terjual",
  "ramai",
  "jam",
  "stok",
  "bahan",
  "beli",
  "belanja",
  "restock",
  "susu",
  "gula",
  "kas",
  "arus kas",
  "cashflow",
  "cash flow",
  "prediksi",
  "forecast",
  "crunch",
  "prive",
  "modal",
  "utang",
  "tempo",
  "neraca",
  "laporan",
  "sak emkm",
  "jurnal",
  "bep",
  "pasar",
  "kompetitor",
  "ojol",
  "mdr",
  "opname",
  "waste",
  "susut",
  "biaya",
  "pengeluaran",
  "keuangan",
  "minggu",
  "bulan",
  "simulasi",
  "naik",
  "turun",
  "promo",
  "diskon",
];

function insufficientChecklist(items: string[], periodLabel: string): AiChatResponse {
  return {
    answer: `Data belum cukup untuk menghitung jawaban yang akurat dari catatan toko.\n\nChecklist data yang perlu dilengkapi:\n${items
      .map((item) => `• ${item}`)
      .join("\n")}\n\nSetelah dilengkapi, tanyakan kembali agar saya bisa membaca angka riilnya.\n\nPeriode: ${periodLabel}\nSumber: validasi kelengkapan data toko`,
    mode: "local-fallback",
    toolsUsed: [],
    externalReferencesUsed: false,
    periodLabel,
  };
}

function inferMenuFromHistory(
  snapshot: StoreSnapshot,
  history?: ChatHistoryMessage[],
): MenuItem | undefined {
  if (!history || history.length === 0) return undefined;
  for (let i = history.length - 1; i >= 0; i--) {
    const text = history[i].content.toLowerCase();
    const matched = snapshot.menus.find((m) =>
      text.includes(m.name.toLowerCase()),
    );
    if (matched) return matched;
  }
  return undefined;
}

function inferIngredientFromHistory(
  snapshot: StoreSnapshot,
  history?: ChatHistoryMessage[],
): Ingredient | undefined {
  if (!history || history.length === 0) return undefined;
  for (let i = history.length - 1; i >= 0; i--) {
    const text = history[i].content.toLowerCase();
    const matched = snapshot.ingredients.find((ing) =>
      text.includes(ing.name.toLowerCase()),
    );
    if (matched) return matched;
  }
  return undefined;
}

function extractTargetPriceOrMargin(question: string): number | null {
  const pctMatch = question.match(/(\d+(?:[.,]\d+)?)\s*%/);
  if (pctMatch) {
    return Number(pctMatch[1].replace(",", "."));
  }
  const rbMatch = question.match(/(?:rp\s*)?(\d+(?:[.,]\d+)?)\s*(?:rb|ribu)/i);
  if (rbMatch) {
    return Math.round(Number(rbMatch[1].replace(",", ".")) * 1000);
  }
  const rpMatch = question.match(/(?:rp\s*)(\d{1,3}(?:[.,]\d{3})+|\d{4,6})/i);
  if (rpMatch) {
    return Number(rpMatch[1].replace(/[.,]/g, ""));
  }
  return null;
}

function extractHorizonDays(question: string): 7 | 14 | 30 {
  if (/\b7\s*hari\b|\bseminggu\b/.test(question)) return 7;
  if (/\b30\s*hari\b|\bsebulan\b|\b1\s*bulan\b/.test(question)) return 30;
  return 14;
}

export function sanitizeToolDataForCashier(
  toolName: string,
  data: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!data || typeof data !== "object") return undefined;
  const obj = data;

  if (toolName === "get_sales") {
    const rawSummary = (obj.summary as Record<string, unknown> | undefined) ?? {};
    const rawBreakdown = Array.isArray(obj.breakdown)
      ? (obj.breakdown as Array<Record<string, unknown>>)
      : [];
    return {
      groupBy: obj.groupBy,
      summary: {
        txCount: Number(rawSummary.txCount ?? 0),
        totalUnits: Number(rawSummary.totalUnits ?? 0),
      },
      breakdown: rawBreakdown.map((b) => ({
        key: b.key,
        transactions: Number(b.transactions ?? 0),
        units: Number(b.units ?? 0),
      })),
    };
  }

  if (toolName === "get_stock_status") {
    const stripItem = (item: Record<string, unknown>) => ({
      id: item.id,
      name: item.name,
      currentStock: item.currentStock,
      usageUnit: item.usageUnit,
      purchaseUnit: item.purchaseUnit,
      conversionFactor: item.conversionFactor,
      minStock: item.minStock,
      reorderPoint: item.reorderPoint,
      daysLeft: item.daysLeft,
      status: item.status,
      needsVerification: item.needsVerification,
      suggestedPurchasePacks: item.suggestedPurchasePacks,
    });
    const rawCritical = Array.isArray(obj.criticalOrLow)
      ? (obj.criticalOrLow as Array<Record<string, unknown>>)
      : [];
    const rawItems = Array.isArray(obj.items)
      ? (obj.items as Array<Record<string, unknown>>)
      : [];
    return {
      totalIngredients: obj.totalIngredients,
      criticalCount: obj.criticalCount,
      negativeStockCount: obj.negativeStockCount,
      openVerificationsCount: obj.openVerificationsCount,
      criticalOrLow: rawCritical.map(stripItem),
      items: rawItems.map(stripItem),
    };
  }

  return undefined;
}

function computeLocalFallbackAnswer(
  question: string,
  snapshot: StoreSnapshot,
  history: ChatHistoryMessage[] | undefined,
  onToolResult: (result: ToolExecutionResult) => void,
  cashierOperational = false,
): AiChatResponse {
  const lower = question.trim().toLowerCase();
  const { periodLabel } = resolvePeriodRange(snapshot, "30d");
  const toolsUsed: string[] = [];
  let externalReferencesUsed = false;

  const call = (tool: string, args: Record<string, unknown> = {}) => {
    if (!toolsUsed.includes(tool)) toolsUsed.push(tool);
    if (tool === "lookup_market_price") externalReferencesUsed = true;
    const rawResult = executeTool(tool, args, snapshot);
    const result: ToolExecutionResult = cashierOperational
      ? {
          ...rawResult,
          data: sanitizeToolDataForCashier(tool, rawResult.data),
        }
      : rawResult;
    onToolResult(result);
    return result;
  };

  if (OFF_DOMAIN_PATTERNS.some((pattern) => pattern.test(lower))) {
    return {
      answer:
        "Maaf ya, saya cuma bisa bantu hal-hal seputar usaha dan toko kamu — seperti menu paling untung, stok bahan, jam ramai, sampai kondisi kas. Ada yang mau dicek dari toko hari ini?",
      mode: "local-fallback",
      toolsUsed: [],
      externalReferencesUsed: false,
      periodLabel,
    };
  }

  const isGreetingOrPing =
    /^(halo|hai|hi|hello|hey|p|tes|test|cek|selamat|pagi|siang|sore|malam|assalamualaikum|apa kabar)\b/.test(
      lower,
    ) && lower.length <= 40;
  if (isGreetingOrPing) {
    return {
      answer: cashierOperational
        ? `Halo! Siap bantu operasional ${snapshot.settings.name}. Mau cek bahan yang mulai menipis atau jam paling ramai di kasir?`
        : `Halo! Siap bantu untuk ${snapshot.settings.name}. Mau cek menu yang paling untung, bahan yang perlu dibeli, atau kondisi kas toko hari ini?`,
      mode: "local-fallback",
      toolsUsed: [],
      externalReferencesUsed: false,
      periodLabel,
    };
  }

  const isThanksOrAck =
    /^(terima kasih|makasih|thanks|thank you|thx|oke|ok|okey|siap|sip|mantap|paham|baik|noted|bagus|keren)\b/.test(
      lower,
    ) && lower.length <= 40;
  if (isThanksOrAck) {
    return {
      answer:
        "Sama-sama! Kalau ada yang mau dicek lagi soal menu, stok, atau uang masuk-keluar toko, langsung tulis saja ya.",
      mode: "local-fallback",
      toolsUsed: [],
      externalReferencesUsed: false,
      periodLabel,
    };
  }

  const isHelpQuery =
    /(bisa bantu apa|kamu bisa apa|bisa apa saja|fitur apa|cara pakai|bantuan|contoh pertanyaan)/.test(
      lower,
    );
  if (isHelpQuery) {
    return {
      answer: cashierOperational
        ? `Saya bisa bantu hal operasional harian di ${snapshot.settings.name}:\n\n• Cek bahan baku yang hampir habis atau stoknya minus\n• Lihat jam paling ramai dan menu yang paling sering dipesan\n\nTinggal tanya pakai bahasa santai saja, misalnya: "Bahan apa yang perlu dicek hari ini?"`
        : `Saya bisa bantu cek kondisi ${snapshot.settings.name} dari catatan tokomu:\n\n• Menu mana yang paling untung dan mana yang marginnya tipis\n• Bahan apa yang perlu dibeli besok\n• Simulasi kalau harga bahan naik atau mau ubah harga jual\n• Ringkasan laba rugi, arus kas, dan perkiraan kas beberapa hari ke depan\n\nLangsung tanya pakai bahasa sehari-hari saja ya!`,
      mode: "local-fallback",
      toolsUsed: [],
      externalReferencesUsed: false,
      periodLabel,
    };
  }

  const hasKnownMenuOrIng =
    snapshot.menus.some((m) => lower.includes(m.name.toLowerCase())) ||
    snapshot.ingredients.some((i) => lower.includes(i.name.toLowerCase()));

  if (
    !hasKnownMenuOrIng &&
    !BUSINESS_DOMAIN_WORDS.some((w) => lower.includes(w))
  ) {
    return {
      answer: cashierOperational
        ? "Saya belum menangkap maksudnya nih. Kamu bisa tanya soal sisa stok bahan yang menipis atau jam ramai toko ya."
        : "Saya belum menangkap bagian mana dari toko yang mau dicek nih. Kamu bisa tanya pakai bahasa santai, misalnya:\n\n• Menu apa yang paling untung bulan ini?\n• Bahan apa yang perlu dibeli besok?\n• Kondisi kas 14 hari ke depan aman nggak?",
      mode: "local-fallback",
      toolsUsed: [],
      externalReferencesUsed: false,
      periodLabel,
    };
  }

  if (snapshot.menus.length === 0 && snapshot.ingredients.length === 0) {
    return insufficientChecklist(
      [
        "Tambahkan minimal 1 bahan baku di halaman Stok",
        "Tambahkan minimal 1 menu beserta resep dan harga jual di halaman Menu & Resep",
        "Catat transaksi penjualan di Kasir agar omzet, margin, dan arus kas dapat dianalisis",
      ],
      periodLabel,
    );
  }

  const activeSales = snapshot.sales.filter(
    (s) => s.status !== "voided" && !s.voidedAt,
  );

  // Strict operational-only branch for Cashier accounts (never calls financial/profit/margin/valuation tools)
  if (cashierOperational) {
    if (/(jam|ramai|sepi|channel|ojol|dine in|take away|pembayaran|qris|puncak)/.test(lower)) {
      if (activeSales.length === 0) {
        return insufficientChecklist(
          [
            "Catat minimal 1 transaksi penjualan di Kasir",
            "Catat transaksi di beberapa jam berbeda agar pola jam ramai terlihat",
          ],
          periodLabel,
        );
      }

      const groupBy = /(channel|ojol|dine|take)/.test(lower)
        ? "channel"
        : /(pembayaran|qris|tunai|kartu)/.test(lower)
          ? "payment"
          : "hour";
      const salesRes = call("get_sales", { range: "30d", group_by: groupBy });
      const d = salesRes.data as Record<string, unknown>;
      const summary = d.summary as Record<string, number>;
      const breakdown = (d.breakdown as Array<Record<string, unknown>>) ?? [];

      if (groupBy === "hour" && breakdown.length > 0) {
        const peak = breakdown[0];
        const second = breakdown[1];
        const quiet = breakdown[breakdown.length - 1];
        return {
          answer: `Pola jam operasional toko (${summary.txCount} transaksi, ${summary.totalUnits} porsi):\n\n• Jam paling ramai: ${peak.key} (${peak.units} porsi, ${peak.transactions} transaksi).\n${
            second
              ? `• Puncak kedua: ${second.key} (${second.units} porsi, ${second.transactions} transaksi).\n`
              : ""
          }${
            quiet
              ? `• Jam paling lengang: ${quiet.key} (${quiet.units} porsi).`
              : ""
          }\n\nSaran operasional: Siapkan bahan siap saji dan kemasan 30 menit sebelum jam puncak (${peak.key}) agar antrean tetap cepat.\n\nPeriode: ${salesRes.periodLabel}\nSumber: catatan operasional kasir`,
          mode: "local-fallback",
          toolsUsed,
          externalReferencesUsed: false,
          periodLabel: salesRes.periodLabel,
        };
      }

      const rowsText = breakdown
        .map((b) => `• ${b.key}: ${b.transactions} transaksi (${b.units} porsi).`)
        .join("\n");
      return {
        answer: `Rekap volume operasional per ${groupBy === "channel" ? "channel" : "metode bayar"}:\n\n${rowsText}\n\n• Total: ${summary.txCount} transaksi (${summary.totalUnits} porsi).\n\nPeriode: ${salesRes.periodLabel}\nSumber: catatan operasional kasir`,
        mode: "local-fallback",
        toolsUsed,
        externalReferencesUsed: false,
        periodLabel: salesRes.periodLabel,
      };
    }

    const stockRes = call("get_stock_status");
    const sd = stockRes.data as Record<string, unknown>;
    const critical = (sd.criticalOrLow as Array<Record<string, unknown>>) ?? [];
    const lines = critical
      .slice(0, 6)
      .map(
        (item) =>
          `• ${item.name}: sisa ${item.currentStock} ${item.usageUnit} (${item.status}${
            item.daysLeft !== null && item.daysLeft !== undefined
              ? `, estimasi ${item.daysLeft} hari`
              : ""
          })${Number(item.suggestedPurchasePacks) > 0 ? ` — perlu cek restock ~${item.suggestedPurchasePacks} ${item.purchaseUnit}` : ""}.`,
      )
      .join("\n");

    const stockBody =
      critical.length > 0
        ? `Bahan baku yang perlu diperhatikan (${critical.length} item):\n${lines}`
        : `Semua ${sd.totalIngredients} bahan baku saat ini berstatus aman.`;

    return {
      answer: `Ringkasan operasional shift ${snapshot.settings.name} (Mode Kasir):\n\n${stockBody}${
        Number(sd.openVerificationsCount) > 0
          ? `\n• Antrean verifikasi stok minus terbuka: ${sd.openVerificationsCount} item (koordinasikan dengan Admin untuk input nota/opname).`
          : ""
      }\n\nAnda dapat menanyakan status sisa stok bahan baku atau jam ramai operasional.\n\nPeriode: ${stockRes.periodLabel}\nSumber: kartu stok toko`,
      mode: "local-fallback",
      toolsUsed,
      externalReferencesUsed: false,
      periodLabel: stockRes.periodLabel,
    };
  }

  // 1. Forecast / cash crunch / Prive limit / safe restock budget
  if (
    /(prediksi|forecast|crunch|prive|budget restock|arus kas.*hari|kas.*hari ke depan)/.test(
      lower,
    )
  ) {
    if (activeSales.length === 0 && snapshot.journals.length === 0) {
      return insufficientChecklist(
        [
          "Catat modal awal atau saldo kas di Keuangan",
          "Catat beberapa transaksi penjualan agar pola arus masuk harian terbaca",
          "Lengkapi jadwal biaya rutin atau jatuh tempo utang supplier jika ada",
        ],
        periodLabel,
      );
    }

    const horizon = extractHorizonDays(lower);
    const res = call("get_cashflow_forecast", { horizon_days: horizon });
    const d = res.data as Record<string, unknown>;
    const crunch = d.cashCrunchWarning as {
      hasRisk: boolean;
      isCritical: boolean;
      firstCrunchDate: string | null;
      shortfallAmount: number;
    };
    const options = d.options as Array<{
      title: string;
      impactRp: number;
      tradeoff: string;
    }>;

    const riskText = crunch.hasRisk
      ? `Waspada potensi pengetatan kas mulai ${crunch.firstCrunchDate ? jakartaDateLabel(crunch.firstCrunchDate) : "periode ini"} (selisih terhadap buffer aman ${rupiah(crunch.shortfallAmount)}).`
      : `Proyeksi kas tetap di atas buffer aman (${rupiah(Number(d.safetyBuffer))}) sepanjang ${horizon} hari.`;

    const optionLines = options
      .map(
        (opt) =>
          `• ${opt.title} (dampak ±${rupiah(opt.impactRp)})\n  Trade-off: ${opt.tradeoff}`,
      )
      .join("\n");

    return {
      answer: `Proyeksi Arus Kas ${horizon} Hari ke Depan:\n\n• Saldo kas awal: ${rupiah(Number(d.startingCash))} → Proyeksi saldo akhir: ${rupiah(Number(d.endingCash))}.\n• Titik kas terendah: ${rupiah(Number(d.minProjectedCash))} · Buffer aman 3 hari: ${rupiah(Number(d.safetyBuffer))}.\n• ${riskText}\n• Budget restock aman tanpa mengganggu kas: ${rupiah(Number(d.safeRestockBudget))}.\n• Batas aman penarikan Prive pemilik: ${rupiah(Number(d.safePriveLimit))}.\n\nOpsi konsultan untuk dipertimbangkan:\n${optionLines}\n\nPeriode: ${res.periodLabel}\nSumber: prediksi arus kas toko`,
      mode: "local-fallback",
      toolsUsed,
      externalReferencesUsed,
      periodLabel: res.periodLabel,
    };
  }

  // 2. Ingredient cost simulation (e.g. "Kalau harga susu naik 10%, apa dampaknya?")
  const candidateIngredient = extractCandidateIngredientFromCostQuestion(question);
  const asksCostSimulation =
    candidateIngredient !== null ||
    (/(naik|turun|kenaikan|penurunan|simulasi.*bahan|dampak)/.test(lower) &&
      snapshot.ingredients.some(
        (i) =>
          lower.includes(i.name.toLowerCase()) ||
          i.name
            .toLowerCase()
            .split(/\s+/)
            .some((tok) => tok.length > 3 && lower.includes(tok)),
      ));

  if (asksCostSimulation) {
    const matchedIng = candidateIngredient
      ? findIngredientByQuery(snapshot.ingredients, candidateIngredient) ??
        snapshot.ingredients.find(
          (i) =>
            lower.includes(i.name.toLowerCase()) ||
            i.name
              .toLowerCase()
              .split(/\s+/)
              .some(
                (tok) =>
                  tok.length > 3 &&
                  candidateIngredient.toLowerCase().includes(tok),
              ),
        )
      : snapshot.ingredients.find((i) => lower.includes(i.name.toLowerCase())) ??
        snapshot.ingredients.find((i) =>
          i.name
            .toLowerCase()
            .split(/\s+/)
            .some((tok) => tok.length > 3 && lower.includes(tok)),
        ) ??
        inferIngredientFromHistory(snapshot, history);

    if (!matchedIng) {
      const missingName = candidateIngredient ?? "yang dimaksud";
      return {
        answer: `Data belum cukup: Bahan "${missingName}" tidak ditemukan di master Stok toko, sehingga simulasi dampak HPP dan margin tidak dapat dihitung.\n\nChecklist data yang perlu dilengkapi:\n• Tambahkan bahan "${missingName}" di halaman Stok lengkap dengan harga beli dan konversi satuan.\n• Hubungkan bahan tersebut ke resep menu terkait di halaman Menu & Resep.\n\nPeriode: ${periodLabel}\nSumber: validasi master bahan baku`,
        mode: "local-fallback",
        toolsUsed: [],
        externalReferencesUsed: false,
        periodLabel,
      };
    }

    const pctMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*%?/);
    let pct = pctMatch ? Number(pctMatch[1].replace(",", ".")) : 10;
    if (lower.includes("turun") || lower.includes("hemat")) pct = -Math.abs(pct);

    const sim = call("simulate_cost_change", {
      ingredient_name_or_id: matchedIng.id,
      pct_change: pct,
    });
    if (!sim.ok || !sim.data) {
      return insufficientChecklist(
        ["Lengkapi resep menu yang memakai bahan tersebut"],
        periodLabel,
      );
    }

    const d = sim.data as Record<string, unknown>;
    const affected = (d.affectedMenus as Array<Record<string, unknown>>) ?? [];
    if (affected.length === 0) {
      return insufficientChecklist(
        [`Hubungkan bahan ${matchedIng.name} ke minimal 1 resep menu`],
        periodLabel,
      );
    }

    const topLines = affected
      .slice(0, 3)
      .map(
        (m) =>
          `• ${m.menuName}: HPP ${rupiah(Number(m.oldHpp))} → ${rupiah(Number(m.newHpp))} (${formatSignedDelta(Number(m.hppDelta))}), margin ${formatPct(Number(m.oldMarginPct))} → ${formatPct(Number(m.newMarginPct))} (terjual ${m.unitsSold} porsi).`,
      )
      .join("\n");

    const topMenu = affected[0];
    return {
      answer: `Simulasi dampak jika harga ${d.ingredientName} berubah ${pct > 0 ? `+${pct}%` : `${pct}%`}:\n\n• Biaya rata-rata/pakai: ${rupiah(Number(d.oldUnitCost))} → ${rupiah(Number(d.newUnitCost))} per ${d.usageUnit}.\n${topLines}\n• Total dampak laba pada volume histori: ${formatSignedDelta(Number(d.totalMonthlyProfitImpact))}.\n\nOpsi yang bisa Anda pertimbangkan:\n• Opsi A (Sesuaikan harga jual): Naikkan ${topMenu.menuName} ke kisaran ${rupiah(Number(topMenu.suggestedPriceForTargetMargin))} untuk menjaga target margin ${snapshot.settings.targetMargin}%, dengan trade-off perlu komunikasi nilai ke pelanggan.\n• Opsi B (Tahan harga jual & efisiensi): Pertahankan harga saat ini jika margin baru masih aman, sambil negosiasi pembelian karton/tempo ke supplier.\n\nPeriode: ${sim.periodLabel}\nSumber: simulasi biaya bahan & resep`,
      mode: "local-fallback",
      toolsUsed,
      externalReferencesUsed,
      periodLabel: sim.periodLabel,
    };
  }

  // 3. Stock status & restock recommendation
  if (
    /(beli besok|harus dibeli|stok|habis|kritis|restock|verifikasi|nota|opname)/.test(
      lower,
    )
  ) {
    const stockRes = call("get_stock_status");
    const valRes = call("get_inventory_valuation");
    const d = stockRes.data as Record<string, unknown>;
    const critical = (d.criticalOrLow as Array<Record<string, unknown>>) ?? [];
    const valData = valRes.data as Record<string, unknown>;

    const openVerif = Number(d.openVerificationsCount ?? 0);
    const verifNote =
      openVerif > 0
        ? `\n• Ada ${openVerif} antrean "Perlu Verifikasi Nota/Opname" dari transaksi stok minus yang menunggu nota susulan.`
        : "";

    if (critical.length === 0) {
      return {
        answer: `Semua ${d.totalIngredients} bahan baku saat ini berada di atas batas aman ROP.\n\n• Total nilai persediaan Moving Average: ${rupiah(Number(valData.totalInventoryValue))}.${verifNote}\n\nOpsi konsultan: Fokuskan kas pada stok fast-moving menjelang akhir pekan tanpa perlu belanja darurat.\n\nPeriode: ${stockRes.periodLabel}\nSumber: kartu stok bahan baku`,
        mode: "local-fallback",
        toolsUsed,
        externalReferencesUsed,
        periodLabel: stockRes.periodLabel,
      };
    }

    const lines = critical
      .slice(0, 5)
      .map((item) => {
        const days = item.daysLeft as number | null;
        return `• ${item.name} [${item.status}]: sisa ${Number(item.currentStock).toLocaleString("id-ID")} ${item.usageUnit} (${days === null ? "pemakaian belum diisi" : `±${days} hari`}) → saran beli ${item.suggestedPurchasePacks} ${item.purchaseUnit} (±${rupiah(Number(item.estimatedRestockCost))}).`;
      })
      .join("\n");

    return {
      answer: `Prioritas bahan yang perlu disiapkan/dibeli:\n\n${lines}\n\n• Estimasi total belanja restock prioritas: ${rupiah(Number(d.estimatedRestockTotal))}.\n• Total nilai persediaan saat ini: ${rupiah(Number(valData.totalInventoryValue))}.${verifNote}\n\nOpsi konsultan: Jika kas harian sedang ketat, prioritaskan bahan berstatus Kritis/Habis dengan lead time terpanjang terlebih dahulu atau gunakan tempo supplier untuk item bernilai besar.\n\nPeriode: ${stockRes.periodLabel}\nSumber: status stok & kebutuhan belanja`,
      mode: "local-fallback",
      toolsUsed,
      externalReferencesUsed,
      periodLabel: stockRes.periodLabel,
    };
  }

  // 4. Market price comparison & pricing simulation
  if (
    /(harga pasar|banding.*pasar|kompetitor|harga jual|simulasi harga|menu baru|naikkan harga)/.test(
      lower,
    )
  ) {
    const candidateItem = extractCandidateItemFromPricingQuestion(question);
    const directMenuMatch =
      snapshot.menus
        .filter((m) => lower.includes(m.name.toLowerCase()))
        .sort((a, b) => b.name.length - a.name.length)[0] ??
      (candidateItem ? findMenuByQuery(snapshot.menus, candidateItem) : undefined);

    if (candidateItem && !directMenuMatch) {
      const mktRes = call("lookup_market_price", {
        query: candidateItem,
        city: snapshot.settings.city,
      });
      const mktResults =
        ((mktRes.data as Record<string, unknown>)
          ?.results as Array<Record<string, unknown>>) ?? [];
      const bench = mktResults[0];
      const benchLine = bench
        ? `\n• [Referensi Eksternal Pasar — ${snapshot.settings.city !== "—" ? snapshot.settings.city : "UMKM Indonesia"}]: kisaran ${rupiah(Number(bench.minMarketPrice))} – ${rupiah(Number(bench.maxMarketPrice))} per ${bench.unit} (${bench.note}).`
        : "";

      return {
        answer: `Menu "${candidateItem}" belum terdaftar di daftar menu toko Anda, sehingga HPP Average internal dan volume penjualan untuk item ini belum tersedia.${benchLine}\n\nLangkah berikutnya jika ingin menjual "${candidateItem}":\n• Daftarkan "${candidateItem}" di Menu & Resep beserta takaran bahannya agar HPP Average dan simulasi target margin ${snapshot.settings.targetMargin}% bisa dihitung akurat.\n• Pertimbangkan referensi harga pasar eksternal di atas hanya sebagai pembanding awal setelah HPP internal terhitung.\n\nPeriode: ${mktRes.periodLabel}\nSumber: data menu toko & referensi pasar`,
        mode: "local-fallback",
        toolsUsed,
        externalReferencesUsed,
        periodLabel: mktRes.periodLabel,
      };
    }

    const matchedMenu =
      directMenuMatch ??
      inferMenuFromHistory(snapshot, history) ??
      snapshot.menus.find((m) => m.status !== "Nonaktif") ??
      snapshot.menus[0];

    if (!matchedMenu) {
      return insufficientChecklist(
        ["Tambahkan minimal 1 menu dengan resep lengkap terlebih dahulu"],
        periodLabel,
      );
    }

    const targetParam =
      extractTargetPriceOrMargin(lower) ?? snapshot.settings.targetMargin;
    const simRes = call("simulate_price", {
      menu_name_or_id: matchedMenu.id,
      target_margin_or_price: targetParam,
    });
    const mktRes = call("lookup_market_price", {
      query: matchedMenu.name,
      city: snapshot.settings.city,
    });

    const s = simRes.data as Record<string, unknown>;
    const scenarios = s.scenarios as Record<string, number>;
    const mktResults =
      ((mktRes.data as Record<string, unknown>)
        ?.results as Array<Record<string, unknown>>) ?? [];
    const bench = mktResults[0];

    const benchLine = bench
      ? `• [Referensi Eksternal Pasar — ${snapshot.settings.city !== "—" ? snapshot.settings.city : "UMKM Indonesia"}]: kisaran ${rupiah(Number(bench.minMarketPrice))} – ${rupiah(Number(bench.maxMarketPrice))} per ${bench.unit}. (${bench.note})`
      : "";

    return {
      answer: `Simulasi Harga & Perbandingan Pasar untuk ${s.menuName}:\n\nData Internal Toko (Moving Weighted Average):\n• HPP Average aktual: ${rupiah(Number(s.currentHpp))}/porsi · Harga saat ini: ${rupiah(Number(s.currentPrice))} (margin ${formatPct(Number(s.currentMarginPct))}).\n• Volume terjual periode ini: ${s.historicalUnitsSold} porsi.\n• Simulasi target (${targetParam <= 100 ? `margin ${targetParam}%` : `harga ${rupiah(targetParam)}`}): harga ${rupiah(Number(s.simulatedPrice))}, laba ${rupiah(Number(s.simulatedProfitPerUnit))}/porsi (margin ${formatPct(Number(s.simulatedMarginPct))}, food cost ${formatPct(Number(s.simulatedFoodCostPct))}).\n• Laba bersih jika lewat Ojol (MDR ${s.ojolMdrPct}%): ${rupiah(Number(s.ojolNetProfitPerUnit))}/porsi.\n• Opsi paket margin: Ekonomis 45% (${rupiah(scenarios.ekonomis45)}) · Standar ${snapshot.settings.targetMargin}% (${rupiah(scenarios.standar)}) · Premium 70% (${rupiah(scenarios.premium70)}).\n\n${benchLine}\n\nPertimbangan konsultan: Harga pasar eksternal hanya pembanding posisi. Jika menaikkan harga mendekati batas atas pasar, pertimbangkan risiko penurunan volume di segmen sensitif harga atau siapkan varian bundling agar arus kas tetap stabil.\n\nPeriode: ${simRes.periodLabel}\nSumber: simulasi harga & referensi pasar`,
      mode: "local-fallback",
      toolsUsed,
      externalReferencesUsed,
      periodLabel: simRes.periodLabel,
    };
  }

  // 5. Most profitable menu / margin ranking
  if (/(menguntungkan|paling untung|margin|terlaris|menu terbaik|profit)/.test(lower)) {
    const marginRes = call("get_menu_margins", { sort: "profit_desc" });
    const d = marginRes.data as Record<string, unknown>;
    const rows = (d.menus as Array<Record<string, unknown>>) ?? [];

    if (activeSales.length === 0) {
      const topPotential = [...rows].sort(
        (a, b) => Number(b.marginPct) - Number(a.marginPct),
      )[0];
      if (!topPotential) {
        return insufficientChecklist(
          ["Tambahkan minimal 1 menu dengan resep lengkap"],
          periodLabel,
        );
      }
      return {
        answer: `Belum ada penjualan di kasir, sehingga ranking masih berdasarkan margin resep.\n\n• Margin tertinggi saat ini: ${topPotential.name} (HPP ${rupiah(Number(topPotential.currentRecipeHpp))}, harga ${rupiah(Number(topPotential.price))}, margin ${formatPct(Number(topPotential.marginPct))}).\n\nLangkah berikutnya: Catat transaksi di Kasir agar kontribusi laba riil per menu bisa dihitung.\n\nPeriode: ${marginRes.periodLabel}\nSumber: daftar resep & harga menu`,
        mode: "local-fallback",
        toolsUsed,
        externalReferencesUsed,
        periodLabel: marginRes.periodLabel,
      };
    }

    const top = rows[0];
    const runnerUp = rows[1];
    const weak = [...rows]
      .filter((r) => r.status !== "Nonaktif" && Number(r.unitsSold) > 0)
      .sort((a, b) => Number(a.marginPct) - Number(b.marginPct))[0];

    return {
      answer: `${top.name} adalah menu paling menguntungkan pada periode ini.\n\n• Terjual ${top.unitsSold} porsi · omzet bersih ${rupiah(Number(top.netRevenue))} · kontribusi laba kotor ${rupiah(Number(top.totalProfit))} (${formatPct(Number(top.contributionPct), 0)} dari total laba positif).\n• Margin rata-rata ${formatPct(Number(top.marginPct))} (laba ${rupiah(Number(top.profitPerUnit))}/porsi).\n${
        runnerUp
          ? `• Peringkat kedua: ${runnerUp.name} dengan laba ${rupiah(Number(runnerUp.totalProfit))} (${runnerUp.unitsSold} porsi, margin ${formatPct(Number(runnerUp.marginPct))}).\n`
          : ""
      }${
        weak
          ? `• Perlu perhatian: ${weak.name} memiliki margin terendah (${formatPct(Number(weak.marginPct))}).`
          : ""
      }\n\nOpsi konsultan: Jaga ketersediaan stok bahan utama ${top.name} agar tidak terjadi lost sales, lalu pertimbangkan bundling ${top.name} dengan menu bermargin tipis atau snack.\n\nPeriode: ${marginRes.periodLabel}\nSumber: catatan penjualan & resep toko`,
      mode: "local-fallback",
      toolsUsed,
      externalReferencesUsed,
      periodLabel: marginRes.periodLabel,
    };
  }

  // 6. Peak hours / channel / weekday sales patterns
  if (/(jam|ramai|sepi|channel|ojol|dine in|take away|pembayaran|qris)/.test(lower)) {
    if (activeSales.length === 0) {
      return insufficientChecklist(
        [
          "Catat minimal 1 transaksi penjualan di Kasir",
          "Catat transaksi di beberapa jam berbeda agar pola jam ramai terlihat",
        ],
        periodLabel,
      );
    }

    const groupBy = /(channel|ojol|dine|take)/.test(lower)
      ? "channel"
      : /(pembayaran|qris|tunai|kartu)/.test(lower)
        ? "payment"
        : "hour";
    const salesRes = call("get_sales", { range: "30d", group_by: groupBy });
    const d = salesRes.data as Record<string, unknown>;
    const summary = d.summary as Record<string, number>;
    const breakdown = (d.breakdown as Array<Record<string, unknown>>) ?? [];

    if (groupBy === "hour") {
      const peak = breakdown[0];
      const second = breakdown[1];
      const quiet = breakdown[breakdown.length - 1];
      return {
        answer: `Pola jam penjualan toko (${summary.txCount} transaksi, ${summary.totalUnits} porsi):\n\n• Jam paling ramai: ${peak.key} (${peak.units} porsi, ${peak.transactions} transaksi).\n${
          second
            ? `• Puncak kedua: ${second.key} (${second.units} porsi, ${second.transactions} transaksi).\n`
            : ""
        }${
          quiet
            ? `• Jam paling lengang: ${quiet.key} (${quiet.units} porsi).`
            : ""
        }\n\nOpsi konsultan: Siapkan batch bahan/es/cup 30 menit sebelum jam puncak (${peak.key}) agar antrean cepat, dan pertimbangkan promo jam lengang (${quiet?.key ?? "sore awal"}) tanpa memangkas margin secara permanen.\n\nPeriode: ${salesRes.periodLabel}\nSumber: catatan transaksi kasir`,
        mode: "local-fallback",
        toolsUsed,
        externalReferencesUsed,
        periodLabel: salesRes.periodLabel,
      };
    }

    const rowsText = breakdown
      .map(
        (b) =>
          `• ${b.key}: ${b.transactions} transaksi (${b.units} porsi) · omzet ${rupiah(Number(b.revenue))}.`,
      )
      .join("\n");
    return {
      answer: `Rekap penjualan per ${groupBy === "channel" ? "channel" : "metode bayar"}:\n\n${rowsText}\n\n• Total omzet bersih: ${rupiah(summary.netRevenue)} · total MDR/komisi: ${rupiah(summary.mdrTotal)}.\n\nPeriode: ${salesRes.periodLabel}\nSumber: catatan transaksi kasir`,
      mode: "local-fallback",
      toolsUsed,
      externalReferencesUsed,
      periodLabel: salesRes.periodLabel,
    };
  }

  // 7. Week-over-week profit drop / cashflow comparison
  if (/(minggu|turun|naik|banding|kenapa laba)/.test(lower)) {
    if (activeSales.length === 0) {
      return insufficientChecklist(
        [
          "Catat transaksi penjualan minimal 2 minggu agar perbandingan mingguan tersedia",
        ],
        periodLabel,
      );
    }

    const cfRes = call("get_cashflow", { range: "30d" });
    const wow = (cfRes.data as Record<string, unknown>).weekOverWeek as {
      thisWeek: Record<string, unknown>;
      prevWeek: Record<string, unknown>;
    };

    if (Number(wow.prevWeek.revenueNet) === 0) {
      return insufficientChecklist(
        ["Catat transaksi pada minggu sebelumnya agar perbandingan mingguan dapat diaudit"],
        cfRes.periodLabel,
      );
    }

    const thisNet = Number(wow.thisWeek.netProfit);
    const prevNet = Number(wow.prevWeek.netProfit);
    const delta = thisNet - prevNet;
    const deltaPct = prevNet !== 0 ? (delta / Math.abs(prevNet)) * 100 : 0;

    return {
      answer: `Perbandingan Laba Mingguan (${wow.thisWeek.label} vs ${wow.prevWeek.label}):\n\n• Laba bersih minggu ini ${rupiah(thisNet)} (${delta < 0 ? "turun" : "naik"} ${rupiah(Math.abs(delta))} / ${formatPct(Math.abs(deltaPct))} dibanding minggu lalu ${rupiah(prevNet)}).\n• Omzet bersih: ${rupiah(Number(wow.prevWeek.revenueNet))} → ${rupiah(Number(wow.thisWeek.revenueNet))} (${wow.prevWeek.unitsSold} → ${wow.thisWeek.unitsSold} porsi).\n• HPP bahan: ${rupiah(Number(wow.prevWeek.cogs))} → ${rupiah(Number(wow.thisWeek.cogs))} (food cost ${formatPct(Number(wow.prevWeek.foodCostPct))} → ${formatPct(Number(wow.thisWeek.foodCostPct))}).\n\nOpsi konsultan: Cek apakah penurunan dipicu oleh tanggal jatuh biaya rutin (gaji/sewa), kenaikan komisi Ojol, atau penurunan volume di hari kerja, lalu evaluasi promo menu dengan margin tertinggi.\n\nPeriode: ${cfRes.periodLabel}\nSumber: laporan penjualan & keuangan toko`,
      mode: "local-fallback",
      toolsUsed,
      externalReferencesUsed,
      periodLabel: cfRes.periodLabel,
    };
  }

  // 7b. Root-cause diagnosis: why profit/cash is negative, expenses, losses, cash drain
  if (
    /(minus|rugi|tekor|defisit|boncos|pengeluaran|biaya terbesar|biaya usaha|beban|boros|kemana|ke mana|penyebab|kenapa.*(keuangan|kas|saldo|laba|untung|kecil|sedikit)|keuangan.*(kenapa|mengapa|gimana|bagaimana|masalah|aneh))/.test(
      lower,
    )
  ) {
    const stmtRes = call("get_financial_statements", { range: "30d" });
    const menuRes = call("get_menu_margins", { range: "30d" });
    const d = stmtRes.data as Record<string, unknown>;
    const is = d.incomeStatement as {
      revenueNet: number;
      cogs: number;
      cogsAdjustment: number;
      grossProfit: number;
      totalOpex: number;
      netProfit: number;
      marginPct: number;
      foodCostPct: number;
      unitsSold: number;
      bepUnits: number | null;
      bepPerDay: number | null;
    };
    const cf = d.cashFlowStatement as {
      openingCash: number;
      operating: { netOperating: number };
      investing: { netInvesting: number };
      financing: { netFinancing: number };
      closingCash: number;
    };
    const bs = d.balanceSheet as {
      assets: { cash: number; bank: number; inventory: number; equipment: number };
      liabilities: { accountsPayable: number };
    };

    // Breakdown actual expenses by category in the 30-day window
    const { startDate, endDate } = resolvePeriodRange(snapshot, "30d");
    const expenseByCat = new Map<string, number>();
    let totalExpensesPaid = 0;
    for (const exp of snapshot.expenses) {
      const key = jakartaDateKey(exp.occurredAt);
      if (key < startDate || key > endDate) continue;
      expenseByCat.set(exp.category, (expenseByCat.get(exp.category) ?? 0) + exp.amount);
      totalExpensesPaid += exp.paidAmount;
    }
    const topExpenses = [...expenseByCat.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);

    let totalPurchasesPaid = 0;
    for (const pur of snapshot.purchases) {
      const key = jakartaDateKey(pur.occurredAt);
      if (key < startDate || key > endDate) continue;
      totalPurchasesPaid += pur.paidAmount;
    }

    let totalCapitalIn = 0;
    let totalPriveOut = 0;
    let totalAssetOut = 0;
    for (const tx of snapshot.ownerTransactions) {
      if (tx.type === "setor_modal") totalCapitalIn += tx.amount;
      if (tx.type === "prive") totalPriveOut += tx.amount;
      if (tx.type === "beli_aset") totalAssetOut += tx.amount;
    }

    const menuRows = ((menuRes.data as Record<string, unknown>).menus as Array<{
      name: string;
      marginPct: number;
      unitsSold: number;
    }>) ?? [];
    const weakMenus = menuRows
      .filter((m) => m.unitsSold > 0 && m.marginPct < snapshot.settings.minMargin)
      .sort((a, b) => a.marginPct - b.marginPct)
      .slice(0, 2);

    const causes: string[] = [];
    const actions: string[] = [];

    if (is.totalOpex > is.grossProfit) {
      const gap = is.totalOpex - is.grossProfit;
      const topExpText =
        topExpenses.length > 0
          ? ` Pos terbesar: ${topExpenses.map(([cat, amt]) => `${cat} ${rupiah(amt)}`).join(", ")}.`
          : "";
      causes.push(
        `Biaya usaha (${rupiah(is.totalOpex)}) lebih besar dari laba kotor (${rupiah(is.grossProfit)}), selisih ${rupiah(gap)}.${topExpText}`,
      );
      if (is.bepPerDay) {
        actions.push(
          `Kejar minimal ${is.bepPerDay} porsi/hari (titik impas) atau pangkas pos biaya terbesar agar laba kotor menutup biaya tetap.`,
        );
      } else {
        actions.push(
          `Tinjau ulang pos biaya terbesar${topExpenses[0] ? ` (${topExpenses[0][0]})` : ""} dan dorong penjualan menu bermargin tinggi.`,
        );
      }
    } else if (topExpenses.length > 0) {
      causes.push(
        `Pengeluaran usaha 30 hari terakhir total ${rupiah(is.totalOpex)} (terbesar: ${topExpenses.map(([cat, amt]) => `${cat} ${rupiah(amt)}`).join(", ")}).`,
      );
    }

    if (is.foodCostPct > 40) {
      causes.push(
        `Biaya bahan (food cost) mencapai ${formatPct(is.foodCostPct)} dari omzet (ideal kuliner 30–40%), memakan ${rupiah(is.cogs + is.cogsAdjustment)} dari penjualan ${rupiah(is.revenueNet)}.`,
      );
      actions.push(
        "Cek ulang takaran resep dan harga beli bahan utama di halaman Menu & Stok.",
      );
    }

    if (weakMenus.length > 0) {
      causes.push(
        `Ada menu terjual dengan margin tipis di bawah target ${snapshot.settings.minMargin}%: ${weakMenus.map((m) => `${m.name} (${formatPct(m.marginPct)})`).join(", ")}.`,
      );
      actions.push(
        `Simulasikan penyesuaian harga atau bundling untuk ${weakMenus[0].name} di Simulasi Harga.`,
      );
    }

    if (cf.closingCash < 0) {
      const cashParts: string[] = [];
      if (totalCapitalIn === 0 && cf.openingCash <= 0) {
        cashParts.push("belum ada catatan Setor Modal / saldo kas awal");
        actions.push(
          "Catat saldo uang kas/bank awal lewat tombol Setor Modal di halaman Keuangan agar saldo kas sesuai kondisi nyata di laci/rekening.",
        );
      }
      if (totalPurchasesPaid > 0) {
        cashParts.push(
          `belanja bahan tunai/bank ${rupiah(totalPurchasesPaid)} (saat ini tersimpan sebagai nilai stok gudang ${rupiah(bs.assets.inventory)})`,
        );
        if (bs.assets.inventory > is.revenueNet * 0.5) {
          actions.push(
            `Rem belanja bahan dulu karena masih ada stok senilai ${rupiah(bs.assets.inventory)} di gudang yang belum berputar jadi penjualan.`,
          );
        }
      }
      if (totalExpensesPaid > 0) {
        cashParts.push(`pembayaran biaya usaha ${rupiah(totalExpensesPaid)}`);
      }
      if (totalAssetOut > 0) {
        cashParts.push(`pembelian aset/peralatan ${rupiah(totalAssetOut)}`);
      }
      if (totalPriveOut > 0) {
        cashParts.push(`tarik dana pemilik (prive) ${rupiah(totalPriveOut)}`);
      }
      if (cashParts.length > 0) {
        causes.push(
          `Saldo kas tercatat minus (${rupiah(cf.closingCash)}) terutama karena ${cashParts.join(", ")}.`,
        );
      }
    }

    if (causes.length === 0) {
      causes.push(
        `Omzet bersih ${rupiah(is.revenueNet)}, biaya bahan ${rupiah(is.cogs + is.cogsAdjustment)}, biaya usaha ${rupiah(is.totalOpex)}, sehingga laba bersih ${rupiah(is.netProfit)} dan saldo kas akhir ${rupiah(cf.closingCash)}.`,
      );
    }

    if (actions.length === 0) {
      actions.push(
        "Pertahankan kontrol stok dan pantau jadwal biaya rutin di halaman Keuangan agar kas tetap aman.",
      );
    }

    const headline =
      is.netProfit < 0 || cf.closingCash < 0
        ? `Penyebab utama keuangan ${snapshot.settings.name} minus (${stmtRes.periodLabel}):`
        : `Kondisi keuangan ${snapshot.settings.name} saat ini positif (${stmtRes.periodLabel}):`;

    return {
      answer: `${headline}\n\n${causes.map((c) => `• ${c}`).join("\n")}\n\nRingkasan angkanya:\n• Penjualan bersih: ${rupiah(is.revenueNet)} (${is.unitsSold} porsi) → Laba kotor: ${rupiah(is.grossProfit)}\n• Biaya usaha: ${rupiah(is.totalOpex)} → Laba bersih: ${rupiah(is.netProfit)}\n• Saldo kas & bank akhir: ${rupiah(cf.closingCash)} (stok gudang: ${rupiah(bs.assets.inventory)})\n\nYang bisa langsung dicek:\n${actions.slice(0, 3).map((a, idx) => `${idx + 1}. ${a}`).join("\n")}`,
      mode: "local-fallback",
      toolsUsed,
      externalReferencesUsed,
      periodLabel: stmtRes.periodLabel,
    };
  }

  // 8. SAK EMKM Statements (Neraca, Arus Kas, Laba Rugi, Utang, Jurnal)
  if (
    /(neraca|sak emkm|laba rugi|arus kas|laporan keuangan|utang|modal|aset|ekuitas|jurnal|bep)/.test(
      lower,
    )
  ) {
    const stmtRes = call("get_financial_statements", { range: "30d" });
    const d = stmtRes.data as Record<string, unknown>;
    const is = d.incomeStatement as {
      revenueNet: number;
      cogs: number;
      cogsAdjustment: number;
      grossProfit: number;
      totalOpex: number;
      netProfit: number;
      marginPct: number;
      bepUnits: number | null;
      bepPerDay: number | null;
    };
    const cf = d.cashFlowStatement as {
      openingCash: number;
      operating: { netOperating: number };
      investing: { netInvesting: number };
      financing: { netFinancing: number };
      closingCash: number;
    };
    const bs = d.balanceSheet as {
      assets: { cash: number; bank: number; inventory: number; equipment: number; totalAssets: number };
      liabilities: { accountsPayable: number; totalLiabilities: number };
      equity: { totalEquity: number };
      isBalanced: boolean;
    };

    return {
      answer: `Ringkasan Laporan Keuangan (${stmtRes.periodLabel}):\n\n1) Laba Rugi:\n• Penjualan bersih: ${rupiah(is.revenueNet)} · Biaya bahan: ${rupiah(is.cogs + is.cogsAdjustment)}.\n• Laba kotor: ${rupiah(is.grossProfit)} · Biaya usaha: ${rupiah(is.totalOpex)}.\n• Laba bersih: ${rupiah(is.netProfit)} (margin ${formatPct(is.marginPct)}) · Titik impas: ${is.bepUnits ?? "—"} porsi (${is.bepPerDay ?? "—"} porsi/hari).\n\n2) Arus Kas:\n• Saldo awal: ${rupiah(cf.openingCash)} · Operasi: ${rupiah(cf.operating.netOperating)} · Investasi: ${rupiah(cf.investing.netInvesting)} · Pendanaan: ${rupiah(cf.financing.netFinancing)} → Saldo akhir: ${rupiah(cf.closingCash)}.\n\n3) Neraca (${bs.isBalanced ? "Seimbang" : "Perlu diperiksa"}):\n• Total aset: ${rupiah(bs.assets.totalAssets)} (Kas ${rupiah(bs.assets.cash)}, Bank ${rupiah(bs.assets.bank)}, Persediaan ${rupiah(bs.assets.inventory)}, Peralatan ${rupiah(bs.assets.equipment)}).\n• Tagihan belum dibayar: ${rupiah(bs.liabilities.accountsPayable)} · Total ekuitas: ${rupiah(bs.equity.totalEquity)}.\n\nPeriode: ${stmtRes.periodLabel}`,
      mode: "local-fallback",
      toolsUsed,
      externalReferencesUsed,
      periodLabel: stmtRes.periodLabel,
    };
  }

  // 9. Inventory valuation
  if (/(valuasi|nilai stok|nilai persediaan|average)/.test(lower)) {
    const valRes = call("get_inventory_valuation");
    const d = valRes.data as Record<string, unknown>;
    return {
      answer: `Valuasi Persediaan Moving Weighted Average:\n\n• Total nilai stok gudang: ${rupiah(Number(d.totalInventoryValue))}.\n• Saldo akun GL 1300 Persediaan: ${rupiah(Number(d.gl1300Balance))} (selisih paritas: ${rupiah(Number(d.parityDelta))}).\n• Antrean verifikasi nota/opname terbuka: ${d.openVerificationsCount}.\n\nPeriode: ${valRes.periodLabel}\nSumber: kartu stok & catatan persediaan`,
      mode: "local-fallback",
      toolsUsed,
      externalReferencesUsed,
      periodLabel: valRes.periodLabel,
    };
  }

  // 10. Default summary / greeting
  const cfRes = call("get_cashflow", { range: "30d" });
  const stockRes = call("get_stock_status");
  const is = (cfRes.data as Record<string, unknown>).incomeStatement as Record<
    string,
    number | null
  >;
  const sd = stockRes.data as Record<string, unknown>;

  return {
    answer: `Ringkasan operasional ${snapshot.settings.name}:\n\n• Penjualan bersih: ${rupiah(Number(is.revenueNet))} (${Number(is.unitsSold)} porsi) · Laba bersih: ${rupiah(Number(is.netProfit))} (margin ${formatPct(Number(is.marginPct))}).\n• Saldo kas akhir: ${rupiah(Number(((cfRes.data as Record<string, unknown>).cashFlow as Record<string, unknown>).closingCash))}.\n• Bahan baku perlu perhatian: ${sd.criticalCount} item${Number(sd.openVerificationsCount) > 0 ? ` · ${sd.openVerificationsCount} verifikasi stok minus terbuka` : ""}.\n\nAnda bisa menanyakan: menu paling menguntungkan, jam ramai, simulasi kenaikan harga bahan, prediksi kas 14 hari, atau perbandingan harga pasar.\n\nPeriode: ${cfRes.periodLabel}\nSumber: ringkasan data toko`,
    mode: "local-fallback",
    toolsUsed,
    externalReferencesUsed,
    periodLabel: cfRes.periodLabel,
  };
}

export function localFallbackAnswer(
  question: string,
  snapshot: StoreSnapshot,
  history?: ChatHistoryMessage[],
  options?: { cashierOperational?: boolean },
): AiChatResponse {
  const rawResults: AiRawToolResult[] = [];
  const response = computeLocalFallbackAnswer(
    question,
    snapshot,
    history,
    (result) => {
      rawResults.push({
        tool: result.tool,
        data: result.data ?? null,
        periodLabel: result.periodLabel,
        isExternalReference: result.isExternalReference,
      });
    },
    Boolean(options?.cashierOperational),
  );
  return {
    ...response,
    rawResults,
  };
}
