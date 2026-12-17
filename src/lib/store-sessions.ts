import { jakartaDateKey } from "@/lib/utils";
import type {
  Ingredient,
  SaleRecord,
  SessionClosingStockItem,
  SessionOpeningStockItem,
  StockMovement,
  StoreSession,
  StoreSessionSummary,
  StoreSnapshot,
} from "@/types/racik";

function roundQty(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function getActiveStoreSession(
  sessions?: StoreSession[],
): StoreSession | null {
  if (!sessions || sessions.length === 0) return null;
  return sessions.find((session) => session.status === "open") ?? null;
}

export function nextShiftNumberForDate(
  sessions: StoreSession[],
  dateKey: string,
): number {
  const maxShift = sessions
    .filter((s) => s.dateKey === dateKey)
    .reduce((max, s) => Math.max(max, s.shiftNumber), 0);
  return maxShift + 1;
}

export function computeSessionMetrics(
  session: StoreSession,
  sales: SaleRecord[],
  ingredients: Ingredient[],
  movements: StockMovement[],
): {
  summary: StoreSessionSummary;
  closingStock: SessionClosingStockItem[];
} {
  const sessionSales = sales.filter((sale) => sale.sessionId === session.id);
  const sessionSaleIds = new Set(sessionSales.map((sale) => sale.id));

  let saleCount = 0;
  let voidedCount = 0;
  let unitsSold = 0;
  let grossRevenue = 0;
  let discountTotal = 0;
  let netRevenue = 0;
  let mdrTotal = 0;
  let netCashIn = 0;
  let cogsTotal = 0;
  const byPayment: Record<string, number> = {};
  const byChannel: Record<string, number> = {};

  for (const sale of sessionSales) {
    if (sale.status === "voided" || sale.voidedAt) {
      voidedCount += 1;
      continue;
    }
    saleCount += 1;
    grossRevenue += sale.subtotal;
    discountTotal += sale.discount;
    netRevenue += sale.total;
    mdrTotal += sale.mdrAmount;
    netCashIn += sale.netCashIn;
    byPayment[sale.paymentMethod] =
      (byPayment[sale.paymentMethod] ?? 0) + sale.total;
    byChannel[sale.channel] = (byChannel[sale.channel] ?? 0) + sale.total;

    for (const item of sale.items) {
      unitsSold += item.qty;
      cogsTotal += item.cogsTotal;
    }
  }

  const usedByIngredient = new Map<string, number>();
  for (const mov of movements) {
    if (!mov.referenceId || !sessionSaleIds.has(mov.referenceId)) continue;
    if (mov.type === "pakai") {
      usedByIngredient.set(
        mov.ingredientId,
        (usedByIngredient.get(mov.ingredientId) ?? 0) + Math.abs(mov.qty),
      );
    } else if (mov.type === "void_restore") {
      usedByIngredient.set(
        mov.ingredientId,
        (usedByIngredient.get(mov.ingredientId) ?? 0) - Math.abs(mov.qty),
      );
    }
  }

  const ingredientById = new Map(ingredients.map((i) => [i.id, i]));
  const seenIds = new Set<string>();
  const closingStock: SessionClosingStockItem[] = [];

  for (const openItem of session.openingStock) {
    seenIds.add(openItem.ingredientId);
    const live = ingredientById.get(openItem.ingredientId);
    const openingQty = roundQty(openItem.stockQty);
    const usedInSalesQty = roundQty(
      Math.max(0, usedByIngredient.get(openItem.ingredientId) ?? 0),
    );
    const closingQty = roundQty(live ? live.currentStock : openingQty - usedInSalesQty);
    const otherDeltaQty = roundQty(closingQty - (openingQty - usedInSalesQty));

    closingStock.push({
      ingredientId: openItem.ingredientId,
      name: live?.name ?? openItem.name,
      usageUnit: live?.usageUnit ?? openItem.usageUnit,
      openingQty,
      usedInSalesQty,
      otherDeltaQty,
      closingQty,
      flagged: openItem.flagged,
    });
  }

  // Include ingredients created mid-session that were used or have stock
  for (const live of ingredients) {
    if (seenIds.has(live.id)) continue;
    const usedInSalesQty = roundQty(Math.max(0, usedByIngredient.get(live.id) ?? 0));
    const closingQty = roundQty(live.currentStock);
    const otherDeltaQty = roundQty(closingQty + usedInSalesQty);
    closingStock.push({
      ingredientId: live.id,
      name: live.name,
      usageUnit: live.usageUnit,
      openingQty: 0,
      usedInSalesQty,
      otherDeltaQty,
      closingQty,
    });
  }

  return {
    summary: {
      saleCount,
      voidedCount,
      unitsSold,
      grossRevenue: Math.round(grossRevenue),
      discountTotal: Math.round(discountTotal),
      netRevenue: Math.round(netRevenue),
      mdrTotal: Math.round(mdrTotal),
      netCashIn: Math.round(netCashIn),
      byPayment,
      byChannel,
      cogsTotal: Math.round(cogsTotal),
      grossProfit: Math.round(netRevenue - cogsTotal),
    },
    closingStock,
  };
}

export function createOpenStoreSession(params: {
  snapshot: StoreSnapshot;
  actorEmail: string;
  actorName: string;
  openingNote?: string;
  flaggedIngredientIds?: string[];
  ingredientNotes?: Record<string, string>;
  occurredAt?: string;
}): { ok: true; session: StoreSession } | { ok: false; error: string } {
  const existing = getActiveStoreSession(params.snapshot.storeSessions);
  if (existing) {
    return {
      ok: false,
      error: `Toko sudah buka (Shift ${existing.shiftNumber}). Tutup sesi aktif dulu sebelum membuka shift baru.`,
    };
  }

  const now = params.occurredAt ?? new Date().toISOString();
  const dateKey = jakartaDateKey(now);
  const existingList = params.snapshot.storeSessions ?? [];
  const shiftNumber = nextShiftNumberForDate(existingList, dateKey);
  const flaggedSet = new Set(params.flaggedIngredientIds ?? []);
  const notesMap = params.ingredientNotes ?? {};

  const openingStock: SessionOpeningStockItem[] = params.snapshot.ingredients.map(
    (ing) => ({
      ingredientId: ing.id,
      name: ing.name,
      usageUnit: ing.usageUnit,
      stockQty: roundQty(ing.currentStock),
      flagged: flaggedSet.has(ing.id) || undefined,
      note: notesMap[ing.id]?.trim() ? notesMap[ing.id].trim().slice(0, 140) : undefined,
    }),
  );

  const session: StoreSession = {
    id: `ses-${dateKey}-s${shiftNumber}-${Math.random().toString(36).slice(2, 6)}`,
    dateKey,
    shiftNumber,
    status: "open",
    openedAt: now,
    openedByEmail: params.actorEmail,
    openedByName: params.actorName || params.actorEmail,
    openingNote: params.openingNote?.trim()
      ? params.openingNote.trim().slice(0, 240)
      : undefined,
    openingStock,
  };

  return { ok: true, session };
}

export function createClosedStoreSession(params: {
  snapshot: StoreSnapshot;
  actorEmail: string;
  actorName: string;
  closingNote?: string;
  occurredAt?: string;
}): { ok: true; session: StoreSession } | { ok: false; error: string } {
  const active = getActiveStoreSession(params.snapshot.storeSessions);
  if (!active) {
    return {
      ok: false,
      error: "Toko sedang tutup. Tidak ada sesi aktif untuk ditutup.",
    };
  }

  const closedAt = params.occurredAt ?? new Date().toISOString();
  const { summary, closingStock } = computeSessionMetrics(
    active,
    params.snapshot.sales,
    params.snapshot.ingredients,
    params.snapshot.movements,
  );

  const closed: StoreSession = {
    ...active,
    status: "closed",
    closedAt,
    closedByEmail: params.actorEmail,
    closedByName: params.actorName || params.actorEmail,
    closingNote: params.closingNote?.trim()
      ? params.closingNote.trim().slice(0, 240)
      : undefined,
    closingStock,
    summary,
  };

  return { ok: true, session: closed };
}

export function buildDemoStoreSessions(
  sales: SaleRecord[],
  ingredients: Ingredient[],
  movements: StockMovement[],
  anchorDate: string,
): { sessions: StoreSession[]; salesWithSessions: SaleRecord[] } {
  const byDate = new Map<string, SaleRecord[]>();
  for (const sale of sales) {
    const key = jakartaDateKey(sale.occurredAt);
    const list = byDate.get(key) ?? [];
    list.push(sale);
    byDate.set(key, list);
  }

  const sortedDates = [...byDate.keys()].sort().slice(-7);
  const sessions: StoreSession[] = [];
  const saleSessionMap = new Map<string, string>();

  for (const dateKey of sortedDates) {
    const daySales = byDate.get(dateKey) ?? [];
    const sessionId = `ses-demo-${dateKey}-s1`;
    for (const s of daySales) {
      saleSessionMap.set(s.id, sessionId);
    }

    const isToday = dateKey === anchorDate;
    const baseOpening: SessionOpeningStockItem[] = ingredients.map((ing) => ({
      ingredientId: ing.id,
      name: ing.name,
      usageUnit: ing.usageUnit,
      stockQty: roundQty(ing.currentStock + Math.round(ing.dailyUsage * 0.6)),
    }));

    const draft: StoreSession = {
      id: sessionId,
      dateKey,
      shiftNumber: 1,
      status: isToday ? "open" : "closed",
      openedAt: `${dateKey}T08:00:00+07:00`,
      openedByEmail: "demo@raciku.id",
      openedByName: "Ayu Lestari",
      openingNote: isToday
        ? "Stok pagi sudah dicek sebelum buka."
        : "Sesi operasional normal.",
      closedAt: isToday ? undefined : `${dateKey}T21:30:00+07:00`,
      closedByEmail: isToday ? undefined : "demo@raciku.id",
      closedByName: isToday ? undefined : "Ayu Lestari",
      openingStock: baseOpening,
    };

    const linkedDaySales = daySales.map((s) => ({ ...s, sessionId }));
    if (!isToday) {
      const { summary, closingStock } = computeSessionMetrics(
        draft,
        linkedDaySales,
        ingredients,
        movements,
      );
      draft.summary = summary;
      draft.closingStock = closingStock;
    }

    sessions.push(draft);
  }

  sessions.sort((a, b) => b.openedAt.localeCompare(a.openedAt));

  const salesWithSessions = sales.map((s) => {
    const sid = saleSessionMap.get(s.id);
    return sid ? { ...s, sessionId: sid } : s;
  });

  return { sessions, salesWithSessions };
}
