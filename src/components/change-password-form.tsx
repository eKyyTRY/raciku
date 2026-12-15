"use client";

import { useState, type FormEvent } from "react";
import { changeOwnPasswordAction } from "@/app/actions/auth";
import { PasswordRequirements } from "@/components/password-requirements";

export function ChangePasswordForm({ demo }: { demo: boolean }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    if (newPassword !== confirmPassword) {
      setError("Konfirmasi kata sandi baru belum sama.");
      return;
    }

    setPending(true);
    try {
      const result = await changeOwnPasswordAction({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setMessage("Kata sandi berhasil diubah.");
    } catch {
      setError("Perubahan kata sandi gagal. Coba lagi.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card p-5">
      <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">
        Keamanan Akun
      </h2>
      <p className="mt-1 text-[11px] font-medium text-muted">
        Ganti kata sandi akun yang sedang digunakan. Kata sandi saat ini akan
        diverifikasi di server.
      </p>
      {demo ? (
        <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[11px] font-semibold text-amber-900">
          Akun demo memakai kredensial bersama dan tidak dapat mengubah kata
          sandi.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-4 max-w-xl space-y-3">
          <label className="block text-[10px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
            Kata sandi saat ini
            <input
              type="password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              className="field mt-1.5 normal-case tracking-normal"
            />
          </label>
          <label className="block text-[10px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
            Kata sandi baru
            <input
              type="password"
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className="field mt-1.5 normal-case tracking-normal"
            />
          </label>
          <PasswordRequirements password={newPassword} compact />
          <label className="block text-[10px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">
            Ulangi kata sandi baru
            <input
              type="password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="field mt-1.5 normal-case tracking-normal"
            />
          </label>
          {error ? (
            <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-[11px] font-semibold text-rose-700">
              {error}
            </p>
          ) : null}
          {message ? (
            <p role="status" className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-[11px] font-semibold text-emerald-700">
              {message}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={pending}
            className="min-h-11 rounded-full bg-brand-deep px-5 text-[11px] font-bold text-white transition hover:bg-[#7c2d12] disabled:cursor-wait disabled:opacity-60"
          >
            {pending ? "Menyimpan…" : "Simpan kata sandi baru"}
          </button>
        </form>
      )}
    </section>
  );
}
