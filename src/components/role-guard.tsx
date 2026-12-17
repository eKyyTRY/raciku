"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ArrowRight, ShieldAlert, ShieldCheck } from "lucide-react";
import {
  PERMISSION_CATALOG,
  canAccessRoute,
  defaultLandingRoute,
} from "@/lib/security/rbac";
import { useData } from "@/lib/store";

export function RoleGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { role, permissions } = useData();

  if (canAccessRoute(role, permissions, pathname)) {
    return <>{children}</>;
  }

  const landingHref = defaultLandingRoute(role, permissions);
  const allowedItems = PERMISSION_CATALOG.filter(
    (item) => permissions[item.key],
  );

  return (
    <section className="card mx-auto mt-8 max-w-[680px] p-6 sm:p-8">
      <div className="flex items-start gap-3.5">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-amber-50 text-amber-700">
          <ShieldAlert size={22} />
        </span>
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-brand">
            Pembatasan Hak Akses (RBAC)
          </p>
          <h1 className="mt-1 text-[22px] font-extrabold tracking-[-0.03em] text-ink">
            Halaman ini khusus akun Admin / Pemilik
          </h1>
          <p className="mt-2 text-[12px] leading-relaxed text-[#6b5a50]">
            Anda sedang masuk dengan akun <strong className="font-bold text-ink">Kasir</strong>.
            Data laporan keuangan SAK EMKM, pengaturan margin, dan manajemen akun dikunci agar setiap staf bekerja sesuai kewenangannya.
          </p>
        </div>
      </div>

      <div className="mt-5 rounded-2xl border border-line bg-[#fdfaf8] p-4">
        <div className="flex items-center gap-2 text-[12px] font-bold text-ink">
          <ShieldCheck size={15} className="text-brand" />
          <span>Akses yang aktif pada akun Anda ({allowedItems.length} izin):</span>
        </div>
        {allowedItems.length > 0 ? (
          <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {allowedItems.map((item) => (
              <li
                key={item.key}
                className="rounded-xl border border-line/80 bg-white px-3 py-2 text-[12px]"
              >
                <p className="font-bold text-ink">{item.label}</p>
                <p className="mt-0.5 text-[12px] text-[#6b5a50]">{item.href}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[12px] text-[#6b5a50]">
            Belum ada modul operasional tambahan yang diaktifkan. Hubungi Admin toko Anda.
          </p>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        <Link
          href={landingHref}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-brand-deep px-5 text-[12px] font-bold text-white transition hover:bg-[#7c2d12]"
        >
          Buka Halaman Utama Saya
          <ArrowRight size={14} />
        </Link>
        <Link
          href="/akses"
          className="inline-flex min-h-[44px] items-center rounded-full border border-line bg-white px-4 text-[12px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
        >
          Lihat Rincian Hak Akses Saya
        </Link>
      </div>
    </section>
  );
}
