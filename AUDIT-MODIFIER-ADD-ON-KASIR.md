# Raciku — Audit dan usulan Modifier & Add-on Kasir

**Status** • Bahan diskusi, belum diimplementasikan  
**Tanggal audit** • 17 Desember 2026  
**Cakupan** • Menu & Resep, Kasir, stok, HPP, struk, riwayat, laporan, dan transaksi offline

## Ringkasan untuk diskusi

Pelanggan bisa memesan dua kopi yang sama dengan tingkat gula, es, dan topping berbeda. Saat ini kasir bisa mengetik permintaan dalam catatan, tetapi keranjang menggabungkan pesanan berdasarkan ID menu. Akibatnya, kasir tidak bisa menyimpan dua kombinasi berbeda sebagai dua baris untuk menu yang sama.

**Usulan utama** adalah membuat grup pilihan sekali di Menu & Resep, lalu menggunakannya pada semua menu, kategori tertentu, atau menu pilihan. Saat bertransaksi, kasir memilih opsi per baris pesanan. Menu tanpa pilihan tambahan tetap langsung masuk keranjang.

Keputusan terpenting sebelum implementasi adalah cara membedakan pesanan, kapan kasir perlu membuka pilihan, dan bagaimana setiap pilihan memengaruhi harga serta bahan.

## 1. Contoh pesanan

Semua nominal dan takaran di dokumen ini merupakan ilustrasi.

| Pesanan | Gula | Es | Topping | Jumlah | Total |
| --- | --- | --- | --- | ---: | ---: |
| Es Kopi Susu | Less Sugar | Normal Ice | Extra Cream (+Rp5.000) | 1 | Rp27.000 |
| Es Kopi Susu | Normal Sugar | Less Ice | Tanpa topping | 1 | Rp22.000 |
| **Subtotal** | | | | **2** | **Rp49.000** |

Kedua baris harus bisa diubah atau dihapus secara terpisah. Jika pelanggan menambah satu kopi dengan pilihan dan catatan persis seperti baris pertama, jumlah baris pertama menjadi dua. Subtotal menjadi **Rp76.000**.

## 2. Temuan audit sistem saat ini

Audit dilakukan dengan membaca kode. Skenario di bagian pengujian masih berupa rencana. Belum ada pengujian transaksi dengan add-on atau verifikasi sinkronisasi ke server.

| Area | Temuan | Dampak terhadap fitur |
| --- | --- | --- |
| Keranjang | Item memuat ID menu, jumlah, dan satu catatan. Tambah, ubah jumlah, ubah catatan, dan hapus memakai ID menu. | Dua pesanan berbeda untuk satu menu tergabung. Semua aksi perlu menargetkan baris yang tepat. |
| Harga dan pembayaran | Kasir menghitung subtotal dari harga menu dikali jumlah. Pencatatan penjualan menghitungnya kembali dari harga satuan item transaksi. | Kedua perhitungan harus sepakat tentang biaya tambahan sebelum diskon dan biaya pembayaran. |
| Stok dan HPP | Pratinjau kebutuhan bahan di kasir dan pengurangan stok saat penjualan menggunakan resep menu. | Keduanya perlu memperhitungkan bahan tambahan atau perubahan takaran secara konsisten. |
| Struk dan riwayat | Struk mendukung catatan. Ringkasan transaksi kasir menampilkan jumlah dan nama menu. | Pilihan, harga, dan catatan perlu tetap bisa dibedakan setelah transaksi selesai. |
| Penyimpanan | Data item penjualan memuat harga, HPP, dan catatan. Pembacaan data belum memetakan daftar modifier. | Pilihan harus tetap ada setelah muat ulang. Transaksi lama tanpa pilihan harus tetap terbaca. |
| Void dan offline | Void memulihkan stok dari riwayat pergerakan. Transaksi offline masuk antrean. | Pergerakan bahan tambahan harus tercatat. Rincian pilihan perlu bertahan ketika transaksi disinkronkan. |

### Rujukan kode

- [Halaman Kasir](src/app/(app)/kasir/page.tsx) — struktur keranjang, penambahan menu, jumlah, catatan, estimasi bahan, dan checkout.
- [Pencatatan transaksi](src/lib/store.tsx) — SaleInput, recordSale, antrean offline, jurnal, dan voidSale.
- [Mesin persediaan](src/lib/engines/inventory.ts) — deductStockForSale dan restoreStockForVoid.
- [Tipe transaksi](src/types/racik.ts) dan [pembacaan data](src/lib/repository.ts) — informasi yang disimpan dan dimuat kembali per item.
- [Struk](src/lib/receipt.ts) — nama, jumlah, harga satuan, total, dan catatan.

## 3. Usulan pengelolaan pilihan

Tambahkan tab **Modifier & Add-on** di Menu & Resep. Pemilik membuat grup, menentukan aturan, lalu menghubungkannya ke menu. Halaman tambah dan edit menu cukup menyediakan pemilih grup yang sudah ada.

| Contoh grup | Pilihan | Aturan awal yang diusulkan |
| --- | --- | --- |
| Tingkat gula | Normal Sugar, Less Sugar, Tanpa Gula | Pilih satu, bawaan Normal Sugar |
| Tingkat es | Normal Ice, Less Ice, Tanpa Es | Pilih satu, bawaan Normal Ice |
| Topping | Extra Cream, Boba, Jelly | Opsional, boleh beberapa |
| Ukuran | Medium, Large | Pilih satu, harga dapat berbeda |

Setiap grup memiliki nama, status aktif, batas pilihan, pilihan bawaan, dan cakupan. Setiap opsi memiliki nama, tambahan harga yang bisa nol, serta pengaturan bahan jika diperlukan.

**Cakupan yang diusulkan**

- Semua menu untuk pilihan umum seperti tambahan kemasan.
- Kategori tertentu untuk pilihan seperti tingkat gula pada minuman.
- Menu tertentu untuk pilihan seperti Extra Shot pada kopi.

Jika satu grup berlaku lewat kategori sekaligus menu, tampilkan hanya sekali. Sediakan pengecualian bila satu menu dalam kategori tidak mendukung grup tersebut.

## 4. Usulan alur kasir

1. Kasir memilih menu. Jika tidak ada grup aktif, menu langsung masuk keranjang.
2. Jika ada grup aktif, tampilkan pilihan beserta harga dasar, pilihan bawaan, dan penanda wajib atau opsional.
3. Gunakan tombol pilihan tunggal untuk gula dan es serta kotak centang untuk beberapa topping. Tampilkan batas pilihan sebelum kasir memilih.
4. Perbarui total saat pilihan atau jumlah berubah. Tombol tambah tetap terlihat saat isi modal digulir.
5. Tampilkan ringkasan pilihan dan tombol **Ubah pilihan** pada setiap baris keranjang. Pertahankan kolom catatan bebas untuk permintaan khusus.
6. Saat pembayaran, simpan rincian pilihan dan harga yang berlaku. Tampilkan kembali pada struk dan riwayat.

### Sketsa modal

```text
Es Kopi Susu                           ×
Harga dasar                     Rp22.000

Tingkat gula · Pilih satu
( ) Normal   (●) Less Sugar   ( ) Tanpa

Tingkat es · Pilih satu
(●) Normal   ( ) Less Ice     ( ) Tanpa

Topping · Opsional
[x] Extra Cream                 +Rp5.000
[ ] Boba                        +Rp3.000
[ ] Extra Shot                  +Rp7.000

Catatan tambahan
[ Sedotan dipisah                     ]

[ −  1  + ]        [ Tambah · Rp27.000 ]
```

Klik di luar modal tidak menghapus isian. Jika kasir sudah mengubah pilihan, tombol tutup, Batal, dan Esc meminta konfirmasi sebelum perubahan dibuang.

### Aturan keranjang

| Situasi | Perilaku yang disarankan |
| --- | --- |
| Menu, pilihan, jumlah tiap topping, dan catatan sama | Gabungkan jumlah, meski urutan memilih topping berbeda. |
| Salah satu pilihan atau catatan berbeda | Buat baris terpisah. |
| Tiga kopi, hanya satu memakai cream | Simpan dua kopi biasa dan satu kopi dengan cream. |
| Kasir mengubah satu dari beberapa porsi | Sediakan cara memisahkan satu porsi sebelum mengubah pilihannya. |
| Harga atau ketersediaan berubah sebelum pembayaran | Tampilkan perubahan dan minta kasir meninjau ulang sebelum melanjutkan. |

Gunakan ID baris untuk mengubah dan menghapus pesanan. Gunakan kombinasi menu, pilihan, dan catatan untuk menentukan apakah dua baris boleh digabung. Angka di kartu menu tetap menjumlahkan semua variasi menu tersebut.

## 5. Harga, stok, dan HPP

Pisahkan harga jual dari dampak bahan. Pilihan gratis seperti Less Sugar bisa mengubah resep, sedangkan pilihan berbayar bisa saja berupa layanan tanpa bahan.

| Mode bahan | Contoh | Dampak |
| --- | --- | --- |
| Instruksi saja | Normal Ice | Dicetak pada pesanan tanpa mengubah stok atau HPP. |
| Tambah bahan | Extra Cream | Menambah pemakaian cream dan HPP per porsi. |
| Sesuaikan resep | Less Sugar | Mengurangi gula dari takaran resep dasar sesuai aturan pemilik. |

**Contoh per porsi** dengan tambahan 20 ml whipping cream.

| Komponen | Harga jual | HPP | Laba kotor |
| --- | ---: | ---: | ---: |
| Es Kopi Susu | Rp22.000 | Rp9.000 | Rp13.000 |
| Extra Cream | Rp5.000 | Rp2.000 | Rp3.000 |
| **Total** | **Rp27.000** | **Rp11.000** | **Rp16.000** |

Dua porsi dengan pilihan tersebut memakai 40 ml cream. Jika transaksi di-void, sistem harus mengembalikan 40 ml berdasarkan pergerakan saat penjualan, walaupun takaran resep sudah berubah.

Untuk pesanan yang sudah selesai, simpan nama pilihan, harga tambahan, jumlah, serta biaya yang berlaku saat transaksi. Perubahan katalog di kemudian hari tidak boleh mengubah struk lama, omzet, atau HPP historis.

## 6. Rekomendasi tahap pengerjaan

1. **Katalog dan data.** Definisikan grup, opsi, cakupan, hak akses, dan cara membaca transaksi lama.
2. **Kasir.** Buat pemilih opsi bersama, identitas baris, aturan penggabungan, dan perhitungan harga.
3. **Transaksi.** Hubungkan pembayaran, struk, riwayat, penyimpanan, dan sinkronisasi offline.
4. **Persediaan dan laporan.** Samakan perhitungan bahan di pratinjau dan transaksi. Verifikasi HPP, laba, jurnal, dan void.
5. **Uji sebelum rilis.** Mulai dengan pilihan tunggal, pilihan ganda, dan tambahan bahan per porsi. Penyesuaian resep seperti pengurangan gula dapat menyusul jika aturan takarannya belum disepakati.

Untuk menjaga kode tetap DRY, gunakan satu sumber aturan harga dan kebutuhan bahan, satu komponen pemilih untuk tambah maupun edit, serta mekanisme perlindungan modal yang sudah tersedia.

## 7. Skenario penerimaan

- [ ] Menu tanpa modifier tetap dapat dipesan dengan satu klik.
- [ ] Dua pesanan pada contoh awal menghasilkan dua baris dan subtotal Rp49.000.
- [ ] Mengubah jumlah atau menghapus satu baris tidak mengubah variasi lain.
- [ ] Pilihan wajib, batas topping, dan pilihan bawaan berfungsi di desktop dan ponsel.
- [ ] Klik di luar modal dan pembatalan konfirmasi tidak menghapus isian.
- [ ] Total keranjang, pembayaran, struk, riwayat, dan laporan konsisten setelah diskon.
- [ ] Bahan tambahan mengurangi stok sesuai jumlah. Void memulihkannya tepat sekali.
- [ ] Topping habis dan pilihan yang dinonaktifkan ditangani sesuai kebijakan yang disepakati.
- [ ] Transaksi offline tetap lengkap setelah sinkronisasi tanpa transaksi ganda.
- [ ] Perubahan harga atau penghapusan opsi tidak mengubah transaksi lama.

## 8. Lembar keputusan bersama

Kolom terakhir dapat diisi saat diskusi. Rekomendasi awal belum menjadi keputusan final.

| Pertanyaan | Rekomendasi awal | Keputusan tim |
| --- | --- | --- |
| Siapa yang boleh membuat pilihan dan mengatur harga? | Pemilik melalui Menu & Resep. Kasir memilih opsi yang tersedia. | Belum diputuskan |
| Kapan modal muncul? | Otomatis untuk menu dengan grup aktif. | Belum diputuskan |
| Apakah pilihan wajib boleh langsung terisi? | Ya untuk standar seperti gula normal. Tanpa bawaan jika harus ditanyakan. | Belum diputuskan |
| Apakah topping yang sama boleh ditambah dua kali? | Atur batas per opsi. Bawaan satu per porsi. | Belum diputuskan |
| Bagaimana jika stok topping habis? | Bedakan stok sistem yang kurang dari opsi yang sengaja dinonaktifkan. Sepakati kapan penjualan diblokir. | Belum diputuskan |
| Apakah Less Sugar langsung mengurangi stok gula? | Awali sebagai instruksi. Aktifkan penyesuaian setelah takaran disepakati. | Belum diputuskan |
| Apakah penjualan topping perlu laporan terpisah? | Simpan rincian sejak awal agar laporan dapat dikembangkan tanpa kehilangan histori. | Belum diputuskan |
