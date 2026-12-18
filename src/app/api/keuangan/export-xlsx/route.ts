import { NextResponse } from "next/server";
import { generateFinancialStatements } from "@/lib/engines";
import { buildFinancialWorkbookBuffer } from "@/lib/financial-xlsx";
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
  cleanSingleLineText,
  getUnexpectedKeys,
  hasOwnForbiddenKey,
  isPlainObject,
} from "@/lib/security/sanitize";
import { extractSessionFromCookieHeader } from "@/lib/security/session-token";
import { isSameOriginRequest } from "@/lib/security/origin";
import { readLimitedBodyText } from "@/lib/security/request-body";
import { getSupabaseConfig, isHostedProduction } from "@/lib/security/server-env";
import { jakartaDateKey, jakartaDateLabel } from "@/lib/utils";
import type { Expense } from "@/types/racik";

const ALLOWED_KEYS = [
  "snapshot",
  "periodStart",
  "periodEnd",
  "periodLabel",
] as const;

export async function POST(request: Request) {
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

    const sessionCheck = extractSessionFromCookieHeader(
      request.headers.get("cookie"),
    );
    if (!sessionCheck.present || !sessionCheck.valid || !sessionCheck.user) {
      return NextResponse.json(
        safeErrorPayload(
          "Autentikasi diperlukan untuk mengunduh laporan keuangan.",
          "AUTH_REQUIRED",
        ),
        { status: 401, headers: securityJsonHeaders() },
      );
    }

    if (isDemoSessionUser(sessionCheck.user)) {
      return NextResponse.json(
        safeErrorPayload(
          "Unduh laporan Excel (.xlsx) hanya tersedia untuk akun terdaftar. Masuk atau daftar terlebih dahulu.",
          "DEMO_RESTRICTED",
        ),
        { status: 403, headers: securityJsonHeaders() },
      );
    }

    const accountSync = await syncAccountStoreWithSupabase();
    if ((!accountSync.ok && getSupabaseConfig()) || (isHostedProduction() && !getSupabaseConfig())) {
      return NextResponse.json(
        safeErrorPayload("Autentikasi sedang tidak tersedia.", "AUTH_STORE_UNAVAILABLE"),
        { status: 503, headers: securityJsonHeaders() },
      );
    }
    const liveAccount = getAccountByEmail(sessionCheck.user.email);
    if (!liveAccount || !liveAccount.active) {
      return NextResponse.json(
        safeErrorPayload("Sesi akun tidak aktif.", "ACCOUNT_REVOKED"),
        { status: 401, headers: securityJsonHeaders() },
      );
    }
    const passwordChangedAt = Date.parse(liveAccount.passwordChangedAt ?? "");
    if (Number.isFinite(passwordChangedAt) && (sessionCheck.user.issuedAt ?? 0) < passwordChangedAt) {
      return NextResponse.json(
        safeErrorPayload("Sesi berakhir setelah kata sandi diubah. Silakan masuk kembali.", "SESSION_REVOKED"),
        { status: 401, headers: securityJsonHeaders() },
      );
    }
    if (liveAccount.role !== "owner") {
      return NextResponse.json(
        safeErrorPayload(
          "Ekspor laporan keuangan SAK EMKM hanya dapat dilakukan oleh akun Admin / Pemilik.",
          "FORBIDDEN_ROLE",
        ),
        { status: 403, headers: securityJsonHeaders() },
      );
    }

    const rl = await checkAuthRateLimitDistributed(
      `export-xlsx:${liveAccount.email}`,
      20,
    );
    if (!rl.allowed) {
      return NextResponse.json(
        safeErrorPayload(
          "Terlalu banyak permintaan ekspor. Coba lagi sebentar.",
          "RATE_LIMIT_EXCEEDED",
        ),
        { status: 429, headers: securityJsonHeaders() },
      );
    }

    const rawText = await readLimitedBodyText(request, MAX_CHAT_BODY_BYTES);
    if (rawText === null) {
      return NextResponse.json(
        safeErrorPayload("Ukuran data melebihi batas aman server.", "PAYLOAD_TOO_LARGE"),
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

    if (
      !isPlainObject(parsedBody) ||
      hasOwnForbiddenKey(parsedBody) ||
      getUnexpectedKeys(parsedBody, ALLOWED_KEYS).length > 0
    ) {
      return NextResponse.json(
        safeErrorPayload("Struktur permintaan tidak diizinkan.", "MASS_ASSIGNMENT_REJECTED"),
        { status: 400, headers: securityJsonHeaders() },
      );
    }

    const snapshot = migrateToStoreSnapshot(parsedBody.snapshot);
    if (!snapshot) {
      return NextResponse.json(
        safeErrorPayload("Snapshot data toko tidak valid.", "INVALID_SNAPSHOT"),
        { status: 400, headers: securityJsonHeaders() },
      );
    }

    const periodStart = cleanSingleLineText(parsedBody.periodStart, 20);
    const periodEnd = cleanSingleLineText(parsedBody.periodEnd, 20);
    const periodLabel = cleanSingleLineText(
      parsedBody.periodLabel,
      120,
      `${periodStart} – ${periodEnd}`,
    );
    if (!/^\d{4}-\d{2}-\d{2}$/.test(periodStart) || !/^\d{4}-\d{2}-\d{2}$/.test(periodEnd)) {
      return NextResponse.json(
        safeErrorPayload("Format tanggal periode tidak valid.", "INVALID_PERIOD"),
        { status: 400, headers: securityJsonHeaders() },
      );
    }

    const statements = generateFinancialStatements(snapshot, periodStart, periodEnd);
    const inPeriod = snapshot.journals.filter((entry) => {
      const d = jakartaDateKey(entry.occurredAt);
      return d >= periodStart && d <= periodEnd;
    });
    const cashDelta = (entry: (typeof inPeriod)[number]) =>
      entry.lines.reduce(
        (sum, line) =>
          line.accountCode === "1100" || line.accountCode === "1110"
            ? sum + line.debit - line.credit
            : sum,
        0,
      );
    const purchaseIds = new Set(snapshot.purchases.map((p) => p.id));
    const expenseCategories = new Map<string, Expense["category"]>(
      snapshot.expenses.map((e) => [e.id, e.category] as const),
    );
    const inventoryCash = inPeriod
      .filter(
        (e) =>
          e.sourceType === "purchase" ||
          (e.sourceType === "payable_settlement" && purchaseIds.has(e.sourceId)),
      )
      .reduce((s, e) => s + cashDelta(e), 0);
    const expenseCashEntries = inPeriod.filter(
      (e) =>
        (e.sourceType === "expense" || e.sourceType === "payable_settlement") &&
        expenseCategories.has(e.sourceId),
    );
    const wagesCash = expenseCashEntries
      .filter((e) => expenseCategories.get(e.sourceId) === "Gaji")
      .reduce((s, e) => s + cashDelta(e), 0);
    const otherOpexCash = expenseCashEntries
      .filter((e) => expenseCategories.get(e.sourceId) !== "Gaji")
      .reduce((s, e) => s + cashDelta(e), 0);

    const buffer = await buildFinancialWorkbookBuffer({
      settings: snapshot.settings,
      periodLabel,
      asOfLabel: jakartaDateLabel(statements.balanceSheet.asOfDate),
      incomeStatement: statements.incomeStatement,
      equityStatement: statements.equityStatement,
      balanceSheet: statements.balanceSheet,
      cashFlowStatement: statements.cashFlowStatement,
      cashFlowDetail: { inventoryCash, wagesCash, otherOpexCash },
    });

    const slug = snapshot.settings.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "usaha";
    const filename = `laporan-keuangan-${slug}-${periodEnd}.xlsx`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        ...securityJsonHeaders(),
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch {
    return NextResponse.json(
      safeErrorPayload(
        "Gagal membuat file Excel laporan keuangan.",
        "XLSX_EXPORT_ERROR",
      ),
      { status: 500, headers: securityJsonHeaders() },
    );
  }
}
