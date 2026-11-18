# SYNCORA

Digital store dengan backend Node.js + Express dan frontend React + Vite.

## Menjalankan backend

    cd backend
    npm install
    Copy-Item .env.example .env
    npm run dev

Health check: http://localhost:4000/api/health

## Menjalankan frontend

Buka terminal baru:

    cd frontend
    npm install
    npm run dev

Website: http://localhost:5173

## Catatan keamanan

Data rahasia hanya disimpan di backend/.env. File tersebut tidak boleh masuk GitHub.

## Database

Buat database PostgreSQL `syncora_v2`, isi `DATABASE_URL` di `backend/.env`, lalu jalankan dari folder `backend`:

    npx prisma migrate deploy
    npx prisma generate
    npm run db:seed
    node --env-file=.env scripts/check-db.js
    node --env-file=.env scripts/verify-db.js

## Akun OWNER

Akun OWNER dibuat dari folder `backend` dan hanya bisa dibuat sekali:

    node --env-file=.env scripts/create-owner.js

## Tes otomatis

Tes memakai database `syncora_v2_test` dan file `backend/.env.test` (semua mode mock). Tes menolak berjalan kalau nama database tidak berakhiran `_test`.

Database test harus sudah dibuat dan dimigrasi. Dari folder `backend`, isi role dan izin di database test (cukup sekali, atau lagi setelah database test dibuat ulang):

    node --env-file=.env.test prisma/seed.js

Lalu jalankan tes:

    npm test

## Dokumentasi

- API: jalankan backend dalam mode pengembangan, lalu buka /api/openapi.json
- Deployment: docs/DEPLOYMENT.md

