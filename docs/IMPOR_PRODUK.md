# Impor produk dari CSV

Untuk memasukkan banyak produk sekaligus tanpa mengetik satu per satu di panel.
Skrip ini hanya menyimpan data di database toko. Ia **tidak** menghubungi Digiflazz dan **tidak**
menyalakan pengiriman otomatis.

## 1. Siapkan file

Buka `docs/contoh-produk.csv` di Excel atau Google Sheets, ganti isinya, lalu simpan sebagai
**CSV UTF-8**. Satu baris = satu nominal.

| Kolom | Isi | Wajib |
|---|---|---|
| `kategori` | Nama kategori, misalnya `Mobile Legends` | ya |
| `produk` | Nama produk | ya |
| `nominal` | Nama nominal, misalnya `86 Diamonds` | ya |
| `modal` | Harga modal. Angka saja, tanpa titik ribuan (`19000` atau `19000.50`) | ya |
| `jual` | Harga jual. Aturan sama, dan tidak boleh di bawah modal | ya |
| `sku` | Kode SKU provider untuk nominal ini (Digiflazz, atau Melo dengan `--provider MELO`). Boleh kosong | tidak |
| `isian` | Data yang diminta dari pembeli, dipisah `+`. Pilihan: `userId`, `zoneId`, `phone`, `destination`, `voucherCode` | ya untuk produk baru |

Kode SKU diambil dari akun provider kamu sendiri. Contoh di file hanya contoh.
SKU yang sama boleh dipakai di provider berbeda, tetapi tidak dua kali di provider yang sama.

## 2. Pratinjau (tidak menyimpan apa pun)

```
cd backend
node --env-file=.env scripts/import-products.js ../docs/produk-saya.csv
```

Skrip menampilkan jumlah kategori, produk, dan variant baru, berapa yang dilewati karena sudah ada,
dan baris yang bermasalah beserta nomor barisnya. Harga tidak dicetak.

## 3. Simpan

```
node --env-file=.env scripts/import-products.js ../docs/produk-saya.csv --apply
```

- Semua atau tidak sama sekali: kalau ada satu baris salah, tidak ada yang tersimpan.
- Yang sudah ada (produk dan nominal yang sama) **dilewati**, harganya tidak diubah.
- Yang baru langsung **aktif**. Tambahkan `--draft` supaya semuanya nonaktif dulu.
- Tambahkan `--provider MELO` kalau kolom `sku` berisi kode SKU Melo (bawaan: Digiflazz).
- Semua produk baru berstatus **MANUAL**. Pengiriman otomatis dinyalakan per produk lewat menu Digiflazz
  di panel, setelah SKU-nya kamu uji.
- Hasilnya tercatat di log aktivitas (`product.import`).

Arahkan `.env` ke database yang benar sebelum `--apply`. Di VPS, lakukan backup dulu (lihat DEPLOYMENT.md).
