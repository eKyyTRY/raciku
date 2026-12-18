import { readModifiers, validGroup } from "@/lib/modifiers";
import {
  journalForExpense,
  journalForOpeningCapital,
  journalForSale,
} from "@/lib/engines/accounting";
import { demoSettings } from "@/lib/data";
import {
  FORBIDDEN_KEYS,
  hasOwnForbiddenKey,
  sanitizeBusinessContext,
  sanitizeChannelMdr,
  sanitizeCustomAccountRecord,
  sanitizeJournalEntry,
  sanitizeMenuRecord,
  sanitizeOwnerTransaction,
  sanitizePurchaseRecord,
  sanitizeRecipeRecord,
  sanitizeRecurringExpenseInput,
  sanitizeReceiptLogoData,
  sanitizeSettingsPatch,
  sanitizeVerificationItem,
} from "@/lib/security/sanitize";
import { legacyWorkspaceStorageKeys, workspaceStorageKey } from "@/lib/workspace";
import type {
  BusinessSettings,
  AccountActivity,
  CustomAccount,
  Expense,
  Ingredient,
  JournalEntry,
  MenuItem,
  OwnerTransaction,
  PaymentMethod,
  PurchaseRecord,
  Recipe,
  RecurringExpense,
  SaleItem,
  SaleRecord,
  StockMovement,
  StoreSnapshot,
  VerificationItem,
} from "@/types/racik";

export interface StoreRepository {
  load(userKey: string): Promise<StoreSnapshot | null>;
  save(userKey: string, snapshot: StoreSnapshot): Promise<void>;
  clear(userKey: string): Promise<void>;
  exportJson(snapshot: StoreSnapshot): string;
}

type UnknownRecord = Record<string, unknown>;

export const WORKSPACE_COLLECTIONS = [
  "menus",
  "ingredients",
  "sales",
  "purchases",
  "expenses",
  "recurringExpenses",
  "ownerTransactions",
  "movements",
  "journals",
  "verifications",
  "modifierGroups",
  "customAccounts",
  "storeSessions",
  "activityLog",
] as const;

export type WorkspaceCollection = (typeof WORKSPACE_COLLECTIONS)[number];
export interface WorkspaceDelta {
  collections?: Partial<Record<WorkspaceCollection, { upsert: unknown[]; deleteIds: string[] }>>;
  recipes?: { upsert: Record<string, unknown>; deleteIds: string[] };
  settings?: BusinessSettings;
  businessContext?: unknown;
}

function sameRecord(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

export function diffWorkspaceDelta(
  previous: StoreSnapshot | null,
  next: StoreSnapshot,
): WorkspaceDelta {
  const delta: WorkspaceDelta = {};
  const collections: NonNullable<WorkspaceDelta["collections"]> = {};

  for (const collection of WORKSPACE_COLLECTIONS) {
    const before = new Map(
      ((previous?.[collection] ?? []) as Array<{ id: string }>).map((item) => [item.id, item]),
    );
    const after = new Map(
      ((next[collection] ?? []) as Array<{ id: string }>).map((item) => [item.id, item]),
    );
    const upsert = [...after.values()].filter((item) => !sameRecord(before.get(item.id), item));
    const deleteIds = [...before.keys()].filter((id) => !after.has(id));
    if (upsert.length || deleteIds.length) collections[collection] = { upsert, deleteIds };
  }

  if (Object.keys(collections).length) delta.collections = collections;

  const beforeRecipes = previous?.recipes ?? {};
  const afterRecipes = next.recipes ?? {};
  const recipeUpserts: Record<string, unknown> = {};
  for (const [menuId, recipe] of Object.entries(afterRecipes)) {
    if (!sameRecord(beforeRecipes[menuId], recipe)) recipeUpserts[menuId] = recipe;
  }
  const deletedRecipes = Object.keys(beforeRecipes).filter((menuId) => !(menuId in afterRecipes));
  if (Object.keys(recipeUpserts).length || deletedRecipes.length) {
    delta.recipes = { upsert: recipeUpserts, deleteIds: deletedRecipes };
  }

  if (!previous || !sameRecord(previous.settings, next.settings)) delta.settings = next.settings;
  if (!previous || !sameRecord(previous.businessContext, next.businessContext)) {
    delta.businessContext = next.businessContext ?? null;
  }
  return delta;
}

export function applyWorkspaceDelta(
  base: StoreSnapshot,
  rawDelta: unknown,
): StoreSnapshot | null {
  if (!isRecord(rawDelta) || hasOwnForbiddenKey(rawDelta)) return null;
  const allowed = new Set(["collections", "recipes", "settings", "businessContext"]);
  if (Object.keys(rawDelta).some((key) => !allowed.has(key))) return null;
  const next: UnknownRecord = { ...base };

  if (rawDelta.collections !== undefined) {
    if (!isRecord(rawDelta.collections) || hasOwnForbiddenKey(rawDelta.collections)) return null;
    if (Object.keys(rawDelta.collections).some((key) => !WORKSPACE_COLLECTIONS.includes(key as WorkspaceCollection))) return null;
    for (const collection of Object.keys(rawDelta.collections) as WorkspaceCollection[]) {
      const change = rawDelta.collections[collection];
      if (!isRecord(change) || hasOwnForbiddenKey(change)) return null;
      if (Object.keys(change).some((key) => key !== "upsert" && key !== "deleteIds")) return null;
      if (!Array.isArray(change.upsert) || !Array.isArray(change.deleteIds)) return null;
      if (change.deleteIds.some((id) => typeof id !== "string" || id.length > 160)) return null;
      const current = (base[collection] ?? []) as Array<{ id: string }>;
      const upserts = change.upsert.filter(isRecord) as Array<{ id?: unknown }>;
      if (upserts.length !== change.upsert.length || upserts.some((item) => typeof item.id !== "string")) return null;
      const upsertIds = upserts.map((item) => item.id as string);
      if (new Set(upsertIds).size !== upsertIds.length) return null;
      if (new Set(change.deleteIds).size !== change.deleteIds.length) return null;
      const byId = new Map(current.map((item) => [item.id, item]));
      for (const id of change.deleteIds as string[]) byId.delete(id);
      for (const item of upserts as Array<{ id: string }>) byId.set(item.id, item);
      next[collection] = [...byId.values()];
    }
  }

  if (rawDelta.recipes !== undefined) {
    if (!isRecord(rawDelta.recipes) || hasOwnForbiddenKey(rawDelta.recipes)) return null;
    const patch = rawDelta.recipes;
    if (Object.keys(patch).some((key) => key !== "upsert" && key !== "deleteIds")) return null;
    if (!isRecord(patch.upsert) || !Array.isArray(patch.deleteIds) || patch.deleteIds.some((id) => typeof id !== "string" || id.length > 160)) return null;
    const recipes = { ...base.recipes };
    for (const id of patch.deleteIds as string[]) delete recipes[id];
    for (const [id, recipe] of Object.entries(patch.upsert)) {
      if (FORBIDDEN_KEYS.has(id) || !isRecord(recipe)) return null;
      recipes[id] = recipe as unknown as Recipe;
    }
    next.recipes = recipes;
  }

  if (rawDelta.settings !== undefined) {
    if (!isRecord(rawDelta.settings) || hasOwnForbiddenKey(rawDelta.settings)) return null;
    next.settings = rawDelta.settings;
  }
  if (Object.prototype.hasOwnProperty.call(rawDelta, "businessContext")) {
    if (rawDelta.businessContext !== null && (!isRecord(rawDelta.businessContext) || hasOwnForbiddenKey(rawDelta.businessContext))) return null;
    next.businessContext = rawDelta.businessContext;
  }

  return migrateToStoreSnapshot(next);
}

export function emptyStoreSnapshot(): StoreSnapshot {
  return {
    modifierGroups: [],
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
    customAccounts: [],
    verifications: [],
    storeSessions: [],
    activityLog: [],
    settings: { ...demoSettings, name: "Usaha Saya", owner: "", city: "—", scale: "—", employees: 1, role: "owner" },
    businessContext: null,
    offlineQueue: [],
    lastSyncedAt: null,
    demo: false,
  };
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asNumber(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function normalizePaymentMethod(raw: unknown): PaymentMethod {
  const s = asString(raw, "Tunai").trim();
  if (s === "QRIS" || s === "Kartu" || s === "Transfer" || s === "Tunai") {
    return s;
  }
  return "Tunai";
}

function normalizeSettings(raw: unknown): BusinessSettings {
  const obj = isRecord(raw) && !hasOwnForbiddenKey(raw) ? raw : {};
  const receiptSettings = sanitizeSettingsPatch(obj);
  const mdr = sanitizeChannelMdr(obj.defaultChannelMdr) ?? {
    ...demoSettings.defaultChannelMdr,
  };

  return {
    name: asString(obj.name, demoSettings.name),
    owner: asString(obj.owner, ""),
    category: asString(obj.category, demoSettings.category),
    country: typeof obj.country === "string" ? asString(obj.country, "") : undefined,
    province: typeof obj.province === "string" ? asString(obj.province, "") : undefined,
    city: asString(obj.city, "—"),
    scale: asString(obj.scale, "—"),
    employees: Math.max(0, Math.round(asNumber(obj.employees, 1))),
    openHours: asString(obj.openHours, demoSettings.openHours),
    closeHours: asString(obj.closeHours, demoSettings.closeHours),
    salesModel: Array.isArray(obj.salesModel)
      ? obj.salesModel.map((m) => asString(m)).filter(Boolean)
      : [...demoSettings.salesModel],
    targetMargin: asNumber(obj.targetMargin, demoSettings.targetMargin),
    wastePct: asNumber(obj.wastePct, demoSettings.wastePct),
    priceRounding: Math.max(0, asNumber(obj.priceRounding, demoSettings.priceRounding)),
    minMargin: asNumber(obj.minMargin, demoSettings.minMargin),
    defaultChannelMdr: mdr,
    role: obj.role === "cashier" ? "cashier" : "owner",
    notifStock: typeof obj.notifStock === "boolean" ? obj.notifStock : true,
    notifDaily: typeof obj.notifDaily === "boolean" ? obj.notifDaily : true,
    notifAi: typeof obj.notifAi === "boolean" ? obj.notifAi : false,
    receiptLogoData: sanitizeReceiptLogoData(obj.receiptLogoData),
    receiptAddress: receiptSettings.receiptAddress,
    receiptPhone: receiptSettings.receiptPhone,
    receiptMessage: receiptSettings.receiptMessage,
    receiptPaperWidth: obj.receiptPaperWidth === 58 ? 58 : 80,
  };
}

function normalizeIngredient(raw: UnknownRecord): Ingredient {
  const conversionFactor = Math.max(
    0.0001,
    asNumber(raw.conversionFactor ?? raw.conversion, 1),
  );
  const purchasePrice = Math.max(0, asNumber(raw.purchasePrice ?? raw.price, 0));
  const currentStock = asNumber(raw.currentStock ?? raw.stock, 0);
  const derivedUnitCost =
    Math.round((purchasePrice / conversionFactor) * 10_000) / 10_000;

  const avgUnitCost =
    raw.avgUnitCost !== undefined
      ? asNumber(raw.avgUnitCost, 0)
      : currentStock > 0
        ? derivedUnitCost
        : 0;
  const lastValidAvgCost =
    raw.lastValidAvgCost !== undefined && asNumber(raw.lastValidAvgCost, 0) > 0
      ? asNumber(raw.lastValidAvgCost, derivedUnitCost)
      : derivedUnitCost;

  const effectiveCost =
    currentStock > 0 && avgUnitCost > 0 ? avgUnitCost : lastValidAvgCost;
  const inventoryValue =
    raw.inventoryValue !== undefined
      ? Math.round(asNumber(raw.inventoryValue, 0))
      : Math.round(currentStock * effectiveCost);

  return {
    id: asString(raw.id, `ing-${Math.random().toString(36).slice(2, 8)}`),
    name: asString(raw.name, "Bahan"),
    purchaseUnit: asString(raw.purchaseUnit, "unit"),
    usageUnit: asString(raw.usageUnit, "unit"),
    conversionFactor,
    purchasePrice,
    currentStock,
    minStock: Math.max(0, asNumber(raw.minStock, 0)),
    dailyUsage: Math.max(0, asNumber(raw.dailyUsage, 0)),
    leadTimeDays: Math.max(0, asNumber(raw.leadTimeDays ?? raw.leadTime, 1)),
    safetyStock: Math.max(0, asNumber(raw.safetyStock, 0)),
    avgUnitCost,
    lastValidAvgCost,
    inventoryValue,
    needsVerification:
      typeof raw.needsVerification === "boolean"
        ? raw.needsVerification
        : currentStock < 0,
    emoji: asString(raw.emoji, "📦"),
    tint: asString(raw.tint, "#fff1e2"),
  };
}

function normalizeSale(
  raw: UnknownRecord,
  menuMap: Map<string, MenuItem>,
): SaleRecord {
  const id = asString(raw.id, `s-${Math.random().toString(36).slice(2, 8)}`);
  const occurredAt = asString(raw.occurredAt, new Date().toISOString());
  const rawItems = Array.isArray(raw.items) ? raw.items : [];

  const items: SaleItem[] = rawItems
    .filter(isRecord)
    .map((item, idx) => {
      const menuId = asString(item.menuId, "");
      const menu = menuMap.get(menuId);
      const qty = Math.max(1, asNumber(item.qty, 1));
      const unitPrice = Math.round(
        asNumber(item.unitPrice ?? item.price ?? menu?.price, 0),
      );
      const unitHpp = asNumber(item.unitHpp ?? menu?.hpp, 0);
      const cogsTotal =
        item.cogsTotal !== undefined
          ? Math.round(asNumber(item.cogsTotal, 0))
          : Math.round(unitHpp * qty);

      return {
        id: asString(item.id, `si-${id}-${idx + 1}`),
        menuId,
        name: asString(item.name, menu?.name ?? "Menu"),
        qty,
        unitPrice,
        unitHpp,
        cogsTotal,
        modifiers: readModifiers(item.modifiers),
        note: typeof item.note === "string" ? item.note : undefined,
      };
    });

  const computedSubtotal = items.reduce(
    (sum, item) => sum + item.unitPrice * item.qty,
    0,
  );
  const subtotal = Math.round(asNumber(raw.subtotal, computedSubtotal));
  const discount = Math.min(
    subtotal,
    Math.max(0, Math.round(asNumber(raw.discount, 0))),
  );
  const total = Math.round(asNumber(raw.total, subtotal - discount));
  const mdrPct = Math.max(0, asNumber(raw.mdrPct, 0));
  const mdrAmount =
    raw.mdrAmount !== undefined
      ? Math.round(asNumber(raw.mdrAmount, 0))
      : Math.round((total * mdrPct) / 100);
  const netCashIn =
    raw.netCashIn !== undefined
      ? Math.round(asNumber(raw.netCashIn, total - mdrAmount))
      : total - mdrAmount;
  const voidedAt = typeof raw.voidedAt === "string" ? raw.voidedAt : undefined;
  const status =
    raw.status === "voided" || Boolean(voidedAt) ? "voided" : "completed";

  return {
    id,
    occurredAt,
    items,
    subtotal,
    discount,
    total,
    channel: asString(raw.channel, "Dine in"),
    paymentMethod: normalizePaymentMethod(raw.paymentMethod ?? raw.payment),
    mdrPct,
    mdrAmount,
    netCashIn,
    status,
    voidedAt,
    negativeStockTriggered:
      typeof raw.negativeStockTriggered === "boolean"
        ? raw.negativeStockTriggered
        : undefined,
    idempotencyKey:
      typeof raw.idempotencyKey === "string" ? raw.idempotencyKey : undefined,
    sessionId:
      typeof raw.sessionId === "string" ? raw.sessionId : undefined,
    createdByEmail:
      typeof raw.createdByEmail === "string"
        ? asString(raw.createdByEmail).trim().toLowerCase().slice(0, 120)
        : undefined,
    voidedByEmail:
      typeof raw.voidedByEmail === "string"
        ? asString(raw.voidedByEmail).trim().toLowerCase().slice(0, 120)
        : undefined,
  };
}

function normalizeExpense(raw: UnknownRecord): Expense {
  const validCategories = new Set<Expense["category"]>([
    "Gaji",
    "Sewa",
    "Listrik",
    "Marketing",
    "Operasional",
    "Lainnya",
  ]);
  const rawCategory = asString(raw.category, "Operasional");
  const category = validCategories.has(rawCategory as Expense["category"])
    ? (rawCategory as Expense["category"])
    : "Lainnya";
  const amount = Math.max(0, Math.round(asNumber(raw.amount, 0)));
  const paymentType = raw.paymentType === "tempo" ? "tempo" : raw.paymentType === "bank" ? "bank" : "tunai";
  const paidAmount =
    raw.paidAmount !== undefined
      ? Math.min(amount, Math.max(0, Math.round(asNumber(raw.paidAmount, 0))))
      : paymentType !== "tempo"
        ? amount
        : 0;
  const status =
    raw.status === "belum_lunas" || paidAmount < amount
      ? "belum_lunas"
      : "lunas";

  return {
    id: asString(raw.id, `exp-${Math.random().toString(36).slice(2, 8)}`),
    category,
    amount,
    paymentType,
    supplierName:
      typeof raw.supplierName === "string" ? raw.supplierName : undefined,
    dueDate: typeof raw.dueDate === "string" ? raw.dueDate : undefined,
    paidAmount,
    status,
    occurredAt: asString(raw.occurredAt, new Date().toISOString()),
    note: asString(raw.note, ""),
  };
}

function normalizeMovement(raw: UnknownRecord): StockMovement {
  const validTypes = new Set<StockMovement["type"]>([
    "masuk",
    "pakai",
    "waste",
    "opname",
    "reconcile",
    "void_restore",
  ]);
  const rawType = asString(raw.type, "masuk");
  const type = validTypes.has(rawType as StockMovement["type"])
    ? (rawType as StockMovement["type"])
    : "masuk";
  const qty = asNumber(raw.qty, 0);
  const unitCost = asNumber(raw.unitCost, 0);
  const totalValue =
    raw.totalValue !== undefined
      ? Math.round(asNumber(raw.totalValue, 0))
      : Math.round(qty * unitCost);

  return {
    id: asString(raw.id, `mov-${Math.random().toString(36).slice(2, 8)}`),
    ingredientId: asString(raw.ingredientId, ""),
    type,
    qty,
    unitCost,
    totalValue,
    balanceAfter: asNumber(raw.balanceAfter, 0),
    avgCostAfter: asNumber(raw.avgCostAfter, unitCost),
    priceVariance:
      raw.priceVariance !== undefined ? Math.round(asNumber(raw.priceVariance, 0)) : undefined,
    referenceType:
      typeof raw.referenceType === "string"
        ? (raw.referenceType as StockMovement["referenceType"])
        : undefined,
    referenceId: typeof raw.referenceId === "string" ? raw.referenceId : undefined,
    occurredAt: asString(raw.occurredAt, new Date().toISOString()),
    note: asString(raw.note, ""),
    createdByEmail:
      typeof raw.createdByEmail === "string"
        ? asString(raw.createdByEmail).trim().toLowerCase().slice(0, 120)
        : undefined,
  };
}

export function migrateToStoreSnapshot(
  raw: unknown,
  fallbackDemo = false,
): StoreSnapshot | null {
  if (!isRecord(raw) || hasOwnForbiddenKey(raw)) return null;
  const rawIngredients = Array.isArray(raw.ingredients)
    ? raw.ingredients
    : Array.isArray(raw.stock)
      ? raw.stock
      : null;

  if (!Array.isArray(raw.menus) || !rawIngredients || !isRecord(raw.settings)) {
    return null;
  }

  const MAX_IMPORT_ITEMS = 5_000;
  const menus = raw.menus
    .slice(0, MAX_IMPORT_ITEMS)
    .map(sanitizeMenuRecord)
    .filter((item): item is MenuItem => item !== null);
  const menuMap = new Map(menus.map((m) => [m.id, m]));
  const ingredients = rawIngredients
    .slice(0, MAX_IMPORT_ITEMS)
    .filter((item) => isRecord(item) && !hasOwnForbiddenKey(item))
    .map((item) => normalizeIngredient(item as UnknownRecord));

  const recipes: Record<string, Recipe> = {};
  if (isRecord(raw.recipes) && !hasOwnForbiddenKey(raw.recipes)) {
    for (const [menuId, rec] of Object.entries(raw.recipes).slice(0, MAX_IMPORT_ITEMS)) {
      if (FORBIDDEN_KEYS.has(menuId)) continue;
      const sanitized = sanitizeRecipeRecord(menuId, rec);
      if (sanitized) recipes[menuId] = sanitized;
    }
  }

  const sales = Array.isArray(raw.sales)
    ? raw.sales
        .slice(0, MAX_IMPORT_ITEMS)
        .filter((s) => isRecord(s) && !hasOwnForbiddenKey(s))
        .map((s) => normalizeSale(s as UnknownRecord, menuMap))
    : [];
  const expenses = Array.isArray(raw.expenses)
    ? raw.expenses
        .slice(0, MAX_IMPORT_ITEMS)
        .filter((e) => isRecord(e) && !hasOwnForbiddenKey(e))
        .map((e) => normalizeExpense(e as UnknownRecord))
    : [];
  const movements = Array.isArray(raw.movements)
    ? raw.movements
        .slice(0, MAX_IMPORT_ITEMS)
        .filter((m) => isRecord(m) && !hasOwnForbiddenKey(m))
        .map((m) => normalizeMovement(m as UnknownRecord))
    : [];

  const purchases = Array.isArray(raw.purchases)
    ? raw.purchases
        .slice(0, MAX_IMPORT_ITEMS)
        .map(sanitizePurchaseRecord)
        .filter((item): item is PurchaseRecord => item !== null)
    : [];
  const recurringExpenses = Array.isArray(raw.recurringExpenses)
    ? raw.recurringExpenses
        .slice(0, MAX_IMPORT_ITEMS)
        .map((item, idx) =>
          sanitizeRecurringExpenseInput(item, `rec-${idx + 1}`),
        )
        .filter((item): item is RecurringExpense => item !== null)
    : [];
  const customAccounts: CustomAccount[] = [];
  const accountIds = new Set<string>();
  const accountCodes = new Set<string>();
  if (Array.isArray(raw.customAccounts)) {
    for (const item of raw.customAccounts.slice(0, 500)) {
      const account = sanitizeCustomAccountRecord(item);
      if (!account || accountIds.has(account.id) || accountCodes.has(account.code)) continue;
      accountIds.add(account.id);
      accountCodes.add(account.code);
      customAccounts.push(account);
    }
  }
  const ownerTransactions = Array.isArray(raw.ownerTransactions)
    ? raw.ownerTransactions
        .slice(0, MAX_IMPORT_ITEMS)
        .map(sanitizeOwnerTransaction)
        .filter((item): item is OwnerTransaction => item !== null)
    : [];
  const verifications = Array.isArray(raw.verifications)
    ? raw.verifications
        .slice(0, MAX_IMPORT_ITEMS)
        .map(sanitizeVerificationItem)
        .filter((item): item is VerificationItem => item !== null)
    : [];
  const validActivityActions = new Set<AccountActivity["action"]>([
    "sale_created",
    "sale_voided",
    "purchase_recorded",
    "stock_opname",
    "stock_waste",
  ]);
  const activityLog: AccountActivity[] = Array.isArray(raw.activityLog)
    ? raw.activityLog
        .slice(0, MAX_IMPORT_ITEMS)
        .filter(
          (item): item is UnknownRecord =>
            isRecord(item) && !hasOwnForbiddenKey(item),
        )
        .flatMap((item) => {
          const action = asString(item.action, "");
          const actorEmail = asString(item.actorEmail, "")
            .trim()
            .toLowerCase()
            .slice(0, 120);
          const entityId = asString(item.entityId, "").slice(0, 120);
          if (!validActivityActions.has(action as AccountActivity["action"])) {
            return [];
          }
          return [{
            id: asString(item.id, `act-${Math.random().toString(36).slice(2, 8)}`),
            occurredAt: asString(item.occurredAt, new Date().toISOString()),
            actorEmail,
            action: action as AccountActivity["action"],
            entityId,
            description: asString(item.description, "Aktivitas akun").slice(0, 240),
          }];
        })
    : [];

  const isAlreadyV3 =
    Array.isArray(raw.ingredients) &&
    Array.isArray(raw.journals) &&
    Array.isArray(raw.ownerTransactions);

  let journals = Array.isArray(raw.journals)
    ? raw.journals
        .slice(0, MAX_IMPORT_ITEMS)
        .map(sanitizeJournalEntry)
        .filter((item): item is JournalEntry => item !== null)
    : [];

  const historicalSalePayments = new Map(sales.map((sale) => [sale.id, sale.paymentMethod]));
  journals = journals.map((entry) => {
    const paymentMethod = historicalSalePayments.get(entry.sourceId);
    return {
      ...entry,
      lines: entry.lines.map((line) => {
        if (line.accountCode === "1100" && paymentMethod && paymentMethod !== "Tunai") {
          return { ...line, accountCode: "1110" as const, accountName: "Bank" };
        }
        if (line.accountCode === "1100") return { ...line, accountName: "Kas" };
        if (line.accountCode === "1110") return { ...line, accountName: "Bank" };
        return line;
      }),
    };
  });

  // Legacy v1/v2 data had no double-entry journals; reconstruct balanced opening & historical entries.
  // Never synthesize opening cash on an already-v3 StoreSnapshot whose journals array is intentionally empty.
  if (
    !isAlreadyV3 &&
    journals.length === 0 &&
    (ingredients.length > 0 || sales.length > 0 || expenses.length > 0)
  ) {
    const reconstructed: JournalEntry[] = [];
    const totalInvValue = ingredients.reduce((sum, ing) => sum + ing.inventoryValue, 0);
    let salesCogsTotal = 0;
    for (const sale of sales) {
      if (sale.status === "voided" || sale.voidedAt) continue;
      salesCogsTotal += sale.items.reduce((sum, item) => sum + item.cogsTotal, 0);
    }

    // Offset historical sale COGS credits on GL 1300 so cumulative GL 1300 === sum(ing.inventoryValue).
    const openingInvBalance = totalInvValue + salesCogsTotal;
    const seedCashBase = 5_000_000 + Math.max(0, openingInvBalance);
    const earliestDate =
      sales[sales.length - 1]?.occurredAt ??
      expenses[expenses.length - 1]?.occurredAt ??
      new Date().toISOString();

    if (ownerTransactions.length === 0) {
      ownerTransactions.push({
        id: "otx-migrated-opening",
        type: "setor_modal",
        amount: seedCashBase,
        occurredAt: earliestDate,
        note: "Modal awal migrasi data lama",
      });
    }
    reconstructed.push(
      journalForOpeningCapital(seedCashBase, earliestDate, "otx-migrated-opening"),
    );

    if (openingInvBalance > 0) {
      reconstructed.push({
        id: "jrn-migrated-inventory",
        occurredAt: earliestDate,
        sourceType: "purchase",
        sourceId: "migrated-inventory",
        summary: "Saldo persediaan awal dari migrasi data",
        lines: [
          {
            accountCode: "1300",
            accountName: "Persediaan Bahan Baku",
            debit: openingInvBalance,
            credit: 0,
          },
          {
            accountCode: "1100",
            accountName: "Kas",
            debit: 0,
            credit: openingInvBalance,
          },
        ],
      });
    } else if (openingInvBalance < 0) {
      const absInv = Math.abs(openingInvBalance);
      reconstructed.push({
        id: "jrn-migrated-inventory",
        occurredAt: earliestDate,
        sourceType: "opname",
        sourceId: "migrated-inventory",
        summary: "Saldo persediaan minus dari migrasi data",
        lines: [
          {
            accountCode: "5110",
            accountName: "Penyesuaian HPP",
            debit: absInv,
            credit: 0,
          },
          {
            accountCode: "1300",
            accountName: "Persediaan Bahan Baku",
            debit: 0,
            credit: absInv,
          },
        ],
      });
    }

    for (const sale of sales) {
      if (sale.status === "voided" || sale.voidedAt) continue;
      const cogs = sale.items.reduce((sum, i) => sum + i.cogsTotal, 0);
      reconstructed.push(journalForSale(sale, cogs));
    }

    for (const exp of expenses) {
      reconstructed.push(journalForExpense(exp));
    }

    journals = reconstructed;
  }

  return {
    modifierGroups: Array.isArray(raw.modifierGroups) ? raw.modifierGroups.slice(0, MAX_IMPORT_ITEMS).filter(validGroup) : [],
    menus,
    ingredients,
    recipes,
    sales,
    purchases,
    expenses,
    recurringExpenses,
    customAccounts,
    ownerTransactions,
    movements,
    journals,
    verifications,
    storeSessions: Array.isArray(raw.storeSessions)
      ? (raw.storeSessions.filter(
          (item): item is NonNullable<StoreSnapshot["storeSessions"]>[number] =>
            isRecord(item) &&
            !hasOwnForbiddenKey(item) &&
            typeof item.id === "string" &&
            typeof item.dateKey === "string" &&
            (item.status === "open" || item.status === "closed"),
        ) as StoreSnapshot["storeSessions"])
      : [],
    activityLog,
    settings: normalizeSettings(raw.settings),
    businessContext: sanitizeBusinessContext(raw.businessContext),
    offlineQueue: Array.isArray(raw.offlineQueue)
      ? raw.offlineQueue.map((item) => asString(item)).filter(Boolean)
      : [],
    lastSyncedAt: typeof raw.lastSyncedAt === "string" ? raw.lastSyncedAt : null,
    demo: typeof raw.demo === "boolean" ? raw.demo : fallbackDemo,
  };
}

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export class LocalStorageRepository implements StoreRepository {
  lastStorageError: string | null = null;

  async load(userKey: string): Promise<StoreSnapshot | null> {
    const storage = getStorage();
    if (!storage) return null;

    const primaryKey = workspaceStorageKey(userKey);
    try {
      const rawPrimary = storage.getItem(primaryKey);
      if (rawPrimary) {
        const parsed = JSON.parse(rawPrimary) as unknown;
        const migrated = migrateToStoreSnapshot(parsed);
        if (migrated) return migrated;
      }
    } catch {
      // Corrupted primary JSON falls through to legacy key recovery.
    }

    for (const legacyKey of legacyWorkspaceStorageKeys(userKey)) {
      try {
        const rawLegacy = storage.getItem(legacyKey);
        if (!rawLegacy) continue;
        const parsed = JSON.parse(rawLegacy) as unknown;
        const migrated = migrateToStoreSnapshot(parsed);
        if (migrated) {
          await this.save(userKey, migrated);
          return migrated;
        }
      } catch {
        continue;
      }
    }

    return null;
  }

  async save(userKey: string, snapshot: StoreSnapshot): Promise<void> {
    const storage = getStorage();
    if (!storage) return;
    try {
      storage.setItem(workspaceStorageKey(userKey), JSON.stringify(snapshot));
      this.lastStorageError = null;
    } catch (error) {
      // QuotaExceededError or blocked storage: keep running in memory without throwing.
      this.lastStorageError =
        error instanceof Error ? error.message : "Gagal menyimpan ke localStorage";
    }
  }

  async clear(userKey: string): Promise<void> {
    const storage = getStorage();
    if (!storage) return;
    try {
      storage.removeItem(workspaceStorageKey(userKey));
      for (const legacyKey of legacyWorkspaceStorageKeys(userKey)) {
        storage.removeItem(legacyKey);
      }
      this.lastStorageError = null;
    } catch {
      // Ignore storage access restrictions.
    }
  }

  exportJson(snapshot: StoreSnapshot): string {
    return JSON.stringify(snapshot, null, 2);
  }
}

export const localStorageRepository = new LocalStorageRepository();

export interface PendingSyncMutation {
  id: string;
  userKey: string;
  kind: string;
  occurredAt: string;
  payload: unknown;
}

/**
 * Server-mediated workspace sync adapter.
 * Routes all reads/writes through `/api/workspace` so credentials
 * (`SUPABASE_SECRET_KEY` or legacy `SUPABASE_SERVICE_ROLE_KEY`) remain server-side and Admin + Cashier
 * devices sharing a `workspaceKey` stay synchronized automatically.
 */
export class SupabaseSyncAdapter {
  private queue: PendingSyncMutation[] = [];
  private remoteAvailable = false;
  private remoteHasSnapshot = false;
  private expectedUpdatedAt: string | null = null;
  private baselineSnapshot: StoreSnapshot | null = null;
  private writeTail: Promise<void> = Promise.resolve();

  isConfigured(): boolean {
    return typeof window !== "undefined";
  }

  enqueue(mutation: PendingSyncMutation): void {
    if (!this.isConfigured()) return;
    this.queue.push(mutation);
  }

  pendingCount(): number {
    return this.queue.length;
  }

  hasConfirmedEmptyRemote(): boolean {
    return this.remoteAvailable && !this.remoteHasSnapshot;
  }

  currentVersion(): string | null {
    return this.expectedUpdatedAt;
  }

  adoptRemoteVersion(
    updatedAt: string | null,
    hasSnapshot: boolean,
    snapshot?: StoreSnapshot | null,
  ): void {
    this.remoteAvailable = true;
    this.remoteHasSnapshot = hasSnapshot;
    this.expectedUpdatedAt = updatedAt;
    if (snapshot !== undefined) this.baselineSnapshot = snapshot;
  }

  async pull(options: { adoptVersion?: boolean } = {}): Promise<{
    snapshot: StoreSnapshot | null;
    updatedAt: string | null;
    hasSnapshot: boolean;
  } | null> {
    const adoptVersion = options.adoptVersion !== false;
    if (adoptVersion) {
      this.remoteAvailable = false;
      this.remoteHasSnapshot = false;
    }
    if (typeof window === "undefined") return null;
    if (typeof navigator !== "undefined" && !navigator.onLine) return null;
    try {
      const res = await fetch("/api/workspace", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!res.ok) return null;
      const body = (await res.json()) as { workspace?: unknown; updatedAt?: string | null };
      const hasSnapshot = Boolean(body.workspace);
      const snapshot = hasSnapshot ? migrateToStoreSnapshot(body.workspace) : null;
      if (adoptVersion) {
        this.adoptRemoteVersion(body.updatedAt ?? null, hasSnapshot, snapshot);
      }
      return {
        snapshot,
        updatedAt: body.updatedAt ?? null,
        hasSnapshot,
      };
    } catch {
      return null;
    }
  }

  sync(
    userKey: string,
    snapshot: StoreSnapshot,
    signal?: AbortSignal,
  ): Promise<{ synced: boolean; count: number; reason?: string }> {
    const write = this.writeTail.then(
      () => this.performSync(userKey, snapshot, signal),
      () => this.performSync(userKey, snapshot, signal),
    );
    this.writeTail = write.then(() => undefined, () => undefined);
    return write;
  }

  private async performSync(
    userKey: string,
    snapshot: StoreSnapshot,
    signal?: AbortSignal,
  ): Promise<{ synced: boolean; count: number; reason?: string }> {
    if (!this.isConfigured() || !userKey || !snapshot.settings) {
      return { synced: false, count: 0, reason: "Tidak berjalan di browser" };
    }
    if (!this.remoteAvailable) {
      return { synced: false, count: this.queue.length, reason: "Data server belum berhasil dimuat. Periksa koneksi sebelum sinkronisasi." };
    }
    if (snapshot.demo) {
      return { synced: false, count: 0, reason: "Mode demo lokal" };
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return { synced: false, count: this.queue.length, reason: "Sedang offline" };
    }
    const delta = diffWorkspaceDelta(this.baselineSnapshot, snapshot);
    if (Object.keys(delta).length === 0) {
      return { synced: true, count: this.queue.length };
    }
    try {
      const res = await fetch("/api/workspace", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ delta, expectedUpdatedAt: this.expectedUpdatedAt }),
        signal,
      });
      if (!res.ok) {
        if (res.status === 409) this.remoteAvailable = false;
        return {
          synced: false,
          count: this.queue.length,
          reason: `Server menolak sinkronisasi (${res.status})`,
        };
      }
      const body = (await res.json()) as { updatedAt?: string };
      this.expectedUpdatedAt = body.updatedAt ?? this.expectedUpdatedAt;
      this.baselineSnapshot = snapshot;
      this.remoteHasSnapshot = true;
      const flushed = this.queue.length;
      this.queue = [];
      return { synced: true, count: flushed };
    } catch {
      return {
        synced: false,
        count: this.queue.length,
        reason: "Gagal terhubung ke server sinkronisasi",
      };
    }
  }
}

export const supabaseSyncAdapter = new SupabaseSyncAdapter();
