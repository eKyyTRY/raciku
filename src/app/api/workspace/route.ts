import { NextResponse } from "next/server";
import {
  applyWorkspaceDelta,
  diffWorkspaceDelta,
  emptyStoreSnapshot,
} from "@/lib/repository";
import {
  getAccountByEmail,
  isDemoSessionUser,
  syncAccountStoreWithSupabase,
} from "@/lib/security/account-store";
import { MAX_CHAT_BODY_BYTES } from "@/lib/security/ai-guard";
import { safeErrorPayload, securityJsonHeaders } from "@/lib/security/errors";
import { checkAuthRateLimitDistributed } from "@/lib/security/rate-limit";
import {
  getUnexpectedKeys,
  hasOwnForbiddenKey,
  isPlainObject,
} from "@/lib/security/sanitize";
import { extractSessionFromCookieHeader } from "@/lib/security/session-token";
import { isSameOriginRequest } from "@/lib/security/origin";
import {
  broadcastWorkspaceChanged,
  createWorkspaceRealtimeBootstrap,
} from "@/lib/security/workspace-realtime";
import { readLimitedBodyText } from "@/lib/security/request-body";
import {
  getSupabaseConfig,
  isHostedProduction,
} from "@/lib/security/server-env";
import { groupsFor, quote, sameModifiers } from "@/lib/modifiers";
import { deductStockForSale, recordOpnameReconciliation, recordPurchaseWithReconciliation, recordWasteMovement, restoreStockForVoid } from "@/lib/engines/inventory";
import { journalForOpname, journalForPurchase, journalForSale, journalForVoid, journalForWaste } from "@/lib/engines/accounting";
import { createClosedStoreSession, createOpenStoreSession } from "@/lib/store-sessions";
import {
  loadWorkspaceSnapshot,
  saveWorkspaceDelta,
} from "@/lib/security/workspace-store";
import type { StaffPermissions, StoreSnapshot, UserRole } from "@/types/racik";

const ALLOWED_PUT_KEYS = ["delta", "expectedUpdatedAt"] as const;

function sameTimestamp(left: string | null, right: unknown): boolean {
  if (left === null) return left === right;
  if (typeof right !== "string") return false;
  const leftTime = Date.parse(left);
  const rightTime = Date.parse(right);
  return Number.isFinite(leftTime) && leftTime === rightTime;
}

async function authenticateRequest(request: Request): Promise<
  | {
      ok: true;
      email: string;
      workspaceKey: string;
      role: UserRole;
      permissions: StaffPermissions;
    }
  | { ok: false; response: NextResponse }
> {
  const sessionCheck = extractSessionFromCookieHeader(
    request.headers.get("cookie"),
  );
  if (!sessionCheck.present || !sessionCheck.valid || !sessionCheck.user) {
    return {
      ok: false,
      response: NextResponse.json(
        safeErrorPayload(
          "Autentikasi diperlukan untuk menyinkronkan data toko.",
          "AUTH_REQUIRED",
        ),
        { status: 401, headers: securityJsonHeaders() },
      ),
    };
  }

  if (isDemoSessionUser(sessionCheck.user)) {
    return {
      ok: false,
      response: NextResponse.json(
        safeErrorPayload(
          "Sinkronisasi data server hanya tersedia untuk akun terdaftar. Masuk atau daftar terlebih dahulu.",
          "DEMO_RESTRICTED",
        ),
        { status: 403, headers: securityJsonHeaders() },
      ),
    };
  }

  const accountSync = await syncAccountStoreWithSupabase();
  if ((!accountSync.ok && getSupabaseConfig()) || (isHostedProduction() && !getSupabaseConfig())) {
    return {
      ok: false,
      response: NextResponse.json(
        safeErrorPayload("Autentikasi sedang tidak tersedia.", "AUTH_STORE_UNAVAILABLE"),
        { status: 503, headers: securityJsonHeaders() },
      ),
    };
  }
  const liveAccount = getAccountByEmail(sessionCheck.user.email);
  if (!liveAccount) {
    return {
      ok: false,
      response: NextResponse.json(
        safeErrorPayload(
          "Akun Anda sudah tidak terdaftar atau telah dihapus oleh Admin toko.",
          "ACCOUNT_REVOKED",
        ),
        { status: 401, headers: securityJsonHeaders() },
      ),
    };
  }
  if (!liveAccount.active) {
    return {
      ok: false,
      response: NextResponse.json(
        safeErrorPayload(
          "Akun Anda telah dinonaktifkan oleh Admin toko.",
          "ACCOUNT_DISABLED",
        ),
        { status: 401, headers: securityJsonHeaders() },
      ),
    };
  }
  const passwordChangedAt = Date.parse(liveAccount.passwordChangedAt ?? "");
  if (Number.isFinite(passwordChangedAt) && (sessionCheck.user.issuedAt ?? 0) < passwordChangedAt) {
    return {
      ok: false,
      response: NextResponse.json(
        safeErrorPayload("Sesi berakhir setelah kata sandi diubah. Silakan masuk kembali.", "SESSION_REVOKED"),
        { status: 401, headers: securityJsonHeaders() },
      ),
    };
  }

  return {
    ok: true,
    email: liveAccount.email,
    workspaceKey: liveAccount.workspaceKey,
    role: liveAccount.role,
    permissions: liveAccount.permissions,
  };
}

/**
 * Enforces server-side RBAC on workspace sync writes from Cashier accounts:
 * Cashiers may sync operational POS/stock mutations, but cannot overwrite
 * Owner-only configuration, menu/recipe pricing, expenses, or owner equity draws.
 */
function enforceCashierWriteScope(
  existing: StoreSnapshot | null,
  incoming: StoreSnapshot,
  permissions: StaffPermissions,
  actorEmail: string,
  actorName: string,
): StoreSnapshot {
  if (!existing) {
    throw new Error("Pemilik perlu menyinkronkan data toko sebelum akun kasir digunakan.");
  }

  const existingSales = new Map(existing.sales.map((sale) => [sale.id, sale]));
  const incomingSales = new Map(incoming.sales.map((sale) => [sale.id, sale]));
  const now = Date.now();
  const safeSales = existing.sales.map((sale) => {
    const candidate = incomingSales.get(sale.id);
    if (
      !candidate ||
      sale.status === "voided" ||
      sale.voidedAt ||
      !candidate.voidedAt ||
      !permissions.posVoidRecent
    ) return sale;
    const age = now - Date.parse(sale.occurredAt);
    if (!Number.isFinite(age) || age < 0 || age > 5 * 60_000) return sale;
    return {
      ...sale,
      status: "voided" as const,
      voidedAt: new Date(now).toISOString(),
      voidedByEmail: undefined,
    };
  });
  const safeSalesIds = new Set(safeSales.map((sale) => sale.id));
  const appendedSales = permissions.posCheckout
    ? incoming.sales.filter((sale) => !safeSalesIds.has(sale.id))
    : [];
  if (new Set(appendedSales.map((sale) => sale.id)).size !== appendedSales.length) {
    throw new Error("ID transaksi ganda dalam satu sinkronisasi.");
  }
  let workingIngredients = existing.ingredients;
  const generatedMovements = [] as StoreSnapshot["movements"];
  const generatedVerifications = [] as StoreSnapshot["verifications"];
  const generatedJournals = [] as StoreSnapshot["journals"];
  const generatedPurchases = [] as StoreSnapshot["purchases"];
  const canonicalSales = [...safeSales];
  const menus = existing.menus.map((menu) => ({ ...menu }));
  let canonicalSessions = [...(existing.storeSessions ?? [])];
  if (permissions.posCheckout) {
    const oldSessionIds = new Set(canonicalSessions.map((session) => session.id));
    const newOpenSessions = (incoming.storeSessions ?? []).filter((session) => !oldSessionIds.has(session.id));
    if (newOpenSessions.length > 1) throw new Error("Hanya satu shift baru yang dapat dibuka dalam satu sinkronisasi.");
    for (const candidate of newOpenSessions) {
      if (candidate.status !== "open" || !/^ses-[\w-]{3,120}$/.test(candidate.id)) throw new Error("Data pembukaan shift tidak valid.");
      const opened = createOpenStoreSession({
        snapshot: existing,
        actorEmail,
        actorName,
        openingNote: candidate.openingNote,
        flaggedIngredientIds: candidate.openingStock.filter((item) => item.flagged).map((item) => item.ingredientId),
        ingredientNotes: Object.fromEntries(candidate.openingStock.filter((item) => item.note).map((item) => [item.ingredientId, item.note!])),
      });
      if (!opened.ok) throw new Error(opened.error);
      canonicalSessions.unshift({ ...opened.session, id: candidate.id });
    }
  }

  for (const candidate of appendedSales) {
    if (candidate.status !== "completed" || candidate.voidedAt) {
      throw new Error("Transaksi baru harus berstatus selesai.");
    }
    const activeSession = canonicalSessions.find(
      (session) => session.id === candidate.sessionId && session.status === "open",
    );
    if (!activeSession) throw new Error("Sesi kasir aktif tidak ditemukan di server.");
    if (!candidate.items.length || candidate.items.length > 100) {
      throw new Error("Jumlah baris transaksi tidak valid.");
    }
    const occurredAtMs = Date.parse(candidate.occurredAt);
    if (!Number.isFinite(occurredAtMs) || occurredAtMs > Date.now() + 5 * 60_000) {
      throw new Error("Waktu transaksi tidak valid.");
    }
    const deductionItems = candidate.items.map((item) => {
      if (!Number.isSafeInteger(item.qty) || item.qty < 1 || item.qty > 999) {
        throw new Error("Jumlah menu harus bilangan bulat antara 1 dan 999.");
      }
      const menu = menus.find((entry) => entry.id === item.menuId);
      if (!menu || menu.status === "Nonaktif") throw new Error("Menu transaksi tidak tersedia.");
      const picks = (item.modifiers ?? []).map((modifier) => ({
        groupId: modifier.groupId,
        optionId: modifier.optionId,
        qty: modifier.qty,
      }));
      const selectedGroups = groupsFor(existing.modifierGroups ?? [], menu);
      const priced = quote(menu, selectedGroups, picks);
      if (priced.error || !sameModifiers(priced.modifiers, item.modifiers ?? [])) {
        throw new Error("Pilihan add-on transaksi tidak sesuai katalog.");
      }
      return {
        menuId: menu.id,
        qty: item.qty,
        note: item.note,
        unitPrice: priced.unitPrice,
        modifiers: priced.modifiers,
      };
    });
    const deduction = deductStockForSale({
      items: deductionItems,
      menus,
      recipes: existing.recipes,
      ingredients: workingIngredients,
      saleId: candidate.id,
      occurredAt: candidate.occurredAt,
    });
    const subtotal = deduction.itemSpecs.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
    const discount = Math.round(candidate.discount);
    if (!Number.isSafeInteger(discount) || discount < 0 || discount > subtotal) {
      throw new Error("Diskon transaksi tidak valid.");
    }
    if (!["Tunai", "QRIS", "Kartu", "Transfer"].includes(candidate.paymentMethod)) {
      throw new Error("Metode pembayaran tidak valid.");
    }
    const mdrPct = candidate.mdrPct;
    if (!Number.isFinite(mdrPct) || mdrPct < 0 || mdrPct > 100) {
      throw new Error("Persentase biaya pembayaran tidak valid.");
    }
    const total = subtotal - discount;
    const mdrAmount = Math.round(total * mdrPct / 100);
    const sale = {
      ...candidate,
      items: deduction.itemSpecs,
      subtotal,
      discount,
      total,
      mdrAmount,
      netCashIn: total - mdrAmount,
      status: "completed" as const,
      voidedAt: undefined,
      voidedByEmail: undefined,
      negativeStockTriggered: deduction.negativeStockTriggered,
      createdByEmail: undefined,
    };
    workingIngredients = deduction.ingredients;
    generatedMovements.push(...deduction.newMovements);
    generatedVerifications.push(...deduction.newVerifications);
    generatedJournals.push(journalForSale(sale, deduction.cogsTotal));
    for (const item of deduction.itemSpecs) {
      const menu = menus.find((entry) => entry.id === item.menuId);
      if (menu) menu.sold += item.qty;
    }
    canonicalSales.unshift(sale);
  }
  const canonicalVoids = safeSales.map((sale) => {
    const previous = existingSales.get(sale.id);
    if (!sale.voidedAt || previous?.voidedAt || !permissions.posVoidRecent) return sale;
    const restored = restoreStockForVoid({
      sale: previous ?? sale,
      movements: [...generatedMovements, ...existing.movements],
      ingredients: workingIngredients,
      verifications: [...generatedVerifications, ...existing.verifications],
      occurredAt: sale.voidedAt,
    });
    workingIngredients = restored.ingredients;
    generatedMovements.push(...restored.newMovements);
    generatedJournals.push(journalForVoid({ ...previous!, voidedAt: sale.voidedAt }, restored.restoredValue));
    return { ...previous!, status: "voided" as const, voidedAt: sale.voidedAt };
  });
  if (permissions.recordStockPurchase) {
    for (const purchase of incoming.purchases.filter((item) => !existing.purchases.some((old) => old.id === item.id))) {
      const ingredient = workingIngredients.find((item) => item.id === purchase.ingredientId);
      if (!ingredient) throw new Error("Bahan pembelian tidak ditemukan.");
      if (!["tunai", "bank", "tempo"].includes(purchase.paymentType)) throw new Error("Cara bayar pembelian tidak valid.");
      const result = recordPurchaseWithReconciliation({
        ingredient,
        qtyPurchase: purchase.qtyPurchase,
        totalCost: purchase.totalCost,
        paymentType: purchase.paymentType,
        supplierName: purchase.supplierName,
        dueDate: purchase.dueDate,
        occurredAt: new Date().toISOString(),
        purchaseId: purchase.id,
        verifications: [...generatedVerifications, ...existing.verifications],
        note: purchase.note,
      });
      workingIngredients = workingIngredients.map((item) => item.id === ingredient.id ? result.ingredient : item);
      generatedPurchases.push(result.purchase);
      generatedMovements.push(result.movement);
      generatedJournals.push(journalForPurchase(result.purchase, result.persediaanDebit, result.priceVariance));
    }
  }
  if (permissions.recordStockOpnameAndWaste) {
    const newManualMovements = incoming.movements.filter((movement) => !existing.movements.some((old) => old.id === movement.id));
    const handled = new Set<string>();
    for (const movement of newManualMovements) {
      if ((movement.type !== "opname" && movement.type !== "waste") || !movement.referenceId) continue;
      const type = movement.type;
      const ref = `${type}:${movement.referenceId}`;
      if (handled.has(ref)) continue;
      const ingredient = workingIngredients.find((item) => item.id === movement.ingredientId);
      if (!ingredient) throw new Error("Bahan stok tidak ditemukan.");
      const occurredAt = new Date().toISOString();
      if (type === "opname") {
        const result = recordOpnameReconciliation({ ingredient, countedQty: movement.balanceAfter, actualUnitCost: movement.unitCost, occurredAt, note: movement.note, verifications: [...generatedVerifications, ...existing.verifications], opnameId: movement.referenceId });
        workingIngredients = workingIngredients.map((item) => item.id === ingredient.id ? result.ingredient : item);
        generatedMovements.push(result.movement);
        if (result.persediaanDelta) generatedJournals.push(journalForOpname(ingredient.name, result.persediaanDelta, result.counterAccount, occurredAt, movement.referenceId));
      } else {
        const result = recordWasteMovement({ ingredient, qtyUsage: Math.abs(movement.qty), occurredAt, note: movement.note, wasteId: movement.referenceId });
        workingIngredients = workingIngredients.map((item) => item.id === ingredient.id ? result.ingredient : item);
        generatedMovements.push(result.movement);
        if (result.wasteValue) generatedJournals.push(journalForWaste(ingredient.name, result.wasteValue, occurredAt, movement.referenceId));
      }
      handled.add(ref);
    }
  }
  if (permissions.posCheckout) {
    for (const previous of canonicalSessions.filter((session) => session.status === "open")) {
      const requested = (incoming.storeSessions ?? []).find((session) => session.id === previous.id);
      if (requested?.status !== "closed") continue;
      const closed = createClosedStoreSession({
        snapshot: {
          ...existing,
          sales: [...canonicalSales.filter((sale) => !existingSales.has(sale.id)), ...canonicalVoids, ...canonicalSales.filter((sale) => existingSales.has(sale.id) && !canonicalVoids.some((voided) => voided.id === sale.id))],
          ingredients: workingIngredients,
          movements: [...generatedMovements, ...existing.movements],
          storeSessions: canonicalSessions,
        },
        actorEmail,
        actorName,
        closingNote: requested.closingNote,
      });
      if (!closed.ok) throw new Error(closed.error);
      canonicalSessions = canonicalSessions.map((session) => session.id === previous.id ? closed.session : session);
    }
  }
  const existingJournalIds = new Set(existing.journals.map((entry) => entry.id));
  const newJournals = incoming.journals.filter((entry) => {
    if (existingJournalIds.has(entry.id)) return false;
    return false;
  });

  return {
    ...incoming,
    demo: existing.demo,
    settings: existing.settings,
    businessContext: existing.businessContext,
    menus,
    modifierGroups: existing.modifierGroups,
    recipes: existing.recipes,
    expenses: existing.expenses,
    recurringExpenses: existing.recurringExpenses,
    ownerTransactions: existing.ownerTransactions,
    purchases: [...generatedPurchases, ...existing.purchases],
    sales: [...canonicalSales.filter((sale) => !existingSales.has(sale.id)), ...canonicalVoids, ...canonicalSales.filter((sale) => existingSales.has(sale.id) && !canonicalVoids.some((voided) => voided.id === sale.id))],
    storeSessions: canonicalSessions,
    ingredients:
      permissions.posCheckout ||
      permissions.posVoidRecent ||
      permissions.recordStockOpnameAndWaste ||
      permissions.recordStockPurchase
          ? workingIngredients
        : existing.ingredients,
    movements:
      permissions.posCheckout ||
      permissions.posVoidRecent ||
      permissions.recordStockOpnameAndWaste ||
      permissions.recordStockPurchase
          ? [...generatedMovements, ...existing.movements]
        : existing.movements,
    verifications:
      permissions.posCheckout ||
      permissions.posVoidRecent ||
      permissions.recordStockOpnameAndWaste ||
      permissions.recordStockPurchase
          ? [...generatedVerifications, ...existing.verifications]
        : existing.verifications,
    journals: [...generatedJournals, ...newJournals, ...existing.journals],
  };
}

function projectSnapshotForCashier(
  snapshot: StoreSnapshot,
  permissions: StaffPermissions,
): StoreSnapshot {
  return {
    ...snapshot,
    expenses: [],
    recurringExpenses: [],
    ownerTransactions: [],
    journals: [],
    customAccounts: [],
    activityLog: [],
    purchases: permissions.recordStockPurchase ? snapshot.purchases : [],
    sales:
      permissions.posCheckout || permissions.viewSalesReport
        ? snapshot.sales
        : [],
    storeSessions: permissions.posCheckout ? snapshot.storeSessions : [],
  };
}

function attributeSnapshotActivity(
  existing: StoreSnapshot | null,
  incoming: StoreSnapshot,
  actorEmail: string,
): StoreSnapshot {
  const oldSales = new Map((existing?.sales ?? []).map((sale) => [sale.id, sale]));
  const oldPurchases = new Map(
    (existing?.purchases ?? []).map((purchase) => [purchase.id, purchase]),
  );
  const oldMovements = new Map(
    (existing?.movements ?? []).map((movement) => [movement.id, movement]),
  );

  const sales = incoming.sales.map((sale) => {
    const previous = oldSales.get(sale.id);
    const becameVoided = Boolean(sale.voidedAt) && !previous?.voidedAt;
    return {
      ...sale,
      createdByEmail: previous?.createdByEmail ?? actorEmail,
      voidedByEmail: becameVoided
        ? actorEmail
        : previous?.voidedByEmail ?? (sale.voidedAt ? actorEmail : undefined),
    };
  });
  const purchases = incoming.purchases.map((purchase) => ({
    ...purchase,
    createdByEmail: oldPurchases.get(purchase.id)?.createdByEmail ?? actorEmail,
  }));
  const movements = incoming.movements.map((movement) => ({
    ...movement,
    createdByEmail: oldMovements.get(movement.id)?.createdByEmail ?? actorEmail,
  }));

  const existingActivity = existing?.activityLog ?? [];
  const knownActivityIds = new Set(existingActivity.map((entry) => entry.id));
  const newActivity = (incoming.activityLog ?? [])
    .filter((entry) => !knownActivityIds.has(entry.id))
    .filter((entry) => {
      if (entry.action === "sale_created") {
        return incoming.sales.some(
          (sale) => sale.id === entry.entityId && !oldSales.has(sale.id),
        );
      }
      if (entry.action === "sale_voided") {
        const sale = incoming.sales.find((item) => item.id === entry.entityId);
        return Boolean(sale?.voidedAt && !oldSales.get(entry.entityId)?.voidedAt);
      }
      if (entry.action === "purchase_recorded") {
        return incoming.purchases.some(
          (purchase) => purchase.id === entry.entityId && !oldPurchases.has(purchase.id),
        );
      }
      const movementType = entry.action === "stock_opname" ? "opname" : "waste";
      return incoming.movements.some(
        (movement) =>
          movement.type === movementType &&
          movement.referenceId === entry.entityId &&
          !oldMovements.has(movement.id),
      );
    })
    .map((entry) => ({ ...entry, actorEmail }));

  return {
    ...incoming,
    sales,
    purchases,
    movements,
    activityLog: [...newActivity, ...existingActivity],
  };
}

export async function GET(request: Request) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.ok) return auth.response;

    const readLimit = await checkAuthRateLimitDistributed(
      `workspace-read:${auth.email}`,
      120,
    );
    if (!readLimit.allowed) {
      return NextResponse.json(
        safeErrorPayload(
          "Terlalu banyak permintaan data. Coba lagi sebentar.",
          "RATE_LIMIT_EXCEEDED",
        ),
        { status: 429, headers: securityJsonHeaders() },
      );
    }

    if (new URL(request.url).searchParams.get("realtime") === "1") {
      const realtimeConfig = createWorkspaceRealtimeBootstrap(auth.workspaceKey);
      return NextResponse.json(
        realtimeConfig ?? { enabled: false },
        { status: 200, headers: securityJsonHeaders() },
      );
    }

    const { record, mode } = await loadWorkspaceSnapshot(auth.workspaceKey);
    const snapshot = record?.snapshot ?? null;
    return NextResponse.json(
      {
        workspace:
          snapshot && auth.role === "cashier"
            ? projectSnapshotForCashier(snapshot, auth.permissions)
            : snapshot,
        updatedAt: record?.updatedAt ?? null,
        storageMode: mode,
      },
      { status: 200, headers: securityJsonHeaders() },
    );
  } catch {
    return NextResponse.json(
      safeErrorPayload(
        "Gagal memuat sinkronisasi data toko.",
        "WORKSPACE_LOAD_ERROR",
      ),
      { status: 500, headers: securityJsonHeaders() },
    );
  }
}

export async function PUT(request: Request) {
  try {
    if (!isSameOriginRequest(request)) {
      return NextResponse.json(
        safeErrorPayload(
          "Permintaan lintas origin tidak diizinkan.",
          "FORBIDDEN_ORIGIN",
        ),
        { status: 403, headers: securityJsonHeaders() },
      );
    }

    const auth = await authenticateRequest(request);
    if (!auth.ok) return auth.response;

    const rl = await checkAuthRateLimitDistributed(
      `workspace-sync:${auth.email}`,
      60,
    );
    if (!rl.allowed) {
      return NextResponse.json(
        safeErrorPayload(
          "Terlalu banyak permintaan sinkronisasi. Coba beberapa saat lagi.",
          "RATE_LIMIT_EXCEEDED",
        ),
        { status: 429, headers: securityJsonHeaders() },
      );
    }

    const declaredLength = Number(request.headers.get("content-length") ?? 0);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_CHAT_BODY_BYTES) {
      return NextResponse.json(
        safeErrorPayload(
          "Ukuran data toko melebihi batas aman server (4 MB).",
          "PAYLOAD_TOO_LARGE",
        ),
        { status: 413, headers: securityJsonHeaders() },
      );
    }

    const rawText = await readLimitedBodyText(request, MAX_CHAT_BODY_BYTES);
    if (rawText === null) {
      return NextResponse.json(
        safeErrorPayload(
          "Ukuran data toko melebihi batas aman server (4 MB).",
          "PAYLOAD_TOO_LARGE",
        ),
        { status: 413, headers: securityJsonHeaders() },
      );
    }

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        safeErrorPayload("Format JSON tidak valid.", "INVALID_JSON"),
        { status: 400, headers: securityJsonHeaders() },
      );
    }

    if (!isPlainObject(parsedBody) || hasOwnForbiddenKey(parsedBody)) {
      return NextResponse.json(
        safeErrorPayload(
          "Struktur objek permintaan tidak diizinkan.",
          "MASS_ASSIGNMENT_REJECTED",
        ),
        { status: 400, headers: securityJsonHeaders() },
      );
    }

    const unexpectedKeys = getUnexpectedKeys(parsedBody, ALLOWED_PUT_KEYS);
    if (unexpectedKeys.length > 0) {
      return NextResponse.json(
        safeErrorPayload(
          "Permintaan memuat atribut yang tidak diizinkan.",
          "MASS_ASSIGNMENT_REJECTED",
        ),
        { status: 400, headers: securityJsonHeaders() },
      );
    }

    const expectedUpdatedAt = parsedBody.expectedUpdatedAt;
    if (expectedUpdatedAt !== null && typeof expectedUpdatedAt !== "string") {
      return NextResponse.json(
        safeErrorPayload("Versi data tidak valid.", "INVALID_VERSION"),
        { status: 400, headers: securityJsonHeaders() },
      );
    }

    const current = await loadWorkspaceSnapshot(auth.workspaceKey);
    const existing = current.record?.snapshot ?? null;
    if (!sameTimestamp(current.record?.updatedAt ?? null, expectedUpdatedAt)) {
      return NextResponse.json(
        safeErrorPayload("Data toko berubah di perangkat lain. Muat ulang sebelum menyimpan.", "WORKSPACE_CONFLICT"),
        { status: 409, headers: securityJsonHeaders() },
      );
    }
    const incoming = applyWorkspaceDelta(existing ?? emptyStoreSnapshot(), parsedBody.delta);
    if (!incoming) {
      return NextResponse.json(
        safeErrorPayload("Perubahan data toko tidak valid.", "INVALID_WORKSPACE_DELTA"),
        { status: 400, headers: securityJsonHeaders() },
      );
    }
    let toSave = incoming;
    if (auth.role === "cashier") {
      try {
        toSave = enforceCashierWriteScope(existing, incoming, auth.permissions, auth.email, getAccountByEmail(auth.email)?.name ?? auth.email);
      } catch (error) {
        return NextResponse.json(
          safeErrorPayload(
            error instanceof Error ? error.message : "Transaksi kasir tidak valid.",
            "INVALID_CASHIER_MUTATION",
          ),
          { status: 400, headers: securityJsonHeaders() },
        );
      }
    }
    toSave = attributeSnapshotActivity(existing, toSave, auth.email);

    const delta = diffWorkspaceDelta(existing, toSave);
    const saved = await saveWorkspaceDelta(
      auth.workspaceKey,
      delta,
      auth.email,
      expectedUpdatedAt,
    );
    if (!saved.ok) {
      return NextResponse.json(
        safeErrorPayload(
          saved.conflict
            ? "Data toko berubah di perangkat lain. Muat ulang sebelum menyimpan."
            : "Gagal menyimpan sinkronisasi data toko.",
          saved.conflict ? "WORKSPACE_CONFLICT" : "WORKSPACE_SAVE_ERROR",
        ),
        { status: saved.conflict ? 409 : 500, headers: securityJsonHeaders() },
      );
    }

    if (saved.mode === "supabase") {
      await broadcastWorkspaceChanged(auth.workspaceKey, saved.updatedAt);
    }

    return NextResponse.json(
      {
        synced: true,
        updatedAt: saved.updatedAt,
        storageMode: saved.mode,
      },
      { status: 200, headers: securityJsonHeaders() },
    );
  } catch {
    return NextResponse.json(
      safeErrorPayload(
        "Layanan sinkronisasi sedang mengalami gangguan sementara.",
        "INTERNAL_ERROR",
      ),
      { status: 500, headers: securityJsonHeaders() },
    );
  }
}
