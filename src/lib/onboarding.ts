import { calculateHpp, marginPercent } from "@/lib/calc";
import type {
  BusinessSettings,
  MenuItem,
  Recipe,
  RecipeLine,
  StockItem,
} from "@/lib/data";

/**
 * Analisis cerita onboarding.
 * Deterministik dan lokal: kata kunci cerita memilih preset usaha,
 * lalu preset itu menyusun profil, bahan, menu, dan resep awal.
 */

type IngredientPreset = {
  key: string;
  name: string;
  purchaseUnit: string;
  usageUnit: string;
  conversion: number;
  price: number;
  stock: number;
  dailyUsage: number;
  emoji: string;
  tint: string;
};

type MenuPreset = {
  name: string;
  price: number;
  emoji: string;
  tint: string;
  lines: Array<[string, number]>;
};

export type BusinessPreset = {
  key: string;
  label: string;
  scale: string;
  models: string[];
  ingredients: IngredientPreset[];
  menus: MenuPreset[];
  sample: number;
  yieldPct: number;
  wastePct: number;
};

const TINTS = {
  orange: "#ffe8d5",
  yellow: "#fff7d6",
  blue: "#e0f2fe",
  green: "#dcfce7",
  purple: "#f3e8ff",
  rose: "#ffe4e6",
};

function ing(
  key: string,
  name: string,
  purchaseUnit: string,
  usageUnit: string,
  conversion: number,
  price: number,
  emoji: string,
  tint: string,
  dailyUsage = Math.round(conversion * 0.25),
  stock = Math.round(conversion * 2.4),
): IngredientPreset {
  return {
    key,
    name,
    purchaseUnit,
    usageUnit,
    conversion,
    price,
    stock,
    dailyUsage,
    emoji,
    tint,
  };
}

const bakery: BusinessPreset = {
  key: "bakery",
  label: "Bakery",
  scale: "30 porsi/hari",
  models: ["Take away", "Ojol", "Pre-order"],
  yieldPct: 94,
  wastePct: 4,
  sample: 1,
  ingredients: [
    ing("tepung", "Tepung protein tinggi", "kg", "g", 1000, 12000, "🌾", TINTS.yellow, 900, 6000),
    ing("butter", "Butter tawar", "kg", "g", 1000, 70000, "🧈", TINTS.yellow, 350, 2400),
    ing("gula", "Gula pasir", "kg", "g", 1000, 14000, "🍚", TINTS.orange, 250, 2000),
    ing("telur", "Telur ayam", "tray", "butir", 30, 69000, "🥚", TINTS.orange, 9, 60),
    ing("susu", "Susu UHT", "liter", "ml", 1000, 18000, "🥛", TINTS.blue, 500, 4000),
    ing("ragi", "Ragi instan", "kg", "g", 1000, 45000, "🫧", TINTS.green, 30, 300),
    ing("cokelat", "Cokelat couverture", "kg", "g", 1000, 85000, "🍫", TINTS.orange, 180, 1200),
    ing("keju", "Keju cheddar", "kg", "g", 1000, 95000, "🧀", TINTS.yellow, 90, 700),
  ],
  menus: [
    { name: "Roti Sobek Cokelat", price: 28000, emoji: "🍞", tint: TINTS.orange, lines: [["tepung", 120], ["gula", 20], ["susu", 60], ["butter", 25], ["cokelat", 30], ["ragi", 3]] },
    { name: "Croissant Butter", price: 25000, emoji: "🥐", tint: TINTS.yellow, lines: [["tepung", 110], ["butter", 55], ["susu", 40], ["gula", 12], ["ragi", 3]] },
    { name: "Pain au Chocolat", price: 27000, emoji: "🥐", tint: TINTS.orange, lines: [["tepung", 110], ["butter", 50], ["cokelat", 35], ["susu", 40], ["gula", 12]] },
    { name: "Cinnamon Roll", price: 24000, emoji: "🧁", tint: TINTS.rose, lines: [["tepung", 115], ["butter", 35], ["gula", 30], ["susu", 50], ["ragi", 3]] },
    { name: "Banana Bread", price: 22000, emoji: "🍌", tint: TINTS.yellow, lines: [["tepung", 100], ["telur", 1], ["butter", 40], ["gula", 45], ["susu", 30]] },
    { name: "Brownies Fudgy", price: 26000, emoji: "🍫", tint: TINTS.orange, lines: [["cokelat", 45], ["butter", 45], ["telur", 1], ["gula", 40], ["tepung", 45]] },
    { name: "Sourdough Loaf", price: 32000, emoji: "🥖", tint: TINTS.yellow, lines: [["tepung", 200], ["susu", 30], ["ragi", 2]] },
    { name: "Bolu Pandan", price: 21000, emoji: "🍰", tint: TINTS.green, lines: [["tepung", 90], ["telur", 2], ["gula", 50], ["butter", 30], ["susu", 40]] },
  ],
};

const kopi: BusinessPreset = {
  key: "kopi",
  label: "Kedai kopi",
  scale: "60 cup/hari",
  models: ["Dine in", "Take away", "Ojol"],
  yieldPct: 100,
  wastePct: 5,
  sample: 0,
  ingredients: [
    ing("kopi", "Kopi blend", "kg", "g", 1000, 200000, "☕", TINTS.orange, 360, 2400),
    ing("susu", "Susu UHT", "liter", "ml", 1000, 18000, "🥛", TINTS.blue, 3000, 8000),
    ing("gula", "Gula aren cair", "liter", "ml", 1000, 25000, "🍯", TINTS.orange, 900, 3400),
    ing("cup", "Cup + lid", "pack", "pcs", 50, 80000, "🥤", TINTS.blue, 45, 200),
    ing("es", "Es batu", "kg", "g", 1000, 5000, "🧊", TINTS.blue, 2500, 9000),
    ing("matcha", "Matcha bubuk", "kg", "g", 1000, 350000, "🍵", TINTS.green, 45, 300),
    ing("cokelat", "Cokelat bubuk", "kg", "g", 1000, 90000, "🍫", TINTS.orange, 60, 400),
    ing("roti", "Croissant", "pcs", "pcs", 1, 9000, "🥐", TINTS.yellow, 8, 24),
  ],
  menus: [
    { name: "Es Kopi Susu Gula Aren", price: 22000, emoji: "🥤", tint: TINTS.orange, lines: [["kopi", 18], ["susu", 120], ["gula", 40], ["es", 100], ["cup", 1]] },
    { name: "Americano", price: 18000, emoji: "☕", tint: TINTS.orange, lines: [["kopi", 18], ["es", 120], ["cup", 1]] },
    { name: "Matcha Latte", price: 24000, emoji: "🍵", tint: TINTS.green, lines: [["matcha", 6], ["susu", 150], ["gula", 20], ["es", 100], ["cup", 1]] },
    { name: "Cokelat Panas", price: 20000, emoji: "🍫", tint: TINTS.orange, lines: [["cokelat", 20], ["susu", 180], ["gula", 15], ["cup", 1]] },
    { name: "Croissant Cokelat", price: 18000, emoji: "🥐", tint: TINTS.yellow, lines: [["roti", 1]] },
    { name: "Banana Cake", price: 15000, emoji: "🍌", tint: TINTS.yellow, lines: [["roti", 1]] },
    { name: "Manual Brew", price: 25000, emoji: "☕", tint: TINTS.orange, lines: [["kopi", 20], ["cup", 1]] },
    { name: "Air Mineral", price: 6000, emoji: "💧", tint: TINTS.blue, lines: [["cup", 1]] },
  ],
};

const warung: BusinessPreset = {
  key: "warung",
  label: "Warung makan",
  scale: "50 porsi/hari",
  models: ["Dine in", "Take away", "Ojol"],
  yieldPct: 100,
  wastePct: 3,
  sample: 0,
  ingredients: [
    ing("beras", "Beras", "kg", "g", 1000, 14000, "🍚", TINTS.yellow, 5000, 15000),
    ing("ayam", "Ayam potong", "kg", "g", 1000, 38000, "🍗", TINTS.orange, 2500, 7000),
    ing("telur", "Telur ayam", "tray", "butir", 30, 69000, "🥚", TINTS.orange, 12, 60),
    ing("minyak", "Minyak goreng", "liter", "ml", 1000, 17000, "🫗", TINTS.yellow, 700, 3000),
    ing("bumbu", "Bumbu dasar", "pack", "pack", 1, 6000, "🧄", TINTS.orange, 3, 10),
    ing("sayur", "Sayur segar", "kg", "g", 1000, 8000, "🥬", TINTS.green, 1500, 4000),
    ing("tempe", "Tempe", "papan", "papan", 1, 6000, "🟫", TINTS.yellow, 4, 12),
    ing("teh", "Teh celup", "box", "pcs", 25, 8000, "🍵", TINTS.green, 20, 75),
    ing("gula", "Gula pasir", "kg", "g", 1000, 14000, "🍚", TINTS.orange, 400, 1500),
    ing("air", "Air mineral", "dus", "botol", 24, 48000, "💧", TINTS.blue, 10, 48),
  ],
  menus: [
    { name: "Nasi Goreng Kampung", price: 20000, emoji: "🍛", tint: TINTS.orange, lines: [["beras", 120], ["telur", 1], ["minyak", 15], ["bumbu", 1], ["ayam", 40]] },
    { name: "Ayam Geprek", price: 22000, emoji: "🍗", tint: TINTS.orange, lines: [["beras", 120], ["ayam", 130], ["minyak", 30], ["bumbu", 1], ["sayur", 40]] },
    { name: "Mie Goreng", price: 18000, emoji: "🍜", tint: TINTS.yellow, lines: [["beras", 60], ["telur", 1], ["minyak", 15], ["bumbu", 1], ["sayur", 50]] },
    { name: "Nasi Ayam Bakar", price: 25000, emoji: "🍗", tint: TINTS.orange, lines: [["beras", 120], ["ayam", 140], ["bumbu", 1], ["sayur", 40]] },
    { name: "Tempe Mendoan", price: 8000, emoji: "🟫", tint: TINTS.yellow, lines: [["tempe", 1], ["minyak", 20], ["bumbu", 1]] },
    { name: "Es Teh Manis", price: 5000, emoji: "🥤", tint: TINTS.green, lines: [["teh", 1], ["gula", 25]] },
    { name: "Soto Ayam", price: 17000, emoji: "🍲", tint: TINTS.yellow, lines: [["beras", 80], ["ayam", 90], ["bumbu", 1], ["sayur", 50]] },
    { name: "Air Mineral", price: 4000, emoji: "💧", tint: TINTS.blue, lines: [["air", 1]] },
  ],
};

const katering: BusinessPreset = {
  key: "katering",
  label: "Katering rumahan",
  scale: "40 box/hari",
  models: ["Pre-order", "Ojol", "Take away"],
  yieldPct: 100,
  wastePct: 4,
  sample: 0,
  ingredients: [
    ing("beras", "Beras", "kg", "g", 1000, 14000, "🍚", TINTS.yellow, 6000, 18000),
    ing("ayam", "Ayam potong", "kg", "g", 1000, 38000, "🍗", TINTS.orange, 3000, 8000),
    ing("ikan", "Ikan segar", "kg", "g", 1000, 45000, "🐟", TINTS.blue, 1200, 4000),
    ing("sayur", "Sayur segar", "kg", "g", 1000, 8000, "🥬", TINTS.green, 2000, 5000),
    ing("telur", "Telur ayam", "tray", "butir", 30, 69000, "🥚", TINTS.orange, 15, 60),
    ing("minyak", "Minyak goreng", "liter", "ml", 1000, 17000, "🫗", TINTS.yellow, 800, 3000),
    ing("bumbu", "Bumbu dasar", "pack", "pack", 1, 6000, "🧄", TINTS.orange, 4, 14),
    ing("box", "Box makan", "pack", "pcs", 25, 30000, "📦", TINTS.orange, 45, 150),
    ing("buah", "Buah potong", "kg", "g", 1000, 20000, "🍉", TINTS.rose, 600, 2000),
  ],
  menus: [
    { name: "Nasi Kotak Ayam", price: 28000, emoji: "🍱", tint: TINTS.orange, lines: [["beras", 130], ["ayam", 120], ["sayur", 60], ["bumbu", 1], ["box", 1]] },
    { name: "Nasi Kotak Ikan", price: 30000, emoji: "🍱", tint: TINTS.blue, lines: [["beras", 130], ["ikan", 120], ["sayur", 60], ["bumbu", 1], ["box", 1]] },
    { name: "Tumpeng Mini", price: 150000, emoji: "🍚", tint: TINTS.yellow, lines: [["beras", 700], ["ayam", 500], ["telur", 4], ["sayur", 300], ["box", 1]] },
    { name: "Snack Box", price: 15000, emoji: "🧁", tint: TINTS.rose, lines: [["beras", 40], ["telur", 1], ["box", 1]] },
    { name: "Ayam Opor", price: 25000, emoji: "🍗", tint: TINTS.orange, lines: [["ayam", 150], ["sayur", 50], ["bumbu", 1], ["box", 1]] },
    { name: "Sayur Lodeh", price: 12000, emoji: "🥘", tint: TINTS.green, lines: [["sayur", 150], ["bumbu", 1], ["box", 1]] },
    { name: "Es Buah", price: 10000, emoji: "🍹", tint: TINTS.rose, lines: [["buah", 120], ["box", 1]] },
    { name: "Air Mineral", price: 4000, emoji: "💧", tint: TINTS.blue, lines: [["box", 1]] },
  ],
};

const minuman: BusinessPreset = {
  key: "minuman",
  label: "Minuman",
  scale: "80 cup/hari",
  models: ["Take away", "Ojol", "Dine in"],
  yieldPct: 100,
  wastePct: 4,
  sample: 0,
  ingredients: [
    ing("teh", "Teh celup", "box", "pcs", 25, 8000, "🍵", TINTS.green, 40, 150),
    ing("gula", "Gula cair", "liter", "ml", 1000, 16000, "🍯", TINTS.orange, 1500, 5000),
    ing("jeruk", "Jeruk peras", "kg", "g", 1000, 15000, "🍊", TINTS.orange, 1200, 4000),
    ing("alpukat", "Alpukat", "kg", "g", 1000, 32000, "🥑", TINTS.green, 800, 2500),
    ing("susu", "Susu UHT", "liter", "ml", 1000, 18000, "🥛", TINTS.blue, 2000, 6000),
    ing("boba", "Boba", "kg", "g", 1000, 45000, "🟤", TINTS.orange, 400, 1500),
    ing("mangga", "Mangga", "kg", "g", 1000, 25000, "🥭", TINTS.yellow, 700, 2000),
    ing("cup", "Cup + lid", "pack", "pcs", 50, 80000, "🥤", TINTS.blue, 60, 250),
  ],
  menus: [
    { name: "Es Teh Manis", price: 5000, emoji: "🥤", tint: TINTS.green, lines: [["teh", 1], ["gula", 25], ["cup", 1]] },
    { name: "Es Jeruk", price: 8000, emoji: "🍊", tint: TINTS.orange, lines: [["jeruk", 90], ["gula", 20], ["cup", 1]] },
    { name: "Jus Alpukat", price: 15000, emoji: "🥑", tint: TINTS.green, lines: [["alpukat", 120], ["susu", 80], ["gula", 20], ["cup", 1]] },
    { name: "Boba Brown Sugar", price: 18000, emoji: "🧋", tint: TINTS.orange, lines: [["boba", 60], ["susu", 150], ["gula", 25], ["cup", 1]] },
    { name: "Lemon Tea", price: 10000, emoji: "🍋", tint: TINTS.yellow, lines: [["teh", 1], ["jeruk", 50], ["gula", 20], ["cup", 1]] },
    { name: "Smoothie Mangga", price: 16000, emoji: "🥭", tint: TINTS.yellow, lines: [["mangga", 130], ["susu", 70], ["gula", 15], ["cup", 1]] },
    { name: "Kopi Susu", price: 18000, emoji: "🥤", tint: TINTS.orange, lines: [["susu", 140], ["gula", 25], ["cup", 1]] },
    { name: "Air Mineral", price: 4000, emoji: "💧", tint: TINTS.blue, lines: [["cup", 1]] },
  ],
};

const dessert: BusinessPreset = {
  key: "dessert",
  label: "Dessert",
  scale: "35 porsi/hari",
  models: ["Take away", "Ojol", "Dine in"],
  yieldPct: 96,
  wastePct: 3,
  sample: 0,
  ingredients: [
    ing("susu", "Susu UHT", "liter", "ml", 1000, 18000, "🥛", TINTS.blue, 1800, 5000),
    ing("krim", "Krim kental", "liter", "ml", 1000, 45000, "🍦", TINTS.yellow, 700, 2000),
    ing("gula", "Gula pasir", "kg", "g", 1000, 14000, "🍚", TINTS.orange, 400, 1500),
    ing("cokelat", "Cokelat couverture", "kg", "g", 1000, 85000, "🍫", TINTS.orange, 250, 1000),
    ing("tepung", "Tepung protein sedang", "kg", "g", 1000, 11000, "🌾", TINTS.yellow, 300, 1200),
    ing("telur", "Telur ayam", "tray", "butir", 30, 69000, "🥚", TINTS.orange, 8, 40),
    ing("keju", "Cream cheese", "kg", "g", 1000, 120000, "🧀", TINTS.yellow, 200, 800),
    ing("buah", "Buah segar", "kg", "g", 1000, 25000, "🍓", TINTS.rose, 500, 1600),
  ],
  menus: [
    { name: "Es Krim Vanila", price: 15000, emoji: "🍦", tint: TINTS.yellow, lines: [["susu", 100], ["krim", 50], ["gula", 25]] },
    { name: "Puding Cokelat", price: 12000, emoji: "🍮", tint: TINTS.orange, lines: [["susu", 120], ["cokelat", 20], ["gula", 20]] },
    { name: "Cheesecake Slice", price: 28000, emoji: "🍰", tint: TINTS.yellow, lines: [["keju", 60], ["krim", 40], ["gula", 20], ["tepung", 25], ["telur", 1]] },
    { name: "Fruit Tart", price: 25000, emoji: "🥧", tint: TINTS.rose, lines: [["tepung", 40], ["krim", 30], ["buah", 70], ["gula", 12]] },
    { name: "Mochi", price: 18000, emoji: "🍡", tint: TINTS.purple, lines: [["tepung", 35], ["gula", 20], ["susu", 50]] },
    { name: "Gelato Matcha", price: 22000, emoji: "🍨", tint: TINTS.green, lines: [["susu", 90], ["krim", 45], ["gula", 22]] },
    { name: "Milkshake Cokelat", price: 20000, emoji: "🥤", tint: TINTS.orange, lines: [["susu", 150], ["cokelat", 25], ["krim", 30]] },
    { name: "Brownies", price: 15000, emoji: "🍫", tint: TINTS.orange, lines: [["cokelat", 35], ["tepung", 30], ["telur", 1], ["gula", 25]] },
  ],
};

const MENU_CATEGORY: Record<string, Record<string, string>> = {
  bakery: {
    "Roti Sobek Cokelat": "Roti",
    "Croissant Butter": "Pastry",
    "Pain au Chocolat": "Pastry",
    "Cinnamon Roll": "Pastry",
    "Banana Bread": "Kue",
    "Brownies Fudgy": "Kue",
    "Sourdough Loaf": "Roti",
    "Bolu Pandan": "Kue",
  },
  kopi: {
    "Es Kopi Susu Gula Aren": "Kopi",
    Americano: "Kopi",
    "Matcha Latte": "Non-Kopi",
    "Cokelat Panas": "Non-Kopi",
    "Croissant Cokelat": "Makanan",
    "Banana Cake": "Snack",
    "Manual Brew": "Kopi",
    "Air Mineral": "Non-Kopi",
  },
  warung: {
    "Nasi Goreng Kampung": "Makanan",
    "Ayam Geprek": "Makanan",
    "Mie Goreng": "Makanan",
    "Nasi Ayam Bakar": "Makanan",
    "Tempe Mendoan": "Snack",
    "Es Teh Manis": "Minuman",
    "Soto Ayam": "Makanan",
    "Air Mineral": "Minuman",
  },
  katering: {
    "Nasi Kotak Ayam": "Nasi Kotak",
    "Nasi Kotak Ikan": "Nasi Kotak",
    "Tumpeng Mini": "Nasi Kotak",
    "Snack Box": "Snack",
    "Ayam Opor": "Lauk",
    "Sayur Lodeh": "Lauk",
    "Es Buah": "Minuman",
    "Air Mineral": "Minuman",
  },
  minuman: {
    "Es Teh Manis": "Teh",
    "Es Jeruk": "Jus",
    "Jus Alpukat": "Jus",
    "Boba Brown Sugar": "Boba",
    "Lemon Tea": "Teh",
    "Smoothie Mangga": "Jus",
    "Kopi Susu": "Kopi",
    "Air Mineral": "Teh",
  },
  dessert: {
    "Es Krim Vanila": "Es Krim",
    "Puding Cokelat": "Puding",
    "Cheesecake Slice": "Kue",
    "Fruit Tart": "Kue",
    Mochi: "Kue",
    "Gelato Matcha": "Es Krim",
    "Milkshake Cokelat": "Minuman",
    Brownies: "Kue",
  },
};

const PRESETS = [kopi, bakery, warung, katering, minuman, dessert];

const CITY_NAMES = [
  "Bandung", "Jakarta", "Surabaya", "Yogyakarta", "Semarang", "Medan",
  "Makassar", "Denpasar", "Bali", "Bogor", "Depok", "Tangerang", "Bekasi",
  "Malang", "Solo", "Palembang", "Balikpapan", "Pekanbaru", "Samarinda",
  "Cirebon", "Sidoarjo", "Batam",
];

const KEYWORDS: Array<[string, RegExp]> = [
  ["kopi", /\b(kopi|coffee|kafe|cafe|espresso|latte|barista|manual brew)\b/i],
  ["bakery", /\b(bakery|roti|pastry|croissant|kue|bolu|donat|brownies|cake|sourdough)\b/i],
  ["katering", /\b(katering|catering|nasi kotak|tumpeng|snack box|pesanan)\b/i],
  ["minuman", /\b(jus|boba|teh|minuman|smoothie|thai tea)\b/i],
  ["dessert", /\b(dessert|es krim|gelato|puding|cheesecake|mochi)\b/i],
  ["warung", /\b(warung|nasi|ayam|makanan|rumah makan|warteg|soto|bakso|mie|geprek)\b/i],
];

export function categoriesFor(label: string): string[] {
  const preset = PRESETS.find((item) => item.label === label);
  if (!preset) return ["Makanan", "Minuman", "Snack"];
  return [
    ...new Set(
      preset.menus.map(
        (menu) => MENU_CATEGORY[preset.key]?.[menu.name] ?? preset.label,
      ),
    ),
  ];
}

export type StoryResult = {
  preset: BusinessPreset;
  label: string;
  city: string;
  employees: number;
  openHours: string;
  closeHours: string;
  salesModel: string[];
  modules: string[];
  menus: string[];
  sample: {
    name: string;
    emoji: string;
    price: number;
    hpp: number;
    margin: number;
    yieldPct: number;
    wastePct: number;
    lines: Array<{ name: string; qty: number; unit: string; cost: number }>;
  };
};

function detectPreset(story: string): BusinessPreset {
  const text = story.toLowerCase();
  for (const [key, pattern] of KEYWORDS) {
    if (pattern.test(text)) {
      const found = PRESETS.find((preset) => preset.key === key);
      if (found) return found;
    }
  }
  return warung;
}

function detectCity(story: string) {
  const lower = story.toLowerCase();
  return CITY_NAMES.find((city) => lower.includes(city.toLowerCase())) ?? "—";
}

function detectEmployees(story: string) {
  const match = story.match(/(\d{1,2})\s*(?:orang\s*)?(?:karyawan|pegawai|staf|barista)/i)
    ?? story.match(/(?:karyawan|pegawai|staf|barista)\s*(\d{1,2})/i);
  const value = match ? Number(match[1]) : NaN;
  return Number.isFinite(value) && value > 0 && value < 100 ? value : 2;
}

function detectHours(story: string) {
  const match = story.match(
    /(\d{1,2})[.:](\d{2})\s*(?:-|–|—|sampai|s\/d|sd)\s*(\d{1,2})[.:](\d{2})/i,
  );
  if (!match) return { open: "08:00", close: "22:00" };
  const pad = (value: string) => value.padStart(2, "0");
  return {
    open: `${pad(match[1])}:${match[2]}`,
    close: `${pad(match[3])}:${match[4]}`,
  };
}

function detectModels(story: string, fallback: string[]) {
  const text = story.toLowerCase();
  const models: string[] = [];
  if (/(dine in|dine-in|makan di tempat)/.test(text)) models.push("Dine in");
  if (/(take away|takeaway|bungkus|dibawa pulang)/.test(text)) models.push("Take away");
  if (/(ojol|gofood|grabfood|shopeefood|go-food|grab food)/.test(text)) models.push("Ojol");
  if (/(pre-?order|pesan dulu|po\b)/.test(text)) models.push("Pre-order");
  return models.length > 0 ? models : fallback;
}

export function analyzeStory(story: string): StoryResult {
  const preset = detectPreset(story);
  const hours = detectHours(story);
  const sampleMenu = preset.menus[preset.sample];

  const sampleLines = sampleMenu.lines.map(([key, qty]) => {
    const ingredient = preset.ingredients.find((item) => item.key === key);
    const unitCost = ingredient
      ? Math.round((ingredient.price / ingredient.conversion) * 100) / 100
      : 0;
    return {
      name: ingredient?.name ?? key,
      qty,
      unit: ingredient?.usageUnit ?? "pcs",
      unitCost,
      cost: Math.round(qty * unitCost),
    };
  });

  const hpp = calculateHpp(sampleLines, preset.yieldPct, preset.wastePct).hpp;

  return {
    preset,
    label: preset.label,
    city: detectCity(story),
    employees: detectEmployees(story),
    openHours: hours.open,
    closeHours: hours.close,
    salesModel: detectModels(story, preset.models),
    modules: ["Resep & HPP", "Stok", "Kasir", "Laporan", "AI Assistant"],
    menus: preset.menus.map((menu) => menu.name),
    sample: {
      name: sampleMenu.name,
      emoji: sampleMenu.emoji,
      price: sampleMenu.price,
      hpp,
      margin: marginPercent(sampleMenu.price, hpp),
      yieldPct: preset.yieldPct,
      wastePct: preset.wastePct,
      lines: sampleLines,
    },
  };
}

export type WorkspaceSeed = {
  menus: MenuItem[];
  stock: StockItem[];
  recipes: Record<string, Recipe>;
  settings: BusinessSettings;
};

export function buildSeed(
  result: StoryResult,
  identity: { name: string; owner: string; settings: BusinessSettings },
): WorkspaceSeed {
  const { preset } = result;
  const prefix = preset.key;

  const stock: StockItem[] = preset.ingredients.map((item) => ({
    id: `i-${prefix}-${item.key}`,
    name: item.name,
    purchaseUnit: item.purchaseUnit,
    usageUnit: item.usageUnit,
    conversion: item.conversion,
    price: item.price,
    stock: item.stock,
    minStock: Math.round(item.dailyUsage * 4),
    dailyUsage: item.dailyUsage,
    leadTime: 1,
    safetyStock: Math.round(item.dailyUsage * 2),
    emoji: item.emoji,
    tint: item.tint,
  }));

  const recipes: Record<string, Recipe> = {};
  const menus: MenuItem[] = preset.menus.map((menu, index) => {
    const id = `m-${prefix}-${index + 1}`;
    const lines: RecipeLine[] = menu.lines.map(([key, qty]) => {
      const ingredient = preset.ingredients.find((item) => item.key === key);
      const unitCost = ingredient
        ? Math.round((ingredient.price / ingredient.conversion) * 100) / 100
        : 0;
      return {
        ingredientId: `i-${prefix}-${key}`,
        name: ingredient?.name ?? key,
        qty,
        unit: ingredient?.usageUnit ?? "pcs",
        unitCost,
        cost: Math.round(qty * unitCost),
      };
    });

    const hppResult = calculateHpp(lines, preset.yieldPct, preset.wastePct);
    recipes[id] = {
      menuId: id,
      yieldPct: preset.yieldPct,
      wastePct: preset.wastePct,
      lines,
    };

    return {
      id,
      name: menu.name,
      category: MENU_CATEGORY[preset.key]?.[menu.name] ?? preset.label,
      hpp: hppResult.hpp,
      hppRaw: hppResult.hppRaw,
      hppCalculatedAt: new Date().toISOString(),
      price: menu.price,
      sold: 0,
      status:
        marginPercent(menu.price, hppResult.hpp) < identity.settings.minMargin
          ? "Margin rendah"
          : "Aktif",
      emoji: menu.emoji,
      tint: menu.tint,
      targetMargin: identity.settings.targetMargin,
      channels: result.salesModel,
    };
  });

  return {
    menus,
    stock,
    recipes,
    settings: {
      ...identity.settings,
      name: identity.name,
      owner: identity.owner,
      category: result.label,
      city: result.city,
      scale: preset.scale,
      employees: result.employees,
      openHours: result.openHours,
      closeHours: result.closeHours,
      salesModel: result.salesModel,
      wastePct: preset.wastePct,
    },
  };
}
