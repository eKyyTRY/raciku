import { readFileSync } from "node:fs";
import path from "node:path";

type SigningJwk = import("node:crypto").JsonWebKey & {
  kid?: string;
  alg?: string;
  use?: string;
  key_ops?: string[];
  ext?: boolean;
};

/**
 * Server-only environment and secret accessor.
 * Guards at runtime against accidental execution inside browser bundles
 * without requiring the external `server-only` bundler shim.
 */

const MIN_PROD_SESSION_SECRET_LEN = 32;
const MIN_DEV_SESSION_SECRET_LEN = 16;
const DEV_FALLBACK_SECRET = "racik-local-hmac-dev-secret-change-in-prod-v1";

let warnedProdFallback = false;

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error("Akses modul konfigurasi server tidak diizinkan di browser.");
  }
}
export function isHostedProduction(): boolean {
  assertServerContext();
  return (
    process.env.NODE_ENV === "production" ||
    process.env.RACIK_REQUIRE_PROD_SECRETS === "true" ||
    process.env.VERCEL === "1" ||
    Boolean(process.env.RAILWAY_ENVIRONMENT?.trim()) ||
    Boolean(process.env.RENDER?.trim()) ||
    Boolean(process.env.FLY_APP_NAME?.trim())
  );
}

export function getGeminiApiKey(): string | undefined {
  assertServerContext();
  const key = process.env.GEMINI_API_KEY?.trim();
  return key && key.length > 0 ? key : undefined;
}

export function getSupabaseConfig(): {
  url: string;
  serverKey: string;
} | null {
  assertServerContext();
  const url = (
    process.env.SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    ""
  ).replace(/\/+$/, "");
  const serverKey =
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "";
  if (!url || !serverKey) return null;
  return { url, serverKey };
}

export function getSupabaseRealtimePublicConfig(): {
  url: string;
  anonKey: string;
} | null {
  assertServerContext();
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    ""
  ).replace(/\/+$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  if (!url || !anonKey || !/^https:\/\//i.test(url)) return null;
  return { url, anonKey };
}

export function getSupabaseRealtimeSigningConfig(): {
  keyId: string;
  privateKey: string | SigningJwk;
} | null {
  assertServerContext();
  const configuredKeyId = process.env.SUPABASE_REALTIME_SIGNING_KEY_ID?.trim() ?? "";
  const configuredRawKey = process.env.SUPABASE_REALTIME_SIGNING_KEY?.trim() ?? "";
  const keyFile = process.env.SUPABASE_REALTIME_SIGNING_KEY_FILE?.trim() ?? "";
  let rawKey = configuredRawKey;
  if (!rawKey && keyFile) {
    try {
      rawKey = readFileSync(path.resolve(process.cwd(), keyFile), "utf8").trim();
    } catch {
      return null;
    }
  }
  rawKey = rawKey.replaceAll("\\n", "\n");
  let privateKey: string | SigningJwk;
  let embeddedKeyId = "";
  if (rawKey.startsWith("[") || rawKey.startsWith("{")) {
    try {
      const parsed = JSON.parse(rawKey) as
        | SigningJwk
        | SigningJwk[]
        | (SigningJwk & { keys?: SigningJwk[] });
      const availableKeys = Array.isArray(parsed)
        ? parsed
        : "keys" in parsed && Array.isArray(parsed.keys)
          ? parsed.keys
          : [parsed];
      const privateKeys = availableKeys.filter(
        (item) => item.kty === "EC" && item.crv === "P-256" && item.d,
      );
      const jwk = configuredKeyId
        ? privateKeys.find((item) => item.kid === configuredKeyId)
        : privateKeys.length === 1
          ? privateKeys[0]
          : undefined;
      if (!jwk || jwk.kty !== "EC" || jwk.crv !== "P-256" || !jwk.d) return null;
      privateKey = jwk;
      embeddedKeyId = typeof jwk.kid === "string" ? jwk.kid : "";
    } catch {
      return null;
    }
  } else if (rawKey.includes("PRIVATE KEY") && configuredKeyId) {
    privateKey = rawKey;
  } else {
    return null;
  }
  const keyId = configuredKeyId || embeddedKeyId;
  if (!keyId || keyId.length > 128) return null;
  return { keyId, privateKey };
}

export function getUpstashRedisConfig(): {
  url: string;
  token: string;
} | null {
  assertServerContext();
  const url = (process.env.UPSTASH_REDIS_REST_URL?.trim() ?? "").replace(
    /\/+$/,
    "",
  );
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ?? "";
  if (!url || !token) return null;
  return { url, token };
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  from: string;
}

export function getSmtpConfig(): SmtpConfig | null {
  assertServerContext();
  const host = process.env.SMTP_HOST?.trim() ?? "";
  const port = Number(process.env.SMTP_PORT ?? 587);
  const user = process.env.SMTP_USER?.trim() ?? "";
  const configuredPassword = process.env.SMTP_PASSWORD?.trim() ?? "";
  const password =
    host.toLowerCase() === "smtp.gmail.com"
      ? configuredPassword.replace(/\s+/g, "")
      : configuredPassword;
  const from = process.env.SMTP_FROM?.trim() ?? "";
  if (
    !host ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65_535 ||
    !user ||
    !password ||
    !from
  ) {
    return null;
  }
  return {
    host,
    port,
    secure: process.env.SMTP_SECURE?.trim().toLowerCase() === "true" || port === 465,
    user,
    password,
    from,
  };
}

export function isCaptchaConfigured(): boolean {
  assertServerContext();
  return Boolean(
    process.env.NEXT_PUBLIC_HCAPTCHA_SITE_KEY?.trim() &&
      process.env.HCAPTCHA_SECRET_KEY?.trim(),
  );
}

export function getSessionSecret(): string {
  assertServerContext();
  const sessionSecret = process.env.SESSION_SECRET?.trim() ?? "";

  if (isHostedProduction()) {
    if (!sessionSecret) {
      throw new Error(
        "SESSION_SECRET wajib diset pada deployment produksi (minimal 32 karakter acak).",
      );
    }
    if (sessionSecret.length < MIN_PROD_SESSION_SECRET_LEN) {
      throw new Error(
        `SESSION_SECRET terlalu pendek untuk produksi (minimal ${MIN_PROD_SESSION_SECRET_LEN} karakter).`,
      );
    }
    return sessionSecret;
  }

  const explicit =
    sessionSecret ||
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "";
  if (explicit.length >= MIN_DEV_SESSION_SECRET_LEN) {
    return explicit;
  }

  if (process.env.NODE_ENV === "production" && !warnedProdFallback) {
    warnedProdFallback = true;
    console.warn(
      "[Racik Security] SESSION_SECRET belum diset; menggunakan fallback lokal. Set SESSION_SECRET (>=32 karakter) untuk produksi.",
    );
  }
  return DEV_FALLBACK_SECRET;
}

export function assertNoPublicSecrets(): string[] {
  assertServerContext();
  const warnings: string[] = [];
  if (process.env.NEXT_PUBLIC_GEMINI_API_KEY?.trim()) {
    warnings.push("NEXT_PUBLIC_GEMINI_API_KEY terdeteksi di environment publik.");
  }
  if (process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    warnings.push(
      "NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY terdeteksi di environment publik.",
    );
  }
  if (process.env.NEXT_PUBLIC_SUPABASE_SECRET_KEY?.trim()) {
    warnings.push("NEXT_PUBLIC_SUPABASE_SECRET_KEY terdeteksi di environment publik.");
  }
  return warnings;
}

export interface ProductionReadinessStatus {
  ready: boolean;
  strictProduction: boolean;
  sessionSecretConfigured: boolean;
  supabaseConfigured: boolean;
  smtpConfigured: boolean;
  captchaConfigured: boolean;
  redisConfigured: boolean;
  geminiConfigured: boolean;
  publicSecretWarnings: string[];
  modes: {
    accounts: "supabase" | "local-file";
    workspaceSync: "supabase" | "local-file";
    rateLimit: "upstash-redis" | "in-memory";
    ai: "gemini+deterministic" | "deterministic-only";
  };
}

export function getProductionReadinessStatus(): ProductionReadinessStatus {
  assertServerContext();
  const strictProduction = isHostedProduction();
  const sessionSecretConfigured =
    (process.env.SESSION_SECRET?.trim().length ?? 0) >=
    MIN_PROD_SESSION_SECRET_LEN;
  const supabaseConfigured = getSupabaseConfig() !== null;
  const smtpConfigured = getSmtpConfig() !== null;
  const captchaConfigured = isCaptchaConfigured();
  const redisConfigured = getUpstashRedisConfig() !== null;
  const geminiConfigured = getGeminiApiKey() !== undefined;
  const publicSecretWarnings = assertNoPublicSecrets();

  const ready =
    publicSecretWarnings.length === 0 &&
    (!strictProduction ||
      (sessionSecretConfigured &&
        supabaseConfigured &&
        smtpConfigured &&
        captchaConfigured &&
        redisConfigured));

  return {
    ready,
    strictProduction,
    sessionSecretConfigured,
    supabaseConfigured,
    smtpConfigured,
    captchaConfigured,
    redisConfigured,
    geminiConfigured,
    publicSecretWarnings,
    modes: {
      accounts: supabaseConfigured ? "supabase" : "local-file",
      workspaceSync: supabaseConfigured ? "supabase" : "local-file",
      rateLimit: redisConfigured ? "upstash-redis" : "in-memory",
      ai: geminiConfigured ? "gemini+deterministic" : "deterministic-only",
    },
  };
}
