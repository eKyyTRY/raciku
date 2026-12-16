"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { RacikLogo } from "@/components/racik-logo";

type AuthFoldShellProps = {
  title: string;
  subtitle: string;
  greetingTop?: string;
  greetingMain?: string;
  footerNote?: string;
  children: ReactNode;
};

/**
 * Split auth card inspired by the folded-ribbon reference, rendered in
 * Racik's warm terracotta palette (#EA580C primary, #9A3412 fold shadow,
 * #FDFAF8 canvas, #FFFFFF form surface).
 */
export function AuthFoldShell({
  title,
  subtitle,
  greetingTop = "Halo,",
  greetingMain = "Selamat datang di",
  footerNote = "RACIKU · WORKSPACE F&B UMKM",
  children,
}: AuthFoldShellProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#fdfaf8] p-4 sm:p-6">
      <div className="relative w-full max-w-[980px] overflow-hidden rounded-[22px] border border-line bg-white shadow-[0_28px_70px_-34px_rgba(28,20,16,0.32)] lg:grid lg:min-h-[600px] lg:grid-cols-[0.44fr_0.56fr]">
        {/* Mobile top brand header with folded corner & curl (matching mobile reference) */}
        <div className="relative bg-brand pb-14 pt-8 text-center text-white lg:hidden">
          <Link
            href="/"
            className="inline-flex flex-col items-center gap-2 focus:outline-none"
          >
            <span className="grid h-16 w-16 place-items-center rounded-full bg-white text-brand shadow-sm">
              <RacikLogo tone="brand" size={36} priority />
            </span>
            <span className="text-[19px] font-extrabold tracking-[-0.02em] text-white">
              Raciku
            </span>
          </Link>

          {/* Bottom-left angled fold transition into white panel */}
          <svg
            aria-hidden="true"
            viewBox="0 0 400 72"
            preserveAspectRatio="none"
            className="pointer-events-none absolute -bottom-px left-0 h-14 w-full"
          >
            {/* White lower surface */}
            <polygon points="0,0 110,72 0,72" fill="#ffffff" />
            {/* Darker terracotta inner fold shadow */}
            <polygon points="0,0 110,72 110,0" fill="#9a3412" />
            {/* Right-side horizontal seam fill */}
            <rect x="110" y="64" width="290" height="8" fill="#ffffff" />
          </svg>

          {/* Right-side rounded curl tab */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-5 right-0 h-11 w-9 rounded-b-full bg-brand-deep"
          />
        </div>

        {/* Desktop left brand panel with top curl + bottom-right diagonal paper fold */}
        <aside className="relative hidden flex-col justify-between bg-brand px-8 py-10 text-center text-white lg:flex">
          <div className="mt-4">
            <p className="text-[14px] font-medium text-white/90">
              {greetingTop}
            </p>
            <p className="mt-0.5 text-[24px] font-extrabold leading-tight tracking-[-0.03em] text-white">
              {greetingMain}
            </p>
          </div>

          <Link
            href="/"
            className="my-auto flex flex-col items-center gap-3 py-6 focus:outline-none"
          >
            <span className="grid h-22 w-22 place-items-center rounded-full bg-white text-brand shadow-[0_14px_30px_-14px_rgba(28,20,16,0.4)] transition hover:scale-[1.03]">
              <RacikLogo tone="brand" size={48} priority />
            </span>
            <span className="text-[22px] font-extrabold tracking-[-0.025em] text-white">
              Raciku
            </span>
          </Link>

          <p className="relative z-10 text-[9.5px] font-bold uppercase tracking-[0.18em] text-white/75">
            {footerNote}
          </p>

          {/* Top-right curl protruding cleanly into the white panel */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 top-0 z-10 h-16 w-12 rounded-r-full bg-brand-deep"
          />

          {/* Bottom-right folded corner (darker fold flap + crisp white diagonal triangle) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 112 112"
            className="pointer-events-none absolute -bottom-px -right-px h-28 w-28"
          >
            <rect x="0" y="0" width="112" height="112" fill="#9a3412" />
            <polygon points="112,0 112,112 0,112" fill="#ffffff" />
          </svg>
        </aside>

        {/* Right (or bottom on mobile) white form surface */}
        <section className="flex flex-col justify-center bg-white px-6 pb-8 pt-6 sm:px-10 sm:py-10 lg:px-14 lg:py-11">
          <div className="mx-auto w-full max-w-[390px]">
            <Link
              href="/"
              className="mb-4 inline-flex min-h-[44px] items-center gap-1.5 text-[12px] font-semibold text-[#6b5a50] transition hover:text-brand-deep"
            >
              <ArrowLeft size={14} />
              Kembali ke Beranda
            </Link>

            <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-brand sm:text-[28px]">
              {title}
            </h1>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6b5a50]">
              {subtitle}
            </p>

            <div className="mt-6">{children}</div>
          </div>
        </section>
      </div>
    </main>
  );
}
