# Provider Melo H2H

Melo H2H adalah provider **tambahan**. Digiflazz tetap berjalan seperti biasa.

## Aturan dasar

- Satu nominal (variant) hanya boleh dipetakan ke **satu** provider. Mau pindah provider: hapus pemetaan lama dulu.
- Produk baru tetap **MANUAL** sampai kamu mengubahnya sendiri ke AUTOMATIC.
- Kunci API tidak pernah dikirim ke frontend dan tidak dicatat di log.

## Pengaturan di `backend/.env`

| Nama | Isi |
|---|---|
| `MELO_MODE` | `mock` (tanpa koneksi, bawaan), `sandbox` (koneksi asli ke Melo, saldo tidak terpotong), atau `live` |
| `MELO_API_KEY` | API Key dari dashboard Melo (menu API Credentials, tombol Rotate Keys) |
| `MELO_SECRET_KEY` | Secret Key dari modal yang sama |
| `MELO_WEBHOOK_SECRET` | Webhook Secret dari modal yang sama |
| `MELO_BASE_URL` | Boleh dikosongkan. Bawaan: `https://api.melostore.id/api/v1/h2h` |
| `MELO_LOW_BALANCE` | Batas peringatan saldo rendah. Bawaan: 100000 |

Ketiga kunci hanya ditampilkan **sekali** oleh Melo. Rotate Keys berikutnya mengganti ketiganya.

## Kapan pesanan boleh dikirim lewat Melo

- Mode `live`: selalu boleh.
- Mode `mock` atau `sandbox`: hanya jika pembayaran juga bukan sungguhan (`NPAY_MODE=mock`) dan server bukan production.
  Kalau tidak, pesanan masuk **tinjauan manual**. Ini mencegah uang pembeli berakhir pada pengiriman simulasi.

## Webhook

Isi Webhook URL di dashboard Melo dengan: `https://<domain-kamu>/api/webhooks/melo`

Server memverifikasi header `X-H2H-Signature` (HMAC-SHA256, hex, atas body mentah) memakai `MELO_WEBHOOK_SECRET`.
Callback dengan tanda tangan salah ditolak (401). Event tindakan (mis. 2FA) dan callback dengan mode simulasi yang tidak cocok diabaikan.

## Hasil dari Melo

| Dari Melo | Di SYNCORA |
|---|---|
| `success` | SUCCESS |
| `pending`, `processing` | tetap PROCESSING, dicek ulang tiap 30 detik |
| `failed`, `refunded` | FAILED, pembeli di-refund ke saldo |
| HTTP 401, 403, 422 (kunci/IP/harga/data ditolak) | MANUAL_REQUIRED, tanpa refund otomatis |
| HTTP 429, 5xx, koneksi putus | tetap PROCESSING, dicoba lagi dengan referensi yang sama |

## Yang belum didukung

- Verifikasi 2FA dari pembeli (pesanan seperti itu jatuh ke manual setelah 24 jam).
- Data tambahan (`additional_data`) selain ID dan zona. Produk yang memerlukannya akan ditolak Melo dan masuk manual.
- Smart Order dan bulk order.
- Memilih provider dari tampilan admin. Saat ini lewat API atau impor CSV (`--provider MELO`).
- Tampilan daftar harga dan saldo di panel admin masih Digiflazz saja. Untuk Melo gunakan `?provider=MELO` pada API.

## Memakai Melo saja (tanpa Digiflazz)

Isi `backend/.env`:

```
DIGIFLAZZ_MODE=off
MELO_MODE=live
```

- `DIGIFLAZZ_MODE=off`: Digiflazz tidak dipakai. Kunci dan secret Digiflazz tidak wajib diisi.
- `MELO_MODE=live` wajib bersama `NPAY_MODE=live` (pembayaran simulasi tidak boleh memicu pengiriman sungguhan).
- Di production, mode provider yang dipakai harus `live`. `DIGIFLAZZ_MODE=mock` dan `MELO_MODE=sandbox` ditolak di production.
- Toko tanpa provider sama sekali (semua produk MANUAL) juga boleh: `DIGIFLAZZ_MODE=off` dan `MELO_MODE=mock`.
  Pesanan otomatis tidak akan dikirim ke provider mana pun, melainkan masuk tinjauan manual.

## Mengisi produk dari CSV untuk Melo

```
node --env-file=.env scripts/import-products.js ../docs/produk-saya.csv --provider MELO
node --env-file=.env scripts/import-products.js ../docs/produk-saya.csv --provider MELO --apply
```

Kolom `sku` diisi `sku_code` dari katalog **reguler** Melo (bukan Smart). Produk tetap MANUAL sampai kamu menyalakan otomatis.

## Mencari produk di katalog Melo

Katalog Melo sangat besar (puluhan ribu produk). Skrip ini hanya membaca, tidak membeli apa pun:

```
node --env-file=.env scripts/melo-catalog.js --prefix=mlid
node --env-file=.env scripts/melo-catalog.js diamonds --prefix=ff --limit=50
```

- Bawaan hanya menampilkan produk berstatus aktif. Tambahkan `--all` untuk ikut menampilkan yang stok habis.
- Mengunduh katalog butuh 1-3 menit karena ada jeda antar halaman (Melo membatasi laju request, HTTP 429). Hasilnya disimpan sementara 10 menit; `--refresh` untuk unduh ulang.
- Perlu `MELO_MODE=sandbox` atau `live` (kunci Melo dipakai). Skrip menolak jalan saat `mock`.
- Daftar harga di API admin (`?provider=MELO`) masih dibatasi 20 halaman (10.000 produk), jadi untuk katalog penuh gunakan skrip ini.
