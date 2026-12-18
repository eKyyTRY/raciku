import crypto, {
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  MAX_PASSWORD_LENGTH,
  validatePasswordStrength,
} from "@/lib/security/password-policy";
import {
  DEFAULT_CASHIER_PERMISSIONS,
  normalizePermissions,
  OWNER_PERMISSIONS,
} from "@/lib/security/rbac";
import { cleanSingleLineText, isPlainObject } from "@/lib/security/sanitize";
import { getSessionSecret, getSupabaseConfig, isHostedProduction } from "@/lib/security/server-env";
import { SEEDED_FREE_ACCOUNT_EMAIL } from "@/lib/sample-workspace";
import type { StaffPermissions, UserRole } from "@/types/racik";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error("Account store hanya dapat diakses di server.");
  }
}

export interface StoredAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  business: string;
  workspaceKey: string;
  role: UserRole;
  plan: string;
  permissions: StaffPermissions;
  active: boolean;
  isPrimaryOwner: boolean;
  createdAt: string;
  passwordChangedAt?: string;
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: string;
  emailVerifiedAt?: string | null;
  emailVerificationCodeHash?: string;
  emailVerificationExpiresAt?: string;
}

export type PublicAccount = Omit<
  StoredAccount,
  | "passwordHash"
  | "passwordResetTokenHash"
  | "passwordResetExpiresAt"
  | "emailVerificationCodeHash"
  | "emailVerificationExpiresAt"
>;

export const DEMO_OWNER_EMAIL = "ayu@racik.id";
export const DEMO_CASHIER_EMAIL = "kasir@racik.id";
export function isDemoSessionUser(user?: {
  email?: string;
  plan?: string;
} | null): boolean {
  if (!user) return false;
  const email = (user.email ?? "").trim().toLowerCase();
  const plan = (user.plan ?? "").trim().toLowerCase();
  return (
    email === DEMO_OWNER_EMAIL ||
    email === DEMO_CASHIER_EMAIL ||
    plan === "demo"
  );
}
export const DEMO_OWNER_PASSWORD = "Racik#2026";
export const DEMO_CASHIER_PASSWORD = "Kasir#2026";

const EMAIL_FORMAT_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ARGON2_MEMORY_KIB = 65_536;
const ARGON2_PASSES = 3;
const ARGON2_PARALLELISM = 1;
const ARGON2_TAG_LENGTH = 32;

type Argon2SyncFn = (
  algorithm: "argon2id",
  parameters: {
    message: string | Buffer;
    nonce: Buffer;
    parallelism: number;
    tagLength: number;
    memory: number;
    passes: number;
  },
) => Buffer;

function getArgon2Sync(): Argon2SyncFn | null {
  const fn = (crypto as unknown as { argon2Sync?: Argon2SyncFn }).argon2Sync;
  return typeof fn === "function" ? fn : null;
}

/**
 * Hash kata sandi case-sensitive dengan Argon2id (OWASP modern standard, memory-hard + salt 16-byte CSPRNG).
 * Fallback otomatis ke scrypt jika runtime Node tidak menyediakan argon2Sync.
 */
export function hashPassword(password: string, saltHex?: string): string {
  assertServerContext();
  const saltBuf = saltHex ? Buffer.from(saltHex, "hex") : randomBytes(16);
  const argon2Sync = getArgon2Sync();
  if (argon2Sync) {
    const derived = argon2Sync("argon2id", {
      message: password,
      nonce: saltBuf,
      parallelism: ARGON2_PARALLELISM,
      tagLength: ARGON2_TAG_LENGTH,
      memory: ARGON2_MEMORY_KIB,
      passes: ARGON2_PASSES,
    });
    return `argon2id$m=${ARGON2_MEMORY_KIB},t=${ARGON2_PASSES},p=${ARGON2_PARALLELISM}$${saltBuf.toString("base64url")}$${derived.toString("base64url")}`;
  }
  const saltStr = saltBuf.toString("hex");
  const derived = scryptSync(password, saltStr, 64).toString("hex");
  return `scrypt:${saltStr}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  assertServerContext();

  if (storedHash.startsWith("argon2id$")) {
    const argon2Sync = getArgon2Sync();
    if (!argon2Sync) return false;
    const parts = storedHash.split("$");
    if (parts.length !== 4) return false;
    const [, paramsPart, saltB64, expectedB64] = parts;
    if (!paramsPart || !saltB64 || !expectedB64) return false;

    const paramMap = new Map<string, number>();
    for (const pair of paramsPart.split(",")) {
      const [k, v] = pair.split("=");
      if (k && v) paramMap.set(k, Number(v));
    }
    const memory = paramMap.get("m") ?? ARGON2_MEMORY_KIB;
    const passes = paramMap.get("t") ?? ARGON2_PASSES;
    const parallelism = paramMap.get("p") ?? ARGON2_PARALLELISM;
    if (
      !Number.isFinite(memory) ||
      memory < 8_192 ||
      memory > 262_144 ||
      !Number.isFinite(passes) ||
      passes < 1 ||
      passes > 10 ||
      !Number.isFinite(parallelism) ||
      parallelism < 1 ||
      parallelism > 4
    ) {
      return false;
    }

    try {
      const saltBuf = Buffer.from(saltB64, "base64url");
      const expectedBuf = Buffer.from(expectedB64, "base64url");
      if (saltBuf.length < 8 || expectedBuf.length < 16) return false;

      const derived = argon2Sync("argon2id", {
        message: password,
        nonce: saltBuf,
        parallelism,
        tagLength: expectedBuf.length,
        memory,
        passes,
      });
      return (
        derived.length === expectedBuf.length &&
        timingSafeEqual(derived, expectedBuf)
      );
    } catch {
      return false;
    }
  }

  // Backward-compatible verification for legacy scrypt:<salt>:<hex> hashes
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derivedHex = scryptSync(password, salt, 64).toString("hex");
  const a = Buffer.from(derivedHex, "hex");
  const b = Buffer.from(expectedHex, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

function toPublicAccount(account: StoredAccount): PublicAccount {
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    business: account.business,
    workspaceKey: account.workspaceKey,
    role: account.role,
    plan: account.plan,
    permissions: normalizePermissions(account.role, account.permissions),
    active: account.active,
    isPrimaryOwner: account.isPrimaryOwner,
    createdAt: account.createdAt,
    emailVerifiedAt: account.emailVerifiedAt,
  };
}

let cachedAccounts: Map<string, StoredAccount> | null = null;
let cachedFilePath: string | null = null;
let cachedStorageMode: "supabase" | "local-file" | null = null;

function resolveStoreFilePath(): string {
  const custom = process.env.RACIK_ACCOUNTS_FILE?.trim();
  if (custom) return custom;
  return path.join(process.cwd(), ".racik-data", "accounts.json");
}

function parseOptionalTimestamp(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const cleaned = cleanSingleLineText(value, 48);
  return cleaned && Number.isFinite(Date.parse(cleaned)) ? cleaned : undefined;
}

function buildDefaultAccounts(): StoredAccount[] {
  const createdAt = "2026-11-01T08:00:00.000Z";
  const demoAccounts: StoredAccount[] = [
    {
      id: "acc-demo-owner",
      name: "Ayu Lestari",
      email: DEMO_OWNER_EMAIL,
      passwordHash: hashPassword(
        DEMO_OWNER_PASSWORD,
        "726163696b64656d6f6f776e65723031",
      ),
      business: "Kedai Kopi Senja",
      workspaceKey: DEMO_OWNER_EMAIL,
      role: "owner",
      plan: "Demo",
      permissions: { ...OWNER_PERMISSIONS },
      active: true,
      isPrimaryOwner: true,
      createdAt,
    },
    {
      id: "acc-demo-cashier",
      name: "Raka Pratama",
      email: DEMO_CASHIER_EMAIL,
      passwordHash: hashPassword(
        DEMO_CASHIER_PASSWORD,
        "726163696b64656d6f6b617369723032",
      ),
      business: "Kedai Kopi Senja",
      workspaceKey: DEMO_OWNER_EMAIL,
      role: "cashier",
      plan: "Demo",
      permissions: { ...DEFAULT_CASHIER_PERMISSIONS },
      active: true,
      isPrimaryOwner: false,
      createdAt,
    },
  ];

  // The free sample account has a published password and a shared workspace.
  // Keep it available for local presentation, never as a hosted production login.
  if (isHostedProduction()) return demoAccounts;

  return [
    ...demoAccounts,
    {
      id: "acc-free-sample-owner",
      name: "Bima Pratama",
      email: SEEDED_FREE_ACCOUNT_EMAIL,
      passwordHash: hashPassword(
        "Bima#Racik2026",
        "726163696b64656d6f6f776e65723032",
      ),
      business: "Kopi Purnama",
      workspaceKey: SEEDED_FREE_ACCOUNT_EMAIL,
      role: "owner",
      plan: "Gratis",
      permissions: { ...OWNER_PERMISSIONS },
      active: true,
      isPrimaryOwner: true,
      createdAt,
    },
  ];
}

function isPublishedFreeSampleAccount(account: StoredAccount): boolean {
  return (
    isHostedProduction() &&
    account.email === SEEDED_FREE_ACCOUNT_EMAIL &&
    ["acc-demo-owner-2", "acc-free-sample-owner"].includes(account.id)
  );
}

function parseStoredAccount(raw: unknown): StoredAccount | null {
  if (!isPlainObject(raw)) return null;
  const email = cleanSingleLineText(raw.email, 120).toLowerCase();
  const name = cleanSingleLineText(raw.name, 80);
  const passwordHash =
    typeof raw.passwordHash === "string" ? raw.passwordHash.trim() : "";
  const validHashPrefix =
    passwordHash.startsWith("argon2id$") || passwordHash.startsWith("scrypt:");
  if (!email || !name || !validHashPrefix) return null;

  const role: UserRole = raw.role === "cashier" ? "cashier" : "owner";
  const workspaceKey = cleanSingleLineText(
    raw.workspaceKey,
    120,
    email,
  ).toLowerCase();
  const createdAt = parseOptionalTimestamp(raw.createdAt) ?? new Date().toISOString();
  const emailVerifiedAt = raw.emailVerifiedAt === null
    ? null
    : typeof raw.emailVerifiedAt === "string"
      ? parseOptionalTimestamp(raw.emailVerifiedAt) ?? null
      : createdAt;
  const emailCodeHash = typeof raw.emailVerificationCodeHash === "string"
    ? raw.emailVerificationCodeHash.toLowerCase()
    : "";
  const validEmailCodeHash =
    /^[a-f0-9]{64}$/.test(emailCodeHash) ||
    /^hmac-sha256:v1:[a-f0-9]{64}$/.test(emailCodeHash);

  return {
    id: cleanSingleLineText(
      raw.id,
      64,
      `acc-${randomBytes(4).toString("hex")}`,
    ),
    name,
    email,
    passwordHash,
    business: cleanSingleLineText(raw.business, 100, "Usaha Saya"),
    workspaceKey,
    role,
    plan: cleanSingleLineText(raw.plan, 32, "Gratis"),
    permissions: normalizePermissions(role, raw.permissions),
    active: typeof raw.active === "boolean" ? raw.active : true,
    isPrimaryOwner:
      typeof raw.isPrimaryOwner === "boolean"
        ? raw.isPrimaryOwner
        : role === "owner" && workspaceKey === email,
    createdAt,
    passwordChangedAt: parseOptionalTimestamp(raw.passwordChangedAt),
    emailVerifiedAt,
    emailVerificationCodeHash:
      validEmailCodeHash ? emailCodeHash : undefined,
    emailVerificationExpiresAt: parseOptionalTimestamp(raw.emailVerificationExpiresAt),
    passwordResetTokenHash:
      typeof raw.passwordResetTokenHash === "string" &&
      /^[a-f0-9]{64}$/i.test(raw.passwordResetTokenHash)
        ? raw.passwordResetTokenHash.toLowerCase()
        : undefined,
    passwordResetExpiresAt: parseOptionalTimestamp(raw.passwordResetExpiresAt),
  };
}

function persistMap(
  map: Map<string, StoredAccount>,
  filePath: string,
): void {
  try {
    const dir = path.dirname(filePath);
    mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
    const tmpFile = `${filePath}.${process.pid}.tmp`;
    writeFileSync(
      /*turbopackIgnore: true*/ tmpFile,
      JSON.stringify(Array.from(map.values()), null, 2),
      "utf8",
    );
    renameSync(/*turbopackIgnore: true*/ tmpFile, /*turbopackIgnore: true*/ filePath);
  } catch {
    // Read-only filesystem fallback keeps running cleanly from memory.
  }
}

function loadStore(): Map<string, StoredAccount> {
  assertServerContext();
  const storageMode = getSupabaseConfig() ? "supabase" : "local-file";
  const filePath = resolveStoreFilePath();
  if (
    cachedAccounts &&
    cachedFilePath === filePath &&
    cachedStorageMode === storageMode
  ) {
    return cachedAccounts;
  }

  const map = new Map<string, StoredAccount>();
  for (const seedAcc of buildDefaultAccounts()) {
    map.set(seedAcc.email, seedAcc);
  }

  if (storageMode === "local-file" && existsSync(/*turbopackIgnore: true*/ filePath)) {
    try {
      const raw = JSON.parse(
        readFileSync(/*turbopackIgnore: true*/ filePath, "utf8"),
      ) as unknown;
      if (Array.isArray(raw)) {
        for (const item of raw) {
          const parsed = parseStoredAccount(item);
          if (parsed && !isPublishedFreeSampleAccount(parsed)) {
            map.set(parsed.email, parsed);
          }
        }
      }
    } catch {
      // Corrupted file falls back to clean seeded accounts.
    }
  } else if (storageMode === "local-file") {
    persistMap(map, filePath);
  }

  const seededFreeAccount = map.get(SEEDED_FREE_ACCOUNT_EMAIL);
  if (
    seededFreeAccount &&
    ["acc-demo-owner-2", "acc-free-sample-owner"].includes(
      seededFreeAccount.id,
    ) &&
    seededFreeAccount.plan !== "Gratis"
  ) {
    map.set(SEEDED_FREE_ACCOUNT_EMAIL, {
      ...seededFreeAccount,
      plan: "Gratis",
    });
    if (storageMode === "local-file") persistMap(map, filePath);
  }

  cachedAccounts = map;
  cachedFilePath = filePath;
  cachedStorageMode = storageMode;
  return map;
}

function saveStore(map: Map<string, StoredAccount>): void {
  const filePath = resolveStoreFilePath();
  cachedAccounts = map;
  cachedFilePath = filePath;
  cachedStorageMode = getSupabaseConfig() ? "supabase" : "local-file";
  if (cachedStorageMode === "local-file") persistMap(map, filePath);
}

export function getAccountByEmail(email: string): PublicAccount | null {
  assertServerContext();
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return null;
  const store = loadStore();
  const found = store.get(cleanEmail);
  return found ? toPublicAccount(found) : null;
}

const INVALID_CREDENTIALS_ERROR =
  "Email atau kata sandi belum sesuai (kata sandi peka huruf besar/kecil).";

let dummyPasswordHashCache: string | null = null;
function getDummyPasswordHash(): string {
  if (!dummyPasswordHashCache) {
    dummyPasswordHashCache = hashPassword(
      "RacikDummy#2026!TimingGuard",
      "64756d6d7973616c74726163696b3031",
    );
  }
  return dummyPasswordHashCache;
}

export function authenticateAccount(
  email: string,
  password: string,
): { ok: true; account: PublicAccount } | { ok: false; error: string } {
  assertServerContext();
  const cleanEmail = cleanSingleLineText(email, 120).toLowerCase();
  if (!EMAIL_FORMAT_RE.test(cleanEmail)) {
    return { ok: false, error: "Alamat email belum benar." };
  }
  if (password.length < 1 || password.length > MAX_PASSWORD_LENGTH) {
    return { ok: false, error: "Kata sandi wajib diisi." };
  }

  const store = loadStore();
  const acc = store.get(cleanEmail);
  if (!acc) {
    // Run dummy KDF verification to mitigate account enumeration via response timing.
    verifyPassword(password, getDummyPasswordHash());
    return { ok: false, error: INVALID_CREDENTIALS_ERROR };
  }
  if (!verifyPassword(password, acc.passwordHash)) {
    return { ok: false, error: INVALID_CREDENTIALS_ERROR };
  }
  if (!acc.active) {
    return {
      ok: false,
      error: "Akun ini sedang dinonaktifkan oleh Admin toko.",
    };
  }
  if (acc.emailVerifiedAt === null) {
    return { ok: false, error: "Akun belum aktif. Masukkan kode dari email untuk memverifikasi alamat Anda." };
  }

  // Transparently upgrade legacy scrypt hashes to Argon2id on successful login
  if (acc.passwordHash.startsWith("scrypt:") && getArgon2Sync()) {
    const upgraded: StoredAccount = {
      ...acc,
      passwordHash: hashPassword(password),
    };
    store.set(cleanEmail, upgraded);
    saveStore(store);
  }

  return { ok: true, account: toPublicAccount(acc) };
}

export function changeOwnPassword(
  email: string,
  currentPassword: string,
  newPassword: string,
): { ok: true } | { ok: false; error: string } {
  assertServerContext();
  const cleanEmail = cleanSingleLineText(email, 120).toLowerCase();
  if (currentPassword.length < 1 || currentPassword.length > MAX_PASSWORD_LENGTH) {
    return { ok: false, error: "Kata sandi saat ini belum sesuai." };
  }

  const store = loadStore();
  const account = store.get(cleanEmail);
  if (!account || !account.active || !verifyPassword(currentPassword, account.passwordHash)) {
    return { ok: false, error: "Kata sandi saat ini belum sesuai." };
  }
  if (account.plan === "Demo") {
    return { ok: false, error: "Kata sandi akun demo tidak dapat diubah." };
  }
  if (currentPassword === newPassword) {
    return { ok: false, error: "Gunakan kata sandi baru yang berbeda." };
  }

  const validation = validatePasswordStrength(newPassword);
  if (!validation.ok) return { ok: false, error: validation.error };

  store.set(cleanEmail, {
    ...account,
    passwordHash: hashPassword(newPassword),
    passwordChangedAt: new Date().toISOString(),
    passwordResetTokenHash: undefined,
    passwordResetExpiresAt: undefined,
  });
  saveStore(store);
  return { ok: true };
}

export function createPasswordResetToken(
  email: string,
  token: string,
  expiresAt: string,
): boolean {
  assertServerContext();
  const cleanEmail = cleanSingleLineText(email, 120).toLowerCase();
  const store = loadStore();
  const account = store.get(cleanEmail);
  if (!account || !account.active || account.plan === "Demo") return false;

  store.set(cleanEmail, {
    ...account,
    passwordResetTokenHash: createHash("sha256").update(token).digest("hex"),
    passwordResetExpiresAt: expiresAt,
  });
  saveStore(store);
  return true;
}

export function clearPasswordResetToken(email: string): void {
  assertServerContext();
  const cleanEmail = cleanSingleLineText(email, 120).toLowerCase();
  const store = loadStore();
  const account = store.get(cleanEmail);
  if (!account) return;
  store.set(cleanEmail, {
    ...account,
    passwordResetTokenHash: undefined,
    passwordResetExpiresAt: undefined,
  });
  saveStore(store);
}

export function resetPasswordWithToken(
  email: string,
  token: string,
  newPassword: string,
): { ok: true } | { ok: false; error: string } {
  assertServerContext();
  const cleanEmail = cleanSingleLineText(email, 120).toLowerCase();
  const validation = validatePasswordStrength(newPassword);
  if (!validation.ok) return { ok: false, error: validation.error };

  const store = loadStore();
  const account = store.get(cleanEmail);
  if (!account || !account.active || account.plan === "Demo") {
    return { ok: false, error: "Tautan reset tidak valid atau sudah kedaluwarsa." };
  }
  const expected = account.passwordResetTokenHash;
  const expiresAt = Date.parse(account.passwordResetExpiresAt ?? "");
  const supplied = createHash("sha256").update(token).digest();
  const expectedBytes = expected ? Buffer.from(expected, "hex") : Buffer.alloc(0);
  if (
    !expected ||
    !Number.isFinite(expiresAt) ||
    expiresAt <= Date.now() ||
    expectedBytes.length !== supplied.length ||
    !timingSafeEqual(expectedBytes, supplied)
  ) {
    return { ok: false, error: "Tautan reset tidak valid atau sudah kedaluwarsa." };
  }

  store.set(cleanEmail, {
    ...account,
    passwordHash: hashPassword(newPassword),
    passwordChangedAt: new Date().toISOString(),
    passwordResetTokenHash: undefined,
    passwordResetExpiresAt: undefined,
  });
  saveStore(store);
  return { ok: true };
}

export function registerOwnerAccount(input: {
  name: string;
  business: string;
  email: string;
  password: string;
  requireEmailVerification?: boolean;
}): { ok: true; account: PublicAccount } | { ok: false; error: string } {
  assertServerContext();
  const name = cleanSingleLineText(input.name, 80);
  const business = cleanSingleLineText(input.business, 100);
  const email = cleanSingleLineText(input.email, 120).toLowerCase();
  const password = input.password;

  if (name.length < 2) {
    return { ok: false, error: "Nama lengkap minimal 2 karakter." };
  }
  if (business.length < 2) {
    return { ok: false, error: "Nama usaha minimal 2 karakter." };
  }
  if (!EMAIL_FORMAT_RE.test(email)) {
    return { ok: false, error: "Alamat email belum benar." };
  }
  const pwdCheck = validatePasswordStrength(password);
  if (!pwdCheck.ok) {
    return { ok: false, error: pwdCheck.error };
  }

  const store = loadStore();
  if (store.has(email)) {
    return {
      ok: false,
      error: "Email ini sudah terdaftar. Silakan masuk atau gunakan email lain.",
    };
  }

  const created: StoredAccount = {
    id: `acc-${randomBytes(5).toString("hex")}`,
    name,
    email,
    passwordHash: hashPassword(password),
    business,
    workspaceKey: email,
    role: "owner",
    plan: "Gratis",
    permissions: { ...OWNER_PERMISSIONS },
    active: true,
    isPrimaryOwner: true,
    createdAt: new Date().toISOString(),
    emailVerifiedAt: input.requireEmailVerification
      ? null
      : new Date().toISOString(),
  };

  store.set(email, created);
  saveStore(store);
  return { ok: true, account: toPublicAccount(created) };
}

export function discardUnsyncedAccount(email: string, expectedId: string): void {
  assertServerContext();
  const cleanEmail = cleanSingleLineText(email, 120).toLowerCase();
  const store = loadStore();
  const account = store.get(cleanEmail);
  if (!account || account.id !== expectedId) return;
  store.delete(cleanEmail);
  saveStore(store);
}

export function setEmailVerificationCode(email: string, code: string, expiresAt: string): boolean {
  const cleanEmail = cleanSingleLineText(email, 120).toLowerCase();
  const store = loadStore();
  const account = store.get(cleanEmail);
  if (!account || account.emailVerifiedAt) return false;
  const codeHash = createHmac("sha256", getSessionSecret())
    .update(`racik-email-verification:v1\0${cleanEmail}\0${code}`)
    .digest("hex");
  store.set(cleanEmail, {
    ...account,
    emailVerificationCodeHash: `hmac-sha256:v1:${codeHash}`,
    emailVerificationExpiresAt: expiresAt,
  });
  saveStore(store);
  return true;
}

export function verifyAccountEmail(email: string, code: string):
  | { ok: true; previousCodeHash: string; previousExpiresAt: string }
  | { ok: false; error: string } {
  const cleanEmail = cleanSingleLineText(email, 120).toLowerCase();
  const store = loadStore();
  const account = store.get(cleanEmail);
  if (!account || account.emailVerifiedAt || !account.emailVerificationCodeHash || !account.emailVerificationExpiresAt) {
    return { ok: false, error: "Kode tidak valid atau sudah kedaluwarsa." };
  }
  if (Date.parse(account.emailVerificationExpiresAt) <= Date.now()) {
    return { ok: false, error: "Kode tidak valid atau sudah kedaluwarsa." };
  }
  const prefix = "hmac-sha256:v1:";
  const usesHmac = account.emailVerificationCodeHash.startsWith(prefix);
  const actual = usesHmac
    ? createHmac("sha256", getSessionSecret())
        .update(`racik-email-verification:v1\0${cleanEmail}\0${code}`)
        .digest()
    : createHash("sha256").update(code).digest();
  const expected = Buffer.from(
    usesHmac
      ? account.emailVerificationCodeHash.slice(prefix.length)
      : account.emailVerificationCodeHash,
    "hex",
  );
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return { ok: false, error: "Kode tidak valid atau sudah kedaluwarsa." };
  }
  store.set(cleanEmail, { ...account, emailVerifiedAt: new Date().toISOString(), emailVerificationCodeHash: undefined, emailVerificationExpiresAt: undefined });
  saveStore(store);
  return {
    ok: true,
    previousCodeHash: account.emailVerificationCodeHash,
    previousExpiresAt: account.emailVerificationExpiresAt,
  };
}

export function restorePendingEmailVerification(
  email: string,
  codeHash: string,
  expiresAt: string,
): boolean {
  assertServerContext();
  const cleanEmail = cleanSingleLineText(email, 120).toLowerCase();
  const store = loadStore();
  const account = store.get(cleanEmail);
  if (!account || !account.emailVerifiedAt) return false;
  store.set(cleanEmail, {
    ...account,
    emailVerifiedAt: null,
    emailVerificationCodeHash: codeHash,
    emailVerificationExpiresAt: expiresAt,
  });
  saveStore(store);
  return true;
}

export function listWorkspaceAccounts(workspaceKey: string): PublicAccount[] {
  assertServerContext();
  const key = workspaceKey.trim().toLowerCase();
  if (!key) return [];
  const store = loadStore();
  const result: PublicAccount[] = [];
  for (const acc of store.values()) {
    if (acc.workspaceKey === key) {
      result.push(toPublicAccount(acc));
    }
  }
  return result.sort((a, b) => {
    if (a.isPrimaryOwner !== b.isPrimaryOwner) {
      return a.isPrimaryOwner ? -1 : 1;
    }
    if (a.role !== b.role) {
      return a.role === "owner" ? -1 : 1;
    }
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export interface CallerIdentity {
  email: string;
  role: UserRole;
  workspaceKey: string;
  business: string;
  plan: string;
}

export function createWorkspaceStaffAccount(
  caller: CallerIdentity,
  input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    permissions?: Partial<StaffPermissions>;
  },
): { ok: true; account: PublicAccount } | { ok: false; error: string } {
  assertServerContext();
  if (caller.role !== "owner") {
    return {
      ok: false,
      error: "Hanya akun Admin / Pemilik yang dapat membuat akun pengguna baru.",
    };
  }

  const name = cleanSingleLineText(input.name, 80);
  const email = cleanSingleLineText(input.email, 120).toLowerCase();
  const password = input.password;
  const role: UserRole = input.role === "owner" ? "owner" : "cashier";

  if (name.length < 2) {
    return { ok: false, error: "Nama pengguna minimal 2 karakter." };
  }
  if (!EMAIL_FORMAT_RE.test(email)) {
    return { ok: false, error: "Format email pengguna belum benar." };
  }
  const pwdCheck = validatePasswordStrength(password);
  if (!pwdCheck.ok) {
    return { ok: false, error: pwdCheck.error };
  }

  const store = loadStore();
  if (store.has(email)) {
    return {
      ok: false,
      error: "Email tersebut sudah terdaftar pada akun lain.",
    };
  }

  const workspaceKey = caller.workspaceKey.trim().toLowerCase();
  const created: StoredAccount = {
    id: `acc-${randomBytes(5).toString("hex")}`,
    name,
    email,
    passwordHash: hashPassword(password),
    business: cleanSingleLineText(caller.business, 100, "Usaha Saya"),
    workspaceKey,
    role,
    plan: cleanSingleLineText(caller.plan, 32, "Gratis"),
    permissions: normalizePermissions(role, input.permissions),
    active: true,
    isPrimaryOwner: false,
    createdAt: new Date().toISOString(),
  };

  store.set(email, created);
  saveStore(store);
  return { ok: true, account: toPublicAccount(created) };
}

export function updateWorkspaceStaffAccount(
  caller: CallerIdentity,
  targetEmail: string,
  patch: {
    name?: string;
    role?: UserRole;
    permissions?: Partial<StaffPermissions>;
    active?: boolean;
    newPassword?: string;
  },
): { ok: true; account: PublicAccount } | { ok: false; error: string } {
  assertServerContext();
  if (caller.role !== "owner") {
    return {
      ok: false,
      error: "Hanya akun Admin / Pemilik yang dapat mengubah hak akses staf.",
    };
  }

  const cleanTarget = cleanSingleLineText(targetEmail, 120).toLowerCase();
  const store = loadStore();
  const existing = store.get(cleanTarget);
  if (
    !existing ||
    existing.workspaceKey !== caller.workspaceKey.trim().toLowerCase()
  ) {
    return { ok: false, error: "Akun pengguna tidak ditemukan di toko ini." };
  }

  if (existing.isPrimaryOwner) {
    if (patch.active === false) {
      return {
        ok: false,
        error: "Akun Pemilik Utama tidak dapat dinonaktifkan.",
      };
    }
    if (patch.role && patch.role !== "owner") {
      return {
        ok: false,
        error: "Peran Pemilik Utama tidak dapat diturunkan menjadi Kasir.",
      };
    }
  }

  const nextRole: UserRole =
    patch.role === "owner" || patch.role === "cashier"
      ? patch.role
      : existing.role;

  let nextPasswordHash = existing.passwordHash;
  if (patch.newPassword !== undefined && patch.newPassword.length > 0) {
    const pwdCheck = validatePasswordStrength(patch.newPassword);
    if (!pwdCheck.ok) {
      return { ok: false, error: pwdCheck.error };
    }
    nextPasswordHash = hashPassword(patch.newPassword);
  }

  const nextName =
    patch.name !== undefined
      ? cleanSingleLineText(patch.name, 80, existing.name)
      : existing.name;

  const mergedPermsRaw = patch.permissions
    ? { ...existing.permissions, ...patch.permissions }
    : existing.permissions;

  const updated: StoredAccount = {
    ...existing,
    name: nextName,
    role: nextRole,
    passwordHash: nextPasswordHash,
    passwordChangedAt:
      patch.newPassword !== undefined && patch.newPassword.length > 0
        ? new Date().toISOString()
        : existing.passwordChangedAt,
    passwordResetTokenHash:
      patch.newPassword !== undefined && patch.newPassword.length > 0
        ? undefined
        : existing.passwordResetTokenHash,
    passwordResetExpiresAt:
      patch.newPassword !== undefined && patch.newPassword.length > 0
        ? undefined
        : existing.passwordResetExpiresAt,
    permissions: normalizePermissions(nextRole, mergedPermsRaw),
    active: typeof patch.active === "boolean" ? patch.active : existing.active,
  };

  store.set(cleanTarget, updated);
  saveStore(store);
  return { ok: true, account: toPublicAccount(updated) };
}

export function deleteWorkspaceStaffAccount(
  caller: CallerIdentity,
  targetEmail: string,
): { ok: true } | { ok: false; error: string } {
  assertServerContext();
  if (caller.role !== "owner") {
    return {
      ok: false,
      error: "Hanya akun Admin / Pemilik yang dapat menghapus akun staf.",
    };
  }

  const cleanTarget = cleanSingleLineText(targetEmail, 120).toLowerCase();
  const store = loadStore();
  const existing = store.get(cleanTarget);
  if (
    !existing ||
    existing.workspaceKey !== caller.workspaceKey.trim().toLowerCase()
  ) {
    return { ok: false, error: "Akun pengguna tidak ditemukan di toko ini." };
  }

  if (existing.isPrimaryOwner) {
    return {
      ok: false,
      error: "Akun Pemilik Utama toko tidak dapat dihapus.",
    };
  }
  if (existing.email === caller.email.trim().toLowerCase()) {
    return {
      ok: false,
      error: "Anda tidak dapat menghapus akun yang sedang Anda gunakan.",
    };
  }

  store.delete(cleanTarget);
  saveStore(store);
  return { ok: true };
}

export function resetAccountStoreForTest(): void {
  cachedAccounts = null;
  cachedFilePath = null;
  lastSupabaseSyncAt = 0;
}

const SUPABASE_TIMEOUT_MS = 4_000;
const SUPABASE_CACHE_TTL_MS = 5_000;
let lastSupabaseSyncAt = 0;

function supabaseHeaders(serverKey: string): Record<string, string> {
  return {
    apikey: serverKey,
    ...(serverKey.startsWith("eyJ")
      ? { Authorization: `Bearer ${serverKey}` }
      : {}),
    "Content-Type": "application/json",
  };
}

function rowToStoredAccount(row: unknown): StoredAccount | null {
  if (!isPlainObject(row)) return null;
  return parseStoredAccount({
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash ?? row.passwordHash,
    business: row.business,
    workspaceKey: row.workspace_key ?? row.workspaceKey,
    role: row.role,
    plan: row.plan,
    permissions: row.permissions,
    active: row.active,
    isPrimaryOwner: row.is_primary_owner ?? row.isPrimaryOwner,
    createdAt: row.created_at ?? row.createdAt,
    passwordChangedAt: row.password_changed_at ?? row.passwordChangedAt,
    passwordResetTokenHash:
      row.password_reset_token_hash ?? row.passwordResetTokenHash,
    passwordResetExpiresAt:
      row.password_reset_expires_at ?? row.passwordResetExpiresAt,
    emailVerifiedAt:
      row.email_verified_at !== undefined
        ? row.email_verified_at
        : row.emailVerifiedAt,
    emailVerificationCodeHash: row.email_verification_code_hash ?? row.emailVerificationCodeHash,
    emailVerificationExpiresAt: row.email_verification_expires_at ?? row.emailVerificationExpiresAt,
  });
}

function storedAccountToRow(acc: StoredAccount): Record<string, unknown> {
  const nullableTimestamp = (value?: string | null) =>
    value === null ? null : parseOptionalTimestamp(value) ?? null;
  return {
    id: acc.id,
    name: acc.name,
    email: acc.email,
    password_hash: acc.passwordHash,
    business: acc.business,
    workspace_key: acc.workspaceKey,
    role: acc.role,
    plan: acc.plan,
    permissions: acc.permissions,
    active: acc.active,
    is_primary_owner: acc.isPrimaryOwner,
    created_at: parseOptionalTimestamp(acc.createdAt) ?? new Date().toISOString(),
    password_changed_at: nullableTimestamp(acc.passwordChangedAt),
    password_reset_token_hash: acc.passwordResetTokenHash ?? null,
    password_reset_expires_at: nullableTimestamp(acc.passwordResetExpiresAt),
    email_verified_at: nullableTimestamp(acc.emailVerifiedAt),
    email_verification_code_hash: acc.emailVerificationCodeHash ?? null,
    email_verification_expires_at: nullableTimestamp(acc.emailVerificationExpiresAt),
  };
}

/**
 * Hydrates server account cache from Supabase PostgREST (`racik_accounts`) when configured.
 * Safe no-op in local-file mode.
 */
export async function syncAccountStoreWithSupabase(
  force = false,
): Promise<{ ok: boolean; count: number; mode: "supabase" | "local-file" }> {
  assertServerContext();
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return { ok: true, count: loadStore().size, mode: "local-file" };
  }

  const now = Date.now();
  if (
    !force &&
    cachedAccounts &&
    cachedStorageMode === "supabase" &&
    now - lastSupabaseSyncAt < SUPABASE_CACHE_TTL_MS
  ) {
    return { ok: true, count: cachedAccounts.size, mode: "supabase" };
  }

  try {
    const res = await fetch(`${cfg.url}/rest/v1/racik_accounts?select=*`, {
      method: "GET",
      headers: supabaseHeaders(cfg.serverKey),
      signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
    });
    if (!res.ok) {
      let upstreamCode = "unknown";
      let upstreamMessage = "";
      try {
        const body = await res.json() as { code?: unknown; message?: unknown; error?: unknown };
        if (typeof body.code === "string") upstreamCode = body.code.slice(0, 80);
        const message = typeof body.message === "string"
          ? body.message
          : typeof body.error === "string"
            ? body.error
            : "";
        upstreamMessage = message.replace(/[\r\n\t]/g, " ").slice(0, 180);
      } catch {
        // Never include raw response bodies in logs.
      }
      console.error("[Racik Auth] Supabase account sync failed", {
        status: res.status,
        upstreamCode,
        upstreamMessage,
      });
      return { ok: false, count: loadStore().size, mode: "supabase" };
    }
    const rows = (await res.json()) as unknown;
    const map = new Map<string, StoredAccount>();
    for (const seedAcc of buildDefaultAccounts()) {
      map.set(seedAcc.email, seedAcc);
    }
    if (Array.isArray(rows)) {
      for (const row of rows) {
        const parsed = rowToStoredAccount(row);
        if (parsed && !isPublishedFreeSampleAccount(parsed)) {
          map.set(parsed.email, parsed);
        }
      }
    }
    cachedAccounts = map;
    cachedFilePath = resolveStoreFilePath();
    cachedStorageMode = "supabase";
    lastSupabaseSyncAt = now;
    return { ok: true, count: map.size, mode: "supabase" };
  } catch (error) {
    const cause = error instanceof Error ? (error.cause as { code?: unknown } | undefined) : undefined;
    console.error("[Racik Auth] Supabase account sync failed", {
      code: typeof cause?.code === "string" ? cause.code : error instanceof Error ? error.name : "unknown",
    });
    return { ok: false, count: loadStore().size, mode: "supabase" };
  }
}

async function writeAccountToSupabase(
  email: string,
  insertOnly: boolean,
): Promise<boolean> {
  assertServerContext();
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  const cleanEmail = email.trim().toLowerCase();
  const acc = loadStore().get(cleanEmail);
  if (!acc) return false;
  try {
    const endpoint = insertOnly
      ? `${cfg.url}/rest/v1/racik_accounts`
      : `${cfg.url}/rest/v1/racik_accounts?on_conflict=email`;
    const res = await fetch(
      endpoint,
      {
        method: "POST",
        headers: {
          ...supabaseHeaders(cfg.serverKey),
          Prefer: insertOnly
            ? "return=minimal"
            : "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify(storedAccountToRow(acc)),
        signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
      },
    );
    if (res.ok) lastSupabaseSyncAt = Date.now();
    else {
      let upstreamCode = "unknown";
      let upstreamMessage = "";
      try {
        const body = await res.json() as { code?: unknown; message?: unknown; error?: unknown };
        if (typeof body.code === "string") upstreamCode = body.code.slice(0, 80);
        const message = typeof body.message === "string"
          ? body.message
          : typeof body.error === "string"
            ? body.error
            : "";
        upstreamMessage = message
          .replaceAll(cleanEmail, "[email]")
          .replace(/[\r\n\t]/g, " ")
          .slice(0, 180);
      } catch {
        // Never include raw response bodies in logs.
      }
      console.error(`[Racik Auth] Supabase account ${insertOnly ? "insert" : "persist"} failed`, {
        status: res.status,
        upstreamCode,
        upstreamMessage,
      });
    }
    return res.ok;
  } catch {
    return false;
  }
}

export async function persistAccountToSupabase(email: string): Promise<boolean> {
  return writeAccountToSupabase(email, false);
}

export async function insertNewAccountToSupabase(email: string): Promise<boolean> {
  return writeAccountToSupabase(email, true);
}

export async function removeAccountFromSupabase(email: string): Promise<boolean> {
  assertServerContext();
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  const cleanEmail = email.trim().toLowerCase();
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/racik_accounts?email=eq.${encodeURIComponent(cleanEmail)}`,
      {
        method: "DELETE",
        headers: {
          ...supabaseHeaders(cfg.serverKey),
          Prefer: "return=minimal",
        },
        signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
      },
    );
    if (res.ok) lastSupabaseSyncAt = Date.now();
    return res.ok;
  } catch {
    return false;
  }
}
