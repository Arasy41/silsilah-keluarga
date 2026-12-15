# SilsilahKu — Aplikasi Silsilah Keluarga Digital

**SilsilahKu** adalah aplikasi web *full-stack* untuk mendokumentasikan, memvisualisasikan, dan melengkapi bagan silsilah keluarga besar secara otomatis, rapi, aman, dan kolaboratif — **tanpa perlu login**.

---

## 🌐 Akses Live (Production)

- **Aplikasi Web (Frontend):** https://silsilah-frontend-delta.vercel.app
- **REST API (Backend):** https://silsilah-backend.vercel.app/api
- **Repository GitHub:** https://github.com/Arasy41/silsilah-keluarga

---

## 📖 Tentang SilsilahKu

Mendokumentasikan silsilah keluarga besar sering kali terhambat oleh dua masalah: diagram harus ditata manual (*drag-and-drop* yang berantakan saat keluarga bertambah besar) dan struktur data pohon sederhana (`parent_id`) gagal menangani kasus nyata seperti **pernikahan ulang (*remarriage*)**, **perceraian**, maupun **anak angkat/tiri**.

**SilsilahKu** memecahkan masalah tersebut dengan menggabungkan:
1. **Model Data Berbasis Union (GEDCOM-style)** — memisahkan entitas individu (`persons`), relasi pasangan/pernikahan (`unions`), dan hubungan anak ke pernikahan (`union_children`).
2. **Engine Auto-Layout Otomatis** — menghitung koordinat posisi seluruh anggota keluarga dari leluhur hingga keturunan secara presisi setiap kali ada perubahan data.
3. **Kolaborasi Tanpa Login ala Figma** — workspace pribadi terisolasi otomatis per perangkat menggunakan Kunci Sesi (`owner_id`), sekaligus dapat dibagikan melalui satu tautan untuk dilihat maupun diedit bersama secara *real-time*.

---

## ✨ Kegunaan & Fitur Utama

### 1. Visualisasi Bagan Silsilah Otomatis (*Auto-Layout Canvas*)
- Tata letak bagan dari atas (leluhur) ke bawah (keturunan) dihitung otomatis menggunakan `relatives-tree` dan dirender di kanvas interaktif `@xyflow/react` (React Flow).
- **Kartu Anggota (`180px × 80px`)** menampilkan inisial/avatar, nama lengkap, **nama panggilan (*nickname*)**, rentang tahun lahir–wafat, serta indikator visual:
  - Border **Biru** untuk Laki-laki dan **Rose/Pink** untuk Perempuan.
  - Efek *grayscale* + lencana **Alm. / Almh.** untuk anggota yang telah wafat.
  - Garis **Solid** untuk pernikahan aktif (`MARRIED`) dan **Putus-putus** untuk perceraian (`DIVORCED`), lengkap dengan node penghubung status pernikahan.
- Kontrol kanvas lengkap: Zoom In/Out, Pan (geser), MiniMap, **Fit-to-Screen**, dan **Pusatkan (*Focus on Person*)** untuk menjadikan seseorang sebagai pusat tata letak bagan.

### 2. *Quick-Add* Kontekstual & Pengaman Hapus
- Klik kartu anggota mana saja untuk membuka **Side Drawer** (di desktop) atau **Bottom Sheet** responsif (di layar mobile `< 768px`) dengan target sentuh ramah jari (`>= 44px`).
- Tambah relasi langsung dalam 1 klik:
  - **`+ Orang Tua`** (otomatis membuat `union` orang tua di atasnya atau melengkapi pasangan orang tua yang masih tunggal).
  - **`+ Pasangan`** (otomatis membuat `union` baru dengan pilihan status `MARRIED`, `DIVORCED`, `WIDOWED`, atau `UNKNOWN`).
  - **`+ Anak`** (otomatis mengaitkan anak ke `union` terpilih dengan tipe `BIOLOGICAL`, `ADOPTED`, atau `STEP`).
- **Pengaman Hapus Anggota:** Sebelum menghapus, backend menghitung dampak cabang (`GET /api/persons/:id/delete-impact`) dan menampilkan dialog konfirmasi yang menyebut nama anggota beserta peringatan jika penghapusan memutus jalur leluhur/anak.

### 3. Input NIK Pintar (*Auto-Fill* & Kepatuhan Privasi UU PDP)
- Input NIK (16 digit) bersifat opsional.
- Saat 16 digit NIK valid diketik di form, frontend otomatis mengekstrak **Tanggal Lahir** dan **Jenis Kelamin** (termasuk aturan `+40` pada tanggal lahir untuk perempuan) secara *real-time*.
- Di backend, NIK **tidak pernah disimpan atau dikembalikan dalam bentuk plaintext**:
  - NIK di-hash menggunakan **HMAC-SHA256** + *server pepper* (`NIK_HASH_SECRET`) menjadi `nik_hash` (64 karakter hex) untuk kebutuhan pencocokan lintas pohon (`GET /api/persons/check-nik-match`).
  - Hanya 4 digit terakhir (`nik_last4`) dan status `has_nik` yang dikembalikan ke frontend untuk konfirmasi visual.

### 4. Pencarian Cepat, Kalkulator Hubungan & Export PNG
- **Search Bar:** Cari berdasarkan nama lengkap atau panggilan, klik hasil untuk langsung *pan/zoom* ke node terkait.
- **Kalkulator Hubungan Kekerabatan:** Pilih 2 anggota untuk menghitung hubungan darah maupun pernikahan secara otomatis menggunakan algoritma *Lowest Common Ancestor (LCA)* + *BFS shortest path* dengan istilah Bahasa Indonesia yang akrab (*Ayah/Ibu, Kakek/Nenek, Kakek/Nenek Buyut, Paman/Tante, Kakak/Adik Kandung, Sepupu, Keponakan, Cucu, Cicit, Mertua, Menantu, Ipar, Mantan Suami/Istri*).
- **Export PNG:** Ekspor seluruh bagan menjadi file `.png` resolusi tinggi (`pixelRatio: 2`) melalui `html-to-image`.

### 5. Isolasi Workspace Tanpa Login & Kolaborasi Real-Time ala Figma
- **Isolasi Sesi Otomatis (`x-owner-id`):** Setiap browser baru otomatis mendapat UUID v4 (`silsilah_owner_id` di `localStorage`) sehingga setiap pengguna memiliki workspace pribadi yang terpisah (tidak melihat silsilah milik orang lain).
- **Empty State Ramah Pengguna Baru:** Pengguna baru disuguhi pilihan **"Buat Silsilah Baru"** atau **"Muat Contoh (3 Generasi)"** (`POST /api/trees/demo`).
- **Kunci Sesi (Backup & Pulihkan):** Pengguna dapat menyalin Kunci Sesi UUID untuk membuka silsilahnya di perangkat/browser lain, dilengkapi *banner* pengingat halus sampai kunci disalin.
- **Berbagi Tautan & Kolaborasi Real-Time (`/share/:token`):**
  - **`Private`:** Hanya bisa diakses oleh pemilik sesi utama.
  - **`Link-Only` (Lihat Saja):** Pengunjung link bisa melihat bagan, mencari anggota, cek hubungan, dan export PNG secara *read-only* tanpa login.
  - **`Edit Bersama` (`LINK_EDIT`):** Siapa saja yang membuka link dapat menambah, mengedit, dan menghapus anggota bersama-sama tanpa login, lengkap dengan **Supabase Realtime Presence & Broadcast** (indikator jumlah kolaborator aktif, nama tampilan tamu, sorotan node yang sedang dilihat orang lain, dan *auto-refresh* bagan) serta fallback *polling*.
- **Bagikan ke WhatsApp & Open Graph Preview:** Tombol langsung **"Bagikan ke WhatsApp"** (`wa.me`) dengan teks ajakan otomatis + meta tag Open Graph dan preview gambar `/og-image.png`.

---

## 🛠️ Dibuat Menggunakan Apa (Tech Stack)

| Lapisan | Teknologi |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite 6, Tailwind CSS |
| **Visualisasi & Layout** | `@xyflow/react` (React Flow v12), `relatives-tree`, `lucide-react`, `html-to-image` |
| **Real-Time Presence** | `@supabase/supabase-js` (Supabase Realtime Broadcast & Presence) |
| **Backend API** | NestJS 11, TypeScript, `class-validator`, `class-transformer` |
| **ORM & Database** | Prisma ORM v6, PostgreSQL (16 lokal / 17 di Supabase) |
| **Testing** | Jest (Unit Test), Supertest (API & DB Integration E2E Test) |
| **Infrastruktur & Deploy** | Docker Compose (`postgres:16-alpine`), Supabase, Vercel (Serverless Backend & Static SPA Frontend), GitHub |

---

## 📁 Struktur Monorepo

```text
SilsilahKu/
├── PRD.md                       # Product Requirements Document (MVP Phase 1)
├── docker-compose.yml           # PostgreSQL 16 lokal (port default 5434)
├── start.bat                    # Launcher 1-klik untuk Windows
├── README.md                    # Dokumentasi proyek
├── backend/                     # NestJS + Prisma API + Vercel Serverless entrypoint
│   ├── api/index.ts             # Handler serverless Vercel (memuat dist/main)
│   ├── prisma/
│   │   ├── schema.prisma        # Skema tabel trees, persons, unions, union_children
│   │   ├── migrations/          # Riwayat migrasi Prisma SQL
│   │   └── seed.ts              # Seeder dummy 3 generasi (10 anggota, 3 union)
│   ├── src/
│   │   ├── common/              # WorkspaceAuthGuard, share-access helper, serializers
│   │   ├── prisma/              # PrismaModule & PrismaService
│   │   ├── trees/               # CRUD workspace, graph, relationship, demo, share link
│   │   ├── persons/             # CRUD individu, delete-impact, NIK match check
│   │   ├── unions/              # CRUD relasi pasangan & union_children
│   │   └── utils/               # nik.util.ts (parseNIK & hashNIK) + relationship.util.ts
│   ├── test/app.e2e-spec.ts     # Integration test E2E Supertest
│   ├── vercel.json              # Routing serverless Vercel
│   └── .env.example             # Contoh environment variable backend
└── frontend/                    # Vite + React SPA
    ├── public/og-image.png      # Gambar preview Open Graph (1200x630)
    ├── src/
    │   ├── components/          # PersonNode, UnionNode, PersonDrawer, TopToolbar, Modals
    │   ├── lib/session.ts       # Auto-session manager (UUID v4 localStorage)
    │   ├── services/api.ts      # API fetch wrapper (otomatis kirim x-owner-id / x-share-token)
    │   ├── types/family.ts      # TypeScript interfaces
    │   └── utils/               # layoutAdapter.ts, nik.ts, realtime.ts
    ├── vercel.json              # Rewrite SPA /(.*) -> /index.html
    └── .env.example             # Contoh environment variable frontend
```

---

## 🗄️ Skema Database & Keamanan

### Tabel Utama (`backend/prisma/schema.prisma`)
1. **`trees`** — Workspace pohon keluarga (`id`, `name`, `description`, `owner_id` ter-index, `privacy`: `PRIVATE | LINK_ONLY | LINK_EDIT`, `share_token` unik, `is_discoverable`).
2. **`persons`** — Data individu (`id`, `tree_id`, `full_name`, `nickname`, `gender`, `birth_date`, `death_date`, `is_alive`, `photo_url`, `nik_hash`, `nik_last4`, `notes`).
3. **`unions`** — Relasi pasangan/pernikahan (`id`, `tree_id`, `partner1_id`, `partner2_id`, `status`: `MARRIED | DIVORCED | WIDOWED | UNKNOWN`, `marriage_date`).
4. **`union_children`** — Penghubung anak ke union (`id`, `union_id`, `child_id`, `relation_type`: `BIOLOGICAL | ADOPTED | STEP`, `birth_order`).

### Catatan Keamanan Supabase (RLS)
Backend NestJS terhubung langsung ke PostgreSQL menggunakan Prisma ORM (`DATABASE_URL` Transaction Pooler port `6543` + `?pgbouncer=true` dan `DIRECT_URL` Session Pooler port `5432`). Jika Anda menggunakan Supabase sebagai database dan ingin menutup akses langsung melalui Supabase Data API (`anon`/`authenticated`), aktifkan Row Level Security (RLS) melalui SQL Editor Supabase:

```sql
ALTER TABLE "public"."_prisma_migrations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."trees" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."persons" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."unions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."union_children" ENABLE ROW LEVEL SECURITY;
```

---

## 🔌 Ringkasan Endpoint API

Prefix global: `/api`

| Method | Endpoint | Header Sesi | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/trees` | `x-owner-id` | Daftar pohon milik `owner_id` |
| `POST` | `/api/trees` | `x-owner-id` | Buat pohon silsilah baru |
| `POST` | `/api/trees/demo` | `x-owner-id` | Generate contoh silsilah 3 generasi milik `owner_id` |
| `PATCH` | `/api/trees/:treeId` | `x-owner-id` | Update nama, deskripsi, atau privasi pohon |
| `DELETE` | `/api/trees/:treeId` | `x-owner-id` | Hapus pohon beserta seluruh datanya |
| `POST` | `/api/trees/:treeId/rotate-share-token` | `x-owner-id` | Reset `share_token` (menonaktifkan link lama) |
| `GET` | `/api/trees/share/:shareToken` | *(Publik)* | Ambil graf lewat share link (`VIEW` atau `EDIT`) |
| `GET` | `/api/trees/:treeId/graph` | `x-owner-id` / `x-share-token` | Ambil `tree`, `persons`, `unions`, `union_children` |
| `GET` | `/api/trees/:treeId/relationship?personA=...&personB=...` | `x-owner-id` / `x-share-token` | Hitung hubungan kekerabatan & jalur |
| `POST` | `/api/trees/:treeId/persons` | `x-owner-id` / `x-share-token` | Tambah individu (dukung Quick-Add & NIK hash) |
| `PATCH` | `/api/persons/:id` | `x-owner-id` / `x-share-token` | Update biodata & NIK individu |
| `GET` | `/api/persons/:id/delete-impact` | `x-owner-id` / `x-share-token` | Cek dampak cabang sebelum hapus individu |
| `DELETE` | `/api/persons/:id` | `x-owner-id` / `x-share-token` | Hapus individu & bersihkan union kosong |
| `GET` | `/api/persons/check-nik-match` | `x-owner-id` / `x-share-token` | Cek kecocokan `nik_hash` lintas pohon `is_discoverable` |
| `POST` | `/api/trees/:treeId/unions` | `x-owner-id` / `x-share-token` | Buat relasi pasangan baru |
| `PATCH` | `/api/unions/:id` | `x-owner-id` / `x-share-token` | Update status/tanggal pernikahan |
| `DELETE` | `/api/unions/:id` | `x-owner-id` / `x-share-token` | Hapus relasi pasangan |
| `POST` | `/api/unions/:unionId/children` | `x-owner-id` / `x-share-token` | Kaitkan anak ke union |
| `DELETE` | `/api/unions/:unionId/children/:childId` | `x-owner-id` / `x-share-token` | Lepas relasi anak dari union |

---

## 🚀 Cara Menjalankan Aplikasi Secara Lokal

### Prasyarat
- **Node.js** v20+ (teruji pada v24.22.3) & **npm**
- **Docker Desktop** (untuk menjalankan PostgreSQL 16 lokal), atau PostgreSQL lokal yang aktif

### Opsi A — Cara Cepat di Windows (1-Klik)
Cukup *double-click* file `start.bat` di folder utama proyek atau jalankan dari PowerShell/CMD:

```powershell
.\start.bat
```

Script `start.bat` akan otomatis:
1. Menyalin `.env.example` ke `.env` jika belum ada.
2. Meng-install `node_modules` backend & frontend jika belum ada.
3. Menyalakan PostgreSQL via `docker compose up -d` dan menunggu database siap.
4. Menjalankan `npx prisma migrate deploy` (dan seeder awal jika database masih kosong).
5. Membuka terminal Backend (`http://localhost:3000/api`) & Frontend (`http://localhost:5173`) lalu membuka browser otomatis.

---

### Opsi B — Menjalankan Secara Manual (Step-by-Step)

#### 1. Jalankan Database PostgreSQL
```powershell
docker compose up -d
```
> Secara default container PostgreSQL 16 dipetakan ke port host **`5434`** (`POSTGRES_PORT`) agar tidak bentrok jika ada service PostgreSQL Windows di port `5432`.

#### 2. Setup & Jalankan Backend (`/backend`)
Salin environment variable:
```powershell
cd backend
copy .env.example .env
```
Isi default `backend/.env`:
```env
DATABASE_URL="postgresql://silsilahku:silsilahku_secret@localhost:5434/silsilahku?schema=public"
DIRECT_URL="postgresql://silsilahku:silsilahku_secret@localhost:5434/silsilahku?schema=public"
NIK_HASH_SECRET="silsilahku-dev-pepper-change-in-production-9f8e7d6c5b4a3210"
FRONTEND_URL="http://localhost:5173"
PORT=3000
```
Install dependency, terapkan migrasi, isi data contoh (opsional), dan jalankan server:
```powershell
npm install
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed
npm run start:dev
```
API berjalan di `http://localhost:3000/api`.

#### 3. Setup & Jalankan Frontend (`/frontend`)
Di terminal baru:
```powershell
cd frontend
copy .env.example .env
```
Isi `frontend/.env`:
```env
VITE_API_URL=http://localhost:3000
# Opsional: isi kredensial Supabase untuk fitur Live Presence & Broadcast di lokal
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```
Install dependency dan jalankan dev server:
```powershell
npm install
npm run dev
```
Aplikasi UI dapat dibuka di `http://localhost:5173`.

---

## 🧪 Menjalankan Pengujian & Build

### Backend Unit Tests (Jest)
Menguji `parseNIK` (laki-laki, perempuan `+40`, tahun kabisat, validasi format), `hashNIK` (HMAC-SHA256), dan algoritma `findRelationship`:
```powershell
cd backend
npm test
```

### Backend API & Database Integration Tests (Supertest)
Menguji isolasi `x-owner-id` (401/403), `POST /api/trees/demo`, CRUD `persons` & `unions`, proteksi NIK, dan seluruh skenario `PRIVATE` / `LINK_ONLY` / `LINK_EDIT`:
```powershell
cd backend
npm run test:e2e
```

### Production Build Check
```powershell
# Backend
cd backend
npm run build

# Frontend (Typecheck + Vite bundle)
cd frontend
npm run build
```

---

## 🤖 Tentang Pembuat

Proyek **SilsilahKu** ini — mulai dari perancangan arsitektur *monorepo*, skema database Prisma & migrasi PostgreSQL, implementasi backend NestJS, utilitas parsing/hashing NIK & kalkulator kekerabatan, antarmuka kanvas interaktif React Flow + `relatives-tree`, isolasi sesi & kolaborasi real-time tanpa login, penulisan pengujian otomatis, hingga setup GitHub, Supabase, dan deployment ke Vercel — **dibuat sepenuhnya oleh Antigravity** (AI agentic coding assistant dari tim Google DeepMind) berdasarkan spesifikasi pada [PRD.md](PRD.md), bukan ditulis secara manual oleh pemilik repositori (`Arasy41`).
