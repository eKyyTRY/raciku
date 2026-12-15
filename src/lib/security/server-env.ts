/**
 * Server-only environment and secret accessor.
 * Guards at runtime against accidental execution inside browser bundles
 * without requiring the external `server-only` bundler shim.
 */

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error("Akses modul konfigurasi server tidak diizinkan di browser.");
  }
}

export function getGeminiApiKey(): string | undefined {
  assertServerContext();
  const key = process.env.GEMINI_API_KEY?.trim();
  return key && key.length > 0 ? key : undefined;
}

export function getSessionSecret(): string {
  assertServerContext();
  const explicit =
    process.env.SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (explicit && explicit.length >= 16) {
    return explicit;
  }
  return "racik-local-hmac-dev-secret-change-in-prod-v1";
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
  return warnings;
}
