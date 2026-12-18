"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { resendEmailVerificationAction, verifyEmailAction } from "@/app/actions/auth";
import { CaptchaWidget } from "@/components/captcha-widget";
import { useLocationHash } from "@/hooks/use-location-hash";

const COOLDOWN_EVENT = "racik:verification-cooldown";

function cooldownStorageKey(email: string): string {
  return `racik:verification-resend:${encodeURIComponent(email.trim().toLowerCase())}`;
}

function subscribeToCooldown(email: string, onChange: () => void): () => void {
  if (!email) return () => {};
  const key = cooldownStorageKey(email);
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener("focus", onChange);
  window.addEventListener(COOLDOWN_EVENT, onChange);
  const timer = window.setInterval(onChange, 1000);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("focus", onChange);
    window.removeEventListener(COOLDOWN_EVENT, onChange);
    window.clearInterval(timer);
  };
}

function getCooldownSnapshot(email: string, linkDeadline: number): number {
  if (!email) return 0;
  let storedDeadline = 0;
  try {
    storedDeadline = Number(window.localStorage.getItem(cooldownStorageKey(email))) || 0;
  } catch {
    // The server-side limiter still protects requests if browser storage is unavailable.
  }
  return Math.max(0, Math.ceil((Math.max(storedDeadline, linkDeadline) - Date.now()) / 1000));
}

function formatCooldown(seconds: number): string {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  const remainder = seconds % 60;
  if (days > 0) return `${days} hari ${hours} jam`;
  if (hours > 0) return `${hours} jam ${minutes} menit`;
  if (minutes > 0) return `${minutes} menit ${remainder} detik`;
  return `${seconds} detik`;
}

export function EmailVerificationForm() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [widgetVersion, setWidgetVersion] = useState(0);
  const hash = useLocationHash();
  const hashParams = new URLSearchParams(hash.slice(1));
  const hashEmail = hashParams.get("email") ?? "";
  const hashCode = hashParams.get("code") ?? "";
  const checkInbox = hashParams.get("delivery") === "check";
  const linkDeadline = Number(hashParams.get("resendAfter")) || 0;
  const activeEmail = email || hashEmail;
  const activeCode = code || hashCode;
  const cooldown = useSyncExternalStore(
    (onChange) => subscribeToCooldown(activeEmail, onChange),
    () => getCooldownSnapshot(activeEmail, linkDeadline),
    () => 0,
  );

  useEffect(() => {
    if (!activeEmail || linkDeadline <= Date.now()) return;
    try {
      const key = cooldownStorageKey(activeEmail);
      const currentDeadline = Number(window.localStorage.getItem(key)) || 0;
      if (linkDeadline > currentDeadline) {
        window.localStorage.setItem(key, String(linkDeadline));
        window.dispatchEvent(new Event(COOLDOWN_EVENT));
      }
    } catch {
      // The server-side limiter remains authoritative.
    }
  }, [activeEmail, linkDeadline]);

  function startCooldown(seconds: number) {
    let deadline = Date.now() + Math.max(1, seconds) * 1000;
    try {
      const key = cooldownStorageKey(activeEmail);
      const existingDeadline = Number(window.localStorage.getItem(key)) || 0;
      deadline = Math.max(deadline, existingDeadline);
      window.localStorage.setItem(key, String(deadline));
    } catch {
      // The server-side limiter remains authoritative.
    }
    window.dispatchEvent(new Event(COOLDOWN_EVENT));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const captchaToken = String(new FormData(event.currentTarget).get("captchaToken") ?? "");
    setPending(true); setError(""); setMessage("");
    try {
      const result = await verifyEmailAction(activeEmail, activeCode, captchaToken);
      if (!result.ok) setError(result.message);
    } catch {
      setError("Verifikasi belum berhasil. Periksa kode lalu coba lagi.");
    } finally { setPending(false); setWidgetVersion((version) => version + 1); }
  }

  async function resend() {
    const form = document.querySelector<HTMLFormElement>("#email-verification-form");
    const captchaToken = String(new FormData(form ?? undefined).get("captchaToken") ?? "");
    setPending(true); setError(""); setMessage("");
    try {
      const result = await resendEmailVerificationAction(activeEmail, captchaToken);
      if (result.ok) { setMessage(result.message); startCooldown(60); }
      else { setError(result.message); startCooldown(result.retryAfterSec ?? 60); }
    } catch { setError("Kode belum dapat dikirim. Coba lagi sebentar."); startCooldown(60); }
    finally { setPending(false); setWidgetVersion((version) => version + 1); }
  }

  return <form id="email-verification-form" onSubmit={submit} className="space-y-3.5">
    <p className="text-[13px] leading-relaxed text-muted">Masukkan kode enam digit yang kami kirim ke email pendaftaran. Kode berlaku 10 menit.</p>
    <label htmlFor="verify-email" className="block text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">Email akun
      <input id="verify-email" type="email" autoComplete="email" required maxLength={120} value={activeEmail} onChange={(event) => setEmail(event.target.value)} className="field mt-1.5 normal-case tracking-normal" />
    </label>
    <label htmlFor="verify-code" className="block text-[12px] font-bold uppercase tracking-[0.1em] text-[#6b5a50]">Kode verifikasi
      <input id="verify-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={activeCode} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" className="field mt-1.5 text-center font-mono text-xl tracking-[0.45em]" />
    </label>
    <CaptchaWidget key={widgetVersion} />
    {error ? <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-700">{error}</p> : null}
    {message ? <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-[12px] font-semibold text-emerald-700">{message}</p> : null}
    {!message && !error && checkInbox ? <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-[12px] font-semibold text-amber-800">Periksa email untuk kode verifikasi. Jika tidak ada, tunggu hingga tombol kirim ulang aktif. Anda juga bisa mencoba masuk atau memulihkan kata sandi.</p> : null}
    <button type="submit" disabled={pending || activeCode.length !== 6} className="min-h-11 w-full rounded-lg bg-brand px-4 text-[12px] font-bold text-white disabled:opacity-60">{pending ? "Memeriksa…" : "Verifikasi email"}</button>
    <button type="button" onClick={resend} disabled={pending || cooldown > 0 || !activeEmail} className="min-h-10 w-full rounded-lg border border-line px-4 text-[12px] font-bold text-brand-deep disabled:opacity-50">{cooldown > 0 ? `Kirim ulang dalam ${formatCooldown(cooldown)}` : "Kirim ulang kode"}</button>
    <p className="text-center text-[12px] text-muted"><Link href="/login" className="font-semibold text-brand-deep hover:underline">Kembali ke Masuk</Link></p>
  </form>;
}
