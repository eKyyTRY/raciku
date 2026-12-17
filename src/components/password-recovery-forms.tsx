"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  requestPasswordResetAction,
  resetPasswordAction,
} from "@/app/actions/auth";
import { PasswordRequirements } from "@/components/password-requirements";
import { TurnstileWidget } from "@/components/turnstile-widget";
import { useLocationHash } from "@/hooks/use-location-hash";

export function RequestPasswordResetForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [widgetVersion, setWidgetVersion] = useState(0);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const captchaToken = String(formData.get("turnstileToken") ?? "");
    setMessage("");
    setError("");
    setPending(true);
    try {
      const result = await requestPasswordResetAction(email, captchaToken);
      if (!result.ok) {
        setError(result.message);
        if (result.retryAfterSec) setCooldown(result.retryAfterSec);
      } else {
        setMessage(result.message);
        setCooldown(60);
      }
    } catch {
      setError("Permintaan belum berhasil. Coba lagi sebentar.");
    } finally {
      setPending(false);
      setWidgetVersion((version) => version + 1);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3.5">
      <label
        htmlFor="reset-request-email"
        className="block text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]"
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
      <TurnstileWidget key={widgetVersion} />
      {error ? (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-700">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-[12px] font-semibold text-emerald-700">
          {message}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending || cooldown > 0}
        className="min-h-11 w-full rounded-lg bg-brand px-4 text-[12px] font-bold text-white transition hover:bg-brand-deep disabled:cursor-wait disabled:opacity-60"
      >
        {pending ? "Mengirim permintaan…" : cooldown > 0 ? `Kirim ulang dalam ${cooldown} detik` : "Kirim tautan reset"}
      </button>
      <p className="text-center text-[12px] text-muted">
        <Link href="/login" className="font-semibold text-brand-deep hover:underline">
          Kembali ke Masuk
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm() {
  const [tokenOverride, setTokenOverride] = useState<string | null>(null);
  const hash = useLocationHash();
  const params = new URLSearchParams(hash.slice(1));
  const email = params.get("email") ?? "";
  const token = tokenOverride ?? params.get("token") ?? "";
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [widgetVersion, setWidgetVersion] = useState(0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const captchaToken = String(formData.get("turnstileToken") ?? "");
    setMessage("");
    setError("");
    setPending(true);
    try {
      const result = await resetPasswordAction({
        email,
        token,
        captchaToken,
        newPassword,
        confirmPassword,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setMessage(result.message);
      setTokenOverride("");
      setNewPassword("");
      setConfirmPassword("");
      window.history.replaceState(null, "", window.location.pathname);
    } catch {
      setError("Reset kata sandi gagal. Minta tautan baru lalu coba lagi.");
    } finally {
      setPending(false);
      setWidgetVersion((version) => version + 1);
    }
  }

  if (!token && message) {
    return (
      <div className="space-y-3">
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2.5 text-[12px] font-semibold text-emerald-700">
          {message}
        </p>
        <Link href="/login" className="block text-center text-[12px] font-bold text-brand-deep hover:underline">
          Kembali ke Masuk
        </Link>
      </div>
    );
  }

  return token ? (
    <form onSubmit={submit} className="space-y-3.5">
      <label
        htmlFor="reset-new-password"
        className="block text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]"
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
      <TurnstileWidget key={widgetVersion} />
      <label
        htmlFor="reset-confirm-password"
        className="block text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]"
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
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-700">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-[12px] font-semibold text-emerald-700">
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
      <p className="rounded-lg bg-amber-50 px-3 py-2.5 text-[12px] font-semibold text-amber-900">
        Tautan reset tidak valid atau sudah kedaluwarsa. Minta tautan baru.
      </p>
      <Link href="/lupa-sandi" className="block text-center text-[12px] font-bold text-brand-deep hover:underline">
        Minta tautan reset baru
      </Link>
      {message ? (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-[12px] font-semibold text-emerald-700">
          {message} <Link href="/login" className="underline">Masuk</Link>
        </p>
      ) : null}
    </div>
  );
}
