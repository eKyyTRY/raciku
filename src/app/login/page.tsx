"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Mail,
  ShieldCheck,
  User,
} from "lucide-react";
import { loginAction, type AuthState } from "@/app/actions/auth";
import { AuthFoldShell } from "@/components/auth-fold-shell";

const initialState: AuthState = {};

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(loginAction, initialState);
  const [email, setEmail] = useState("ayu@racik.id");
  const [password, setPassword] = useState("Racik#2026");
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
              placeholder="Masukkan kata sandi (peka huruf besar/kecil)"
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

        <p className="text-[11px] text-[#6b5a50]">
          Kata sandi peka huruf besar/kecil · diverifikasi dengan Argon2id.
        </p>

        {state.error ? (
          <p
            role="alert"
            className="rounded-lg bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-600"
          >
            {state.error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={pending}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-brand text-[13px] font-bold text-white transition hover:bg-brand-deep active:scale-[0.99] disabled:opacity-60"
        >
          {pending ? <Loader2 size={16} className="animate-spin" /> : null}
          {pending ? "Memeriksa kredensial..." : "Masuk"}
        </button>
      </form>

      <p className="mt-3 text-right text-[11px]">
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

      <div className="mt-6 border-t border-line pt-4">
        <p className="text-[10.5px] font-bold text-[#6b5a50]">
          Coba cepat akun demo terpisah (Kedai Kopi Senja):
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              setEmail("ayu@racik.id");
              setPassword("Racik#2026");
            }}
            className="flex min-h-[44px] items-center gap-2 rounded-lg border border-line bg-[#fdfaf8] px-3 py-2 text-left transition hover:border-brand hover:bg-brand-tint"
          >
            <ShieldCheck size={15} className="shrink-0 text-brand-deep" />
            <span className="min-w-0">
              <span className="block text-[11px] font-bold text-ink">
                Admin
              </span>
              <span className="block truncate text-[10px] text-[#6b5a50]">
                ayu@racik.id · Racik#2026
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEmail("kasir@racik.id");
              setPassword("Kasir#2026");
            }}
            className="flex min-h-[44px] items-center gap-2 rounded-lg border border-line bg-[#fdfaf8] px-3 py-2 text-left transition hover:border-brand hover:bg-brand-tint"
          >
            <User size={15} className="shrink-0 text-brand-deep" />
            <span className="min-w-0">
              <span className="block text-[11px] font-bold text-ink">
                Kasir
              </span>
              <span className="block truncate text-[10px] text-[#6b5a50]">
                kasir@racik.id · Kasir#2026
              </span>
            </span>
          </button>
        </div>
      </div>
    </AuthFoldShell>
  );
}
