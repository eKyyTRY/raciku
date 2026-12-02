export type MenuStatus = "Aktif" | "Margin rendah" | "Nonaktif";

export type MenuItem = {
  id: string;
  name: string;
  category: string;
  hpp: number;
  hppRaw?: number;
  hppCalculatedAt?: string;
  price: number;
  sold: number;
  status: MenuStatus;
  emoji: string;
  tint: string;
  targetMargin?: number;
  channels?: string[];
};

export const categories = [
  "Semua",
  "Kopi",
  "Non-Kopi",
  "Makanan",
  "Snack",
] as const;

export const initialMenus: MenuItem[] = [
  {
    id: "m-01",
    name: "Es Kopi Susu Gula Aren",
    category: "Kopi",
    hpp: 9093,
    price: 22000,
    sold: 936,
    status: "Aktif",
    emoji: "☕",
    tint: "#d8f3ec",
  },
  {
    id: "m-02",
    name: "Americano",
    category: "Kopi",
    hpp: 5200,
    price: 18000,
    sold: 412,
    status: "Aktif",
    emoji: "☕",
    tint: "#e8f1ff",
  },
  {
    id: "m-03",
    name: "Matcha Latte",
    category: "Non-Kopi",
    hpp: 9800,
    price: 25000,
    sold: 288,
    status: "Aktif",
    emoji: "🍵",
    tint: "#e6f7e9",
  },
  {
    id: "m-04",
    name: "Croissant Cokelat",
    category: "Makanan",
    hpp: 13000,
    price: 20000,
    sold: 188,
    status: "Margin rendah",
    emoji: "🥐",
    tint: "#fff1e2",
  },
  {
    id: "m-05",
    name: "Manual Brew",
    category: "Kopi",
    hpp: 6400,
    price: 28000,
    sold: 96,
    status: "Aktif",
    emoji: "☕",
    tint: "#f3e8ff",
  },
  {
    id: "m-06",
    name: "Cokelat Panas",
    category: "Non-Kopi",
    hpp: 8200,
    price: 21000,
    sold: 74,
    status: "Aktif",
    emoji: "🍫",
    tint: "#fde8e8",
  },
  {
    id: "m-07",
    name: "Banana Cake",
    category: "Snack",
    hpp: 7600,
    price: 17000,
    sold: 62,
    status: "Aktif",
    emoji: "🍰",
    tint: "#fff7d6",
  },
  {
    id: "m-08",
    name: "Air Mineral",
    category: "Non-Kopi",
    hpp: 1800,
    price: 6000,
    sold: 210,
    status: "Aktif",
    emoji: "💧",
    tint: "#e0f2fe",
  },
  {
    id: "m-09",
    name: "Roti Bakar",
    category: "Makanan",
    hpp: 5400,
    price: 15000,
    sold: 145,
    status: "Aktif",
    emoji: "🍞",
    tint: "#fef3c7",
  },
  {
    id: "m-10",
    name: "Kopi Tubruk",
    category: "Kopi",
    hpp: 3100,
    price: 12000,
    sold: 168,
    status: "Aktif",
    emoji: "☕",
    tint: "#ede9fe",
  },
  {
    id: "m-11",
    name: "Lemon Tea",
    category: "Non-Kopi",
    hpp: 4200,
    price: 15000,
    sold: 132,
    status: "Aktif",
    emoji: "🍋",
    tint: "#fef9c3",
  },
  {
    id: "m-12",
    name: "Brownies",
    category: "Snack",
    hpp: 8900,
    price: 18000,
    sold: 58,
    status: "Nonaktif",
    emoji: "🍫",
    tint: "#fce7f3",
  },
  {
    id: "m-13",
    name: "Es Kopi Susu Pandan",
    category: "Kopi",
    hpp: 9400,
    price: 24000,
    sold: 121,
    status: "Aktif",
    emoji: "🥤",
    tint: "#dcfce7",
  },
  {
    id: "m-14",
    name: "Americano Dingin",
    category: "Kopi",
    hpp: 5600,
    price: 19000,
    sold: 104,
    status: "Aktif",
    emoji: "🧊",
    tint: "#dbeafe",
  },
  {
    id: "m-15",
    name: "Croissant Butter",
    category: "Makanan",
    hpp: 10200,
    price: 19000,
    sold: 88,
    status: "Aktif",
    emoji: "🥐",
    tint: "#ffedd5",
  },
  {
    id: "m-16",
    name: "Matcha Strawberry",
    category: "Non-Kopi",
    hpp: 11200,
    price: 27000,
    sold: 76,
    status: "Aktif",
    emoji: "🍓",
    tint: "#ffe4e6",
  },
  {
    id: "m-17",
    name: "Teh Tarik",
    category: "Non-Kopi",
    hpp: 4800,
    price: 16000,
    sold: 91,
    status: "Aktif",
    emoji: "🫖",
    tint: "#fef3c7",
  },
  {
    id: "m-18",
    name: "Donat Gula",
    category: "Snack",
    hpp: 6200,
    price: 13000,
    sold: 67,
    status: "Aktif",
    emoji: "🍩",
    tint: "#fce7f3",
  },
];

export const radarData = [
  { subject: "Kopi", value: 42 },
  { subject: "Non-Kopi", value: 30 },
  { subject: "Makanan", value: 22 },
  { subject: "Snack", value: 18 },
  { subject: "Dessert", value: 12 },
  { subject: "Lainnya", value: 8 },
];

export const salesData = [
  { day: "Sen", value: 1240 },
  { day: "Sel", value: 1780 },
  { day: "Rab", value: 1520 },
  { day: "Kam", value: 2240 },
  { day: "Jum", value: 1960 },
  { day: "Sab", value: 2810 },
  { day: "Min", value: 2440 },
];

export const topSellers = initialMenus.slice(0, 3);

export const lowStock = [
  { name: "Susu UHT", days: 2, level: "kritis" },
  { name: "Gula aren", days: 4, level: "menipis" },
  { name: "Cup 22 oz", days: 6, level: "menipis" },
];

export function menuMargin(item: MenuItem): number {
  return Math.round(((item.price - item.hpp) / item.price) * 100);
}

export type StockItem = {
  id: string;
  name: string;
  purchaseUnit: string;
  usageUnit: string;
  conversion: number;
  price: number;
  stock: number;
  minStock: number;
  dailyUsage: number;
  leadTime: number;
  safetyStock: number;
  emoji: string;
  tint: string;
};

export const initialStock: StockItem[] = [
  {
    id: "i-susu",
    name: "Susu UHT",
    purchaseUnit: "liter",
    usageUnit: "ml",
    conversion: 1000,
    price: 18000,
    stock: 4000,
    minStock: 8000,
    dailyUsage: 2000,
    leadTime: 1,
    safetyStock: 2000,
    emoji: "🥛",
    tint: "#e0f2fe",
  },
  {
    id: "i-gula",
    name: "Gula aren cair",
    purchaseUnit: "liter",
    usageUnit: "ml",
    conversion: 1000,
    price: 25000,
    stock: 3400,
    minStock: 5000,
    dailyUsage: 700,
    leadTime: 2,
    safetyStock: 1400,
    emoji: "🍯",
    tint: "#fef3c7",
  },
  {
    id: "i-kopi",
    name: "Kopi blend",
    purchaseUnit: "kg",
    usageUnit: "g",
    conversion: 1000,
    price: 200000,
    stock: 1200,
    minStock: 1000,
    dailyUsage: 400,
    leadTime: 3,
    safetyStock: 1200,
    emoji: "☕",
    tint: "#d8f3ec",
  },
  {
    id: "i-cup",
    name: "Cup 22 oz",
    purchaseUnit: "pcs",
    usageUnit: "pcs",
    conversion: 1,
    price: 1600,
    stock: 240,
    minStock: 100,
    dailyUsage: 40,
    leadTime: 2,
    safetyStock: 80,
    emoji: "🥤",
    tint: "#e2e8f0",
  },
  {
    id: "i-es",
    name: "Es batu",
    purchaseUnit: "kg",
    usageUnit: "g",
    conversion: 1000,
    price: 2000,
    stock: 8000,
    minStock: 5000,
    dailyUsage: 1500,
    leadTime: 1,
    safetyStock: 2000,
    emoji: "🧊",
    tint: "#e0f2fe",
  },
  {
    id: "i-air",
    name: "Air filter",
    purchaseUnit: "liter",
    usageUnit: "ml",
    conversion: 1000,
    price: 1000,
    stock: 50000,
    minStock: 10000,
    dailyUsage: 5000,
    leadTime: 0,
    safetyStock: 0,
    emoji: "💧",
    tint: "#dbeafe",
  },
  {
    id: "i-matcha",
    name: "Matcha powder",
    purchaseUnit: "kg",
    usageUnit: "g",
    conversion: 1000,
    price: 350000,
    stock: 300,
    minStock: 200,
    dailyUsage: 60,
    leadTime: 4,
    safetyStock: 120,
    emoji: "🍵",
    tint: "#dcfce7",
  },
  {
    id: "i-cokelat",
    name: "Cokelat bubuk",
    purchaseUnit: "kg",
    usageUnit: "g",
    conversion: 1000,
    price: 120000,
    stock: 500,
    minStock: 300,
    dailyUsage: 50,
    leadTime: 3,
    safetyStock: 150,
    emoji: "🍫",
    tint: "#fde8e8",
  },
  {
    id: "i-teh",
    name: "Teh celup",
    purchaseUnit: "box",
    usageUnit: "pcs",
    conversion: 25,
    price: 25000,
    stock: 80,
    minStock: 40,
    dailyUsage: 10,
    leadTime: 3,
    safetyStock: 20,
    emoji: "🫖",
    tint: "#fef3c7",
  },
  {
    id: "i-lemon",
    name: "Lemon",
    purchaseUnit: "kg",
    usageUnit: "g",
    conversion: 1000,
    price: 30000,
    stock: 2000,
    minStock: 1000,
    dailyUsage: 300,
    leadTime: 2,
    safetyStock: 600,
    emoji: "🍋",
    tint: "#fef9c3",
  },
  {
    id: "i-kemasan",
    name: "Kemasan makanan",
    purchaseUnit: "pcs",
    usageUnit: "pcs",
    conversion: 1,
    price: 1200,
    stock: 180,
    minStock: 80,
    dailyUsage: 30,
    leadTime: 2,
    safetyStock: 60,
    emoji: "📦",
    tint: "#f1f5f9",
  },
  {
    id: "i-bahan",
    name: "Bahan utama",
    purchaseUnit: "kg",
    usageUnit: "g",
    conversion: 1000,
    price: 80000,
    stock: 5000,
    minStock: 2000,
    dailyUsage: 800,
    leadTime: 2,
    safetyStock: 1600,
    emoji: "🥣",
    tint: "#fff1e2",
  },
];

export type RecipeLine = {
  ingredientId: string;
  name: string;
  qty: number;
  unit: string;
  unitCost: number;
  cost: number;
};

export type Recipe = {
  menuId: string;
  yieldPct: number;
  wastePct: number;
  lines: RecipeLine[];
};

const exactKopiSusu: RecipeLine[] = [
  {
    ingredientId: "i-kopi",
    name: "Kopi blend",
    qty: 18,
    unit: "g",
    unitCost: 200,
    cost: 3600,
  },
  {
    ingredientId: "i-susu",
    name: "Susu UHT full cream",
    qty: 120,
    unit: "ml",
    unitCost: 18,
    cost: 2160,
  },
  {
    ingredientId: "i-gula",
    name: "Gula aren cair",
    qty: 40,
    unit: "ml",
    unitCost: 25,
    cost: 1000,
  },
  {
    ingredientId: "i-es",
    name: "Es batu",
    qty: 150,
    unit: "g",
    unitCost: 2,
    cost: 300,
  },
  {
    ingredientId: "i-cup",
    name: "Cup 22 oz + lid",
    qty: 1,
    unit: "set",
    unitCost: 1600,
    cost: 1600,
  },
];

function buildRecipe(menu: MenuItem): Recipe {
  if (menu.id === "m-01") {
    return {
      menuId: menu.id,
      yieldPct: 100,
      wastePct: 5,
      lines: exactKopiSusu,
    };
  }

  const subtotal = Math.round(menu.hpp / 1.05);

  if (menu.category === "Kopi") {
    const kopi = Math.round(subtotal * 0.64);
    const cup = Math.round(subtotal * 0.28);
    const air = subtotal - kopi - cup;
    return {
      menuId: menu.id,
      yieldPct: 100,
      wastePct: 5,
      lines: [
        {
          ingredientId: "i-kopi",
          name: "Kopi blend",
          qty: 16,
          unit: "g",
          unitCost: Math.max(1, Math.round(kopi / 16)),
          cost: kopi,
        },
        {
          ingredientId: "i-air",
          name: "Air filter",
          qty: 150,
          unit: "ml",
          unitCost: Math.max(1, Math.round(air / 150)),
          cost: air,
        },
        {
          ingredientId: "i-cup",
          name: "Cup + lid",
          qty: 1,
          unit: "set",
          unitCost: cup,
          cost: cup,
        },
      ],
    };
  }

  if (menu.category === "Non-Kopi") {
    const susu = Math.round(subtotal * 0.48);
    const rasa = Math.round(subtotal * 0.32);
    const cup = subtotal - susu - rasa;
    return {
      menuId: menu.id,
      yieldPct: 100,
      wastePct: 5,
      lines: [
        {
          ingredientId: "i-susu",
          name: "Susu UHT",
          qty: 120,
          unit: "ml",
          unitCost: Math.max(1, Math.round(susu / 120)),
          cost: susu,
        },
        {
          ingredientId: "i-bahan",
          name: "Bahan rasa",
          qty: 20,
          unit: "g",
          unitCost: Math.max(1, Math.round(rasa / 20)),
          cost: rasa,
        },
        {
          ingredientId: "i-cup",
          name: "Cup + lid",
          qty: 1,
          unit: "set",
          unitCost: cup,
          cost: cup,
        },
      ],
    };
  }

  const bahan = Math.round(subtotal * 0.68);
  const kemasan = subtotal - bahan;
  return {
    menuId: menu.id,
    yieldPct: 100,
    wastePct: 5,
    lines: [
      {
        ingredientId: "i-bahan",
        name: "Bahan utama",
        qty: 1,
        unit: "porsi",
        unitCost: bahan,
        cost: bahan,
      },
      {
        ingredientId: "i-kemasan",
        name: "Kemasan",
        qty: 1,
        unit: "pcs",
        unitCost: kemasan,
        cost: kemasan,
      },
    ],
  };
}

export const recipes: Record<string, Recipe> = Object.fromEntries(
  initialMenus.map((menu) => [menu.id, buildRecipe(menu)]),
);

export type SaleRecord = {
  id: string;
  time: string;
  occurredAt: string;
  items: Array<{
    menuId?: string;
    name: string;
    qty: number;
    price: number;
    unitHpp?: number;
    note?: string;
  }>;
  subtotal?: number;
  discount?: number;
  total: number;
  channel: string;
  payment: string;
  idempotencyKey?: string;
  voidedAt?: string;
};

export const recentSales: SaleRecord[] = [
  {
    id: "s-01",
    time: "12:42",
    occurredAt: "2026-12-01T12:42:00+07:00",
    items: [
      {
        menuId: "m-01",
        name: "Es Kopi Susu Gula Aren",
        qty: 2,
        price: 22000,
        unitHpp: 9093,
      },
    ],
    subtotal: 44000,
    discount: 0,
    total: 44000,
    channel: "Dine in",
    payment: "QRIS",
    idempotencyKey: "demo-s-01",
  },
  {
    id: "s-02",
    time: "12:38",
    occurredAt: "2026-12-01T12:38:00+07:00",
    items: [
      {
        menuId: "m-02",
        name: "Americano",
        qty: 1,
        price: 18000,
        unitHpp: 5200,
      },
    ],
    subtotal: 18000,
    discount: 0,
    total: 18000,
    channel: "Take away",
    payment: "Tunai",
    idempotencyKey: "demo-s-02",
  },
  {
    id: "s-03",
    time: "12:31",
    occurredAt: "2026-12-01T12:31:00+07:00",
    items: [
      {
        menuId: "m-03",
        name: "Matcha Latte",
        qty: 1,
        price: 25000,
        unitHpp: 9800,
      },
    ],
    subtotal: 25000,
    discount: 0,
    total: 25000,
    channel: "Ojol",
    payment: "QRIS",
    idempotencyKey: "demo-s-03",
  },
  {
    id: "s-04",
    time: "12:24",
    occurredAt: "2026-12-01T12:24:00+07:00",
    items: [
      {
        menuId: "m-04",
        name: "Croissant Cokelat",
        qty: 2,
        price: 20000,
        unitHpp: 13000,
      },
    ],
    subtotal: 40000,
    discount: 0,
    total: 40000,
    channel: "Dine in",
    payment: "Kartu",
    idempotencyKey: "demo-s-04",
  },
  {
    id: "s-05",
    time: "12:18",
    occurredAt: "2026-12-01T12:18:00+07:00",
    items: [
      {
        menuId: "m-13",
        name: "Es Kopi Susu Pandan",
        qty: 1,
        price: 24000,
        unitHpp: 9400,
      },
    ],
    subtotal: 24000,
    discount: 0,
    total: 24000,
    channel: "Take away",
    payment: "QRIS",
    idempotencyKey: "demo-s-05",
  },
];

export const hourlySales = [
  { hour: "08", value: 42 },
  { hour: "09", value: 68 },
  { hour: "10", value: 55 },
  { hour: "11", value: 74 },
  { hour: "12", value: 112 },
  { hour: "13", value: 96 },
  { hour: "14", value: 61 },
  { hour: "15", value: 58 },
  { hour: "16", value: 72 },
  { hour: "17", value: 88 },
  { hour: "18", value: 104 },
  { hour: "19", value: 79 },
  { hour: "20", value: 52 },
  { hour: "21", value: 31 },
];

export const channelData = [
  { name: "Dine in", value: 52, color: "#ea580c" },
  { name: "Take away", value: 31, color: "#f97316" },
  { name: "Ojol", value: 17, color: "#fdba74" },
];

export const expenseBreakdown = [
  { name: "Bahan baku", value: 16380000, color: "#ea580c" },
  { name: "Gaji", value: 6500000, color: "#f97316" },
  { name: "Sewa", value: 4500000, color: "#fb923c" },
  { name: "Listrik & lain", value: 2500000, color: "#fdba74" },
];

export const cashflowData = [
  { month: "Jul", masuk: 32, keluar: 24 },
  { month: "Agu", masuk: 35, keluar: 26 },
  { month: "Sep", masuk: 33, keluar: 25 },
  { month: "Okt", masuk: 38, keluar: 27 },
  { month: "Nov", masuk: 41, keluar: 30 },
];

export const financeSummary = {
  revenue: 41400000,
  hpp: 16380000,
  gross: 25020000,
  opex: 13500000,
  net: 11520000,
  marginPct: 27.8,
  bepCups: 971,
  bepPerDay: 32,
};

export type Expense = {
  id: string;
  category: "Bahan baku" | "Gaji" | "Sewa" | "Operasional" | "Lainnya";
  amount: number;
  occurredAt: string;
  note: string;
};

export const initialExpenses: Expense[] = [
  {
    id: "e-gaji",
    category: "Gaji",
    amount: 6500000,
    occurredAt: "2026-11-01T00:00:00+07:00",
    note: "Gaji 2 barista + 1 kasir",
  },
  {
    id: "e-sewa",
    category: "Sewa",
    amount: 4500000,
    occurredAt: "2026-11-01T00:00:00+07:00",
    note: "Sewa tempat bulan November",
  },
  {
    id: "e-listrik",
    category: "Operasional",
    amount: 2500000,
    occurredAt: "2026-11-05T00:00:00+07:00",
    note: "Listrik, air, internet, kebersihan",
  },
];

export type StockMovement = {
  id: string;
  ingredientId: string;
  type: "masuk" | "pakai" | "waste" | "opname";
  qty: number;
  unitCost: number;
  occurredAt: string;
  note: string;
};

export type BusinessSettings = {
  name: string;
  owner: string;
  category: string;
  city: string;
  scale: string;
  employees: number;
  openHours: string;
  closeHours: string;
  salesModel: string[];
  targetMargin: number;
  wastePct: number;
  priceRounding: number;
  minMargin: number;
  notifStock: boolean;
  notifDaily: boolean;
  notifAi: boolean;
};

export const initialSettings: BusinessSettings = {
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
  notifStock: true,
  notifDaily: true,
  notifAi: false,
};

/** Data pembanding mingguan untuk pertanyaan “kenapa laba turun”. */
export const weeklySummary = {
  thisWeek: {
    label: "24–30 Nov 2026",
    revenue: 9_840_000,
    hpp: 4_310_000,
    opex: 3_400_000,
    net: 2_130_000,
  },
  lastWeek: {
    label: "17–23 Nov 2026",
    revenue: 10_120_000,
    hpp: 4_020_000,
    opex: 3_300_000,
    net: 2_800_000,
  },
};

