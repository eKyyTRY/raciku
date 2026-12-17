import type { Metadata } from "next";
import { LegalShell, type LegalSection } from "@/components/legal-shell";

export const metadata: Metadata = {
  title: "Kebijakan Privasi",
  description:
    "Kebijakan privasi Raciku: data yang dikumpulkan, cara penggunaan, keamanan, dan hak pengguna.",
};

const SECTIONS: LegalSection[] = [
  {
    id: "pendahuluan",
    title: "Pendahuluan dan Ruang Lingkup",
    paragraphs: [
      "Kebijakan Privasi ini menjelaskan bagaimana Raciku mengumpulkan, menggunakan, menyimpan, dan melindungi informasi Anda saat menggunakan aplikasi manajemen usaha kuliner kami.",
      "Kebijakan ini berlaku untuk seluruh halaman aplikasi Raciku, termasuk situs pendaftaran, workspace usaha, dan fitur AI Konsultan.",
    ],
  },
  {
    id: "data-dikumpulkan",
    title: "Data yang Kami Kumpulkan",
    paragraphs: [
      "Kami hanya mengumpulkan data yang diperlukan untuk menyediakan layanan. Data tersebut meliputi:",
    ],
    bullets: [
      "Data akun: nama, nama usaha, alamat email, peran pengguna, dan kata sandi yang disimpan dalam bentuk hash.",
      "Data operasional usaha: menu, resep, bahan baku, stok, transaksi penjualan, pembelian, biaya, laporan keuangan, dan pengaturan usaha yang Anda masukkan.",
      "Data teknis: alamat IP, informasi perangkat, log akses, dan cookie sesi yang diperlukan untuk keamanan serta pembatasan percobaan masuk.",
      "Data komunikasi: pesan atau permintaan bantuan yang Anda kirimkan kepada kami.",
    ],
  },
  {
    id: "tujuan",
    title: "Tujuan Penggunaan Data",
    paragraphs: [
      "Data Anda digunakan untuk menjalankan dan meningkatkan layanan Raciku, antara lain:",
    ],
    bullets: [
      "Mengautentikasi akun dan menjaga sesi login tetap aman.",
      "Menghitung HPP, stok, laporan SAK EMKM, prediksi arus kas, dan fitur operasional lainnya.",
      "Menyinkronkan data workspace lintas perangkat dan antar anggota usaha yang Anda izinkan.",
      "Menjalankan fitur AI Konsultan apabila Anda menggunakannya.",
      "Mengirim email verifikasi, notifikasi keamanan, atau tautan reset kata sandi.",
      "Mencegah penyalahgunaan, penipuan, dan serangan terhadap layanan.",
    ],
  },
  {
    id: "penyimpanan",
    title: "Penyimpanan dan Lokasi Data",
    paragraphs: [
      "Data usaha dapat disimpan secara lokal di perangkat Anda (local-first) dan/atau disinkronkan ke penyimpanan server yang kami gunakan, termasuk layanan basis data terkelola seperti Supabase.",
      "Kami menyimpan data selama akun Anda aktif atau selama diperlukan untuk menjalankan layanan dan memenuhi kewajiban hukum. Anda dapat meminta penghapusan data kapan saja.",
    ],
  },
  {
    id: "keamanan",
    title: "Keamanan Data",
    paragraphs: [
      "Kami menerapkan langkah teknis dan organisasi yang wajar untuk melindungi data Anda, termasuk:",
    ],
    bullets: [
      "Kata sandi disimpan menggunakan algoritma hash Argon2id dengan salt acak dan tidak dapat dibaca oleh kami.",
      "Sesi login ditandatangani secara kriptografis dan disimpan dalam cookie yang tidak dapat diakses oleh skrip halaman.",
      "Pembatasan percobaan masuk dan permintaan reset kata sandi untuk mengurangi risiko penyalahgunaan.",
      "Pemisahan hak akses Admin/Pemilik dan Kasir serta validasi izin di sisi server.",
      "Tautan reset kata sandi bersifat sekali pakai dan memiliki masa berlaku terbatas.",
    ],
  },
  {
    id: "pihak-ketiga",
    title: "Berbagi Data dengan Pihak Ketiga",
    paragraphs: [
      "Kami tidak menjual data pribadi Anda kepada pihak ketiga. Data hanya dibagikan kepada penyedia layanan teknis yang membantu kami mengoperasikan aplikasi, sebatas yang diperlukan, atau apabila diwajibkan oleh hukum.",
    ],
    bullets: [
      "Penyedia basis data dan sinkronisasi (misalnya Supabase) untuk menyimpan akun dan workspace.",
      "Penyedia layanan email (SMTP) untuk verifikasi akun dan reset kata sandi.",
      "Penyedia verifikasi captcha (hCaptcha) untuk melindungi formulir autentikasi.",
      "Penyedia pembatas laju permintaan (misalnya Upstash Redis) untuk keamanan lintas instance.",
      "Penyedia model AI (misalnya Gemini) hanya ketika Anda menggunakan fitur AI Konsultan.",
    ],
  },
  {
    id: "cookie",
    title: "Cookie dan Penyimpanan Lokal",
    paragraphs: [
      "Raciku menggunakan cookie sesi yang diperlukan untuk menjaga Anda tetap masuk dan melindungi akun. Kami juga menggunakan penyimpanan lokal browser untuk menyimpan data workspace, preferensi tampilan, dan antrean sinkronisasi saat offline.",
      "Anda dapat menghapus cookie dan penyimpanan lokal melalui pengaturan browser, namun hal ini dapat mengeluarkan Anda dari sesi atau menghapus data yang belum tersinkronkan.",
    ],
  },
  {
    id: "ai",
    title: "Fitur AI Konsultan",
    paragraphs: [
      "Saat Anda menggunakan fitur AI Konsultan, pertanyaan dan ringkasan data yang relevan dapat diproses oleh penyedia model AI untuk menghasilkan jawaban. Kami membatasi data yang dikirim sesuai kebutuhan fitur dan menerapkan guardrail agar jawaban mengacu pada data toko Anda.",
      "Jangan memasukkan informasi pribadi yang sensitif atau rahasia dagang yang tidak ingin Anda bagikan ke layanan pihak ketiga ke dalam pertanyaan AI.",
    ],
  },
  {
    id: "hak-anda",
    title: "Hak Anda",
    paragraphs: [
      "Sesuai dengan ketentuan perlindungan data yang berlaku, Anda memiliki hak untuk:",
    ],
    bullets: [
      "Mengakses dan meninjau data akun serta data usaha yang tersimpan.",
      "Memperbaiki data yang tidak akurat melalui pengaturan aplikasi atau dengan menghubungi kami.",
      "Mengekspor data usaha dalam format yang tersedia di aplikasi.",
      "Meminta penghapusan akun dan data usaha Anda.",
      "Menarik persetujuan atau mengajukan keberatan atas pemrosesan data tertentu.",
    ],
  },
  {
    id: "retensi",
    title: "Retensi Data",
    paragraphs: [
      "Kami menyimpan data selama diperlukan untuk tujuan yang dijelaskan dalam kebijakan ini. Jika Anda meminta penghapusan akun, kami akan menghapus atau menganonimkan data pribadi Anda, kecuali data yang wajib disimpan oleh hukum.",
    ],
  },
  {
    id: "perubahan",
    title: "Perubahan Kebijakan Privasi",
    paragraphs: [
      "Kebijakan Privasi ini dapat diperbarui sewaktu-waktu seiring perubahan fitur atau kewajiban hukum. Perubahan penting akan diinformasikan melalui aplikasi atau kanal komunikasi resmi. Tanggal pembaruan terakhir selalu tercantum di halaman ini.",
    ],
  },
  {
    id: "kontak",
    title: "Hubungi Kami",
    paragraphs: [
      "Jika Anda memiliki pertanyaan, permintaan terkait data pribadi, atau keluhan mengenai privasi, silakan hubungi administrator layanan Raciku melalui kontak resmi yang tersedia di aplikasi.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <LegalShell
      kind="privacy"
      title="Kebijakan Privasi"
      description="Transparansi mengenai data yang kami kumpulkan, alasan penggunaannya, cara kami melindunginya, dan hak yang Anda miliki."
      summary="Kami hanya mengumpulkan data yang diperlukan untuk menjalankan Raciku, tidak menjual data Anda, menyimpan kata sandi dalam bentuk hash, dan memberi Anda kendali untuk mengakses, mengekspor, atau menghapus data."
      updatedAt="18 Desember 2026"
      sections={SECTIONS}
      footerNote={
        <>
          Kebijakan ini melengkapi{" "}
          <a
            href="/syarat-ketentuan"
            className="font-semibold text-brand-deep underline-offset-4 hover:underline"
          >
            Syarat &amp; Ketentuan
          </a>{" "}
          Raciku. Dengan menggunakan layanan, Anda menyetujui praktik privasi
          yang dijelaskan di halaman ini.
        </>
      }
    />
  );
}
