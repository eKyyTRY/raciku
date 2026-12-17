# Konfigurasi autentikasi production

Isi environment di dashboard hosting. Jangan commit `.env` yang berisi nilai asli.

## Environment yang wajib

- `RACIK_PUBLIC_URL=https://domain-aplikasi-anda`
- `SESSION_SECRET`: buat dengan `openssl rand -hex 32`
- `SUPABASE_URL` dan `SUPABASE_SECRET_KEY` (atau `SUPABASE_SERVICE_ROLE_KEY` untuk key lama)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY` dan `TURNSTILE_SECRET_KEY`
- `UPSTASH_REDIS_REST_URL` dan `UPSTASH_REDIS_REST_TOKEN` untuk pembatasan lintas instance

Untuk SMTP port 587, gunakan `SMTP_SECURE=false` agar koneksi memakai STARTTLS. Untuk port 465, gunakan `SMTP_SECURE=true`. Pastikan alamat `SMTP_FROM` sudah diizinkan oleh penyedia email.

Buat widget Turnstile untuk hostname production dan pasangkan site key publik serta secret key server. Server memeriksa token ke Siteverify sebelum login, pendaftaran, permintaan reset, dan penyimpanan kata sandi baru. Token yang sudah dipakai atau kedaluwarsa harus diganti dengan tantangan baru.

Pendaftaran mengirim kode aktivasi enam digit melalui SMTP. Kode berlaku 10 menit dan akun baru baru dapat masuk setelah email diverifikasi. Kirim ulang kode dan tautan reset dibatasi minimal satu menit per email dan maksimal lima kali sehari. Percobaan memasukkan kode juga dibatasi. Reset kata sandi mengirim tautan sekali pakai yang berlaku 30 menit. Email memakai tampilan Raciku dengan tombol utama dan versi teks biasa.

Terapkan migrasi terbaru `supabase/schema.sql`; tabel `racik_accounts` memerlukan kolom status verifikasi dan hash kode. Upstash Redis wajib di production agar cooldown dan kuota berbagi antar-instance. Jika SMTP gagal, akun tetap menunggu verifikasi dan pengguna dapat meminta kode baru setelah cooldown.

`NODE_ENV=production` membuat autentikasi fail closed bila konfigurasi wajib belum ada. Anda juga dapat mengatur `RACIK_REQUIRE_PROD_SECRETS=true` untuk memaksa mode ini pada environment lain. Setelah deployment, buka `/api/health`; status menjadi `ok` setelah secret sesi, Supabase, SMTP, Turnstile, dan Upstash Redis terkonfigurasi. Untuk local development, Turnstile boleh tidak diatur.
