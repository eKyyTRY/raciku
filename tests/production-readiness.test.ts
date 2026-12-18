import * as nodeModule from "node:module";
import { existsSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

const TEMP_ACCOUNTS_PATH = path.join(
  os.tmpdir(),
  `racik-prod-test-accounts-${process.pid}-${Date.now()}.json`,
);
const TEMP_WORKSPACES_DIR = path.join(
  os.tmpdir(),
  `racik-prod-test-workspaces-${process.pid}-${Date.now()}`,
);
process.env.RACIK_ACCOUNTS_FILE = TEMP_ACCOUNTS_PATH;
process.env.RACIK_WORKSPACES_DIR = TEMP_WORKSPACES_DIR;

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

const { buildDemoSnapshot } = await import("@/lib/engines/index");
const {
  createWorkspaceStaffAccount,
  registerOwnerAccount,
  resetAccountStoreForTest,
  syncAccountStoreWithSupabase,
} = await import("@/lib/security/account-store");
const {
  checkAiRateAndQuotaDistributed,
  checkAuthRateLimitDistributed,
  resetRateLimitsForTest,
} = await import("@/lib/security/rate-limit");
const {
  getProductionReadinessStatus,
  getSessionSecret,
} = await import("@/lib/security/server-env");
const { SESSION_COOKIE, encodeSession } = await import(
  "@/lib/security/session-token"
);
const { GET: healthGet } = await import("@/app/api/health/route");
const { GET: snapshotGet, PUT: snapshotPut } = await import(
  "@/app/api/workspace/snapshot/route"
);

describe("Racik Production Readiness (Secrets, Health, Distributed Rate-Limit, Cross-Device Sync)", () => {
  const prevEnv = {
    SESSION_SECRET: process.env.SESSION_SECRET,
    RACIK_REQUIRE_PROD_SECRETS: process.env.RACIK_REQUIRE_PROD_SECRETS,
    SUPABASE_URL: process.env.SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_PORT: process.env.SMTP_PORT,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASSWORD: process.env.SMTP_PASSWORD,
    SMTP_FROM: process.env.SMTP_FROM,
    NEXT_PUBLIC_HCAPTCHA_SITE_KEY: process.env.NEXT_PUBLIC_HCAPTCHA_SITE_KEY,
    HCAPTCHA_SECRET_KEY: process.env.HCAPTCHA_SECRET_KEY,
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  };
  const prevFetch = globalThis.fetch;

  beforeEach(() => {
    delete process.env.SESSION_SECRET;
    delete process.env.RACIK_REQUIRE_PROD_SECRETS;
    delete process.env.SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_PORT;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASSWORD;
    delete process.env.SMTP_FROM;
    delete process.env.NEXT_PUBLIC_HCAPTCHA_SITE_KEY;
    delete process.env.HCAPTCHA_SECRET_KEY;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.GEMINI_API_KEY;
    resetAccountStoreForTest();
    resetRateLimitsForTest();
  });

  afterEach(() => {
    globalThis.fetch = prevFetch;
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v !== undefined) process.env[k] = v;
      else delete process.env[k];
    }
    resetRateLimitsForTest();
  });

  after(() => {
    rmSync(TEMP_ACCOUNTS_PATH, { force: true });
    rmSync(TEMP_WORKSPACES_DIR, { recursive: true, force: true });
  });

  it("enforces >= 32 char SESSION_SECRET in strict production mode and exposes safe /api/health metadata", async () => {
    process.env.RACIK_REQUIRE_PROD_SECRETS = "true";
    assert.throws(
      () => getSessionSecret(),
      /SESSION_SECRET/,
      "Missing SESSION_SECRET must throw in strict production mode",
    );

    process.env.SESSION_SECRET = "too-short-secret-1234";
    assert.throws(
      () => getSessionSecret(),
      /32/,
      "Short SESSION_SECRET (< 32 chars) must throw in strict production mode",
    );

    const strongSecret = "prod-super-strong-hmac-secret-key-2026-abcdef123456";
    process.env.SESSION_SECRET = strongSecret;
    process.env.SUPABASE_URL = "https://mock-proj.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "mock-supabase-server-key";
    process.env.SMTP_HOST = "smtp.example.test";
    process.env.SMTP_PORT = "587";
    process.env.SMTP_USER = "mailer@example.test";
    process.env.SMTP_PASSWORD = "mock-mailer-password";
    process.env.SMTP_FROM = "Racik <mailer@example.test>";
    process.env.NEXT_PUBLIC_HCAPTCHA_SITE_KEY = "mock-captcha-site-key";
    process.env.HCAPTCHA_SECRET_KEY = "mock-captcha-secret-key";
    process.env.UPSTASH_REDIS_REST_URL = "https://mock-redis.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "mock-upstash-token";
    assert.equal(getSessionSecret(), strongSecret);

    const status = getProductionReadinessStatus();
    assert.equal(status.sessionSecretConfigured, true);
    assert.equal(status.supabaseConfigured, true);
    assert.equal(status.smtpConfigured, true);
    assert.equal(status.captchaConfigured, true);
    assert.equal(status.redisConfigured, true);
    assert.equal(status.ready, true);
    assert.equal(
      JSON.stringify(status).includes(strongSecret),
      false,
      "Readiness status must never contain raw secret values",
    );

    const healthRes = await healthGet();
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get("Cache-Control"), "no-store");
    const healthText = await healthRes.text();
    assert.equal(healthText.includes(strongSecret), false);
    const healthJson = JSON.parse(healthText) as Record<string, unknown>;
    assert.equal(healthJson.status, "ok");
  });

  it("uses Upstash Redis REST pipeline when configured and falls back cleanly on Redis outage", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://mock-redis.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "mock-upstash-token";

    let redisCalls = 0;
    let minuteCount = 0;
    globalThis.fetch = (async (url) => {
      assert.ok(String(url).startsWith("https://mock-redis.upstash.io/pipeline"));
      redisCalls += 1;
      minuteCount += 1;
      return new Response(
        JSON.stringify([
          { result: minuteCount }, // minute INCR
          { result: 1 }, // minute EXPIRE
          { result: minuteCount }, // daily requests INCR
          { result: 1 }, // daily EXPIRE
          { result: minuteCount * 100 }, // daily tokens INCRBY
          { result: 1 }, // tokens EXPIRE
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const r1 = await checkAiRateAndQuotaDistributed("user:owner@toko.id", 100, {
      rpm: 2,
      dailyRequests: 10,
      dailyTokens: 10_000,
    });
    const r2 = await checkAiRateAndQuotaDistributed("user:owner@toko.id", 100, {
      rpm: 2,
      dailyRequests: 10,
      dailyTokens: 10_000,
    });
    const r3 = await checkAiRateAndQuotaDistributed("user:owner@toko.id", 100, {
      rpm: 2,
      dailyRequests: 10,
      dailyTokens: 10_000,
    });

    assert.equal(redisCalls, 3);
    assert.equal(r1.allowed, true);
    assert.equal(r2.allowed, true);
    assert.equal(r3.allowed, false);
    assert.equal(r3.reason, "rate_limit");

    // Simulate Redis outage -> graceful fallback to local in-memory limiter
    globalThis.fetch = (async () => {
      throw new Error("Redis connection refused");
    }) as typeof fetch;
    const authRes = await checkAuthRateLimitDistributed("login:email:a@b.id", 5);
    assert.equal(authRes.allowed, true);
  });

  it("syncs workspace snapshot across Owner & Cashier devices, isolates tenants, and blocks Cashier escalation on Owner fields", async () => {
    // 1. Unauthenticated requests rejected with 401
    const unauthGet = await snapshotGet(
      new Request("http://localhost:3000/api/workspace/snapshot"),
    );
    assert.equal(unauthGet.status, 401);

    // 2. Register Owner A + Cashier A + separate Owner B
    const ownerA = registerOwnerAccount({
      name: "Sari Pemilik",
      business: "Warung Sari",
      email: "sari@warung.id",
      password: "WarungSari#26",
    });
    assert.equal(ownerA.ok, true);
    if (!ownerA.ok) return;

    const cashierA = createWorkspaceStaffAccount(ownerA.account, {
      name: "Dedi Kasir",
      email: "dedi@warung.id",
      password: "DediKasir#26",
      role: "cashier",
    });
    assert.equal(cashierA.ok, true);
    if (!cashierA.ok) return;

    const ownerB = registerOwnerAccount({
      name: "Tono Lain",
      business: "Bakso Tono",
      email: "tono@bakso.id",
      password: "BaksoTono#26",
    });
    assert.equal(ownerB.ok, true);
    if (!ownerB.ok) return;

    const tokenOwnerA = encodeSession(ownerA.account);
    const tokenCashierA = encodeSession(cashierA.account);
    const tokenOwnerB = encodeSession(ownerB.account);

    // 3. Owner A uploads workspace snapshot
    const baseSnap = buildDemoSnapshot();
    const snapA = {
      ...baseSnap,
      demo: false,
      settings: { ...baseSnap.settings, name: "Warung Sari Asli", targetMargin: 62 },
    };

    const putOwnerRes = await snapshotPut(
      new Request("http://localhost:3000/api/workspace/snapshot", {
        method: "PUT",
        headers: {
        Origin: "http://localhost:3000",
        Host: "localhost:3000",
          "Content-Type": "application/json",
          Cookie: `${SESSION_COOKIE}=${tokenOwnerA}`,
        },
        body: JSON.stringify({ snapshot: snapA, expectedUpdatedAt: null }),
      }),
    );
    assert.equal(putOwnerRes.status, 200, await putOwnerRes.clone().text());
    const savedOwner = (await putOwnerRes.json()) as { updatedAt: string };

    // 4. Cashier A on another device fetches GET /api/workspace/snapshot -> sees Warung Sari Asli!
    const getCashierRes = await snapshotGet(
      new Request("http://localhost:3000/api/workspace/snapshot", {
        headers: {
        Origin: "http://localhost:3000",
        Host: "localhost:3000", Cookie: `${SESSION_COOKIE}=${tokenCashierA}` },
      }),
    );
    assert.equal(getCashierRes.status, 200);
    const getCashierJson = (await getCashierRes.json()) as {
      snapshot: typeof snapA | null;
    };
    assert.equal(getCashierJson.snapshot?.settings.name, "Warung Sari Asli");

    // 5. Owner B (different workspace) MUST NOT see Owner A's snapshot
    const getOwnerBRes = await snapshotGet(
      new Request("http://localhost:3000/api/workspace/snapshot", {
        headers: {
        Origin: "http://localhost:3000",
        Host: "localhost:3000", Cookie: `${SESSION_COOKIE}=${tokenOwnerB}` },
      }),
    );
    assert.equal(getOwnerBRes.status, 200);
    const getOwnerBJson = (await getOwnerBRes.json()) as {
      snapshot: typeof snapA | null;
    };
    assert.equal(getOwnerBJson.snapshot, null);

    // 6. Cashier A attempts to tamper with Owner-only settings & expenses during PUT
    const tamperedSnap = {
      ...snapA,
      settings: { ...snapA.settings, name: "HACKED BY CASHIER", targetMargin: 1 },
      expenses: [
        ...snapA.expenses,
        {
          id: "exp-fake",
          title: "Fake Expense",
          category: "Lainnya",
          amount: 99_000_000,
          paymentMethod: "Tunai",
          occurredAt: new Date().toISOString(),
        },
      ],
    };

    const putCashierRes = await snapshotPut(
      new Request("http://localhost:3000/api/workspace/snapshot", {
        method: "PUT",
        headers: {
        Origin: "http://localhost:3000",
        Host: "localhost:3000",
          "Content-Type": "application/json",
          Cookie: `${SESSION_COOKIE}=${tokenCashierA}`,
        },
        body: JSON.stringify({ snapshot: tamperedSnap, expectedUpdatedAt: savedOwner.updatedAt }),
      }),
    );
    assert.equal(putCashierRes.status, 200);

    // Verify server preserved authoritative Owner fields (settings & expenses)
    const verifyRes = await snapshotGet(
      new Request("http://localhost:3000/api/workspace/snapshot", {
        headers: {
        Origin: "http://localhost:3000",
        Host: "localhost:3000", Cookie: `${SESSION_COOKIE}=${tokenOwnerA}` },
      }),
    );
    const verifyJson = (await verifyRes.json()) as { snapshot: typeof snapA };
    assert.equal(verifyJson.snapshot.settings.name, "Warung Sari Asli");
    assert.equal(verifyJson.snapshot.settings.targetMargin, 62);
    assert.equal(verifyJson.snapshot.expenses.length, snapA.expenses.length);
  });

  it("hydrates accounts from Supabase PostgREST when SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY are configured", async () => {
    process.env.SUPABASE_URL = "https://mock-proj.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "sb_secret_mock_service_role_key_12345";

    let calledSupabase = false;
    globalThis.fetch = (async (url, init) => {
      calledSupabase = true;
      assert.ok(String(url).includes("/rest/v1/racik_accounts"));
      const headers = init?.headers as Record<string, string>;
      assert.equal(headers.apikey, "sb_secret_mock_service_role_key_12345");
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const synced = await syncAccountStoreWithSupabase();
    assert.equal(calledSupabase, true);
    assert.equal(synced.ok, true);
  });
});
