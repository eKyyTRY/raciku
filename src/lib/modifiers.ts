import type { MenuItem } from "@/types/racik";
import { rupiah } from "@/lib/utils";

export type ModifierOption = {
  id: string;
  name: string;
  price: number;
  active: boolean;
  default: boolean;
  limit: number;
  ingredientId: string;
  amount: number;
  stockEffect: "add" | "reduce" | "scale" | "remove" | "none";
  usagePercent?: number;
  fallbackAmount?: number;
};

export type ModifierGroup = {
  id: string;
  name: string;
  active: boolean;
  required: boolean;
  max: number;
  scope: "all" | "category" | "menus";
  categories: string[];
  menuIds: string[];
  excluded: string[];
  options: ModifierOption[];
};

export type Selection = { groupId: string; optionId: string; qty: number };
export type SoldModifier = Selection & {
  groupName: string;
  name: string;
  price: number;
  ingredientId: string;
  amount: number;
  stockEffect: "add" | "reduce" | "scale" | "remove" | "none";
  usagePercent?: number;
  fallbackAmount: number;
};

type Target = Pick<MenuItem, "id" | "category">;
export type Assignments = Record<string, boolean>;

export function applies(group: ModifierGroup, menu: Target) {
  return (
    !group.excluded.includes(menu.id) &&
    (group.scope === "all" ||
      (group.scope === "category" && group.categories.includes(menu.category)) ||
      group.menuIds.includes(menu.id))
  );
}

export function assignGroups(groups: ModifierGroup[], menuId: string, changes: Assignments) {
  return groups.map((group) => {
    if (!Object.hasOwn(changes, group.id)) return group;
    const menuIds = group.menuIds.filter((id) => id !== menuId);
    const excluded = group.excluded.filter((id) => id !== menuId);
    if (changes[group.id]) menuIds.push(menuId);
    else if (group.scope !== "menus") excluded.push(menuId);
    return { ...group, menuIds, excluded };
  });
}

export function groupsFor(groups: ModifierGroup[], menu: Target) {
  return groups.filter((g) => g.active && applies(g, menu));
}

const validText = (v: unknown): v is string => typeof v === "string" && !!v.trim() && v.length <= 100;
const positive = (n: number) => Number.isInteger(n) && n > 0 && n <= 99;
const ids = (v: unknown) => Array.isArray(v) && v.every(validText);

function validExtra(o: ModifierOption | SoldModifier) {
  const effect = stockEffect(o);
  const percent = usagePercent(o);
  const fallbackAmount = o.fallbackAmount;
  return (
    (o.stockEffect === undefined || ["add", "reduce", "scale", "remove", "none"].includes(o.stockEffect as string)) &&
    validText(o.name) &&
    Number.isSafeInteger(o.price) &&
    o.price >= 0 &&
    o.price <= 1_000_000_000 &&
    (fallbackAmount === undefined || (Number.isFinite(fallbackAmount) && fallbackAmount >= 0 && fallbackAmount <= 1_000_000)) &&
    (effect === "none"
      ? o.ingredientId === "" && o.amount === 0
      : effect === "scale"
        ? validText(o.ingredientId) && o.amount === 0 && typeof percent === "number" && Number.isFinite(percent) && percent >= 0 && percent <= 200
        : validText(o.ingredientId) && Number.isFinite(o.amount) && o.amount >= 0.000001)
  );
}

function stockEffect(value: { stockEffect?: unknown; ingredientId: string }): ModifierOption["stockEffect"] {
  if (value.stockEffect === "remove") return "scale";
  if (value.stockEffect === "add" || value.stockEffect === "reduce" || value.stockEffect === "scale" || value.stockEffect === "none") {
    return value.stockEffect;
  }
  return value.ingredientId ? "add" : "none";
}

function usagePercent(value: { usagePercent?: unknown; stockEffect?: unknown }): number | undefined {
  if (typeof value.usagePercent === "number") return value.usagePercent;
  if (value.usagePercent === undefined && value.stockEffect === "remove") return 0;
  return undefined;
}

export function validGroup(g: ModifierGroup) {
  if (
    !g ||
    !validText(g.id) ||
    !validText(g.name) ||
    !positive(g.max) ||
    !["all", "category", "menus"].includes(g.scope) ||
    !ids(g.categories) ||
    !ids(g.menuIds) ||
    !ids(g.excluded) ||
    typeof g.active !== "boolean" ||
    typeof g.required !== "boolean" ||
    !Array.isArray(g.options) ||
    !g.options.length
  )
    return false;
  const names = new Set<string>();
  const keys = new Set<string>();
  for (const o of g.options) {
    if (
      !o ||
      !validExtra(o) ||
      !validText(o.id) ||
      !positive(o.limit) ||
      o.limit > g.max ||
      typeof o.active !== "boolean" ||
      typeof o.default !== "boolean" ||
      keys.has(o.id)
    )
      return false;
    keys.add(o.id);
    names.add(o.name.trim().toLowerCase());
  }
  return (
    names.size === g.options.length &&
    (!g.active || g.options.some((o) => o.active)) &&
    g.options.filter((o) => o.active && o.default).length <= g.max
  );
}

export function readModifiers(raw: unknown): SoldModifier[] | undefined {
  if (!Array.isArray(raw)) return;
  return raw.filter(
    (m) =>
      m &&
      validText(m.groupId) &&
      validText(m.optionId) &&
      validText(m.groupName) &&
      positive(m.qty) &&
      validExtra(m),
  ).map((modifier) => ({
    ...modifier,
    stockEffect: stockEffect(modifier),
    ...(stockEffect(modifier) === "scale" ? { usagePercent: usagePercent(modifier) as number } : {}),
    fallbackAmount: modifier.fallbackAmount ?? 0,
  }));
}

export function defaults(groups: ModifierGroup[]): Selection[] {
  return groups.flatMap((g) =>
    g.options
      .filter((o) => o.active && o.default)
      .map((o) => ({ groupId: g.id, optionId: o.id, qty: 1 })),
  );
}

// Resolve IDs against the current catalog. Never accept prices from the cart.
export function quote(menu: MenuItem, groups: ModifierGroup[], picks: Selection[]) {
  const modifiers: SoldModifier[] = [];
  let unitPrice = menu.price;
  let error = "";
  for (const group of groups) {
    let count = 0;
    for (const option of group.options) {
      if (!option.active) continue;
      const pick = picks.find((p) => p.groupId === group.id && p.optionId === option.id);
      if (!pick || !positive(pick.qty) || pick.qty > option.limit) continue;
      count += pick.qty;
      unitPrice += option.price * pick.qty;
      modifiers.push({
        groupId: group.id,
        groupName: group.name,
        optionId: option.id,
        name: option.name,
        price: option.price,
        ingredientId: option.ingredientId,
        amount: option.amount,
        stockEffect: stockEffect(option),
        ...(stockEffect(option) === "scale" ? { usagePercent: usagePercent(option) as number } : {}),
        fallbackAmount: option.fallbackAmount ?? 0,
        qty: pick.qty,
      });
    }
    if (!count && group.required) error ||= "Pilih " + group.name + " terlebih dahulu.";
    if (count > group.max) error ||= group.name + " maksimal " + group.max + " pilihan.";
  }
  if (modifiers.length !== picks.length) error = "Pilihan berubah. Periksa kembali pesanan.";
  return { unitPrice, modifiers, error };
}

// A shortcut must never silently add a surcharge or an optional topping.
export function quickOrder(menu: MenuItem, groups: ModifierGroup[]) {
  const result = quote(menu, groups, defaults(groups));
  if (result.error || result.unitPrice !== menu.price) return null;
  const required = new Set(groups.filter(g => g.required).map(g => g.id));
  return {
    menuId: menu.id,
    unitPrice: result.unitPrice,
    modifiers: result.modifiers.filter(m => required.has(m.groupId)),
    qty: 1,
    note: "",
  };
}

export function modifierText(items: SoldModifier[] = []) {
  return items
    .map(
      (m) =>
        m.groupName +
        ": " +
        (m.qty > 1 ? m.qty + "× " : "") +
        m.name +
        (m.price ? " (+" + rupiah(m.price * m.qty) + ")" : ""),
    )
    .join(" · ");
}

export type CartLine = {
  id: string;
  menuId: string;
  qty: number;
  note: string;
  unitPrice: number;
  modifiers: SoldModifier[];
};

export function sameModifiers(a: SoldModifier[], b: SoldModifier[]) {
  // quote() returns options in catalog order regardless of the order of clicks.
  return (
    a.length === b.length &&
    a.every((m, i) => {
      const other = b[i];
      return (
        m.groupId === other.groupId &&
        m.optionId === other.optionId &&
        m.qty === other.qty &&
        m.name === other.name &&
        m.groupName === other.groupName &&
        m.price === other.price &&
        m.ingredientId === other.ingredientId &&
        m.amount === other.amount &&
        m.stockEffect === other.stockEffect &&
        m.usagePercent === other.usagePercent &&
        m.fallbackAmount === other.fallbackAmount
      );
    })
  );
}

export function putLine(cart: CartLine[], line: CartLine) {
  const match = cart.find(
    (other) =>
      other.id !== line.id &&
      other.menuId === line.menuId &&
      other.note.trim() === line.note.trim() &&
      other.unitPrice === line.unitPrice &&
      sameModifiers(other.modifiers, line.modifiers),
  );
  if (match)
    return cart
      .filter((item) => item.id !== line.id)
      .map((item) => (item.id === match.id ? { ...item, qty: item.qty + line.qty } : item));
  if (cart.some((item) => item.id === line.id))
    return cart.map((item) => (item.id === line.id ? line : item));
  return [...cart, line];
}
