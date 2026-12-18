# Migrasi data Racik ke tabel Supabase

Bridge ini menyimpan data aktif pada tabel relasional. Aplikasi mengirim perubahan entitas ke `/api/workspace`; RPC menerapkan perubahan itu di dalam transaksi database dan memeriksa versi workspace untuk mencegah perangkat menimpa perubahan yang lebih baru. `racik_workspaces.snapshot` dipakai hanya untuk migrasi lama/backfill, bukan jalur aktif setelah cutover. URL lama `/api/workspace/snapshot` tetap tersedia sementara sebagai pengarah kompatibilitas dan menjalankan handler delta yang sama.

## Urutan aman

1. Pastikan `schema.sql` dan `policies.sql` sudah diterapkan pada project Supabase yang benar. Backup database sebelum lanjut.
2. Buka `relational-workspace-bridge.sql` di SQL Editor Supabase, periksa project yang aktif, lalu jalankan seluruh file. File ini menambah RPC delta dan melepas trigger sinkronisasi snapshot lama; tabel serta baris arsip tidak dihapus.
3. Sebelum deploy, periksa apakah data relasional sudah ada. Jalankan `select count(*) from public.racik_workspaces;` dan periksa juga jumlah baris `businesses`/`menus` untuk workspace terkait. Jalankan `select public.racik_backfill_workspace_rows();` hanya jika arsip lama memang sumber data yang ingin dipertahankan. Fungsi melewati workspace yang sudah memiliki metadata atau entitas Racik relasional; baris bisnis kosong tidak menghalangi backfill. Jalankan sekali sebelum aplikasi baru dipakai.
4. Deploy/restart aplikasi dengan `SUPABASE_URL` dan service role key hanya di environment server. Jangan masukkan service role key ke `NEXT_PUBLIC_*` atau browser.
5. Masuk dari perangkat yang berisi data, tunggu sinkronisasi selesai, lalu pastikan menu/bahan tampil di perangkat lain.

Data yang hanya tersimpan di `localStorage` browser tidak bisa diambil oleh SQL migration. Pastikan perangkat sumber online dan buka aplikasi setelah migration aktif; aplikasi akan mengirim data lokal saat server mengonfirmasi workspace Supabase masih kosong. Jangan hapus data browser perangkat itu sampai sinkronisasi berhasil dan jumlah baris di pemeriksaan SQL cocok.

Jangan jalankan `seed.sql` untuk memindahkan akun Racik. Seed tersebut ditujukan untuk Supabase Auth, sedangkan akun Racik memakai tabel akun tersendiri. Akun baru dan perubahan akun kini ditulis langsung ke `racik_accounts`. Akun lama yang hanya berada di `.racik-data/accounts.json` tidak diimpor otomatis saat Supabase diaktifkan. Untuk migrasi satu kali, salin file lama ke server baru, backup file itu, lalu jalankan `node --env-file=.env.local scripts/migrate-local-accounts-to-supabase.mjs` dari root project. Script hanya memasukkan akun non-demo; email yang sudah ada dilewati tanpa ditimpa. Periksa jumlah hasil impor dan login akun terpilih sebelum menghapus atau memindahkan file lokal.

## Pemeriksaan setelah sinkronisasi

Ganti nilai `workspace_key` dengan workspace yang ingin diperiksa:

Periksa akun tersimpan tanpa menampilkan hash kata sandi:

```sql
select email, workspace_key, role, plan, active, email_verified_at
from public.racik_accounts
where workspace_key = lower(trim('GANTI_DENGAN_WORKSPACE_KEY'));
```

Pastikan tabel sensitif memakai RLS dan tidak dapat dibaca role browser:

```sql
select
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  has_table_privilege('anon', c.oid, 'select') as anon_can_select,
  has_table_privilege('authenticated', c.oid, 'select') as authenticated_can_select
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('racik_accounts', 'racik_workspaces', 'businesses', 'menus', 'ingredients', 'sales');
```

Setelah memasang bridge terbaru, uji penggabungan perubahan kecil. Hasilnya harus berupa array dengan `audit-menu`:

```sql
select public.racik_merge_workspace_delta(
  '{"settings":{},"menus":[],"recipes":{}}'::jsonb,
  '{"collections":{"menus":{"upsert":[{"id":"audit-menu"}],"deleteIds":[]}}}'::jsonb
)->'menus' as merged_menus;
```

```sql
select
  b.workspace_key,
  (select count(*) from public.menus m where m.business_id = b.id and m.racik_app_id is not null) as menus,
  (select count(*) from public.ingredients i where i.business_id = b.id and i.racik_app_id is not null) as ingredients,
  (select count(*) from public.sales s where s.business_id = b.id and s.racik_app_id is not null) as sales,
  (select count(*) from public.purchases p where p.business_id = b.id and p.racik_app_id is not null) as purchases,
  (select count(*) from public.journal_entries j where j.business_id = b.id and j.racik_app_id is not null) as journal_entries
from public.businesses b
where b.workspace_key = lower(trim('GANTI_DENGAN_WORKSPACE_KEY'));
```

Lalu cek fungsi baca relasional. Data yang dikembalikan dirakit dari tabel untuk ditampilkan aplikasi, tidak disimpan sebagai satu kolom JSON:

```sql
select public.racik_read_workspace(lower(trim('GANTI_DENGAN_WORKSPACE_KEY')));
```

Semua perubahan aplikasi tetap melewati endpoint server; browser tidak mengakses tabel atau service role key secara langsung. Jangan hapus tabel lama sebelum backfill diverifikasi dan semua perangkat menjalankan versi baru. Setelah cutover, endpoint tidak lagi membaca atau menulis `racik_workspaces`. Aplikasi merakit data dari tabel di memori untuk kebutuhan layar dan validasi; data itu tidak disimpan kembali sebagai satu snapshot workspace.
