"use client";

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
import {
  initialExpenses,
  initialMenus,
  initialSettings,
  initialStock,
  recentSales,
  recipes as initialRecipes,
  type BusinessSettings,
  type Expense,
  type MenuItem,
  type Recipe,
  type RecipeLine,
  type SaleRecord,
  type StockItem,
  type StockMovement,
} from "@/lib/data";
import {
  calculateMenuHpp,
  marginPercent,
  unitCostOf,
} from "@/lib/calc";
import type { WorkspaceSeed } from "@/lib/onboarding";
import { onboardingSeedKey, workspaceStorageKey } from "@/lib/workspace";

type UserIdentity = {
  name: string;
  business: string;
  email: string;
  plan?: string;
};

export type SaleInput = {
  items: Array<{ menuId: string; qty: number; note?: string }>;
  channel: string;
  payment: string;
  discount?: number;
  idempotencyKey?: string;
  occurredAt?: string;
};

export type SaleResult =
  | { ok: true; sale: SaleRecord }
  | { ok: false; error: string };

type DataState = {
  menus: MenuItem[];
  stock: StockItem[];
  recipes: Record<string, Recipe>;
  sales: SaleRecord[];
  expenses: Expense[];
  movements: StockMovement[];
  settings: BusinessSettings;
  offlineQueue: string[];
  lastSyncedAt: string | null;
  hydrated: boolean;
};

type Action =
  | { type: "hydrate"; state: DataState }
  | { type: "addMenu"; menu: MenuItem; recipe?: Recipe }
  | { type: "updateMenu"; id: string; patch: Partial<MenuItem> }
  | { type: "deleteMenu"; id: string }
  | { type: "duplicateMenu"; id: string }
  | { type: "updateRecipe"; menuId: string; patch: Partial<Recipe> }
  | { type: "updateStockPrice"; id: string; price: number }
  | { type: "recordPurchase"; id: string; qty: number; price?: number }
  | { type: "recordOpname"; id: string; counted: number }
  | {
      type: "recordSale";
      sale: SaleRecord;
      input: SaleInput;
      offline: boolean;
    }
  | { type: "voidSale"; id: string }
  | { type: "syncQueue" }
  | { type: "updateSettings"; patch: Partial<BusinessSettings> }
  | { type: "resetDemo" };

const demoState: DataState = {
  menus: initialMenus,
  stock: initialStock,
  recipes: initialRecipes,
  sales: recentSales,
  expenses: initialExpenses,
  movements: [],
  settings: initialSettings,
  offlineQueue: [],
  lastSyncedAt: null,
  hydrated: false,
};

const blankSettings: BusinessSettings = {
  ...initialSettings,
  name: "Usaha Saya",
  owner: "",
  category: "Usaha makanan",
  city: "—",
  scale: "—",
  employees: 0,
};

function createBaseState(
  user: { name: string; business: string },
  demo: boolean,
): DataState {
  if (demo) {
    return {
      ...demoState,
      settings: {
        ...demoState.settings,
        name: user.business || demoState.settings.name,
        owner: user.name || demoState.settings.owner,
      },
    };
  }

  return {
    menus: [],
    stock: [],
    recipes: {},
    sales: [],
    expenses: [],
    movements: [],
    settings: {
      ...blankSettings,
      name: user.business || blankSettings.name,
      owner: user.name,
    },
    offlineQueue: [],
    lastSyncedAt: null,
    hydrated: false,
  };
}

function withSeed(base: DataState, seed: WorkspaceSeed): DataState {
  return {
    ...base,
    menus: seed.menus,
    stock: seed.stock,
    recipes: seed.recipes,
    settings: { ...base.settings, ...seed.settings },
    hydrated: true,
  };
}

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function menuStatusFor(
  menu: MenuItem,
  hpp: number,
  minMargin: number,
): MenuItem["status"] {
  if (menu.status === "Nonaktif") return "Nonaktif";
  return marginPercent(menu.price, hpp) < minMargin
    ? "Margin rendah"
    : "Aktif";
}

function withRecipeHpp(
  menu: MenuItem,
  recipe: Recipe | undefined,
  minMargin: number,
): MenuItem {
  const result = calculateMenuHpp(recipe);
  if (!result.valid) return menu;
  return {
    ...menu,
    hpp: result.hpp,
    hppRaw: result.hppRaw,
    hppCalculatedAt: new Date().toISOString(),
    status: menuStatusFor(menu, result.hpp, minMargin),
  };
}

function recalcMenus(
  menus: MenuItem[],
  recipes: Record<string, Recipe>,
  minMargin: number,
) {
  return menus.map((menu) => withRecipeHpp(menu, recipes[menu.id], minMargin));
}

function recalcRecipesForIngredient(
  recipes: Record<string, Recipe>,
  item: StockItem,
) {
  const nextUnitCost = unitCostOf(item);
  const next: Record<string, Recipe> = {};
  for (const [menuId, recipe] of Object.entries(recipes)) {
    const lines = recipe.lines.map((line) =>
      line.ingredientId === item.id
        ? { ...line, unitCost: nextUnitCost, cost: line.qty * nextUnitCost }
        : line,
    );
    next[menuId] = { ...recipe, lines };
  }
  return next;
}

function stockForSale(
  input: SaleInput,
  menus: MenuItem[],
  stock: StockItem[],
  recipes: Record<string, Recipe>,
): string | null {
  for (const cartItem of input.items) {
    const menu = menus.find((entry) => entry.id === cartItem.menuId);
    if (!menu) return "Ada menu yang tidak ditemukan.";
    if (menu.status === "Nonaktif") {
      return `${menu.name} sedang nonaktif dan tidak bisa dijual.`;
    }
    const recipe = recipes[menu.id];
    if (!recipe || recipe.lines.length === 0) continue;
    if (recipe.yieldPct <= 0) {
      return `Yield resep ${menu.name} 0%. Perbaiki resep dulu.`;
    }
    for (const line of recipe.lines) {
      const item = stock.find((entry) => entry.id === line.ingredientId);
      if (!item) continue;
      const required = line.qty * cartItem.qty;
      if (required > item.stock) {
        return `Stok ${item.name} tidak cukup untuk ${menu.name}. Butuh ${Math.ceil(
          required,
        ).toLocaleString("id-ID")} ${item.usageUnit}, sisa ${item.stock.toLocaleString(
          "id-ID",
        )} ${item.usageUnit}.`;
      }
    }
  }
  return null;
}

function reducer(state: DataState, action: Action): DataState {
  switch (action.type) {
    case "hydrate":
      return action.state;

    case "addMenu": {
      const menu = action.recipe
        ? withRecipeHpp(action.menu, action.recipe, state.settings.minMargin)
        : action.menu;
      return {
        ...state,
        menus: [menu, ...state.menus],
        recipes: action.recipe
          ? { ...state.recipes, [menu.id]: action.recipe }
          : state.recipes,
      };
    }

    case "updateMenu": {
      const menus = state.menus.map((menu) =>
        menu.id === action.id ? { ...menu, ...action.patch } : menu,
      );
      return {
        ...state,
        menus: menus.map((menu) =>
          menu.id === action.id
            ? {
                ...menu,
                status: menuStatusFor(
                  menu,
                  menu.hpp,
                  state.settings.minMargin,
                ),
              }
            : menu,
        ),
      };
    }

    case "deleteMenu": {
      const recipes = { ...state.recipes };
      delete recipes[action.id];
      return {
        ...state,
        menus: state.menus.filter((menu) => menu.id !== action.id),
        recipes,
      };
    }

    case "duplicateMenu": {
      const source = state.menus.find((menu) => menu.id === action.id);
      if (!source) return state;
      const id = makeId("menu");
      const copy: MenuItem = {
        ...source,
        id,
        name: `${source.name} (varian)`,
        sold: 0,
        status: source.status === "Nonaktif" ? "Nonaktif" : "Aktif",
      };
      const recipe = state.recipes[source.id];
      const nextRecipe = recipe
        ? {
            ...recipe,
            menuId: id,
            lines: recipe.lines.map((line) => ({ ...line })),
          }
        : undefined;
      return {
        ...state,
        menus: [copy, ...state.menus],
        recipes: nextRecipe
          ? { ...state.recipes, [id]: nextRecipe }
          : state.recipes,
      };
    }

    case "updateRecipe": {
      const existing = state.recipes[action.menuId];
      const recipe: Recipe = existing ?? {
        menuId: action.menuId,
        yieldPct: 100,
        wastePct: state.settings.wastePct,
        lines: [],
      };
      const nextRecipe = { ...recipe, ...action.patch };
      const recipes = { ...state.recipes, [action.menuId]: nextRecipe };
      const menus = state.menus.map((menu) =>
        menu.id === action.menuId
          ? withRecipeHpp(menu, nextRecipe, state.settings.minMargin)
          : menu,
      );
      return { ...state, recipes, menus };
    }

    case "updateStockPrice": {
      const stock = state.stock.map((item) =>
        item.id === action.id ? { ...item, price: action.price } : item,
      );
      const item = stock.find((entry) => entry.id === action.id);
      if (!item) return state;
      const recipes = recalcRecipesForIngredient(state.recipes, item);
      return {
        ...state,
        stock,
        recipes,
        menus: recalcMenus(state.menus, recipes, state.settings.minMargin),
      };
    }

    case "recordPurchase": {
      const item = state.stock.find((entry) => entry.id === action.id);
      if (!item || action.qty <= 0) return state;
      const price = action.price ?? item.price;
      const added = action.qty * item.conversion;
      const stock = state.stock.map((entry) =>
        entry.id === action.id
          ? { ...entry, stock: entry.stock + added, price }
          : entry,
      );
      const nextItem = stock.find((entry) => entry.id === action.id);
      if (!nextItem) return state;
      const recipes =
        price !== item.price
          ? recalcRecipesForIngredient(state.recipes, nextItem)
          : state.recipes;
      const movement: StockMovement = {
        id: makeId("mov"),
        ingredientId: item.id,
        type: "masuk",
        qty: added,
        unitCost: unitCostOf(nextItem),
        occurredAt: new Date().toISOString(),
        note: `Pembelian ${action.qty} ${item.purchaseUnit}`,
      };
      return {
        ...state,
        stock,
        recipes,
        movements: [movement, ...state.movements],
        menus: recalcMenus(state.menus, recipes, state.settings.minMargin),
      };
    }

    case "recordOpname": {
      const item = state.stock.find((entry) => entry.id === action.id);
      if (!item) return state;
      const diff = action.counted - item.stock;
      if (diff === 0) return state;
      const stock = state.stock.map((entry) =>
        entry.id === action.id ? { ...entry, stock: action.counted } : entry,
      );
      const movement: StockMovement = {
        id: makeId("mov"),
        ingredientId: item.id,
        type: "opname",
        qty: diff,
        unitCost: unitCostOf(item),
        occurredAt: new Date().toISOString(),
        note:
          diff < 0
            ? `Selisih opname: susut ${Math.abs(diff).toLocaleString("id-ID")} ${item.usageUnit}`
            : `Selisih opname: lebih ${diff.toLocaleString("id-ID")} ${item.usageUnit}`,
      };
      return {
        ...state,
        stock,
        movements: [movement, ...state.movements],
      };
    }

    case "recordSale": {
      const { sale, input, offline } = action;
      const menus = state.menus.map((menu) => {
        const sold = input.items
          .filter((item) => item.menuId === menu.id)
          .reduce((total, item) => total + item.qty, 0);
        return sold > 0 ? { ...menu, sold: menu.sold + sold } : menu;
      });

      let stock = state.stock;
      const movements: StockMovement[] = [];
      for (const cartItem of input.items) {
        const recipe = state.recipes[cartItem.menuId];
        if (!recipe) continue;
        for (const line of recipe.lines) {
          const item = stock.find((entry) => entry.id === line.ingredientId);
          if (!item) continue;
          const used = line.qty * cartItem.qty;
          stock = stock.map((entry) =>
            entry.id === item.id
              ? { ...entry, stock: Math.max(0, entry.stock - used) }
              : entry,
          );
          movements.push({
            id: makeId("mov"),
            ingredientId: item.id,
            type: "pakai",
            qty: -used,
            unitCost: unitCostOf(item),
            occurredAt: sale.occurredAt,
            note: `Terjual ${cartItem.qty} × ${
              state.menus.find((menu) => menu.id === cartItem.menuId)?.name ??
              "menu"
            }`,
          });
        }
      }

      return {
        ...state,
        menus,
        stock,
        sales: [sale, ...state.sales],
        movements: [...movements, ...state.movements],
        offlineQueue: offline
          ? [...state.offlineQueue, sale.id]
          : state.offlineQueue,
      };
    }

    case "voidSale": {
      const sale = state.sales.find((entry) => entry.id === action.id);
      if (!sale || sale.voidedAt) return state;

      const menus = state.menus.map((menu) => {
        const sold = sale.items
          .filter((item) => item.menuId === menu.id)
          .reduce((total, item) => total + item.qty, 0);
        return sold > 0
          ? { ...menu, sold: Math.max(0, menu.sold - sold) }
          : menu;
      });

      let stock = state.stock;
      const movements: StockMovement[] = [];
      for (const item of sale.items) {
        if (!item.menuId) continue;
        const recipe = state.recipes[item.menuId];
        if (!recipe) continue;
        for (const line of recipe.lines) {
          const stockItem = stock.find(
            (entry) => entry.id === line.ingredientId,
          );
          if (!stockItem) continue;
          const returned = line.qty * item.qty;
          stock = stock.map((entry) =>
            entry.id === stockItem.id
              ? { ...entry, stock: entry.stock + returned }
              : entry,
          );
          movements.push({
            id: makeId("mov"),
            ingredientId: stockItem.id,
            type: "masuk",
            qty: returned,
            unitCost: unitCostOf(stockItem),
            occurredAt: new Date().toISOString(),
            note: `Void transaksi ${sale.id}`,
          });
        }
      }

      return {
        ...state,
        menus,
        stock,
        movements: [...movements, ...state.movements],
        sales: state.sales.map((entry) =>
          entry.id === sale.id
            ? { ...entry, voidedAt: new Date().toISOString() }
            : entry,
        ),
        offlineQueue: state.offlineQueue.filter((id) => id !== sale.id),
      };
    }

    case "syncQueue":
      return {
        ...state,
        offlineQueue: [],
        lastSyncedAt: new Date().toISOString(),
      };

    case "updateSettings": {
      const settings = { ...state.settings, ...action.patch };
      return {
        ...state,
        settings,
        menus: recalcMenus(state.menus, state.recipes, settings.minMargin),
      };
    }

    default:
      return state;
  }
}

type DataContextValue = {
  menus: MenuItem[];
  stock: StockItem[];
  recipes: Record<string, Recipe>;
  sales: SaleRecord[];
  expenses: Expense[];
  movements: StockMovement[];
  settings: BusinessSettings;
  offlineQueue: string[];
  lastSyncedAt: string | null;
  addMenu: (menu: MenuItem, recipe?: Recipe) => void;
  updateMenu: (id: string, patch: Partial<MenuItem>) => void;
  deleteMenu: (id: string) => void;
  duplicateMenu: (id: string) => void;
  updateRecipe: (menuId: string, patch: Partial<Recipe>) => void;
  updateStockPrice: (id: string, price: number) => void;
  recordPurchase: (id: string, qty: number, price?: number) => void;
  recordOpname: (id: string, counted: number) => void;
  recordSale: (input: SaleInput, options?: { offline?: boolean }) => SaleResult;
  voidSale: (id: string) => SaleResult;
  syncQueue: () => void;
  updateSettings: (patch: Partial<BusinessSettings>) => void;
  resetDemo: () => void;
  hydrated: boolean;
  demo: boolean;
};

const DataContext = createContext<DataContextValue | null>(null);

function loadState(key: string): DataState | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DataState;
    if (!parsed?.menus || !parsed?.stock || !parsed?.settings) return null;
    return {
      ...parsed,
      recipes: parsed.recipes ?? {},
      expenses: parsed.expenses ?? [],
      movements: parsed.movements ?? [],
      sales: parsed.sales ?? [],
      offlineQueue: parsed.offlineQueue ?? [],
      hydrated: true,
    };
  } catch {
    return null;
  }
}

function loadSeed(email: string): WorkspaceSeed | null {
  try {
    const raw = window.localStorage.getItem(onboardingSeedKey(email));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkspaceSeed;
    if (!parsed?.menus || !parsed?.stock || !parsed?.recipes) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function DataProvider({
  user,
  children,
}: {
  user: UserIdentity;
  children: ReactNode;
}) {
  const demo = user.plan === "Demo";
  const email = user.email;
  const identity = useMemo(
    () => ({ name: user.name, business: user.business }),
    [user.name, user.business],
  );
  const base = useMemo(() => createBaseState(identity, demo), [identity, demo]);
  const [state, dispatch] = useReducer(reducer, base);
  const stateRef = useRef(state);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const stored = loadState(workspaceStorageKey(email));
    if (stored) {
      dispatch({ type: "hydrate", state: stored });
      return;
    }

    const seed = demo ? null : loadSeed(email);
    dispatch({
      type: "hydrate",
      state: seed ? withSeed(base, seed) : { ...base, hydrated: true },
    });
  }, [base, demo, email]);

  useEffect(() => {
    if (!state.hydrated) return;
    try {
      window.localStorage.setItem(
        workspaceStorageKey(email),
        JSON.stringify(state),
      );
    } catch {
      // Penyimpanan penuh atau diblokir: aplikasi tetap berjalan di memori.
    }
  }, [state, email]);

  const addMenu = useCallback((menu: MenuItem, recipe?: Recipe) => {
    dispatch({ type: "addMenu", menu, recipe });
  }, []);

  const updateMenu = useCallback((id: string, patch: Partial<MenuItem>) => {
    dispatch({ type: "updateMenu", id, patch });
  }, []);

  const deleteMenu = useCallback((id: string) => {
    dispatch({ type: "deleteMenu", id });
  }, []);

  const duplicateMenu = useCallback((id: string) => {
    dispatch({ type: "duplicateMenu", id });
  }, []);

  const updateRecipe = useCallback(
    (menuId: string, patch: Partial<Recipe>) => {
      dispatch({ type: "updateRecipe", menuId, patch });
    },
    [],
  );

  const updateStockPrice = useCallback((id: string, price: number) => {
    dispatch({ type: "updateStockPrice", id, price });
  }, []);

  const recordPurchase = useCallback(
    (id: string, qty: number, price?: number) => {
      dispatch({ type: "recordPurchase", id, qty, price });
    },
    [],
  );

  const recordOpname = useCallback((id: string, counted: number) => {
    dispatch({ type: "recordOpname", id, counted });
  }, []);

  const recordSale = useCallback(
    (input: SaleInput, options?: { offline?: boolean }): SaleResult => {
      const current = stateRef.current;
      const cart = input.items.filter((item) => item.qty > 0);
      if (cart.length === 0) {
        return { ok: false, error: "Pesanan masih kosong." };
      }

      const idempotencyKey =
        input.idempotencyKey ??
        `sale-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      if (
        current.sales.some(
          (sale) =>
            sale.idempotencyKey === idempotencyKey && !sale.voidedAt,
        )
      ) {
        return {
          ok: false,
          error: "Transaksi ini sudah tercatat. Retry dicegah.",
        };
      }

      const stockError = stockForSale(
        { ...input, items: cart },
        current.menus,
        current.stock,
        current.recipes,
      );
      if (stockError) return { ok: false, error: stockError };

      const saleItems = cart.map((item) => {
        const menu = current.menus.find((entry) => entry.id === item.menuId);
        return {
          menuId: item.menuId,
          name: menu?.name ?? "Menu",
          qty: item.qty,
          price: menu?.price ?? 0,
          unitHpp: menu?.hpp ?? 0,
          note: item.note,
        };
      });

      const subtotal = saleItems.reduce(
        (total, item) => total + item.price * item.qty,
        0,
      );
      const discount = Math.min(
        subtotal,
        Math.max(0, Math.round(input.discount ?? 0)),
      );
      const total = subtotal - discount;
      const occurredAt = input.occurredAt ?? new Date().toISOString();
      const sale: SaleRecord = {
        id: idempotencyKey,
        time: new Date(occurredAt).toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        occurredAt,
        items: saleItems,
        subtotal,
        discount,
        total,
        channel: input.channel,
        payment: input.payment,
        idempotencyKey,
      };

      dispatch({
        type: "recordSale",
        sale,
        input: { ...input, items: cart, discount },
        offline: options?.offline ?? false,
      });

      return { ok: true, sale };
    },
    [],
  );

  const voidSale = useCallback((id: string): SaleResult => {
    const current = stateRef.current;
    const sale = current.sales.find((entry) => entry.id === id);
    if (!sale) return { ok: false, error: "Transaksi tidak ditemukan." };
    if (sale.voidedAt) return { ok: false, error: "Transaksi sudah dibatalkan." };
    const ageMinutes =
      (Date.now() - new Date(sale.occurredAt).getTime()) / 60_000;
    if (ageMinutes > 5) {
      return {
        ok: false,
        error: "Batas pembatalan 5 menit sudah lewat. Koreksi dengan entri baru.",
      };
    }
    dispatch({ type: "voidSale", id });
    return { ok: true, sale: { ...sale, voidedAt: new Date().toISOString() } };
  }, []);

  const syncQueue = useCallback(() => {
    dispatch({ type: "syncQueue" });
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<BusinessSettings>) => {
      dispatch({ type: "updateSettings", patch });
    },
    [],
  );

  const resetDemo = useCallback(() => {
    dispatch({
      type: "hydrate",
      state: { ...base, settings: stateRef.current.settings, hydrated: true },
    });
  }, [base]);

  const value = useMemo<DataContextValue>(
    () => ({
      ...state,
      addMenu,
      updateMenu,
      deleteMenu,
      duplicateMenu,
      updateRecipe,
      updateStockPrice,
      recordPurchase,
      recordOpname,
      recordSale,
      voidSale,
      syncQueue,
      updateSettings,
      resetDemo,
      hydrated: state.hydrated,
      demo,
    }),
    [
      state,
      addMenu,
      updateMenu,
      deleteMenu,
      duplicateMenu,
      updateRecipe,
      updateStockPrice,
      recordPurchase,
      recordOpname,
      recordSale,
      voidSale,
      syncQueue,
      updateSettings,
      resetDemo,
      demo,
    ],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error("useData harus dipakai di dalam DataProvider");
  }
  return context;
}

export type { RecipeLine };
