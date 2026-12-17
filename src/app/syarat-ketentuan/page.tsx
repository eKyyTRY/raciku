import type { Metadata } from "next";
import { LegalShell, type LegalSection } from "@/components/legal-shell";

export const metadata: Metadata = {
  title: "Syarat & Ketentuan",
  description:
    "Syarat dan ketentuan penggunaan layanan Raciku untuk pengelolaan usaha kuliner UMKM.",
};

const SECTIONS: LegalSection[] = [
  {
    id: "penerimaan",
    title: "Penerimaan Ketentuan",
    paragraphs: [
      "Dengan mendaftar, mengakses, atau menggunakan Raciku, Anda menyatakan telah membaca, memahami, dan menyetujui Syarat & Ketentuan ini. Jika Anda tidak menyetujui sebagian atau seluruh ketentuan, mohon untuk tidak menggunakan layanan.",
      "Ketentuan ini berlaku bagi pemilik usaha, admin, dan staf kasir yang diberi akses ke workspace usaha Anda.",
    ],
  },
  {
    id: "akun",
    title: "Akun dan Kelayakan Penggunaan",
    paragraphs: [
      "Anda wajib memberikan informasi yang benar dan terkini saat mendaftar. Satu workspace usaha dapat digunakan oleh beberapa akun dengan peran berbeda, yaitu Admin/Pemilik dan Kasir.",
    ],
    bullets: [
      "Pemilik usaha bertanggung jawab atas akun yang dibuat serta izin yang diberikan kepada staf.",
      "Anda bertanggung jawab menjaga kerahasiaan kata sandi dan seluruh aktivitas yang terjadi melalui akun Anda.",
      "Segera laporkan kepada kami apabila Anda mengetahui atau menduga adanya akses tidak sah ke akun Anda.",
      "Akun demo hanya disediakan untuk mencoba fitur dan tidak ditujukan untuk menyimpan data usaha sebenarnya.",
    ],
  },
  {
    id: "penggunaan",
    title: "Penggunaan Layanan yang Diperbolehkan",
    paragraphs: [
      "Raciku adalah alat bantu operasional dan pembukuan usaha kuliner. Anda setuju untuk menggunakan layanan hanya untuk tujuan yang sah dan sesuai dengan ketentuan yang berlaku.",
    ],
    bullets: [
      "Tidak menggunakan layanan untuk aktivitas yang melanggar hukum, menyesatkan, atau merugikan pihak lain.",
      "Tidak mencoba mengakses data workspace milik usaha lain, melakukan peretasan, atau mengganggu keamanan sistem.",
      "Tidak menyalahgunakan fitur ekspor, cetak, atau integrasi untuk menyebarkan konten berbahaya.",
      "Menjaga kerahasiaan data pelanggan yang Anda masukkan ke catatan usaha.",
    ],
  },
  {
    id: "data-anda",
    title: "Kepemilikan Data Usaha",
    paragraphs: [
      "Seluruh data menu, resep, bahan baku, stok, transaksi, laporan keuangan, dan pengaturan yang Anda masukkan tetap menjadi milik Anda. Raciku tidak mengklaim kepemilikan atas data tersebut.",
      "Anda memberikan izin kepada Raciku untuk memproses data tersebut semata-mata untuk menjalankan fitur aplikasi, seperti perhitungan HPP, pencatatan stok, penyusunan laporan SAK EMKM, sinkronisasi lintas perangkat, dan fitur AI Konsultan.",
    ],
  },
  {
    id: "perhitungan",
    title: "Perhitungan, Laporan, dan Fitur AI",
    paragraphs: [
      "Perhitungan HPP, harga jual, proyeksi arus kas, laporan keuangan, dan rekomendasi AI disediakan sebagai alat bantu keputusan usaha. Meskipun kami berupaya menjaga akurasi, hasil perhitungan tetap bergantung pada kelengkapan dan kebenaran data yang Anda masukkan.",
    ],
    bullets: [
      "Keputusan akhir mengenai harga, pembelian, penggajian, pajak, dan kebijakan usaha tetap berada di tangan pemilik usaha.",
      "Laporan keuangan Raciku bukan merupakan laporan audit resmi dan tidak menggantikan konsultasi dengan akuntan, konsultan pajak, atau penasihat hukum profesional.",
      "Fitur AI Konsultan dapat memanfaatkan penyedia model pihak ketiga. Anda tetap harus memeriksa kembali jawaban sebelum mengambil keputusan penting.",
    ],
  },
  {
    id: "keamanan",
    title: "Keamanan dan Peran Pengguna",
    paragraphs: [
      "Kami menerapkan langkah keamanan teknis, termasuk penyimpanan kata sandi dalam bentuk hash, sesi login bertanda tangan, pembatasan percobaan masuk, serta pemisahan hak akses antara Admin/Pemilik dan Kasir.",
      "Anda bertanggung jawab untuk memberikan izin kasir secara bijak. Tindakan yang dilakukan oleh staf menggunakan akun yang Anda berikan tetap tercatat atas nama akun tersebut di workspace usaha Anda.",
    ],
  },
  {
    id: "ketersediaan",
    title: "Ketersediaan Layanan",
    paragraphs: [
      "Kami berupaya menjaga layanan tetap tersedia dan berjalan dengan baik. Namun, layanan dapat mengalami gangguan sementara akibat pemeliharaan, pembaruan, gangguan jaringan, atau keadaan di luar kendali kami.",
      "Fitur local-first memungkinkan sebagian operasional tetap berjalan saat koneksi terputus, tetapi sinkronisasi dan fitur tertentu memerlukan koneksi internet. Kami tidak menjamin layanan bebas dari kesalahan sepenuhnya.",
    ],
  },
  {
    id: "pembatasan",
    title: "Pembatasan Tanggung Jawab",
    paragraphs: [
      "Sepanjang diizinkan oleh hukum, Raciku tidak bertanggung jawab atas kerugian tidak langsung, insidental, atau konsekuensial yang timbul dari penggunaan atau ketidakmampuan menggunakan layanan, termasuk kerugian usaha akibat keputusan yang diambil berdasarkan data atau perhitungan aplikasi.",
    ],
  },
  {
    id: "perubahan",
    title: "Perubahan Ketentuan",
    paragraphs: [
      "Kami dapat memperbarui Syarat & Ketentuan ini dari waktu ke waktu untuk menyesuaikan fitur, praktik keamanan, atau ketentuan hukum yang berlaku. Perubahan penting akan diinformasikan melalui aplikasi atau kanal komunikasi resmi.",
      "Dengan tetap menggunakan layanan setelah pembaruan berlaku, Anda dianggap menyetujui ketentuan yang telah diperbarui.",
    ],
  },
  {
    id: "penghentian",
    title: "Penghentian dan Penghapusan Akun",
    paragraphs: [
      "Anda dapat berhenti menggunakan layanan kapan saja dan meminta penghapusan akun serta data usaha Anda. Kami juga dapat menangguhkan atau menonaktifkan akun yang melanggar ketentuan ini atau digunakan untuk aktivitas yang membahayakan layanan dan pengguna lain.",
      "Sebelum menghapus akun, pastikan Anda telah mengunduh cadangan data usaha melalui fitur ekspor atau backup yang tersedia di aplikasi.",
    ],
  },
  {
    id: "hukum",
    title: "Hukum yang Berlaku dan Kontak",
    paragraphs: [
      "Ketentuan ini diatur berdasarkan hukum yang berlaku di Republik Indonesia. Jika terdapat perselisihan, para pihak akan mengupayakan penyelesaian secara musyawarah terlebih dahulu.",
      "Untuk pertanyaan mengenai Syarat & Ketentuan ini, silakan hubungi administrator layanan Raciku melalui kontak resmi yang tersedia di aplikasi.",
    ],
  },
];

export default function TermsPage() {
  return (
    <LegalShell
      kind="terms"
      title="Syarat & Ketentuan"
      description="Aturan penggunaan layanan Raciku bagi pemilik usaha, admin, dan staf kasir yang mengelola operasional usaha kuliner."
      summary="Raciku membantu Anda mencatat operasional usaha. Data usaha tetap milik Anda, keputusan bisnis tetap di tangan Anda, dan Anda bertanggung jawab menjaga keamanan akun."
      updatedAt="18 Desember 2026"
      sections={SECTIONS}
      footerNote={
        <>
          Dengan menggunakan Raciku, Anda dianggap telah membaca dan
          menyetujui Syarat &amp; Ketentuan ini. Lihat juga{" "}
          <a
            href="/kebijakan-privasi"
            className="font-semibold text-brand-deep underline-offset-4 hover:underline"
          >
            Kebijakan Privasi
          </a>{" "}
          kami.
        </>
      }
    />
  );
}
