"use client";

import { SegmentedControl } from "@/components/segmented-control";
import { useConfirm } from "@/components/confirmation-modal";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import {
  ArrowRight,
  Check,
  KeyRound,
  Lock,
  Plus,
  Power,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import {
  createStaffAction,
  deleteStaffAction,
  listUsersAction,
  updateStaffAction,
} from "@/app/actions/users";
import { PasswordRequirements } from "@/components/password-requirements";
import type { PublicAccount } from "@/lib/security/account-store";
import { validatePasswordStrength } from "@/lib/security/password-policy";
import {
  DEFAULT_CASHIER_PERMISSIONS,
  OWNER_ONLY_CAPABILITIES,
  OWNER_PERMISSIONS,
  PERMISSION_CATALOG,
} from "@/lib/security/rbac";
import { useData } from "@/lib/store";
import { cn, jakartaDateLabel } from "@/lib/utils";
import type { StaffPermissions, UserRole } from "@/types/racik";

function AccessGuideView({
  businessName,
  roleLabel,
  permissions,
  isPreview = false,
}: {
  businessName: string;
  roleLabel: string;
  permissions: StaffPermissions;
  isPreview?: boolean;
}) {
  const allowedCount = PERMISSION_CATALOG.filter(
    (item) => permissions[item.key],
  ).length;

  return (
    <div className="space-y-4">
      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-tint text-brand-deep">
              <UserCheck size={22} />
            </span>
            <div>
              <span className="inline-flex items-center rounded-full bg-brand-tint px-2.5 py-0.5 text-[12px] font-bold text-brand-deep">
                {isPreview ? "Pratinjau Tampilan Staf" : `Peran Aktif: ${roleLabel}`}
              </span>
              <h2 className="mt-1.5 text-[20px] font-extrabold tracking-[-0.03em] text-ink">
                Apa Saja yang Dapat Diakses &amp; Dilakukan Akun Ini
              </h2>
              <p className="mt-1 max-w-[640px] text-[12.5px] leading-relaxed text-[#6b5a50]">
                Akun ini terhubung ke toko <strong className="font-bold text-ink">{businessName}</strong> dengan{" "}
                <strong className="font-bold text-ink">
                  {allowedCount} dari {PERMISSION_CATALOG.length} izin
                </strong>{" "}
                aktif. Semua transaksi yang dicatat langsung masuk ke stok dan pembukuan toko.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {PERMISSION_CATALOG.map((item) => {
            const allowed = permissions[item.key];
            return (
              <div
                key={item.key}
                className={cn(
                  "flex flex-col justify-between rounded-2xl border p-4 transition",
                  allowed
                    ? "border-[#f2dccb] bg-[#fffaf6]"
                    : "border-line bg-[#f8f5f2]/75 opacity-85",
                )}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[13px] font-extrabold text-ink">
                      {item.label}
                    </p>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-bold",
                        allowed
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-stone-200/75 text-[#6b5a50]",
                      )}
                    >
                      {allowed ? "Diizinkan" : "Dikunci"}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-[#6b5a50]">
                    {item.description}
                  </p>
                </div>

                <div className="mt-3.5 flex items-center justify-between border-t border-line/70 pt-3">
                  <span className="text-[12px] font-semibold text-[#6b5a50]">
                    Rute: <code className="font-bold text-ink">{item.href}</code>
                  </span>
                  {allowed ? (
                    <Link
                      href={item.href}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-brand-deep px-4 text-[12px] font-bold text-white transition hover:bg-[#7c2d12]"
                    >
                      {item.actionLabel}
                      <ArrowRight size={13} />
                    </Link>
                  ) : (
                    <span className="inline-flex min-h-[44px] items-center gap-1 text-[12px] font-semibold text-[#6b5a50]">
                      <Lock size={12} />
                      Perlu izin Admin
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <Shield size={18} className="text-brand-deep" />
          <h3 className="text-[15px] font-extrabold text-ink">
            Kewenangan Khusus Akun Admin / Pemilik
          </h3>
        </div>
        <p className="mt-1 text-[12px] text-[#6b5a50]">
          Modul di bawah ini hanya dapat diakses menggunakan akun login Admin / Pemilik demi menjaga kerahasiaan keuangan dan integritas HPP:
        </p>
        <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
          {OWNER_ONLY_CAPABILITIES.map((cap) => (
            <div
              key={cap.label}
              className="rounded-2xl border border-line bg-[#fdfaf8] p-3.5"
            >
              <p className="text-[12px] font-bold text-ink">{cap.label}</p>
              <p className="mt-1 text-[12px] leading-relaxed text-[#6b5a50]">
                {cap.description}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function AksesPage() {
  const { settings, role, permissions, demo } = useData();
  const isOwner = role === "owner";

  const [adminViewTab, setAdminViewTab] = useState<"manage" | "preview">(
    "manage",
  );
  const [accounts, setAccounts] = useState<PublicAccount[]>([]);
  const [loading, setLoading] = useState(isOwner);
  const confirm = useConfirm();
  const [isPending, startTransition] = useTransition();

  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("cashier");
  const [newPerms, setNewPerms] = useState<StaffPermissions>({
    ...DEFAULT_CASHIER_PERMISSIONS,
  });

  const [resetPasswords, setResetPasswords] = useState<Record<string, string>>(
    {},
  );
  const [openResetFor, setOpenResetFor] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOwner) return;
    let active = true;
    (async () => {
      const res = await listUsersAction();
      if (!active) return;
      if (res.ok) {
        setAccounts(res.data);
      } else {
        setError(res.error);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [isOwner]);

  function showNotice(message: string) {
    setNotice(message);
    setError("");
    window.setTimeout(() => setNotice(""), 4500);
  }

  function handleCreateAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    startTransition(async () => {
      const res = await createStaffAction({
        name: newName,
        email: newEmail,
        password: newPassword,
        role: newRole,
        permissions: newRole === "owner" ? OWNER_PERMISSIONS : newPerms,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setAccounts(res.data);
      const createdEmail = newEmail.trim().toLowerCase();
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      setNewRole("cashier");
      setNewPerms({ ...DEFAULT_CASHIER_PERMISSIONS });
      showNotice(
        `Akun ${createdEmail} berhasil dibuat. Pengguna tersebut kini dapat login terpisah di halaman Masuk.`,
      );
    });
  }

  async function handleTogglePermission(
    acc: PublicAccount,
    permKey: keyof StaffPermissions,
  ) {
    if (acc.role === "owner") return;
    const nextPermissions: StaffPermissions = {
      ...acc.permissions,
      [permKey]: !acc.permissions[permKey],
    };

    if (!await confirm({
      title: "Ubah izin kasir?",
      description: acc.email + "\n" + PERMISSION_CATALOG.find((entry) => entry.key === permKey)?.label,
      action: acc.permissions[permKey] ? "Cabut izin" : "Berikan izin",
      tone: "warning",
    })) return;

    startTransition(async () => {
      const res = await updateStaffAction({
        targetEmail: acc.email,
        permissions: nextPermissions,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setAccounts(res.data);
      showNotice(`Hak akses ${acc.name} (${acc.email}) diperbarui.`);
    });
  }

  async function handleToggleActive(acc: PublicAccount) {
    if (!await confirm({
      title: acc.active ? "Nonaktifkan akun?" : "Aktifkan akun?",
      description: acc.email + (acc.active ? " akan kehilangan akses ke toko." : " akan mendapat akses kembali ke toko."),
      action: acc.active ? "Nonaktifkan" : "Aktifkan",
      tone: "warning",
    })) return;

    startTransition(async () => {
      const res = await updateStaffAction({
        targetEmail: acc.email,
        active: !acc.active,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setAccounts(res.data);
      showNotice(
        `Akun ${acc.email} ${!acc.active ? "diaktifkan kembali" : "dinonaktifkan"}.`,
      );
    });
  }

  async function handleRoleChange(acc: PublicAccount, targetRole: UserRole) {
    if (!await confirm({
      title: "Ubah peran akun?",
      description: acc.email + (targetRole === "owner" ? " akan mendapat akses penuh sebagai Pemilik." : " akan memakai izin bawaan Kasir."),
      action: "Ubah peran",
      tone: "warning",
    })) return;

    startTransition(async () => {
      const res = await updateStaffAction({
        targetEmail: acc.email,
        role: targetRole,
        permissions:
          targetRole === "owner"
            ? OWNER_PERMISSIONS
            : DEFAULT_CASHIER_PERMISSIONS,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setAccounts(res.data);
      showNotice(
        `Peran ${acc.email} diubah menjadi ${targetRole === "owner" ? "Admin / Pemilik" : "Kasir"}.`,
      );
    });
  }

  async function handleResetPassword(acc: PublicAccount) {
    const pwd = resetPasswords[acc.email] ?? "";
    const pwdCheck = validatePasswordStrength(pwd);
    if (!pwdCheck.ok) {
      setError(pwdCheck.error);
      return;
    }

    if (!await confirm({
      title: "Ganti kata sandi staf?",
      description: "Kata sandi lama untuk " + acc.email + " tidak dapat digunakan lagi.",
      action: "Ganti kata sandi",
      tone: "warning",
    })) return;

    startTransition(async () => {
      const res = await updateStaffAction({
        targetEmail: acc.email,
        newPassword: pwd,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setAccounts(res.data);
      setResetPasswords((prev) => ({ ...prev, [acc.email]: "" }));
      setOpenResetFor(null);
      showNotice(`Kata sandi untuk ${acc.email} berhasil diperbarui.`);
    });
  }

  async function handleDeleteAccount(acc: PublicAccount) {
    if (!await confirm({
      title: "Hapus akun staf?",
      description: acc.name + " (" + acc.email + ") akan dihapus permanen dari toko ini.",
      action: "Hapus akun",
      tone: "danger",
    })) return;

    startTransition(async () => {
      const res = await deleteStaffAction(acc.email);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setAccounts(res.data);
      showNotice(`Akun ${acc.email} telah dihapus.`);
    });
  }

  if (!isOwner) {
    return (
      <>
        <div className="mt-6">
          <h1 className="text-[32px] font-extrabold leading-[1.1] tracking-[-0.03em] text-ink sm:text-[36px]">
            Hak Akses Saya
          </h1>
          <p className="mt-1.5 text-[12.5px] font-medium text-muted">
            Daftar halaman dan tindakan yang diizinkan untuk akun Kasir Anda di {settings.name}.
          </p>
        </div>

        <div className="mt-5">
          <AccessGuideView
            businessName={settings.name}
            roleLabel="Kasir"
            permissions={permissions}
          />
        </div>
      </>
    );
  }

  const sampleCashierAccount = accounts.find((a) => a.role === "cashier");

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-extrabold leading-[1.1] tracking-[-0.03em] text-ink sm:text-[36px]">
            Tim &amp; Hak Akses
          </h1>
          <p className="mt-1.5 text-[12.5px] font-medium text-muted">
            Buat akun masuk terpisah untuk Kasir atau Admin dan atur halaman serta tindakan yang boleh diakses.
          </p>
        </div>

        <SegmentedControl
          label="Mode tampilan hak akses"
          value={adminViewTab}
          onChange={setAdminViewTab}
          tabs
          compact
          options={[
            ["manage", "Kelola Akun Tim (" + accounts.length + ")"],
            ["preview", "Pratinjau Laman User Baru"],
          ]}
        />
      </div>

      {demo ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3.5">
          <div>
            <p className="text-[13px] font-bold text-amber-950">
              Mode demo: kelola akun tim dibatasi
            </p>
            <p className="mt-0.5 text-[12px] text-amber-900/85">
              Pembuatan dan perubahan akun kasir di server hanya aktif untuk akun terdaftar.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="inline-flex min-h-[40px] items-center rounded-full bg-brand-deep px-4 text-[12px] font-bold text-white transition hover:bg-[#7c2d12]"
            >
              Masuk
            </Link>
            <Link
              href="/register"
              className="inline-flex min-h-[40px] items-center rounded-full border border-amber-300 bg-white px-4 text-[12px] font-bold text-amber-950 transition hover:bg-amber-100/70"
            >
              Daftar
            </Link>
          </div>
        </div>
      ) : null}

      {notice ? (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12px] font-semibold text-emerald-800">
          {notice}
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[12px] font-semibold text-rose-700"
        >
          {error}
        </div>
      ) : null}

      {adminViewTab === "preview" ? (
        <div className="mt-5">
          <AccessGuideView
            businessName={settings.name}
            roleLabel="Kasir"
            permissions={
              sampleCashierAccount?.permissions ?? newPerms
            }
            isPreview
          />
        </div>
      ) : (
        <div className="mt-5 grid items-start gap-4 xl:grid-cols-[0.95fr_1.25fr]">
          {/* Create Separate User Account Form */}
          <section className="card p-5">
            <div className="flex items-center gap-2.5">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-tint text-brand-deep">
                <UserPlus size={18} />
              </span>
              <div>
                <h2 className="text-[16px] font-extrabold text-ink">
                  Buat Akun Pengguna Baru
                </h2>
                <p className="text-[12px] text-muted">
                  Email &amp; kata sandi tersendiri untuk staf toko ini.
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateAccount} className="mt-4 space-y-3.5">
              <label className="block">
                <span className="text-[12.5px] font-semibold text-ink">
                  Nama lengkap staf
                </span>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className="mt-1 h-11 w-full rounded-xl border border-line bg-brand-tint/35 px-3.5 text-[12px] font-medium text-ink outline-none transition focus:border-brand focus:bg-white"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[12.5px] font-semibold text-ink">
                    Email masuk baru
                  </span>
                  <input
                    required
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="kasir2@tokomu.id"
                    className="mt-1 h-11 w-full rounded-xl border border-line bg-brand-tint/35 px-3.5 text-[12px] font-medium text-ink outline-none transition focus:border-brand focus:bg-white"
                  />
                </label>

                <label className="block">
                  <span className="text-[12.5px] font-semibold text-ink">
                    Kata sandi awal
                  </span>
                  <input
                    required
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Contoh: KasirShift#1"
                    className="mt-1 h-11 w-full rounded-xl border border-line bg-brand-tint/35 px-3.5 text-[12px] font-medium text-ink outline-none transition focus:border-brand focus:bg-white"
                  />
                </label>
              </div>

              <PasswordRequirements password={newPassword} compact />

              <div>
                <span className="text-[12.5px] font-semibold text-ink">
                  Peran akun
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewRole("cashier")}
                    className={cn(
                      "min-h-[44px] rounded-xl border px-3 text-left text-[12px] font-bold transition",
                      newRole === "cashier"
                        ? "border-brand bg-brand-tint text-brand-deep"
                        : "border-line bg-white text-[#6b5a50] hover:bg-[#fdfaf8]",
                    )}
                  >
                    Kasir / Staf Operasional
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewRole("owner")}
                    className={cn(
                      "min-h-[44px] rounded-xl border px-3 text-left text-[12px] font-bold transition",
                      newRole === "owner"
                        ? "border-brand bg-brand-tint text-brand-deep"
                        : "border-line bg-white text-[#6b5a50] hover:bg-[#fdfaf8]",
                    )}
                  >
                    Admin / Pemilik
                  </button>
                </div>
              </div>

              {newRole === "cashier" ? (
                <div className="rounded-2xl border border-line bg-[#fdfaf8] p-3.5">
                  <p className="text-[12px] font-extrabold text-ink">
                    Atur Apa Saja yang Bisa Diakses User Baru Ini:
                  </p>
                  <div className="mt-2.5 space-y-2">
                    {PERMISSION_CATALOG.map((item) => {
                      const checked = newPerms[item.key];
                      return (
                        <label
                          key={item.key}
                          className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl border border-line/80 bg-white p-2.5 transition hover:border-brand/40"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setNewPerms((prev) => ({
                                ...prev,
                                [item.key]: e.target.checked,
                              }))
                            }
                            className="mt-0.5 h-4 w-4 accent-[#9a3412]"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block text-[12px] font-bold text-ink">
                              {item.label}
                            </span>
                            <span className="block text-[12px] leading-snug text-[#6b5a50]">
                              {item.description}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-[#f2dccb] bg-[#fff8f2] p-3 text-[12px] leading-relaxed text-[#6b5a50]">
                  Akun <strong className="font-bold text-ink">Admin / Pemilik</strong> mendapatkan akses penuh ke Dashboard Laba, Resep &amp; HPP, Keuangan SAK EMKM, Pengaturan, serta manajemen akun staf.
                </div>
              )}

              <button
                type="submit"
                disabled={isPending}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-brand-deep px-5 text-[12px] font-bold text-white transition hover:bg-[#7c2d12] disabled:opacity-50"
              >
                <Plus size={15} />
                {isPending ? "Menyimpan Akun..." : "Buat Akun Terpisah"}
              </button>
            </form>
          </section>

          {/* Existing Workspace Accounts List */}
          <section className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-tint text-brand-deep">
                  <Users size={18} />
                </span>
                <div>
                  <h2 className="text-[16px] font-extrabold text-ink">
                    Daftar Akun di Toko Ini
                  </h2>
                  <p className="text-[12px] text-muted">
                    Perubahan izin langsung berlaku pada sesi pengguna terkait.
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-brand-tint px-3 py-1 text-[12px] font-bold text-brand-deep">
                {accounts.length} akun terdaftar
              </span>
            </div>

            {loading ? (
              <p className="py-10 text-center text-[12px] text-muted">
                Memuat daftar akun pengguna...
              </p>
            ) : (
              <div className="mt-4 space-y-3.5">
                {accounts.map((acc) => {
                  const activePermsCount = PERMISSION_CATALOG.filter(
                    (p) => acc.permissions[p.key],
                  ).length;

                  return (
                    <div
                      key={acc.id}
                      className={cn(
                        "rounded-2xl border p-4 transition",
                        acc.active
                          ? "border-line bg-white"
                          : "border-line/70 bg-stone-50/80 opacity-80",
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[14px] font-extrabold text-ink">
                              {acc.name}
                            </p>
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-bold",
                                acc.role === "owner"
                                  ? "bg-[#fff2e6] text-brand-deep"
                                  : "bg-sky-50 text-sky-800",
                              )}
                            >
                              <ShieldCheck size={11} />
                              {acc.isPrimaryOwner
                                ? "Admin Utama"
                                : acc.role === "owner"
                                  ? "Admin"
                                  : "Kasir"}
                            </span>
                            <span
                              className={cn(
                                "rounded-full px-2 py-0.5 text-[12px] font-bold",
                                acc.active
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-rose-50 text-rose-700",
                              )}
                            >
                              {acc.active ? "Aktif" : "Nonaktif"}
                            </span>
                          </div>
                          <p className="mt-1 text-[12px] font-semibold text-[#6b5a50]">
                            Login: <code className="text-ink">{acc.email}</code> · Dibuat{" "}
                            {jakartaDateLabel(acc.createdAt)}
                          </p>
                        </div>

                        {!acc.isPrimaryOwner ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() =>
                                handleRoleChange(
                                  acc,
                                  acc.role === "owner" ? "cashier" : "owner",
                                )
                              }
                              className="min-h-[44px] rounded-full border border-line bg-white px-3 text-[12px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
                            >
                              Jadikan {acc.role === "owner" ? "Kasir" : "Admin"}
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() =>
                                setOpenResetFor((prev) =>
                                  prev === acc.email ? null : acc.email,
                                )
                              }
                              aria-label={`Reset sandi ${acc.email}`}
                              title="Reset kata sandi"
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-line bg-white px-3 text-[12px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
                            >
                              <KeyRound size={13} />
                              Sandi
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleToggleActive(acc)}
                              aria-label={
                                acc.active
                                  ? `Nonaktifkan ${acc.email}`
                                  : `Aktifkan ${acc.email}`
                              }
                              title={
                                acc.active ? "Nonaktifkan akun" : "Aktifkan akun"
                              }
                              className="grid h-11 w-11 place-items-center rounded-full border border-line bg-white text-[#6b5a50] transition hover:bg-amber-50 hover:text-amber-700"
                            >
                              <Power size={14} />
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleDeleteAccount(acc)}
                              aria-label={`Hapus ${acc.email}`}
                              title="Hapus akun"
                              className="grid h-11 w-11 place-items-center rounded-full border border-line bg-white text-[#6b5a50] transition hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ) : null}
                      </div>

                      {openResetFor === acc.email ? (
                        <div className="mt-3 space-y-2 rounded-xl border border-line bg-[#fdfaf8] p-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="password"
                              value={resetPasswords[acc.email] ?? ""}
                              onChange={(e) =>
                                setResetPasswords((prev) => ({
                                  ...prev,
                                  [acc.email]: e.target.value,
                                }))
                              }
                              placeholder="Contoh: KasirBaru#26"
                              className="h-11 min-w-[180px] flex-1 rounded-xl border border-line bg-white px-3 text-[12px] font-medium text-ink outline-none focus:border-brand"
                            />
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleResetPassword(acc)}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-brand-deep px-4 text-[12px] font-bold text-white"
                            >
                              <Check size={13} />
                              Simpan Sandi
                            </button>
                          </div>
                          <PasswordRequirements
                            password={resetPasswords[acc.email] ?? ""}
                            compact
                          />
                        </div>
                      ) : null}

                      {acc.role === "cashier" ? (
                        <div className="mt-3 border-t border-line/80 pt-3">
                          <p className="text-[12px] font-bold text-[#6b5a50]">
                            Izin Operasional Aktif ({activePermsCount}/
                            {PERMISSION_CATALOG.length}) — klik untuk ubah:
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {PERMISSION_CATALOG.map((perm) => {
                              const enabled = acc.permissions[perm.key];
                              return (
                                <button
                                  key={perm.key}
                                  type="button"
                                  disabled={isPending}
                                  onClick={() =>
                                    handleTogglePermission(acc, perm.key)
                                  }
                                  aria-pressed={enabled}
                                  className={cn(
                                    "min-h-[44px] rounded-full border px-3 text-[12px] font-bold transition",
                                    enabled
                                      ? "border-brand bg-brand-tint text-brand-deep"
                                      : "border-line bg-[#fdfaf8] text-[#6b5a50] hover:bg-white",
                                  )}
                                >
                                  {enabled ? "✓ " : "+ "}
                                  {perm.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <p className="mt-2.5 text-[12px] text-[#6b5a50]">
                          Akses penuh ke seluruh modul operasional, laporan SAK EMKM, pengaturan, dan manajemen tim.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
