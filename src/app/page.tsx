import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Calculator,
  Check,
  ChefHat,
  Package,
  Receipt,
  ShoppingBag,
  Sparkles,
  TrendingDown,
  TrendingUp,
  WifiOff,
} from "lucide-react";
import { demoLoginAction } from "@/app/actions/auth";

export const metadata: Metadata = {
  title: "Racik — Resep untung, bukan cuma rasa",
  description:
    "Racik menghitung HPP tiap menu dari resepmu, menyarankan harga jual berbasis margin, dan menjaga stok tetap akurat. Dibuat untuk kedai, warung, dan katering rumahan.",
};

const heroBars = [38, 52, 44, 61, 55, 72, 64, 78, 70, 86, 80, 94];

const stats = [
  { value: "3 menit", label: "sampai HPP pertama" },
  { value: "1 data", label: "untuk semua laporan" },
  { value: "0", label: "rumus spreadsheet" },
];

const problems = [
  {
    icon: TrendingDown,
    title: "Harga bahan naik, harga jual diam",
    body: "Margin tergerus pelan-pelan dan baru terasa saat uang di kas sudah menipis.",
  },
  {
    icon: Package,
    title: "Stok dicatat di kepala",
    body: "Bahan habis saat jam ramai, atau menumpuk di gudang lalu rusak sebelum terpakai.",
  },
  {
    icon: Receipt,
    title: "Laba cuma perasaan",
    body: "Uang usaha dan pribadi bercampur, jadi tidak ada angka yang benar-benar bisa dipercaya.",
  },
];

const quadrants = [
  {
    label: "Bintang",
    rule: "Margin tinggi · laris",
    action: "Pertahankan, tonjolkan di menu.",
    tone: "bg-amber-400",
  },
  {
    label: "Andalan",
    rule: "Margin rendah · laris",
    action: "Naikkan harga bertahap atau efisiensi resep.",
    tone: "bg-orange-500",
  },
  {
    label: "Tebakan",
    rule: "Margin tinggi · jarang",
    action: "Dorong promosi atau bundling.",
    tone: "bg-emerald-500",
  },
  {
    label: "Gugur",
    rule: "Margin rendah · jarang",
    action: "Ganti resep atau nonaktifkan.",
    tone: "bg-stone-400",
  },
];

const steps = [
  {
    title: "Tulis resep",
    body: "Pilih bahan dari master stok, isi qty per porsi, yield, dan waste. Konversi satuan beli ke pakai dihitung otomatis.",
  },
  {
    title: "HPP dan harga muncul",
    body: "HPP, margin, dan food cost tampil seketika. Geser target margin untuk melihat harga jual yang masuk akal.",
  },
  {
    title: "Jual, stok jalan sendiri",
    body: "Kasir mengurangi stok sesuai resep, laporan memperbarui laba. Tidak ada input dua kali.",
  },
];

const faqs = [
  {
    q: "Apakah saya harus paham akuntansi?",
    a: "Tidak. Semua istilah dibuat sederhana — HPP, margin, laba — dan setiap angka punya penjelasan singkat di sampingnya. Kalau kamu bisa menulis resep, kamu bisa memakai Racik.",
  },
  {
    q: "Butuh alat kasir atau printer khusus?",
    a: "Tidak. Racik berjalan di browser HP, tablet, atau laptop. Untuk mencoba, cukup satu tab dan akun demo yang sudah terisi.",
  },
  {
    q: "Bisa dipakai saat internet mati?",
    a: "Bisa. Halaman utama dan kasir tersimpan di perangkat. Transaksi saat offline masuk antrean dan tersinkron otomatis begitu internet kembali.",
  },
  {
    q: "Apakah ini menggantikan pembukuan?",
    a: "Bukan. Racik membantu keputusan harian — harga, stok, menu mana yang untung — bukan laporan pajak atau akuntansi formal.",
  },
];

function DemoButton({
  children,
  variant = "primary",
  className = "",
}: {
  children: React.ReactNode;
  variant?: "primary" | "light" | "ghost";
  className?: string;
}) {
  const styles =
    variant === "primary"
      ? "bg-brand text-white shadow-[0_16px_36px_-16px_rgba(234,88,12,0.85)] hover:bg-brand-deep"
      : variant === "light"
        ? "bg-white text-brand-deep hover:bg-brand-tint"
        : "border border-line bg-white text-ink hover:border-brand/40 hover:bg-brand-tint";

  return (
    <form action={demoLoginAction}>
      <button
        type="submit"
        className={`group inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[13px] font-bold transition ${styles} ${className}`}
      >
        {children}
        <ArrowRight
          size={15}
          className="transition group-hover:translate-x-0.5"
        />
      </button>
    </form>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-brand">
      {children}
    </p>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-screen overflow-x-hidden">
      <header className="sticky top-0 z-50 border-b border-line/70 bg-shell/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-[1180px] items-center justify-between px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-deep text-white">
              <ChefHat size={18} />
            </span>
            <span className="text-[17px] font-extrabold tracking-[-0.02em]">
              Racik
            </span>
          </Link>

          <nav className="hidden items-center gap-7 text-[12px] font-semibold text-muted md:flex">
            <a className="transition hover:text-ink" href="#fitur">
              Fitur
            </a>
            <a className="transition hover:text-ink" href="#cara-kerja">
              Cara kerja
            </a>
            <a className="transition hover:text-ink" href="#keputusan">
              Laporan
            </a>
            <a className="transition hover:text-ink" href="#faq">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="hidden h-10 items-center rounded-full px-4 text-[12px] font-bold text-ink transition hover:bg-white sm:inline-flex"
            >
              Masuk
            </Link>
            <DemoButton className="!h-10 !px-5 !text-[12px]">
              Coba demo
            </DemoButton>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute -left-40 top-10 h-80 w-80 rounded-full bg-brand/10 blur-3xl" />
          <div className="pointer-events-none absolute -right-32 -top-20 h-96 w-96 rounded-full bg-warm/10 blur-3xl" />

          <div className="relative mx-auto grid w-full max-w-[1180px] items-center gap-14 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:py-24">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-brand/20 bg-white px-3 py-1.5 text-[10px] font-bold text-brand-deep">
                <Sparkles size={13} className="text-brand" />
                Untuk kedai, warung, dan katering rumahan
              </span>

              <h1 className="mt-5 text-balance text-[40px] font-extrabold leading-[1.02] tracking-[-0.045em] text-ink sm:text-[54px] lg:text-[62px]">
                Resep untung,
                <br />
                <span className="relative inline-block text-brand-deep">
                  bukan cuma rasa.
                  <svg
                    aria-hidden
                    viewBox="0 0 300 14"
                    className="absolute -bottom-1 left-0 h-2.5 w-full text-brand/30"
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M2 10C60 3 150 2 298 8"
                      stroke="currentColor"
                      strokeWidth="5"
                      fill="none"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>

              <p className="mt-6 max-w-[520px] text-pretty text-[14.5px] leading-relaxed text-[#6f5f55] sm:text-[15.5px]">
                Racik menghitung HPP tiap menu dari resepmu, menyarankan harga
                jual yang pas, dan menjaga stok tetap akurat. Semua dari satu
                data — tanpa spreadsheet, tanpa istilah akuntansi.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <DemoButton>Coba demo 3 menit</DemoButton>
                <a
                  href="#cara-kerja"
                  className="inline-flex h-12 items-center gap-2 rounded-full border border-line bg-white px-6 text-[13px] font-bold text-ink transition hover:border-brand/40 hover:bg-brand-tint"
                >
                  Lihat cara kerjanya
                </a>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] font-medium text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Check size={13} className="text-emerald-600" />
                  Tanpa daftar
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check size={13} className="text-emerald-600" />
                  Data demo siap pakai
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check size={13} className="text-emerald-600" />
                  Bisa dipakai offline
                </span>
              </div>
            </div>

            {/* Product preview */}
            <div className="relative mx-auto w-full max-w-[520px] lg:max-w-none">
              <div className="absolute -right-6 -top-6 h-40 w-40 rounded-full bg-brand/15 blur-2xl" />
              <div className="relative rounded-[28px] border border-line bg-white p-3 shadow-[0_50px_100px_-60px_rgba(28,20,16,0.75)]">
                <div className="flex items-center justify-between rounded-2xl bg-brand-tint px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#f2a58f]" />
                    <span className="h-2 w-2 rounded-full bg-[#f7cfa8]" />
                    <span className="h-2 w-2 rounded-full bg-[#d8c3b4]" />
                  </div>
                  <span className="text-[9px] font-semibold text-[#a3938a]">
                    racik.id/dashboard
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[8px] font-bold text-emerald-600">
                    <span className="h-1 w-1 rounded-full bg-emerald-500" />
                    Live
                  </span>
                </div>

                <div className="mt-3 rounded-2xl border border-line p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-muted">
                        Laba bersih
                      </p>
                      <p className="mt-1 text-[30px] font-extrabold leading-none tracking-[-0.04em] tabular">
                        Rp 12,4 jt
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-bold text-emerald-700">
                      <TrendingUp size={11} />
                      8,2%
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2">
                    {[
                      ["HPP rata-rata", "38%"],
                      ["Food cost", "31%"],
                      ["Menu untung", "18/24"],
                    ].map(([label, value]) => (
                      <div
                        key={label}
                        className="rounded-xl bg-brand-tint/70 px-2.5 py-2"
                      >
                        <p className="text-[8px] font-semibold text-muted">
                          {label}
                        </p>
                        <p className="mt-0.5 text-[13px] font-extrabold tabular">
                          {value}
                        </p>
                      </div>
                    ))}
                  </div>

                  <p className="mt-3 text-[8px] font-semibold uppercase tracking-[0.12em] text-[#b5a49a]">
                    Penjualan 1–30 November 2026
                  </p>
                  <div className="mt-2 flex h-[92px] items-end gap-1.5">
                    {heroBars.map((height, index) => (
                      <div
                        key={index}
                        style={{ height: `${height}%` }}
                        className={`flex-1 rounded-t-[4px] ${
                          index > 8 ? "bg-brand" : "bg-brand/25"
                        }`}
                      />
                    ))}
                  </div>

                  <div className="mt-3 flex items-center gap-2.5 rounded-xl bg-brand-tint/70 px-3 py-2">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white text-amber-600">
                      <ShoppingBag size={13} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[8px] font-extrabold uppercase tracking-[0.12em] text-muted">
                        Saran beli besok
                      </p>
                      <p className="truncate text-[10px] font-bold text-ink">
                        Susu UHT · 6 L{" "}
                        <span className="font-medium text-muted">
                          — stok cukup 1,2 hari
                        </span>
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mx-auto w-full max-w-[1180px] px-5 pb-4 sm:px-8">
            <div className="grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-line bg-line">
              {stats.map((stat) => (
                <div key={stat.label} className="bg-white px-5 py-4">
                  <p className="text-[20px] font-extrabold tracking-[-0.03em] text-brand-deep">
                    {stat.value}
                  </p>
                  <p className="mt-0.5 text-[10.5px] font-medium text-muted">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Segments */}
        <section className="mt-10 border-y border-line bg-white/60">
          <div className="mx-auto flex w-full max-w-[1180px] flex-col items-center gap-4 px-5 py-6 sm:flex-row sm:justify-between sm:px-8">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-muted">
              Cocok untuk
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {[
                "Kedai kopi",
                "Warung makan",
                "Katering rumahan",
                "Bakery",
                "Food truck",
              ].map((segment) => (
                <span
                  key={segment}
                  className="rounded-full border border-line bg-white px-3.5 py-1.5 text-[10.5px] font-bold text-[#6f5f55]"
                >
                  {segment}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Problems */}
        <section className="mx-auto w-full max-w-[1180px] px-5 py-16 sm:px-8 sm:py-24">
          <div className="max-w-[640px]">
            <SectionLabel>Masalahnya bukan resep</SectionLabel>
            <h2 className="mt-3 text-balance text-[30px] font-extrabold leading-[1.1] tracking-[-0.04em] sm:text-[42px]">
              Masalahnya angka yang tidak pernah dihitung.
            </h2>
            <p className="mt-4 text-[14px] leading-relaxed text-muted sm:text-[15px]">
              Tiga hal ini yang paling sering membuat usaha makanan terlihat
              ramai, tapi uangnya tidak bertambah.
            </p>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {problems.map((problem) => (
              <div
                key={problem.title}
                className="rounded-3xl border border-line bg-white p-6 transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-[0_24px_50px_-40px_rgba(28,20,16,0.6)]"
              >
                <span className="grid h-10 w-10 place-items-center rounded-2xl bg-rose-50 text-rose-500">
                  <problem.icon size={18} />
                </span>
                <h3 className="mt-4 text-[15px] font-extrabold leading-snug tracking-[-0.01em]">
                  {problem.title}
                </h3>
                <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
                  {problem.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Features */}
        <section
          id="fitur"
          className="scroll-mt-24 border-y border-line bg-[linear-gradient(180deg,#fffdfb_0%,#fdf3ea_100%)]"
        >
          <div className="mx-auto w-full max-w-[1180px] px-5 py-16 sm:px-8 sm:py-24">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-[560px]">
                <SectionLabel>Yang kamu dapat</SectionLabel>
                <h2 className="mt-3 text-balance text-[30px] font-extrabold leading-[1.1] tracking-[-0.04em] sm:text-[42px]">
                  Satu alur, dari resep sampai laba.
                </h2>
              </div>
              <p className="max-w-[300px] text-[12.5px] leading-relaxed text-muted">
                Semua modul memakai data yang sama. Ubah satu harga bahan, semua
                laporan ikut menyesuaikan.
              </p>
            </div>

            <div className="mt-10 grid gap-4 lg:grid-cols-3">
              {/* Big: HPP */}
              <div className="rounded-3xl border border-line bg-white p-6 lg:col-span-2 lg:p-8">
                <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
                  <div className="max-w-[330px]">
                    <span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand-soft text-brand-deep">
                      <Calculator size={18} />
                    </span>
                    <h3 className="mt-4 text-[19px] font-extrabold tracking-[-0.02em]">
                      HPP otomatis dari resep
                    </h3>
                    <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
                      Tulis qty, harga beli, yield, dan waste. Racik menghitung
                      HPP per porsi secara deterministik — angka yang sama setiap
                      kali, bukan tebakan.
                    </p>
                    <code className="mt-4 block rounded-xl bg-brand-tint px-3 py-2 text-[9.5px] font-bold text-brand-deep">
                      HPP = (Σ qty × harga ÷ yield) × (1 + waste)
                    </code>
                  </div>

                  <div className="w-full rounded-2xl border border-line bg-[#fffdfb] p-3.5 sm:max-w-[270px]">
                    {[
                      ["Espresso", "18 g", "Rp 5.760"],
                      ["Susu UHT", "120 ml", "Rp 2.160"],
                      ["Gula aren", "15 g", "Rp 600"],
                    ].map(([name, qty, cost]) => (
                      <div
                        key={name}
                        className="flex items-center justify-between border-b border-line/70 py-2 text-[10.5px] last:border-0"
                      >
                        <span className="font-semibold text-ink">{name}</span>
                        <span className="text-muted">{qty}</span>
                        <span className="font-bold tabular">{cost}</span>
                      </div>
                    ))}
                    <div className="mt-2 flex items-center justify-between rounded-lg bg-brand px-2.5 py-2 text-white">
                      <span className="text-[9.5px] font-bold uppercase tracking-[0.1em]">
                        HPP
                      </span>
                      <span className="text-[13px] font-extrabold tabular">
                        Rp 8.861
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Smart pricing */}
              <div className="rounded-3xl border border-line bg-white p-6 lg:p-8">
                <span className="grid h-10 w-10 place-items-center rounded-2xl bg-amber-50 text-amber-600">
                  <TrendingUp size={18} />
                </span>
                <h3 className="mt-4 text-[17px] font-extrabold tracking-[-0.02em]">
                  Smart Pricing
                </h3>
                <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
                  Tiga skenario harga dengan dampak laba dan sensitivitas
                  volume. Lihat margin dan food cost sebelum mengganti harga di
                  menu.
                </p>
                <div className="mt-5 space-y-2">
                  {[
                    ["Hemat", "Rp 21.000", "w-[52%]"],
                    ["Seimbang", "Rp 23.500", "w-[68%]"],
                    ["Premium", "Rp 26.000", "w-[86%]"],
                  ].map(([label, price, width], index) => (
                    <div key={label}>
                      <div className="flex items-center justify-between text-[10px] font-semibold">
                        <span className="text-muted">{label}</span>
                        <span className="tabular">{price}</span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-brand-soft">
                        <div
                          className={`h-full rounded-full ${width} ${
                            index === 1 ? "bg-brand" : "bg-brand/35"
                          }`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Kasir */}
              <div className="rounded-3xl border border-line bg-white p-6 lg:p-8">
                <span className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-50 text-emerald-600">
                  <ShoppingBag size={18} />
                </span>
                <h3 className="mt-4 text-[17px] font-extrabold tracking-[-0.02em]">
                  Kasir dan stok satu tarikan
                </h3>
                <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
                  Setiap transaksi mengurangi stok sesuai resep. Saran beli
                  muncul sebelum bahan kritis, bukan setelah habis di jam ramai.
                </p>
                <ul className="mt-4 space-y-1.5">
                  {[
                    "Diskon nominal atau persen",
                    "Antrean transaksi saat offline",
                    "Void dalam 5 menit, stok kembali",
                  ].map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2 text-[11px] font-medium text-[#6f5f55]"
                    >
                      <Check
                        size={12}
                        className="mt-0.5 shrink-0 text-emerald-600"
                      />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              {/* AI */}
              <div className="rounded-3xl border border-line bg-[#1c1410] p-6 text-white lg:col-span-2 lg:p-8">
                <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                  <div className="max-w-[320px]">
                    <span className="grid h-10 w-10 place-items-center rounded-2xl bg-white/10 text-amber-300">
                      <Sparkles size={18} />
                    </span>
                    <h3 className="mt-4 text-[19px] font-extrabold tracking-[-0.02em]">
                      AI yang menjawab dengan angka
                    </h3>
                    <p className="mt-2 text-[12.5px] leading-relaxed text-white/55">
                      Tanya dengan bahasa sehari-hari. Jawabannya selalu menyebut
                      periode dan sumber data — bukan karangan.
                    </p>
                  </div>

                  <div className="w-full space-y-2 sm:max-w-[300px]">
                    <div className="ml-auto w-fit max-w-[230px] rounded-2xl rounded-br-md bg-brand px-3.5 py-2 text-[10.5px] font-semibold leading-snug">
                      Kenapa laba bulan ini turun?
                    </div>
                    <div className="w-fit max-w-[260px] rounded-2xl rounded-bl-md bg-white/10 px-3.5 py-2.5 text-[10px] leading-relaxed text-white/80">
                      Laba turun 8,4% karena HPP susu naik 12% dan porsi Kopi
                      Susu terjual 46 cangkir lebih banyak.
                      <span className="mt-1.5 block text-[8.5px] font-semibold uppercase tracking-[0.1em] text-amber-300/80">
                        Sumber: penjualan &amp; pembelian · November 2026
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Laporan */}
              <div className="rounded-3xl border border-line bg-white p-6 lg:col-span-3 lg:flex lg:items-center lg:justify-between lg:gap-8 lg:p-8">
                <div className="flex items-start gap-4">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-sky-50 text-sky-600">
                    <BarChart3 size={18} />
                  </span>
                  <div>
                    <h3 className="text-[17px] font-extrabold tracking-[-0.02em]">
                      Laporan siap dipakai
                    </h3>
                    <p className="mt-1.5 max-w-[560px] text-[12.5px] leading-relaxed text-muted">
                      Laba rugi, BEP, menu paling untung, dan jam paling ramai —
                      semua dari transaksi yang sama. Cetak PDF atau ekspor CSV
                      untuk arsip.
                    </p>
                  </div>
                </div>
                <p className="mt-4 inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand-tint px-3 py-1.5 text-[10px] font-bold text-brand-deep lg:mt-0">
                  <WifiOff size={11} />
                  Tetap jalan tanpa internet
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Menu engineering */}
        <section id="keputusan" className="scroll-mt-24 bg-[#1c1410] text-white">
          <div className="mx-auto grid w-full max-w-[1180px] gap-12 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[0.85fr_1.15fr] lg:items-center">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-amber-300">
                Dari angka ke tindakan
              </p>
              <h2 className="mt-3 text-balance text-[30px] font-extrabold leading-[1.08] tracking-[-0.04em] sm:text-[40px]">
                Bukan cuma grafik.
                <br />
                Keputusan.
              </h2>
              <p className="mt-4 max-w-[400px] text-[13.5px] leading-relaxed text-white/55">
                Setiap menu ditempatkan di matriks margin dan volume. Kamu
                langsung tahu mana yang dinaikkan harganya, dipromosikan, atau
                diganti — tanpa membaca laporan 20 halaman.
              </p>
              <div className="mt-6 flex flex-wrap gap-4 text-[11px] text-white/45">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Margin dari rule engine
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                  Volume dari transaksi asli
                </span>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {quadrants.map((quadrant) => (
                <div
                  key={quadrant.label}
                  className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition hover:border-white/20 hover:bg-white/[0.07]"
                >
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${quadrant.tone}`} />
                    <p className="text-[13px] font-extrabold">
                      {quadrant.label}
                    </p>
                  </div>
                  <p className="mt-1 text-[9.5px] font-semibold uppercase tracking-[0.1em] text-white/40">
                    {quadrant.rule}
                  </p>
                  <p className="mt-2.5 text-[11.5px] leading-relaxed text-white/65">
                    {quadrant.action}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Steps */}
        <section id="cara-kerja" className="scroll-mt-24">
          <div className="mx-auto w-full max-w-[1180px] px-5 py-16 sm:px-8 sm:py-24">
            <div className="max-w-[560px]">
              <SectionLabel>Tiga menit, tiga langkah</SectionLabel>
              <h2 className="mt-3 text-balance text-[30px] font-extrabold leading-[1.1] tracking-[-0.04em] sm:text-[42px]">
                Mulai dari satu resep yang kamu jual hari ini.
              </h2>
            </div>

            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {steps.map((step, index) => (
                <div
                  key={step.title}
                  className="relative rounded-3xl border border-line bg-white p-6"
                >
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-deep text-[12px] font-extrabold text-white">
                      {index + 1}
                    </span>
                    <div className="h-px flex-1 bg-line" />
                  </div>
                  <h3 className="mt-4 text-[15px] font-extrabold tracking-[-0.01em]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
                    {step.body}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-4 rounded-3xl border border-brand/20 bg-brand-tint px-6 py-5">
              <p className="flex-1 text-[12.5px] font-semibold leading-relaxed text-[#6f4a33]">
                Rata-rata pengguna baru sampai HPP pertama dalam{" "}
                <b className="text-brand-deep">3 menit</b> — tanpa menyalin data
                ke spreadsheet.
              </p>
              <DemoButton variant="light" className="!h-11 shrink-0">
                Coba sekarang
              </DemoButton>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section
          id="faq"
          className="scroll-mt-24 border-t border-line bg-white/70"
        >
          <div className="mx-auto grid w-full max-w-[1180px] gap-10 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <SectionLabel>FAQ</SectionLabel>
              <h2 className="mt-3 text-balance text-[28px] font-extrabold leading-[1.12] tracking-[-0.04em] sm:text-[36px]">
                Pertanyaan yang paling sering muncul.
              </h2>
              <p className="mt-4 max-w-[320px] text-[12.5px] leading-relaxed text-muted">
                Kalau masih ada yang mengganjal, akun demo sudah berisi data
                lengkap untuk kamu bongkar sendiri.
              </p>
            </div>

            <div className="space-y-3">
              {faqs.map((faq) => (
                <details
                  key={faq.q}
                  className="group rounded-2xl border border-line bg-white px-5 py-4 transition open:border-brand/30 open:shadow-[0_18px_40px_-34px_rgba(28,20,16,0.5)]"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[13px] font-bold text-ink [&::-webkit-details-marker]:hidden">
                    {faq.q}
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-line text-brand transition group-open:rotate-45 group-open:border-brand/30 group-open:bg-brand-tint">
                      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
                        <path
                          d="M5 1v8M1 5h8"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                        />
                      </svg>
                    </span>
                  </summary>
                  <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
                    {faq.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto w-full max-w-[1180px] px-5 pb-16 sm:px-8 sm:pb-24">
          <div className="relative overflow-hidden rounded-[32px] bg-[linear-gradient(140deg,#9a3412_0%,#7c2d12_55%,#ea580c_100%)] px-6 py-12 text-white sm:px-12 sm:py-16">
            <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 left-10 h-56 w-56 rounded-full bg-amber-300/10 blur-3xl" />

            <div className="relative flex flex-col items-start gap-8 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-[520px]">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-amber-200/80">
                  Siap coba
                </p>
                <h2 className="mt-3 text-balance text-[30px] font-extrabold leading-[1.08] tracking-[-0.04em] sm:text-[40px]">
                  Mulai dari satu resep.
                  <br />
                  Lihat untungnya hari ini.
                </h2>
                <p className="mt-4 text-[13px] leading-relaxed text-white/60">
                  Akun demo berisi 24 menu, 18 bahan, dan satu bulan transaksi
                  Kedai Kopi Senja. Tidak perlu mengisi apa pun.
                </p>
              </div>

              <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                <DemoButton variant="light">Coba demo gratis</DemoButton>
                <Link
                  href="/register"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-white/25 px-6 text-[13px] font-bold text-white transition hover:bg-white/10"
                >
                  Buat akun sendiri
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-white/60">
        <div className="mx-auto w-full max-w-[1180px] px-5 py-10 sm:px-8">
          <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-[300px]">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-deep text-white">
                  <ChefHat size={16} />
                </span>
                <span className="text-[15px] font-extrabold">Racik</span>
              </div>
              <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
                Workspace resep, HPP, dan laba untuk UMKM makanan Indonesia.
                Dibuat agar angka bisa dipakai, bukan cuma dicatat.
              </p>
            </div>

            <div className="flex gap-12 text-[11.5px]">
              <div className="space-y-2.5">
                <p className="text-[9.5px] font-extrabold uppercase tracking-[0.14em] text-[#a3938a]">
                  Produk
                </p>
                <a
                  href="#fitur"
                  className="block font-semibold text-ink/70 transition hover:text-brand-deep"
                >
                  Fitur
                </a>
                <a
                  href="#cara-kerja"
                  className="block font-semibold text-ink/70 transition hover:text-brand-deep"
                >
                  Cara kerja
                </a>
                <a
                  href="#faq"
                  className="block font-semibold text-ink/70 transition hover:text-brand-deep"
                >
                  FAQ
                </a>
              </div>
              <div className="space-y-2.5">
                <p className="text-[9.5px] font-extrabold uppercase tracking-[0.14em] text-[#a3938a]">
                  Akun
                </p>
                <Link
                  href="/login"
                  className="block font-semibold text-ink/70 transition hover:text-brand-deep"
                >
                  Masuk
                </Link>
                <Link
                  href="/register"
                  className="block font-semibold text-ink/70 transition hover:text-brand-deep"
                >
                  Daftar
                </Link>
                <Link
                  href="/dashboard"
                  className="block font-semibold text-ink/70 transition hover:text-brand-deep"
                >
                  Dashboard demo
                </Link>
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-2 border-t border-line pt-5 text-[10px] text-muted sm:flex-row sm:items-center sm:justify-between">
            <p>© 2026 Racik. Demo MVP · Techcomfest 2027.</p>
            <p>Data demo Kedai Kopi Senja · November 2026.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
