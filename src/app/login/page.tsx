"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowRight, ChefHat, Loader2, LockKeyhole, Mail } from "lucide-react";
import { loginAction, type AuthState } from "@/app/actions/auth";

const initialState: AuthState = {};

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(loginAction, initialState);

  return (
    <main className="min-h-screen bg-[#fdfaf8] p-3 sm:p-5">
      <div className="mx-auto grid min-h-[calc(100vh-24px)] w-full max-w-[1120px] overflow-hidden rounded-[28px] bg-white shadow-[0_30px_80px_-50px_rgba(28,20,16,0.55)] sm:min-h-[calc(100vh-40px)] lg:grid-cols-[0.9fr_1.1fr]">
        <aside className="relative hidden flex-col justify-between overflow-hidden bg-[linear-gradient(155deg,#9a3412_0%,#7c2d12_52%,#ea580c_100%)] p-8 text-white lg:flex">
          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
          <div className="absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-amber-300/10 blur-2xl" />

          <div className="relative flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-white/15">
              <ChefHat size={20} />
            </span>
            <div>
              <p className="text-[19px] font-extrabold leading-none">Racik</p>
              <p className="mt-1 text-[9px] font-medium uppercase tracking-[0.16em] text-white/50">
                F&B workspace
              </p>
            </div>
          </div>

          <div className="relative">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-200/80">
              Resep untung, bukan cuma rasa
            </p>
            <h1 className="mt-3 text-[34px] font-extrabold leading-[1.08] tracking-[-0.04em]">
              Satu alur dari
              <br />
              resep sampai laba.
            </h1>
            <p className="mt-4 max-w-[300px] text-[11.5px] leading-relaxed text-white/65">
              HPP otomatis, harga berbasis margin, stok berkurang saat terjual,
              dan laporan yang bisa langsung dipakai mengambil keputusan.
            </p>
          </div>

          <p className="relative text-[9.5px] leading-relaxed text-white/40">
            Techcomfest 2027 · Sub-Tema 2 · Demo MVP
          </p>
        </aside>

        <section className="flex flex-col justify-center p-5 sm:p-8 lg:p-12">
          <div className="flex items-center gap-2 lg:hidden">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-deep text-white">
              <ChefHat size={18} />
            </span>
            <span className="text-[17px] font-extrabold">Racik</span>
          </div>

          <div className="mt-8 lg:mt-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-brand">
              Selamat datang kembali
            </p>
            <h2 className="mt-2 text-[28px] font-extrabold leading-tight tracking-[-0.04em] text-ink sm:text-[32px]">
              Masuk ke dashboard
            </h2>
            <p className="mt-2 max-w-[380px] text-[11.5px] leading-relaxed text-muted">
              Gunakan akun demo untuk melihat seluruh alur resep → HPP → kasir →
              laba dengan data contoh.
            </p>
          </div>

          <form action={formAction} className="mt-6 max-w-[400px] space-y-3.5">
            <label className="block">
              <span className="mb-1.5 block text-[9.5px] font-extrabold uppercase tracking-[0.14em] text-[#a3938a]">
                Email
              </span>
              <div className="relative">
                <Mail
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#a3938a]"
                />
                <input
                  name="email"
                  type="email"
                  required
                  defaultValue="ayu@racik.id"
                  placeholder="nama@usaha.id"
                  className="h-11 w-full rounded-xl border border-line bg-brand-tint/40 pl-10 pr-3.5 text-[12px] font-medium text-ink outline-none transition placeholder:text-[#c9b8ad] focus:border-[#f5c9a8] focus:bg-white focus:ring-4 focus:ring-[#fbe0cc]/40"
                />
              </div>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[9.5px] font-extrabold uppercase tracking-[0.14em] text-[#a3938a]">
                Kata sandi
              </span>
              <div className="relative">
                <LockKeyhole
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#a3938a]"
                />
                <input
                  name="password"
                  type="password"
                  required
                  defaultValue="racik123"
                  placeholder="Minimal 6 karakter"
                  className="h-11 w-full rounded-xl border border-line bg-brand-tint/40 pl-10 pr-3.5 text-[12px] font-medium text-ink outline-none transition placeholder:text-[#c9b8ad] focus:border-[#f5c9a8] focus:bg-white focus:ring-4 focus:ring-[#fbe0cc]/40"
                />
              </div>
            </label>

            {state.error ? (
              <p
                role="alert"
                className="rounded-xl bg-rose-50 px-3 py-2 text-[10.5px] font-semibold text-rose-600"
              >
                {state.error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={pending}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-brand-deep text-[11.5px] font-bold text-white transition hover:bg-[#7c2d12] disabled:opacity-60"
            >
              {pending ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <ArrowRight size={16} />
              )}
              {pending ? "Memeriksa..." : "Masuk"}
            </button>
          </form>

          <div className="mt-4 max-w-[400px] rounded-2xl bg-brand-tint/70 px-3.5 py-3 text-[10px] leading-relaxed text-[#7a675c]">
            <b className="text-ink">Akun demo</b> · ayu@racik.id / racik123
            <br />
            Data contoh Kedai Kopi Senja, November 2026.
          </div>

          <p className="mt-5 text-[11px] text-muted">
            Belum punya akun?{" "}
            <Link
              href="/register"
              className="font-bold text-brand hover:text-brand-deep"
            >
              Daftar usaha baru
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
