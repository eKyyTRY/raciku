import { isHostedProduction } from "@/lib/security/server-env";

type CaptchaResult =
  | { ok: true }
  | { ok: false; reason: "configuration" | "verification" };

export async function verifyCaptchaToken(
  rawToken: unknown,
): Promise<CaptchaResult> {
  const siteKey = process.env.NEXT_PUBLIC_HCAPTCHA_SITE_KEY?.trim() ?? "";
  const secretKey = process.env.HCAPTCHA_SECRET_KEY?.trim() ?? "";

  if (!siteKey && !secretKey && !isHostedProduction()) return { ok: true };
  if (!siteKey || !secretKey) return { ok: false, reason: "configuration" };
  if (typeof rawToken !== "string" || rawToken.length < 1 || rawToken.length > 4096) {
    return { ok: false, reason: "verification" };
  }

  try {
    const body = new URLSearchParams({
      secret: secretKey,
      response: rawToken,
      sitekey: siteKey,
    });
    const response = await fetch("https://api.hcaptcha.com/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) return { ok: false, reason: "verification" };
    const result = (await response.json()) as { success?: unknown };
    return result.success === true
      ? { ok: true }
      : { ok: false, reason: "verification" };
  } catch {
    return { ok: false, reason: "verification" };
  }
}

export function captchaErrorMessage(
  reason: "configuration" | "verification",
): string {
  return reason === "configuration"
    ? "Verifikasi keamanan belum dikonfigurasi. Hubungi pengelola aplikasi."
    : "Verifikasi gambar gagal atau kedaluwarsa. Silakan coba lagi.";
}
