import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";

export const metadata: Metadata = {
  title: "Kebijakan Privasi",
};

export default function PrivacyPage() {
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
          Kebijakan Privasi
        </h1>
        <div className="mt-4 space-y-3 text-[13px] leading-relaxed text-[#6b5a50]">
          <p>
            Raciku mengumpulkan data yang Anda berikan saat mendaftar, seperti
            nama, nama usaha, dan alamat email, untuk keperluan autentikasi
            dan pengelolaan akun.
          </p>
          <p>
            Data usaha yang Anda masukkan (menu, resep, stok, transaksi, dan
            laporan keuangan) digunakan hanya untuk menampilkan fitur aplikasi
            kepada Anda dan anggota usaha yang Anda izinkan.
          </p>
          <p>
            Kata sandi disimpan dalam bentuk hash dan tidak dapat dibaca oleh
            kami. Tautan reset kata sandi bersifat sekali pakai dan berlaku
            terbatas.
          </p>
          <p>
            Kami tidak menjual data pribadi Anda kepada pihak ketiga. Data
            hanya dibagikan apabila diwajibkan oleh hukum atau diperlukan untuk
            menjalankan layanan teknis aplikasi.
          </p>
          <p>
            Anda dapat meminta penghapusan akun dan data usaha Anda dengan
            menghubungi administrator layanan.
          </p>
        </div>
      </div>
    </main>
  );
}
