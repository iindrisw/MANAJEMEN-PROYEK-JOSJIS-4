# API Documentation — Racik Rasa

Base URL: `https://racikrasa.sanes.my.id/api` (atau `http://localhost:5000/api` untuk pengembangan lokal)

---

## Response Format

**Success tanpa data**
```json
{
  "status": "success",
  "message": "string"
}
```

**Success dengan data & pagination**
```json
{
  "status": "success",
  "message": "string",
  "data": [],
  "total_ditemukan": 0,
  "halaman": 1,
  "total_halaman": 1
}
```

**Error**
```json
{
  "status": "failed",
  "message": "string",
  "code": "OPTIONAL_ERROR_CODE"
}
```

**Validation Error `400`**
```json
{
  "status": "failed",
  "message": "validasi gagal",
  "code": "VALIDATION_ERROR",
  "errors": [
    { "field": "bahan", "message": "bahan minimal 1 dipilih" }
  ]
}
```

---

## 1. Modul Pencarian & Katalog Resep

*Catatan: Contoh data/bahan pada dokumentasi ini bersifat simulasi pengujian dan dapat disesuaikan dengan isi database.*

### Get Most Liked Recipes

Mengambil daftar resep terpopuler berdasarkan jumlah like tertinggi untuk ditampilkan di halaman utama (Landing Page / Beranda).

```
GET /api/most-liked
```

**Headers (Opsional)**

| Key             | Value                  | Required |
|-----------------|------------------------|----------|
| `Authorization` | `Bearer <accessToken>` | Opsional (untuk status `sudah_like` & `sudah_simpan`) |

**Query Parameters**

| Param     | Tipe    | Keterangan                                    |
|-----------|---------|-----------------------------------------------|
| `page`    | integer | Nomor halaman (default: `1`)                  |
| `filters` | string  | Filter dikecualikan dipisah koma (opsional)   |

**Response `200 OK`**
```json
{
  "status": "success",
  "message": "berhasil dapet resep terpopuler",
  "data": [
    {
      "id_resep": 1,
      "nama_resep": "Ayam Goreng Bawang Khas Batam",
      "jumlah_like": 237,
      "url": "https://example.com/resep/1",
      "bahan_terpakai": [
        {
          "nama_bahan": "Ayam",
          "takaran": "1 Ekor Ayam Bagian Apa Saja Kecil",
          "is_bumbu_dasar": false
        }
      ],
      "bahan_tersedia": true,
      "sudah_like": false,
      "sudah_simpan": false
    }
  ],
  "total_ditemukan": 100,
  "halaman": 1,
  "total_halaman": 10
}
```

**Error Responses**

| Status | Kondisi                              |
|--------|--------------------------------------|
| `400`  | Parameter halaman/filter tidak valid |
| `500`  | Kesalahan server                     |

---

### Search Recipes by Ingredients

Mencari resep berdasarkan sisa bahan di dapur menggunakan logika pencocokan bahan utama (wajib 1 bahan) dan skoring fleksibel untuk bahan tambahan (maksimal 5 bahan; mendukung pemisah koma `,` atau titik `.`).

```
GET /api/search-bahan
```

**Headers (Opsional)**

| Key             | Value                  | Required |
|-----------------|------------------------|----------|
| `Authorization` | `Bearer <accessToken>` | Opsional |

**Query Parameters**

| Param      | Tipe    | Keterangan                                                    |
|------------|---------|---------------------------------------------------------------|
| `q`        | string  | Format gabungan `utama,tambahan1,tambahan2` (atau pakai `.`)  |
| `utama`    | string  | Bahan utama (wajib 1 bahan, tanpa koma/titik)                 |
| `tambahan` | string  | Bahan tambahan (maksimal 5 bahan, dipisah `,` atau `.`)      |
| `page`     | integer | Nomor halaman (default: `1`)                                  |
| `filters`  | string  | Filter dikecualikan dipisah koma (opsional)                   |

**Response `200 OK`**
```json
{
  "status": "success",
  "message": "berhasil mencari resep berdasarkan bahan",
  "bahan_utama": "ayam",
  "bahan_tambahan": ["tempe", "tahu", "kol"],
  "bahan_tambahan_tidak_dikenal": [],
  "kombinasi": [
    {
      "jumlah_cocok": 3,
      "total_resep": 2,
      "label": "ayam + semua bahan tambahan"
    }
  ],
  "data": [
    {
      "id_resep": 12,
      "nama_resep": "Tumis Ayam Tahu Tempe Kol",
      "jumlah_like": 45,
      "jumlah_cocok": 3,
      "bahan_cocok": ["ayam", "tempe", "tahu", "kol"],
      "bahan_kurang": [],
      "label_kombinasi": "ayam + tempe + tahu + kol",
      "kombinasi_lengkap": true,
      "judul_memuat_bahan_utama": true,
      "bahan_terpakai": [],
      "bahan_tersedia": true,
      "sudah_like": false,
      "sudah_simpan": false
    }
  ],
  "total_ditemukan": 25,
  "halaman": 1,
  "total_halaman": 3
}
```

**Error Responses**

| Status | Kondisi                                                          |
|--------|------------------------------------------------------------------|
| `400`  | Bahan kosong, >5 bahan tambahan, atau input berupa nama menu     |
| `500`  | Kesalahan server                                                 |

---

### Search Recipes by Name

Mencari resep secara langsung berdasarkan kata kunci atau judul/nama resep tertentu (pencocokan kata utuh / *whole word*).

```
GET /api/search-resep
```

**Headers (Opsional)**

| Key             | Value                  | Required |
|-----------------|------------------------|----------|
| `Authorization` | `Bearer <accessToken>` | Opsional |

**Query Parameters**

| Param     | Tipe    | Keterangan                                  |
|-----------|---------|---------------------------------------------|
| `q`       | string  | Kata kunci pencarian nama resep (wajib)     |
| `page`    | integer | Nomor halaman (default: `1`)                |
| `filters` | string  | Filter dikecualikan dipisah koma (opsional) |

**Response `200 OK`**
```json
{
  "status": "success",
  "message": "berhasil mencari resep",
  "data": [],
  "total_ditemukan": 12,
  "halaman": 1,
  "total_halaman": 2
}
```

**Error Responses**

| Status | Kondisi           |
|--------|-------------------|
| `400`  | Kata kunci kosong |
| `500`  | Kesalahan server  |

---

### Filter Recipes

Menyaring daftar resep berdasarkan kriteria pantangan/alergi yang ingin dikecualikan (`egg`, `seafood`, `nuts`, `chili`, `pepper`).

```
GET /api/filter
```

**Query Parameters**

| Param     | Tipe    | Keterangan                                    |
|-----------|---------|-----------------------------------------------|
| `filters` | string  | Kriteria filter dipisah koma (misal: `egg,nuts`) |
| `page`    | integer | Nomor halaman (default: `1`)                  |

**Response `200 OK`**
```json
{
  "status": "success",
  "message": "berhasil memfilter resep",
  "data": [],
  "total_ditemukan": 40,
  "halaman": 1,
  "total_halaman": 4
}
```

**Error Responses**

| Status | Kondisi                    |
|--------|----------------------------|
| `400`  | Pilihan filter tidak valid |
| `500`  | Kesalahan server           |

---

## 2. Modul Detail & Interaksi Resep

### Get Recipe Detail

Menampilkan detail lengkap sebuah resep (termasuk daftar bahan, penanda bumbu dasar, status ketersediaan bahan, dan langkah-langkah memasak).

```
GET /api/recipes/:id
```

**Headers (Opsional)**

| Key             | Value                  | Required |
|-----------------|------------------------|----------|
| `Authorization` | `Bearer <accessToken>` | Opsional |

**URL Params**

| Param | Keterangan |
|-------|------------|
| `id`  | ID resep   |

**Response `200 OK`**
```json
{
  "status": "success",
  "message": "berhasil mengambil detail resep",
  "data": {
    "id_resep": 1,
    "nama_resep": "Ayam Goreng Kecap",
    "jumlah_like": 219,
    "url": "https://example.com/resep/1",
    "bahan": [
      {
        "nama_bahan": "Ayam",
        "takaran": "1 Ekor Ayam",
        "is_bumbu_dasar": false,
        "is_alergen": false,
        "is_pedas": false
      }
    ],
    "bahan_tersedia": true,
    "pesan_bahan": null,
    "bumbu_dasar": [],
    "langkah": [
      {
        "nomor": 1,
        "instruksi": "Potong ayam menjadi beberapa bagian lalu cuci bersih."
      }
    ],
    "jumlah_langkah": 1,
    "sudah_like": false,
    "sudah_simpan": false
  }
}
```

**Error Responses**

| Status | Kondisi               |
|--------|-----------------------|
| `404`  | Resep tidak ditemukan |
| `500`  | Kesalahan server      |

---

### Get Cooking Mode

Mengambil daftar bahan dan langkah memasak terstruktur untuk tampilan mode memasak langkah demi langkah.

```
GET /api/recipes/:id/cooking
```

**URL Params**

| Param | Keterangan |
|-------|------------|
| `id`  | ID resep   |

**Response `200 OK`**
```json
{
  "status": "success",
  "message": "berhasil mengambil mode memasak",
  "data": {
    "id_resep": 1,
    "nama_resep": "Ayam Goreng Kecap",
    "bahan": [],
    "bahan_tersedia": true,
    "pesan_bahan": null,
    "total_langkah": 5,
    "langkah": []
  }
}
```

**Error Responses**

| Status | Kondisi                                      |
|--------|----------------------------------------------|
| `404`  | Resep tidak ditemukan / langkah masih kosong |
| `500`  | Kesalahan server                             |

---

### Like Recipe

Memberikan tanda suka (like) pada resep.

```
POST /api/recipes/:id/like
```

**Headers (Opsional)**

| Key             | Value                  | Required |
|-----------------|------------------------|----------|
| `Authorization` | `Bearer <accessToken>` | Opsional |

**URL Params**

| Param | Keterangan |
|-------|------------|
| `id`  | ID resep   |

**Response `200 OK`**
```json
{
  "status": "success",
  "message": "berhasil menyukai resep",
  "sudah_like": true,
  "jumlah_like": 220
}
```

**Error Responses**

| Status | Kondisi               |
|--------|-----------------------|
| `404`  | Resep tidak ditemukan |
| `500`  | Kesalahan server      |

---

### Unlike Recipe

Membatalkan tanda suka (unlike) pada resep.

```
DELETE /api/recipes/:id/like
```

**Headers (Opsional)**

| Key             | Value                  | Required |
|-----------------|------------------------|----------|
| `Authorization` | `Bearer <accessToken>` | Opsional |

**URL Params**

| Param | Keterangan |
|-------|------------|
| `id`  | ID resep   |

**Response `200 OK`**
```json
{
  "status": "success",
  "message": "berhasil membatalkan suka resep",
  "sudah_like": false,
  "jumlah_like": 219
}
```

**Error Responses**

| Status | Kondisi               |
|--------|-----------------------|
| `404`  | Resep tidak ditemukan |
| `500`  | Kesalahan server      |

---

### Add Bookmark

Menyimpan resep ke daftar favorit pengguna (membutuhkan autentikasi token Bearer).

```
POST /api/recipes/:id/bookmark
```

**Headers**

| Key             | Value                  | Required |
|-----------------|------------------------|----------|
| `Authorization` | `Bearer <accessToken>` | ✅        |

**URL Params**

| Param | Keterangan |
|-------|------------|
| `id`  | ID resep   |

**Response `200 OK`**
```json
{
  "status": "success",
  "message": "berhasil menyimpan resep ke bookmark",
  "sudah_simpan": true
}
```

**Error Responses**

| Status | Kondisi               |
|--------|-----------------------|
| `401`  | Tidak terautentikasi  |
| `404`  | Resep tidak ditemukan |
| `500`  | Kesalahan server      |

---

### Delete Bookmark

Menghapus resep dari daftar simpanan favorit (membutuhkan autentikasi token Bearer).

```
DELETE /api/recipes/:id/bookmark
```

**Headers**

| Key             | Value                  | Required |
|-----------------|------------------------|----------|
| `Authorization` | `Bearer <accessToken>` | ✅        |

**URL Params**

| Param | Keterangan |
|-------|------------|
| `id`  | ID resep   |

**Response `200 OK`**
```json
{
  "status": "success",
  "message": "berhasil menghapus resep dari bookmark",
  "sudah_simpan": false
}
```

**Error Responses**

| Status | Kondisi               |
|--------|-----------------------|
| `401`  | Tidak terautentikasi  |
| `404`  | Resep tidak ditemukan |
| `500`  | Kesalahan server      |

---

### Get Bookmarked Recipes

Mengambil daftar resep yang disimpan oleh pengguna yang sedang login, diurutkan dari waktu simpan terbaru (`created_at DESC`).

```
GET /api/bookmarks
```

**Headers**

| Key             | Value                  | Required |
|-----------------|------------------------|----------|
| `Authorization` | `Bearer <accessToken>` | ✅        |

**Query Parameters**

| Param     | Tipe    | Keterangan                        |
|-----------|---------|-----------------------------------|
| `keyword` | string  | Kata kunci judul resep (opsional) |
| `page`    | integer | Nomor halaman (default: `1`)      |

**Response `200 OK`**
```json
{
  "status": "success",
  "message": "berhasil mengambil daftar resep tersimpan",
  "data": [],
  "total_ditemukan": 5,
  "halaman": 1,
  "total_halaman": 1
}
```

**Error Responses**

| Status | Kondisi              |
|--------|----------------------|
| `401`  | Tidak terautentikasi |
| `500`  | Kesalahan server     |

---

## 3. Modul Autentikasi Pengguna (`/auth`)

### Register

Mendaftarkan akun baru secara manual. Email wajib menggunakan domain `@gmail.com` tanpa spasi, dan password terdiri dari 8–64 karakter alfanumerik (kombinasi huruf dan angka).

```
POST /api/auth/register
```

**Request Body**
```json
{
  "nama": "Ayes",
  "email": "ayes@gmail.com",
  "password": "Password123"
}
```

**Response `201 Created`**
```json
{
  "status": "success",
  "message": "berhasil membuat akun",
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1Ni..."
  }
}
```

**Error Responses**

| Status | Kondisi                                  |
|--------|------------------------------------------|
| `400`  | Validasi gagal (nama/email/password)     |
| `409`  | Email sudah terdaftar (`EMAIL_SUDAH_ADA`) |
| `500`  | Kesalahan server                         |

---

### Login

Masuk ke dalam sistem menggunakan nama atau email beserta password dan menghasilkan token akses JWT.

```
POST /api/auth/login
```

**Request Body**
```json
{
  "email": "ayes@gmail.com",
  "password": "Password123"
}
```

**Response `200 OK`**
```json
{
  "status": "success",
  "message": "berhasil login",
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1Ni..."
  }
}
```

**Error Responses**

| Status | Kondisi                |
|--------|------------------------|
| `400`  | Validasi gagal         |
| `401`  | Email / password salah |
| `500`  | Kesalahan server       |

---

### Google Login

Masuk atau mendaftar otomatis menggunakan ID token akun Google (Google OAuth).

```
POST /api/auth/google
```

**Request Body**
```json
{
  "id_token": "google_id_token_string"
}
```

**Response `200 OK`**
```json
{
  "status": "success",
  "message": "berhasil login dengan Google",
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1Ni..."
  }
}
```

**Error Responses**

| Status | Kondisi                  |
|--------|--------------------------|
| `400`  | Token Google tidak valid |
| `500`  | Kesalahan server         |

---

### Forgot Password

Mengatur ulang kata sandi pengguna dengan verifikasi kecocokan email (`@gmail.com`) dan nama lengkap.

```
POST /api/auth/forgot-password
```

**Request Body**
```json
{
  "email": "ayes@gmail.com",
  "nama": "Ayes",
  "password_baru": "PasswordBaru123",
  "konfirmasi_password": "PasswordBaru123"
}
```

**Response `200 OK`**
```json
{
  "status": "success",
  "message": "kata sandi berhasil diperbarui"
}
```

**Error Responses**

| Status | Kondisi                                          |
|--------|--------------------------------------------------|
| `400`  | Validasi gagal / konfirmasi password tidak cocok |
| `404`  | Email atau nama tidak ditemukan                  |
| `500`  | Kesalahan server                                 |

---

### Logout

Keluar dari akun dan membersihkan sesi pengguna.

```
POST /api/auth/logout
```

**Response `200 OK`**
```json
{
  "status": "success",
  "message": "berhasil logout"
}
```

**Error Responses**

| Status | Kondisi          |
|--------|------------------|
| `500`  | Kesalahan server |

---

## 4. Modul Profil Pengguna (`/user`)

### Get User Profile

Mengambil data informasi profil pengguna yang sedang login (membutuhkan autentikasi token Bearer).

```
GET /api/user/profile
```

**Headers**

| Key             | Value                  | Required |
|-----------------|------------------------|----------|
| `Authorization` | `Bearer <accessToken>` | ✅        |

**Response `200 OK`**
```json
{
  "status": "success",
  "message": "berhasil mengambil profil pengguna",
  "data": {
    "user": {
      "nama": "Ayes",
      "email": "ayes@gmail.com"
    }
  }
}
```

**Error Responses**

| Status | Kondisi              |
|--------|----------------------|
| `401`  | Tidak terautentikasi |
| `404`  | User tidak ditemukan |
| `500`  | Kesalahan server     |

---

### Update User Password

Mengubah kata sandi pengguna yang sedang login dari halaman profil (membutuhkan autentikasi token Bearer).

```
PUT /api/user/password
```

**Headers**

| Key             | Value                  | Required |
|-----------------|------------------------|----------|
| `Authorization` | `Bearer <accessToken>` | ✅        |

**Request Body**
```json
{
  "password_lama": "Password123",
  "password_baru": "PasswordBaru123",
  "konfirmasi_password": "PasswordBaru123"
}
```

**Response `200 OK`**
```json
{
  "status": "success",
  "message": "kata sandi berhasil diubah"
}
```

**Error Responses**

| Status | Kondisi                                      |
|--------|----------------------------------------------|
| `400`  | Validasi gagal / kata sandi lama tidak sesuai |
| `401`  | Tidak terautentikasi                         |
| `500`  | Kesalahan server                             |

---

> **Status Verifikasi:** Checklist SQA pada card yang bersangkutan telah terverifikasi (Lolos QA Test).