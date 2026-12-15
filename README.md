# 0056_GuestLog_PWS

Backend REST API **GuestLog** (buku tamu dan manajemen acara pernikahan digital) untuk Tugas Akhir mata kuliah **Pengembangan Web Service (PWS)**. Dibangun dengan **Node.js, Express 5, Sequelize ORM, PostgreSQL (Supabase), JWT (Access + Refresh Token), Swagger / OpenAPI**, serta dilengkapi **AI Chatbot berbasis OpenRouter** beserta tampilan web chat interaktif.

## Fitur Utama

| No | Fitur | Keterangan |
|---|---|---|
| 1 | **Authentication & Authorization** | Register, Login, JWT Access Token, Refresh Token (rotasi & revokasi di database), Logout, RBAC (`PANITIA` & `MEMPELAI`). |
| 2 | **Kategori Acara (CRUDS)** | Create, Read, Update, Delete, Search (`?q=`). Menolak hapus (`409`) jika masih dipakai acara. |
| 3 | **Users / Pengguna (CRUDS)** | Khusus `PANITIA`, dilengkapi filter `role`, `status`, Search `?q=`, dan auto-revoke token saat dinonaktifkan. |
| 4 | **Acara Pernikahan (CRUDS)** | Endpoint publik (`/api/public/acara`) dan terproteksi (`/api/acara`). Otomatis diubah ke `ARSIP` jika sudah ada data kehadiran. |
| 5 | **Kehadiran Tamu (CRUDS)** | Konfirmasi tamu (menghasilkan kode konfirmasi 8 karakter yang di-hash), cek status via kode, verifikasi oleh `PANITIA`, Search & filter. |
| 6 | **AI Chatbot (OpenRouter) + Web UI** | Asisten AI Bahasa Indonesia di `/` atau `/chat` yang membaca konteks acara aktif dari database melalui API OpenRouter. |

## Entitas Database (Sequelize)

1. `users` — akun `PANITIA` dan `MEMPELAI`
2. `refresh_tokens` — penyimpanan hash refresh token untuk rotasi & logout
3. `kategori_acara` — kategori acara pernikahan
4. `acara_pernikahan` — relasi ke `kategori_acara` (`N:1`) dan `users` mempelai (`N:1`)
5. `kehadiran_tamu` — relasi ke `acara_pernikahan` (`N:1`) dan `users` verifikator (`N:1`)

## Cara Menjalankan di Lokal

1. Install dependensi:
   ```bash
   npm install
   ```
2. Salin `.env.example` menjadi `.env`, lalu isi konfigurasi Anda sendiri:
   ```bash
   copy .env.example .env
   ```
   Pastikan variabel berikut diisi:
   - Koneksi database: `DB_*` (PostgreSQL lokal) atau `POSTGRES_URL` (Supabase).
   - Secret JWT: `JWT_ACCESS_SECRET` dan `JWT_REFRESH_SECRET`.
   - OpenRouter: `OPENROUTER_API_KEY` (isi mandiri API key dari OpenRouter) dan `OPENROUTER_MODEL` (default: `openrouter/free`).
3. Buat akun `PANITIA` awal:
   ```bash
   npm run seed:panitia
   ```
4. Jalankan server:
   ```bash
   npm run dev
   ```
5. Akses:
   - **Chatbot UI**: http://localhost:3000/chat (atau http://localhost:3000/)
   - **Swagger UI**: http://localhost:3000/api-docs
   - **OpenAPI JSON**: http://localhost:3000/openapi.json

## Pengujian Otomatis

Jalankan smoke test (Swagger, sinkronisasi route, auth/RBAC, validasi, UI chatbot, dan mock OpenRouter):

```bash
npm test
```

## Deployment ke Vercel + Supabase

1. Push repository ke GitHub (`0056_GuestLog_PWS`).
2. Import repository di Vercel.
3. Tambahkan Environment Variables di Vercel:
   - `NODE_ENV=production`
   - `POSTGRES_URL` (connection string Supabase)
   - `JWT_ACCESS_SECRET`, `JWT_ACCESS_EXPIRES`
   - `JWT_REFRESH_SECRET`, `JWT_REFRESH_EXPIRES`
   - `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `OPENROUTER_SITE_URL`, `OPENROUTER_APP_NAME`
4. Deploy. `index.js` mengekspor Express `app` untuk serverless Vercel dan Swagger UI memakai CDN jsDelivr.

## Progress Mingguan

| Minggu | Target | Status | Catatan |
|---|---|---|---|
| Minggu 1 | Setup project, konfigurasi DB, 5 model Sequelize & relasi | Selesai | Express 5 + Sequelize 6 + PostgreSQL |
| Minggu 2 | Implementasi auth JWT (access & refresh), RBAC, dan error handler | Selesai | Role `PANITIA` & `MEMPELAI` |
| Minggu 3 | Implementasi CRUDS kategori, users, acara, dan kehadiran | Selesai | Lengkap dengan Search/filter |
| Minggu 4 | Integrasi OpenRouter Chatbot, tampilan Web UI, Swagger UI & deploy Vercel | In Progress | Isi `OPENROUTER_API_KEY` & deploy |
