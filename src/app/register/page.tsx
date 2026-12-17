"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  Check,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Mail,
  Store,
  UserRound,
} from "lucide-react";
import { registerAction, type AuthState } from "@/app/actions/auth";
import { AuthFoldShell } from "@/components/auth-fold-shell";
import { PasswordRequirements } from "@/components/password-requirements";
import { TurnstileWidget } from "@/components/turnstile-widget";
import { evaluatePassword } from "@/lib/security/password-policy";

const initialState: AuthState = {};

export default function RegisterPage() {
  const [state, formAction, pending] = useActionState(
    registerAction,
    initialState,
  );
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [agreed, setAgreed] = useState(false);

  const pwdEval = evaluatePassword(password);
  const confirmMatched = confirm.length > 0 && password === confirm;
  const confirmMismatch = confirm.length > 0 && password !== confirm;
  const canSubmit = pwdEval.valid && confirmMatched && agreed && !pending;
  const disabledReason = !pwdEval.valid
    ? "Lengkapi kata sandi sesuai syarat di atas."
    : !confirmMatched
      ? "Ulangi kata sandi dengan benar untuk mencocokkan konfirmasi."
      : !agreed
        ? "Centang persetujuan Syarat & Ketentuan serta Kebijakan Privasi."
        : "";

  return (
    <AuthFoldShell
      title="Daftar Sekarang"
      subtitle="Buat akun Admin usaha untuk mulai mengatur resep, stok, dan arus kas."
      greetingTop="Halo,"
      greetingMain="Mulai bersama"
    >
      <form action={formAction} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="reg-name" className="sr-only">
              Nama lengkap
            </label>
            <div className="relative">
              <UserRound
                size={15}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b5a50]"
              />
              <input
                id="reg-name"
                name="name"
                required
                autoComplete="name"
                placeholder="Nama lengkap"
                className="h-11 w-full rounded-lg border border-[#d9c8bc] bg-white pl-10 pr-3 text-[12.5px] font-medium text-ink outline-none transition placeholder:text-[#9b897d] focus:border-brand focus:ring-2 focus:ring-brand/15"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-business" className="sr-only">
              Nama usaha
            </label>
            <div className="relative">
              <Store
                size={15}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b5a50]"
              />
              <input
                id="reg-business"
                name="business"
                required
                autoComplete="organization"
                placeholder="Nama usaha"
                className="h-11 w-full rounded-lg border border-[#d9c8bc] bg-white pl-10 pr-3 text-[12.5px] font-medium text-ink outline-none transition placeholder:text-[#9b897d] focus:border-brand focus:ring-2 focus:ring-brand/15"
              />
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="reg-email" className="sr-only">
            Email usaha
          </label>
          <div className="relative">
            <Mail
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b5a50]"
            />
            <input
              id="reg-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="Masukkan email usaha"
              className="h-11 w-full rounded-lg border border-[#d9c8bc] bg-white pl-10 pr-3.5 text-[12.5px] font-medium text-ink outline-none transition placeholder:text-[#9b897d] focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="reg-password" className="sr-only">
              Kata sandi
            </label>
            <div className="relative">
              <LockKeyhole
                size={15}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b5a50]"
              />
              <input
                id="reg-password"
                name="password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Kata sandi"
                className="h-11 w-full rounded-lg border border-[#d9c8bc] bg-white pl-10 pr-11 text-[12.5px] font-medium text-ink outline-none transition placeholder:text-[#9b897d] focus:border-brand focus:ring-2 focus:ring-brand/15"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  setShowPassword((prev) => !prev);
                }}
                aria-label={
                  showPassword
                    ? "Sembunyikan kata sandi"
                    : "Tampilkan kata sandi"
                }
                aria-pressed={showPassword}
                className="absolute right-0.5 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-[#6b5a50] transition hover:bg-brand-tint hover:text-ink"
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="reg-confirm" className="sr-only">
              Ulangi kata sandi
            </label>
            <div className="relative">
              <LockKeyhole
                size={15}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b5a50]"
              />
              <input
                id="reg-confirm"
                name="confirm"
                type={showConfirm ? "text" : "password"}
                required
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Ulangi kata sandi"
                className="h-11 w-full rounded-lg border border-[#d9c8bc] bg-white pl-10 pr-11 text-[12.5px] font-medium text-ink outline-none transition placeholder:text-[#9b897d] focus:border-brand focus:ring-2 focus:ring-brand/15"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  setShowConfirm((prev) => !prev);
                }}
                aria-label={
                  showConfirm
                    ? "Sembunyikan konfirmasi kata sandi"
                    : "Tampilkan konfirmasi kata sandi"
                }
                aria-pressed={showConfirm}
                className="absolute right-0.5 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-[#6b5a50] transition hover:bg-brand-tint hover:text-ink"
              >
                {showConfirm ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>
        </div>

        <PasswordRequirements password={password} compact />

        {confirmMatched ? (
          <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-[12px] font-semibold text-emerald-700">
            <Check size={13} className="shrink-0" />
            Konfirmasi kata sandi cocok.
          </p>
        ) : confirmMismatch ? (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-600">
            Konfirmasi kata sandi belum sama (peka huruf besar/kecil).
          </p>
        ) : null}

        <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line bg-[#fdfaf8] p-3 text-[12px] leading-relaxed text-[#6b5a50]">
          <input
            type="checkbox"
            name="terms"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            required
            className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[#ea580c]"
          />
          <span>
            Saya menyetujui{" "}
            <Link
              href="/syarat-ketentuan"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-brand hover:text-brand-deep hover:underline"
            >
              Syarat &amp; Ketentuan
            </Link>{" "}
            dan{" "}
            <Link
              href="/kebijakan-privasi"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-brand hover:text-brand-deep hover:underline"
            >
              Kebijakan Privasi
            </Link>{" "}
            Raciku.
          </span>
        </label>

        <TurnstileWidget key={pending ? "pending" : "ready"} />

        {state.error ? (
          <p
            role="alert"
            className="rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-600"
          >
            {state.error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={!canSubmit}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-brand text-[13px] font-bold text-white transition hover:bg-brand-deep active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {pending ? <Loader2 size={16} className="animate-spin" /> : null}
          {pending ? "Membuat akun..." : "Daftar Sekarang"}
        </button>

        {!pending && disabledReason ? (
          <p className="text-center text-[12px] font-medium text-[#6b5a50]">
            {disabledReason}
          </p>
        ) : null}
      </form>

      <p className="mt-4 text-center text-[12px] text-[#6b5a50]">
        Sudah punya akun?{" "}
        <Link
          href="/login"
          className="font-bold text-brand hover:text-brand-deep hover:underline"
        >
          Masuk di sini
        </Link>
      </p>
    </AuthFoldShell>
  );
}
