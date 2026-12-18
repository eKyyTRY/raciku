# Hasil Audit Keamanan Racik

Tanggal audit: 18 Desember 2026  
Cakupan: pemeriksaan statis route API, autentikasi, otorisasi, validasi input, CORS/CSRF, pembatasan laju, penyimpanan, dan batas kepercayaan browser-server.

## Audit ulang menyeluruh — 18 Desember 2026

Bagian ini memperbarui status audit sebelumnya setelah peninjauan ulang terhadap alur login, pendaftaran, reset sandi, API, akun tim, environment server, dan metode pembayaran. Temuan yang sudah ditambal dicantumkan terpisah dari risiko yang masih tersisa.

### Temuan yang ditambal pada audit ulang

- Akun contoh Gratis `bima@racik.id` memakai kredensial tetap di kode dan workspace bersama. Akun ini kini hanya tersedia di lingkungan lokal; loader akun lokal maupun sinkronisasi Supabase mengabaikan record sampel yang dikenali pada hosted production. Akun demo tetap terpisah dan endpoint sinkronisasi workspace menolaknya.
- Autentikasi dan sesi hosted production kini gagal tertutup jika Supabase belum dikonfigurasi atau sinkronisasi akun gagal. Sebelumnya beberapa jalur hanya memeriksa `SUPABASE_URL`, sehingga konfigurasi dengan URL publik dan secret yang hilang dapat terjatuh ke penyimpanan lokal.
- Rate limit autentikasi dan AI kini gagal tertutup di hosted production jika Redis tidak dikonfigurasi, timeout, atau mengembalikan hasil invalid. Mode lokal tetap memakai limiter memori. Kesiapan produksi memang sudah menandai Redis sebagai wajib.
- Reset sandi dan perubahan sandi staf sekarang memperbarui `passwordChangedAt`; sesi lama staf ikut ditolak oleh pemeriksaan akun live.
- Mutasi akun staf kini mengembalikan kegagalan jika persistensi Supabase gagal, alih-alih mengirim status sukses saat perubahan belum tersimpan.
- Pesan pendaftaran untuk email yang sudah terdaftar tidak lagi menyebutkan secara eksplisit bahwa email tersebut ada.
- Sinkronisasi akun yang gagal kini menghentikan pendaftaran sebelum akun lokal dibuat. Jika upsert ditolak Supabase, log server mencatat HTTP status dan kode upstream yang disanitasi; akun lokal sementara dibersihkan.
- Skema Supabase menambahkan `password_changed_at`; kebijakan juga mencabut akses tabel akun/workspace dari `anon` dan `authenticated`, lalu memberi akses pada `service_role`.
- Alur verifikasi kini menghentikan resend/verify jika refresh Supabase gagal, mengembalikan status lokal bila penyimpanan verifikasi gagal, dan menampilkan keadaan ketika akun jadi tetapi email kode belum terkirim.
- Kode verifikasi baru disimpan sebagai HMAC-SHA256 dengan `SESSION_SECRET` (hash lama tetap dapat dipakai sampai kedaluwarsa). Pendaftaran memakai insert unik ke Supabase, bukan upsert berdasarkan email, agar pendaftaran bersamaan tidak menimpa kredensial akun yang lebih dulu dibuat.
- Timestamp akun opsional kini dikirim sebagai SQL `NULL` jika kosong atau invalid; ini mencegah `22007` saat menulis `password_changed_at` dan kolom kedaluwarsa. Kode HMAC verifikasi juga diterima saat memuat row Supabase.
- Cooldown kirim ulang kini dibagikan antar-tab melalui local storage, dan link verifikasi membawa waktu cooldown awal. Rate limiter server tetap menjadi kontrol utama.
- Respons resend membedakan cooldown singkat, batas IP per jam, dan kuota email harian. Permintaan yang tertahan cooldown tidak lagi menambah penghitung harian; waktu tunggu panjang ditampilkan dalam hari/jam/menit, bukan angka detik besar.

### Hasil pemeriksaan kontrol

| Area | Status | Catatan |
|---|---|---|
| Mass assignment | Baik untuk route API yang diperiksa | Route API membatasi field tingkat atas, menolak key berbahaya, memvalidasi objek, lalu menyaring snapshot sebelum dipakai. Server Action akun meneruskan field yang disebut eksplisit; role/permission dinormalisasi di server. |
| Password hashing | Baik dengan catatan runtime | Password di-hash di server memakai Argon2id (memory 64 MiB, 3 iterasi) bila tersedia; fallback memakai scrypt dan salt acak. Pembandingan hash memakai `timingSafeEqual`; hash scrypt ditingkatkan setelah login jika Argon2id tersedia. Pastikan runtime produksi tidak berubah ke versi yang tak dapat membaca hash Argon2id yang telah dibuat. |
| Sesi dan autentikasi | Baik setelah tambalan | Cookie HttpOnly, SameSite=Lax, Secure pada produksi; token HMAC berumur 7 hari; akun, status aktif, role, workspace, dan waktu perubahan sandi dimuat ulang dari akun live. |
| Rate limit | Baik setelah tambalan, bergantung ingress | Autentikasi, verifikasi/reset, akun staf, AI, ekspor, dan endpoint lokasi punya batas. Redis wajib untuk hosted production dan kegagalannya tidak lagi membuka fallback memori. Resolver memakai `CF-Connecting-IP` lebih dulu, lalu `X-Real-IP`/`X-Forwarded-For`; origin tetap harus hanya menerima koneksi dari Cloudflare/proxy tepercaya. |
| Anti-enumeration | Sebagian | Login memakai pesan kredensial umum dan KDF dummy untuk email yang tidak ada. Reset dan kirim ulang kode memakai pesan umum. Pendaftaran hosted sekarang memberi tampilan dan redirect verifikasi yang sama untuk email baru dan duplikat serta memakai KDF pada jalur duplikat. Waktu pemrosesan masih dapat berbeda karena email/Supabase berjalan sinkron; untuk menutup side-channel waktu dibutuhkan antrean email/outbox. |
| API dan secret | Baik untuk kode yang ditelusuri | Kunci Gemini, Supabase server/service-role, SMTP, dan secret hCaptcha diakses dari modul server. `NEXT_PUBLIC_HCAPTCHA_SITE_KEY` memang harus publik. Browser hanya memanggil route aplikasi same-origin; kredensial provider tidak dikirim ke browser. Periksa bundle production dan environment deployment setiap rilis. |
| CSRF/CORS | Baik dengan batas platform | Mutasi API memeriksa Origin; Server Actions memakai pemeriksaan origin bawaan Next; tidak ada header CORS permisif. Cookie SameSite=Lax menambah perlindungan. |
| Pembayaran | Belum ada pembayaran nyata | QRIS, kartu, tunai, dan transfer hanya label metode transaksi yang dicatat aplikasi. Tidak ditemukan integrasi gateway, pembuatan payment intent, verifikasi tanda tangan webhook, atau settlement provider. Jangan menganggap transaksi QRIS/kartu saat ini sudah dibayar secara eksternal. |

### Risiko dan tindak lanjut yang masih terbuka

1. **Pendaftaran dan anti-enumeration:** hasil visual serta redirect email baru dan duplikat sudah sama. Durasi masih dapat berbeda karena insert Supabase dan SMTP sinkron untuk akun baru; pindahkan pekerjaan itu ke outbox/queue untuk menutup side-channel waktu.
2. **Pembayaran real:** belum aman untuk menerima uang lewat gateway karena provider belum dipilih/diintegrasikan. Implementasi harus membuat transaksi di server berdasarkan harga katalog server, memverifikasi signature webhook, memakai idempotency key, dan baru menandai lunas setelah status provider terkonfirmasi. Jangan menerima status “paid” dari body browser.
3. **IP rate limit:** atur ingress agar header IP kanonis ditulis ulang dan header kiriman klien dibuang. Tanpa konfigurasi proxy, IP yang dipakai aplikasi tidak dapat dipercaya sepenuhnya.
4. **Validasi deployment:** `NEXT_PUBLIC_*` hanya untuk nilai yang memang publik. Jangan pernah menaruh Supabase service role/secret, Gemini API key, SMTP password, session secret, atau hCaptcha secret di variabel publik atau mengirimkannya dalam JSON/API.
5. **Konflik transaksi:** alur kasir masih memakai snapshot browser sebagai transport sinkronisasi. Server mengkanonisasi operasi kasir yang ditinjau, tetapi transaksi database lintas beberapa perangkat dan pemulihan antrean offline tetap perlu diuji di staging.

### Batas audit ulang

Audit ini merupakan peninjauan kode lokal dan tidak menguji konfigurasi Supabase/RLS, Redis, proxy, SMTP, maupun gateway pada deployment nyata. Tidak ada gateway pembayaran nyata pada kode yang diperiksa. Hasil fuzzing sebelumnya di bawah tetap merupakan uji lokal terbatas, bukan uji penetrasi eksternal.

## Gerbang kesiapan production — 18 Desember 2026

**Status: belum dapat dinyatakan siap production.** Penghalang kualitas kode yang ditemukan sudah ditangani: lint bersih, seluruh tes lolos, dan Next menyelesaikan kompilasi serta pembuatan halaman. Rilis tetap menunggu smoke test dengan layanan Supabase, Redis, SMTP, hCaptcha, dan proxy pada staging; pemeriksaan eksternal tersebut tidak dapat dibuktikan dari workspace lokal.

- `npx tsc --noEmit`: lolos setelah perubahan.
- `npm run lint -- --no-warn-ignored`: lolos. Posisi tur dan pilihan lokasi kini mengikuti state aktif, tanpa reset state langsung di effect.
- `node --test tests/*.test.ts`: 8 dari 8 berkas lolos. Fixture API kini menyertakan `Origin` dan `Host`; skenario otorisasi memakai akun Gratis nyata; ekspektasi laporan diselaraskan dengan label saat ini dan saldo kas+bank.
- `next build --webpack`: kompilasi dan pembuatan 32 halaman berhasil. Build memakai workaround sementara untuk perilaku proses `tsc` anak di sandbox; opsi konfigurasi workaround sudah dihapus. `npx tsc --noEmit` mandiri lolos. Route handler juga sudah tidak mengekspor helper non-route yang ditolak validator Next.
- `.env` lokal ada dan diabaikan Git. Keberadaan key di file lokal tidak membuktikan variabel deployment telah dipasang atau kredensial eksternal benar.
- Endpoint `/api/health` memeriksa keberadaan konfigurasi, bukan mencoba koneksi Supabase, Redis, SMTP, atau hCaptcha. Status `ready` saja belum merupakan uji integrasi.
- Pendaftaran/verifikasi harus diuji ulang setelah migrasi Supabase terbaru, termasuk daftar akun baru, kirim ulang, verifikasi, login, dan reset sandi. Riwayat error Supabase sebelumnya berarti konektivitas live belum boleh dianggap terbukti.
- Belum ada gateway pembayaran real; QRIS/kartu adalah metode pencatatan transaksi.

### Syarat sebelum membuka ke pengguna production

1. Pada environment deployment (bukan hanya `.env` lokal), pasang secret, URL produksi, SMTP, hCaptcha, Redis, dan Supabase server key. Pastikan `/api/health` menunjukkan ready.
2. Jalankan smoke test staging memakai project Supabase dan domain hCaptcha produksi: daftar → email diterima → verifikasi → login → sinkronisasi data → logout/reset sandi.
3. Pastikan trafik hanya melewati Cloudflare/proxy yang dipercaya, dan uji aturan Cloudflare supaya tidak memblokir Server Actions yang sah.
4. Jika aplikasi akan memproses pembayaran digital sungguhan, integrasikan provider dan validasi webhook sebelum menampilkan transaksi sebagai pembayaran terkonfirmasi.

## Hal yang masih memerlukan environment staging/production

- Jalankan alur daftar → SMTP → verifikasi → login → sinkronisasi → reset sandi terhadap project dan kredensial deployment. Tes lokal memakai layanan tiruan dan tidak membuktikan konektivitas eksternal.
- Tutup akses langsung ke origin aplikasi; jika memakai Cloudflare Tunnel, pastikan hanya tunnel yang dapat mencapai server. `CF-Connecting-IP` dapat dipercaya hanya setelah batas jaringan ini dipasang.
- Uji ulang resend dan signup di dua browser/tab serta aturan rate limit Cloudflare/Upstash pada environment nyata.
- Konflik snapshot dan antrean offline dua kasir memerlukan uji lintas perangkat di staging. Untuk transaksi tinggi, jalur transaksi berbasis command dan DB transaction tetap menjadi peningkatan arsitektur.
- Belum ada gateway pembayaran nyata. QRIS/kartu masih metode pencatatan; aktifkan pembayaran terkonfirmasi hanya setelah provider dan webhook diverifikasi.

## Ringkasan

Perbaikan diterapkan pada validasi origin untuk request mutasi, pembacaan body dengan batas ukuran, proxy lokasi, penyaringan data keuangan kasir, fail-closed saat penyimpanan Supabase workspace gagal, dan pencabutan sesi lama setelah reset/perubahan sandi. API yang ditinjau tidak mengirim kunci Supabase service role, SMTP, atau Gemini ke browser. Tidak ditemukan header CORS yang membuka akses lintas situs.

## Perbaikan yang diterapkan

- API mutasi menolak Origin yang hilang atau berbeda. Pemeriksaan memakai `Host` request dan tidak mempercayai `X-Forwarded-Host`.
- Endpoint snapshot, AI, dan ekspor membaca body secara bertahap dan berhenti saat melewati 4 MB.
- Proxy lokasi membatasi request, menerima ID provinsi numerik, memakai timeout upstream, dan memberi header respons aman.
- Respons snapshot untuk kasir menyembunyikan pengeluaran, jurnal, prive, akun akuntansi, aktivitas pemilik, dan data pembelian/shift sesuai izin.
- Jurnal lama dipertahankan saat sinkronisasi kasir; jurnal baru dibatasi ke sumber aktivitas operasional sesuai izin. Riwayat transaksi kasir yang sudah tersimpan tidak dapat diubah/hapus lewat snapshot; void dibatasi lima menit dan waktu void ditetapkan server.
- Jika Supabase workspace telah dikonfigurasi tetapi gagal, aplikasi tidak lagi membaca/menulis salinan lokal yang bisa usang.
- Token sesi yang terbit sebelum perubahan/reset sandi ditolak pada halaman, server actions, dan API.

## Risiko yang masih perlu ditangani

### Sedang — transaksi tetap dikirim melalui snapshot browser

PUT sinkronisasi masih menerima snapshot penuh sebagai format transport. Untuk akun kasir, server membatasi konfigurasi yang dapat diubah, memvalidasi dan menghitung ulang transaksi POS, stok, jurnal, pembelian, opname, waste, serta shift. Mutasi database lintas beberapa perangkat tetap perlu uji staging untuk memastikan operasi bersamaan dan retry offline tidak kehilangan perubahan. Pemilik tetap dapat mengubah data usahanya sendiri melalui klien; itu bukan batas otorisasi antar-workspace.

### Sedang — pembatasan laju anonim bergantung pada konfigurasi proxy

Rate limit anonim memakai `X-Forwarded-For`/`X-Real-IP`. Keamanan tetap bergantung pada ingress yang membuang header kiriman pengguna dan menulis ulang IP klien. Ini tidak dapat dipastikan dari kode aplikasi saja.

**Tindak lanjut deployment:** pastikan proxy/CDN menulis ulang header tersebut dan Redis tersedia pada produksi.

### Informasional — persistensi akun Supabase

Jika Supabase mengembalikan 403, aplikasi kini menolak login/sesi dan mencatat status serta kode upstream yang disanitasi. Periksa URL project, jenis secret server, grants tabel `racik_accounts`, dan kebijakan database pada project yang digunakan. Jangan mengatasi 403 dengan memindahkan service role/secret ke variabel publik.

## Kontrol yang diperiksa

- **CSRF/origin:** API mutasi yang diperiksa memeriksa Origin; cookie sesi menggunakan HttpOnly dan SameSite=Lax. Server Actions memakai perlindungan origin Next.js.
- **CORS:** tidak ditemukan header `Access-Control-Allow-Origin` yang mengizinkan origin eksternal.
- **IDOR/path traversal:** workspace diambil dari akun aktif, bukan kunci workspace dari body; nama file workspace berasal dari hash kunci. Proxy lokasi memakai host tetap dan path numerik.
- **Validasi API:** payload diperiksa sebagai objek, atribut tak dikenal/terlarang ditolak, snapshot dimigrasikan melalui sanitizer, dan endpoint terkait memiliki batas body.
- **Output API:** endpoint mengembalikan data aplikasi yang diperlukan klien; rahasia server tidak ditemukan di respons yang diperiksa. Data keuangan pemilik disaring dari respons snapshot kasir.
- **Headers:** aplikasi menetapkan CSP, `X-Content-Type-Options`, `X-Frame-Options`, Referrer-Policy, Permissions-Policy, dan COOP.

## Hasil fuzzing lokal

Diuji pada Next development server di `127.0.0.1:3187` dengan kredensial layanan eksternal dikosongkan dan file akun/workspace diarahkan ke `/tmp`. Fuzzing memakai harness Python HTTP lokal karena `ffuf` tidak tersedia. Server dihentikan setelah pengujian.

- Request tanpa sesi: snapshot GET ditolak `401`; mutasi lintas origin ditolak `403`.
- Origin palsu dengan `X-Forwarded-Host` yang cocok tetap ditolak `403`.
- Path traversal, ID provinsi desimal, dan byte null pada proxy lokasi ditolak `400`.
- `OPTIONS` mendapat `204`, tanpa `Access-Control-Allow-Origin`; tidak membuka CORS.
- Body lebih dari 4 MB ditolak `413`, baik memakai `Content-Length` besar maupun chunked tanpa panjang yang dinyatakan.
- Snapshot GET dengan sesi lokal bertanda tangan berhasil `200`; payload snapshot invalid ditolak `400`.

Fuzzing belum mencakup skenario mutasi transaksi owner/kasir multi-perangkat. Untuk itu perlu fixture workspace dengan akun kasir nyata dan harus dijalankan sebagai rangkaian POS di staging agar data uji, antrean offline, void, serta konflik versi dapat diverifikasi end-to-end.

## Pemeriksaan terakhir — 18 Desember 2026

- `npx tsc --noEmit`: lolos.
- `npm run lint -- --no-warn-ignored`: lolos.
- `node --test tests/*.test.ts`: 8/8 berkas lolos.
- Build webpack production berhasil membuat 32 halaman; pemeriksaan tipe mandiri dijalankan terpisah karena keterbatasan stdout proses child dalam sandbox.
- `git diff --check`: lolos.
- Audit mencakup fuzzing dinamis lokal terbatas; `ffuf` tidak tersedia, sehingga dipakai harness HTTP Python. Cakupan dan batas skenario ada di bagian Hasil fuzzing lokal.
- Resolver rate limit memprioritaskan `CF-Connecting-IP`; validasi menguji nilai itu menang atas `X-Forwarded-For`. Penguncian origin hanya dapat dibuktikan pada deployment.
- Helper PII dipindahkan keluar dari modul route agar sesuai aturan ekspor Next.js.
- Skill Grim Prompter tidak tersedia lokal; runbook yang diwajibkan skill tersebut juga tidak ada. Panduan publik yang dirujuk: [code-auditor](https://www.skills.sh/openxintelligence/coding-agent-skills/code-auditor), [ffuf](https://www.skills.sh/aeondave/malskill/ffuf), dan [Grim Prompter threat model](https://github.com/jmanico/grim-prompter/blob/main/skills/threat-model/SKILL.md).

## Berkas terkait

- `src/lib/security/origin.ts`
- `src/lib/security/request-body.ts`
- `src/app/api/workspace/snapshot/route.ts`
- `src/app/api/locations/route.ts`
- `src/app/api/ai/chat/route.ts`
- `src/app/api/keuangan/export-xlsx/route.ts`

## Pemetaan alur dan celah besar

### 1. Penjualan kasir dan stok — prioritas tertinggi

**Alur saat ini**

1. `src/lib/store.tsx` tetap menghitung transaksi untuk respons UI dan pengalaman offline.
2. Snapshot ditulis ke `localStorage`, lalu `SupabaseSyncAdapter.sync()` mengirimkannya lewat `PUT /api/workspace/snapshot`.
3. Untuk kasir POS standar, API memakai katalog dan stok tersimpan untuk menghitung ulang penjualan, add-on, HPP, jurnal, dan mutasi stok sebelum menyimpan.

**Yang sudah terlindungi:** kasir tidak dapat mengganti konfigurasi menu dan keuangan pemilik melalui field yang dipertahankan server; transaksi lama tidak bisa diedit/dihapus bebas; void diberi batas waktu.

**Perbaikan terbaru:** untuk kasir POS standar, server kini memverifikasi add-on terhadap katalog tersimpan, menghitung ulang harga/HPP/pemakaian stok/jurnal penjualan, memeriksa sesi kasir aktif, membatasi jumlah item, menolak ID ganda, dan mengkanonisasi void beserta pemulihan stok. Transaksi lama tidak bisa diubah/hapus lewat snapshot.

**Yang sudah ditutup:** buka/tutup shift kasir dibentuk ulang di server dari stok, transaksi, dan ledger tersimpan; snapshot tidak lagi menentukan status atau ringkasan shift. Supabase memakai update bersyarat versi untuk mencegah overwrite. Record pertama dilindungi unique insert database; penyimpanan file lokal hanya untuk mode lokal/single-instance. Header IP tetap bergantung pada ingress tepercaya.

**Jalur lanjutan untuk mutasi stok dan konsistensi lintas perangkat**

1. Tambah endpoint transaksi yang menerima *perintah*, bukan snapshot: `checkout`, `void`, `purchase`, `opname`, `waste`.
2. Untuk checkout, klien mengirim ID menu, kuantitas, ID modifier, diskon, kanal, metode pembayaran, ID sesi, dan idempotency key. Server mengambil menu/resep/settings yang tersimpan, memvalidasi izin dan sesi aktif, lalu menghitung harga, HPP, jurnal, serta mutasi stok sendiri.
3. Simpan transaksi, jurnal, saldo stok, movement, dan kunci idempotensi dalam satu transaksi database. Dengan Supabase/Postgres, gunakan RPC/SQL transaction dan kunci baris workspace agar dua kasir bersamaan tidak kehilangan perubahan.
4. Untuk void, klien mengirim ID transaksi dan alasan. Server mengecek pembuat/izin dan jendela lima menit, lalu membuat pembalikan dan pengembalian stok dari ledger asli; jangan menerima nilai pembalikan dari browser.
5. Pertahankan UI dan antrean offline: antrekan menyimpan perintah yang belum terkirim. Saat online, kirim berurutan dengan idempotency key; server menjawab transaksi kanonis atau konflik yang perlu diselesaikan pengguna.
6. Migrasikan bertahap: endpoint baru berjalan dalam mode pembanding pada akun uji, cocokkan hasil server dengan hasil browser, kemudian aktifkan sebagai sumber kebenaran. Setelah itu, tolak perubahan transaksi kasir melalui `PUT` snapshot. Pertahankan `PUT` untuk perubahan konfigurasi owner atau impor yang mendapat validasi dan konfirmasi tersendiri.

### 2. Risiko sinkronisasi yang dapat menimpa data

`SupabaseSyncAdapter.pull()` tetap mengembalikan `null` untuk remote kosong atau kegagalan, tetapi kini adapter membedakan kesiapan koneksi dan menolak sinkronisasi jika pull gagal. PUT membawa `expectedUpdatedAt`; Supabase melakukan update bersyarat pada versi tersebut dan API mengembalikan 409 jika versi berubah.

**Catatan:** penyimpanan file lokal dan pembuatan record pertama masih perlu perlindungan compare-and-swap atomik jika menjalankan beberapa instance. Antrean offline juga perlu mekanisme retry/pemulihan setelah konflik yang jelas bagi pengguna.

### 3. Batas kegagalan Supabase

Workspace sekarang tidak jatuh ke file lokal jika Supabase yang sudah dikonfigurasi gagal. Sinkronisasi sesi juga menolak autentikasi saat refresh akun gagal. Mode lokal tanpa konfigurasi Supabase tetap tersedia.

**Sisa pengamanan deployment:** aplikasi memprioritaskan `CF-Connecting-IP`, tetapi tidak dapat membuktikan bahwa origin hanya menerima trafik Cloudflare. Batasi akses jaringan server ke tunnel/proxy dan aktifkan Redis rate limit produksi.

### 4. Kredensial email dan operasi akun

Aksi login/registrasi/reset sandi berjalan melalui Server Actions dan throttling; server action diperiksa dengan `getSession()` yang memuat akun aktif. Endpoint AI, ekspor, dan snapshot juga memeriksa sesi/role. Setelah perubahan sandi, timestamp akun membatalkan token lama.

**Sisa penguatan:** pendaftaran email duplikat dan baru sekarang diarahkan ke tampilan yang sama, tetapi durasi respons masih bisa berbeda karena insert Supabase dan pengiriman SMTP sinkron untuk pendaftaran baru. Gunakan outbox/queue agar waktu respons seragam. Perubahan akun tetap harus dikonfirmasi terhadap hasil persist Supabase.

## Prioritas tindak lanjut

1. **P1 deployment:** jalankan smoke test pada Supabase, Redis, SMTP, hCaptcha, dan domain produksi; pastikan origin hanya dapat dicapai melalui Cloudflare Tunnel/proxy.
2. **P1 data:** uji konflik snapshot, retry offline, dan dua kasir bersamaan di staging.
3. **P2 anti-enumeration:** pindahkan pengiriman verifikasi ke outbox agar waktu respons pendaftaran tidak memberi petunjuk apakah email telah terdaftar.
4. **Pembayaran:** tetap pencatatan saja sampai ada keputusan provider dan implementasi verifikasi webhook.

Migrasi langkah 1–3 harus dijalankan berurutan. URL lama `/api/workspace/snapshot` sekarang hanya menerima delta sebagai alias kompatibilitas, dan data offline tetap disimpan di cache browser sampai terkirim.

## Audit lanjutan: persistensi akun dan data usaha — 18 Desember 2026

### Temuan dan perubahan

- **Akun baru/perubahan akun:** jalur server membaca dan menulis `racik_accounts`. Password disimpan sebagai hash; script migrasi lokal hanya menyalin hash, bukan kata sandi. Akun demo dan akun yang sudah ada dilewati saat impor.
- **Akun lama di VPS:** akun yang sebelumnya hanya berada di `.racik-data/accounts.json` tidak otomatis masuk Supabase. Saat konfigurasi Supabase aktif, file itu bukan sumber akun. Ditambahkan `scripts/migrate-local-accounts-to-supabase.mjs` untuk impor satu kali secara insert-only; akun email duplikat tidak ditimpa.
- **Data usaha:** jalur aktif memakai `racik_read_workspace` dan `racik_apply_workspace_delta`; entitas bisnis ditulis ke tabel relasional. Data lokal browser/server tidak otomatis ikut SQL backfill.
- **Versi metadata kosong:** ditemukan kasus `businesses` sudah ada tetapi metadata versi belum dibuat. Loader sebelumnya mengganti versi `null` dengan waktu buatan, sehingga update pertama ditolak RPC. Loader kini mempertahankan `null`, dan RPC mengizinkan inisialisasi metadata dengan compare-and-swap.
- **Akses browser Supabase:** bridge kini mengaktifkan RLS dan mencabut grant `anon`/`authenticated` untuk tabel akun, usaha, transaksi, dan view laporan. Server memakai service role dari environment server.

### Hal yang perlu dikonfirmasi setelah deployment

1. SQL bridge belum dijalankan dari lingkungan ini. Periksa bahwa RPC ada, RLS aktif, dan hitungan tabel cocok di project Supabase yang dipakai aplikasi.
2. Jika akun hanya tersimpan pada file VPS lama, jalankan importer dari server dengan file sumber yang benar. Jangan hapus file sumber sebelum akun terpilih berhasil login.
3. Untuk data usaha yang hanya ada di `localStorage`, buka perangkat sumber setelah SQL bridge dan aplikasi baru aktif; pastikan sinkronisasi berhasil sebelum membersihkan cache browser.
4. Jalur kompatibilitas `/api/workspace/snapshot` masih ada untuk klien lama, tetapi menerima format delta dan tidak membaca/menulis tabel `racik_workspaces`.

Pemeriksaan kode dilakukan secara statis dan `git diff --check` bersih. Pengujian koneksi, RPC, grants, RLS, serta data aktual harus dilakukan pada project Supabase deployment.
