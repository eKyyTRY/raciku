"use server";

import {
  createWorkspaceStaffAccount,
  deleteWorkspaceStaffAccount,
  isDemoSessionUser,
  listWorkspaceAccounts,
  persistAccountToSupabase,
  removeAccountFromSupabase,
  syncAccountStoreWithSupabase,
  updateWorkspaceStaffAccount,
  type PublicAccount,
} from "@/lib/security/account-store";
import { checkAuthRateLimitDistributed } from "@/lib/security/rate-limit";
import { getSupabaseConfig } from "@/lib/security/server-env";
import { getSession } from "@/lib/session";
import type { StaffPermissions, UserRole } from "@/types/racik";

export type UsersActionResult<T = PublicAccount[]> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export async function listUsersAction(): Promise<UsersActionResult<PublicAccount[]>> {
  const session = await getSession();
  if (!session) {
    return { ok: false, error: "Sesi telah berakhir. Silakan masuk kembali." };
  }
  if (session.role !== "owner") {
    return {
      ok: false,
      error: "Daftar seluruh akun pengguna hanya dapat diakses oleh Admin / Pemilik.",
    };
  }
  await syncAccountStoreWithSupabase();
  const accounts = listWorkspaceAccounts(session.workspaceKey);
  return { ok: true, data: accounts };
}

export async function createStaffAction(input: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  permissions?: Partial<StaffPermissions>;
}): Promise<UsersActionResult<PublicAccount[]>> {
  const session = await getSession();
  if (!session || session.role !== "owner") {
    return {
      ok: false,
      error: "Hanya akun Admin / Pemilik yang dapat menambahkan pengguna baru.",
    };
  }
  if (isDemoSessionUser(session)) {
    return {
      ok: false,
      error: "Pembuatan akun tim dinonaktifkan pada akun demo. Masuk atau daftar terlebih dahulu.",
    };
  }

  const rl = await checkAuthRateLimitDistributed(`staff-create:${session.email}`, 20);
  if (!rl.allowed) {
    return {
      ok: false,
      error: "Terlalu banyak pembuatan akun dalam waktu singkat. Coba lagi sebentar.",
    };
  }

  await syncAccountStoreWithSupabase(true);
  const res = createWorkspaceStaffAccount(session, input);
  if (!res.ok) {
    return { ok: false, error: res.error };
  }
  const saved = await persistAccountToSupabase(res.account.email);
  if (getSupabaseConfig() && !saved) {
    return { ok: false, error: "Akun belum tersimpan. Coba lagi sebentar." };
  }

  return { ok: true, data: listWorkspaceAccounts(session.workspaceKey) };
}

export async function updateStaffAction(input: {
  targetEmail: string;
  name?: string;
  role?: UserRole;
  permissions?: Partial<StaffPermissions>;
  active?: boolean;
  newPassword?: string;
}): Promise<UsersActionResult<PublicAccount[]>> {
  const session = await getSession();
  if (!session || session.role !== "owner") {
    return {
      ok: false,
      error: "Hanya akun Admin / Pemilik yang dapat memperbarui izin akses.",
    };
  }
  if (isDemoSessionUser(session)) {
    return {
      ok: false,
      error: "Perubahan akun tim dinonaktifkan pada akun demo. Masuk atau daftar terlebih dahulu.",
    };
  }

  const rl = await checkAuthRateLimitDistributed(`staff-update:${session.email}`, 30);
  if (!rl.allowed) {
    return {
      ok: false,
      error: "Terlalu banyak perubahan akun dalam waktu singkat. Coba lagi sebentar.",
    };
  }

  await syncAccountStoreWithSupabase(true);
  const res = updateWorkspaceStaffAccount(session, input.targetEmail, {
    name: input.name,
    role: input.role,
    permissions: input.permissions,
    active: input.active,
    newPassword: input.newPassword,
  });
  if (!res.ok) {
    return { ok: false, error: res.error };
  }
  const saved = await persistAccountToSupabase(res.account.email);
  if (getSupabaseConfig() && !saved) {
    return { ok: false, error: "Perubahan belum tersimpan. Coba lagi sebentar." };
  }

  return { ok: true, data: listWorkspaceAccounts(session.workspaceKey) };
}

export async function deleteStaffAction(
  targetEmail: string,
): Promise<UsersActionResult<PublicAccount[]>> {
  const session = await getSession();
  if (!session || session.role !== "owner") {
    return {
      ok: false,
      error: "Hanya akun Admin / Pemilik yang dapat menghapus akun pengguna.",
    };
  }
  if (isDemoSessionUser(session)) {
    return {
      ok: false,
      error: "Penghapusan akun tim dinonaktifkan pada akun demo. Masuk atau daftar terlebih dahulu.",
    };
  }

  const rl = await checkAuthRateLimitDistributed(`staff-delete:${session.email}`, 15);
  if (!rl.allowed) {
    return {
      ok: false,
      error: "Terlalu banyak penghapusan akun dalam waktu singkat. Coba lagi sebentar.",
    };
  }

  await syncAccountStoreWithSupabase(true);
  const res = deleteWorkspaceStaffAccount(session, targetEmail);
  if (!res.ok) {
    return { ok: false, error: res.error };
  }
  const removed = await removeAccountFromSupabase(targetEmail);
  if (getSupabaseConfig() && !removed) {
    return { ok: false, error: "Penghapusan belum tersimpan. Coba lagi sebentar." };
  }

  return { ok: true, data: listWorkspaceAccounts(session.workspaceKey) };
}
