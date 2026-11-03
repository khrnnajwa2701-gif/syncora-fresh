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
