"use client";

import { assignGroups, groupsFor, quote, sameModifiers, validGroup, type Assignments, type ModifierGroup, type SoldModifier } from "@/lib/modifiers";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from "react";
import { demoSettings } from "@/lib/data";
import { clamp, marginPercent } from "@/lib/calc";
import {
  buildDemoSnapshot,
  buildSnapshotFromOnboarding,
  calculateRecipeHpp,
  deductStockForSale,
  effectiveUnitCost,
  forecastCashflow,
  journalForExpense,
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
  syncObservedDailyUsage,
} from "@/lib/engines";
import {
  buildBusinessContext,
  type WorkspaceSeed,
} from "@/lib/onboarding";
import {
  localStorageRepository,
  migrateToStoreSnapshot,
  supabaseSyncAdapter,
} from "@/lib/repository";
import { normalizePermissions, saleVoidError } from "@/lib/security/rbac";
import {
  sanitizeCustomAccountRecord,
  sanitizeMenuPatch,
  sanitizeRecipePatch,
  sanitizeRecurringExpenseInput,
  sanitizeSettingsPatch,
} from "@/lib/security/sanitize";
import { onboardingSeedKey } from "@/lib/workspace";
import { subscribeToWorkspaceChanges } from "@/lib/workspace-realtime-client";
import { SEEDED_FREE_ACCOUNT_EMAIL } from "@/lib/sample-workspace";
import {
  createClosedStoreSession,
  createOpenStoreSession,
  getActiveStoreSession,
} from "@/lib/store-sessions";
import type {
  AccountCode,
  AccountActivity,
  BusinessContext,
  BusinessSettings,
  CashflowForecast,
  CustomAccount,
  Expense,
  Ingredient,
  JournalEntry,
  MenuItem,
  OwnerTransaction,
  PaymentMethod,
  PurchaseRecord,
  Recipe,
  RecipeLine,
  RecurringExpense,
  SaleRecord,
  StaffPermissions,
  StockMovement,
  StoreSession,
  StoreSnapshot,
  UserRole,
  VerificationItem,
} from "@/types/racik";

type UserIdentity = {
  name: string;
  business: string;
  email: string;
  plan?: string;
  role?: UserRole;
  workspaceKey?: string;
  permissions?: StaffPermissions;
};

export type SaleInput = {
  items: Array<{ menuId: string; qty: number; note?: string; modifiers?: SoldModifier[]; expectedPrice?: number }>;
  channel: string;
  paymentMethod?: PaymentMethod;
  mdrPct?: number;
  discount?: number;
  idempotencyKey?: string;
  occurredAt?: string;
};

export type SaleResult =
  | { ok: true; sale: SaleRecord }
  | { ok: false; error: string };

export type ActionResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export type PurchaseInput = {
  ingredientId: string;
  qtyPurchase: number;
  totalCost: number;
  paymentType?: "tunai" | "bank" | "tempo";
  supplierName?: string;
  dueDate?: string;
  occurredAt?: string;
  note?: string;
};

export type AddExpenseInput = {
  category: Expense["category"];
  amount: number;
  paymentType?: "tunai" | "bank" | "tempo";
  supplierName?: string;
  dueDate?: string;
  paidAmount?: number;
  occurredAt?: string;
  note: string;
};

export type AddOwnerTransactionInput = {
  type: OwnerTransaction["type"];
  amount: number;
  occurredAt?: string;
  note: string;
  paymentAccount?: "1100" | "1110";
};

export type AddIngredientInput = {
  name: string;
  purchaseUnit: string;
  usageUnit: string;
  conversionFactor: number;
  purchasePrice: number;
  currentStock?: number;
  minStock?: number;
  dailyUsage?: number;
  leadTimeDays?: number;
  safetyStock?: number;
  emoji?: string;
  tint?: string;
};

export type AddCustomAccountInput = {
  name: string;
  parentCode: AccountCode;
};

type StoreState = {
  snapshot: StoreSnapshot;
  hydrated: boolean;
  dirty: boolean;
  syncIssue: "conflict" | "unavailable" | null;
};

type StoreAction =
  | { type: "hydrate"; snapshot: StoreSnapshot; dirty?: boolean }
  | { type: "syncSucceeded"; expectedSnapshot: StoreSnapshot; syncedAt: string }
  | { type: "syncFailed"; issue: "conflict" | "unavailable" }
  | { type: "replaceSnapshot"; snapshot: StoreSnapshot }
  | { type: "updateSnapshot"; updater: (prev: StoreSnapshot) => StoreSnapshot };

const blankSettings: BusinessSettings = {
  ...demoSettings,
  name: "Usaha Saya",
  owner: "",
  category: "Usaha makanan",
  city: "—",
  scale: "—",
  employees: 0,
  role: "owner",
};

function makeEmptySnapshot(identity: { name: string; business: string }): StoreSnapshot {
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
    customAccounts: [],
    verifications: [],
    activityLog: [],
    settings: {
      ...blankSettings,
      name: identity.business || blankSettings.name,
      owner: identity.name,
    },
    offlineQueue: [],
    lastSyncedAt: null,
    demo: false,
  };
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function createAccountActivity(
  actorEmail: string,
  action: AccountActivity["action"],
  entityId: string,
  occurredAt: string,
  description: string,
): AccountActivity {
  return {
    id: makeId("act"),
    actorEmail,
    action,
    entityId,
    occurredAt,
    description,
  };
}

function roundCost(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function normalizePaymentMethod(raw?: string): PaymentMethod {
  if (raw === "QRIS" || raw === "Kartu" || raw === "Transfer" || raw === "Tunai") {
    return raw;
  }
  return "Tunai";
}

function menuStatusFor(
  menu: MenuItem,
  hpp: number,
  minMargin: number,
): MenuItem["status"] {
  if (menu.status === "Nonaktif") return "Nonaktif";
  return marginPercent(menu.price, hpp) < minMargin ? "Margin rendah" : "Aktif";
}

function syncRecipeLinesWithIngredients(
  recipe: Recipe,
  ingredients: Ingredient[],
): Recipe {
  const ingMap = new Map(ingredients.map((ing) => [ing.id, ing]));
  return {
    ...recipe,
    lines: recipe.lines.map((line) => {
      const ing = ingMap.get(line.ingredientId);
      const unitCost = ing ? effectiveUnitCost(ing) : line.unitCost;
      return {
        ...line,
        name: ing?.name ?? line.name,
        unit: ing?.usageUnit ?? line.unit,
        unitCost,
        cost: Math.round(line.qty * unitCost),
      };
    }),
  };
}

function withCalculatedMenuHpp(
  menu: MenuItem,
  recipe: Recipe | undefined,
  ingredients: Ingredient[],
  minMargin: number,
): MenuItem {
  const breakdown = calculateRecipeHpp(recipe, ingredients);
  if (!breakdown.valid) {
    return {
      ...menu,
      status: menuStatusFor(menu, menu.hpp, minMargin),
    };
  }
  return {
    ...menu,
    hpp: breakdown.hppRounded,
    hppRaw: breakdown.hppRaw,
    hppCalculatedAt: new Date().toISOString(),
    status: menuStatusFor(menu, breakdown.hppRounded, minMargin),
  };
}

function refreshAllRecipesAndMenus(snapshot: StoreSnapshot): StoreSnapshot {
  const nextRecipes: Record<string, Recipe> = {};
  for (const [menuId, recipe] of Object.entries(snapshot.recipes)) {
    nextRecipes[menuId] = syncRecipeLinesWithIngredients(
      recipe,
      snapshot.ingredients,
    );
  }
  const nextMenus = snapshot.menus.map((menu) =>
    withCalculatedMenuHpp(
      menu,
      nextRecipes[menu.id],
      snapshot.ingredients,
      snapshot.settings.minMargin,
    ),
  );
  return {
    ...snapshot,
    recipes: nextRecipes,
    menus: nextMenus,
  };
}

function reducer(state: StoreState, action: StoreAction): StoreState {
  switch (action.type) {
    case "hydrate":
      return {
        snapshot: action.snapshot,
        hydrated: true,
        dirty: Boolean(action.dirty),
        syncIssue: null,
      };
    case "syncSucceeded":
      if (state.snapshot !== action.expectedSnapshot) return state;
      return {
        ...state,
        snapshot: {
          ...state.snapshot,
          offlineQueue: [],
          lastSyncedAt: action.syncedAt,
        },
        dirty: false,
        syncIssue: null,
      };
    case "syncFailed":
      return { ...state, syncIssue: action.issue };
    case "replaceSnapshot":
      return { ...state, snapshot: action.snapshot, dirty: true };
    case "updateSnapshot":
      return { ...state, snapshot: action.updater(state.snapshot), dirty: true };
    default:
      return state;
  }
}

function createInitialSnapshot(
  identity: { name: string; business: string },
  demo: boolean,
  seededFreeSample = false,
): StoreSnapshot {
  if (!demo && !seededFreeSample) return makeEmptySnapshot(identity);
  const demoSnap = buildDemoSnapshot();
  return {
    ...demoSnap,
    demo,
    settings: {
      ...demoSnap.settings,
      name: identity.business || demoSnap.settings.name,
      owner: identity.name || demoSnap.settings.owner,
    },
  };
}

function loadOnboardingSeed(storeKey: string): WorkspaceSeed | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(onboardingSeedKey(storeKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkspaceSeed;
    if (!Array.isArray(parsed?.menus) || !parsed?.settings) return null;
    return parsed;
  } catch {
    return null;
  }
}

export type DataContextValue = {
  storeKey: string;
  snapshot: StoreSnapshot;
  menus: MenuItem[];
  ingredients: Ingredient[];
  recipes: Record<string, Recipe>;
  sales: SaleRecord[];
  purchases: PurchaseRecord[];
  expenses: Expense[];
  recurringExpenses: RecurringExpense[];
  ownerTransactions: OwnerTransaction[];
  stockMovements: StockMovement[];
  journals: JournalEntry[];
  customAccounts: CustomAccount[];
  verifications: VerificationItem[];
  storeSessions: StoreSession[];
  activeStoreSession: StoreSession | null;
  settings: BusinessSettings;
  businessContext: BusinessContext | null;
  role: UserRole;
  permissions: StaffPermissions;
  forecast14: CashflowForecast;
  offlineQueue: string[];
  lastSyncedAt: string | null;
  syncIssue: "conflict" | "unavailable" | null;
  hydrated: boolean;
  demo: boolean;

  openStore: (input?: {
    openingNote?: string;
    flaggedIngredientIds?: string[];
    ingredientNotes?: Record<string, string>;
  }) => ActionResult<StoreSession>;
  closeStore: (input?: {
    closingNote?: string;
  }) => ActionResult<StoreSession>;
  recordSale: (input: SaleInput, options?: { offline?: boolean }) => SaleResult;
  voidSale: (id: string) => SaleResult;
  recordPurchase: (
    input: PurchaseInput,
  ) => ActionResult<{ purchase: PurchaseRecord; priceVariance: number }>;
  settlePayable: (
    targetType: "purchase" | "expense",
    id: string,
    amount?: number,
    occurredAt?: string,
    paymentAccount?: "1100" | "1110",
  ) => ActionResult<{ paidAmount: number }>;
  recordOpname: (
    ingredientId: string,
    countedQty: number,
    actualUnitCost?: number,
    note?: string,
  ) => ActionResult<{ persediaanDelta: number; counterAccount: "5110" | "6500" }>;
  recordWaste: (
    ingredientId: string,
    qtyUsage: number,
    note?: string,
  ) => ActionResult<{ wasteValue: number }>;
  addExpense: (input: AddExpenseInput) => ActionResult<Expense>;
  addOwnerTransaction: (
    input: AddOwnerTransactionInput,
  ) => ActionResult<OwnerTransaction>;
  upsertRecurringExpense: (
    item: Omit<RecurringExpense, "id"> & { id?: string },
  ) => void;
  deleteRecurringExpense: (id: string) => void;

  saveModifierGroup: (group: ModifierGroup) => void;
  addMenu: (menu: MenuItem, recipe?: Recipe, changes?: Assignments) => void;
  addCustomAccount: (input: AddCustomAccountInput) => ActionResult<CustomAccount>;
  updateMenu: (id: string, patch: Partial<MenuItem>, changes?: Assignments) => void;
  toggleMenuStatus: (id: string) => void;
  deleteMenu: (id: string) => void;
  duplicateMenu: (id: string) => void;
  updateRecipe: (menuId: string, patch: Partial<Recipe>) => void;
  addIngredient: (input: AddIngredientInput) => Ingredient;
  deleteIngredient: (id: string) => ActionResult<{ id: string; name: string }>;
  updateStockPrice: (id: string, price: number) => void;
  updateSettings: (patch: Partial<BusinessSettings>) => void;
  updateBusinessContext: (
    story: string,
    overrides?: Partial<BusinessContext>,
  ) => void;
  syncQueue: () => void;
  resetDemo: () => void;
  importSnapshot: (raw: unknown) => ActionResult<StoreSnapshot>;
  recalculateAllHpp: () => void;
};

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({
  user,
  children,
}: {
  user: UserIdentity;
  children: ReactNode;
}) {
  const demo = user.plan === "Demo";
  const seededFreeSample =
    !demo && user.email.trim().toLowerCase() === SEEDED_FREE_ACCOUNT_EMAIL;
  const storeKey = user.workspaceKey || user.email;
  const actorEmail = user.email.trim().toLowerCase();
  const sessionRole: UserRole = user.role === "cashier" ? "cashier" : "owner";
  const permissions = useMemo(
    () => normalizePermissions(sessionRole, user.permissions),
    [sessionRole, user.permissions],
  );
  const identity = useMemo(
    () => ({ name: user.name, business: user.business }),
    [user.name, user.business],
  );

  // Avoid generating demo transactions on the server or before checking saved data.
  const [state, dispatch] = useReducer(reducer, identity, (owner) => ({
    snapshot: makeEmptySnapshot(owner),
    hydrated: false,
    dirty: false,
    syncIssue: null,
  }));

  const snapshotRef = useRef(state.snapshot);
  const dirtyRef = useRef(state.dirty);
  useEffect(() => {
    snapshotRef.current = state.snapshot;
  }, [state.snapshot]);
  useEffect(() => {
    dirtyRef.current = state.dirty;
  }, [state.dirty]);

  useEffect(() => {
    let active = true;
    (async () => {
      const stored = await localStorageRepository.load(storeKey);
      if (!active) return;

      if (!demo) {
        const remote = await supabaseSyncAdapter.pull();
        if (!active) return;
        if (remote?.snapshot) {
          const syncedRemote = {
            ...remote.snapshot,
            ingredients: syncObservedDailyUsage(
              remote.snapshot.ingredients,
              remote.snapshot.movements,
            ),
          };
          void localStorageRepository.save(storeKey, syncedRemote);
          dispatch({ type: "hydrate", snapshot: syncedRemote, dirty: false });
          return;
        }
      }

      if (stored) {
        const nextStored = seededFreeSample
          ? {
              ...stored,
              demo: false,
              settings: {
                ...stored.settings,
                name: identity.business || stored.settings.name,
                owner: identity.name || stored.settings.owner,
              },
            }
          : stored.demo
          ? stored
          : {
              ...stored,
              ingredients: syncObservedDailyUsage(
                stored.ingredients,
                stored.movements,
              ),
            };
        dispatch({
          type: "hydrate",
          snapshot: nextStored,
          dirty:
            (seededFreeSample && stored.demo) ||
            (!demo && supabaseSyncAdapter.hasConfirmedEmptyRemote()),
        });
        return;
      }

      if (!demo && !seededFreeSample) {
        const seed = loadOnboardingSeed(storeKey);
        if (seed) {
          dispatch({
            type: "hydrate",
            snapshot: buildSnapshotFromOnboarding(seed),
            dirty: true,
          });
          return;
        }
      }

      dispatch({
        type: "hydrate",
        snapshot: createInitialSnapshot(identity, demo, seededFreeSample),
        dirty: seededFreeSample,
      });
    })();

    return () => {
      active = false;
    };
  }, [demo, seededFreeSample, storeKey, identity]);

  useEffect(() => {
    if (!state.hydrated || !state.dirty) return;
    let active = true;
    let retryTimer: number | undefined;
    let retryCount = 0;

    const submit = async () => {
      const snap = snapshotRef.current;
      void localStorageRepository.save(storeKey, snap);
      if (snap.demo) return;

      const result = await supabaseSyncAdapter.sync(storeKey, snap);
      if (!active) return;
      if (result.synced) {
        retryCount = 0;
        const syncedAt = new Date().toISOString();
        const persisted = { ...snap, offlineQueue: [], lastSyncedAt: syncedAt };
        void localStorageRepository.save(storeKey, persisted);
        dispatch({ type: "syncSucceeded", expectedSnapshot: snap, syncedAt });
        return;
      }

      dispatch({
        type: "syncFailed",
        issue: result.reason?.includes("(409)") ? "conflict" : "unavailable",
      });

      // Retry temporary network/server failures. A version conflict needs a
      // fresh read and must not be overwritten automatically.
      if (
        retryCount < 3 &&
        !result.reason?.includes("(409)") &&
        typeof navigator !== "undefined" && navigator.onLine
      ) {
        retryCount += 1;
        retryTimer = window.setTimeout(() => void submit(), 2_000 * retryCount);
      }
    };

    const timer = window.setTimeout(() => void submit(), 250);
    const onOnline = () => {
      window.clearTimeout(timer);
      retryCount = 0;
      if (retryTimer) window.clearTimeout(retryTimer);
      void submit();
    };
    window.addEventListener("online", onOnline);
    return () => {
      active = false;
      window.clearTimeout(timer);
      if (retryTimer) window.clearTimeout(retryTimer);
      window.removeEventListener("online", onOnline);
    };
  }, [state.hydrated, state.dirty, state.snapshot, storeKey]);

  useEffect(() => {
    if (!state.hydrated || demo) return;
    let active = true;
    let requestPending = false;

    const refreshFromServer = async () => {
      if (
        !active || requestPending || dirtyRef.current ||
        (typeof document !== "undefined" && document.visibilityState === "hidden") ||
        (typeof navigator !== "undefined" && !navigator.onLine)
      ) return;

      requestPending = true;
      const beforeSnapshot = snapshotRef.current;
      const previousVersion = supabaseSyncAdapter.currentVersion();
      const remote = await supabaseSyncAdapter.pull({ adoptVersion: false });
      requestPending = false;
      if (!active || !remote) return;

      const versionChanged = remote.updatedAt !== previousVersion;
      if (!versionChanged) {
        supabaseSyncAdapter.adoptRemoteVersion(remote.updatedAt, remote.hasSnapshot);
        return;
      }
      if (!remote.snapshot || dirtyRef.current || snapshotRef.current !== beforeSnapshot) {
        return;
      }

      supabaseSyncAdapter.adoptRemoteVersion(remote.updatedAt, true, remote.snapshot);
      const next = {
        ...remote.snapshot,
        ingredients: syncObservedDailyUsage(
          remote.snapshot.ingredients,
          remote.snapshot.movements,
        ),
      };
      void localStorageRepository.save(storeKey, next);
      dispatch({ type: "hydrate", snapshot: next, dirty: false });
    };

    let unsubscribeRealtime = () => {};
    let disposed = false;
    let fallbackInterval: number | undefined;
    const startFallbackPolling = () => {
      if (disposed || fallbackInterval !== undefined) return;
      fallbackInterval = window.setInterval(() => void refreshFromServer(), 10_000);
    };
    const stopFallbackPolling = () => {
      if (fallbackInterval === undefined) return;
      window.clearInterval(fallbackInterval);
      fallbackInterval = undefined;
    };

    startFallbackPolling();
    void subscribeToWorkspaceChanges(
      () => {
        if (!disposed) void refreshFromServer();
      },
      (connected) => {
        if (connected) {
          stopFallbackPolling();
          if (!disposed) void refreshFromServer();
        } else {
          startFallbackPolling();
        }
      },
    ).then((unsubscribe) => {
      if (disposed) unsubscribe();
      else unsubscribeRealtime = unsubscribe;
    });

    window.addEventListener("focus", refreshFromServer);
    document.addEventListener("visibilitychange", refreshFromServer);
    return () => {
      active = false;
      disposed = true;
      stopFallbackPolling();
      unsubscribeRealtime();
      window.removeEventListener("focus", refreshFromServer);
      document.removeEventListener("visibilitychange", refreshFromServer);
    };
  }, [demo, state.hydrated, storeKey]);

  const forecast14 = useMemo(
    () => forecastCashflow(state.snapshot, 14),
    [state.snapshot],
  );

  const openStore = useCallback(
    (input?: {
      openingNote?: string;
      flaggedIngredientIds?: string[];
      ingredientNotes?: Record<string, string>;
    }): ActionResult<StoreSession> => {
      if (sessionRole !== "owner" && !permissions.posCheckout) {
        return {
          ok: false,
          error: "Akun ini tidak memiliki izin membuka toko.",
        };
      }
      const current = snapshotRef.current;
      const res = createOpenStoreSession({
        snapshot: current,
        actorEmail,
        actorName: user.name || actorEmail,
        openingNote: input?.openingNote,
        flaggedIngredientIds: input?.flaggedIngredientIds,
        ingredientNotes: input?.ingredientNotes,
      });
      if (!res.ok) return res;

      const activity = createAccountActivity(
        actorEmail,
        "store_opened",
        res.session.id,
        res.session.openedAt,
        `Buka toko (Shift ${res.session.shiftNumber})`,
      );

      dispatch({
        type: "updateSnapshot",
        updater: (prev) => ({
          ...prev,
          storeSessions: [res.session, ...(prev.storeSessions ?? [])],
          activityLog: [activity, ...(prev.activityLog ?? [])].slice(0, 400),
        }),
      });
      supabaseSyncAdapter.enqueue({
        id: res.session.id,
        userKey: storeKey,
        kind: "store_opened",
        occurredAt: res.session.openedAt,
        payload: res.session,
      });
      return { ok: true, data: res.session };
    },
    [sessionRole, permissions.posCheckout, actorEmail, user.name, storeKey],
  );

  const closeStore = useCallback(
    (input?: { closingNote?: string }): ActionResult<StoreSession> => {
      if (sessionRole !== "owner" && !permissions.posCheckout) {
        return {
          ok: false,
          error: "Akun ini tidak memiliki izin menutup toko.",
        };
      }
      const current = snapshotRef.current;
      const res = createClosedStoreSession({
        snapshot: current,
        actorEmail,
        actorName: user.name || actorEmail,
        closingNote: input?.closingNote,
      });
      if (!res.ok) return res;

      const activity = createAccountActivity(
        actorEmail,
        "store_closed",
        res.session.id,
        res.session.closedAt ?? new Date().toISOString(),
        `Tutup toko (Shift ${res.session.shiftNumber}) · ${res.session.summary?.saleCount ?? 0} transaksi`,
      );

      dispatch({
        type: "updateSnapshot",
        updater: (prev) => ({
          ...prev,
          storeSessions: (prev.storeSessions ?? []).map((s) =>
            s.id === res.session.id ? res.session : s,
          ),
          activityLog: [activity, ...(prev.activityLog ?? [])].slice(0, 400),
        }),
      });
      supabaseSyncAdapter.enqueue({
        id: `${res.session.id}-close`,
        userKey: storeKey,
        kind: "store_closed",
        occurredAt: res.session.closedAt ?? new Date().toISOString(),
        payload: res.session,
      });
      return { ok: true, data: res.session };
    },
    [sessionRole, permissions.posCheckout, actorEmail, user.name, storeKey],
  );

  const recordSale = useCallback(
    (input: SaleInput, options?: { offline?: boolean }): SaleResult => {
      if (sessionRole !== "owner" && !permissions.posCheckout) {
        return {
          ok: false,
          error: "Akun ini tidak memiliki izin mencatat penjualan Kasir POS.",
        };
      }
      const current = snapshotRef.current;
      const activeSession = getActiveStoreSession(current.storeSessions);
      if (!activeSession) {
        return {
          ok: false,
          error: "Toko masih tutup. Buka toko dan konfirmasi stok dulu sebelum mencatat transaksi.",
        };
      }
      const cart = input.items.filter((item) => item.qty > 0);
      if (cart.length === 0) {
        return { ok: false, error: "Pesanan masih kosong." };
      }

      const idempotencyKey =
        input.idempotencyKey ?? makeId("sale");
      if (
        current.sales.some(
          (sale) =>
            sale.idempotencyKey === idempotencyKey &&
            sale.status !== "voided" &&
            !sale.voidedAt,
        )
      ) {
        return {
          ok: false,
          error: "Transaksi ini sudah tercatat. Retry dicegah.",
        };
      }

      const saleId = idempotencyKey;
      const occurredAt = input.occurredAt ?? new Date().toISOString();

      let deduction;
      try {
        deduction = deductStockForSale({
          items: cart.map(item => {
            const menu = current.menus.find(m => m.id === item.menuId);
            if (!menu) throw new Error("Menu tidak tersedia. Periksa keranjang.");
            const groups = groupsFor(current.modifierGroups ?? [], menu);
            const result = quote(menu, groups, item.modifiers ?? []);
            if (result.error) throw new Error(menu.name + ": " + result.error);
            if ((item.expectedPrice !== undefined && item.expectedPrice !== result.unitPrice) ||
              !sameModifiers(result.modifiers, item.modifiers ?? [])) {
              throw new Error("Harga atau pilihan " + menu.name + " berubah. Periksa kembali keranjang.");
            }
            if (result.modifiers.some(m => m.ingredientId && !current.ingredients.some(i => i.id === m.ingredientId))) {
              throw new Error("Bahan tambahan tidak tersedia. Periksa pilihan " + menu.name + ".");
            }
            const recipe = current.recipes[menu.id];
            if (result.modifiers.some((m) =>
              m.stockEffect === "scale" &&
              m.ingredientId &&
              (m.usagePercent ?? 100) > 0 &&
              !recipe?.lines.some((line) => line.ingredientId === m.ingredientId) &&
              !(m.fallbackAmount > 0),
            )) {
              throw new Error("Isi takaran add-on untuk bahan yang belum ada di resep " + menu.name + ".");
            }
            return { menuId: menu.id, qty: item.qty, note: item.note, unitPrice: result.unitPrice, modifiers: result.modifiers };
          }),
          menus: current.menus,
          recipes: current.recipes,
          ingredients: current.ingredients,
          saleId,
          occurredAt,
        });
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Gagal memproses pengurangan stok penjualan.",
        };
      }

      const subtotal = deduction.itemSpecs.reduce(
        (sum, item) => sum + item.unitPrice * item.qty,
        0,
      );
      const discount = Math.min(
        subtotal,
        Math.max(0, Math.round(input.discount ?? 0)),
      );
      const total = subtotal - discount;
      const paymentMethod = normalizePaymentMethod(input.paymentMethod);
      const defaultMdr =
        current.settings.defaultChannelMdr[input.channel] ??
        current.settings.defaultChannelMdr[paymentMethod] ??
        0;
      const mdrPct = clamp(input.mdrPct ?? defaultMdr, 0, 100);
      const mdrAmount = Math.round((total * mdrPct) / 100);
      const netCashIn = total - mdrAmount;

      const sale: SaleRecord = {
        id: saleId,
        occurredAt,
        createdByEmail: actorEmail,
        items: deduction.itemSpecs,
        subtotal,
        discount,
        total,
        channel: input.channel,
        paymentMethod,
        mdrPct,
        mdrAmount,
        netCashIn,
        status: "completed",
        negativeStockTriggered: deduction.negativeStockTriggered,
        idempotencyKey,
        sessionId: activeSession.id,
      };

      const activity = createAccountActivity(
        actorEmail,
        "sale_created",
        sale.id,
        occurredAt,
        `Penjualan ${sale.items.length} jenis menu · ${sale.total.toLocaleString("id-ID")}`,
      );
      const journal = journalForSale(sale, deduction.cogsTotal);
      const offline = options?.offline ?? false;

      dispatch({
        type: "updateSnapshot",
        updater: (prev) => {
          const soldDelta = new Map<string, number>();
          for (const item of cart) {
            soldDelta.set(
              item.menuId,
              (soldDelta.get(item.menuId) ?? 0) + item.qty,
            );
          }

          const nextMenus = prev.menus.map((menu) => {
            const added = soldDelta.get(menu.id) ?? 0;
            return added > 0 ? { ...menu, sold: menu.sold + added } : menu;
          });

          const nextMovements = [
            ...deduction.newMovements.map((movement) => ({
              ...movement,
              createdByEmail: actorEmail,
            })),
            ...prev.movements,
          ];
          const syncedIngredients = syncObservedDailyUsage(
            deduction.ingredients,
            nextMovements,
          );

          const nextSnap: StoreSnapshot = {
            ...prev,
            menus: nextMenus,
            ingredients: syncedIngredients,
            sales: [sale, ...prev.sales],
            movements: nextMovements,
            verifications: [...deduction.newVerifications, ...prev.verifications],
            journals: [journal, ...prev.journals],
            activityLog: [activity, ...(prev.activityLog ?? [])],
            offlineQueue: offline
              ? [...prev.offlineQueue, sale.id]
              : prev.offlineQueue,
          };

          return refreshAllRecipesAndMenus(nextSnap);
        },
      });

      supabaseSyncAdapter.enqueue({
        id: makeId("sync"),
        userKey: storeKey,
        kind: "sale",
        occurredAt,
        payload: sale,
      });

      return { ok: true, sale };
    },
    [storeKey, sessionRole, permissions.posCheckout, actorEmail],
  );

  const voidSale = useCallback(
    (id: string): SaleResult => {
      const current = snapshotRef.current;
      const sale = current.sales.find((entry) => entry.id === id);
      if (!sale) return { ok: false, error: "Transaksi tidak ditemukan." };

      const now = Date.now();
      const error = saleVoidError(sale, sessionRole, permissions.posVoidRecent, now);
      if (error) return { ok: false, error };

      const occurredAt = new Date(now).toISOString();
      const restored = restoreStockForVoid({
        sale,
        movements: current.movements,
        ingredients: current.ingredients,
        verifications: current.verifications,
        occurredAt,
      });

      const voidedSale: SaleRecord = {
        ...sale,
        status: "voided",
        voidedAt: occurredAt,
        voidedByEmail: actorEmail,
      };
      const activity = createAccountActivity(
        actorEmail,
        "sale_voided",
        sale.id,
        occurredAt,
        `Void penjualan ${sale.total.toLocaleString("id-ID")}`,
      );
      const voidJournal = journalForVoid(voidedSale, restored.restoredValue);

      dispatch({
        type: "updateSnapshot",
        updater: (prev) => {
          const voidedQty = new Map<string, number>();
          for (const item of sale.items) {
            voidedQty.set(
              item.menuId,
              (voidedQty.get(item.menuId) ?? 0) + item.qty,
            );
          }

          const nextMenus = prev.menus.map((menu) => {
            const sub = voidedQty.get(menu.id) ?? 0;
            return sub > 0
              ? { ...menu, sold: Math.max(0, menu.sold - sub) }
              : menu;
          });

          const nextMovements = [
            ...restored.newMovements.map((movement) => ({
              ...movement,
              createdByEmail: actorEmail,
            })),
            ...prev.movements,
          ];
          const syncedIngredients = syncObservedDailyUsage(
            restored.ingredients,
            nextMovements,
          );

          const nextSnap: StoreSnapshot = {
            ...prev,
            menus: nextMenus,
            ingredients: syncedIngredients,
            movements: nextMovements,
            verifications: restored.verifications,
            sales: prev.sales.map((entry) =>
              entry.id === sale.id ? voidedSale : entry,
            ),
            journals: [voidJournal, ...prev.journals],
            activityLog: [activity, ...(prev.activityLog ?? [])],
            offlineQueue: prev.offlineQueue.filter((qId) => qId !== sale.id),
          };

          return refreshAllRecipesAndMenus(nextSnap);
        },
      });

      supabaseSyncAdapter.enqueue({
        id: makeId("sync"),
        userKey: storeKey,
        kind: "void",
        occurredAt,
        payload: { saleId: sale.id },
      });

      return { ok: true, sale: voidedSale };
    },
    [storeKey, sessionRole, permissions.posVoidRecent, actorEmail],
  );

  const recordPurchase = useCallback(
    (
      input: PurchaseInput,
    ): ActionResult<{ purchase: PurchaseRecord; priceVariance: number }> => {
      if (sessionRole !== "owner" && !permissions.recordStockPurchase) {
        return {
          ok: false,
          error: "Akun ini tidak memiliki izin mencatat nota belanja stok.",
        };
      }
      const current = snapshotRef.current;

      const ing = current.ingredients.find(
        (item) => item.id === input.ingredientId,
      );
      if (!ing) {
        return { ok: false, error: "Bahan tidak ditemukan." };
      }

      const occurredAt = input.occurredAt ?? new Date().toISOString();
      const purchaseId = makeId("pur");

      let result;
      try {
        result = recordPurchaseWithReconciliation({
          ingredient: ing,
          qtyPurchase: input.qtyPurchase,
          totalCost: input.totalCost,
          paymentType: input.paymentType ?? "tunai",
          supplierName: input.supplierName ?? "Supplier Umum",
          dueDate: input.dueDate,
          occurredAt,
          purchaseId,
          verifications: current.verifications,
          note: input.note,
        });
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : "Gagal mencatat belanja stok.",
        };
      }

      const recordedPurchase: PurchaseRecord = {
        ...result.purchase,
        createdByEmail: actorEmail,
      };
      const recordedMovement: StockMovement = {
        ...result.movement,
        createdByEmail: actorEmail,
      };
      const activity = createAccountActivity(
        actorEmail,
        "purchase_recorded",
        recordedPurchase.id,
        occurredAt,
        `Belanja stok ${ing.name} · ${recordedPurchase.qtyPurchase} ${ing.purchaseUnit}`,
      );
      const journal = journalForPurchase(
        recordedPurchase,
        result.persediaanDebit,
        result.priceVariance,
      );

      dispatch({
        type: "updateSnapshot",
        updater: (prev) => {
          const nextIngredients = prev.ingredients.map((item) =>
            item.id === result.ingredient.id ? result.ingredient : item,
          );
          return refreshAllRecipesAndMenus({
            ...prev,
            ingredients: nextIngredients,
            purchases: [recordedPurchase, ...prev.purchases],
            movements: [recordedMovement, ...prev.movements],
            verifications: result.verifications,
            journals: [journal, ...prev.journals],
            activityLog: [activity, ...(prev.activityLog ?? [])],
          });
        },
      });

      return {
        ok: true,
        data: {
          purchase: recordedPurchase,
          priceVariance: result.priceVariance,
        },
      };
    },
    [sessionRole, permissions.recordStockPurchase, actorEmail],
  );

  const settlePayable = useCallback(
    (
      targetType: "purchase" | "expense",
      id: string,
      amount?: number,
      occurredAt?: string,
      paymentAccount: "1100" | "1110" = "1100",
    ): ActionResult<{ paidAmount: number }> => {
      if (sessionRole !== "owner") {
        return {
          ok: false,
          error: "Pelunasan utang hanya dapat dilakukan oleh akun Admin / Pemilik.",
        };
      }
      const current = snapshotRef.current;
      const txAt = occurredAt ?? new Date().toISOString();

      if (targetType === "purchase") {
        const pur = current.purchases.find((p) => p.id === id);
        if (!pur) return { ok: false, error: "Catatan pembelian tidak ditemukan." };
        const remaining = Math.max(0, pur.totalCost - pur.paidAmount);
        if (remaining <= 0) {
          return { ok: false, error: "Tagihan pembelian ini sudah lunas." };
        }
        const payAmount =
          amount !== undefined
            ? Math.min(remaining, Math.max(0, Math.round(amount)))
            : remaining;
        if (payAmount <= 0) {
          return { ok: false, error: "Nominal pelunasan harus lebih dari 0." };
        }

        const journal = journalForPayableSettlement(
          "purchase",
          pur.id,
          pur.supplierName,
          payAmount,
          txAt,
          paymentAccount,
        );
        const nextPaid = pur.paidAmount + payAmount;
        const nextStatus: PurchaseRecord["status"] =
          nextPaid >= pur.totalCost ? "lunas" : "belum_lunas";

        dispatch({
          type: "updateSnapshot",
          updater: (prev) => ({
            ...prev,
            purchases: prev.purchases.map((p) =>
              p.id === id
                ? { ...p, paidAmount: nextPaid, status: nextStatus }
                : p,
            ),
            journals: [journal, ...prev.journals],
          }),
        });
        return { ok: true, data: { paidAmount: payAmount } };
      }

      const exp = current.expenses.find((e) => e.id === id);
      if (!exp) return { ok: false, error: "Catatan biaya tidak ditemukan." };
      const remaining = Math.max(0, exp.amount - exp.paidAmount);
      if (remaining <= 0) {
        return { ok: false, error: "Tagihan biaya ini sudah lunas." };
      }
      const payAmount =
        amount !== undefined
          ? Math.min(remaining, Math.max(0, Math.round(amount)))
          : remaining;
      if (payAmount <= 0) {
        return { ok: false, error: "Nominal pelunasan harus lebih dari 0." };
      }

      const journal = journalForPayableSettlement(
        "expense",
        exp.id,
        exp.supplierName || exp.category,
        payAmount,
        txAt,
        paymentAccount,
      );
      const nextPaid = exp.paidAmount + payAmount;
      const nextStatus: Expense["status"] =
        nextPaid >= exp.amount ? "lunas" : "belum_lunas";

      dispatch({
        type: "updateSnapshot",
        updater: (prev) => ({
          ...prev,
          expenses: prev.expenses.map((e) =>
            e.id === id ? { ...e, paidAmount: nextPaid, status: nextStatus } : e,
          ),
          journals: [journal, ...prev.journals],
        }),
      });
      return { ok: true, data: { paidAmount: payAmount } };
    },
    [sessionRole],
  );

  const recordOpname = useCallback(
    (
      ingredientId: string,
      countedQty: number,
      actualUnitCost?: number,
      note?: string,
    ): ActionResult<{ persediaanDelta: number; counterAccount: "5110" | "6500" }> => {
      if (sessionRole !== "owner" && !permissions.recordStockOpnameAndWaste) {
        return {
          ok: false,
          error: "Akun ini tidak memiliki izin mencatat opname fisik stok.",
        };
      }
      const current = snapshotRef.current;
      const ing = current.ingredients.find((item) => item.id === ingredientId);
      if (!ing) return { ok: false, error: "Bahan tidak ditemukan." };

      const opnameId = makeId("opn");
      const occurredAt = new Date().toISOString();

      let result;
      try {
        result = recordOpnameReconciliation({
          ingredient: ing,
          countedQty,
          actualUnitCost,
          occurredAt,
          note: note ?? "",
          verifications: current.verifications,
          opnameId,
        });
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Gagal mencatat opname.",
        };
      }

      const recordedMovement: StockMovement = {
        ...result.movement,
        createdByEmail: actorEmail,
      };
      const activity = createAccountActivity(
        actorEmail,
        "stock_opname",
        opnameId,
        occurredAt,
        `Opname fisik ${ing.name} · ${countedQty} ${ing.usageUnit}`,
      );

      const journal =
        result.persediaanDelta !== 0
          ? journalForOpname(
              ing.name,
              result.persediaanDelta,
              result.counterAccount,
              occurredAt,
              opnameId,
            )
          : null;

      dispatch({
        type: "updateSnapshot",
        updater: (prev) =>
          refreshAllRecipesAndMenus({
            ...prev,
            ingredients: prev.ingredients.map((item) =>
              item.id === result.ingredient.id ? result.ingredient : item,
            ),
            movements: [recordedMovement, ...prev.movements],
            verifications: result.verifications,
            journals: journal ? [journal, ...prev.journals] : prev.journals,
            activityLog: [activity, ...(prev.activityLog ?? [])],
          }),
      });

      return {
        ok: true,
        data: {
          persediaanDelta: result.persediaanDelta,
          counterAccount: result.counterAccount,
        },
      };
    },
    [sessionRole, permissions.recordStockOpnameAndWaste, actorEmail],
  );

  const recordWaste = useCallback(
    (
      ingredientId: string,
      qtyUsage: number,
      note?: string,
    ): ActionResult<{ wasteValue: number }> => {
      if (sessionRole !== "owner" && !permissions.recordStockOpnameAndWaste) {
        return {
          ok: false,
          error: "Akun ini tidak memiliki izin mencatat bahan rusak (waste).",
        };
      }
      const current = snapshotRef.current;
      const ing = current.ingredients.find((item) => item.id === ingredientId);
      if (!ing) return { ok: false, error: "Bahan tidak ditemukan." };

      const wasteId = makeId("wst");
      const occurredAt = new Date().toISOString();

      let result;
      try {
        result = recordWasteMovement({
          ingredient: ing,
          qtyUsage,
          occurredAt,
          note: note ?? "",
          wasteId,
        });
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : "Gagal mencatat susut/waste.",
        };
      }

      const recordedMovement: StockMovement = {
        ...result.movement,
        createdByEmail: actorEmail,
      };
      const activity = createAccountActivity(
        actorEmail,
        "stock_waste",
        wasteId,
        occurredAt,
        `Catat bahan rusak ${ing.name} · ${qtyUsage} ${ing.usageUnit}`,
      );

      const journal =
        result.wasteValue > 0
          ? journalForWaste(ing.name, result.wasteValue, occurredAt, wasteId)
          : null;

      dispatch({
        type: "updateSnapshot",
        updater: (prev) =>
          refreshAllRecipesAndMenus({
            ...prev,
            ingredients: prev.ingredients.map((item) =>
              item.id === result.ingredient.id ? result.ingredient : item,
            ),
            movements: [recordedMovement, ...prev.movements],
            journals: journal ? [journal, ...prev.journals] : prev.journals,
            activityLog: [activity, ...(prev.activityLog ?? [])],
          }),
      });

      return { ok: true, data: { wasteValue: result.wasteValue } };
    },
    [sessionRole, permissions.recordStockOpnameAndWaste, actorEmail],
  );

  const addExpense = useCallback(
    (input: AddExpenseInput): ActionResult<Expense> => {
      if (sessionRole !== "owner") {
        return {
          ok: false,
          error: "Pencatatan biaya operasional memerlukan akun Admin / Pemilik.",
        };
      }
      const amount = Math.round(input.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return { ok: false, error: "Nominal biaya harus lebih dari 0." };
      }

      const paymentType = input.paymentType ?? "tunai";
      const paidAmount =
        input.paidAmount !== undefined
          ? Math.min(amount, Math.max(0, Math.round(input.paidAmount)))
          : paymentType !== "tempo"
            ? amount
            : 0;
      const status: Expense["status"] =
        paidAmount >= amount ? "lunas" : "belum_lunas";

      const expense: Expense = {
        id: makeId("exp"),
        category: input.category,
        amount,
        paymentType,
        supplierName: input.supplierName?.trim() || undefined,
        dueDate: paymentType === "tempo" ? input.dueDate : undefined,
        paidAmount,
        status,
        occurredAt: input.occurredAt ?? new Date().toISOString(),
        note: input.note.trim() || input.category,
      };
      const journal = journalForExpense(expense);

      dispatch({
        type: "updateSnapshot",
        updater: (prev) => ({
          ...prev,
          expenses: [expense, ...prev.expenses],
          journals: [journal, ...prev.journals],
        }),
      });

      return { ok: true, data: expense };
    },
    [sessionRole],
  );

  const addOwnerTransaction = useCallback(
    (input: AddOwnerTransactionInput): ActionResult<OwnerTransaction> => {
      if (sessionRole !== "owner") {
        return {
          ok: false,
          error: "Transaksi modal & prive hanya dapat dicatat oleh akun Admin / Pemilik.",
        };
      }
      const amount = Math.round(input.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return { ok: false, error: "Nominal transaksi pemilik harus lebih dari 0." };
      }

      const tx: OwnerTransaction = {
        id: makeId("otx"),
        type: input.type,
        amount,
        paymentAccount: input.paymentAccount === "1110" ? "1110" : "1100",
        occurredAt: input.occurredAt ?? new Date().toISOString(),
        note: input.note.trim(),
      };
      const journal = journalForOwnerTx(tx);

      dispatch({
        type: "updateSnapshot",
        updater: (prev) => ({
          ...prev,
          ownerTransactions: [tx, ...prev.ownerTransactions],
          journals: [journal, ...prev.journals],
        }),
      });

      return { ok: true, data: tx };
    },
    [sessionRole],
  );

  const upsertRecurringExpense = useCallback(
    (item: Omit<RecurringExpense, "id"> & { id?: string }) => {
      if (sessionRole !== "owner") return;
      const id = item.id ?? makeId("rec");
      const entry = sanitizeRecurringExpenseInput({ ...item, id }, id);
      if (!entry) return;
      dispatch({
        type: "updateSnapshot",
        updater: (prev) => {
          const exists = prev.recurringExpenses.some((r) => r.id === entry.id);
          return {
            ...prev,
            recurringExpenses: exists
              ? prev.recurringExpenses.map((r) => (r.id === entry.id ? entry : r))
              : [...prev.recurringExpenses, entry],
          };
        },
      });
    },
    [sessionRole],
  );

  const deleteRecurringExpense = useCallback(
    (id: string) => {
      if (sessionRole !== "owner") return;
      dispatch({
        type: "updateSnapshot",
        updater: (prev) => ({
          ...prev,
          recurringExpenses: prev.recurringExpenses.filter((r) => r.id !== id),
        }),
      });
    },
    [sessionRole],
  );

  const saveModifierGroup = useCallback((group: ModifierGroup) => {
    if (sessionRole !== "owner" || !validGroup(group)) return;
    dispatch({ type: "updateSnapshot", updater: prev => {
      const groups = prev.modifierGroups ?? [];
      return { ...prev, modifierGroups: groups.some(g => g.id === group.id)
        ? groups.map(g => g.id === group.id ? group : g) : [...groups, group] };
    }});
  }, [sessionRole]);

  const addMenu = useCallback(
    (menu: MenuItem, recipe?: Recipe, changes: Assignments = {}) => {
      if (sessionRole !== "owner") return;
      dispatch({
        type: "updateSnapshot",
        updater: (prev) => {
          const safeMenu = {
            ...menu,
            imageData: sanitizeMenuPatch({ imageData: menu.imageData }).imageData,
          };
          const syncedRecipe = recipe
            ? syncRecipeLinesWithIngredients(recipe, prev.ingredients)
            : undefined;
          const nextMenu = syncedRecipe
            ? withCalculatedMenuHpp(
                safeMenu,
                syncedRecipe,
                prev.ingredients,
                prev.settings.minMargin,
              )
            : safeMenu;
          return {
            ...prev,
            menus: [nextMenu, ...prev.menus],
            modifierGroups: assignGroups(prev.modifierGroups ?? [], menu.id, changes),
            recipes: syncedRecipe
              ? { ...prev.recipes, [nextMenu.id]: syncedRecipe }
              : prev.recipes,
          };
        },
      });
    },
    [sessionRole],
  );

  const addCustomAccount = useCallback(
    (input: AddCustomAccountInput): ActionResult<CustomAccount> => {
      if (sessionRole !== "owner") {
        return { ok: false, error: "Hanya pemilik yang dapat menambah akun." };
      }
      const current = snapshotRef.current;
      const cleanName = input.name.trim().replace(/\s+/g, " ");
      if (!cleanName) return { ok: false, error: "Nama akun wajib diisi." };
      if (cleanName.length > 60) {
        return { ok: false, error: "Nama akun maksimal 60 karakter." };
      }
      if ((current.customAccounts ?? []).some(
        (account) =>
          account.parentCode === input.parentCode &&
          account.name.toLocaleLowerCase("id-ID") === cleanName.toLocaleLowerCase("id-ID"),
      )) {
        return { ok: false, error: "Nama akun itu sudah ada di kelompok tersebut." };
      }

      const existingCodes = new Set((current.customAccounts ?? []).map((account) => account.code));
      let sequence = 1;
      let code = `${input.parentCode}-${String(sequence).padStart(2, "0")}`;
      while (existingCodes.has(code)) {
        sequence += 1;
        code = `${input.parentCode}-${String(sequence).padStart(2, "0")}`;
      }
      const account = sanitizeCustomAccountRecord({
        id: makeId("akun"),
        code,
        name: cleanName,
        parentCode: input.parentCode,
        createdAt: new Date().toISOString(),
      });
      if (!account) return { ok: false, error: "Data akun tidak valid." };

      dispatch({
        type: "updateSnapshot",
        updater: (prev) => ({
          ...prev,
          customAccounts: [...(prev.customAccounts ?? []), account],
        }),
      });
      return { ok: true, data: account };
    },
    [sessionRole],
  );

  const updateMenu = useCallback(
    (id: string, patch: Partial<MenuItem>, changes: Assignments = {}) => {
      if (sessionRole !== "owner") return;
      const safePatch = sanitizeMenuPatch(patch);
    dispatch({
      type: "updateSnapshot",
      updater: (prev) => ({
        ...prev,
        modifierGroups: assignGroups(prev.modifierGroups ?? [], id, changes),
        menus: prev.menus.map((menu) => {
          if (menu.id !== id) return menu;
          const merged = { ...menu, ...safePatch };
          return {
            ...merged,
            status: menuStatusFor(merged, merged.hpp, prev.settings.minMargin),
          };
        }),
      }),
    });
  }, [sessionRole]);

  const toggleMenuStatus = useCallback(
    (id: string) => {
      if (sessionRole !== "owner") return;
      dispatch({
      type: "updateSnapshot",
      updater: (prev) => ({
        ...prev,
        menus: prev.menus.map((menu) => {
          if (menu.id !== id) return menu;
          if (menu.status === "Nonaktif") {
            const activeStatus: MenuItem["status"] =
              marginPercent(menu.price, menu.hpp) < prev.settings.minMargin
                ? "Margin rendah"
                : "Aktif";
            return { ...menu, status: activeStatus };
          }
          return { ...menu, status: "Nonaktif" };
        }),
      }),
    });
  }, [sessionRole]);

  const deleteMenu = useCallback(
    (id: string) => {
      if (sessionRole !== "owner") return;
      dispatch({
      type: "updateSnapshot",
      updater: (prev) => {
        const recipes = { ...prev.recipes };
        delete recipes[id];
        return {
          ...prev,
          menus: prev.menus.filter((menu) => menu.id !== id),
          recipes,
        };
      },
    });
  }, [sessionRole]);

  const duplicateMenu = useCallback(
    (id: string) => {
      if (sessionRole !== "owner") return;
      dispatch({
      type: "updateSnapshot",
      updater: (prev) => {
        const source = prev.menus.find((menu) => menu.id === id);
        if (!source) return prev;
        const newId = makeId("menu");
        const copy: MenuItem = {
          ...source,
          id: newId,
          name: `${source.name} (varian)`,
          sold: 0,
          status: source.status === "Nonaktif" ? "Nonaktif" : "Aktif",
        };
        const sourceRecipe = prev.recipes[source.id];
        const nextRecipe = sourceRecipe
          ? {
              ...sourceRecipe,
              menuId: newId,
              lines: sourceRecipe.lines.map((line) => ({ ...line })),
            }
          : undefined;
        return {
          ...prev,
          menus: [copy, ...prev.menus],
          recipes: nextRecipe
            ? { ...prev.recipes, [newId]: nextRecipe }
            : prev.recipes,
        };
      },
    });
  }, [sessionRole]);

  const updateRecipe = useCallback(
    (menuId: string, patch: Partial<Recipe>) => {
      if (sessionRole !== "owner") return;
      const safePatch = sanitizeRecipePatch(patch);
    dispatch({
      type: "updateSnapshot",
      updater: (prev) => {
        const existing = prev.recipes[menuId] ?? {
          menuId,
          yieldPct: 100,
          wastePct: prev.settings.wastePct,
          lines: [],
        };
        const merged = syncRecipeLinesWithIngredients(
          { ...existing, ...safePatch, menuId },
          prev.ingredients,
        );
        const recipes = { ...prev.recipes, [menuId]: merged };
        const menus = prev.menus.map((menu) =>
          menu.id === menuId
            ? withCalculatedMenuHpp(
                menu,
                merged,
                prev.ingredients,
                prev.settings.minMargin,
              )
            : menu,
        );
        return { ...prev, recipes, menus };
      },
    });
  }, [sessionRole]);

  const addIngredient = useCallback(
    (input: AddIngredientInput): Ingredient => {
      const conversionFactor = Math.max(0.0001, input.conversionFactor);
      const purchasePrice = Math.max(0, Math.round(input.purchasePrice));
      const currentStock = Math.max(0, input.currentStock ?? 0);
      const unitCost = roundCost(purchasePrice / conversionFactor);
      const avgUnitCost = currentStock > 0 ? unitCost : 0;
      const inventoryValue = Math.round(currentStock * avgUnitCost);

      const ingredient: Ingredient = {
        id: makeId("ing"),
        name: input.name.trim(),
        purchaseUnit: input.purchaseUnit.trim() || "unit",
        usageUnit: input.usageUnit.trim() || "unit",
        conversionFactor,
        purchasePrice,
        currentStock,
        minStock: Math.max(0, input.minStock ?? 0),
        dailyUsage: Math.max(0, input.dailyUsage ?? 0),
        leadTimeDays: Math.max(0, input.leadTimeDays ?? 1),
        safetyStock: Math.max(0, input.safetyStock ?? 0),
        avgUnitCost,
        lastValidAvgCost: unitCost,
        inventoryValue,
        needsVerification: false,
        emoji: input.emoji ?? "",
        tint: input.tint ?? "#fff1e2",
      };

      if (sessionRole !== "owner") {
        return ingredient;
      }

    const nowIso = new Date().toISOString();
    dispatch({
      type: "updateSnapshot",
      updater: (prev) => {
        let nextOwnerTxs = prev.ownerTransactions;
        let nextMovements = prev.movements;
        let nextJournals = prev.journals;

        // Keep GL 1300 in 1:1 parity with inventoryValue if initial stock > 0 is added.
        if (currentStock > 0 && inventoryValue > 0) {
          const otx: OwnerTransaction = {
            id: makeId("otx"),
            type: "setor_modal",
            amount: inventoryValue,
            occurredAt: nowIso,
            note: `Stok awal bahan ${ingredient.name}`,
          };
          const mov: StockMovement = {
            id: makeId("mov"),
            ingredientId: ingredient.id,
            type: "masuk",
            qty: currentStock,
            unitCost,
            totalValue: inventoryValue,
            balanceAfter: currentStock,
            avgCostAfter: avgUnitCost,
            referenceType: "seed",
            referenceId: otx.id,
            occurredAt: nowIso,
            note: `Stok awal bahan ${ingredient.name}`,
          };
          const jrn: JournalEntry = {
            id: `jrn-${otx.id}`,
            occurredAt: nowIso,
            sourceType: "opening",
            sourceId: otx.id,
            summary: `Setoran stok awal ${ingredient.name}`,
            lines: [
              {
                accountCode: "1300",
                accountName: "Persediaan Bahan Baku",
                debit: inventoryValue,
                credit: 0,
              },
              {
                accountCode: "3100",
                accountName: "Modal Pemilik",
                debit: 0,
                credit: inventoryValue,
              },
            ],
          };
          nextOwnerTxs = [otx, ...prev.ownerTransactions];
          nextMovements = [mov, ...prev.movements];
          nextJournals = [jrn, ...prev.journals];
        }

        return {
          ...prev,
          ingredients: [...prev.ingredients, ingredient],
          ownerTransactions: nextOwnerTxs,
          movements: nextMovements,
          journals: nextJournals,
        };
      },
    });

    return ingredient;
  }, [sessionRole]);

  const deleteIngredient = useCallback(
    (id: string): ActionResult<{ id: string; name: string }> => {
      if (sessionRole !== "owner") {
        return {
          ok: false,
          error: "Hanya Pemilik yang dapat menghapus bahan baku.",
        };
      }
      const current = snapshotRef.current;
      const target = current.ingredients.find((ing) => ing.id === id);
      if (!target) {
        return { ok: false, error: "Bahan tidak ditemukan." };
      }

      const usedByMenus = current.menus
        .filter((menu) =>
          (current.recipes[menu.id]?.lines ?? []).some(
            (line) => line.ingredientId === id,
          ),
        )
        .map((menu) => menu.name);
      if (usedByMenus.length > 0) {
        const preview = usedByMenus.slice(0, 2).join(", ");
        const extra = usedByMenus.length > 2 ? ", dll." : "";
        return {
          ok: false,
          error: `Bahan "${target.name}" masih dipakai di resep ${preview}${extra}. Hapus dari resep dulu sebelum menghapus bahan.`,
        };
      }

      if (target.currentStock !== 0 || target.inventoryValue !== 0) {
        return {
          ok: false,
          error: `Stok "${target.name}" masih ${target.currentStock.toLocaleString("id-ID")} ${target.usageUnit}. Nolkan stok lewat Opname atau catat bahan rusak dulu agar pembukuan tetap seimbang.`,
        };
      }

      dispatch({
        type: "updateSnapshot",
        updater: (prev) => ({
          ...prev,
          ingredients: prev.ingredients.filter((ing) => ing.id !== id),
        }),
      });
      return { ok: true, data: { id: target.id, name: target.name } };
    },
    [sessionRole],
  );

  const updateStockPrice = useCallback(
    (id: string, price: number) => {
      if (sessionRole !== "owner") return;
      const cleanPrice = Math.max(0, Math.round(price));
    dispatch({
      type: "updateSnapshot",
      updater: (prev) => {
        const nextIngredients = prev.ingredients.map((ing) => {
          if (ing.id !== id) return ing;
          const refUnitCost =
            ing.conversionFactor > 0
              ? roundCost(cleanPrice / ing.conversionFactor)
              : ing.lastValidAvgCost;
          // Preserve positive-stock Moving Weighted Average; only update fallback cost when stock <= 0.
          const nextLastValid =
            ing.currentStock <= 0 ? refUnitCost : ing.lastValidAvgCost;
          return {
            ...ing,
            purchasePrice: cleanPrice,
            lastValidAvgCost: nextLastValid,
          };
        });
        return refreshAllRecipesAndMenus({
          ...prev,
          ingredients: nextIngredients,
        });
      },
    });
  }, [sessionRole]);

  const updateSettings = useCallback(
    (patch: Partial<BusinessSettings>) => {
      if (sessionRole !== "owner") return;
      const safePatch = sanitizeSettingsPatch(patch);
      dispatch({
        type: "updateSnapshot",
        updater: (prev) =>
          refreshAllRecipesAndMenus({
            ...prev,
            settings: { ...prev.settings, ...safePatch, role: sessionRole },
          }),
      });
    },
    [sessionRole],
  );

  const updateBusinessContext = useCallback(
    (story: string, overrides?: Partial<BusinessContext>) => {
      if (sessionRole !== "owner") return;
      const nextContext = buildBusinessContext(story, overrides);
      dispatch({
        type: "updateSnapshot",
        updater: (prev) => ({
          ...prev,
          businessContext: nextContext,
        }),
      });
    },
    [sessionRole],
  );

  const syncQueue = useCallback(() => {
    const current = snapshotRef.current;
    void (async () => {
      const result = await supabaseSyncAdapter.sync(storeKey, current);
      if (!result.synced) {
        dispatch({
          type: "syncFailed",
          issue: result.reason?.includes("(409)") ? "conflict" : "unavailable",
        });
        return;
      }
      const syncedAt = new Date().toISOString();
      const persisted = { ...current, offlineQueue: [], lastSyncedAt: syncedAt };
      void localStorageRepository.save(storeKey, persisted);
      dispatch({
        type: "syncSucceeded",
        expectedSnapshot: current,
        syncedAt,
      });
    })();
  }, [storeKey]);

  const resetDemo = useCallback(() => {
    if (sessionRole !== "owner") return;
    const fresh = createInitialSnapshot(identity, demo);
    dispatch({
      type: "replaceSnapshot",
      snapshot: {
        ...fresh,
        settings: {
          ...fresh.settings,
          name: snapshotRef.current.settings.name,
          owner: snapshotRef.current.settings.owner,
        },
      },
    });
  }, [identity, demo, sessionRole]);

  const importSnapshot = useCallback(
    (raw: unknown): ActionResult<StoreSnapshot> => {
      if (sessionRole !== "owner") {
        return {
          ok: false,
          error: "Impor data toko hanya dapat dilakukan oleh akun Admin / Pemilik.",
        };
      }
      const migrated = migrateToStoreSnapshot(raw, demo);
      if (!migrated) {
        return {
          ok: false,
          error: "Format JSON backup Racik tidak valid atau rusak.",
        };
      }
      const refreshed = refreshAllRecipesAndMenus(migrated);
      dispatch({ type: "replaceSnapshot", snapshot: refreshed });
      return { ok: true, data: refreshed };
    },
    [demo, sessionRole],
  );

  const recalculateAllHpp = useCallback(() => {
    if (sessionRole !== "owner") return;
    dispatch({
      type: "updateSnapshot",
      updater: refreshAllRecipesAndMenus,
    });
  }, [sessionRole]);

  const effectiveSettings = useMemo(
    () => ({
      ...state.snapshot.settings,
      role: sessionRole,
    }),
    [state.snapshot.settings, sessionRole],
  );

  const value = useMemo<DataContextValue>(
    () => ({
      storeKey,
      snapshot: state.snapshot,
      menus: state.snapshot.menus,
      ingredients: state.snapshot.ingredients,
      recipes: state.snapshot.recipes,
      sales: state.snapshot.sales,
      purchases: state.snapshot.purchases,
      expenses: state.snapshot.expenses,
      recurringExpenses: state.snapshot.recurringExpenses,
      ownerTransactions: state.snapshot.ownerTransactions,
      stockMovements: state.snapshot.movements,
      journals: state.snapshot.journals,
      customAccounts: state.snapshot.customAccounts ?? [],
      verifications: state.snapshot.verifications,
      storeSessions: state.snapshot.storeSessions ?? [],
      activeStoreSession: getActiveStoreSession(state.snapshot.storeSessions),
      settings: effectiveSettings,
      businessContext: state.snapshot.businessContext ?? null,
      role: sessionRole,
      permissions,
      forecast14,
      offlineQueue: state.snapshot.offlineQueue,
      lastSyncedAt: state.snapshot.lastSyncedAt,
      syncIssue: state.syncIssue,
      hydrated: state.hydrated,
      demo,
      openStore,
      closeStore,
      recordSale,
      voidSale,
      recordPurchase,
      settlePayable,
      recordOpname,
      recordWaste,
      addExpense,
      addOwnerTransaction,
      upsertRecurringExpense,
      deleteRecurringExpense,
      saveModifierGroup,
      addMenu,
      addCustomAccount,
      updateMenu,
      toggleMenuStatus,
      deleteMenu,
      duplicateMenu,
      updateRecipe,
      addIngredient,
      deleteIngredient,
      updateStockPrice,
      updateSettings,
      updateBusinessContext,
      syncQueue,
      resetDemo,
      importSnapshot,
      recalculateAllHpp,
    }),
    [
      storeKey,
      state.snapshot,
      effectiveSettings,
      sessionRole,
      permissions,
      forecast14,
      state.hydrated,
      state.syncIssue,
      demo,
      openStore,
      closeStore,
      recordSale,
      voidSale,
      recordPurchase,
      settlePayable,
      recordOpname,
      recordWaste,
      addExpense,
      addOwnerTransaction,
      upsertRecurringExpense,
      deleteRecurringExpense,
      saveModifierGroup,
      addMenu,
      addCustomAccount,
      updateMenu,
      toggleMenuStatus,
      deleteMenu,
      duplicateMenu,
      updateRecipe,
      addIngredient,
      deleteIngredient,
      updateStockPrice,
      updateSettings,
      updateBusinessContext,
      syncQueue,
      resetDemo,
      importSnapshot,
      recalculateAllHpp,
    ],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error("useData harus dipakai di dalam DataProvider");
  }
  return context;
}

export type { RecipeLine };
