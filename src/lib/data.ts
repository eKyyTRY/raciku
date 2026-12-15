import type {
  BusinessSettings,
  Expense,
  Ingredient,
  MenuItem,
  OwnerTransaction,
  PaymentMethod,
  Recipe,
  RecipeLine,
  RecurringExpense,
  SalesChannel,
} from "@/types/racik";

export const DEMO_ANCHOR_DATE = "2026-11-30";
export const DEMO_OPENING_CAPITAL = 25_000_000;

export const demoSettings: BusinessSettings = {
  name: "Kedai Kopi Senja",
  owner: "Ayu Lestari",
  category: "Coffee shop",
  city: "Bandung",
  scale: "60 cup/hari",
  employees: 3,
  openHours: "08:00",
  closeHours: "22:00",
  salesModel: ["Dine in", "Take away", "Ojol"],
  targetMargin: 60,
  wastePct: 5,
  priceRounding: 500,
  minMargin: 40,
  defaultChannelMdr: {
    "Dine in": 0,
    "Take away": 0,
    Ojol: 20,
    "Pre-order": 0,
    QRIS: 0.7,
    Tunai: 0,
    Kartu: 1.5,
    Transfer: 0,
  },
  role: "owner",
  notifStock: true,
  notifDaily: true,
  notifAi: false,
};

function makeDemoIngredient(
  spec: Omit<
    Ingredient,
    "avgUnitCost" | "lastValidAvgCost" | "inventoryValue" | "needsVerification"
  >,
): Ingredient {
  const unitCost =
    spec.conversionFactor > 0
      ? Math.round((spec.purchasePrice / spec.conversionFactor) * 10_000) /
        10_000
      : 0;
  return {
    ...spec,
    avgUnitCost: spec.currentStock > 0 ? unitCost : 0,
    lastValidAvgCost: unitCost,
    inventoryValue: Math.round(spec.currentStock * unitCost),
    needsVerification: false,
  };
}

export const demoIngredients: Ingredient[] = [
  makeDemoIngredient({
    id: "i-susu",
    name: "Susu UHT",
    purchaseUnit: "liter",
    usageUnit: "ml",
    conversionFactor: 1000,
    purchasePrice: 18000,
    currentStock: 4000,
    minStock: 8000,
    dailyUsage: 2000,
    leadTimeDays: 1,
    safetyStock: 2000,
    emoji: "🥛",
    tint: "#e0f2fe",
  }),
  makeDemoIngredient({
    id: "i-gula",
    name: "Gula aren cair",
    purchaseUnit: "liter",
    usageUnit: "ml",
    conversionFactor: 1000,
    purchasePrice: 25000,
    currentStock: 3400,
    minStock: 5000,
    dailyUsage: 700,
    leadTimeDays: 2,
    safetyStock: 1400,
    emoji: "🍯",
    tint: "#fef3c7",
  }),
  makeDemoIngredient({
    id: "i-kopi",
    name: "Kopi blend",
    purchaseUnit: "kg",
    usageUnit: "g",
    conversionFactor: 1000,
    purchasePrice: 200000,
    currentStock: 1200,
    minStock: 1000,
    dailyUsage: 400,
    leadTimeDays: 3,
    safetyStock: 1200,
    emoji: "☕",
    tint: "#d8f3ec",
  }),
  makeDemoIngredient({
    id: "i-cup",
    name: "Cup 22 oz",
    purchaseUnit: "pcs",
    usageUnit: "pcs",
    conversionFactor: 1,
    purchasePrice: 1600,
    currentStock: 240,
    minStock: 100,
    dailyUsage: 40,
    leadTimeDays: 2,
    safetyStock: 80,
    emoji: "🥤",
    tint: "#e2e8f0",
  }),
  makeDemoIngredient({
    id: "i-es",
    name: "Es batu",
    purchaseUnit: "kg",
    usageUnit: "g",
    conversionFactor: 1000,
    purchasePrice: 2000,
    currentStock: 8000,
    minStock: 5000,
    dailyUsage: 1500,
    leadTimeDays: 1,
    safetyStock: 2000,
    emoji: "🧊",
    tint: "#e0f2fe",
  }),
  makeDemoIngredient({
    id: "i-air",
    name: "Air filter",
    purchaseUnit: "liter",
    usageUnit: "ml",
    conversionFactor: 1000,
    purchasePrice: 1000,
    currentStock: 50000,
    minStock: 10000,
    dailyUsage: 5000,
    leadTimeDays: 0,
    safetyStock: 0,
    emoji: "💧",
    tint: "#dbeafe",
  }),
  makeDemoIngredient({
    id: "i-matcha",
    name: "Matcha powder",
    purchaseUnit: "kg",
    usageUnit: "g",
    conversionFactor: 1000,
    purchasePrice: 350000,
    currentStock: 300,
    minStock: 200,
    dailyUsage: 60,
    leadTimeDays: 4,
    safetyStock: 120,
    emoji: "🍵",
    tint: "#dcfce7",
  }),
  makeDemoIngredient({
    id: "i-cokelat",
    name: "Cokelat bubuk",
    purchaseUnit: "kg",
    usageUnit: "g",
    conversionFactor: 1000,
    purchasePrice: 120000,
    currentStock: 500,
    minStock: 300,
    dailyUsage: 50,
    leadTimeDays: 3,
    safetyStock: 150,
    emoji: "🍫",
    tint: "#fde8e8",
  }),
  makeDemoIngredient({
    id: "i-teh",
    name: "Teh celup",
    purchaseUnit: "box",
    usageUnit: "pcs",
    conversionFactor: 25,
    purchasePrice: 25000,
    currentStock: 80,
    minStock: 40,
    dailyUsage: 10,
    leadTimeDays: 3,
    safetyStock: 20,
    emoji: "🫖",
    tint: "#fef3c7",
  }),
  makeDemoIngredient({
    id: "i-lemon",
    name: "Lemon",
    purchaseUnit: "kg",
    usageUnit: "g",
    conversionFactor: 1000,
    purchasePrice: 30000,
    currentStock: 2000,
    minStock: 1000,
    dailyUsage: 300,
    leadTimeDays: 2,
    safetyStock: 600,
    emoji: "🍋",
    tint: "#fef9c3",
  }),
  makeDemoIngredient({
    id: "i-kemasan",
    name: "Kemasan makanan",
    purchaseUnit: "pcs",
    usageUnit: "pcs",
    conversionFactor: 1,
    purchasePrice: 1200,
    currentStock: 180,
    minStock: 80,
    dailyUsage: 30,
    leadTimeDays: 2,
    safetyStock: 60,
    emoji: "📦",
    tint: "#f1f5f9",
  }),
  makeDemoIngredient({
    id: "i-bahan",
    name: "Bahan utama",
    purchaseUnit: "kg",
    usageUnit: "g",
    conversionFactor: 1000,
    purchasePrice: 80000,
    currentStock: 5000,
    minStock: 2000,
    dailyUsage: 800,
    leadTimeDays: 2,
    safetyStock: 1600,
    emoji: "🥣",
    tint: "#fff1e2",
  }),
];

const ingredientById = new Map(demoIngredients.map((item) => [item.id, item]));

function makeRecipe(
  menuId: string,
  specs: Array<[string, number]>,
  wastePct = 5,
  yieldPct = 100,
): Recipe {
  const lines: RecipeLine[] = specs.map(([ingredientId, qty]) => {
    const ing = ingredientById.get(ingredientId);
    const unitCost = ing?.lastValidAvgCost ?? 0;
    return {
      ingredientId,
      name: ing?.name ?? ingredientId,
      qty,
      unit: ing?.usageUnit ?? "pcs",
      unitCost,
      cost: Math.round(qty * unitCost),
    };
  });
  return { menuId, yieldPct, wastePct, lines };
}

export const demoRecipes: Record<string, Recipe> = {
  "m-01": makeRecipe("m-01", [
    ["i-kopi", 18],
    ["i-susu", 120],
    ["i-gula", 40],
    ["i-es", 150],
    ["i-cup", 1],
  ]),
  "m-02": makeRecipe("m-02", [
    ["i-kopi", 18],
    ["i-air", 180],
    ["i-cup", 1],
  ]),
  "m-03": makeRecipe("m-03", [
    ["i-matcha", 10],
    ["i-susu", 150],
    ["i-gula", 25],
    ["i-es", 120],
    ["i-cup", 1],
  ]),
  "m-04": makeRecipe("m-04", [
    ["i-bahan", 110],
    ["i-cokelat", 20],
    ["i-kemasan", 1],
  ]),
  "m-05": makeRecipe("m-05", [
    ["i-kopi", 20],
    ["i-air", 220],
    ["i-cup", 1],
  ]),
  "m-06": makeRecipe("m-06", [
    ["i-cokelat", 28],
    ["i-susu", 160],
    ["i-gula", 20],
    ["i-cup", 1],
  ]),
  "m-07": makeRecipe("m-07", [
    ["i-bahan", 75],
    ["i-kemasan", 1],
  ]),
  "m-08": makeRecipe(
    "m-08",
    [
      ["i-air", 200],
      ["i-cup", 1],
    ],
    0,
  ),
  "m-09": makeRecipe("m-09", [
    ["i-bahan", 50],
    ["i-kemasan", 1],
  ]),
  "m-10": makeRecipe("m-10", [
    ["i-kopi", 10],
    ["i-gula", 15],
    ["i-air", 150],
    ["i-cup", 1],
  ]),
  "m-11": makeRecipe("m-11", [
    ["i-teh", 1],
    ["i-lemon", 40],
    ["i-gula", 25],
    ["i-es", 120],
    ["i-cup", 1],
  ]),
  "m-12": makeRecipe("m-12", [
    ["i-bahan", 60],
    ["i-cokelat", 20],
    ["i-kemasan", 1],
  ]),
  "m-13": makeRecipe("m-13", [
    ["i-kopi", 18],
    ["i-susu", 130],
    ["i-gula", 45],
    ["i-es", 150],
    ["i-cup", 1],
  ]),
  "m-14": makeRecipe("m-14", [
    ["i-kopi", 18],
    ["i-air", 150],
    ["i-es", 150],
    ["i-cup", 1],
  ]),
  "m-15": makeRecipe("m-15", [
    ["i-bahan", 105],
    ["i-kemasan", 1],
  ]),
  "m-16": makeRecipe("m-16", [
    ["i-matcha", 12],
    ["i-susu", 150],
    ["i-gula", 35],
    ["i-es", 120],
    ["i-cup", 1],
  ]),
  "m-17": makeRecipe("m-17", [
    ["i-teh", 2],
    ["i-susu", 100],
    ["i-gula", 20],
    ["i-cup", 1],
  ]),
  "m-18": makeRecipe("m-18", [
    ["i-bahan", 55],
    ["i-kemasan", 1],
  ]),
};

function computeRecipeHpp(recipe: Recipe): { hppRaw: number; hpp: number } {
  const base = recipe.lines.reduce((sum, line) => sum + line.qty * line.unitCost, 0);
  const withYield = base / (recipe.yieldPct / 100);
  const raw = withYield * (1 + recipe.wastePct / 100);
  return {
    hppRaw: Math.round(raw * 10_000) / 10_000,
    hpp: Math.round(raw),
  };
}

const rawMenus: Array<
  Omit<MenuItem, "hpp" | "hppRaw" | "hppCalculatedAt" | "sold"> & {
    seedSoldWeight: number;
  }
> = [
  {
    id: "m-01",
    name: "Es Kopi Susu Gula Aren",
    category: "Kopi",
    price: 22000,
    status: "Aktif",
    emoji: "☕",
    tint: "#d8f3ec",
    targetMargin: 60,
    seedSoldWeight: 26,
  },
  {
    id: "m-02",
    name: "Americano",
    category: "Kopi",
    price: 18000,
    status: "Aktif",
    emoji: "☕",
    tint: "#e8f1ff",
    targetMargin: 65,
    seedSoldWeight: 14,
  },
  {
    id: "m-03",
    name: "Matcha Latte",
    category: "Non-Kopi",
    price: 25000,
    status: "Aktif",
    emoji: "🍵",
    tint: "#e6f7e9",
    targetMargin: 60,
    seedSoldWeight: 10,
  },
  {
    id: "m-04",
    name: "Croissant Cokelat",
    category: "Makanan",
    price: 20000,
    status: "Margin rendah",
    emoji: "🥐",
    tint: "#fff1e2",
    targetMargin: 45,
    seedSoldWeight: 6,
  },
  {
    id: "m-05",
    name: "Manual Brew",
    category: "Kopi",
    price: 28000,
    status: "Aktif",
    emoji: "☕",
    tint: "#f3e8ff",
    targetMargin: 70,
    seedSoldWeight: 4,
  },
  {
    id: "m-06",
    name: "Cokelat Panas",
    category: "Non-Kopi",
    price: 21000,
    status: "Aktif",
    emoji: "🍫",
    tint: "#fde8e8",
    targetMargin: 60,
    seedSoldWeight: 3,
  },
  {
    id: "m-07",
    name: "Banana Cake",
    category: "Snack",
    price: 17000,
    status: "Aktif",
    emoji: "🍰",
    tint: "#fff7d6",
    targetMargin: 55,
    seedSoldWeight: 3,
  },
  {
    id: "m-08",
    name: "Air Mineral",
    category: "Non-Kopi",
    price: 6000,
    status: "Aktif",
    emoji: "💧",
    tint: "#e0f2fe",
    targetMargin: 65,
    seedSoldWeight: 6,
  },
  {
    id: "m-09",
    name: "Roti Bakar",
    category: "Makanan",
    price: 15000,
    status: "Aktif",
    emoji: "🍞",
    tint: "#fef3c7",
    targetMargin: 60,
    seedSoldWeight: 5,
  },
  {
    id: "m-10",
    name: "Kopi Tubruk",
    category: "Kopi",
    price: 12000,
    status: "Aktif",
    emoji: "☕",
    tint: "#ede9fe",
    targetMargin: 70,
    seedSoldWeight: 5,
  },
  {
    id: "m-11",
    name: "Lemon Tea",
    category: "Non-Kopi",
    price: 15000,
    status: "Aktif",
    emoji: "🍋",
    tint: "#fef9c3",
    targetMargin: 65,
    seedSoldWeight: 4,
  },
  {
    id: "m-12",
    name: "Brownies",
    category: "Snack",
    price: 18000,
    status: "Nonaktif",
    emoji: "🍫",
    tint: "#fce7f3",
    targetMargin: 50,
    seedSoldWeight: 0,
  },
  {
    id: "m-13",
    name: "Es Kopi Susu Pandan",
    category: "Kopi",
    price: 24000,
    status: "Aktif",
    emoji: "🥤",
    tint: "#dcfce7",
    targetMargin: 60,
    seedSoldWeight: 4,
  },
  {
    id: "m-14",
    name: "Americano Dingin",
    category: "Kopi",
    price: 19000,
    status: "Aktif",
    emoji: "🧊",
    tint: "#dbeafe",
    targetMargin: 65,
    seedSoldWeight: 3,
  },
  {
    id: "m-15",
    name: "Croissant Butter",
    category: "Makanan",
    price: 19000,
    status: "Aktif",
    emoji: "🥐",
    tint: "#ffedd5",
    targetMargin: 45,
    seedSoldWeight: 3,
  },
  {
    id: "m-16",
    name: "Matcha Strawberry",
    category: "Non-Kopi",
    price: 27000,
    status: "Aktif",
    emoji: "🍓",
    tint: "#ffe4e6",
    targetMargin: 58,
    seedSoldWeight: 2,
  },
  {
    id: "m-17",
    name: "Teh Tarik",
    category: "Non-Kopi",
    price: 16000,
    status: "Aktif",
    emoji: "🫖",
    tint: "#fef3c7",
    targetMargin: 65,
    seedSoldWeight: 3,
  },
  {
    id: "m-18",
    name: "Donat Gula",
    category: "Snack",
    price: 13000,
    status: "Aktif",
    emoji: "🍩",
    tint: "#fce7f3",
    targetMargin: 50,
    seedSoldWeight: 2,
  },
];

export const demoMenus: MenuItem[] = rawMenus.map((raw) => {
  const recipe = demoRecipes[raw.id];
  const calc = recipe ? computeRecipeHpp(recipe) : { hpp: 0, hppRaw: 0 };
  return {
    id: raw.id,
    name: raw.name,
    category: raw.category,
    price: raw.price,
    status: raw.status,
    emoji: raw.emoji,
    tint: raw.tint,
    targetMargin: raw.targetMargin,
    hpp: calc.hpp,
    hppRaw: calc.hppRaw,
    hppCalculatedAt: `${DEMO_ANCHOR_DATE}T08:00:00+07:00`,
    sold: 0,
    channels: ["Dine in", "Take away", "Ojol"],
  };
});

export const demoRecurringExpenses: RecurringExpense[] = [
  {
    id: "rec-sewa",
    name: "Sewa tempat kedai",
    category: "Sewa",
    amount: 4500000,
    frequency: "bulanan",
    dayOfMonth: 1,
    active: true,
  },
  {
    id: "rec-gaji",
    name: "Gaji 2 barista + 1 kasir",
    category: "Gaji",
    amount: 6500000,
    frequency: "bulanan",
    dayOfMonth: 25,
    active: true,
  },
  {
    id: "rec-listrik",
    name: "Listrik & air",
    category: "Listrik",
    amount: 1500000,
    frequency: "bulanan",
    dayOfMonth: 5,
    active: true,
  },
  {
    id: "rec-ops",
    name: "Internet & kebersihan",
    category: "Operasional",
    amount: 1000000,
    frequency: "bulanan",
    dayOfMonth: 10,
    active: true,
  },
];

export const demoBaseExpenses: Expense[] = [
  {
    id: "exp-sewa-nov",
    category: "Sewa",
    amount: 4500000,
    paymentType: "tunai",
    paidAmount: 4500000,
    status: "lunas",
    occurredAt: "2026-11-01T09:00:00+07:00",
    note: "Sewa tempat bulan November 2026",
  },
  {
    id: "exp-listrik-nov",
    category: "Listrik",
    amount: 1500000,
    paymentType: "tunai",
    paidAmount: 1500000,
    status: "lunas",
    occurredAt: "2026-11-05T10:30:00+07:00",
    note: "Token listrik & tagihan air",
  },
  {
    id: "exp-ops-nov",
    category: "Operasional",
    amount: 1000000,
    paymentType: "tunai",
    paidAmount: 1000000,
    status: "lunas",
    occurredAt: "2026-11-10T11:00:00+07:00",
    note: "Internet, tisu, perlengkapan kebersihan",
  },
  {
    id: "exp-gaji-nov",
    category: "Gaji",
    amount: 6500000,
    paymentType: "tunai",
    paidAmount: 6500000,
    status: "lunas",
    occurredAt: "2026-11-25T16:00:00+07:00",
    note: "Gaji 2 barista + 1 kasir November",
  },
  {
    id: "exp-mkt-nov",
    category: "Marketing",
    amount: 450000,
    paymentType: "tempo",
    supplierName: "Percetakan Senja",
    dueDate: "2026-12-04",
    paidAmount: 0,
    status: "belum_lunas",
    occurredAt: "2026-11-27T14:00:00+07:00",
    note: "Cetak menu meja & promo akhir tahun (tempo 7 hari)",
  },
];

export const demoOwnerTransactions: OwnerTransaction[] = [
  {
    id: "otx-opening",
    type: "setor_modal",
    amount: DEMO_OPENING_CAPITAL,
    occurredAt: "2026-11-01T07:00:00+07:00",
    note: "Modal awal usaha Kedai Kopi Senja",
  },
  {
    id: "otx-aset-mesin",
    type: "beli_aset",
    amount: 5500000,
    occurredAt: "2026-11-01T07:30:00+07:00",
    note: "Mesin espresso & grinder kasir",
  },
];

export const demoBasePurchases: Array<{
  id: string;
  ingredientId: string;
  qtyPurchase: number;
  totalCost: number;
  paymentType: "tunai" | "bank" | "tempo";
  supplierName: string;
  dueDate?: string;
  occurredAt: string;
  note: string;
}> = [
  {
    id: "pur-kopi-mid",
    ingredientId: "i-kopi",
    qtyPurchase: 8,
    totalCost: 1600000,
    paymentType: "tempo",
    supplierName: "Roastery Nusantara",
    dueDate: "2026-12-03",
    occurredAt: "2026-11-24T09:15:00+07:00",
    note: "Restock kopi blend 8 kg (tempo 9 hari)",
  },
];

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface DemoSalesPlanConfig {
  anchorDate: string;
  days: number;
  seed: number;
  weekdayTxRange: Record<number, [number, number]>;
  hourWeights: Array<{ hour: number; weight: number }>;
  channelWeights: Array<{ channel: SalesChannel; weight: number }>;
  paymentWeights: Array<{ method: PaymentMethod; weight: number }>;
  menuWeights: Array<{ menuId: string; weight: number }>;
  coOccurrencePairs: Array<[string, string, number]>;
}

export const DEMO_SALES_PLAN: DemoSalesPlanConfig = {
  anchorDate: DEMO_ANCHOR_DATE,
  days: 30,
  seed: 20261130,
  weekdayTxRange: {
    0: [34, 42], // Minggu
    1: [22, 27], // Senin
    2: [24, 30], // Selasa
    3: [25, 31], // Rabu
    4: [28, 34], // Kamis
    5: [29, 36], // Jumat
    6: [36, 44], // Sabtu
  },
  hourWeights: [
    { hour: 8, weight: 5 },
    { hour: 9, weight: 7 },
    { hour: 10, weight: 6 },
    { hour: 11, weight: 8 },
    { hour: 12, weight: 13 },
    { hour: 13, weight: 11 },
    { hour: 14, weight: 7 },
    { hour: 15, weight: 6 },
    { hour: 16, weight: 8 },
    { hour: 17, weight: 10 },
    { hour: 18, weight: 11 },
    { hour: 19, weight: 8 },
    { hour: 20, weight: 5 },
    { hour: 21, weight: 3 },
  ],
  channelWeights: [
    { channel: "Dine in", weight: 52 },
    { channel: "Take away", weight: 31 },
    { channel: "Ojol", weight: 17 },
  ],
  paymentWeights: [
    { method: "QRIS", weight: 54 },
    { method: "Tunai", weight: 32 },
    { method: "Kartu", weight: 14 },
  ],
  menuWeights: rawMenus
    .filter((menu) => menu.seedSoldWeight > 0)
    .map((menu) => ({ menuId: menu.id, weight: menu.seedSoldWeight })),
  coOccurrencePairs: [
    ["m-01", "m-04", 0.35],
    ["m-02", "m-18", 0.3],
    ["m-03", "m-07", 0.28],
    ["m-13", "m-09", 0.28],
  ],
};
