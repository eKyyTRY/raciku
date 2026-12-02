"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, encodeSession, type SessionUser } from "@/lib/session";

export type AuthState = { error?: string };

const DEMO_EMAIL = "ayu@racik.id";
const DEMO_PASSWORD = "racik123";

function titleCaseFromEmail(email: string) {
  const local = email.split("@")[0] ?? "pemilik";
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

async function startSession(user: SessionUser) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, encodeSession(user), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function loginAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Alamat email belum benar." };
  }
  if (password.length < 6) {
    return { error: "Kata sandi minimal 6 karakter." };
  }
  if (email === DEMO_EMAIL && password !== DEMO_PASSWORD) {
    return { error: "Kata sandi akun demo adalah racik123." };
  }

  const isDemo = email === DEMO_EMAIL;
  await startSession({
    name: isDemo ? "Ayu Lestari" : titleCaseFromEmail(email),
    email,
    business: isDemo ? "Kedai Kopi Senja" : "Usaha Baru",
    plan: isDemo ? "Demo" : "Gratis",
  });

  redirect("/dashboard");
}

export async function registerAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const name = String(formData.get("name") ?? "").trim();
  const business = String(formData.get("business") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (name.length < 2) return { error: "Nama kamu belum diisi." };
  if (business.length < 2) return { error: "Nama usaha belum diisi." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Alamat email belum benar." };
  }
  if (password.length < 6) {
    return { error: "Kata sandi minimal 6 karakter." };
  }
  if (password !== confirm) {
    return { error: "Konfirmasi kata sandi belum sama." };
  }

  await startSession({ name, email, business, plan: "Gratis" });
  redirect("/onboarding");
}

export async function demoLoginAction() {
  await startSession({
    name: "Ayu Lestari",
    email: DEMO_EMAIL,
    business: "Kedai Kopi Senja",
    plan: "Demo",
  });

  redirect("/dashboard");
}

export async function logoutAction() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect("/login");
}
