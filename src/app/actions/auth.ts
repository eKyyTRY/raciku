"use server";

import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  authenticateAccount,
  changeOwnPassword,
  clearPasswordResetToken,
  createPasswordResetToken,
  DEMO_CASHIER_EMAIL,
  DEMO_OWNER_EMAIL,
  getAccountByEmail,
  persistAccountToSupabase,
  registerOwnerAccount,
  resetPasswordWithToken,
  syncAccountStoreWithSupabase,
} from "@/lib/security/account-store";
import { checkAuthRateLimitDistributed } from "@/lib/security/rate-limit";
import {
  DEFAULT_CASHIER_PERMISSIONS,
  defaultLandingRoute,
  OWNER_PERMISSIONS,
} from "@/lib/security/rbac";
import { cleanSingleLineText } from "@/lib/security/sanitize";
import { getSupabaseConfig } from "@/lib/security/server-env";
import {
  SESSION_COOKIE,
  encodeSession,
  getSession,
  type SessionUserInput,
} from "@/lib/session";

export type AuthState = { error?: string };

export type PasswordChangeResult =
  | { ok: true }
  | { ok: false; error: string };

export type PasswordRecoveryResult = {
  ok: boolean;
  message: string;
};

async function resolveClientIp(): Promise<string> {
  try {
    const headerStore = await headers();
    const forwarded = headerStore.get("x-forwarded-for")?.trim();
    const realIp = headerStore.get("x-real-ip")?.trim();
    if (forwarded) {
      return forwarded.split(",")[0]?.trim() || "local";
    }
    if (realIp) {
      return realIp;
    }
  } catch {
    // Direct server-action invocation outside HTTP request context falls back to local.
  }
  return "local";
}

async function startSession(user: SessionUserInput) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, encodeSession(user), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function loginAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = cleanSingleLineText(formData.get("email"), 120).toLowerCase();
  const password = String(formData.get("password") ?? "");

  const ip = await resolveClientIp();
  const rlEmail = await checkAuthRateLimitDistributed(`login:email:${email || "anon"}`, 10);
  const rlIp = await checkAuthRateLimitDistributed(`login:ip:${ip}`, 30);
  if (!rlEmail.allowed || !rlIp.allowed) {
    return {
      error: "Terlalu banyak percobaan masuk. Silakan tunggu sekitar 1 menit.",
    };
  }

  await syncAccountStoreWithSupabase();
  const result = authenticateAccount(email, password);
  if (!result.ok) {
    return { error: result.error };
  }
  await persistAccountToSupabase(result.account.email);

  const acc = result.account;
  await startSession({
    name: acc.name,
    email: acc.email,
    business: acc.business,
    plan: acc.plan,
    role: acc.role,
    workspaceKey: acc.workspaceKey,
    permissions: acc.permissions,
  });

  redirect(defaultLandingRoute(acc.role, acc.permissions));
}

export async function registerAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const name = cleanSingleLineText(formData.get("name"), 80);
  const business = cleanSingleLineText(formData.get("business"), 100);
  const email = cleanSingleLineText(formData.get("email"), 120).toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  const ip = await resolveClientIp();
  const rlEmail = await checkAuthRateLimitDistributed(`register:email:${email || "anon"}`, 8);
  const rlIp = await checkAuthRateLimitDistributed(`register:ip:${ip}`, 20);
  if (!rlEmail.allowed || !rlIp.allowed) {
    return {
      error: "Terlalu banyak percobaan pendaftaran. Silakan tunggu sekitar 1 menit.",
    };
  }

  if (password !== confirm) {
    return { error: "Konfirmasi kata sandi belum sama." };
  }

  if (formData.get("terms") !== "on") {
    return {
      error: "Anda harus menyetujui Syarat & Ketentuan dan Kebijakan Privasi.",
    };
  }

  await syncAccountStoreWithSupabase(true);
  const reg = registerOwnerAccount({ name, business, email, password });
  if (!reg.ok) {
    return { error: reg.error };
  }
  await persistAccountToSupabase(reg.account.email);

  const acc = reg.account;
  await startSession({
    name: acc.name,
    email: acc.email,
    business: acc.business,
    plan: acc.plan,
    role: acc.role,
    workspaceKey: acc.workspaceKey,
    permissions: acc.permissions,
  });
  redirect("/onboarding");
}

export async function changeOwnPasswordAction(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<PasswordChangeResult> {
  const session = await getSession();
  if (!session) {
    return { ok: false, error: "Sesi telah berakhir. Silakan masuk kembali." };
  }

  const rl = await checkAuthRateLimitDistributed(
    `password-change:${session.email}`,
    5,
  );
  if (!rl.allowed) {
    return {
      ok: false,
      error: "Terlalu banyak percobaan. Coba lagi sekitar 1 menit.",
    };
  }
  if (input.newPassword !== input.confirmPassword) {
    return { ok: false, error: "Konfirmasi kata sandi baru belum sama." };
  }

  await syncAccountStoreWithSupabase(true);
  const result = changeOwnPassword(
    session.email,
    input.currentPassword,
    input.newPassword,
  );
  if (!result.ok) return result;

  const passwordSaved = await persistAccountToSupabase(session.email);
  if (getSupabaseConfig() && !passwordSaved) {
    return {
      ok: false,
      error: "Kata sandi belum tersimpan. Coba lagi sebentar.",
    };
  }
  return { ok: true };
}

export async function requestPasswordResetAction(
  rawEmail: string,
): Promise<PasswordRecoveryResult> {
  const email = cleanSingleLineText(rawEmail, 120).toLowerCase();
  const ip = await resolveClientIp();
  const rlEmail = await checkAuthRateLimitDistributed(
    `password-reset:email:${email || "anon"}`,
    3,
  );
  const rlIp = await checkAuthRateLimitDistributed(`password-reset:ip:${ip}`, 10);
  if (!rlEmail.allowed || !rlIp.allowed) {
    return {
      ok: false,
      message: "Terlalu banyak permintaan. Coba lagi sekitar 1 menit.",
    };
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RACIK_EMAIL_FROM?.trim();
  const appUrl = process.env.RACIK_PUBLIC_URL?.trim();
  let baseUrl: URL;
  try {
    baseUrl = new URL(appUrl ?? "");
    if (baseUrl.protocol !== "https:" && baseUrl.protocol !== "http:") {
      throw new Error("Invalid protocol");
    }
  } catch {
    return {
      ok: false,
      message:
        "Pemulihan sandi belum dikonfigurasi. Hubungi administrator toko.",
    };
  }
  if (!apiKey || !from) {
    return {
      ok: false,
      message:
        "Pemulihan sandi belum dikonfigurasi. Hubungi administrator toko.",
    };
  }

  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    await syncAccountStoreWithSupabase(true);
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString();
    if (createPasswordResetToken(email, token, expiresAt)) {
      const tokenSaved = await persistAccountToSupabase(email);
      if (getSupabaseConfig() && !tokenSaved) {
        clearPasswordResetToken(email);
        return {
          ok: false,
          message: "Layanan reset sedang bermasalah. Coba lagi sebentar.",
        };
      }
      const resetUrl = new URL("/reset-password", baseUrl);
      resetUrl.hash = new URLSearchParams({ email, token }).toString();
      try {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from,
            to: [email],
            subject: "Reset kata sandi Raciku",
            html: `<p>Kami menerima permintaan reset kata sandi akun Raciku Anda.</p><p><a href="${resetUrl.toString()}">Buat kata sandi baru</a></p><p>Tautan berlaku selama 30 menit. Jika Anda tidak meminta reset, abaikan email ini.</p>`,
            text: `Buat kata sandi baru melalui tautan ini: ${resetUrl.toString()} (berlaku 30 menit). Jika bukan Anda, abaikan email ini.`,
          }),
          signal: AbortSignal.timeout(8_000),
        });
        if (!response.ok) {
          clearPasswordResetToken(email);
          await persistAccountToSupabase(email);
        }
      } catch {
        clearPasswordResetToken(email);
        await persistAccountToSupabase(email);
      }
    }
  }

  return {
    ok: true,
    message:
      "Jika email tersebut terdaftar, tautan reset akan dikirim. Periksa kotak masuk Anda.",
  };
}

export async function resetPasswordAction(input: {
  email: string;
  token: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<PasswordRecoveryResult> {
  const email = cleanSingleLineText(input.email, 120).toLowerCase();
  const ip = await resolveClientIp();
  const rl = await checkAuthRateLimitDistributed(
    `password-reset-complete:${email || "anon"}:${ip}`,
    5,
  );
  if (!rl.allowed) {
    return {
      ok: false,
      message: "Terlalu banyak percobaan. Coba lagi sekitar 1 menit.",
    };
  }
  if (input.newPassword !== input.confirmPassword) {
    return { ok: false, message: "Konfirmasi kata sandi belum sama." };
  }
  if (input.token.length < 32 || input.token.length > 100) {
    return {
      ok: false,
      message: "Tautan reset tidak valid atau sudah kedaluwarsa.",
    };
  }

  await syncAccountStoreWithSupabase(true);
  const result = resetPasswordWithToken(email, input.token, input.newPassword);
  if (!result.ok) return { ok: false, message: result.error };

  const passwordSaved = await persistAccountToSupabase(email);
  if (getSupabaseConfig() && !passwordSaved) {
    return {
      ok: false,
      message: "Kata sandi belum tersimpan. Coba lagi sebentar.",
    };
  }
  return { ok: true, message: "Kata sandi berhasil direset. Silakan masuk." };
}

export async function demoLoginAction() {
  const acc = getAccountByEmail(DEMO_OWNER_EMAIL);
  await startSession({
    name: acc?.name ?? "Ayu Lestari",
    email: DEMO_OWNER_EMAIL,
    business: acc?.business ?? "Kedai Kopi Senja",
    plan: "Demo",
    role: "owner",
    workspaceKey: DEMO_OWNER_EMAIL,
    permissions: acc?.permissions ?? OWNER_PERMISSIONS,
  });

  redirect("/dashboard");
}

export async function demoCashierLoginAction() {
  const acc = getAccountByEmail(DEMO_CASHIER_EMAIL);
  const perms = acc?.permissions ?? DEFAULT_CASHIER_PERMISSIONS;
  await startSession({
    name: acc?.name ?? "Raka Pratama",
    email: DEMO_CASHIER_EMAIL,
    business: acc?.business ?? "Kedai Kopi Senja",
    plan: "Demo",
    role: "cashier",
    workspaceKey: DEMO_OWNER_EMAIL,
    permissions: perms,
  });

  redirect(defaultLandingRoute("cashier", perms));
}

export async function logoutAction() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect("/");
}
