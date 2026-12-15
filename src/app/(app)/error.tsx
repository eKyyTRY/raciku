"use client";

import Link from "next/link";
import { AlertTriangle, LayoutDashboard, RotateCcw, ShoppingBag } from "lucide-react";

function safeDigest(digest?: string): string {
  if (digest && /^[A-Za-z0-9_-]{4,32}$/.test(digest)) {
    return digest;
  }
  return "RCK-APP-BOUNDARY";
}

export default function AppSegmentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const refCode = safeDigest(error?.digest);

  return (
    <div className="mx-auto mt-8 max-w-2xl px-1 sm:mt-12">
      <section className="card p-6 sm:p-8" aria-labelledby="app-error-title">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand-deep">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#6b5a50]">
              Pemulihan Tampilan · Kode {refCode}
            </p>
            <h1
              id="app-error-title"
              className="mt-1 text-[22px] font-extrabold tracking-[-0.03em] text-ink sm:text-[26px]"
            >
              Halaman ini terkendala saat memuat tampilan
            </h1>
            <p className="mt-2 text-[13px] leading-relaxed text-[#6b5a50]">
              Catatan transaksi kasir, stok Moving Average, dan jurnal akuntansi
              lokal di perangkat Anda tetap tersimpan aman dan tidak terhapus.
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-line bg-brand-tint p-4">
          <p className="text-[12px] font-bold text-ink">
            Langkah aman yang bisa dilakukan:
          </p>
          <ul className="mt-2 space-y-1.5 text-[12px] text-[#6b5a50]">
            <li>1. Tekan <strong className="text-ink">Coba Muat Ulang</strong> untuk menyegarkan modul ini.</li>
            <li>2. Jika perlu melayani pembeli segera, buka <strong className="text-ink">Kasir</strong> secara langsung.</li>
            <li>3. Simpan kode referensi <span className="tabular font-semibold text-ink">{refCode}</span> bila perlu bantuan tim.</li>
          </ul>
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-brand px-5 text-[12px] font-bold text-white transition hover:bg-brand-deep"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Coba Muat Ulang
          </button>
          <Link
            href="/kasir"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-line bg-white px-5 text-[12px] font-bold text-ink transition hover:bg-brand-tint"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            Buka Kasir
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-line bg-white px-5 text-[12px] font-bold text-[#6b5a50] transition hover:bg-brand-tint hover:text-ink"
          >
            <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
            Ke Dashboard
          </Link>
        </div>
      </section>
    </div>
  );
}
