import { readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const projectUrl = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
const serverKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const accountsPath = process.env.RACIK_ACCOUNTS_FILE || path.join(process.cwd(), ".racik-data", "accounts.json");

if (!projectUrl || !serverKey) {
  console.error("Set SUPABASE_URL and a server-only SUPABASE_SECRET_KEY (or legacy SUPABASE_SERVICE_ROLE_KEY).");
  process.exit(2);
}

let parsed;
try {
  parsed = JSON.parse(await readFile(accountsPath, "utf8"));
} catch {
  console.error("Could not read the local account file. Set RACIK_ACCOUNTS_FILE if it is stored elsewhere.");
  process.exit(2);
}

if (!Array.isArray(parsed)) {
  console.error("The local account file must contain a JSON array.");
  process.exit(2);
}

const rows = parsed.filter((account) => {
  if (!account || typeof account !== "object") return false;
  const email = typeof account.email === "string" ? account.email.trim().toLowerCase() : "";
  const id = typeof account.id === "string" ? account.id : "";
  const plan = typeof account.plan === "string" ? account.plan.trim().toLowerCase() : "";
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const validPasswordHash = typeof account.passwordHash === "string" &&
    (account.passwordHash.startsWith("argon2id$") || account.passwordHash.startsWith("scrypt:"));
  return id && validEmail && typeof account.name === "string" && account.name.trim() &&
    validPasswordHash && typeof account.business === "string" &&
    typeof account.workspaceKey === "string" && account.workspaceKey.trim() &&
    !["ayu@racik.id", "kasir@racik.id"].includes(email) &&
    !["acc-demo-owner", "acc-demo-cashier", "acc-free-sample-owner"].includes(id) &&
    plan !== "demo";
}).map((account) => ({
  id: account.id,
  email: account.email.trim().toLowerCase(),
  name: account.name,
  password_hash: account.passwordHash,
  business: account.business,
  workspace_key: account.workspaceKey.trim().toLowerCase(),
  role: account.role === "cashier" ? "cashier" : "owner",
  plan: account.plan || "Gratis",
  permissions: account.permissions || {},
  active: account.active !== false,
  is_primary_owner: account.isPrimaryOwner === true,
  created_at: account.createdAt,
  password_changed_at: account.passwordChangedAt || null,
  password_reset_token_hash: account.passwordResetTokenHash || null,
  password_reset_expires_at: account.passwordResetExpiresAt || null,
  email_verified_at: account.emailVerifiedAt === undefined
    ? account.createdAt || null
    : account.emailVerifiedAt,
  email_verification_code_hash: account.emailVerificationCodeHash || null,
  email_verification_expires_at: account.emailVerificationExpiresAt || null,
}));

let imported = 0;
let alreadyPresent = 0;
let failed = 0;
for (const row of rows) {
  try {
    const response = await fetch(`${projectUrl}/rest/v1/racik_accounts`, {
      method: "POST",
      headers: {
        apikey: serverKey,
        ...(serverKey.startsWith("eyJ") ? { Authorization: `Bearer ${serverKey}` } : {}),
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(8_000),
    });
    if (response.ok) {
      imported += 1;
      continue;
    }
    let code = "unknown";
    try {
      const body = await response.json();
      if (typeof body.code === "string") code = body.code;
    } catch {}
    if (response.status === 409 || code === "23505") alreadyPresent += 1;
    else {
      failed += 1;
      console.error(`One account import failed (HTTP ${response.status}, ${code}).`);
    }
  } catch {
    failed += 1;
    console.error("One account import failed because Supabase could not be reached.");
  }
}

console.log(JSON.stringify({ imported, alreadyPresent, failed, skippedDemoOrInvalid: parsed.length - rows.length }));
if (failed > 0) process.exitCode = 1;
