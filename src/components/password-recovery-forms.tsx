"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  requestPasswordResetAction,
  resetPasswordAction,
} from "@/app/actions/auth";
import { PasswordRequirements } from "@/components/password-requirements";

export function RequestPasswordResetForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setPending(true);
    try {
      const result = await requestPasswordResetAction(email);
      if (!result.ok) {
        setError(result.message);
      } else {
        setMessage(result.message);
      }
    } catch {
      setError("Permintaan belum berhasil. Coba lagi sebentar.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3.5">
      <label
        htmlFor="reset-request-email"
        className="block text-[10px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]"
      >
        Email akun
        <input
          id="reset-request-email"
          type="email"
          autoComplete="email"
          required
          maxLength={120}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="nama@contoh.com"
          className="field mt-1.5 normal-case tracking-normal"
        />
      </label>
      {error ? (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-700">
          {message}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 w-full rounded-lg bg-brand px-4 text-[12px] font-bold text-white transition hover:bg-brand-deep disabled:cursor-wait disabled:opacity-60"
      >
        {pending ? "Mengirim permintaan…" : "Kirim tautan reset"}
      </button>
      <p className="text-center text-[11px] text-muted">
        <Link href="/login" className="font-semibold text-brand-deep hover:underline">
          Kembali ke Masuk
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm() {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    setEmail(params.get("email") ?? "");
    setToken(params.get("token") ?? "");
    setReady(true);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setPending(true);
    try {
      const result = await resetPasswordAction({
        email,
        token,
        newPassword,
        confirmPassword,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setMessage(result.message);
      setToken("");
      setNewPassword("");
      setConfirmPassword("");
      window.history.replaceState(null, "", window.location.pathname);
    } catch {
      setError("Reset kata sandi gagal. Minta tautan baru lalu coba lagi.");
    } finally {
      setPending(false);
    }
  }

  if (!ready) return null;

  if (!token && message) {
    return (
      <div className="space-y-3">
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2.5 text-[11px] font-semibold text-emerald-700">
          {message}
        </p>
        <Link href="/login" className="block text-center text-[11px] font-bold text-brand-deep hover:underline">
          Kembali ke Masuk
        </Link>
      </div>
    );
  }

  return token ? (
    <form onSubmit={submit} className="space-y-3.5">
      <label
        htmlFor="reset-new-password"
        className="block text-[10px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]"
      >
        Kata sandi baru
        <input
          id="reset-new-password"
          type="password"
          autoComplete="new-password"
          required
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          className="field mt-1.5 normal-case tracking-normal"
        />
      </label>
      <PasswordRequirements password={newPassword} compact />
      <label
        htmlFor="reset-confirm-password"
        className="block text-[10px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]"
      >
        Ulangi kata sandi baru
        <input
          id="reset-confirm-password"
          type="password"
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          className="field mt-1.5 normal-case tracking-normal"
        />
      </label>
      {error ? (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-700">
          {message}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 w-full rounded-lg bg-brand px-4 text-[12px] font-bold text-white transition hover:bg-brand-deep disabled:cursor-wait disabled:opacity-60"
      >
        {pending ? "Menyimpan…" : "Simpan kata sandi baru"}
      </button>
    </form>
  ) : (
    <div className="space-y-3">
      <p className="rounded-lg bg-amber-50 px-3 py-2.5 text-[11px] font-semibold text-amber-900">
        Tautan reset tidak valid atau sudah kedaluwarsa. Minta tautan baru.
      </p>
      <Link href="/lupa-sandi" className="block text-center text-[11px] font-bold text-brand-deep hover:underline">
        Minta tautan reset baru
      </Link>
      {message ? (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-700">
          {message} <Link href="/login" className="underline">Masuk</Link>
        </p>
      ) : null}
    </div>
  );
}
