# Panduan Deployment SYNCORA

Panduan ini belum pernah dijalankan di server sungguhan. Uji dulu di server staging, dan sesuaikan dengan server yang dipakai.

## 1. Kebutuhan

- Server Linux dengan Node.js 24, PostgreSQL 18, dan Nginx
- Domain dan sertifikat HTTPS
- Akun NPay dan Digiflazz

## 2. Database baru

Jangan memakai `syncora_v2`, karena isinya data tes. Jalankan sebagai admin PostgreSQL:

    CREATE ROLE syncora_owner LOGIN PASSWORD 'GANTI_PASSWORD_KUAT_1';
    CREATE ROLE syncora_app LOGIN PASSWORD 'GANTI_PASSWORD_KUAT_2';
    CREATE DATABASE syncora_prod OWNER syncora_owner;

Setelah migrasi di langkah 4, jalankan di `syncora_prod`:

    GRANT CONNECT ON DATABASE syncora_prod TO syncora_app;
    GRANT USAGE ON SCHEMA public TO syncora_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO syncora_app;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO syncora_app;

Migrasi memakai `syncora_owner`. Aplikasi berjalan memakai `syncora_app`.

## 3. File backend/.env

    NODE_ENV=production
    PORT=4000
    CORS_ORIGIN=https://domain-anda.com
    TRUST_PROXY=1
    DATABASE_URL="postgresql://syncora_app:PASSWORD@localhost:5432/syncora_prod?schema=public"
    JWT_SECRET=ACAK_MINIMAL_48_BYTE
    NPAY_MODE=live
    NPAY_LICENSE_KEY=...
    NPAY_WEBHOOK_SECRET=...
    NPAY_QRIS_ID=...
    DIGIFLAZZ_MODE=live
    DIGIFLAZZ_USERNAME=...
    DIGIFLAZZ_API_KEY=...
    DIGIFLAZZ_WEBHOOK_SECRET=...
    APP_URL=https://domain-anda.com
    EMAIL_MODE=live
    RESEND_API_KEY=...
    EMAIL_FROM="SYNCORA <noreply@domain-anda.com>"
    GLOBAL_RATE_LIMIT_PER_MINUTE=600

Buat `JWT_SECRET` baru, jangan memakai nilai dari laptop. File `.env` hanya boleh dibaca oleh pengguna yang menjalankan aplikasi.

Keterangan variabel tambahan:

- `EMAIL_MODE=live`, `RESEND_API_KEY`, dan `EMAIL_FROM`: di production server menolak menyala kalau email belum `live`. `RESEND_API_KEY` wajib terisi, dan domain pengirim di `EMAIL_FROM` perlu sudah terdaftar di Resend.
- `APP_URL`: alamat situs yang dipakai untuk tautan di email. Kalau kosong, dipakai nilai `CORS_ORIGIN`.
- `TRUST_PROXY=1` harus benar kalau backend ada di belakang Nginx. Kalau salah (misalnya 0), semua pengguna terlihat memakai IP Nginx, sehingga batas percobaan login dan batas permintaan per IP mengenai semua orang sekaligus.
- `ORDER_RATE_LIMIT_PER_MINUTE`: batas pembuatan pesanan per IP per menit. Kalau tidak diisi, dipakai 30. Jangan dinaikkan di production kecuali ada alasan. Nilai besar hanya untuk `backend/.env.test`, karena suite tes membuat puluhan pesanan dari satu alamat dalam satu menit.
- `GLOBAL_RATE_LIMIT_PER_MINUTE`: batas permintaan per IP per menit untuk seluruh `/api` (webhook dan `/api/health` tidak ikut dibatasi). Kalau tidak diisi, production memakai 600. Isi `0` untuk menonaktifkan. Pantau setelah live, lalu sesuaikan kalau pengguna sah ikut terkena batas.

Mode `live` memproses uang sungguhan, jadi uji dulu dengan server staging sesuai bagian 8. Server menolak kombinasi yang berbahaya: pembayaran NPay `live` dengan pengiriman simulasi, atau provider `live` dengan pembayaran simulasi. Untuk memakai Melo saja (Digiflazz dimatikan dengan `DIGIFLAZZ_MODE=off`), lihat `docs/PROVIDER_MELO.md`.

## 4. Pasang aplikasi

    cd backend
    npm ci --omit=dev
    npx prisma generate
    DATABASE_URL="URL_DENGAN_syncora_owner" npx prisma migrate deploy
    DATABASE_URL="URL_DENGAN_syncora_owner" node --env-file=.env prisma/seed.js
    node --env-file=.env scripts/create-owner.js

Paket `prisma` dan `dotenv` adalah alat pengembangan. Kalau `--omit=dev` membuat perintah Prisma tidak tersedia, jalankan migrasi dari langkah build yang memasang semua paket.

    cd ../frontend
    npm ci
    npm run build

Salin isi `frontend/dist` ke `/var/www/syncora`.

Jangan menjalankan `prisma/seed.js` dengan data contoh, dan jangan menjalankan `scripts/sample-catalog.js` atau `scripts/mock-pay.js` di server sungguhan.

## 5. Menjalankan backend

Jalankan satu proses saja, karena batas percobaan login, batas permintaan per IP, dan cache harga disimpan di memori proses. Contoh systemd:

    [Service]
    WorkingDirectory=/srv/syncora/backend
    ExecStart=/usr/bin/node --env-file=.env src/server.js
    Restart=always
    User=syncora

## 6. Nginx

    server {
      listen 443 ssl;
      server_name domain-anda.com;
      root /var/www/syncora;
      client_max_body_size 3m;

      add_header X-Content-Type-Options "nosniff" always;
      add_header X-Frame-Options "DENY" always;
      add_header Referrer-Policy "strict-origin-when-cross-origin" always;
      add_header Strict-Transport-Security "max-age=31536000" always;

      location /api/ {
        proxy_pass http://127.0.0.1:4000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto https;
      }

      location / {
        try_files $uri /index.html;
        add_header X-Content-Type-Options "nosniff" always;
        add_header X-Frame-Options "DENY" always;
        add_header Referrer-Policy "strict-origin-when-cross-origin" always;
      }
    }

Alihkan HTTP ke HTTPS. Backend tidak boleh bisa diakses langsung dari internet.

Catatan:

- `client_max_body_size 3m` diperlukan karena bawaan Nginx hanya 1 MB, sedangkan lampiran bantuan boleh sampai 2 MB. Tanpa ini unggahan ditolak Nginx dengan error 413.
- Header `Strict-Transport-Security` membuat browser selalu memakai HTTPS. Aktifkan setelah HTTPS terbukti berjalan baik.
- Header di atas melengkapi header dari backend (helmet), yang hanya berlaku untuk `/api`. Content-Security-Policy untuk halaman frontend belum disertakan, karena perlu diuji dulu terhadap hasil build.

## 7. Webhook

- NPay, menu Webhook Developer: `https://domain-anda.com/api/webhooks/npay`
- Digiflazz, menu Atur Koneksi, API, Webhook: `https://domain-anda.com/api/webhooks/digiflazz`, wajib memakai secret
- Daftarkan IP server di pengaturan koneksi Digiflazz
- Aktifkan "Wajib device online" di NPay

## 8. Sebelum menerima transaksi sungguhan

- [ ] Di staging, pakai `NODE_ENV=staging`, `NPAY_MODE=mock`, dan `DIGIFLAZZ_MODE=testing` dengan key Development, lalu uji nomor resmi Digiflazz, termasuk webhook pending
- [ ] Pastikan format nomor tujuan tiap game benar, terutama User ID dan Zone ID
- [ ] Setelah beralih ke `live` di production, uji NPay dan Digiflazz dengan satu transaksi nominal kecil, dan pastikan webhook diterima
- [ ] Pastikan saldo Digiflazz cukup, dan harga modal sudah cocok di menu Laporan
- [ ] Coba refund dan kecocokan saldo di server
- [ ] Coba backup dan restore di server
- [ ] Atur batas nilai transaksi yang kamu terima selama masa awal
- [ ] Cek aturan penyedia QRIS, dan kewajiban hukum serta pajak usaha

## 9. Backup

Jadwalkan backup harian, dan simpan salinannya di luar server:

    BACKUP_DIR=/srv/syncora-backups PG_BIN=/usr/bin node --env-file=.env scripts/backup-db.js

Untuk backup, `DATABASE_URL` harus memakai user yang boleh membaca semua tabel. Uji pemulihan secara berkala dengan `scripts/restore-check.js`.

Contoh jadwal harian lewat `/etc/cron.d/syncora-backup`. Jamnya mengikuti zona waktu server (periksa dengan `timedatectl`). Isinya: dump database, arsip folder `backend/storage` (unggahan), dan penghapusan salinan yang lebih dari 14 hari:

    0 20 * * * syncora cd /srv/syncora/backend && BACKUP_DIR=/srv/syncora-backups PG_BIN=/usr/bin /usr/bin/node --env-file=.env scripts/backup-db.js >> /var/log/syncora-backup.log 2>&1
    10 20 * * * syncora tar czf /srv/syncora-backups/storage-$(date +\%F).tgz -C /srv/syncora/backend storage >> /var/log/syncora-backup.log 2>&1
    30 20 * * * syncora find /srv/syncora-backups -type f \( -name '*.dump' -o -name 'storage-*.tgz' \) -mtime +14 -delete

Siapkan dulu foldernya dan log yang bisa ditulis user `syncora`. Tanpa itu cron gagal tanpa pesan apa pun:

    mkdir -p /srv/syncora-backups && chown syncora:syncora /srv/syncora-backups && chmod 700 /srv/syncora-backups
    touch /var/log/syncora-backup.log && chown syncora:syncora /var/log/syncora-backup.log

Penghapusan salinan lama tetap berjalan walau backup gagal, jadi periksa isi `/srv/syncora-backups` dan log secara berkala. Salinan di server yang sama ikut hilang kalau server rusak, jadi sinkronkan folder itu ke penyimpanan lain.

## 10. Pemantauan rutin

- Menu Laporan: kecocokan saldo harus selalu cocok
- Menu Pesanan: pesanan berstatus Diproses admin perlu diselesaikan
- Log aktivitas: `payment.paid_needs_review` dan `fulfillment.changed_after_success` perlu diperiksa
- Status HP listener NPay: harus tetap menyala

