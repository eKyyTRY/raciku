# Racik — MVP F&B UMKM

Aplikasi manajemen bisnis F&B untuk UMKM: **resep → HPP → harga jual → kasir → stok → laba → insight AI** dalam satu alur. Dibangun mengikuti `PRD-Racik.pdf` dan `Konsep-Racik.pdf` (Techcomfest 2027, Sub-Tema 2).

## Status

MVP demo berjalan penuh dengan data contoh Kedai Kopi Senja (18 menu, 12 bahan, periode November 2026). Autentikasi, data, dan perhitungan berjalan lokal di browser; skema Supabase, RLS, dan seed sudah disiapkan untuk mode produksi.

- **Login demo:** `ayu@racik.id` / `racik123`
- **Data tersimpan** di `localStorage` (`racik-demo-state-v1`), jadi perubahan menu, resep, stok, dan transaksi tetap ada setelah refresh.
- **Reset data demo:** hapus key tersebut di DevTools, atau panggil `resetDemo()` dari `useData()`.

## Menjalankan

```bash
cd racik-app
npm install
npm run dev
```

Buka http://localhost:3000.

```bash
npm run lint
npm run build
npm start
```

Untuk menguji PWA (service worker hanya didaftarkan di production):

```bash
npm run build
npm start
```

## Halaman P0

| Route | Isi |
|---|---|
| `/onboarding` | Onboarding AI 3 langkah: cerita usaha → konfirmasi hasil → HPP pertama |
| `/dashboard` | 5 KPI, distribusi menu, menu terlaris, bahan menipis, tren penjualan, perlu perhatian, insight AI, tabel menu |
| `/menu` | CRUD menu, resep/BOM, tambah bahan dari master, yield & waste, HPP real-time, duplikasi, nonaktifkan |
| `/pricing` | Slider margin 45–70%, tiga skenario, sensitivitas volume, terapkan harga |
| `/kasir` | Grid menu, qty, catatan, channel, metode bayar, diskon, validasi stok, void 5 menit, antrean offline |
| `/stok` | Status stok, hari tersisa, ROP, saran beli, pembelian, opname, ubah harga, riwayat pergerakan |
| `/laporan` | KPI, tren, channel, heatmap jam ramai, menu terlaris, analisis keranjang, profitabilitas menu |
| `/keuangan` | Laba rugi, arus kas, BEP, komposisi biaya, export CSV, cetak PDF |
| `/ai` | AI Assistant berbasis rule engine + guardrail, menjawab 6 pertanyaan baku |
| `/pengaturan` | Profil usaha, preferensi hitung, notifikasi, integrasi, data & privasi |

## Rule engine

Semua angka bisnis dihitung deterministik di `src/lib/calc.ts`:

```
HPP per porsi   = (Σ qty pakai × harga satuan pakai ÷ yield) × (1 + waste)
Harga jual      = HPP ÷ (1 − target margin)
Food cost %     = HPP ÷ harga jual
Margin %        = (harga jual − HPP) ÷ harga jual
Laba kotor      = omzet − HPP
Laba bersih     = laba kotor − biaya operasional
BEP (porsi)     = biaya tetap ÷ (harga jual − HPP)
ROP             = (pemakaian harian × lead time) + safety stock
```

Validasi yang sudah berjalan:

- Harga jual ≤ HPP → blokir simpan di editor resep.
- Yield 0% → tolak.
- Stok tidak cukup → transaksi kasir ditolak dengan nama bahan dan sisa stok.
- Harga bahan naik → HPP semua menu terkait dihitung ulang, status margin diperbarui.
- Opname → selisih dicatat sebagai entri baru (`opname`), riwayat tidak ditimpa.
- Void → stok dikembalikan, dibatasi 5 menit, transaksi tetap tersimpan dengan `voidedAt`.

## AI Assistant

`/ai` memakai aturan + data toko (bukan LLM yang mengarang angka):

- Menjawab 6 pertanyaan baku: menu paling menguntungkan, jam ramai, laba turun, harga menu baru, bahan besok, simulasi susu +10%.
- Setiap jawaban menyebut periode dan sumber data.
- Data kurang → “Data belum cukup” + checklist.
- Pertanyaan di luar domain usaha ditolak.
- Label estimasi untuk saran harga.
- Tool yang direpresentasikan: `get_sales`, `get_menu_margins`, `get_stock_status`, `get_cashflow`, `simulate_price`.

Integrasi LLM nyata dapat ditambahkan di server route dengan tool calling; guardrail dan sumber angka tetap di `calc.ts`.

## PWA & offline

- `src/app/manifest.ts` + ikon 192/512 + `public/sw.js`.
- Service worker mendaftar di production (`src/components/pwa-register.tsx`).
- Halaman utama dan kasir di-precache; navigasi memakai network-first dengan fallback cache.
- Transaksi saat offline masuk `offlineQueue`, banner tampil di seluruh aplikasi, dan antrean disinkronkan saat online.
- Idempotency key mencegah transaksi ganda.

## Supabase

Urutan eksekusi di SQL Editor:

1. `supabase/schema.sql`
2. `supabase/policies.sql`
3. Daftarkan satu user lewat Supabase Auth
4. `supabase/seed.sql`

Isi `.env.example` menjadi `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
LLM_API_KEY=
```

Skema sudah mencakup `businesses`, `business_members`, `ingredients`, `menus`, `recipes`, `sales`, `sale_items`, `stock_movements`, `expenses`, `ai_insights`, `ai_messages`, riwayat harga bahan/menu, view `menu_hpp`, dan `daily_sales`. RLS membatasi setiap baris ke `business_id` milik anggota; `stock_movements` append-only.

## Pemulihan kata sandi

Pemulihan mandiri mengirim tautan sekali pakai melalui Resend. Atur environment variable server-only berikut di deployment:

```bash
RESEND_API_KEY=
RACIK_EMAIL_FROM="Racik <akun@domain-terverifikasi.id>"
RACIK_PUBLIC_URL=https://domain-aplikasi-anda.id
```

Verifikasi domain pengirim di Resend, lalu jalankan ulang `supabase/schema.sql` agar tabel akun mendapat kolom token reset. Token mentah hanya dikirim melalui email; yang tersimpan di account store adalah hash, dengan masa berlaku 30 menit. Di lingkungan lokal tanpa konfigurasi email, tautan pemulihan dinonaktifkan dan form memberi tahu pengguna untuk menghubungi administrator.

## Struktur penting

```
src/app/(app)/          halaman P0 dengan shell sidebar/topbar
src/app/login|register  autentikasi demo berbasis cookie
src/components/         sidebar, topbar, tabel, modal, kartu dashboard
src/lib/calc.ts         rule engine HPP, margin, BEP, ROP, laba
src/lib/store.tsx       state demo + localStorage + antrean offline
src/lib/data.ts         seed data demo
supabase/               schema, RLS, seed
public/sw.js            service worker
```

## Batasan demo

- Autentikasi masih cookie demo, belum Supabase Auth; data belum tersinkron antar perangkat.
- LLM eksternal belum dipanggil; AI memakai rule engine lokal agar angka 100% konsisten.
- Export PDF memakai dialog cetak browser (Simpan sebagai PDF).
- Drizzle ORM belum diaktifkan di runtime; skema SQL siap dimigrasikan.
- QR menu, OCR nota, scan barcode, multi-outlet, dan pembayaran/EDC berada di P1/P2 dan tidak termasuk MVP.
