"use server";

import {
  createWorkspaceStaffAccount,
  deleteWorkspaceStaffAccount,
  listWorkspaceAccounts,
  updateWorkspaceStaffAccount,
  type PublicAccount,
} from "@/lib/security/account-store";
import { checkAuthRateLimit } from "@/lib/security/rate-limit";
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

  const rl = checkAuthRateLimit(`staff-create:${session.email}`, 20);
  if (!rl.allowed) {
    return {
      ok: false,
      error: "Terlalu banyak pembuatan akun dalam waktu singkat. Coba lagi sebentar.",
    };
  }

  const res = createWorkspaceStaffAccount(session, input);
  if (!res.ok) {
    return { ok: false, error: res.error };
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

  const res = deleteWorkspaceStaffAccount(session, targetEmail);
  if (!res.ok) {
    return { ok: false, error: res.error };
  }

  return { ok: true, data: listWorkspaceAccounts(session.workspaceKey) };
}
