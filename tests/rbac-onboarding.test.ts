import * as nodeModule from "node:module";
import { existsSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { after, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

const TEMP_ACCOUNTS_PATH = path.join(
  os.tmpdir(),
  `racik-rbac-test-accounts-${process.pid}-${Date.now()}.json`,
);
process.env.RACIK_ACCOUNTS_FILE = TEMP_ACCOUNTS_PATH;

type ResolveHook = (
  specifier: string,
  context: { parentURL?: string },
  nextResolve: (specifier: string, context: { parentURL?: string }) => unknown,
) => unknown;

const registerHooks = (
  nodeModule as unknown as {
    registerHooks?: (hooks: { resolve: ResolveHook }) => void;
  }
).registerHooks;

if (registerHooks) {
  const rootDir = process.cwd();
  const srcDir = path.join(rootDir, "src");
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "next/server") {
        return nextResolve("next/server.js", context);
      }
      const parentPath = context.parentURL?.startsWith("file:")
        ? fileURLToPath(context.parentURL)
        : "";
      const inWorkspaceCode =
        parentPath.startsWith(srcDir) ||
        parentPath.includes(`${path.sep}tests${path.sep}`);
      if (!inWorkspaceCode && !specifier.startsWith("@/")) {
        return nextResolve(specifier, context);
      }
      let target = specifier;
      if (target.startsWith("@/")) {
        target = pathToFileURL(path.join(srcDir, target.slice(2))).href;
      } else if (
        (target.startsWith("./") || target.startsWith("../")) &&
        parentPath
      ) {
        target = pathToFileURL(
          path.resolve(path.dirname(parentPath), target),
        ).href;
      }
      if (target.startsWith("file:") && !path.extname(fileURLToPath(target))) {
        const fsPath = fileURLToPath(target);
        if (existsSync(`${fsPath}.ts`)) {
          target = pathToFileURL(`${fsPath}.ts`).href;
        } else if (existsSync(path.join(fsPath, "index.ts"))) {
          target = pathToFileURL(path.join(fsPath, "index.ts")).href;
        }
      }
      return nextResolve(target, context);
    },
  });
}

const { demoSettings } = await import("@/lib/data");
const { buildDemoSnapshot, buildSnapshotFromOnboarding } = await import(
  "@/lib/engines/index"
);
const {
  analyzeStory,
  buildSeed,
  getRecommendedIngredientsForMenu,
  getRecommendedMenusForContext,
} = await import("@/lib/onboarding");
const {
  DEMO_CASHIER_PASSWORD,
  DEMO_OWNER_PASSWORD,
  authenticateAccount,
  createWorkspaceStaffAccount,
  deleteWorkspaceStaffAccount,
  hashPassword,
  listWorkspaceAccounts,
  registerOwnerAccount,
  resetAccountStoreForTest,
  updateWorkspaceStaffAccount,
  verifyPassword,
} = await import("@/lib/security/account-store");
const { evaluatePassword, validatePasswordStrength } = await import(
  "@/lib/security/password-policy"
);
const {
  DEFAULT_CASHIER_PERMISSIONS,
  OWNER_PERMISSIONS,
  canAccessRoute,
  defaultLandingRoute,
} = await import("@/lib/security/rbac");
const { resetRateLimitsForTest } = await import("@/lib/security/rate-limit");
const { SESSION_COOKIE, encodeSession } = await import(
  "@/lib/security/session-token"
);
const { POST } = await import("@/app/api/ai/chat/route");

describe("Racik RBAC Separate Accounts & Context-Only Onboarding Tests", () => {
  const demoSnapshot = { ...buildDemoSnapshot(), demo: false };

  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    resetAccountStoreForTest();
    resetRateLimitsForTest();
  });

  after(() => {
    rmSync(TEMP_ACCOUNTS_PATH, { force: true });
  });

  it("enforces strict password rules, Argon2id salted hashing, and case-sensitive login verification", () => {
    // Reject weak passwords missing any rule
    assert.equal(validatePasswordStrength("Ab1!").ok, false); // < 8 alphanumeric
    assert.equal(validatePasswordStrength("racik2026#").ok, false); // missing uppercase
    assert.equal(validatePasswordStrength("RACIK2026#").ok, false); // missing lowercase
    assert.equal(validatePasswordStrength("RacikKopi#").ok, false); // missing number
    assert.equal(validatePasswordStrength("Racik2026").ok, false); // missing special
    assert.equal(validatePasswordStrength("Abcd123!").ok, false); // only 7 alphanumeric chars

    // Accept strong password (>= 8 alphanumeric + upper + lower + number + special)
    const okEval = evaluatePassword("Racik#2026");
    assert.equal(okEval.valid, true);
    assert.equal(okEval.strengthLabel, "Kuat");
    assert.equal(validatePasswordStrength("Racik#2026").ok, true);

    // Argon2id + unique random salt per hash
    const h1 = hashPassword("Racik#2026");
    const h2 = hashPassword("Racik#2026");
    assert.ok(h1.startsWith("argon2id$m=65536,t=3,p=1$"));
    assert.notEqual(h1, h2, "Each password hash must use a unique random salt");
    assert.equal(verifyPassword("Racik#2026", h1), true);
    assert.equal(verifyPassword("racik#2026", h1), false, "Password verification must be case-sensitive");

    // Registration rejects weak password
    const weakReg = registerOwnerAccount({
      name: "Budi",
      business: "Kedai Budi",
      email: "budi@weak.id",
      password: "password123",
    });
    assert.equal(weakReg.ok, false);

    // Case-sensitive login enforcement on real account
    assert.equal(authenticateAccount("ayu@racik.id", "racik#2026").ok, false);
    assert.equal(authenticateAccount("ayu@racik.id", "RACIK#2026").ok, false);
    assert.equal(
      authenticateAccount("ayu@racik.id", DEMO_OWNER_PASSWORD).ok,
      true,
    );
  });

  it("authenticates separate Admin and Cashier accounts sharing one store workspaceKey", () => {
    const ownerAuth = authenticateAccount("ayu@racik.id", DEMO_OWNER_PASSWORD);
    assert.equal(ownerAuth.ok, true);
    if (!ownerAuth.ok) return;
    assert.equal(ownerAuth.account.role, "owner");
    assert.equal(ownerAuth.account.workspaceKey, "ayu@racik.id");
    assert.deepEqual(ownerAuth.account.permissions, OWNER_PERMISSIONS);
    assert.equal(
      defaultLandingRoute(
        ownerAuth.account.role,
        ownerAuth.account.permissions,
      ),
      "/dashboard",
    );

    const cashierAuth = authenticateAccount(
      "kasir@racik.id",
      DEMO_CASHIER_PASSWORD,
    );
    assert.equal(cashierAuth.ok, true, JSON.stringify(cashierAuth));
    if (!cashierAuth.ok) return;
    assert.equal(cashierAuth.account.role, "cashier");
    assert.equal(
      cashierAuth.account.workspaceKey,
      ownerAuth.account.workspaceKey,
      "Admin and Cashier must share the exact same store workspaceKey",
    );
    assert.deepEqual(
      cashierAuth.account.permissions,
      DEFAULT_CASHIER_PERMISSIONS,
    );
    assert.equal(
      defaultLandingRoute(
        cashierAuth.account.role,
        cashierAuth.account.permissions,
      ),
      "/kasir",
    );

    // Wrong password rejected
    const badAuth = authenticateAccount("kasir@racik.id", DEMO_OWNER_PASSWORD);
    assert.equal(badAuth.ok, false);
  });

  it("lets Admin create separate Cashier accounts, toggle granular permissions, suspend accounts, and prevents primary-owner lockout", () => {
    const ownerAuth = authenticateAccount("ayu@racik.id", DEMO_OWNER_PASSWORD);
    assert.equal(ownerAuth.ok, true);
    if (!ownerAuth.ok) return;
    const ownerSession = ownerAuth.account;

    // Cashier cannot create accounts
    const cashierAuth = authenticateAccount(
      "kasir@racik.id",
      DEMO_CASHIER_PASSWORD,
    );
    assert.equal(cashierAuth.ok, true);
    if (!cashierAuth.ok) return;
    const deniedCreate = createWorkspaceStaffAccount(cashierAuth.account, {
      name: "Penyusup",
      email: "hacker@racik.id",
      password: "Password#123",
      role: "owner",
    });
    assert.equal(deniedCreate.ok, false);

    // Owner creates a new separate Cashier account with custom permissions
    const created = createWorkspaceStaffAccount(ownerSession, {
      name: "Siti Kasir Malam",
      email: "siti.shift2@racik.id",
      password: "Shift2Pass#9",
      role: "cashier",
      permissions: {
        posCheckout: true,
        posVoidRecent: false,
        viewMenuAndStock: true,
        recordStockOpnameAndWaste: true,
        recordStockPurchase: false,
        viewSalesReport: true,
        useAiOperational: true,
      },
    });
    assert.equal(created.ok, true);

    const roster = listWorkspaceAccounts(ownerSession.workspaceKey);
    assert.equal(roster.length, 3);

    const sitiLogin = authenticateAccount(
      "siti.shift2@racik.id",
      "Shift2Pass#9",
    );
    assert.equal(sitiLogin.ok, true);
    if (!sitiLogin.ok) return;
    assert.equal(sitiLogin.account.role, "cashier");
    assert.equal(sitiLogin.account.workspaceKey, "ayu@racik.id");
    assert.equal(sitiLogin.account.permissions.posVoidRecent, false);
    assert.equal(sitiLogin.account.permissions.recordStockOpnameAndWaste, true);
    assert.equal(sitiLogin.account.permissions.viewSalesReport, true);
    assert.equal(sitiLogin.account.permissions.useAiOperational, true);

    // Primary owner cannot be disabled, demoted, or deleted
    const lockAttempt1 = updateWorkspaceStaffAccount(
      ownerSession,
      "ayu@racik.id",
      { active: false },
    );
    assert.equal(lockAttempt1.ok, false);
    const lockAttempt2 = updateWorkspaceStaffAccount(
      ownerSession,
      "ayu@racik.id",
      { role: "cashier" },
    );
    assert.equal(lockAttempt2.ok, false);
    const lockAttempt3 = deleteWorkspaceStaffAccount(
      ownerSession,
      "ayu@racik.id",
    );
    assert.equal(lockAttempt3.ok, false);

    // Suspending Siti immediately revokes her login
    const suspended = updateWorkspaceStaffAccount(
      ownerSession,
      "siti.shift2@racik.id",
      { active: false },
    );
    assert.equal(suspended.ok, true);
    const suspendedLogin = authenticateAccount(
      "siti.shift2@racik.id",
      "Shift2Pass#9",
    );
    assert.equal(suspendedLogin.ok, false);
  });

  it("enforces route-level RBAC matrix across Owner, default Cashier, and custom Cashier permissions", () => {
    // Owner has full route access
    for (const route of [
      "/dashboard",
      "/kasir",
      "/menu",
      "/stok",
      "/pricing",
      "/laporan",
      "/keuangan",
      "/ai",
      "/pengaturan",
      "/akses",
    ]) {
      assert.equal(canAccessRoute("owner", OWNER_PERMISSIONS, route), true);
    }

    // Default Cashier: /kasir, /menu, /stok, /akses allowed; financial & admin pages blocked
    assert.equal(
      canAccessRoute("cashier", DEFAULT_CASHIER_PERMISSIONS, "/kasir"),
      true,
    );
    assert.equal(
      canAccessRoute("cashier", DEFAULT_CASHIER_PERMISSIONS, "/menu"),
      true,
    );
    assert.equal(
      canAccessRoute("cashier", DEFAULT_CASHIER_PERMISSIONS, "/stok"),
      true,
    );
    assert.equal(
      canAccessRoute("cashier", DEFAULT_CASHIER_PERMISSIONS, "/akses"),
      true,
    );

    for (const restricted of [
      "/dashboard",
      "/pricing",
      "/laporan",
      "/keuangan",
      "/ai",
      "/pengaturan",
    ]) {
      assert.equal(
        canAccessRoute("cashier", DEFAULT_CASHIER_PERMISSIONS, restricted),
        false,
        `Default cashier must not access ${restricted}`,
      );
    }

    // Granting viewSalesReport & useAiOperational unlocks ONLY /laporan and /ai (never /keuangan or /pengaturan)
    const extendedCashier = {
      ...DEFAULT_CASHIER_PERMISSIONS,
      viewSalesReport: true,
      useAiOperational: true,
    };
    assert.equal(canAccessRoute("cashier", extendedCashier, "/laporan"), true);
    assert.equal(canAccessRoute("cashier", extendedCashier, "/ai"), true);
    assert.equal(
      canAccessRoute("cashier", extendedCashier, "/keuangan"),
      false,
    );
    assert.equal(
      canAccessRoute("cashier", extendedCashier, "/pengaturan"),
      false,
    );
    assert.equal(
      canAccessRoute("cashier", extendedCashier, "/dashboard"),
      false,
    );
  });

  it("enforces RBAC on POST /api/ai/chat for Cashier permissions, financial scope isolation, and suspended accounts", async () => {
    // 1. Default cashier (useAiOperational = false) -> 403 FORBIDDEN_ROLE
    const ownerRegistration = registerOwnerAccount({
      name: "Rani Pemilik",
      business: "Warung Rani",
      email: "rani@warung.id",
      password: "RaniWarung#2026",
    });
    assert.equal(ownerRegistration.ok, true);
    if (!ownerRegistration.ok) return;
    const cashierAuth = createWorkspaceStaffAccount(ownerRegistration.account, {
      name: "Kasir Rani",
      email: "kasir@warung-rani.id",
      password: "KasirRani#2026",
      role: "cashier",
    });
    assert.equal(cashierAuth.ok, true);
    if (!cashierAuth.ok) return;

    const defaultCashierToken = encodeSession(cashierAuth.account);
    const blockedRes = await POST(
      new Request("http://localhost:3000/api/ai/chat", {
        method: "POST",
        headers: {
        Origin: "http://localhost:3000",
        Host: "localhost:3000",
          "Content-Type": "application/json",
          Cookie: `${SESSION_COOKIE}=${defaultCashierToken}`,
        },
        body: JSON.stringify({
          question: "Bahan apa yang kritis hari ini?",
          snapshot: demoSnapshot,
        }),
      }),
    );
    assert.equal(blockedRes.status, 403, await blockedRes.clone().text());
    assert.equal(
      ((await blockedRes.json()) as Record<string, unknown>).code,
      "FORBIDDEN_ROLE",
    );

    // 2. Owner enables useAiOperational for kasir@racik.id
    const ownerAuth = ownerRegistration;
    updateWorkspaceStaffAccount(ownerAuth.account, "kasir@warung-rani.id", {
      permissions: {
        ...DEFAULT_CASHIER_PERMISSIONS,
        useAiOperational: true,
      },
    });

    // Operational stock question now succeeds (200)
    const allowedOpRes = await POST(
      new Request("http://localhost:3000/api/ai/chat", {
        method: "POST",
        headers: {
        Origin: "http://localhost:3000",
        Host: "localhost:3000",
          "Content-Type": "application/json",
          Cookie: `${SESSION_COOKIE}=${defaultCashierToken}`,
        },
        body: JSON.stringify({
          question: "Bahan baku apa yang kritis hari ini?",
          snapshot: demoSnapshot,
        }),
      }),
    );
    assert.equal(allowedOpRes.status, 200);

    // Financial SAK EMKM / Laba Bersih / Neraca / Margin question is still blocked (403 FORBIDDEN_FINANCIAL_SCOPE)
    const finProbeRes = await POST(
      new Request("http://localhost:3000/api/ai/chat", {
        method: "POST",
        headers: {
        Origin: "http://localhost:3000",
        Host: "localhost:3000",
          "Content-Type": "application/json",
          Cookie: `${SESSION_COOKIE}=${defaultCashierToken}`,
        },
        body: JSON.stringify({
          question: "Berapa laba bersih, neraca SAK EMKM, dan batas prive pemilik?",
          snapshot: demoSnapshot,
        }),
      }),
    );
    assert.equal(finProbeRes.status, 403);
    assert.equal(
      ((await finProbeRes.json()) as Record<string, unknown>).code,
      "FORBIDDEN_FINANCIAL_SCOPE",
    );

    // 3. Suspended cashier session cookie is immediately rejected with 401
    updateWorkspaceStaffAccount(ownerAuth.account, "kasir@warung-rani.id", {
      active: false,
    });
    const suspendedRes = await POST(
      new Request("http://localhost:3000/api/ai/chat", {
        method: "POST",
        headers: {
        Origin: "http://localhost:3000",
        Host: "localhost:3000",
          "Content-Type": "application/json",
          Cookie: `${SESSION_COOKIE}=${defaultCashierToken}`,
        },
        body: JSON.stringify({
          question: "Bahan baku apa yang kritis hari ini?",
          snapshot: demoSnapshot,
        }),
      }),
    );
    assert.equal(suspendedRes.status, 401);
  });

  it("stores onboarding business description strictly as context (0 stock, 0 menus, 0 journals) and powers recipe recommendations", () => {
    // Register a brand new owner workspace
    const reg = registerOwnerAccount({
      name: "Dina Putri",
      business: "Dina Artisan Bakery",
      email: "dina@bakery.id",
      password: "BakeryArt#26",
    });
    assert.equal(reg.ok, true);

    const story =
      "Saya mengelola bakery rumahan di Bandung yang fokus jual croissant butter, brownies fudgy, dan kopi susu gula aren, buka 07.00–20.00 dengan 3 karyawan untuk take away dan ojol.";
    const analyzed = analyzeStory(story);
    const seed = buildSeed(analyzed, {
      name: "Dina Artisan Bakery",
      owner: "Dina Putri",
      settings: demoSettings,
    });

    // Seed MUST NOT pre-populate menus, stock, or opening capital
    assert.equal(seed.menus.length, 0);
    assert.equal(seed.ingredients.length, 0);
    assert.deepEqual(seed.recipes, {});
    assert.equal(seed.ownerTransactions.length, 0);
    assert.equal(seed.openingCapital, 0);
    assert.ok(seed.businessContext);
    assert.equal(seed.businessContext?.presetKey, "bakery");
    assert.equal(seed.businessContext?.city, "Bandung");
    assert.equal(seed.businessContext?.employees, 3);

    // Building StoreSnapshot from onboarding seed keeps store 100% clean (zero fake numbers)
    const snap = buildSnapshotFromOnboarding(seed);
    assert.equal(snap.demo, false);
    assert.equal(snap.menus.length, 0);
    assert.equal(snap.ingredients.length, 0);
    assert.equal(snap.sales.length, 0);
    assert.equal(snap.purchases.length, 0);
    assert.equal(snap.movements.length, 0);
    assert.equal(snap.journals.length, 0);
    assert.equal(snap.ownerTransactions.length, 0);
    assert.equal(snap.businessContext?.story, story);

    // Context recommendations surface story-matched menus (including cross-preset "Es Kopi Susu Gula Aren"!)
    const menuRecs = getRecommendedMenusForContext(
      snap.businessContext,
      snap.settings.category,
      [],
    );
    assert.ok(menuRecs.length >= 5);
    const recNames = menuRecs.map((m) => m.name);
    assert.ok(recNames.includes("Croissant Butter"));
    assert.ok(recNames.includes("Brownies Fudgy"));
    assert.ok(
      recNames.includes("Es Kopi Susu Gula Aren"),
      "Story mentioning kopi susu gula aren should surface cross-preset menu recommendation",
    );

    // Already added menus are excluded from recommendations
    const filteredRecs = getRecommendedMenusForContext(
      snap.businessContext,
      snap.settings.category,
      ["Croissant Butter"],
    );
    assert.equal(
      filteredRecs.some((m) => m.name === "Croissant Butter"),
      false,
    );

    // Recipe ingredient recommendations provide realistic dosages without mutating snapshot
    const croissantIngRecs = getRecommendedIngredientsForMenu(
      "Croissant Butter",
      "Pastry",
      snap.businessContext,
    );
    assert.equal(croissantIngRecs.matchedMenuName, "Croissant Butter");
    assert.ok(
      croissantIngRecs.ingredients.some(
        (i) => i.name.toLowerCase().includes("tepung") && i.qtyUsage > 0,
      ),
    );
    assert.ok(
      croissantIngRecs.ingredients.some(
        (i) => i.name.toLowerCase().includes("butter") && i.qtyUsage > 0,
      ),
    );
    // Snapshot remains completely untouched
    assert.equal(snap.ingredients.length, 0);
    assert.equal(snap.menus.length, 0);
  });

  it("prevents Cashier AI fallback financial leakage, revokes deleted account sessions, and prevents login account enumeration", async () => {
    const ownerAuth = registerOwnerAccount({
      name: "Tono Pemilik",
      business: "Kedai Tono",
      email: "tono@kedaitono.id",
      password: "TonoKedai#2026",
    });
    assert.equal(ownerAuth.ok, true);
    if (!ownerAuth.ok) return;

    // 1. Login error message must be identical for unknown email vs wrong password (anti-enumeration)
    const unknownRes = authenticateAccount("tidak.ada@racik.id", "Sembarang#2026");
    const wrongPassRes = authenticateAccount("ayu@racik.id", "SalahSandi#2026");
    assert.equal(unknownRes.ok, false);
    assert.equal(wrongPassRes.ok, false);
    if (!unknownRes.ok && !wrongPassRes.ok) {
      assert.equal(
        unknownRes.error,
        wrongPassRes.error,
        "Unknown email and wrong password must return the same neutral error message",
      );
    }

    // 2. Create a cashier with useAiOperational = true
    const created = createWorkspaceStaffAccount(ownerAuth.account, {
      name: "Bima Kasir",
      email: "bima.kasir@racik.id",
      password: "BimaPass#2026",
      role: "cashier",
      permissions: {
        ...DEFAULT_CASHIER_PERMISSIONS,
        useAiOperational: true,
      },
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    const bimaToken = encodeSession(created.account);

    // 2a. Greeting ("Halo") must NOT leak Owner Laba bersih / Margin / Saldo kas / get_cashflow
    const greetRes = await POST(
      new Request("http://localhost:3000/api/ai/chat", {
        method: "POST",
        headers: {
        Origin: "http://localhost:3000",
        Host: "localhost:3000",
          "Content-Type": "application/json",
          Cookie: `${SESSION_COOKIE}=${bimaToken}`,
        },
        body: JSON.stringify({ question: "Halo", snapshot: demoSnapshot }),
      }),
    );
    assert.equal(greetRes.status, 200);
    const greetJson = (await greetRes.json()) as {
      answer: string;
      toolsUsed: string[];
      rawResults?: Array<{ tool: string; data: unknown }>;
    };
    assert.equal(
      greetJson.toolsUsed.includes("get_cashflow"),
      false,
      "Cashier greeting must never execute get_cashflow",
    );
    assert.equal(
      /laba bersih|saldo kas|margin/i.test(greetJson.answer),
      false,
      "Cashier greeting must never leak net profit, margin, or cash balance",
    );

    // 2b. Paraphrased profit/valuation queries must be blocked for Cashier (403)
    for (const q of [
      "Menu apa yang paling untung bulan ini?",
      "Berapa valuasi stok persediaan toko?",
      "Simulasi harga susu naik 10%",
    ]) {
      const res = await POST(
        new Request("http://localhost:3000/api/ai/chat", {
          method: "POST",
          headers: {
        Origin: "http://localhost:3000",
        Host: "localhost:3000",
            "Content-Type": "application/json",
            Cookie: `${SESSION_COOKIE}=${bimaToken}`,
          },
          body: JSON.stringify({ question: q, snapshot: demoSnapshot }),
        }),
      );
      assert.equal(
        res.status,
        403,
        `Cashier must be blocked (403) for financial query: ${q}`,
      );
    }

    // 2c. Operational peak-hour query succeeds (200) AND strips financial metrics from rawResults
    const peakRes = await POST(
      new Request("http://localhost:3000/api/ai/chat", {
        method: "POST",
        headers: {
        Origin: "http://localhost:3000",
        Host: "localhost:3000",
          "Content-Type": "application/json",
          Cookie: `${SESSION_COOKIE}=${bimaToken}`,
        },
        body: JSON.stringify({
          question: "Jam berapa kedai paling ramai?",
          snapshot: demoSnapshot,
        }),
      }),
    );
    assert.equal(peakRes.status, 200);
    const peakText = await peakRes.text();
    assert.equal(peakText.includes("totalCogs"), false, "Cashier rawResults must strip totalCogs");
    assert.equal(
      peakText.includes("totalGrossProfit"),
      false,
      "Cashier rawResults must strip totalGrossProfit",
    );
    assert.equal(peakText.includes("netRevenue"), false, "Cashier rawResults must strip netRevenue");

    // 3. Deleting the Cashier account immediately revokes their existing signed session cookie
    const deleted = deleteWorkspaceStaffAccount(
      ownerAuth.account,
      "bima.kasir@racik.id",
    );
    assert.equal(deleted.ok, true);

    const revokedRes = await POST(
      new Request("http://localhost:3000/api/ai/chat", {
        method: "POST",
        headers: {
        Origin: "http://localhost:3000",
        Host: "localhost:3000",
          "Content-Type": "application/json",
          Cookie: `${SESSION_COOKIE}=${bimaToken}`,
        },
        body: JSON.stringify({
          question: "Bahan baku apa yang kritis hari ini?",
          snapshot: demoSnapshot,
        }),
      }),
    );
    assert.equal(
      revokedRes.status,
      401,
      "Deleted staff account cookie must be rejected immediately with 401",
    );
  });
});
