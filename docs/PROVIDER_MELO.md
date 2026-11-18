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
- Memilih provider dari tampilan admin. Saat ini hanya lewat API; impor CSV masih memetakan ke Digiflazz.
