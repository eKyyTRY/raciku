import Link from "next/link";
import { Compass, LayoutDashboard, LogIn, ShoppingBag } from "lucide-react";

export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <section
        className="card w-full max-w-xl p-6 sm:p-8"
        aria-labelledby="not-found-title"
      >
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand-deep">
            <Compass className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#6b5a50]">
              404 · Rute Tidak Ditemukan
            </p>
            <h1
              id="not-found-title"
              className="mt-1 text-[24px] font-extrabold tracking-[-0.03em] text-ink sm:text-[28px]"
            >
              Halaman tidak tersedia di Raciku
            </h1>
            <p className="mt-2 text-[13px] leading-relaxed text-[#6b5a50]">
              Tautan yang Anda buka mungkin sudah dipindahkan atau belum tersedia.
              Pilih salah satu jalan pintas operasional di bawah ini untuk
              melanjutkan pekerjaan toko.
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Link
            href="/dashboard"
            className="flex min-h-[44px] flex-col justify-between rounded-2xl border border-line bg-brand-tint p-4 transition hover:border-brand"
          >
            <LayoutDashboard className="h-4 w-4 text-brand-deep" aria-hidden="true" />
            <div className="mt-3">
              <p className="text-[12px] font-extrabold text-ink">Dashboard</p>
              <p className="mt-0.5 text-[11px] text-[#6b5a50]">Ringkasan laba & stok</p>
            </div>
          </Link>
          <Link
            href="/kasir"
            className="flex min-h-[44px] flex-col justify-between rounded-2xl border border-line bg-brand-tint p-4 transition hover:border-brand"
          >
            <ShoppingBag className="h-4 w-4 text-brand-deep" aria-hidden="true" />
            <div className="mt-3">
              <p className="text-[12px] font-extrabold text-ink">Kasir POS</p>
              <p className="mt-0.5 text-[11px] text-[#6b5a50]">Catat transaksi cepat</p>
            </div>
          </Link>
          <Link
            href="/login"
            className="flex min-h-[44px] flex-col justify-between rounded-2xl border border-line bg-brand-tint p-4 transition hover:border-brand"
          >
            <LogIn className="h-4 w-4 text-brand-deep" aria-hidden="true" />
            <div className="mt-3">
              <p className="text-[12px] font-extrabold text-ink">Halaman Masuk</p>
              <p className="mt-0.5 text-[11px] text-[#6b5a50]">Masuk atau ganti akun</p>
            </div>
          </Link>
        </div>
      </section>
    </main>
  );
}
