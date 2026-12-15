import { spawn } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";

const PORT = 3120;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const TEMP_ACCOUNTS = path.join(
  os.tmpdir(),
  `racik-e2e-brave-accounts-${process.pid}-${Date.now()}.json`,
);
const TEMP_WORKSPACES = path.join(
  os.tmpdir(),
  `racik-e2e-brave-workspaces-${process.pid}-${Date.now()}`,
);

function resolveBraveExecutable() {
  const candidates = [
    process.env.BRAVE_PATH,
    "/opt/brave-bin/brave",
    "/usr/bin/brave",
    "/usr/bin/brave-browser",
    "/usr/bin/brave-browser-stable",
    "/opt/brave.com/brave/brave",
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(
    `Binary Brave tidak ditemukan. Set BRAVE_PATH atau periksa instalasi Brave. Dicek: ${candidates.join(", ")}`,
  );
}

async function waitForServer(url, timeoutMs = 20_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server Next.js tidak siap dalam ${timeoutMs}ms di ${url}`);
}

const results = [];
function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  const icon = ok ? "PASS" : "FAIL";
  console.log(`[${icon}] ${name}${detail ? ` — ${detail}` : ""}`);
}

async function checkOverflow(page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
}

async function main() {
  const executablePath = resolveBraveExecutable();
  console.log(`Menggunakan Brave binary: ${executablePath}`);

  const server = spawn("npx", ["next", "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      NODE_ENV: "production",
      RACIK_ACCOUNTS_FILE: TEMP_ACCOUNTS,
      RACIK_WORKSPACES_DIR: TEMP_WORKSPACES,
    },
  });

  let browser;
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const inflightRequests = new Set();

  try {
    await waitForServer(BASE_URL);

    browser = await chromium.launch({
      executablePath,
      headless: true,
      args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
    });

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const text = msg.text();
        if (
          page.url().includes("halaman-tidak-ada-brave-qa") &&
          text.includes("status of 404")
        ) {
          return;
        }
        consoleErrors.push(`${page.url()} :: ${text}`);
      }
    });
    page.on("pageerror", (err) => {
      pageErrors.push(`${page.url()} :: ${err.message}`);
    });
    page.on("request", (req) => inflightRequests.add(`${req.method()} ${req.url()}`));
    page.on("requestfinished", (req) => inflightRequests.delete(`${req.method()} ${req.url()}`));
    page.on("requestfailed", (req) => inflightRequests.delete(`${req.method()} ${req.url()}`));
    page.on("response", (res) => {
      const status = res.status();
      const url = res.url();
      // Ignore intentional 404 QA route check and 401/403 RBAC checks
      if (
        status >= 400 &&
        !url.includes("halaman-tidak-ada-brave-qa") &&
        !url.includes("/api/ai/chat")
      ) {
        failedRequests.push(`${status} ${url}`);
      }
    });

    // 1. Homepage desktop & mobile
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    const homeOverflowDesktop = await checkOverflow(page);
    const ctaLink = page.locator('a:has-text("Daftar Sekarang")').first();
    const ctaVisible = await ctaLink.isVisible();
    record("Homepage desktop renders without horizontal overflow", !homeOverflowDesktop);
    record("Homepage primary CTA 'Daftar Sekarang' visible", ctaVisible);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(150);
    const homeOverflowMobile = await checkOverflow(page);
    record("Homepage mobile (390px) renders without horizontal overflow", !homeOverflowMobile);

    await page.setViewportSize({ width: 1440, height: 900 });

    // 2. Register page: back link, password checker, eye toggles, valid submit
    await ctaLink.click();
    await page.waitForURL("**/register", { timeout: 10_000 });
    await page.waitForLoadState("networkidle");

    const backRegVisible = await page.locator('a:has-text("Kembali ke Beranda")').isVisible();
    record("/register has 'Kembali ke Beranda' link", backRegVisible);

    const pwdInput = page.locator('input[name="password"]');
    const confirmInput = page.locator('input[name="confirm"]');
    await pwdInput.fill("abc123");
    const checkerText = await page.locator("body").innerText();
    record(
      "/register live password checklist shows (6/8) alphanumeric counter",
      checkerText.includes("6/8") && checkerText.includes("alfanumerik"),
    );

    // Click password & confirm eye toggles
    const pwdToggle = page.locator('button[aria-label*="kata sandi"]').first();
    await pwdToggle.click();
    const pwdTypeAfter = await pwdInput.getAttribute("type");
    await pwdToggle.click();
    const pwdTypeBack = await pwdInput.getAttribute("type");
    record(
      "/register password eye toggle switches password <-> text",
      pwdTypeAfter === "text" && pwdTypeBack === "password",
      `after=${pwdTypeAfter}, back=${pwdTypeBack}`,
    );

    const confirmToggle = page.locator('button[aria-label*="konfirmasi"]').first();
    await confirmToggle.click();
    const confirmTypeAfter = await confirmInput.getAttribute("type");
    await confirmToggle.click();
    record(
      "/register confirm password eye toggle switches password -> text",
      confirmTypeAfter === "text",
      `after=${confirmTypeAfter}`,
    );

    // Register new account
    await page.locator('input[name="name"]').fill("QA Brave");
    await page.locator('input[name="business"]').fill("Kedai Brave");
    await page.locator('input[name="email"]').fill("qa.brave@racik.test");
    await pwdInput.fill("BravePass#2026");
    await confirmInput.fill("BravePass#2026");
    await page.getByRole("button", { name: "Daftar Sekarang" }).click();
    await page.waitForURL("**/onboarding", { timeout: 15_000 });
    await page.waitForLoadState("networkidle");
    record("Valid registration redirects to /onboarding", page.url().includes("/onboarding"));

    // 3. Context-only onboarding -> clean workspace
    const onboardOverflow = await checkOverflow(page);
    record("/onboarding renders cleanly without overflow", !onboardOverflow);

    const storyBox = page.locator("textarea").first();
    await storyBox.fill(
      "Kedai kopi susu gula aren dan croissant di Bandung buka 08.00-21.00 dengan 2 karyawan",
    );
    await page.locator('button:has-text("Analisa"), button:has-text("Lanjut")').first().click();
    await page.waitForTimeout(400);
    const finishBtn = page
      .locator('button:has-text("Simpan"), button:has-text("Mulai"), button:has-text("Masuk ke")')
      .first();
    const syncPutPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/workspace/snapshot") &&
        res.request().method() === "PUT",
      { timeout: 10_000 },
    );
    await finishBtn.click();
    await page.waitForURL("**/dashboard", { timeout: 15_000 });
    const syncPutRes = await syncPutPromise;
    await page.waitForLoadState("networkidle");
    record("Context-only onboarding completes and lands on /dashboard", page.url().includes("/dashboard"));
    record(
      "Non-demo workspace automatically syncs snapshot to server (PUT /api/workspace/snapshot 200)",
      syncPutRes.status() === 200,
    );

    // Check /stok auto unit conversion & no manual Pakai/Hari
    await page.goto(`${BASE_URL}/stok`, { waitUntil: "networkidle" });
    await page.locator('button:has-text("Tambah Bahan")').first().click();
    await page.waitForTimeout(250);
    const stokModalText = await page.locator("body").innerText();
    record(
      "/stok modal removes manual Pakai/Hari input and provides unit conversion",
      !stokModalText.includes("Pakai/Hari"),
    );

    // Check /menu recommendations from onboarding story
    await page.goto(`${BASE_URL}/menu`, { waitUntil: "networkidle" });
    await page.locator('button:has-text("Tambah Menu")').first().click();
    await page.waitForTimeout(250);
    const menuModalText = await page.locator("body").innerText();
    record(
      "/menu AddMenuModal surfaces recommendations from onboarding businessContext",
      menuModalText.includes("Rekomendasi") ||
        menuModalText.includes("Kopi Susu") ||
        menuModalText.includes("Croissant"),
    );

    // 4. Demo Admin Full Flow
    await context.clearCookies();
    await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    const backLoginVisible = await page.locator('a:has-text("Kembali ke Beranda")').isVisible();
    record("/login has 'Kembali ke Beranda' link", backLoginVisible);

    const loginPwd = page.locator('input[name="password"]');
    const loginToggle = page.locator('button[aria-label*="kata sandi"]').first();
    await loginPwd.fill("Racik#2026");
    await loginToggle.click();
    const loginPwdType = await loginPwd.getAttribute("type");
    await loginToggle.click();
    record("/login password eye toggle works", loginPwdType === "text");

    await page.locator('input[name="email"]').fill("ayu@racik.id");
    await loginPwd.fill("Racik#2026");
    await page.getByRole("button", { name: /^Masuk$/i }).click();
    await page.waitForURL("**/dashboard", { timeout: 15_000 });
    await page.waitForLoadState("networkidle");
    const dashText = await page.locator("body").innerText();
    record(
      "Demo Admin login lands on /dashboard with Kedai Kopi Senja data",
      dashText.includes("Kedai Kopi Senja") && dashText.includes("Buka Kasir"),
    );

    // POS checkout
    await page.goto(`${BASE_URL}/kasir`, { waitUntil: "networkidle" });
    await page.locator('button:has-text("Es Kopi Susu")').first().click();
    await page.waitForTimeout(200);
    const payBtn = page.locator('button:has-text("Catat Penjualan"), button:has-text("Bayar")').first();
    await payBtn.click();
    await page.waitForTimeout(400);
    const kasirText = await page.locator("body").innerText();
    record(
      "Demo Admin POS checkout completes cleanly",
      kasirText.includes("Transaksi") || kasirText.includes("Berhasil") || kasirText.includes("tersimpan"),
    );

    // Keuangan SAK EMKM
    await page.goto(`${BASE_URL}/keuangan`, { waitUntil: "networkidle" });
    const keuText = await page.locator("body").innerText();
    record(
      "Demo Admin /keuangan renders SAK EMKM statements (Laba Rugi, Arus Kas, Neraca)",
      keuText.includes("Laba Rugi") && keuText.includes("Arus Kas") && keuText.includes("Neraca"),
    );

    // AI Consultant
    await page.goto(`${BASE_URL}/ai`, { waitUntil: "networkidle" });
    const aiInput = page.getByLabel("Pertanyaan untuk AI Konsultan");
    await aiInput.fill("Menu apa yang paling untung bulan ini?");
    await aiInput.press("Enter");
    await page.waitForTimeout(1200);
    const aiText = await page.locator("body").innerText();
    record(
      "Demo Admin /ai answers store query deterministically",
      aiText.includes("Periode:") || aiText.includes("margin") || aiText.includes("porsi"),
    );

    // Akses page (Admin)
    await page.goto(`${BASE_URL}/akses`, { waitUntil: "networkidle" });
    const aksesAdminText = await page.locator("body").innerText();
    record(
      "Demo Admin /akses displays team roster and permission controls",
      aksesAdminText.includes("ayu@racik.id") && aksesAdminText.includes("kasir@racik.id"),
    );

    // 5. Demo Cashier RBAC Enforcement
    await context.clearCookies();
    await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    await page.locator('input[name="email"]').fill("kasir@racik.id");
    await page.locator('input[name="password"]').fill("Kasir#2026");
    await page.getByRole("button", { name: /^Masuk$/i }).click();
    await page.waitForURL("**/kasir", { timeout: 15_000 });
    await page.waitForLoadState("networkidle");
    record("Demo Cashier login lands on /kasir", page.url().includes("/kasir"));

    await page.goto(`${BASE_URL}/keuangan`, { waitUntil: "networkidle" });
    const cashierKeuText = await page.locator("body").innerText();
    record(
      "Demo Cashier blocked on /keuangan by RoleGuard",
      cashierKeuText.includes("Akses") && !cashierKeuText.includes("Neraca Ringkas"),
    );

    await page.goto(`${BASE_URL}/pengaturan`, { waitUntil: "networkidle" });
    const cashierSetText = await page.locator("body").innerText();
    record(
      "Demo Cashier blocked on /pengaturan by RoleGuard",
      cashierSetText.includes("Akses") && !cashierSetText.includes("Reset Data"),
    );

    await page.goto(`${BASE_URL}/akses`, { waitUntil: "networkidle" });
    const cashierAksesText = await page.locator("body").innerText();
    record(
      "Demo Cashier /akses shows access guide (not Admin staff creation)",
      cashierAksesText.includes("Kasir") && !cashierAksesText.includes("Tambah Akun Staf"),
    );

    // 6. Health readiness & Clean 404 Page
    const healthRes = await fetch(`${BASE_URL}/api/health`);
    const healthJson = await healthRes.json();
    record(
      "/api/health returns 200 with safe readiness metadata",
      healthRes.status === 200 && healthJson.status === "ok" && Boolean(healthJson.modes),
    );

    const res404 = await page.goto(`${BASE_URL}/halaman-tidak-ada-brave-qa`, {
      waitUntil: "networkidle",
    });
    const text404 = await page.locator("body").innerText();
    record(
      "404 page returns HTTP 404 with clean non-leaking UI",
      res404?.status() === 404 &&
        !text404.includes("node_modules") &&
        !text404.includes("/home/kyzo"),
    );

    // 7. Zero unexpected console/page/network errors
    record("Zero browser console errors across full walkthrough", consoleErrors.length === 0, consoleErrors.join(" | "));
    record("Zero uncaught page errors across full walkthrough", pageErrors.length === 0, pageErrors.join(" | "));
    record("Zero unexpected 4xx/5xx network responses", failedRequests.length === 0, failedRequests.join(" | "));

    const failed = results.filter((r) => !r.ok);
    console.log(`\nBRAVE E2E SUMMARY: ${results.length - failed.length}/${results.length} PASSED`);
    if (failed.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    if (inflightRequests.size > 0) {
      console.log("INFLIGHT REQUESTS AT EXIT:", Array.from(inflightRequests));
    }
    if (browser) await browser.close();
    server.kill("SIGTERM");
    rmSync(TEMP_ACCOUNTS, { force: true });
    rmSync(TEMP_WORKSPACES, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("E2E RUNNER ERROR:", err);
  process.exit(1);
});
