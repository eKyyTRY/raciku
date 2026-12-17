"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Mail,
} from "lucide-react";
import { loginAction, type AuthState } from "@/app/actions/auth";
import { AuthFoldShell } from "@/components/auth-fold-shell";
import { TurnstileWidget } from "@/components/turnstile-widget";

const initialState: AuthState = {};

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(loginAction, initialState);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  return (
    <AuthFoldShell
      title="Masuk"
      subtitle="Masukkan email dan kata sandi akun toko Anda untuk melanjutkan."
    >
      <form action={formAction} className="space-y-3.5">
        <div>
          <label htmlFor="login-email" className="sr-only">
            Email akun
          </label>
          <div className="relative">
            <Mail
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b5a50]"
            />
            <input
              id="login-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Masukkan email akun"
              className="h-11 w-full rounded-lg border border-[#d9c8bc] bg-white pl-10 pr-3.5 text-[12.5px] font-medium text-ink outline-none transition placeholder:text-[#9b897d] focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
          </div>
        </div>

        <div>
          <label htmlFor="login-password" className="sr-only">
            Kata sandi
          </label>
          <div className="relative">
            <LockKeyhole
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b5a50]"
            />
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan kata sandi"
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

        <p className="text-[12px] text-[#6b5a50]">
          Kata sandi membedakan huruf besar dan kecil.
        </p>

        <TurnstileWidget key={pending ? "pending" : "ready"} />

        {state.error ? (
          <div role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-600">
            <p>{state.error}</p>
            {state.error.startsWith("Akun belum aktif") ? (
              <Link href={`/verifikasi-email#email=${encodeURIComponent(email)}`} className="mt-1 inline-block text-brand-deep underline">
                Masukkan kode verifikasi
              </Link>
            ) : null}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={pending}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-brand text-[13px] font-bold text-white transition hover:bg-brand-deep active:scale-[0.99] disabled:opacity-60"
        >
          {pending ? <Loader2 size={16} className="animate-spin" /> : null}
          {pending ? "Masuk..." : "Masuk"}
        </button>
      </form>

      <p className="mt-3 text-right text-[12px]">
        <Link
          href="/lupa-sandi"
          className="font-semibold text-[#6b5a50] hover:text-brand-deep hover:underline"
        >
          Lupa kata sandi?
        </Link>
      </p>

      <p className="mt-4 text-center text-[12px] text-[#6b5a50]">
        Belum punya akun?{" "}
        <Link
          href="/register"
          className="font-bold text-brand hover:text-brand-deep hover:underline"
        >
          Daftar Sekarang
        </Link>
      </p>

    </AuthFoldShell>
  );
}
