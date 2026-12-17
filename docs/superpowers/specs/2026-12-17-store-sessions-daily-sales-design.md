# Desain Fitur: Buka & Tutup Toko (Sesi Harian) + Penjualan Harian

**Tanggal:** 17 Desember 2026  
**Status:** Menunggu persetujuan sebelum implementasi  

## 1. Tujuan & Alasan
Memberikan batas operasional harian (shift) yang jelas pada Raciku dengan alur:
`Buka Toko → Konfirmasi Stok Awal (cepat) → Transaksi Kasir → Tutup Toko → Ringkasan Pendapatan & Stok`

Sekaligus menambahkan tampilan **penjualan harian (`Hari Ini`)** di **Dashboard**, **Laporan Penjualan**, dan **Keuangan**, serta tabel **Riwayat Sesi Toko** (bergaya *Daftar Menu* dengan pencarian, filter, urutkan, dan pagination).

## 2. Batasan Utama (Goals, Non-Goals, Anti-Goals)
- **Goals:**
  - Kasir terkunci (tidak bisa bayar/checkout) selama toko berstatus **Tutup** (Opsi A).
  - Konfirmasi stok saat **Buka Toko** bersifat cepat (1–2 klik): menampilkan stok sistem saat ini, staf cukup meninjau, boleh menandai bahan yang perlu perhatian atau menulis catatan singkat, lalu klik **Konfirmasi & Buka Toko**.
  - Mendukung **multi-shift per hari** (`Shift 1`, `Shift 2`, dst. per tanggal WIB/Asia Jakarta).
  - Pemilik maupun Kasir dapat membuka & menutup sesi toko, dengan isolasi RBAC:
    - **Kasir** melihat ringkasan operasional (total omzet kotor/bersih, jumlah struk, rincian metode bayar, saluran jualan, dan perbandingan stok awal–terpakai–akhir sesi), **tanpa HPP/margin/laba bersih**.
    - **Pemilik** melihat ringkasan penuh termasuk HPP dan estimasi laba kotor sesi.
  - Snapshot stok awal & akhir disimpan di **memori sesi (`storeSessions`)**, **bukan** di `stockMovements` (log mutasi stok utama) dan **tidak** membuat jurnal akuntansi tambahan.
  - Pemakaian bahan saat transaksi di Kasir tetap terintegrasi langsung memotong stok utama (Moving Weighted Average) seperti sekarang.
  - Filter **`Hari Ini`** tersedia di **Dashboard**, **Laporan Penjualan**, dan **Keuangan**.
- **Non-Goals:**
  - Tidak mengubah metode perhitungan Moving Weighted Average atau jurnal ganda SAK EMKM.
  - Tidak memaksa input angka opname fisik satu per satu saat buka toko.
- **Anti-Goals (yang tidak boleh terjadi):**
  - Transaksi dobel atau pemotongan stok dobel saat multi-shift dalam satu hari.
  - Kebocoran angka HPP/laba bersih ke akun Kasir pada ringkasan tutup toko maupun riwayat sesi.
  - Menambah item menu baru di Sidebar.

## 3. Pendekatan yang Dipertimbangkan
1. **Pendekatan 1 — Terintegrasi di Kasir + Indikator Topbar + Log Sesi di Laporan *(Dipilih)***
   - Kontrol Buka/Tutup langsung di halaman Kasir, status ringkas di Topbar, tabel Riwayat Sesi di Laporan Penjualan, dan filter `Hari Ini` di Dashboard, Laporan, dan Keuangan.
   - *Alasan dipilih:* Sidebar tetap ringkas, kasir tidak perlu pindah halaman setiap awal/akhir shift, dan seluruh riwayat sesi tetap punya ruang lega untuk pencarian & pagination.
2. **Pendekatan 2 — Menu Sidebar Baru Khusus "Sesi Toko"**
   - *Trade-off:* Menambah kepadatan navigasi dan menambah langkah pindah halaman bagi kasir setiap kali mulai/selesai jaga.

## 4. Rancangan Data & Integrasi Stok/Keuangan
### 4.1 Entitas Baru `StoreSession` (disimpan di `StoreSnapshot.storeSessions`)
- `id`: ID unik sesi (`ses-...`)
- `dateKey`: Tanggal WIB (`YYYY-MM-DD`, mis. `2026-12-17`)
- `shiftNumber`: Urutan shift di tanggal tersebut (`1`, `2`, ...)
- `status`: `"open" | "closed"`
- `openedAt`, `openedByEmail`, `openedByName`, `openingNote?`
- `closedAt?`, `closedByEmail?`, `closedByName?`, `closingNote?`
- `openingStock`: Array snapshot `{ ingredientId, name, usageUnit, stockQty, flagged?: boolean, note?: string }` — **hanya memori sesi, tidak masuk `stockMovements`**.
- `closingStock?`: Array snapshot saat tutup `{ ingredientId, name, usageUnit, openingQty, usedInSalesQty, otherDeltaQty, closingQty }`
  - `usedInSalesQty`: Dihitung dari mutasi stok `"pakai"` & `"void_restore"` milik transaksi yang tertaut ke `sessionId` ini (terintegrasi 1:1 dengan stok utama!).
  - `otherDeltaQty`: Selisih dari belanja/opname/waste di tengah sesi (jika ada), ditampilkan terpisah agar angka `openingQty - usedInSalesQty + otherDeltaQty = closingQty` selalu cocok dan transparan!
- `summary?`: Ringkasan tersimpan saat tutup toko (`saleCount`, `voidedCount`, `unitsSold`, `grossRevenue`, `discountTotal`, `netRevenue`, `mdrTotal`, `netCashIn`, `byPayment`, `byChannel`, `cogsTotal`, `grossProfit`).

### 4.2 Tautan pada `SaleRecord`
- Menambah field opsional `sessionId?: string` pada `SaleRecord`.
- Saat checkout di Kasir, `sessionId` otomatis diisi dengan ID sesi aktif (`open`).
- Pembatalan (`voidSale`) pada transaksi dalam sesi otomatis mengurangi omzet sesi dan mengembalikan `usedInSalesQty` sesi.
- Hanya **1 sesi** yang boleh berstatus `"open"` dalam satu waktu.

### 4.3 Keamanan & Sinkronisasi Kasir (`enforceCashierWriteScope`)
- Memperbarui guard sinkronisasi server (`src/lib/security/workspace-store.ts`) agar akun **Kasir** yang memiliki izin `posCheckout` diperbolehkan menambah/menutup `storeSessions` (hanya operasi sah: membuka sesi baru saat tidak ada sesi aktif, atau menutup sesi aktif), tanpa membuka celah untuk mengubah saldo/pengaturan keuangan lain.

### 4.4 Mode Demo
- Snapshot demo (`buildDemoSnapshot`) menyertakan beberapa sesi tertutup yang realistis untuk hari-hari sebelumnya + 1 sesi aktif hari ini (sehingga pengunjung demo bisa langsung mencoba transaksi Kasir, melihat Riwayat Sesi, maupun menekan Tutup Toko).

## 5. Rancangan Tampilan (UI/UX)
1. **Topbar (`src/components/topbar.tsx`)**
   - Badge status ringkas (`Toko Buka · Shift 1` hijau lembut / `Toko Tutup` abu hangat) yang mengarah langsung ke `/kasir`.
2. **Halaman Kasir (`src/app/(app)/kasir/page.tsx`)**
   - **Saat Toko Tutup:** Banner/panel jelas di atas & panel bayar terkunci (`disabled`) dengan tombol utama **Buka Toko**.
   - **Modal Konfirmasi Stok (Buka Toko):** Daftar bahan dari stok utama beserta jumlah stok saat ini; staf bisa menandai bahan yang perlu dicek atau menambah catatan pembuka singkat, lalu klik **Konfirmasi & Buka Toko**.
   - **Saat Toko Buka:** Bar status shift aktif (`Shift 1 · Dibuka 08:00 oleh Budi · 12 transaksi`) + tombol **Tutup Toko**.
   - **Modal Tutup Toko & Ringkasan:** Catatan penutup opsional → konfirmasi tutup → tampil **Ringkasan Sesi** berisi:
     - Ringkasan Pendapatan (Jumlah transaksi, omzet bersih, rincian metode bayar Tunai/QRIS/Transfer/Kartu, saluran jualan; khusus Pemilik ditambah HPP & laba kotor).
     - Ringkasan Stok Sesi (tabel: Bahan | Stok Awal | Terpakai Transaksi | Perubahan Lain | Sisa Akhir) + tombol pintasan ke Opname jika ada bahan yang ditandai.
3. **Tabel Riwayat Sesi Toko di Laporan Penjualan (`src/app/(app)/laporan/page.tsx`)**
   - Mengikuti persis komponen visual *Daftar Menu*:
     - Header kiri: `Riwayat Sesi Toko`
     - Kontrol kanan: input pencarian (`Cari tanggal, staf, catatan...`), dropdown periode (`Semua`, `Hari Ini`, `7 Hari`, `30 Hari`), tombol `Urutkan` (`Terbaru`, `Omzet tertinggi`), tombol `Status` (`Semua`, `Sedang Buka`, `Selesai`).
     - Kolom tabel: `Sesi & Tanggal`, `Penanggung Jawab`, `Transaksi`, `Pendapatan`, `Bahan Terpakai`, `Status`, `Aksi` (ikon lihat ringkasan lengkap).
     - Footer pagination: `Menampilkan 1–6 dari N sesi` + navigasi halaman `< 1 >`.
4. **Filter Harian (`Hari Ini`)**
   - Menambahkan opsi `"today"` (`Hari Ini`) pada kontrol periode di:
     - **Dashboard** (`Hari Ini | 7 Hari | 30 Hari`)
     - **Laporan Penjualan** (`Hari Ini | 7 Hari | 30 Hari | Semua`)
     - **Keuangan** (`Hari Ini | 7 Hari | 30 Hari | Bulan Ini | Semua`)
   - Menggunakan tanggal WIB aktif (atau tanggal transaksi terakhir pada mode demo) sehingga angka harian langsung akurat dan konsisten di ketiga halaman.

## 6. Verifikasi yang Akan Dijalankan
- Unit test (Vitest / Node test): aturan buka–tutup sesi, multi-shift dalam 1 hari, pemakaian stok sesi tanpa entri `stockMovements` baru, efek `voidSale`, dan `enforceCashierWriteScope` untuk Kasir.
- `npx tsc --noEmit`, `npx eslint`, dan `npm run build`.
- Verifikasi visual & klik langsung di browser **Brave** (aliran lengkap: Kasir terkunci → Buka Toko & konfirmasi stok → Transaksi → Tutup Toko & cek ringkasan → Cek Riwayat Sesi dengan search/filter/pagination di Laporan → Cek filter `Hari Ini` di Dashboard, Laporan, dan Keuangan).
