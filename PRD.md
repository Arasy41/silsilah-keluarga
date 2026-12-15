# Product Requirements Document (PRD): SilsilahKu

## 1. Product Overview
* **Nama Produk:** SilsilahKu (Aplikasi Silsilah Keluarga Digital)
* **Tujuan:** Menyediakan aplikasi web untuk mendokumentasikan, memvisualisasikan, dan menghubungkan silsilah keluarga besar secara otomatis, rapi, dan kolaboratif.
* **Core Value:**
  1. **Minim Friksi:** Input cepat menggunakan *Quick-Add* kontekstual dan *NIK Auto-Fill* (ekstraksi otomatis tanggal lahir & jenis kelamin).
  2. **Auto-Layout Rapi:** Bagan silsilah selalu tertata otomatis secara rapi tanpa perlu *drag-and-drop* manual, mendukung kasus kompleks (menikah lagi, cerai, saudara tiri/angkat).
  3. **Smart Auto-Connect:** Kemampuan mendeteksi kecocokan anggota keluarga lintas pohon silsilah menggunakan NIK terenkripsi (*hashed*) untuk penggabungan silsilah (*Merge Tree*).

---

## 2. Target Users
1. **Admin Keluarga (Creator):** Pengguna yang membuat dan mengelola bagan keluarga besar.
2. **Anggota Keluarga (Collaborator/Viewer):** Kerabat yang melihat silsilah, melengkapi data cabangnya sendiri, atau mengajukan penggabungan silsilah.

---

## 3. Technical Context & Constraints (Penting untuk Implementasi)
* **Batasan NIK & UU PDP:**
  * NIK (16 digit) **tidak** menyimpan data relasi keluarga dan API Dukcapil tidak terbuka untuk publik.
  * Digit ke-7 s.d. ke-12 NIK dapat diparsing di frontend untuk mendapatkan **Tanggal Lahir** dan **Jenis Kelamin** (tanggal > 40 = Perempuan, kurangi 40 untuk mendapat tanggal asli).
  * Untuk kepatuhan UU PDP, NIK **tidak boleh** disimpan dalam bentuk *plaintext*. Simpan hanya sebagai `nik_hash` (HMAC-SHA256 di backend) untuk kebutuhan pencocokan (*matching*) dan `nik_last4` untuk konfirmasi visual.
* **Arsitektur Data (Union-Based Model):**
  * **Dilarang** menggunakan struktur *tree* sederhana (`parent_id` pada tabel `persons`) karena gagal menangani pernikahan ulang (*remarriage*) dan perceraian.
  * Gunakan model **GEDCOM / Union-Based**: Pisahkan `persons` (individu) dan `unions` (pasangan/pernikahan). Anak terhubung ke `unions` melalui tabel `union_children`.

---

## 4. Functional Requirements

### 4.1. Phase 1: MVP (Core Engine)
* **F1: Manajemen Pohon Keluarga (Workspace)**
  * User dapat membuat satu atau lebih *Family Tree* (misal: "Keluarga Besar Bani Ahmad").
  * Pengaturan privasi: *Private* (hanya diundang) atau *Link-only* (read-only).
* **F2: Quick-Add & Relasi Kontekstual**
  * Klik pada satu node individu memunculkan aksi cepat:
    * `+ Tambah Pasangan` (otomatis membuat `Union` baru)
    * `+ Tambah Anak` (otomatis mengaitkan anak ke `Union` yang dipilih)
    * `+ Tambah Orang Tua` (otomatis membuat `Union` orang tua di atasnya)
    * `Edit Detail` & `Hapus`
* **F3: Smart NIK Input (Auto-Fill & Privacy)**
  * Input NIK bersifat opsional.
  * Jika 16 digit NIK valid dimasukkan, frontend otomatis mengisi field `birth_date` dan `gender`.
  * Backend menerima NIK, memvalidasi format, lalu menyimpan `nik_hash` (HMAC-SHA256 + server pepper) dan `nik_last4`. NIK mentah tidak pernah disimpan atau dikembalikan di response API.
* **F4: Auto-Layout Interactive Canvas**
  * Render bagan otomatis dari atas (leluhur) ke bawah (keturunan) menggunakan kalkulasi koordinat otomatis.
  * Kontrol canvas: Zoom in/out, Pan (geser), Fit-to-Screen, dan Focus on Person (jadikan seseorang sebagai pusat tampilan).
  * Indikator visual:
    * Warna border berbeda untuk Laki-laki (Biru) dan Perempuan (Pink/Rose).
    * Badge/gaya visual khusus untuk Almarhum/Almarhumah (`is_alive = false`).
    * Garis hubungan: Solid untuk `MARRIED`, putus-putus untuk `DIVORCED`.
* **F5: Pencarian & Kalkulator Hubungan (Relationship Finder)**
  * Search bar untuk mencari nama anggota keluarga dan langsung mengarahkan (*pan/zoom*) canvas ke node tersebut.
  * Fitur pilih 2 individu untuk menghitung hubungan kekerabatan (misal: "A adalah Sepupu dari B", "A adalah Paman dari B").

### 4.2. Phase 2: Smart Automation (Post-MVP)
* **F6: Cross-Tree Auto-Connect (Smart Merge)**
  * Jika `nik_hash` yang diinput cocok dengan node di pohon keluarga lain yang mengaktifkan `is_discoverable = true`, sistem mengirim notifikasi *Merge Request* ke pemilik pohon.
* **F7: Export Bagan**
  * Export canvas bagan ke format **PNG/SVG** resolusi tinggi atau **PDF** siap cetak.
* **F8: OCR Kartu Keluarga (KK)**
  * Upload foto KK -> Ekstrak JSON (Nama, NIK, Gender, Tgl Lahir, Status Hubungan) -> Preview & Konfirmasi -> Auto-generate 1 klaster keluarga inti.

---

## 5. Database Schema Design (PostgreSQL)

```sql
-- 1. Tabel Workspace Pohon Keluarga
CREATE TABLE trees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    description TEXT,
    owner_id UUID NOT NULL,
    is_discoverable BOOLEAN DEFAULT FALSE, -- Izinkan auto-connect via NIK hash
    created_at TIMESTAMP DEFAULT NOW()
);

-- 2. Tabel Individu (Person)
CREATE TABLE persons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tree_id UUID NOT NULL REFERENCES trees(id) ON DELETE CASCADE,
    full_name VARCHAR(150) NOT NULL,
    nickname VARCHAR(100),
    gender VARCHAR(10) CHECK (gender IN ('MALE', 'FEMALE')) NOT NULL,
    birth_date DATE,
    death_date DATE,
    is_alive BOOLEAN DEFAULT TRUE,
    photo_url TEXT,
    nik_hash VARCHAR(64), -- HMAC-SHA256 hash untuk matching
    nik_last4 VARCHAR(4), -- 4 digit terakhir untuk verifikasi visual
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_persons_nik_hash ON persons(nik_hash) WHERE nik_hash IS NOT NULL;
CREATE INDEX idx_persons_tree_id ON persons(tree_id);

-- 3. Tabel Pernikahan / Pasangan (Union)
CREATE TABLE unions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tree_id UUID NOT NULL REFERENCES trees(id) ON DELETE CASCADE,
    partner1_id UUID REFERENCES persons(id) ON DELETE SET NULL,
    partner2_id UUID REFERENCES persons(id) ON DELETE SET NULL,
    status VARCHAR(20) CHECK (status IN ('MARRIED', 'DIVORCED', 'WIDOWED', 'UNKNOWN')) DEFAULT 'MARRIED',
    marriage_date DATE,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_unions_tree_id ON unions(tree_id);

-- 4. Tabel Relasi Anak ke Union (Union Children)
CREATE TABLE union_children (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    union_id UUID NOT NULL REFERENCES unions(id) ON DELETE CASCADE,
    child_id UUID NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
    relation_type VARCHAR(20) CHECK (relation_type IN ('BIOLOGICAL', 'ADOPTED', 'STEP')) DEFAULT 'BIOLOGICAL',
    birth_order INT,
    UNIQUE(union_id, child_id)
);
```

---

## 6. API Specification (Core Endpoints)

| Method | Endpoint | Deskripsi |
| :--- | :--- | :--- |
| `POST` | `/api/trees` | Membuat workspace silsilah baru |
| `GET` | `/api/trees/:treeId/graph` | Mengambil seluruh `persons`, `unions`, dan `union_children` dalam format JSON siap render |
| `POST` | `/api/trees/:treeId/persons` | Menambah individu baru (opsi langsung hubungkan ke `union_id` sebagai anak/pasangan) |
| `PATCH` | `/api/persons/:id` | Update biodata individu (termasuk parsing & hashing NIK) |
| `DELETE` | `/api/persons/:id` | Hapus individu (beri peringatan jika menyebabkan cabang terputus) |
| `POST` | `/api/trees/:treeId/unions` | Membuat relasi pasangan baru antara 2 `person_id` |
| `GET` | `/api/persons/check-nik-match` | Cek apakah `nik_hash` cocok dengan node di tree lain yang `is_discoverable = true` |

---

## 7. UI/UX Guidelines
* **Node Card:** Ukuran seragam (misal `180px x 80px`), menampilkan Avatar/Inisial, Nama Lengkap, Tahun Lahir–Wafat (misal `1965 - 2020`), dan border warna sesuai gender.
* **Empty State:** Saat tree baru dibuat, tampilkan 1 node awal di tengah bertuliskan *"Mulai dari Dirimu / Leluhur"* dengan tombol `+` di atas (Orang Tua), samping (Pasangan), dan bawah (Anak).
* **Side Drawer:** Klik pada node membuka *Side Drawer* di sisi kanan layar untuk melihat/edit detail agar user tetap bisa melihat konteks keseluruhan bagan.

---

## 8. Recommended Tech Stack
* **Backend:** Node.js (NestJS / Express) + TypeScript + PostgreSQL + Prisma ORM.
* **Frontend:** React (Next.js / Vite) + Tailwind CSS.
* **Visualisasi & Auto-Layout:**
  * **`relatives-tree`**: Engine kalkulasi koordinat (X, Y) khusus struktur keluarga.
  * **`@xyflow/react` (React Flow)**: Rendering canvas interaktif, zoom/pan, dan custom node card.

---

## 9. Execution Roadmap (Milestones)

1. **Milestone 1: Project Setup & Database**
   * Inisialisasi monorepo/project (Frontend & Backend).
   * Setup PostgreSQL & Prisma schema sesuai Bagian 5.
   * Buat seeder data dummy 3 generasi (Kakek-Nenek -> 2 Anak & Pasangan -> 4 Cucu).
2. **Milestone 2: Core API & NIK Utility**
   * Implementasi helper `parseNIK(nik)` (frontend) dan `hashNIK(nik)` (backend).
   * Implementasi CRUD API untuk `trees`, `persons`, `unions`, dan endpoint `GET /api/trees/:treeId/graph`.
3. **Milestone 3: Auto-Layout Canvas**
   * Buat adapter untuk mengubah data dari `/graph` ke format input `relatives-tree`.
   * Render hasil koordinat menggunakan `@xyflow/react` (React Flow) dengan custom Node Card.
4. **Milestone 4: Interactive Quick-Add & Side Drawer**
   * Implementasi Side Drawer untuk detail & edit person.
   * Implementasi tombol `+ Tambah Orang Tua / Pasangan / Anak` yang langsung memanggil API dan me-refresh layout secara real-time.
5. **Milestone 5: Search & Export**
   * Tambahkan fitur pencarian nama dengan auto-focus/pan ke node.
   * Tambahkan fitur Export bagan ke PNG/PDF.