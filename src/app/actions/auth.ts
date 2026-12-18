"use server";

import { createHash, randomInt, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  authenticateAccount,
  changeOwnPassword,
  clearPasswordResetToken,
  createPasswordResetToken,
  discardUnsyncedAccount,
  DEMO_CASHIER_EMAIL,
  DEMO_OWNER_EMAIL,
  insertNewAccountToSupabase,
  hashPassword,
  getAccountByEmail,
  persistAccountToSupabase,
  registerOwnerAccount,
  restorePendingEmailVerification,
  resetPasswordWithToken,
  setEmailVerificationCode,
  verifyAccountEmail,
  syncAccountStoreWithSupabase,
} from "@/lib/security/account-store";
import {
  checkAuthRateLimitDistributed,
  claimAuthCooldownDistributed,
  resolveTrustedClientIp,
} from "@/lib/security/rate-limit";
import {
  DEFAULT_CASHIER_PERMISSIONS,
  defaultLandingRoute,
  OWNER_PERMISSIONS,
} from "@/lib/security/rbac";
import { cleanSingleLineText } from "@/lib/security/sanitize";
import { getSmtpConfig, getSupabaseConfig, isHostedProduction } from "@/lib/security/server-env";
import {
  captchaErrorMessage,
  verifyCaptchaToken,
} from "@/lib/security/captcha";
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
  retryAfterSec?: number;
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

function emailFrame(title: string, greeting: string, content: string, buttonLabel: string, buttonUrl: string): string {
  const safeTitle = escapeHtml(title);
  const safeGreeting = greeting ? `Halo ${escapeHtml(greeting)},` : "Halo,";
  const safeUrl = escapeHtml(buttonUrl);
  let logo = "";
  try {
    const appUrl = process.env.RACIK_PUBLIC_URL?.trim();
    if (!appUrl) throw new Error("Public URL is not configured");
    const logoUrl = new URL("/racik-mark-brand.png", appUrl);
    if (logoUrl.protocol === "https:") {
      logo = `<img src="${escapeHtml(logoUrl.toString())}" width="48" height="48" alt="" style="display:block;margin:0 auto 8px">`;
    }
  } catch {
    // Keep the wordmark when public URL is not available.
  }
  return `<!doctype html><html><body style="margin:0;background:#f5f1ee;font-family:Arial,Helvetica,sans-serif;color:#29221e"><div style="padding:32px 12px"><div style="max-width:560px;margin:auto;background:#fff;border:1px solid #eadfd8;border-radius:16px;overflow:hidden"><div style="padding:24px;text-align:center;border-bottom:1px solid #f1e8e2">${logo}<div style="font-size:24px;font-weight:700;color:#ea580c">Raciku</div></div><div style="padding:32px 28px;text-align:center"><h1 style="font-size:22px;margin:0 0 12px">${safeTitle}</h1><p style="font-size:15px;line-height:1.6;margin:0 0 22px">${safeGreeting}</p>${content}<p style="margin:26px 0"><a href="${safeUrl}" style="display:inline-block;padding:13px 24px;border-radius:8px;background:#ea580c;color:#fff;text-decoration:none;font-weight:700">${escapeHtml(buttonLabel)}</a></p><p style="font-size:13px;line-height:1.6;color:#776a62">Jika Anda tidak meminta ini, abaikan email ini.</p></div><div style="padding:18px;text-align:center;background:#fdfaf8;color:#887a72;font-size:12px">RACIKU · WORKSPACE USAHA</div></div></div></body></html>`;
}

async function sendAuthEmail(to: string, subject: string, html: string, text: string): Promise<void> {
  const smtp = getSmtpConfig();
  if (!smtp) throw new Error("SMTP is not configured");
  const transporter = nodemailer.createTransport({ host: smtp.host, port: smtp.port, secure: smtp.secure, requireTLS: !smtp.secure, auth: { user: smtp.user, pass: smtp.password }, connectionTimeout: 8_000, greetingTimeout: 8_000, socketTimeout: 12_000 });
  await transporter.sendMail({ from: smtp.from, to, subject, html, text });
}

function emailRateKey(email: string): string {
  return createHash("sha256").update(email).digest("hex");
}

async function refreshAuthAccountStore(): Promise<boolean> {
  const result = await syncAccountStoreWithSupabase(true);
  return result.ok && (!isHostedProduction() || result.mode === "supabase");
}

async function resolveClientIp(): Promise<string> {
  try {
    const headerStore = await headers();
    return resolveTrustedClientIp(headerStore);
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

  const captcha = await verifyCaptchaToken(formData.get("captchaToken"));
  if (!captcha.ok) return { error: captchaErrorMessage(captcha.reason) };

  if (isHostedProduction() && !getSupabaseConfig()) {
    return { error: "Layanan akun sedang tidak tersedia. Coba lagi sebentar." };
  }

  const accountSync = await syncAccountStoreWithSupabase();
  if (!accountSync.ok && getSupabaseConfig()) {
    return { error: "Layanan akun sedang tidak tersedia. Coba lagi sebentar." };
  }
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

  const captcha = await verifyCaptchaToken(formData.get("captchaToken"));
  if (!captcha.ok) return { error: captchaErrorMessage(captcha.reason) };

  if (password !== confirm) {
    return { error: "Konfirmasi kata sandi belum sama." };
  }

  if (formData.get("terms") !== "on") {
    return {
      error: "Anda harus menyetujui Syarat & Ketentuan dan Kebijakan Privasi.",
    };
  }

  const smtp = isHostedProduction() ? getSmtpConfig() : null;
  const publicUrl = process.env.RACIK_PUBLIC_URL?.trim();
  if (isHostedProduction() && (!smtp || !publicUrl || !getSupabaseConfig())) {
    return { error: "Pendaftaran email belum siap. Coba lagi nanti." };
  }

  const accountSyncOk = await refreshAuthAccountStore();
  if (!accountSyncOk && (isHostedProduction() || getSupabaseConfig())) {
    return { error: "Layanan akun sedang tidak tersedia. Coba lagi sebentar." };
  }
  const reg = registerOwnerAccount({
    name,
    business,
    email,
    password,
    requireEmailVerification: isHostedProduction(),
  });
  if (!reg.ok) {
    if (reg.error.startsWith("Email ini sudah terdaftar")) {
      if (isHostedProduction()) {
        // Match the expensive password derivation from a successful signup and
        // send both cases to the same screen without confirming account state.
        hashPassword(password);
        const cooldown = await claimAuthCooldownDistributed(
          `verify:${emailRateKey(email)}`,
          60_000,
        );
        const resendAfter = Date.now() + Math.max(1, cooldown.retryAfterSec) * 1000;
        redirect(
          `/verifikasi-email#${new URLSearchParams({
            email,
            delivery: "check",
            resendAfter: String(resendAfter),
          }).toString()}`,
        );
      }
      return { error: "Pendaftaran tidak dapat diproses. Silakan masuk atau pulihkan kata sandi." };
    }
    return { error: reg.error };
  }
  const requiresEmailVerification = isHostedProduction();
  const verificationCode = requiresEmailVerification
    ? String(randomInt(0, 1_000_000)).padStart(6, "0")
    : "";
  if (
    requiresEmailVerification &&
    !setEmailVerificationCode(
      email,
      verificationCode,
      new Date(Date.now() + 10 * 60_000).toISOString(),
    )
  ) {
    discardUnsyncedAccount(reg.account.email, reg.account.id);
    return { error: "Kode verifikasi belum dapat disiapkan. Coba daftar lagi." };
  }
  const supabaseConfigured = Boolean(getSupabaseConfig());
  const accountSaved = supabaseConfigured
    ? await insertNewAccountToSupabase(reg.account.email)
    : !requiresEmailVerification;
  if ((requiresEmailVerification || supabaseConfigured) && !accountSaved) {
    discardUnsyncedAccount(reg.account.email, reg.account.id);
    return { error: "Akun belum tersimpan. Silakan coba daftar kembali." };
  }

  if (requiresEmailVerification) {
    const verifyUrl = new URL("/verifikasi-email", publicUrl!);
    const initialCooldown = await claimAuthCooldownDistributed(`verify:${emailRateKey(email)}`, 60_000);
    const initialDailyQuota = await checkAuthRateLimitDistributed(`verify:day:${emailRateKey(email)}`, 5, 86_400_000);
    const resendAfter = Date.now() + Math.max(
      1,
      initialCooldown.allowed ? 60 : initialCooldown.retryAfterSec,
    ) * 1000;
    verifyUrl.hash = new URLSearchParams({
      email,
      delivery: "check",
      resendAfter: String(resendAfter),
    }).toString();
    if (initialCooldown.allowed && initialDailyQuota.allowed) {
      try {
        await sendAuthEmail(email, "Verifikasi email Raciku", emailFrame("Verifikasi email Anda", name, `<p style="font-size:14px;line-height:1.6">Masukkan kode berikut untuk mengaktifkan akun Raciku:</p><div style="display:inline-block;margin:8px 0 12px;padding:14px 24px;border:1px solid #eadfd8;border-radius:10px;color:#9a3412;font-size:30px;font-weight:700;letter-spacing:8px">${verificationCode}</div><p style="font-size:13px;color:#776a62">Kode berlaku selama 10 menit.</p>`, "Buka verifikasi", verifyUrl.toString()), `Kode verifikasi Raciku: ${verificationCode}. Kode berlaku 10 menit.`);
      } catch (error) {
        const smtpError = error as { code?: unknown; command?: unknown; responseCode?: unknown };
        console.error("[Racik Auth] Verification email delivery failed", { code: typeof smtpError.code === "string" ? smtpError.code : "unknown", command: typeof smtpError.command === "string" ? smtpError.command : "unknown", responseCode: typeof smtpError.responseCode === "number" ? smtpError.responseCode : undefined });
      }
    }
    redirect(`/verifikasi-email#${new URLSearchParams({ email, delivery: "check", resendAfter: String(resendAfter) }).toString()}`);
  }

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

export async function resendEmailVerificationAction(emailInput: string, captchaToken: string): Promise<PasswordRecoveryResult> {
  const email = cleanSingleLineText(emailInput, 120).toLowerCase();
  const ip = await resolveClientIp();
  const hashed = emailRateKey(email || "anon");
  const captcha = await verifyCaptchaToken(captchaToken);
  if (!captcha.ok) return { ok: false, message: captchaErrorMessage(captcha.reason) };
  const cooldown = await claimAuthCooldownDistributed(`verify:${hashed}`, 60_000);
  if (!cooldown.allowed) {
    return {
      ok: false,
      message: "Kode baru saja diminta. Tunggu sebelum meminta kode lagi.",
      retryAfterSec: cooldown.retryAfterSec,
    };
  }
  const ipLimit = await checkAuthRateLimitDistributed(`verify:ip:${ip}`, 10, 3_600_000);
  if (!ipLimit.allowed) {
    return {
      ok: false,
      message: "Batas permintaan dari jaringan ini tercapai. Coba lagi setelah waktu tunggu.",
      retryAfterSec: ipLimit.retryAfterSec,
    };
  }
  const daily = await checkAuthRateLimitDistributed(`verify:day:${hashed}`, 5, 86_400_000);
  if (!daily.allowed) {
    return {
      ok: false,
      message: "Batas kirim kode hari ini tercapai. Coba lagi setelah waktu tunggu.",
      retryAfterSec: daily.retryAfterSec,
    };
  }
  if (!(await refreshAuthAccountStore()) && (isHostedProduction() || getSupabaseConfig())) {
    return { ok: false, message: "Layanan verifikasi sedang tidak tersedia. Coba lagi sebentar." };
  }
  const account = getAccountByEmail(email);
  if (account && !account.emailVerifiedAt) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const codeSet = setEmailVerificationCode(email, code, new Date(Date.now() + 10 * 60_000).toISOString());
    if (!codeSet) {
      return { ok: true, message: "Jika akun tersebut menunggu verifikasi, kode akan dikirim ke emailnya." };
    }
    const codeSaved = await persistAccountToSupabase(email);
    if (getSupabaseConfig() && !codeSaved) {
      return { ok: true, message: "Jika akun tersebut menunggu verifikasi, kode akan dikirim ke emailnya." };
    }
    try {
      const baseUrl = process.env.RACIK_PUBLIC_URL?.trim() || "http://localhost:3000";
      const verifyUrl = new URL("/verifikasi-email", baseUrl);
      verifyUrl.hash = new URLSearchParams({ email }).toString();
      await sendAuthEmail(email, "Kode verifikasi Raciku", emailFrame("Kode verifikasi email", account.name, `<p style="font-size:14px">Masukkan kode verifikasi berikut:</p><div style="display:inline-block;padding:14px 24px;border:1px solid #eadfd8;border-radius:10px;color:#9a3412;font-size:30px;font-weight:700;letter-spacing:8px">${code}</div><p style="font-size:13px;color:#776a62">Kode berlaku 10 menit.</p>`, "Buka verifikasi", verifyUrl.toString()), `Kode verifikasi Raciku: ${code}. Kode berlaku 10 menit.`);
    } catch (error) { console.error("[Racik Auth] Verification email delivery failed", { code: (error as { code?: string }).code ?? "unknown" }); }
  }
  return { ok: true, message: "Jika akun tersebut menunggu verifikasi, kode akan dikirim ke emailnya." };
}

export async function verifyEmailAction(emailInput: string, codeInput: string, captchaToken: string): Promise<PasswordRecoveryResult> {
  const email = cleanSingleLineText(emailInput, 120).toLowerCase();
  const code = String(codeInput).replace(/\D/g, "").slice(0, 6);
  const ip = await resolveClientIp();
  const hashed = emailRateKey(email || "anon");
  const captcha = await verifyCaptchaToken(captchaToken);
  if (!captcha.ok) return { ok: false, message: captchaErrorMessage(captcha.reason) };
  const emailLimit = await checkAuthRateLimitDistributed(`verify-attempt:email:${hashed}`, 5, 10 * 60_000);
  const ipLimit = await checkAuthRateLimitDistributed(`verify-attempt:ip:${ip}`, 20, 10 * 60_000);
  if (!emailLimit.allowed || !ipLimit.allowed) return { ok: false, message: "Terlalu banyak percobaan. Coba lagi beberapa menit." };
  if (!(await refreshAuthAccountStore()) && (isHostedProduction() || getSupabaseConfig())) {
    return { ok: false, message: "Layanan verifikasi sedang tidak tersedia. Coba lagi sebentar." };
  }
  const result = verifyAccountEmail(email, code);
  if (!result.ok) return { ok: false, message: result.error ?? "Kode tidak valid atau sudah kedaluwarsa." };
  const verifiedSaved = await persistAccountToSupabase(email);
  if (getSupabaseConfig() && !verifiedSaved) {
    restorePendingEmailVerification(email, result.previousCodeHash, result.previousExpiresAt);
    return { ok: false, message: "Verifikasi belum tersimpan. Coba masukkan kode kembali." };
  }
  const acc = getAccountByEmail(email);
  if (!acc) return { ok: false, message: "Akun tidak ditemukan. Silakan daftar kembali." };
  await startSession({ name: acc.name, email: acc.email, business: acc.business, plan: acc.plan, role: acc.role, workspaceKey: acc.workspaceKey, permissions: acc.permissions });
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
  rawCaptchaToken: string,
): Promise<PasswordRecoveryResult> {
  const email = cleanSingleLineText(rawEmail, 120).toLowerCase();
  const ip = await resolveClientIp();
  const hashedEmail = emailRateKey(email || "anon");
  const rlEmail = await checkAuthRateLimitDistributed(
    `password-reset:email:${hashedEmail}`,
    3,
  );
  const rlIp = await checkAuthRateLimitDistributed(`password-reset:ip:${ip}`, 10);
  if (!rlEmail.allowed || !rlIp.allowed) {
    const retryAfterSec = Math.max(
      rlEmail.allowed ? 0 : rlEmail.retryAfterSec,
      rlIp.allowed ? 0 : rlIp.retryAfterSec,
    );
    return {
      ok: false,
      message: "Terlalu banyak permintaan. Coba lagi sekitar 1 menit.",
      retryAfterSec,
    };
  }

  const captcha = await verifyCaptchaToken(rawCaptchaToken);
  if (!captcha.ok) {
    return { ok: false, message: captchaErrorMessage(captcha.reason) };
  }

  const cooldown = await claimAuthCooldownDistributed(`password-reset:${hashedEmail}`, 60_000);
  const daily = await checkAuthRateLimitDistributed(`password-reset:day:${hashedEmail}`, 5, 86_400_000);
  if (!cooldown.allowed || !daily.allowed) {
    const retryAfterSec = Math.max(cooldown.allowed ? 0 : cooldown.retryAfterSec, daily.allowed ? 0 : daily.retryAfterSec);
    return { ok: false, message: "Tunggu sebelum meminta tautan reset lagi.", retryAfterSec };
  }

  const smtp = getSmtpConfig();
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
  if (!smtp) {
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
        await sendAuthEmail(email, "Reset kata sandi Raciku", emailFrame("Atur ulang kata sandi", "", "<p style=\"font-size:14px;line-height:1.6\">Kami menerima permintaan untuk mengatur ulang kata sandi akun Anda. Tautan ini berlaku selama 30 menit.</p>", "Buat kata sandi baru", resetUrl.toString()), `Buat kata sandi baru melalui tautan ini: ${resetUrl.toString()} (berlaku 30 menit). Jika bukan Anda, abaikan email ini.`);
      } catch (error) {
        const smtpError = error as {
          code?: unknown;
          command?: unknown;
          responseCode?: unknown;
        };
        console.error("[Racik Auth] Password-reset email delivery failed", {
          code: typeof smtpError.code === "string" ? smtpError.code : "unknown",
          command:
            typeof smtpError.command === "string"
              ? smtpError.command
              : "unknown",
          responseCode:
            typeof smtpError.responseCode === "number"
              ? smtpError.responseCode
              : undefined,
        });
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
  captchaToken: string;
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
  const captcha = await verifyCaptchaToken(input.captchaToken);
  if (!captcha.ok) {
    return { ok: false, message: captchaErrorMessage(captcha.reason) };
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
