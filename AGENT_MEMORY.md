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
| **State & Persistence** | `src/lib/store.tsx` (`DataProvider` per `workspaceKey`, memoized `forecast14`, `dirty`-gated debounced save 250ms, guard mutasi RBAC), `src/lib/repository.ts` (LocalStorage v3 + migrasi v2 + stub `supabaseSyncAdapter`) |
| **Keamanan & RBAC** | `src/lib/security/account-store.ts` (native Node 26 `crypto.argon2Sync("argon2id")` + 16-byte CSPRNG salt + migrasi transparan `scrypt` + `.racik-data/accounts.json`), `src/lib/security/password-policy.ts`, `src/lib/security/rbac.ts`, `src/lib/security/session-token.ts`, `src/lib/security/rate-limit.ts`, `src/lib/security/sanitize.ts`, `src/lib/security/ai-guard.ts`, `src/lib/security/server-env.ts` |
| **Auth, Staff & Shell UI** | `src/app/actions/auth.ts`, `src/app/actions/users.ts`, `src/lib/session.ts`, `src/components/auth-fold-shell.tsx`, `src/components/password-requirements.tsx`, `src/components/nav-progress.tsx`, `src/app/(app)/loading.tsx` |
| **AI Konsultan** | `src/app/api/ai/chat/route.ts`, `src/lib/ai/tools.ts` (10 tool deterministik + fallback lokal) |
| **Onboarding & Rekomendasi** | `src/lib/onboarding.ts`, `src/components/onboarding-flow.tsx`, `src/components/add-menu-modal.tsx` |
| **Halaman Publik & App** | `/` (`src/app/page.tsx`), `/login`, `/register`, `/onboarding`, serta `src/app/(app)/`: `dashboard`, `menu`, `stok`, `kasir`, `pricing`, `laporan`, `keuangan`, `ai`, `pengaturan`, `akses` |
| **Guard & Error UI** | `src/components/role-guard.tsx`, `src/app/error.tsx`, `src/app/(app)/error.tsx`, `src/app/global-error.tsx`, `src/app/not-found.tsx` |
| **Database Schema (Siap Migrasi)** | `supabase/schema.sql`, `supabase/policies.sql` |
| **Automated Tests** | `tests/engines.test.ts`, `tests/ai.test.ts`, `tests/regressions.test.ts`, `tests/security.test.ts`, `tests/rbac-onboarding.test.ts` |

---

## 4. Tahap Pengembangan Saat Ini (Sudah Selesai & Terverifikasi)

Aplikasi berada pada tahap **MVP Lanjut / Hardened Prototype** — seluruh fitur inti POS, Moving Average, SAK EMKM, Prediktor Kas, AI Konsultan, Security Hardening, RBAC Akun Terpisah, dan Onboarding Konteks Murni sudah berjalan dan teruji:

- **Engine Akuntansi & Inventory:** Moving Weighted Average, rekonsiliasi nota belanja telat (akun `5110`), opname fisik, waste (`6500`), void dengan pembalik stok & jurnal, laporan Laba Rugi / Arus Kas / Neraca SAK EMKM, serta forecast kas 7/14/30 hari.
- **AI Konsultan:** Endpoint server-side `POST /api/ai/chat` dengan Gemini tool-calling (jika `GEMINI_API_KEY` diset) + fallback lokal deterministik + `rawResults` mentah tanpa memanggil API eksternal.
- **Security Hardening:** Rate limiting + kuota token AI 24 jam, anti-mass assignment & prototype pollution (`sanitize.ts`), anti prompt-injection & token amplification (`ai-guard.ts`), secret strictly server-only (`server-env.ts`), security headers di `next.config.ts`, dan halaman error non-leaking.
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
- **Status Verifikasi Terakhir:** `npx tsc --noEmit` (0 error), `npm run lint` (0 error/warning), `node --test tests/*.test.ts` (**52/52 lulus**, termasuk uji kebijakan sandi ketat, Argon2id unique salt, dan login case-sensitive), `npm run build` (0 error, 0 warning), dan verifikasi live HTTP `next start`.

---

## 5. Kekurangan & Backlog Berikutnya (Prioritas)

### Prioritas Tinggi (Kesiapan Produksi & Persistensi Nyata)
1. **Migrasi Penyimpanan Data & Akun ke Backend/Database Nyata (Supabase):**
   - Saat ini data operasional toko (menu, stok, penjualan, jurnal) masih tersimpan di `localStorage` browser (`localStorageRepository`), sedangkan akun pengguna disimpan di file lokal `.racik-data/accounts.json` (`account-store.ts`).
   - Akibatnya, akun Admin dan Kasir yang login dari **perangkat/browser berbeda** belum otomatis tersinkronisasi secara real-time.
   - **Yang perlu dibuat:** Implementasi nyata `supabaseSyncAdapter` + migrasi autentikasi & akun staf ke Supabase Auth + PostgreSQL menggunakan `supabase/schema.sql` dan `supabase/policies.sql`.
2. **Konfigurasi Secret & Rate-Limit Produksi:**
   - Pastikan `SESSION_SECRET` (acak >= 32 karakter) wajib diset di environment produksi (tidak jatuh ke fallback dev).
   - Rate-limiter & kuota token AI (`src/lib/security/rate-limit.ts`) masih in-memory per instance; untuk deployment multi-instance/serverless perlu dipindah ke Redis / Upstash / tabel database.

### Prioritas Menengah (Operasional & Pengalaman Pengguna)
3. **Pengujian Visual Browser Penuh (E2E & Multi-Viewport):**
   - Pengujian visual screenshot headless Firefox sempat terhalang lingkungan sandbox; perlu uji visual/E2E (Playwright) pada viewport `1440px`, `1024px`, `768px`, dan `390px` untuk alur penuh: Register -> Onboarding Konteks -> Input Resep dari Rekomendasi -> Tambah Akun Kasir -> Login Kasir -> Checkout POS -> Rekonsiliasi Stok -> Cek Laporan SAK EMKM.
4. **Fitur Operasional Tambahan (Jika Dibutuhkan):**
   - Cetak / ekspor struk kasir (thermal/PDF) dan ekspor laporan SAK EMKM ke PDF/CSV.
   - Audit log aktivitas per akun (mencatat `createdByEmail` pada tiap transaksi penjualan, void, opname, waste, dan pembelian stok agar pertanggungjawaban Admin vs Kasir terlacak di riwayat).
   - Alur ganti kata sandi mandiri untuk akun yang sedang login dan pemulihan sandi (*forgot password*).
