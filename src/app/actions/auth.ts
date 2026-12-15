"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  authenticateAccount,
  DEMO_CASHIER_EMAIL,
  DEMO_OWNER_EMAIL,
  getAccountByEmail,
  registerOwnerAccount,
} from "@/lib/security/account-store";
import { checkAuthRateLimit } from "@/lib/security/rate-limit";
import {
  DEFAULT_CASHIER_PERMISSIONS,
  defaultLandingRoute,
  OWNER_PERMISSIONS,
} from "@/lib/security/rbac";
import { cleanSingleLineText } from "@/lib/security/sanitize";
import {
  SESSION_COOKIE,
  encodeSession,
  type SessionUserInput,
} from "@/lib/session";

export type AuthState = { error?: string };

async function resolveAuthRateKey(prefix: string, email: string): Promise<string> {
  let ip = "local";
  try {
    const headerStore = await headers();
    const forwarded = headerStore.get("x-forwarded-for")?.trim();
    const realIp = headerStore.get("x-real-ip")?.trim();
    if (forwarded) {
      ip = forwarded.split(",")[0]?.trim() || "local";
    } else if (realIp) {
      ip = realIp;
    }
  } catch {
    // Direct server-action invocation outside HTTP request context falls back to local.
  }
  return `${prefix}:${ip}:${email || "anon"}`;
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

  const rateKey = await resolveAuthRateKey("login", email);
  const rl = checkAuthRateLimit(rateKey);
  if (!rl.allowed) {
    return {
      error: "Terlalu banyak percobaan masuk. Silakan tunggu sekitar 1 menit.",
    };
  }

  const result = authenticateAccount(email, password);
  if (!result.ok) {
    return { error: result.error };
  }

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

  const rateKey = await resolveAuthRateKey("register", email);
  const rl = checkAuthRateLimit(rateKey);
  if (!rl.allowed) {
    return {
      error: "Terlalu banyak percobaan pendaftaran. Silakan tunggu sekitar 1 menit.",
    };
  }

  if (password !== confirm) {
    return { error: "Konfirmasi kata sandi belum sama." };
  }

  const reg = registerOwnerAccount({ name, business, email, password });
  if (!reg.ok) {
    return { error: reg.error };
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
  redirect("/login");
}
