"use client";

import Link from "next/link";
import { AlertCircle, Home, RotateCcw } from "lucide-react";

function safeDigest(digest?: string): string {
  if (digest && /^[A-Za-z0-9_-]{4,32}$/.test(digest)) {
    return digest;
  }
  return "RCK-ROOT-BOUNDARY";
}

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const refCode = safeDigest(error?.digest);

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <section
        className="card w-full max-w-lg p-6 sm:p-8"
        aria-labelledby="root-error-title"
      >
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand-deep">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#6b5a50]">
              Gangguan Sementara · Kode {refCode}
            </p>
            <h1
              id="root-error-title"
              className="mt-1 text-[22px] font-extrabold tracking-[-0.03em] text-ink sm:text-[26px]"
            >
              Maaf, halaman gagal ditampilkan
            </h1>
            <p className="mt-2 text-[13px] leading-relaxed text-[#6b5a50]">
              Terjadi kendala saat menyiapkan halaman. Data operasional toko yang
              sudah tersimpan di browser Anda tetap aman.
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-2xl border border-line bg-brand-tint p-4 text-[12px] text-[#6b5a50]">
          <p className="font-bold text-ink">Saran cepat:</p>
          <ul className="mt-1.5 space-y-1">
            <li>• Periksa koneksi internet jika baru berpindah jaringan.</li>
            <li>• Muat ulang halaman atau kembali ke halaman utama Raciku.</li>
          </ul>
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-brand px-5 text-[12px] font-bold text-white transition hover:bg-brand-deep"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Muat Ulang Halaman
          </button>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-line bg-white px-5 text-[12px] font-bold text-ink transition hover:bg-brand-tint"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            Kembali ke Beranda
          </Link>
        </div>
      </section>
    </main>
  );
}
