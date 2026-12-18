import type { Metadata } from "next";
import { DemoNumber, LandingMain, LandingNav } from "./landing-motion";
import "./landing-page.css";
import localFont from "next/font/local";
import Link from "next/link";
import {
  ArrowUpRight, BookOpen, Bot, ChartNoAxesCombined, ChefHat, CircleHelp, Columns2,
  Coffee, CookingPot, Layers, MousePointer2, Package, ReceiptText,
  Sparkle, Users, Wallet, type LucideIcon,
  ChevronDown,
  TrendingUp,
} from "lucide-react";
import { demoLoginAction } from "@/app/actions/auth";
import { RacikLogo } from "@/components/racik-logo";
import { daysLeft } from "@/lib/calc";
import { DEMO_ANCHOR_DATE } from "@/lib/data";
import {
  buildDemoSnapshot,
  forecastCashflow,
  generateFinancialStatements,
} from "@/lib/engines";
import {
  addJakartaDays,
  jakartaDateKey,
  rupiah,
} from "@/lib/utils";

export const metadata: Metadata = {
  title: "Raciku | Catatan Kasir, Stok Bahan, dan Keuangan untuk Usaha Kuliner",
  description:
    "Hitung modal resep otomatis, jaga kasir dan stok tetap jalan, susun laporan keuangan harian, dan pantau perkiraan arus kas.",
};

const urbanist = localFont({
  src: "./fonts/Urbanist-latin.woff2",
  weight: "400 700",
  variable: "--landing-display",
});
const inter = localFont({ src: "./fonts/Inter-latin.woff2", weight: "400 700" });

const features = [
  {
    icon: BookOpen,
    title: "Modal per porsi",
    body: "Masukkan takaran resep. Raciku menghitung modal setiap porsi dari harga beli bahan.",
  },
  {
    icon: ReceiptText,
    title: "Kasir",
    body: "Tetap layani pesanan saat stok di catatan habis. Raciku menandai selisihnya untuk diperiksa nanti.",
  },
  {
    icon: Package,
    title: "Stok bahan",
    body: "Setiap penjualan mengurangi stok sesuai resep. Lihat bahan yang perlu dibeli lagi.",
  },
  {
    icon: ChartNoAxesCombined,
    title: "Laporan keuangan",
    body: "Catatan harian langsung masuk ke laporan laba rugi, arus kas, dan neraca.",
  },
  {
    icon: Users,
    title: "Akses staf",
    body: "Buat akun untuk setiap kasir dan pilih halaman serta tindakan yang boleh mereka akses.",
  },
  {
    icon: Wallet,
    title: "Perkiraan kas",
    body: "Cek perkiraan saldo 7 sampai 30 hari ke depan dan tanyakan batas belanja ke konsultan Raciku.",
  },
  {
    icon: Bot,
    title: "Asisten AI",
    body: "Tanyakan menu paling untung, batas belanja, atau penyebab stok minus langsung dari catatan tokomu.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Ceritakan jenis usahamu",
    body: "Tulis jenis kuliner, kota, dan cara jualanmu. Raciku menyimpannya sebagai panduan resep, tanpa mengisi stok atau angka contoh.",
  },
  {
    step: "02",
    title: "Susun resep & catat transaksi",
    body: "Gunakan saran bahan dengan stok awal 0, lalu catat belanja dan penjualan harian. Pemakaian bahan dan batas beli ulang dihitung dari data nyata.",
  },
  {
    step: "03",
    title: "Pantau untung & arus kas",
    body: "Cek menu yang paling menguntungkan, pantau peringatan kas, dan atur hak akses staf dari satu tempat.",
  },
];

const FAQS = [
  {
    q: "Apakah saya harus paham akuntansi debit-kredit?",
    a: "Tidak. Kamu cukup mencatat aktivitas harian seperti kasir, belanja bahan, biaya rutin, hitung stok, dan tarik atau setor dana. Pembukuan berjalan otomatis di balik layar.",
  },
  {
    q: "Bagaimana jika stok di catatan habis saat jam ramai?",
    a: "Transaksi kasir tetap berjalan memakai harga bahan terakhir, lalu bahan tersebut ditandai agar disesuaikan saat nota belanja atau hitung stok masuk.",
  },
  {
    q: "Apakah admin dan kasir memakai akun yang berbeda?",
    a: "Ya. Pemilik dapat membuat akun masuk terpisah untuk setiap kasir dan menentukan halaman serta tindakan apa saja yang boleh diakses.",
  },
  {
    q: "Bisa dipakai saat koneksi internet sedang tidak stabil?",
    a: "Bisa. Catatan harian tetap tersimpan di perangkat saat internet putus, dan konsultan tetap bisa menghitung angka toko secara lokal.",
  },
  {
    q: "Apakah laporan bisa diekspor?",
    a: "Ya. Masuk ke halaman Keuangan dan pilih Unduh Laporan Excel (.xlsx). Ekspor membutuhkan koneksi internet.",
  },
  {
    q: "Bagaimana saya bisa menjaga data usaha?",
    a: "Buat akun terpisah untuk staf dan batasi akses sesuai tugasnya. Pemilik dapat mengatur halaman dan tindakan yang diizinkan untuk setiap akun.",
  },
  {
    q: "Bagaimana Raciku menghitung HPP saat harga bahan naik?",
    a: "Harga beli baru masuk ke perhitungan biaya rata-rata bahan. Raciku menggunakan biaya itu bersama takaran resep, susut, dan jumlah porsi untuk menghitung HPP.",
  },
  {
    q: "Apakah bisa mencatat belanja bahan yang notanya terlambat?",
    a: "Bisa. Catat belanja saat nota diterima, lalu cocokkan bahan yang ditandai dengan stok fisik agar selisihnya jelas.",
  },
  {
    q: "Bagaimana dengan biaya operasional dan prive pemilik?",
    a: "Catat pengeluaran rutin sebagai biaya usaha. Gunakan tarik dana untuk keperluan pribadi agar prive tidak ikut mengurangi laba usaha.",
  },
  {
    q: "Apakah ada batas jumlah menu, bahan, atau transaksi?",
    a: "Tidak ada kuota bulanan untuk pencatatan harian. Kapasitas penyimpanan perangkat dapat memengaruhi jumlah data yang tersedia saat offline.",
  },
];

const examples = [
  {
    q: "Menu mana yang paling menguntungkan bulan ini?",
    a: "Raciku membandingkan HPP per porsi dengan harga jual dan jumlah terjual untuk melihat menu yang menyumbang laba terbesar.",
  },
  {
    q: "Kalau saya belanja bahan Rp1,5 juta minggu ini, kas masih aman?",
    a: "Bandingkan rencana belanja dengan batas aman belanja bahan dan perkiraan saldo kas 7 sampai 30 hari ke depan.",
  },
  {
    q: "Kenapa stok susu terlihat minus kemarin?",
    a: "Asisten menelusuri perubahan stok dan catatan yang perlu diperiksa, lalu menyarankan pengecekan stok fisik atau nota belanja.",
  },
];

const comparisonLabels = ["Aspek", "Tanpa Raciku", "Dengan Raciku"];
const comparison = [
  ["HPP & margin", "Harga bahan berubah, modal di kertas resep masih sama.", "Modal dihitung dari takaran resep, hasil produksi, susut, dan harga rata-rata bahan."],
  ["Stok bahan", "Bahan baru ketahuan habis saat pesanan masuk.", "Perkiraan sisa hari dan batas beli ulang membantu merencanakan belanja."],
  ["Kasir harian", "Omzet dan pemakaian bahan dicatat terpisah.", "Setiap penjualan mengurangi stok sesuai resep dan membentuk jurnal."],
  ["Laporan keuangan", "Angka perlu disalin ke spreadsheet setiap akhir bulan.", "Laba rugi, arus kas, dan neraca tersusun dari transaksi harian."],
  ["Staf & akses", "Semua staf memakai catatan dan akses yang sama.", "Setiap staf punya akun dengan izin per halaman dan tindakan."],
  ["Arus kas", "Belanja dan penarikan dana mengandalkan perkiraan.", "Proyeksi 7, 14, atau 30 hari menunjukkan batas belanja dan risiko kas menipis."],
];

function Brand() {
  return (
    <Link href="#beranda" className="wordmark" aria-label="Raciku">
      <RacikLogo tone="brand" size={34} priority />
      Raciku
    </Link>
  );
}

function Register() {
  return <Link className="primary" href="/register">Daftar Sekarang</Link>;
}

function DemoButton() {
  return (
    <form action={demoLoginAction}>
      <button type="submit">
        Coba Demo
        <MousePointer2 aria-hidden="true" size={22} />
      </button>
    </form>
  );
}

function Heading({ icon: Icon, title, children }: {
  icon: LucideIcon;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="section-heading">
      <h2 data-reveal><span><Icon size={22} /></span>{title}</h2>
      <p data-reveal>{children}</p>
    </div>
  );
}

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
  const salesBars = last12Days.map((v) =>
    Math.max(18, Math.round((v / maxBar) * 100)),
  );

  const susuIng = demoSnap.ingredients.find((i) => i.id === "i-susu");
  const susuDays = susuIng ? daysLeft(susuIng) : 2;

  const stats = [
    { label: "Laba bersih", value: inc.netProfit },
    { label: "Omzet bersih", value: inc.revenueNet },
    { label: "Biaya bahan", value: inc.foodCostPct, percent: true },
  ];

  return (
    <div className={`raciku-landing ${urbanist.variable} ${inter.className}`}>
      <LandingNav brand={<Brand />} action={<Register />} />
      <LandingMain>
        <section id="beranda" className="intro">
          <div className="audience">
            <span aria-hidden="true"><Coffee /><CookingPot /></span>
            Raciku <span>Untuk usaha kuliner</span> <ChefHat size={18} />
          </div>
          <h1>Kelola kasir, stok, dan laba usaha kuliner.</h1>
          <p>Catat penjualan, hitung modal tiap porsi, dan pantau stok bahan dari satu tempat bersama Raciku.</p>
          <div className="actions">
            <Register />
            <DemoButton />
          </div>
        </section>

        <section aria-label="Data contoh 30 hari" className="stats">
          <dl className="frame">
            {stats.map(({ label, value, percent }) => (
              <div key={label}>
                <dt>{label} · contoh 30 hari</dt>
                <dd><DemoNumber value={value} percent={percent} /></dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="produk" className="frame columns">
          <div className="overview">
            <Heading icon={Sparkle} title="Fitur utama">
              Dari bahan yang dibeli sampai laba yang tersisa, semua terhubung lewat resep dan transaksi kasir.
            </Heading>
            <div className="callout" data-reveal>
              <p>Lihat bagaimana satu pesanan memengaruhi stok dan laporan tokomu.</p>
              <a href="#alur">Lihat alur kerja <ArrowUpRight size={16} /></a>
            </div>
          </div>
          <div className="stack">
            {features.map(({ title, icon: Icon, body }) => (
              <article key={title} data-reveal>
                <span><Icon size={21} /></span>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="konsultan" className="frame columns">
          <div className="overview">
            <Heading icon={Bot} title="Konsultan AI">
              Tanya dengan bahasa sehari-hari. Raciku menjawab berdasarkan catatan tokomu.
            </Heading>
            <ul className="ai-notes" data-reveal>
              <li>Angka usaha dihitung dari transaksi toko.</li>
              <li>Referensi harga pasar diberi label terpisah.</li>
              <li>Kasir hanya bisa mengakses topik operasional.</li>
              <li>Saat offline, data yang tersimpan di perangkat tetap bisa diperiksa.</li>
            </ul>
          </div>
          <dl className="stack examples">
            {examples.map(({ q, a }, index) => (
              <div key={q} data-reveal={index}>
                <dt>“{q}”</dt>
                <dd>{a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="alur" className="frame panel">
          <Heading icon={Layers} title="Alur kerja">
            Mulai dengan resep dan transaksi dari tokomu sendiri.
          </Heading>
          <div className="columns">
            <ol className="stack">
              {WORKFLOW_STEPS.map(({ step, title, body }, index) => (
                <li key={step} data-reveal={index}>
                  <h3>{step} · {title}</h3>
                  <p>{body}</p>
                </li>
              ))}
            </ol>
            <div data-reveal>
              <div className="flex items-center justify-between border-b border-line pb-3.5">
                <div>
                  <p className="text-[13px] font-bold text-ink">
                    {demoSnap.settings.name}
                  </p>
                  <p className="text-[12px] text-muted">
                    {demoSnap.settings.city} · Data contoh 30 hari
                  </p>
                </div>
                <span className="tabular rounded-full bg-emerald-50 px-2.5 py-1 text-[12px] font-bold text-emerald-700 inline-flex items-center gap-1">
                  <TrendingUp size={12} />
                  Margin {inc.marginPct.toFixed(1).replace(".", ",")}%
                </span>
              </div>

              <div className="mt-5">
                <div className="flex items-center justify-between text-[12px] text-muted">
                  <span>Tren penjualan 12 hari terakhir</span>
                  <span className="tabular font-semibold text-ink">
                    {demoSnap.sales.length} transaksi · {activeMenus.length} menu
                  </span>
                </div>
                <div
                  className="mt-2.5 flex h-[92px] items-end gap-1.5"
                  aria-hidden="true"
                >
                  {salesBars.map((height, idx) => (
                    <div
                      key={idx}
                      style={{ height: `${height}%` }}
                      className={`flex-1 rounded-t-md ${
                        idx === salesBars.length - 1
                          ? "bg-brand"
                          : "bg-brand-soft"
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="mt-4 grid gap-2 border-t border-line pt-3.5 text-[12px] xl:grid-cols-2">
                <div className="flex items-center justify-between rounded-xl bg-brand-tint px-3 py-2">
                  <span className="text-muted">Susu UHT</span>
                  <span className="tabular font-bold text-brand-deep">
                    Cukup {susuDays ?? 2} hari
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-shell px-3 py-2">
                  <span className="text-muted">Batas aman belanja</span>
                  <span className="tabular font-bold text-ink">
                    {rupiah(forecast14.safeRestockBudget)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="perbandingan" className="frame panel">
          <Heading icon={Columns2} title="Sebelum & sesudah">
            Catat penjualan sekali. Stok bahan dan laporan keuangan ikut berubah tanpa perlu menyalin angka ke tempat lain.
          </Heading>
          <div className="comparison">
            <table data-reveal aria-label="Perbandingan sebelum dan sesudah memakai Raciku">
              <thead>
                <tr>
                  {comparisonLabels.map(label => <th key={label} scope="col">{label}</th>)}
                </tr>
              </thead>
              <tbody>
                {comparison.map(([aspect, before, after]) => (
                  <tr key={aspect}>
                    <th scope="row">{aspect}</th>
                    <td data-label={comparisonLabels[1]}>{before}</td>
                    <td data-label={comparisonLabels[2]}>{after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="faq" className="frame panel">
          <Heading icon={CircleHelp} title="Tanya jawab">
            Pertanyaan yang sering diajukan pemilik usaha tentang kasir, stok, dan pembukuan di Raciku.
          </Heading>
          <div className="columns">
            <div className="stack">
              {FAQS.map(({ q, a }, index) => (
                <details key={q} name="raciku-faq" open={index === 0} data-reveal>
                  <summary>{q}<ChevronDown size={18} /></summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
            <div>
              <div className="callout" data-reveal>
                <p>Siap mencatat penjualan pertama di Raciku?</p>
                <Register />
              </div>
            </div>
          </div>
        </section>
      </LandingMain>
      <footer className="frame landing-footer">
        <div className="footer-cta">
          <div>
            <p className="footer-eyebrow">Raciku</p>
            <h2>Siap merapikan catatan usahamu?</h2>
            <p className="footer-cta-text">
              Mulai dari resep, kasir, stok bahan, sampai laporan keuangan
              dalam satu tempat yang saling terhubung.
            </p>
          </div>
          <div className="footer-cta-actions">
            <Register />
            <a href="#produk" className="footer-ghost">Pelajari fitur</a>
          </div>
        </div>

        <div className="footer-grid">
          <div className="footer-brand">
            <Brand />
            <p className="footer-desc">
              Platform manajemen usaha kuliner untuk UMKM: resep, HPP, kasir
              POS, stok, laporan SAK EMKM, dan prediksi arus kas.
            </p>
            <p className="footer-note">
              Local-first · PWA · Role-based access
            </p>
          </div>

          <div>
            <p className="footer-title">Produk</p>
            <nav className="footer-col" aria-label="Tautan produk">
              <a href="#produk">Fitur utama</a>
              <a href="#konsultan">Konsultan AI</a>
              <a href="#alur">Alur kerja</a>
              <a href="#faq">Tanya jawab</a>
            </nav>
          </div>

          <div>
            <p className="footer-title">Legal</p>
            <nav className="footer-col" aria-label="Tautan legal">
              <Link href="/syarat-ketentuan">Syarat &amp; Ketentuan</Link>
              <Link href="/kebijakan-privasi">Kebijakan Privasi</Link>
            </nav>
          </div>

          <div>
            <p className="footer-title">Akun</p>
            <nav className="footer-col" aria-label="Tautan akun">
              <Link href="/login">Masuk</Link>
              <Link href="/register">Daftar Sekarang</Link>
              <Link href="/lupa-sandi">Lupa kata sandi</Link>
            </nav>
          </div>
        </div>

        <div className="footer-bottom">
          <p>© 2026 Raciku. Seluruh hak cipta dilindungi.</p>
          <p>Dibangun untuk UMKM kuliner Indonesia.</p>
        </div>
      </footer>
    </div>
  );
}
