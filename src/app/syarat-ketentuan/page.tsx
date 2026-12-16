import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";

export const metadata: Metadata = {
  title: "Syarat & Ketentuan",
};

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-[#fdfaf8] px-4 py-10">
      <div className="mx-auto max-w-[720px] rounded-2xl border border-line bg-white p-6 shadow-[0_18px_50px_-30px_rgba(28,20,16,0.3)] sm:p-9">
        <Link
          href="/register"
          className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-brand hover:text-brand-deep"
        >
          <ArrowLeft size={14} />
          Kembali ke Pendaftaran
        </Link>
        <h1 className="mt-4 text-[26px] font-extrabold tracking-[-0.03em] text-brand">
          Syarat &amp; Ketentuan
        </h1>
        <div className="mt-4 space-y-3 text-[13px] leading-relaxed text-[#6b5a50]">
          <p>
            Dengan mendaftar dan menggunakan Raciku, Anda menyetujui untuk
            menggunakan layanan ini hanya untuk mengelola usaha kuliner Anda
            secara sah dan bertanggung jawab.
          </p>
          <p>
            Anda bertanggung jawab menjaga kerahasiaan kata sandi akun serta
            seluruh aktivitas yang dilakukan melalui akun tersebut.
          </p>
          <p>
            Data menu, resep, stok, transaksi, dan laporan yang Anda masukkan
            tetap menjadi milik Anda. Raciku hanya memprosesnya untuk
            menjalankan fitur aplikasi.
          </p>
          <p>
            Perhitungan HPP, harga jual, dan proyeksi bersifat alat bantu
            keputusan usaha. Keputusan akhir tetap berada di tangan pemilik
            usaha.
          </p>
          <p>
            Kami dapat memperbarui ketentuan ini sewaktu-waktu. Perubahan
            penting akan diinformasikan melalui aplikasi.
          </p>
        </div>
      </div>
    </main>
  );
}
