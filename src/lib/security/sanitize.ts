import { limitBusinessStory, STORY_MAX_CHARS } from "@/lib/business-story";
import type {
  AccountCode,
  BusinessContext,
  BusinessSettings,
  CustomAccount,
  Expense,
  JournalEntry,
  JournalLine,
  MenuItem,
  MenuStatus,
  OwnerTransaction,
  PurchaseRecord,
  Recipe,
  RecipeLine,
  RecurringExpense,
  VerificationItem,
} from "@/types/racik";

export const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const VALID_ACCOUNT_CODES = new Set<AccountCode>([
  "1100",
  "1110",
  "1300",
  "1500",
  "2100",
  "3100",
  "3200",
  "4100",
  "4200",
  "5100",
  "5110",
  "6100",
  "6200",
  "6300",
  "6400",
  "6500",
  "6900",
]);

export function sanitizeCustomAccountRecord(raw: unknown): CustomAccount | null {
  if (!isPlainObject(raw) || hasOwnForbiddenKey(raw)) return null;
  const id = cleanSingleLineText(raw.id, 80);
  const code = cleanSingleLineText(raw.code, 24);
  const name = cleanSingleLineText(raw.name, 60);
  const parentCode = cleanSingleLineText(raw.parentCode, 4) as AccountCode;
  if (
    !id ||
    !name ||
    !VALID_ACCOUNT_CODES.has(parentCode) ||
    !new RegExp(`^${parentCode}-\\d{2,}$`).test(code)
  ) {
    return null;
  }
  return {
    id,
    code,
    name,
    parentCode,
    createdAt: cleanSingleLineText(raw.createdAt, 48, new Date(0).toISOString()),
  };
}

const VALID_JOURNAL_SOURCES = new Set<JournalEntry["sourceType"]>([
  "opening",
  "sale",
  "void",
  "purchase",
  "payable_settlement",
  "expense",
  "owner_tx",
  "waste",
  "opname",
]);

const VALID_EXPENSE_CATEGORIES = new Set<Expense["category"]>([
  "Gaji",
  "Sewa",
  "Listrik",
  "Marketing",
  "Operasional",
  "Lainnya",
]);

const VALID_MENU_STATUSES = new Set<MenuStatus>([
  "Aktif",
  "Margin rendah",
  "Nonaktif",
]);

export function hasOwnForbiddenKey(obj: unknown): boolean {
  if (typeof obj !== "object" || obj === null) return false;
  for (const key of FORBIDDEN_KEYS) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      return true;
    }
  }
  return false;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === null || proto === Object.prototype;
}

export function getUnexpectedKeys(
  obj: Record<string, unknown>,
  allowed: readonly string[],
): string[] {
  const allowSet = new Set(allowed);
  const unexpected: string[] = [];

  for (const forbidden of FORBIDDEN_KEYS) {
    if (Object.prototype.hasOwnProperty.call(obj, forbidden)) {
      unexpected.push(forbidden);
    }
  }
  for (const key of Object.keys(obj)) {
    if (!allowSet.has(key) && !FORBIDDEN_KEYS.has(key)) {
      unexpected.push(key);
    }
  }
  return unexpected;
}

export function pickAllowed<T extends Record<string, unknown>>(
  obj: unknown,
  allowed: readonly string[],
): Partial<T> {
  if (!isPlainObject(obj)) return {};
  const result: Record<string, unknown> = {};
  for (const key of allowed) {
    if (FORBIDDEN_KEYS.has(key)) continue;
    if (Object.prototype.hasOwnProperty.call(obj, key) && obj[key] !== undefined) {
      result[key] = obj[key];
    }
  }
  return result as Partial<T>;
}

export function cleanSingleLineText(
  value: unknown,
  maxLen: number,
  fallback = "",
): string {
  if (typeof value !== "string") return fallback;
  const cleaned = value
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

function asBoundedNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export const MENU_PATCH_FIELDS = [
  "name",
  "category",
  "price",
  "channels",
  "targetMargin",
  "emoji",
  "tint",
  "imageData",
] as const;

const MAX_MENU_IMAGE_DATA_LENGTH = 140_000;
const JPEG_DATA_URL = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;

export function sanitizeReceiptLogoData(value: unknown): string | undefined {
  if (
    typeof value !== "string" ||
    value.length > MAX_MENU_IMAGE_DATA_LENGTH ||
    !JPEG_DATA_URL.test(value)
  ) {
    return undefined;
  }
  return value;
}

function sanitizeMenuImageData(value: unknown): string | undefined {
  if (
    typeof value !== "string" ||
    value.length > MAX_MENU_IMAGE_DATA_LENGTH ||
    !JPEG_DATA_URL.test(value)
  ) {
    return undefined;
  }
  return value;
}

export function sanitizeMenuPatch(patch: unknown): Partial<MenuItem> {
  const raw = pickAllowed<Record<string, unknown>>(patch, MENU_PATCH_FIELDS);
  const out: Partial<MenuItem> = {};

  if (typeof raw.name === "string") {
    const clean = cleanSingleLineText(raw.name, 100);
    if (clean) out.name = clean;
  }
  if (typeof raw.category === "string") {
    const clean = cleanSingleLineText(raw.category, 60);
    if (clean) out.category = clean;
  }
  if (raw.price !== undefined) {
    out.price = Math.round(asBoundedNumber(raw.price, 0, 100_000_000, 0));
  }
  if (Array.isArray(raw.channels)) {
    out.channels = raw.channels
      .slice(0, 6)
      .map((c) => cleanSingleLineText(c, 32))
      .filter(Boolean);
  }
  if (raw.targetMargin !== undefined) {
    out.targetMargin = asBoundedNumber(raw.targetMargin, 1, 95, 60);
  }
  if (typeof raw.emoji === "string") {
    const clean = cleanSingleLineText(raw.emoji, 12);
    if (clean) out.emoji = clean;
  }
  if (typeof raw.tint === "string") {
    const clean = cleanSingleLineText(raw.tint, 24);
    if (clean) out.tint = clean;
  }
  if (raw.imageData === null || raw.imageData === "") {
    out.imageData = undefined;
  } else if (raw.imageData !== undefined) {
    const safeImageData = sanitizeMenuImageData(raw.imageData);
    if (safeImageData) out.imageData = safeImageData;
  }
  return out;
}

export function sanitizeMenuRecord(raw: unknown): MenuItem | null {
  if (!isPlainObject(raw) || hasOwnForbiddenKey(raw)) return null;
  const id = cleanSingleLineText(raw.id, 80);
  const name = cleanSingleLineText(raw.name, 100);
  if (!id || !name) return null;

  const rawStatus = cleanSingleLineText(raw.status, 24, "Aktif") as MenuStatus;
  const status: MenuStatus = VALID_MENU_STATUSES.has(rawStatus)
    ? rawStatus
    : "Aktif";

  const channels = Array.isArray(raw.channels)
    ? raw.channels
        .slice(0, 6)
        .map((c) => cleanSingleLineText(c, 32))
        .filter(Boolean)
    : undefined;
  const imageData = sanitizeMenuImageData(raw.imageData);

  return {
    id,
    name,
    category: cleanSingleLineText(raw.category, 60, "Menu"),
    hpp: Math.round(asBoundedNumber(raw.hpp, 0, 100_000_000, 0)),
    hppRaw:
      raw.hppRaw !== undefined
        ? asBoundedNumber(raw.hppRaw, 0, 100_000_000, 0)
        : undefined,
    hppCalculatedAt:
      typeof raw.hppCalculatedAt === "string"
        ? cleanSingleLineText(raw.hppCalculatedAt, 48)
        : undefined,
    price: Math.round(asBoundedNumber(raw.price, 0, 100_000_000, 0)),
    sold: Math.round(asBoundedNumber(raw.sold, 0, 10_000_000, 0)),
    status,
    emoji: cleanSingleLineText(raw.emoji, 12, "☕"),
    tint: cleanSingleLineText(raw.tint, 24, "#FFF7ED"),
    ...(imageData ? { imageData } : {}),
    targetMargin:
      raw.targetMargin !== undefined
        ? asBoundedNumber(raw.targetMargin, 1, 95, 60)
        : undefined,
    channels,
  };
}

function sanitizeRecipeLines(rawLines: unknown): RecipeLine[] {
  if (!Array.isArray(rawLines)) return [];
  const lines: RecipeLine[] = [];
  for (const item of rawLines.slice(0, 50)) {
    if (!isPlainObject(item) || hasOwnForbiddenKey(item)) continue;
    const ingredientId = cleanSingleLineText(item.ingredientId, 80);
    if (!ingredientId) continue;
    const qty = asBoundedNumber(item.qty, 0.0001, 1_000_000, 0);
    if (qty <= 0) continue;
    const unitCost = asBoundedNumber(item.unitCost, 0, 100_000_000, 0);
    const cost = Math.round(asBoundedNumber(item.cost, 0, 1_000_000_000, qty * unitCost));
    lines.push({
      ingredientId,
      name: cleanSingleLineText(item.name, 100, "Bahan"),
      qty,
      unit: cleanSingleLineText(item.unit, 24, "unit"),
      unitCost,
      cost,
    });
  }
  return lines;
}

export function sanitizeRecipePatch(patch: unknown): Partial<Recipe> {
  const raw = pickAllowed<Record<string, unknown>>(patch, [
    "yieldPct",
    "wastePct",
    "lines",
  ]);
  const out: Partial<Recipe> = {};
  if (raw.yieldPct !== undefined) {
    out.yieldPct = asBoundedNumber(raw.yieldPct, 1, 100, 100);
  }
  if (raw.wastePct !== undefined) {
    out.wastePct = asBoundedNumber(raw.wastePct, 0, 100, 0);
  }
  if (raw.lines !== undefined) {
    out.lines = sanitizeRecipeLines(raw.lines);
  }
  return out;
}

export function sanitizeRecipeRecord(
  menuId: string,
  raw: unknown,
): Recipe | null {
  if (!isPlainObject(raw) || hasOwnForbiddenKey(raw)) return null;
  const cleanMenuId = cleanSingleLineText(menuId, 80);
  if (!cleanMenuId) return null;
  return {
    menuId: cleanMenuId,
    yieldPct: asBoundedNumber(raw.yieldPct, 1, 100, 100),
    wastePct: asBoundedNumber(raw.wastePct, 0, 100, 0),
    lines: sanitizeRecipeLines(raw.lines),
  };
}

export const SETTINGS_PATCH_FIELDS = [
  "name",
  "owner",
  "category",
  "country",
  "province",
  "city",
  "scale",
  "employees",
  "openHours",
  "closeHours",
  "salesModel",
  "targetMargin",
  "wastePct",
  "priceRounding",
  "minMargin",
  "defaultChannelMdr",
  "notifStock",
  "notifDaily",
  "notifAi",
  "receiptLogoData",
  "receiptAddress",
  "receiptPhone",
  "receiptMessage",
  "receiptPaperWidth",
] as const;

export function sanitizeChannelMdr(raw: unknown): Record<string, number> | undefined {
  if (!isPlainObject(raw) || hasOwnForbiddenKey(raw)) return undefined;
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw).slice(0, 12)) {
    if (FORBIDDEN_KEYS.has(k)) continue;
    const cleanKey = cleanSingleLineText(k, 32);
    if (!cleanKey) continue;
    result[cleanKey] = asBoundedNumber(v, 0, 100, 0);
  }
  return result;
}

export function sanitizeSettingsPatch(patch: unknown): Partial<BusinessSettings> {
  // Never includes `role` so updateSettings cannot escalate cashier -> owner.
  const raw = pickAllowed<Record<string, unknown>>(patch, SETTINGS_PATCH_FIELDS);
  const out: Partial<BusinessSettings> = {};

  if (typeof raw.name === "string") {
    const clean = cleanSingleLineText(raw.name, 100);
    if (clean) out.name = clean;
  }
  if (typeof raw.owner === "string") {
    out.owner = cleanSingleLineText(raw.owner, 80);
  }
  if (raw.receiptLogoData === "" || raw.receiptLogoData === null) {
    out.receiptLogoData = "";
  } else if (raw.receiptLogoData !== undefined) {
    const logo = sanitizeReceiptLogoData(raw.receiptLogoData);
    if (logo) out.receiptLogoData = logo;
  }
  if (typeof raw.receiptAddress === "string") {
    out.receiptAddress = cleanSingleLineText(raw.receiptAddress, 120);
  }
  if (typeof raw.receiptPhone === "string") {
    out.receiptPhone = cleanSingleLineText(raw.receiptPhone, 32);
  }
  if (typeof raw.receiptMessage === "string") {
    out.receiptMessage = cleanSingleLineText(raw.receiptMessage, 100);
  }
  if (raw.receiptPaperWidth === 58 || raw.receiptPaperWidth === 80) {
    out.receiptPaperWidth = raw.receiptPaperWidth;
  }
  if (typeof raw.category === "string") {
    const clean = cleanSingleLineText(raw.category, 60);
    if (clean) out.category = clean;
  }
  if (typeof raw.country === "string") {
    out.country = cleanSingleLineText(raw.country, 60);
  }
  if (typeof raw.province === "string") {
    out.province = cleanSingleLineText(raw.province, 60);
  }
  if (typeof raw.city === "string") {
    out.city = cleanSingleLineText(raw.city, 60, "—");
  }
  if (typeof raw.scale === "string") {
    out.scale = cleanSingleLineText(raw.scale, 60, "—");
  }
  if (raw.employees !== undefined) {
    out.employees = Math.round(asBoundedNumber(raw.employees, 0, 10_000, 1));
  }
  if (typeof raw.openHours === "string") {
    out.openHours = cleanSingleLineText(raw.openHours, 16);
  }
  if (typeof raw.closeHours === "string") {
    out.closeHours = cleanSingleLineText(raw.closeHours, 16);
  }
  if (Array.isArray(raw.salesModel)) {
    out.salesModel = raw.salesModel
      .slice(0, 8)
      .map((item) => cleanSingleLineText(item, 32))
      .filter(Boolean);
  }
  if (raw.targetMargin !== undefined) {
    out.targetMargin = asBoundedNumber(raw.targetMargin, 1, 95, 60);
  }
  if (raw.wastePct !== undefined) {
    out.wastePct = asBoundedNumber(raw.wastePct, 0, 100, 5);
  }
  if (raw.priceRounding !== undefined) {
    out.priceRounding = Math.round(
      asBoundedNumber(raw.priceRounding, 0, 100_000, 500),
    );
  }
  if (raw.minMargin !== undefined) {
    out.minMargin = asBoundedNumber(raw.minMargin, 0, 95, 40);
  }
  if (raw.defaultChannelMdr !== undefined) {
    const cleanMdr = sanitizeChannelMdr(raw.defaultChannelMdr);
    if (cleanMdr) out.defaultChannelMdr = cleanMdr;
  }
  if (typeof raw.notifStock === "boolean") out.notifStock = raw.notifStock;
  if (typeof raw.notifDaily === "boolean") out.notifDaily = raw.notifDaily;
  if (typeof raw.notifAi === "boolean") out.notifAi = raw.notifAi;

  return out;
}

export function sanitizeRecurringExpenseInput(
  raw: unknown,
  fallbackId: string,
): RecurringExpense | null {
  if (!isPlainObject(raw) || hasOwnForbiddenKey(raw)) return null;
  const picked = pickAllowed<Record<string, unknown>>(raw, [
    "id",
    "name",
    "category",
    "amount",
    "frequency",
    "dayOfMonth",
    "dayOfWeek",
    "active",
  ]);
  const id = cleanSingleLineText(picked.id, 80, fallbackId);
  const name = cleanSingleLineText(picked.name, 100);
  if (!id || !name) return null;

  const rawCat = cleanSingleLineText(
    picked.category,
    24,
    "Operasional",
  ) as Expense["category"];
  const category: Expense["category"] = VALID_EXPENSE_CATEGORIES.has(rawCat)
    ? rawCat
    : "Lainnya";
  const frequency: RecurringExpense["frequency"] =
    picked.frequency === "mingguan" ? "mingguan" : "bulanan";

  return {
    id,
    name,
    category,
    amount: Math.round(asBoundedNumber(picked.amount, 0, 1_000_000_000, 0)),
    frequency,
    dayOfMonth:
      picked.dayOfMonth !== undefined
        ? Math.round(asBoundedNumber(picked.dayOfMonth, 1, 31, 1))
        : undefined,
    dayOfWeek:
      picked.dayOfWeek !== undefined
        ? Math.round(asBoundedNumber(picked.dayOfWeek, 0, 6, 1))
        : undefined,
    active: typeof picked.active === "boolean" ? picked.active : true,
  };
}

export function sanitizePurchaseRecord(raw: unknown): PurchaseRecord | null {
  if (!isPlainObject(raw) || hasOwnForbiddenKey(raw)) return null;
  const id = cleanSingleLineText(raw.id, 80);
  const ingredientId = cleanSingleLineText(raw.ingredientId, 80);
  if (!id || !ingredientId) return null;

  const totalCost = Math.round(
    asBoundedNumber(raw.totalCost, 0, 1_000_000_000, 0),
  );
  const paymentType = raw.paymentType === "tempo" ? "tempo" : raw.paymentType === "bank" ? "bank" : "tunai";
  const paidAmount = Math.min(
    totalCost,
    Math.round(
      asBoundedNumber(
        raw.paidAmount,
        0,
        totalCost,
        paymentType !== "tempo" ? totalCost : 0,
      ),
    ),
  );
  const status =
    raw.status === "belum_lunas" || paidAmount < totalCost
      ? "belum_lunas"
      : "lunas";

  return {
    id,
    ingredientId,
    ingredientName: cleanSingleLineText(raw.ingredientName, 100, "Bahan"),
    qtyPurchase: asBoundedNumber(raw.qtyPurchase, 0, 10_000_000, 0),
    qtyUsageAdded: asBoundedNumber(raw.qtyUsageAdded, 0, 100_000_000, 0),
    totalCost,
    unitCostUsage: asBoundedNumber(raw.unitCostUsage, 0, 100_000_000, 0),
    paymentType,
    supplierName: cleanSingleLineText(raw.supplierName, 100, "Supplier"),
    dueDate:
      typeof raw.dueDate === "string"
        ? cleanSingleLineText(raw.dueDate, 32)
        : undefined,
    paidAmount,
    status,
    occurredAt: cleanSingleLineText(
      raw.occurredAt,
      48,
      new Date().toISOString(),
    ),
    reconciledNegativeQty: asBoundedNumber(
      raw.reconciledNegativeQty,
      0,
      100_000_000,
      0,
    ),
    priceVariance: Math.round(
      asBoundedNumber(raw.priceVariance, -1_000_000_000, 1_000_000_000, 0),
    ),
    note:
      typeof raw.note === "string"
        ? cleanSingleLineText(raw.note, 200)
        : undefined,
    createdByEmail:
      typeof raw.createdByEmail === "string"
        ? cleanSingleLineText(raw.createdByEmail, 120).toLowerCase()
        : undefined,
  };
}

export function sanitizeOwnerTransaction(
  raw: unknown,
): OwnerTransaction | null {
  if (!isPlainObject(raw) || hasOwnForbiddenKey(raw)) return null;
  const id = cleanSingleLineText(raw.id, 80);
  if (!id) return null;

  const type: OwnerTransaction["type"] =
    raw.type === "prive" || raw.type === "beli_aset" ? raw.type : "setor_modal";

  return {
    id,
    type,
    amount: Math.round(asBoundedNumber(raw.amount, 0, 10_000_000_000, 0)),
    paymentAccount: raw.paymentAccount === "1110" ? "1110" : "1100",
    occurredAt: cleanSingleLineText(
      raw.occurredAt,
      48,
      new Date().toISOString(),
    ),
    note: cleanSingleLineText(raw.note, 200, ""),
  };
}

export function sanitizeVerificationItem(
  raw: unknown,
): VerificationItem | null {
  if (!isPlainObject(raw) || hasOwnForbiddenKey(raw)) return null;
  const id = cleanSingleLineText(raw.id, 80);
  const ingredientId = cleanSingleLineText(raw.ingredientId, 80);
  const saleId = cleanSingleLineText(raw.saleId, 80);
  if (!id || !ingredientId || !saleId) return null;

  const resolvedBy =
    raw.resolvedBy === "purchase" ||
    raw.resolvedBy === "opname" ||
    raw.resolvedBy === "void"
      ? raw.resolvedBy
      : undefined;

  return {
    id,
    ingredientId,
    ingredientName: cleanSingleLineText(raw.ingredientName, 100, "Bahan"),
    saleId,
    shortageQty: asBoundedNumber(raw.shortageQty, 0, 100_000_000, 0),
    estimatedUnitCost: asBoundedNumber(raw.estimatedUnitCost, 0, 100_000_000, 0),
    occurredAt: cleanSingleLineText(
      raw.occurredAt,
      48,
      new Date().toISOString(),
    ),
    resolvedAt:
      typeof raw.resolvedAt === "string"
        ? cleanSingleLineText(raw.resolvedAt, 48)
        : undefined,
    resolvedBy,
    resolutionNote:
      typeof raw.resolutionNote === "string"
        ? cleanSingleLineText(raw.resolutionNote, 200)
        : undefined,
  };
}

export function sanitizeJournalEntry(raw: unknown): JournalEntry | null {
  if (!isPlainObject(raw) || hasOwnForbiddenKey(raw)) return null;
  const id = cleanSingleLineText(raw.id, 80);
  if (!id || !Array.isArray(raw.lines)) return null;

  const rawSource = cleanSingleLineText(
    raw.sourceType,
    32,
    "sale",
  ) as JournalEntry["sourceType"];
  const sourceType: JournalEntry["sourceType"] = VALID_JOURNAL_SOURCES.has(
    rawSource,
  )
    ? rawSource
    : "sale";

  const lines: JournalLine[] = [];
  for (const line of raw.lines.slice(0, 20)) {
    if (!isPlainObject(line) || hasOwnForbiddenKey(line)) continue;
    const code = cleanSingleLineText(line.accountCode, 10) as AccountCode;
    if (!VALID_ACCOUNT_CODES.has(code)) continue;
    lines.push({
      accountCode: code,
      accountName: cleanSingleLineText(line.accountName, 80, "Akun"),
      debit: Math.round(asBoundedNumber(line.debit, 0, 10_000_000_000, 0)),
      credit: Math.round(asBoundedNumber(line.credit, 0, 10_000_000_000, 0)),
    });
  }

  if (lines.length === 0) return null;

  return {
    id,
    occurredAt: cleanSingleLineText(
      raw.occurredAt,
      48,
      new Date().toISOString(),
    ),
    sourceType,
    sourceId: cleanSingleLineText(raw.sourceId, 80, id),
    summary: cleanSingleLineText(raw.summary, 200, "Jurnal otomatis"),
    lines,
  };
}

export function sanitizeBusinessContext(raw: unknown): BusinessContext | null {
  if (!isPlainObject(raw) || hasOwnForbiddenKey(raw)) return null;
  const input = typeof raw.story === "string" ? raw.story.slice(0, STORY_MAX_CHARS) : "";
  const story = limitBusinessStory(cleanSingleLineText(input, STORY_MAX_CHARS)).text;
  const presetKey = cleanSingleLineText(raw.presetKey, 32, "warung");
  const detectedCategory = cleanSingleLineText(
    raw.detectedCategory,
    60,
    "Usaha makanan",
  );
  if (!story && !raw.detectedCategory) return null;

  return {
    story,
    presetKey,
    detectedCategory,
    country: typeof raw.country === "string" ? cleanSingleLineText(raw.country, 60) : undefined,
    province: typeof raw.province === "string" ? cleanSingleLineText(raw.province, 60) : undefined,
    city: cleanSingleLineText(raw.city, 60, "—"),
    scale: cleanSingleLineText(raw.scale, 60, "—"),
    employees: Math.round(asBoundedNumber(raw.employees, 0, 10_000, 1)),
    openHours: cleanSingleLineText(raw.openHours, 16, "08:00"),
    closeHours: cleanSingleLineText(raw.closeHours, 16, "22:00"),
    salesModel: Array.isArray(raw.salesModel)
      ? raw.salesModel
          .slice(0, 8)
          .map((item) => cleanSingleLineText(item, 32))
          .filter(Boolean)
      : ["Dine in", "Take away"],
    suggestedYieldPct: asBoundedNumber(raw.suggestedYieldPct, 1, 100, 100),
    suggestedWastePct: asBoundedNumber(raw.suggestedWastePct, 0, 100, 5),
    updatedAt: cleanSingleLineText(
      raw.updatedAt,
      48,
      new Date().toISOString(),
    ),
  };
}
