import { isHostedProduction } from "@/lib/security/server-env";

type TurnstileResult =
  | { ok: true }
  | { ok: false; reason: "configuration" | "verification" };

export async function verifyTurnstileToken(
  rawToken: unknown,
): Promise<TurnstileResult> {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? "";
  const secretKey = process.env.TURNSTILE_SECRET_KEY?.trim() ?? "";

  if (!siteKey && !secretKey && !isHostedProduction()) return { ok: true };
  if (!siteKey || !secretKey) return { ok: false, reason: "configuration" };
  if (typeof rawToken !== "string" || rawToken.length < 1 || rawToken.length > 2048) {
    return { ok: false, reason: "verification" };
  }

  try {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret: secretKey, response: rawToken }),
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!response.ok) return { ok: false, reason: "verification" };
    const result = (await response.json()) as { success?: unknown };
    return result.success === true
      ? { ok: true }
      : { ok: false, reason: "verification" };
  } catch {
    return { ok: false, reason: "verification" };
  }
}

export function turnstileErrorMessage(
  reason: "configuration" | "verification",
): string {
  return reason === "configuration"
    ? "Verifikasi keamanan belum dikonfigurasi. Hubungi pengelola aplikasi."
    : "Verifikasi keamanan gagal atau kedaluwarsa. Coba lagi.";
}
