import { NextResponse } from "next/server";
import { migrateToStoreSnapshot } from "@/lib/repository";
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
import {
  loadWorkspaceSnapshot,
  saveWorkspaceSnapshot,
} from "@/lib/security/workspace-store";
import type { StaffPermissions, StoreSnapshot, UserRole } from "@/types/racik";

const ALLOWED_PUT_KEYS = ["snapshot"] as const;

function isOriginAllowed(request: Request): boolean {
  const origin = request.headers.get("origin")?.trim();
  if (!origin) return true;
  const host = (
    request.headers.get("x-forwarded-host") ??
    request.headers.get("host") ??
    ""
  ).trim();
  if (!host) return true;
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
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

  await syncAccountStoreWithSupabase();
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
): StoreSnapshot {
  if (!existing) {
    return { ...incoming, modifierGroups: [] };
  }

  return {
    ...incoming,
    demo: existing.demo,
    settings: existing.settings,
    businessContext: existing.businessContext,
    menus: existing.menus,
    modifierGroups: existing.modifierGroups,
    recipes: existing.recipes,
    expenses: existing.expenses,
    recurringExpenses: existing.recurringExpenses,
    ownerTransactions: existing.ownerTransactions,
    purchases: permissions.recordStockPurchase
      ? incoming.purchases
      : existing.purchases,
    sales: permissions.posCheckout || permissions.posVoidRecent
      ? incoming.sales
      : existing.sales,
    storeSessions: permissions.posCheckout
      ? incoming.storeSessions ?? existing.storeSessions
      : existing.storeSessions,
    ingredients:
      permissions.posCheckout ||
      permissions.posVoidRecent ||
      permissions.recordStockOpnameAndWaste ||
      permissions.recordStockPurchase
        ? incoming.ingredients
        : existing.ingredients,
    movements:
      permissions.posCheckout ||
      permissions.posVoidRecent ||
      permissions.recordStockOpnameAndWaste ||
      permissions.recordStockPurchase
        ? incoming.movements
        : existing.movements,
    verifications:
      permissions.posCheckout ||
      permissions.posVoidRecent ||
      permissions.recordStockOpnameAndWaste ||
      permissions.recordStockPurchase
        ? incoming.verifications
        : existing.verifications,
    journals:
      permissions.posCheckout ||
      permissions.posVoidRecent ||
      permissions.recordStockOpnameAndWaste ||
      permissions.recordStockPurchase
        ? incoming.journals
        : existing.journals,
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

    const { record, mode } = await loadWorkspaceSnapshot(auth.workspaceKey);
    return NextResponse.json(
      {
        snapshot: record?.snapshot ?? null,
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
    if (!isOriginAllowed(request)) {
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

    const rawText = await request.text();
    if (Buffer.byteLength(rawText, "utf8") > MAX_CHAT_BODY_BYTES) {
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

    const migrated = migrateToStoreSnapshot(parsedBody.snapshot);
    if (!migrated) {
      return NextResponse.json(
        safeErrorPayload(
          "Snapshot data toko tidak valid atau rusak.",
          "INVALID_SNAPSHOT",
        ),
        { status: 400, headers: securityJsonHeaders() },
      );
    }

    const current = await loadWorkspaceSnapshot(auth.workspaceKey);
    const existing = current.record?.snapshot ?? null;
    let toSave = migrated;
    if (auth.role === "cashier") {
      toSave = enforceCashierWriteScope(
        existing,
        migrated,
        auth.permissions,
      );
    }
    toSave = attributeSnapshotActivity(existing, toSave, auth.email);

    const saved = await saveWorkspaceSnapshot(
      auth.workspaceKey,
      toSave,
      auth.email,
    );
    if (!saved.ok) {
      return NextResponse.json(
        safeErrorPayload(
          "Gagal menyimpan sinkronisasi data toko.",
          "WORKSPACE_SAVE_ERROR",
        ),
        { status: 500, headers: securityJsonHeaders() },
      );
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
