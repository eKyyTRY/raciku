<div align="center">

<img src="public/racik-mark-brand.png" alt="Raciku" width="88" height="88" />

# Raciku

**Resep untung, bukan cuma rasa.**

Platform manajemen bisnis F&B untuk UMKM: dari takaran resep dan HPP, kasir POS, stok, sampai laporan keuangan SAK EMKM dan prediksi arus kas — dalam satu alur kerja.

[![Next.js](https://img.shields.io/badge/Next.js-16.4-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![PWA](https://img.shields.io/badge/PWA-ready-EA580C)](#sinkronisasi--offline)

</div>

---

## Daftar Isi

- [Tentang Raciku](#tentang-raciku)
- [Sorotan Fitur](#sorotan-fitur)
- [Alur Kerja](#alur-kerja)
- [Stack Teknologi](#stack-teknologi)
- [Mulai Cepat](#mulai-cepat)
- [Akun Demo](#akun-demo)
- [Environment Variables](#environment-variables)
- [Scripts](#scripts)
- [Struktur Proyek](#struktur-proyek)
- [Halaman Aplikasi](#halaman-aplikasi)
- [Keamanan & RBAC](#keamanan--rbac)
- [Sinkronisasi & Offline](#sinkronisasi--offline)- [Pengujian](#pengujian)
- [Deployment](#deployment)
- [Dokumentasi Lain](#dokumentasi-lain)

---

## Tentang Raciku

Raciku adalah workspace harian untuk kedai kopi, bakery, warung makan, dan katering. Aplikasi ini dirancang untuk pemilik usaha yang belum terbiasa dengan akuntansi: cukup catat aktivitas harian seperti kasir, belanja bahan, biaya, opname, dan prive — jurnal ganda SAK EMKM, valuasi stok, dan laporan keuangan tersusun otomatis di balik layar.

- **Local-first & PWA** — operasional tetap jalan saat koneksi tidak stabil.
- **Angka deterministik** — HPP, stok, dan laporan dihitung oleh engine toko, bukan dikarang AI.
- **Siap multi-perangkat** — sinkronisasi workspace via Supabase dengan fallback penyimpanan lokal.
- **Role-based** — akun Admin/Pemilik dan Kasir terpisah dengan izin granular.

---

## Sorotan Fitur

| Area | Kemampuan |
| --- | --- |
| **Kasir POS** | Grid menu, modifier/add-on, catatan item, channel penjualan, metode bayar, diskon, void terbatas, struk cetak/PDF, antrean offline, serta **buka/tutup toko per shift** dengan ringkasan sesi dan stok awal/akhir. |
| **Resep & HPP** | Resep/BOM per menu, yield & waste, konversi satuan otomatis (`kg→g`, `liter→ml`, `tray→butir`, dll.), HPP real-time, rekomendasi menu/bahan dari konteks usaha, dan foto menu lokal. |
| **Stok Moving Average** | Harga rata-rata bergerak, stok minus non-blocking dengan antrean verifikasi, pembelian, opname fisik, waste, rekonsiliasi nota telat, ROP, sisa hari, dan saran belanja. |
| **Pembukuan SAK EMKM** | Double-entry otomatis: **Laba Rugi**, **Perubahan Ekuitas**, **Neraca**, **Arus Kas 3 Aktivitas**, dan **CaLK**, plus bagan akun kustom, jurnal, kartu stok, dan audit aktivitas. |
| **Prediksi Kas** | Proyeksi arus kas 7 / 14 / 30 hari, peringatan *cash crunch*, batas aman belanja restock, dan batas aman prive. |
| **AI Konsultan** | Gemini tool-calling bila `GEMINI_API_KEY` tersedia + fallback deterministik lokal. 7 lapis pengamanan, grounded ke data toko, dan pembatasan topik untuk peran Kasir. |
| **Smart Pricing** | Simulasi margin, sensitivitas volume, tiga skenario harga, dan penerapan harga ke menu. |
| **Laporan & Ekspor** | Laporan penjualan, heatmap jam ramai, analisis channel, profitabilitas menu, ekspor Excel/CSV, dan cetak PDF formal. |
| **RBAC & Tim** | Halaman Tim & Hak Akses untuk membuat akun staf, 7 izin granular, aktif/nonaktif, reset sandi, dan pratinjau tampilan. |
| **Autentikasi** | Registrasi dengan verifikasi email 6 digit, hCaptcha, lupa/reset kata sandi via SMTP, ganti sandi dari Pengaturan, sesi cookie bertanda tangan. |
| **Offline & PWA** | Service worker production, manifest, ikon 192/512, antrean transaksi offline, dan banner status koneksi. |

---

## Alur Kerja

```mermaid
flowchart LR
    A[Bahan Baku] --> B[Resep & Yield]
    B --> C[HPP Moving Average]
    C --> D[Harga Jual & Margin]
    D --> E[Kasir POS]
    E --> F[Stok & ROP]
    E --> G[Jurnal Double-Entry]
    F --> G
    G --> H[5 Laporan SAK EMKM]
    G --> I[Prediksi Arus Kas]
    G --> J[AI Konsultan]
```

Semua angka bisnis berasal dari engine deterministik di `src/lib/engines/` dan `src/lib/calc.ts`, sehingga laporan, stok, dan proyeksi selalu konsisten satu sama lain.

---

## Stack Teknologi

- **Framework:** Next.js 16 (App Router, Turbopack, `cacheComponents`)
- **UI:** React 19, TypeScript, Tailwind CSS 4, Lucide React, Recharts
- **Runtime:** Node.js 24+ (disarankan Node 26 untuk menjalankan test TypeScript langsung)
- **Data & Sinkronisasi:** localStorage + Supabase PostgREST (opsional, fallback file lokal atomik)
- **Auth & Keamanan:** Argon2id (`node:crypto`), HMAC-SHA256 session token, hCaptcha, Upstash Redis REST (opsional)
- **Email:** Nodemailer (SMTP)
- **AI:** Gemini tool-calling (opsional) + fallback deterministik lokal
- **Ekspor:** ExcelJS, CSV, cetak PDF browser

---

## Mulai Cepat

```bash
git clone git@github.com:eKyyTRY/coba-coba.git
cd racik-app
npm install
cp .env.example .env.local
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000).

> Di production, set `SESSION_SECRET` minimal 32 karakter acak (`openssl rand -hex 32`) beserta konfigurasi Supabase, SMTP, dan hCaptcha. Lihat [Environment Variables](#environment-variables).

---

## Akun Demo

| Peran | Email | Kata sandi |
| --- | --- | --- |
| Admin / Pemilik | `ayu@racik.id` | `Racik#2026` |
| Kasir | `kasir@racik.id` | `Kasir#2026` |

Kedua akun demo berbagi workspace **Kedai Kopi Senja** dengan data contoh periode November 2026. Akun demo tidak dapat mengganti kata sandi.

---

## Environment Variables

Salin `.env.example` menjadi `.env.local`. Semua nilai rahasia bersifat server-only dan tidak boleh di-commit.

| Variabel | Wajib (production) | Fungsi |
| --- | :---: | --- |
| `SESSION_SECRET` | Ya | Kunci tanda tangan sesi cookie, minimal 32 karakter |
| `RACIK_PUBLIC_URL` | Ya | URL publik aplikasi untuk tautan email verifikasi & reset sandi |
| `SUPABASE_URL` | Opsional | URL project Supabase untuk akun & sinkronisasi workspace |
| `SUPABASE_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY` | Opsional | Server key Supabase (`sb_secret_...` atau legacy `service_role`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Ya untuk email | Pengiriman kode verifikasi dan tautan reset sandi |
| `NEXT_PUBLIC_HCAPTCHA_SITE_KEY`, `HCAPTCHA_SECRET_KEY` | Ya | Proteksi formulir login, daftar, verifikasi, dan reset sandi |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Disarankan | Rate limit & kuota AI terdistribusi lintas instance |
| `GEMINI_API_KEY` | Opsional | Mengaktifkan Gemini tool-calling pada AI Konsultan |

Tanpa Supabase/SMTP/hCaptcha, aplikasi tetap dapat dijalankan secara lokal memakai penyimpanan file `.racik-data/` dan fallback deterministik.

---

## Scripts

| Perintah | Kegunaan |
| --- | --- |
| `npm run dev` | Menjalankan server pengembangan (Turbopack) |
| `npm run build` | Build production |
| `npm start` | Menjalankan hasil build production |
| `npm run lint` | ESLint |
| `node --test tests/*.test.ts` | Unit & regression test (Node 24+) |
| `npm run test:e2e` | E2E browser otomatis (butuh Brave atau `BRAVE_PATH`) |

Setelah `npm run build`, restart `npm start` agar server memuat hash chunk terbaru.

---

## Struktur Proyek

```text
src/
├── app/
│   ├── (app)/              # Workspace terautentikasi (dashboard, kasir, menu, stok, ...)
│   ├── api/                # AI chat, health, workspace snapshot, export XLSX, lokasi
│   ├── actions/            # Server actions auth & manajemen staf
│   ├── login|register|...  # Halaman publik & alur autentikasi
│   ├── kebijakan-privasi/  # Dokumen legal
│   └── syarat-ketentuan/   # Dokumen legal
├── components/             # Shell, sidebar, modal, tabel, form, chart
├── lib/
│   ├── engines/            # Inventory MWA, akuntansi SAK EMKM, forecast kas
│   ├── security/           # Account store, RBAC, session, rate limit, sanitize, AI guard
│   ├── ai/                 # Tool deklarasi & eksekusi AI Konsultan
│   ├── store.tsx           # State workspace, persistensi, sinkronisasi
│   ├── modifiers.ts        # Logika modifier/add-on
│   └── store-sessions.ts   # Sesi buka/tutup toko & shift
├── types/                  # Tipe domain StoreSnapshot, Ingredient, SaleRecord, dll.
└── hooks/
public/
├── sw.js                   # Service worker production
└── manifest / ikon PWA
supabase/
├── schema.sql              # Skema database
├── policies.sql            # RLS & kebijakan keamanan
└── seed.sql                # Data contoh
tests/                      # Unit, security, AI, RBAC, store session, E2E
docs/                       # Panduan autentikasi production
```

---

## Halaman Aplikasi

| Route | Isi |
| --- | --- |
| `/` | Landing page, pratinjau produk, fitur, alur kerja, FAQ |
| `/login` | Masuk dengan email & kata sandi |
| `/register` | Pendaftaran akun Admin usaha |
| `/verifikasi-email` | Aktivasi akun dengan kode 6 digit |
| `/lupa-sandi` | Permintaan tautan reset kata sandi |
| `/reset-password` | Membuat kata sandi baru dari tautan sekali pakai |
| `/onboarding` | Pengisian konteks usaha untuk rekomendasi resep |
| `/dashboard` | Ringkasan KPI, tren, menu terlaris, bahan menipis, insight |
| `/kasir` | POS, modifier, diskon, bayar, struk, buka/tutup toko & shift |
| `/menu` | CRUD menu, resep/BOM, HPP, foto, pengaturan modifier |
| `/menu/tambah` | Tambah menu baru dengan resep manual atau saran |
| `/menu/modifier` | Manajemen grup modifier & add-on |
| `/stok` | Stok, ROP, belanja, opname, waste, verifikasi stok minus |
| `/pricing` | Simulasi harga & margin |
| `/laporan` | KPI penjualan, channel, heatmap jam ramai, profitabilitas |
| `/keuangan` | 5 laporan SAK EMKM, prediksi kas, jurnal, ekspor & cetak |
| `/ai` | AI Konsultan berbasis data toko |
| `/akses` | Tim & hak akses staf (Admin) atau panduan izin (Kasir) |
| `/pengaturan` | Profil usaha, struk, hitung, biaya rutin, backup, keamanan |
| `/kebijakan-privasi`, `/syarat-ketentuan` | Dokumen legal |

---

## Keamanan & RBAC

- Kata sandi di-hash dengan **Argon2id** + salt CSPRNG; kebijakan sandi ketat (8+ karakter alfanumerik, huruf besar/kecil, angka, simbol).
- Sesi cookie **httpOnly + HMAC-SHA256**, kedaluwarsa 7 hari, dan pencabutan akses untuk akun nonaktif/terhapus.
- **Anti-enumerasi login** dengan pesan netral dan timing guard.
- **hCaptcha** server-side pada alur autentikasi production.
- **Rate limiting** per email, per IP, dan per akun AI; cooldown 60 detik & batas harian untuk email.
- **RBAC granular** (7 izin kasir) divalidasi di UI dan server, termasuk write-scope guard pada sinkronisasi workspace.
- **AI guardrails**: 7 lapis keamanan, anti prompt-injection, proteksi data sensitif, isolasi metrik keuangan untuk Kasir.
- **Security headers + CSP** di `next.config.ts`; `/api/health` melaporkan kesiapan tanpa membocorkan secret.

---

## Sinkronisasi & Offline

- **Local-first:** snapshot workspace disimpan di `localStorage` dengan debounce dan antrean sinkronisasi.
- **Multi-perangkat:** `/api/workspace/snapshot` melakukan pull/sync otomatis untuk workspace non-demo, dengan guard RBAC di server.
- **Supabase:** tabel `racik_accounts` dan `racik_workspaces` (RLS default-deny, akses via server) atau fallback file atomik `.racik-data/`.
- **PWA:** service worker `public/sw.js` mendaftar di production, tidak meng-cache HTML terautentikasi, `/api/*`, maupun payload RSC.
- **Offline POS:** transaksi tetap tercatat di antrean lokal dan disinkronkan saat online dengan idempotency key.

---

## Pengujian

```bash
# Unit, engine, security, AI, RBAC, store session
node --test tests/*.test.ts

# E2E browser (Brave/Chromium), jalankan setelah npm run build
npm run test:e2e

# Typecheck & lint
npx tsc --noEmit
npm run lint
```

Cakupan test meliputi: engine inventory & akuntansi, prediksi kas, 7 lapis keamanan AI, sanitasi input, RBAC & onboarding, kesiapan production, sesi toko, serta skenario E2E pendaftaran → onboarding → kasir → laporan.

---

## Deployment

1. Terapkan `supabase/schema.sql` lalu `supabase/policies.sql` di project Supabase (jika memakai mode Supabase).
2. Isi environment variables production di hosting (Vercel, Railway, VPS, dsb.).
3. Jalankan `npm run build` lalu `npm start` (atau deploy otomatis).
4. Cek `GET /api/health` — status `ok` bila konfigurasi wajib lengkap.
5. Pastikan domain hCaptcha & pengirim SMTP sudah terverifikasi.

Panduan lengkap autentikasi production tersedia di [`docs/production-auth.md`](docs/production-auth.md).

---

## Dokumentasi Lain

- [`AGENT_MEMORY.md`](AGENT_MEMORY.md) — konteks arsitektur, status pengembangan, dan backlog
- [`AUDIT-MODIFIER-ADD-ON-KASIR.md`](AUDIT-MODIFIER-ADD-ON-KASIR.md) — audit fitur modifier kasir
- [`docs/production-auth.md`](docs/production-auth.md) — konfigurasi autentikasi production
- [`.env.example`](.env.example) — daftar lengkap environment variables

---

<div align="center">
<sub>Dibangun untuk UMKM kuliner Indonesia · Raciku</sub>
</div>
