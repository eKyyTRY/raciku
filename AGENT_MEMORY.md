# AGENT_MEMORY.md — Konteks, Status & Backlog Aplikasi Racik

> Dokumen memori kerja untuk AI Coding Agent agar langsung memahami tujuan bisnis, arsitektur, batasan teknis, progres saat ini, dan kekurangan yang perlu dikerjakan selanjutnya tanpa menebak-nebak.
>
> **Terakhir diperbarui:** 15 Desember 2026

---

## 1. Tujuan & Identitas Produk (**Racik**)

**Racik** adalah aplikasi manajemen usaha kuliner/F&B berbasis web untuk pelaku UMKM awam dengan empat pilar utama:
1. **POS (Kasir) & Inventory Moving Weighted Average** — Checkout kasir non-blocking (tetap berjalan meski stok sistem minus, lalu masuk antrean verifikasi nota/opname) dengan pemotongan stok berdasarkan resep & yield.
2. **Pembukuan & Laporan Keuangan Standar SAK EMKM** — Double-entry otomatis menghasilkan **Laba Rugi**, **Arus Kas 3 Aktivitas** (Operasi, Investasi, Pendanaan), dan **Neraca Ringkas** (`Aset = Liabilitas + Ekuitas`, paritas 1:1 antara GL `1300` Persediaan dan valuasi stok bahan).
3. **Prediktor Arus Kas (7 / 14 / 30 Hari)** — Memproyeksikan kas masuk/keluar, peringatan *cash crunch*, batas aman belanja restock, dan batas aman Prive.
4. **AI Konsultan Bisnis (Gemini + Tool-Calling + Fallback Deterministik)** — Berperan sebagai **konsultan** (bukan penentu mutlak). Semua angka internal wajib berasal dari engine deterministik toko (tidak boleh mengarang); data harga pasar eksternal boleh dipakai sebagai referensi pembanding yang dilabeli terpisah.

**Dokumen referensi di parent folder:**
- `../Konsep-Racik.pdf` — Konsep produk awal
- `../PRD-Racik.pdf` — Product Requirements Document
- `../kurang.txt` — Catatan backlog terbaru dari pemilik proyek

---

## 2. Stack & Aturan Teknis Penting

- **Framework:** Next.js `16.4.6` (App Router, Turbopack, `cacheComponents: true`) + React `19` + TypeScript + Tailwind CSS `4` + Lucide React.
- **Node Runtime:** Node `v26` (mendukung eksekusi langsung `node --test tests/*.test.ts`).
- **Pantangan / Guardrail Teknis:**
  - **Jangan** tambahkan `export const runtime = "nodejs"` pada route/page (tidak kompatibel dengan `nextConfig.cacheComponents` di Next.js 16).
  - **Jangan** buat ulang file `.env.example` (pernah diminta dihapus oleh user).
  - **Jangan** mengembalikan client-side role toggle (`setRole`). Peran & izin hanya berasal dari sesi cookie bertanda tangan HMAC-SHA256 (`src/lib/security/session-token.ts`).
  - **Jangan** mengisi stok, menu, atau jurnal modal awal fiktif pada onboarding akun baru — deskripsi usaha hanya disimpan sebagai `businessContext` untuk rekomendasi resep.
  - **Jaga tema hangat Racik:** `#FDFAF8` (shell flat tanpa blob gradien), `#FFFFFF` (card), `#1C1410` (ink), `#6B5A50` (muted AA), `#EA580C` (brand), `#9A3412` (brand-deep), `#EFE3DA` (line), `Plus Jakarta Sans`, touch target tombol minimal `44px`, tanpa emoji dekoratif di heading/tombol.
  - **Hindari `<button>` di dalam `<label>`** yang membungkus `<input>` (khususnya toggle lihat sandi) agar klik tombol selalu terpicu di semua browser/mobile; gunakan `<label htmlFor="...">` terpisah.
  - **Restart `npm run start` setelah `npm run build`:** Rebuild menghapus hash chunk `.next/static/chunks/*` lama sehingga server lama akan gagal hidrasi JS di client.

---

## 3. Peta File Utama

| Area | File Kunci |
| --- | --- |
| **Tipe Data** | `src/types/racik.ts` (`StoreSnapshot`, `BusinessContext`, `StaffPermissions`, `Ingredient`, `JournalEntry`, dll.) |
| **Engine Bisnis & Satuan** | `src/lib/engines/inventory.ts` (Moving Weighted Average, yield, rekonsiliasi stok minus, opname, waste, void, `computeObservedDailyUsage`), `src/lib/engines/accounting.ts` (SAK EMKM double-entry), `src/lib/engines/forecast.ts` (prediktor kas 7/14/30 hari), `src/lib/engines/seed-builder.ts`, `src/lib/units.ts` (konversi satuan otomatis F&B) |
| **State & Persistence** | `src/lib/store.tsx` (`DataProvider` per `workspaceKey`, memoized `forecast14`, `dirty`-gated debounced save 250ms + auto-sync `/api/workspace/snapshot`, guard mutasi RBAC), `src/lib/repository.ts` (LocalStorage v3 + migrasi v2 + `supabaseSyncAdapter` server-mediated pull/sync), `src/lib/security/workspace-store.ts` (Supabase PostgREST `racik_workspaces` + fallback file lokal atomik) |
| **Keamanan & RBAC** | `src/lib/security/account-store.ts` (native Node 26 `crypto.argon2Sync("argon2id")` + salt 16-byte CSPRNG + migrasi `scrypt` + sync Supabase `racik_accounts` / fallback `.racik-data/accounts.json`), `src/lib/security/password-policy.ts`, `src/lib/security/rbac.ts`, `src/lib/security/session-token.ts`, `src/lib/security/rate-limit.ts` (Upstash Redis REST distributed + fallback in-memory), `src/lib/security/sanitize.ts`, `src/lib/security/ai-guard.ts`, `src/lib/security/server-env.ts` (guard `SESSION_SECRET >= 32` di produksi) |
| **Server API Routes** | `src/app/api/ai/chat/route.ts`, `src/app/api/workspace/snapshot/route.ts` (sync lintas-perangkat + RBAC Cashier write-scope guard), `src/app/api/health/route.ts` (readiness check non-leaking) |
| **Auth, Staff & Shell UI** | `src/app/actions/auth.ts`, `src/app/actions/users.ts`, `src/lib/session.ts`, `src/components/auth-fold-shell.tsx`, `src/components/password-requirements.tsx`, `src/components/nav-progress.tsx`, `src/app/(app)/loading.tsx` |
| **AI Konsultan** | `src/app/api/ai/chat/route.ts`, `src/lib/ai/tools.ts` (10 tool deterministik + fallback lokal) |
| **Onboarding & Rekomendasi** | `src/lib/onboarding.ts`, `src/components/onboarding-flow.tsx`, `src/components/add-menu-modal.tsx` |
| **Halaman Publik & App** | `/` (`src/app/page.tsx`), `/login`, `/register`, `/onboarding`, serta `src/app/(app)/`: `dashboard`, `menu`, `stok`, `kasir`, `pricing`, `laporan`, `keuangan`, `ai`, `pengaturan`, `akses` |
| **Guard & Error UI** | `src/components/role-guard.tsx`, `src/app/error.tsx`, `src/app/(app)/error.tsx`, `src/app/global-error.tsx`, `src/app/not-found.tsx` |
| **Database Schema (Siap Migrasi)** | `supabase/schema.sql`, `supabase/policies.sql` |
| **Automated Tests** | `tests/engines.test.ts`, `tests/ai.test.ts`, `tests/regressions.test.ts`, `tests/security.test.ts`, `tests/rbac-onboarding.test.ts`, `tests/production-readiness.test.ts`, `tests/e2e-brave.mjs` (`npm run test:e2e`) |

---

## 4. Tahap Pengembangan Saat Ini (Sudah Selesai & Terverifikasi)

Aplikasi berada pada tahap **MVP Lanjut / Hardened Prototype** — seluruh fitur inti POS, Moving Average, SAK EMKM, Prediktor Kas, AI Konsultan, Security Hardening, RBAC Akun Terpisah, dan Onboarding Konteks Murni sudah berjalan dan teruji:

- **Engine Akuntansi & Inventory:** Moving Weighted Average, rekonsiliasi nota belanja telat (akun `5110`), opname fisik, waste (`6500`), void dengan pembalik stok & jurnal, laporan Laba Rugi / Arus Kas / Neraca SAK EMKM, serta forecast kas 7/14/30 hari.
- **AI Konsultan:** Endpoint server-side `POST /api/ai/chat` dengan Gemini tool-calling (jika `GEMINI_API_KEY` diset) + fallback lokal deterministik + `rawResults` mentah tanpa memanggil API eksternal.
- **Security Hardening:** Rate limiting dual-bucket (per-email + per-IP di auth, per-akun di AI agar kebal spoofing `X-Forwarded-For`) + kuota token AI 24 jam, anti-enumerasi akun login (pesan netral + dummy Argon2id timing guard), pencabutan sesi langsung untuk akun terhapus (`ACCOUNT_REVOKED`), isolasi ketat AI Kasir di Gemini maupun `localFallbackAnswer` (strip metrik finansial dari `rawResults`), anti prompt-injection pada `question` maupun `history`, anti-mass assignment & prototype pollution (`sanitize.ts`), secret strictly server-only (`server-env.ts`), security headers + CSP di `next.config.ts`, Service Worker `racik-static-v3` (tidak meng-cache HTML terautentikasi, `/api/*`, atau `_rsc`), RLS financial SELECT `is_owner` di `supabase/policies.sql`, dan halaman error non-leaking.
- **RBAC & Akun Terpisah:**
  - Demo Admin (`ayu@racik.id` / `Racik#2026`) & Demo Kasir (`kasir@racik.id` / `Kasir#2026`) berbagi `workspaceKey` toko yang sama. Kata sandi di-hash dengan **Argon2id + salt 16-byte CSPRNG** (case-sensitive, kebijakan ketat: min. 8 karakter alfanumerik, 1 huruf besar, 1 huruf kecil, 1 angka, 1 karakter spesial).
  - Halaman `/akses` untuk Admin (buat akun staf, atur 7 izin granular, aktif/nonaktif, reset sandi, hapus, pratinjau tampilan user baru) dan Kasir (panduan halaman/aksi yang diizinkan).
  - `RoleGuard`, filter navigasi (`Sidebar`, `MobileNav`, `Topbar`), guard mutasi di `store.tsx`, serta pembatasan ruang lingkup AI Kasir (hanya operasional stok & jam ramai; pertanyaan keuangan diblokir `403`).
- **Auth UI, Kebijakan Sandi Ketat & Homepage Anti-Slop:**
  - **Homepage (`/`):** CTA utama diganti ke **Daftar Sekarang** (`/register`), tipografi dan dekorasi berlebihan dibersihkan, tetap menampilkan pratinjau deterministik Kedai Kopi Senja, 4 pilar utama, 3 langkah alur kerja, dan FAQ native `<details>`.
  - **Login (`/login`) & Register (`/register`):** Menggunakan layout panel split terakota/putih bergaya kertas tertekuk (`AuthFoldShell`) dengan tombol navigasi **"← Kembali ke Beranda"** (`/`), input kotak bersih, checklist live 5 aturan sandi + penghitung `(x/8)` alfanumerik (`PasswordRequirements`), indikator kecocokan konfirmasi sandi, serta toggle lihat/sembunyikan sandi independen (terpisah dari `<label>`).
  - **Onboarding Konteks Murni (`/onboarding`):** Menggunakan tema split terakota/putih yang selaras dengan `/register` namun tanpa kertas tertekuk dan dengan tipografi ringkas. Deskripsi usaha hanya disimpan sebagai `businessContext` (0 menu, 0 stok, 0 jurnal) dan menjadi rekomendasi menu/bahan/takaran di `AddMenuModal`, `/menu`, `/dashboard`, dan `/pengaturan`.
- **Performa Navigasi & Poles UI/UX Laman Utama:**
  - `forecast14` di-memoize sekali di `DataProvider` (menghilangkan 3× kalkulasi ulang di `Topbar`, `AttentionCard`, `InsightCard`); penyimpanan `localStorage` di-gate flag `dirty` + debounce `250ms`.
  - Kalkulasi berat di `dashboard-insights.tsx` dan `overview-cards.tsx` dibungkus `useMemo`; `InsightCard` memakai solid `bg-brand-deep` (tanpa gradien 3 warna/orb blur); `body` bersih `#FDFAF8`; tombol cepat **Buka Kasir** di `/dashboard`.
  - Navigasi antar halaman dipercepat dengan `prefetch` di `Sidebar` & `MobileNav`, progress bar top `NavProgress`, dan skeleton `src/app/(app)/loading.tsx`.
- **Input Stok Konversi Otomatis & `dailyUsage` dari Data Nyata:** Helper konversi satuan otomatis (`src/lib/units.ts`: `kg→g`, `liter→ml`, `tray→butir`, `lusin→pcs`, dll.) terpasang di form tambah bahan `/stok` dan editor resep `/menu`; input manual `Pakai/Hari` dihapus dan diganti perhitungan otomatis `computeObservedDailyUsage` / `syncObservedDailyUsage` dari mutasi `pakai` nyata (dikurangi `void_restore`), dengan tampilan `"Menunggu data"` sebelum ada penjualan.
- **Kesiapan Produksi (Multi-Perangkat & Multi-Instance):**
  - **Strict `SESSION_SECRET` & `/api/health`:** Pada deployment hosted (`VERCEL`, `RAILWAY_ENVIRONMENT`, `RENDER`, `FLY_APP_NAME`, atau `RACIK_REQUIRE_PROD_SECRETS=true`), `getSessionSecret()` menolak start tanpa `SESSION_SECRET >= 32` karakter; `GET /api/health` menampilkan status kesiapan mode penyimpanan/rate-limit/AI tanpa membocorkan secret.
  - **Sinkronisasi Lintas-Perangkat (`/api/workspace/snapshot`) & Adapter Supabase:** `DataProvider` otomatis `pull`/`sync` snapshot non-demo melalui `/api/workspace/snapshot` sehingga Admin & Kasir di perangkat berbeda berbagi state toko secara real-time, dengan guard RBAC server-side (`enforceCashierWriteScope`) agar Kasir tidak bisa menimpa pengaturan/menu/resep/biaya/prive milik Owner. Mendukung Supabase PostgREST (`racik_workspaces` & `racik_accounts` di `supabase/schema.sql` + RLS default-deny di `supabase/policies.sql`) dengan fallback file lokal atomik.
  - **Distributed Rate-Limit & Kuota AI (Upstash Redis REST):** `checkAiRateAndQuotaDistributed`, `chargeAiOutputTokensDistributed`, dan `checkAuthRateLimitDistributed` memakai pipeline Upstash Redis saat `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` diset, dengan fallback aman ke memori lokal jika Redis belum diset/sedang gangguan.
- **Status Verifikasi Terakhir:** `npx tsc --noEmit` (0 error), `npm run lint` (0 error/warning), `node --test tests/*.test.ts` (**58/58 lulus**), `npm run build` (0 error, 0 warning, 21/21 route), dan E2E browser otomatis di Brave via `npm run test:e2e` (**29/29 lulus**, termasuk auto-sync `PUT /api/workspace/snapshot` & `/api/health`, 0 console/page error, 0 overflow desktop & mobile).

---

## 5. Catatan Deployment Produksi & Backlog Opsional

### Aktivasi Environment Produksi (Tinggal Set Env Var + Push SQL)
1. **Jalankan SQL Supabase:** Push `supabase/schema.sql` lalu `supabase/policies.sql` ke project Supabase Anda (mencakup tabel `racik_accounts` & `racik_workspaces` dengan RLS default-deny khusus `service_role`).
2. **Set Environment Variables Server-Only di Hosting (Vercel / VPS / Railway):**
   - `SESSION_SECRET` (wajib ≥ 32 karakter acak, mis. `openssl rand -hex 32`)
   - `SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY` (mengaktifkan mode `supabase` untuk akun & sync lintas-perangkat)
   - `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` (mengaktifkan rate-limit & kuota AI terdistribusi)
   - `GEMINI_API_KEY` (opsional, untuk mengaktifkan Gemini tool-calling di samping fallback deterministik)
   - Verifikasi hasil deployment lewat `GET /api/health` (semua mode beralih ke `supabase` & `upstash-redis`).

### Fitur Operasional Tambahan (Selesai)
- **Struk kasir:** struk bisa dicetak atau disimpan sebagai PDF dari transaksi baru maupun riwayat transaksi, termasuk status void.
- **Ekspor laporan SAK EMKM:** tersedia CSV dan dialog cetak browser (Simpan sebagai PDF) di halaman Keuangan.
- **Audit aktivitas akun:** penjualan, void, pembelian stok, opname, dan waste mencatat email pelaku; tab Aktivitas tersedia di audit Keuangan. Snapshot server mempertahankan log lama dan menetapkan identitas pelaku dari sesi terautentikasi.
- **Kata sandi:** pengguna dapat mengganti sandi dari Pengaturan dengan verifikasi sandi saat ini. Lupa sandi mengirim tautan sekali pakai lewat SMTP dan berlaku 30 menit.

**Konfigurasi autentikasi production:** isi environment `SESSION_SECRET`, Supabase, SMTP, dan hCaptcha sesuai `.env.example` dan `docs/production-auth.md`. Login, pendaftaran, verifikasi email, serta reset kata sandi memerlukan token hCaptcha di production. Reset kata sandi mengirim tautan sekali pakai lewat SMTP; jalankan pembaruan `supabase/schema.sql` agar kolom token reset tersedia.

### Pembaruan permintaan pengguna (15 Desember 2026)
- Logout menghapus cookie sesi lalu kembali ke `/`. Login tidak menampilkan rekomendasi akun demo dan kolom kredensial tidak terisi otomatis.
- Kesiapan Usaha di sidebar menampilkan lima langkah beserta status dan tautan langsung ke halaman untuk melengkapinya.
- Tampilan cetak/PDF Arus Kas mengikuti laporan putih sederhana seperti referensi `foto contoh laporan/images (2).png`, dengan metode tidak langsung dan bagian operasi/investasi/pendanaan. CSV kini bisa diunduh untuk laporan yang sedang dipilih memakai kolom formal.
- Permintaan fitur piutang dibatalkan oleh pengguna; jangan implementasikan kecuali diminta lagi.
- Integrasi POS dengan mesin EDC dibatalkan oleh pengguna; jangan implementasikan kembali kecuali diminta lagi.
- Tautan `Masuk` berada di navbar homepage; tombol `Coba Demo` berada di isi hero homepage. Halaman login tetap tanpa pilihan akun demo.
- Homepage hero mengisi minimal satu viewport secara responsif; navbar homepage dan sidebar workspace tetap saat halaman digulir (`overflow-x-clip` menjaga sticky positioning).
- Onboarding dan Pengaturan memakai pilihan lokasi negara/provinsi/kabupaten-kota, tanpa input teks kota. Data Indonesia diambil bertingkat dari static API Emsifa dan dicache lokal.
- Perubahan di atas belum diuji/build setelah implementasi.
- Jurnal memisahkan akun Kas (1100) dan Bank (1110). Pembayaran tunai masuk Kas; QRIS, kartu, dan transfer masuk Bank. Form pembelian, biaya, pelunasan tagihan, dan transaksi pemilik menyediakan pilihan sumber Kas/Bank. Ringkasan arus kas menjumlahkan keduanya, sementara Neraca menampilkan terpisah.
- Halaman Keuangan menyediakan lima laporan: Laba Rugi, Perubahan Ekuitas, Neraca, Arus Kas, dan CaLK; Prediksi Kas dan catatan transaksi tetap tersedia sebagai bagian terpisah. CSV dapat diunduh per laporan dengan kolom formal dan angka nominal tanpa teks mata uang.
- Tombol Cetak / Simpan PDF tersedia untuk masing-masing dari lima laporan keuangan; gunakan tata cetak putih formal dengan judul terpusat, periode, uraian di kiri, dan nominal di kanan mengikuti contoh `foto contoh laporan/images (2).png`.
- Form tambah menu menyediakan input resep manual dari bahan yang ada maupun bahan baru; bahan baru menyimpan harga beli, satuan, konversi, takaran, dan mulai dengan stok 0. Editor resep di halaman Menu juga menyediakan input manual dan memvalidasi takaran lebih dari 0.
- Pada tambah menu dan editor resep, input manual tampil utama. Rekomendasi menu dan bahan ditutup secara default dan hanya muncul setelah pengguna memilih “Lihat saran”.
- Foto menu memakai file lokal JPG/PNG/WebP saja, dibaca sebagai gambar raster, diperkecil dan dienkode ulang ke JPEG maksimal 100 KB sebelum masuk snapshot. Sanitizer hanya menerima JPEG data URL hingga 140 KB; gambar tampil pada daftar/menu, kasir, dan laporan.
- Form konteks onboarding memakai pencarian ketik untuk saran provinsi dan kabupaten/kota; pilihan harus cocok dengan data wilayah sebelum disimpan. Daftar dimuat melalui route aplikasi dan dicache agar browser tidak mengakses layanan eksternal langsung.
- Untuk UI dan copy produk, gunakan skill antislop DURING: pertahankan identitas Racik, pakai istilah yang mudah dipahami, hindari dekorasi dan teks teknis yang tidak membantu. Referensi finansial terbuka hanya untuk prinsip tabel/angka; jangan menyalin komponen atau tampilan.
- Keuangan memiliki tab Daftar Akun untuk melihat bagan akun bawaan dan menambahkan subakun di bawah kategori baku. Kode dibuat otomatis dan jurnal/saldo tetap tergabung pada akun induk; akun tambahan disanitasi saat dimuat atau disimpan.
- Auth production mengirim kode aktivasi email enam digit (berlaku 10 menit) saat daftar; akun baru tidak bisa login sampai terverifikasi. Template aktivasi dan reset sandi memakai email HTML bertema Raciku dengan tombol utama serta teks alternatif.
- Permintaan kirim ulang kode aktivasi dan tautan reset sandi dibatasi cooldown server 60 detik per email (key berupa SHA-256), maksimal lima permintaan per hari dan pembatasan IP; percobaan kode aktivasi juga dibatasi. Countdown tampil di formulir. Production readiness sekarang mensyaratkan Upstash Redis agar limit berlaku lintas instance.
- Terapkan `supabase/schema.sql` versi terbaru untuk kolom `email_verified_at`, hash kode verifikasi, dan masa berlaku. Variabel Upstash sudah ada di `.env.example`; konfigurasi wajib dijelaskan di `docs/production-auth.md`.
- Halaman `/verifikasi-email` menangani input kode, resend, hCaptcha, dan pembuatan sesi setelah valid; email/token reset dan email verifikasi dibaca dari URL hash.
- CTA pada email verifikasi membuka halaman dengan kode terisi otomatis, lalu pengguna menekan Verifikasi (dilindungi hCaptcha). Jika login mencoba sebelum aktivasi, tampilkan tautan langsung ke halaman verifikasi.
- hCaptcha Basic menggantikan Turnstile: widget memakai sitekey publik, semua alur auth memverifikasi token server-side via URL-encoded Siteverify dan sitekey dikirim agar token terikat ke widget. CSP mengizinkan domain hcaptcha.com; production readiness mensyaratkan `NEXT_PUBLIC_HCAPTCHA_SITE_KEY` dan `HCAPTCHA_SECRET_KEY`.
- Supabase project baru dapat menampilkan API key generasi baru (`sb_secret_...`) tanpa legacy `service_role`. `getSupabaseConfig` menerima `SUPABASE_SECRET_KEY` dan `SUPABASE_SERVICE_ROLE_KEY`; REST header mengirim Authorization Bearer hanya untuk legacy JWT key. Variabel server-only didokumentasikan di `.env.example`.
