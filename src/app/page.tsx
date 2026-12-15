import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ChefHat,
  ChevronDown,
  TrendingUp,
} from "lucide-react";
import { demoLoginAction } from "@/app/actions/auth";
import { daysLeft } from "@/lib/calc";
import { DEMO_ANCHOR_DATE } from "@/lib/data";
import {
  buildDemoSnapshot,
  forecastCashflow,
  generateFinancialStatements,
} from "@/lib/engines";
import {
  addJakartaDays,
  compactRupiah,
  jakartaDateKey,
  rupiah,
} from "@/lib/utils";

export const metadata: Metadata = {
  title: "Racik — Manajemen Kasir, Stok, dan Keuangan SAK EMKM untuk UMKM Kuliner",
  description:
    "Hitung HPP Moving Weighted Average dari resep, jaga stok kasir tetap jalan, susun 3 laporan SAK EMKM otomatis, dan prediksi arus kas 7–30 hari.",
};

const PILLARS = [
  {
    num: "01",
    title: "Resep & HPP Moving Average",
    body: "Takaran resep otomatis terhubung ke harga beli rata-rata bergerak dan konversi satuan standar, sehingga margin tiap menu selalu akurat.",
  },
  {
    num: "02",
    title: "Kasir POS & Stok Tanpa Henti",
    body: "Kasir tetap bisa melayani pembeli meski stok sistem minus; selisih otomatis masuk antrean verifikasi saat nota belanja atau opname fisik dicatat.",
  },
  {
    num: "03",
    title: "Laporan SAK EMKM & Akun Terpisah",
    body: "Laba Rugi, Arus Kas 3 Aktivitas, dan Neraca Ringkas tersusun otomatis dari transaksi harian. Admin dan Kasir memakai akun login berbeda.",
  },
  {
    num: "04",
    title: "Prediksi Kas & Konsultan AI",
    body: "Pantau proyeksi saldo kas 7–30 hari, batas aman restock dan prive, serta tanya konsultan AI yang hanya membaca data riil tokomu.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Deskripsikan konteks usaha",
    body: "Ceritakan jenis kuliner, kota, dan saluran jualanmu. Racik menyimpannya sebagai konteks rekomendasi resep—tanpa mengisi stok atau data fiktif.",
  },
  {
    step: "02",
    title: "Susun resep & catat kasir harian",
    body: "Gunakan rekomendasi bahan dengan stok awal 0, lalu catat belanja dan transaksi kasir. Pemakaian harian dan ROP dihitung dari data nyata.",
  },
  {
    step: "03",
    title: "Ambil keputusan berbasis angka",
    body: "Evaluasi menu paling menguntungkan, pantau peringatan arus kas, dan atur hak akses staf langsung dari satu workspace.",
  },
];

const FAQS = [
  {
    q: "Apakah saya harus paham akuntansi debit-kredit?",
    a: "Tidak. Kamu cukup mencatat aktivitas harian seperti Kasir, Belanja Stok, Biaya Operasional, Opname, dan Tarik/Setor Pemilik. Jurnal ganda SAK EMKM berjalan otomatis di balik layar.",
  },
  {
    q: "Bagaimana jika stok di sistem habis saat jam ramai?",
    a: "Transaksi kasir tetap berjalan menggunakan estimasi biaya rata-rata terakhir yang valid, lalu bahan tersebut ditandai agar direkonsiliasi saat nota beli atau opname fisik masuk.",
  },
  {
    q: "Apakah Admin dan Kasir memakai akun yang berbeda?",
    a: "Ya. Pemilik/Admin dapat membuat akun login terpisah untuk setiap kasir dan menentukan secara rinci halaman serta tindakan apa saja yang boleh dilakukan.",
  },
  {
    q: "Bisa dipakai saat koneksi internet sedang tidak stabil?",
    a: "Bisa. Data operasional berjalan local-first di perangkat dan AI Konsultan memiliki fallback deterministik lokal agar operasional tidak terhenti.",
  },
];

export default function LandingPage() {
  const demoSnap = buildDemoSnapshot();
  const monthStart = addJakartaDays(DEMO_ANCHOR_DATE, -29);
  const statements = generateFinancialStatements(
    demoSnap,
    monthStart,
    DEMO_ANCHOR_DATE,
  );
  const forecast14 = forecastCashflow(demoSnap, 14, DEMO_ANCHOR_DATE);
  const inc = statements.incomeStatement;
  const activeMenus = demoSnap.menus.filter((m) => m.status === "Aktif");

  const dailyRev = new Map<string, number>();
  for (const sale of demoSnap.sales) {
    if (sale.status === "voided" || sale.voidedAt) continue;
    const k = jakartaDateKey(sale.occurredAt);
    dailyRev.set(k, (dailyRev.get(k) ?? 0) + sale.total);
  }
  const last12Days = Array.from({ length: 12 }, (_, idx) => {
    const key = addJakartaDays(DEMO_ANCHOR_DATE, -(11 - idx));
    return dailyRev.get(key) ?? 0;
  });
  const maxBar = Math.max(1, ...last12Days);
  const heroBars = last12Days.map((v) =>
    Math.max(18, Math.round((v / maxBar) * 100)),
  );

  const susuIng = demoSnap.ingredients.find((i) => i.id === "i-susu");
  const susuDays = susuIng ? daysLeft(susuIng) : 2;

  return (
    <div className="min-h-screen bg-[#fdfaf8] text-ink overflow-x-hidden">
      <header className="sticky top-0 z-50 border-b border-line bg-[#fdfaf8]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 w-full max-w-[1160px] items-center justify-between px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-deep text-white">
              <ChefHat size={18} />
            </span>
            <span className="text-[17px] font-extrabold tracking-[-0.025em] text-ink">
              Racik
            </span>
          </Link>

          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-8 text-[13px] font-medium text-[#6b5a50] md:flex"
          >
            <a className="transition hover:text-ink" href="#produk">
              Produk
            </a>
            <a className="transition hover:text-ink" href="#alur">
              Alur Kerja
            </a>
            <a className="transition hover:text-ink" href="#faq">
              Tanya Jawab
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <form action={demoLoginAction} className="hidden sm:block">
              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center rounded-full border border-line bg-white px-4 text-[12.5px] font-semibold text-ink transition hover:border-brand/40 hover:bg-brand-tint active:scale-[0.98]"
              >
                Coba Demo
              </button>
            </form>
            <Link
              href="/register"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-brand-deep px-5 text-[12.5px] font-bold text-white transition hover:bg-[#7c2d12] active:scale-[0.98]"
            >
              Daftar Sekarang
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto grid w-full max-w-[1160px] items-center gap-12 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:py-24">
          <div>
            <h1 className="text-balance text-[36px] font-extrabold leading-[1.08] tracking-[-0.035em] text-ink sm:text-[48px] lg:text-[54px]">
              Resep terukur, stok terjaga, pembukuan rapi otomatis.
            </h1>

            <p className="mt-5 max-w-[500px] text-pretty text-[15px] leading-[1.65] text-[#6b5a50] sm:text-[16px]">
              Workspace harian untuk kedai kopi, bakery, warung makan, dan
              katering. Dari takaran resep, kasir POS, stok Moving Average,
              hingga laporan SAK EMKM dan prediksi arus kas.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/register"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-brand-deep px-6 text-[13.5px] font-bold text-white transition hover:bg-[#7c2d12] active:scale-[0.98]"
              >
                Daftar Sekarang
                <ArrowRight size={15} />
              </Link>
              <form action={demoLoginAction}>
                <button
                  type="submit"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-line bg-white px-6 text-[13.5px] font-semibold text-ink transition hover:border-brand/40 hover:bg-brand-tint active:scale-[0.98]"
                >
                  Lihat Demo Toko
                </button>
              </form>
            </div>

            <p className="mt-5 text-[12.5px] text-[#6b5a50]">
              Sudah memiliki akun?{" "}
              <Link
                href="/login"
                className="font-semibold text-brand-deep underline-offset-4 hover:underline"
              >
                Masuk ke workspace
              </Link>
            </p>
          </div>

          {/* Live deterministic product preview */}
          <div className="w-full rounded-[24px] border border-line bg-white p-5 shadow-[0_24px_60px_-42px_rgba(28,20,16,0.45)]">
            <div className="flex items-center justify-between border-b border-line pb-3.5">
              <div>
                <p className="text-[13px] font-bold text-ink">
                  {demoSnap.settings.name}
                </p>
                <p className="text-[11px] text-[#6b5a50]">
                  {demoSnap.settings.city} · Data contoh 30 hari
                </p>
              </div>
              <span className="tabular rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 inline-flex items-center gap-1">
                <TrendingUp size={12} />
                Margin {inc.marginPct.toFixed(1).replace(".", ",")}%
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-[#fdfaf8] p-3">
                <p className="text-[11px] text-[#6b5a50]">Laba bersih</p>
                <p className="tabular mt-1 text-[18px] font-extrabold text-ink">
                  {compactRupiah(inc.netProfit)}
                </p>
              </div>
              <div className="rounded-xl bg-[#fdfaf8] p-3">
                <p className="text-[11px] text-[#6b5a50]">Omzet bersih</p>
                <p className="tabular mt-1 text-[18px] font-extrabold text-ink">
                  {compactRupiah(inc.revenueNet)}
                </p>
              </div>
              <div className="col-span-2 rounded-xl bg-[#fdfaf8] p-3 sm:col-span-1">
                <p className="text-[11px] text-[#6b5a50]">Food cost</p>
                <p className="tabular mt-1 text-[18px] font-extrabold text-ink">
                  {inc.foodCostPct.toFixed(1).replace(".", ",")}%
                </p>
              </div>
            </div>

            <div className="mt-5">
              <div className="flex items-center justify-between text-[11px] text-[#6b5a50]">
                <span>Tren penjualan 12 hari terakhir</span>
                <span className="tabular font-semibold text-ink">
                  {demoSnap.sales.length} transaksi · {activeMenus.length} menu
                </span>
              </div>
              <div
                className="mt-2.5 flex h-[92px] items-end gap-1.5"
                aria-hidden="true"
              >
                {heroBars.map((height, idx) => (
                  <div
                    key={idx}
                    style={{ height: `${height}%` }}
                    className={`flex-1 rounded-t-md ${
                      idx === heroBars.length - 1
                        ? "bg-brand"
                        : "bg-[#f2dccb]"
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="mt-4 grid gap-2 border-t border-line pt-3.5 text-[11.5px] sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-xl bg-[#fff8f2] px-3 py-2">
                <span className="text-[#6b5a50]">Susu UHT</span>
                <span className="tabular font-bold text-brand-deep">
                  Cukup {susuDays ?? 2} hari
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-[#fdfaf8] px-3 py-2">
                <span className="text-[#6b5a50]">Batas aman restock</span>
                <span className="tabular font-bold text-ink">
                  {rupiah(forecast14.safeRestockBudget)}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Pillars */}
        <section
          id="produk"
          className="border-t border-line bg-white py-16 sm:py-20"
        >
          <div className="mx-auto w-full max-w-[1160px] px-5 sm:px-8">
            <div className="max-w-[540px]">
              <h2 className="text-[28px] font-extrabold leading-[1.15] tracking-[-0.03em] text-ink sm:text-[34px]">
                Satu sistem kerja dari dapur sampai laporan keuangan.
              </h2>
              <p className="mt-3 text-[14.5px] leading-relaxed text-[#6b5a50]">
                Setiap angka saling terhubung sehingga kamu tidak perlu menyalin
                catatan kasir ke spreadsheet secara manual.
              </p>
            </div>

            <div className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2">
              {PILLARS.map((item) => (
                <div
                  key={item.num}
                  className="border-t border-line pt-5"
                >
                  <span className="tabular text-[12px] font-bold text-brand">
                    {item.num}
                  </span>
                  <h3 className="mt-2 text-[17px] font-bold tracking-[-0.015em] text-ink">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-[14px] leading-[1.65] text-[#6b5a50]">
                    {item.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Workflow */}
        <section id="alur" className="border-t border-line py-16 sm:py-20">
          <div className="mx-auto w-full max-w-[1160px] px-5 sm:px-8">
            <div className="max-w-[520px]">
              <h2 className="text-[28px] font-extrabold leading-[1.15] tracking-[-0.03em] text-ink sm:text-[34px]">
                Mulai dari data riil tokomu.
              </h2>
              <p className="mt-3 text-[14.5px] leading-relaxed text-[#6b5a50]">
                Tanpa angka stok buatan. Setup awal menjaga pembukuan bersih
                sejak hari pertama operasional.
              </p>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {WORKFLOW_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-2xl border border-line bg-white p-6"
                >
                  <span className="tabular text-[12px] font-bold text-brand-deep">
                    Langkah {item.step}
                  </span>
                  <h3 className="mt-2.5 text-[16px] font-bold text-ink">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-[13.5px] leading-[1.65] text-[#6b5a50]">
                    {item.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section
          id="faq"
          className="border-t border-line bg-white py-16 sm:py-20"
        >
          <div className="mx-auto grid w-full max-w-[1160px] gap-10 px-5 sm:px-8 lg:grid-cols-[0.75fr_1.25fr]">
            <div>
              <h2 className="text-[28px] font-extrabold leading-[1.15] tracking-[-0.03em] text-ink sm:text-[32px]">
                Pertanyaan yang sering ditanyakan
              </h2>
              <p className="mt-3 text-[14px] leading-relaxed text-[#6b5a50]">
                Dirancang agar pemilik usaha yang belum terbiasa dengan
                akuntansi tetap bisa memantau laba dan arus kas dengan tenang.
              </p>
            </div>

            <div className="divide-y divide-line border-y border-line">
              {FAQS.map((item) => (
                <details key={item.q} className="group py-4">
                  <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-4 text-[14.5px] font-bold text-ink">
                    <span>{item.q}</span>
                    <ChevronDown
                      size={16}
                      className="shrink-0 text-[#6b5a50] transition group-open:rotate-180"
                    />
                  </summary>
                  <p className="mt-2 pr-8 text-[13.5px] leading-[1.65] text-[#6b5a50]">
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="py-16 sm:py-20">
          <div className="mx-auto w-full max-w-[1160px] px-5 sm:px-8">
            <div className="flex flex-col items-start justify-between gap-6 rounded-[24px] bg-brand-deep px-7 py-10 text-white sm:px-10 lg:flex-row lg:items-center">
              <div className="max-w-[540px]">
                <h2 className="text-[26px] font-extrabold leading-[1.15] tracking-[-0.03em] sm:text-[32px]">
                  Siap rapikan resep, stok, dan arus kas tokomu?
                </h2>
                <p className="mt-2.5 text-[14px] leading-relaxed text-white/80">
                  Buat akun usaha gratis sekarang atau uji langsung memakai data
                  contoh Kedai Kopi Senja.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/register"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-white px-6 text-[13.5px] font-bold text-brand-deep transition hover:bg-brand-tint active:scale-[0.98]"
                >
                  Daftar Sekarang
                  <ArrowRight size={15} />
                </Link>
                <form action={demoLoginAction}>
                  <button
                    type="submit"
                    className="inline-flex min-h-[48px] items-center rounded-full border border-white/30 px-5 text-[13px] font-semibold text-white transition hover:bg-white/10 active:scale-[0.98]"
                  >
                    Coba Demo
                  </button>
                </form>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line py-8">
        <div className="mx-auto flex w-full max-w-[1160px] flex-wrap items-center justify-between gap-4 px-5 text-[12px] text-[#6b5a50] sm:px-8">
          <div className="flex items-center gap-2 font-semibold text-ink">
            <ChefHat size={15} className="text-brand-deep" />
            <span>Racik</span>
            <span className="font-normal text-[#6b5a50]">
              · Manajemen Usaha Kuliner UMKM
            </span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/register" className="font-semibold hover:text-ink">
              Daftar Sekarang
            </Link>
            <Link href="/login" className="hover:text-ink">
              Masuk
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
