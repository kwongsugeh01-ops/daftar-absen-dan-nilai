# SIAS — Sistem Informasi Akademik Siswa

[![React](https://img.shields.io/badge/React-19.0.1-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0.2-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.3.0-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3.3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Dexie.js](https://img.shields.io/badge/IndexedDB-Dexie_4.4.7-7B3FE4?style=flat-square)](https://dexie.org/)
[![PWA](https://img.shields.io/badge/PWA-Offline_Ready-6D546E?style=flat-square)](https://vite-plugin-pwa.netlify.app/)
[![Cloudflare Pages](https://img.shields.io/badge/Cloudflare_Pages-Ready-F38020?style=flat-square&logo=cloudflarepages&logoColor=white)](https://pages.cloudflare.com/)
[![Cloudflare D1](https://img.shields.io/badge/Cloudflare_D1-SQLite_Edge-F38020?style=flat-square&logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/d1/)

> **SIAS (Sistem Informasi Akademik Siswa)** adalah aplikasi web manajemen akademik sekolah berbasis **Hybrid Local-First & Cloudflare D1** (Progressive Web App) untuk mengelola data kelas, biodata siswa, absensi harian, rekapitulasi kehadiran, penilaian akademik berbobot, hingga pencetakan rapor resmi (PDF). Aplikasi berjalan mulus secara **offline di IndexedDB lokal**, dan otomatis terhubung ke **Cloudflare D1 (SQLite Edge)** melalui Cloudflare Pages Functions (`/functions/api/*`) saat di-deploy dengan binding `DB`.

---

## Daftar Isi

1. [Deskripsi Aplikasi](#-deskripsi-aplikasi)
2. [Fitur Utama Sistem](#-fitur-utama-sistem)
3. [Arsitektur & Tech Stack](#-arsitektur--tech-stack)
4. [Struktur Direktori Proyek](#-struktur-direktori-proyek)
5. [Cara Kerja Sistem](#-cara-kerja-sistem)
6. [Alur Kerja Sistem (Flowchart)](#-alur-kerja-sistem-flowchart)
7. [Desain & Struktur Database Lengkap](#-desain--struktur-database-lengkap)
8. [Panduan Instalasi, Pengembangan & Deployment Cloudflare Pages](#-panduan-instalasi--pengembangan)
9. [Alur Operasional Penggunaan](#-alur-operasional-penggunaan)

---

## 1. Deskripsi Aplikasi

### Latar Belakang
Banyak satuan pendidikan di tingkat sekolah dasar hingga menengah membutuhkan sistem pencatatan administrasi akademik (induk siswa, daftar hadir harian, leger nilai, dan rapor) yang cepat, rapi, dan terstruktur. Namun, tidak semua sekolah memiliki infrastruktur server, anggaran berlangganan layanan *cloud*, atau koneksi internet yang stabil di ruang kelas maupun ruang tata usaha.

**SIAS** dirancang untuk menjawab kebutuhan tersebut melalui pendekatan arsitektur **100% Client-Side Local Database**:
- **Zero-Backend & Zero-Cloud**: Tidak menggunakan Firebase, Supabase, API eksternal, maupun server database jarak jauh. Seluruh transaksi CRUD (*Create, Read, Update, Delete*) berjalan langsung di browser pengguna.
- **Penyimpanan Permanen Lokal (IndexedDB)**: Menggunakan **IndexedDB** melalui pustaka **Dexie.js** (`SIAS_Academic_DB`) yang dipadukan dengan permintaan *Persistent Storage* (`navigator.storage.persist()`), sehingga data tetap aman tersimpan di perangkat meskipun tab ditutup, halaman di-*refresh*, atau perangkat dalam keadaan mati total.
- **Kemampuan Offline Penuh (PWA)**: Dilengkapi *Service Worker* berbasis Workbox (`vite-plugin-pwa`) yang menyimpan seluruh aset aplikasi (`HTML`, `JS`, `CSS`, ikon, dan *cache* font) secara lokal sehingga aplikasi tetap dapat dibuka dan dioperasikan 100% *offline* setelah kunjungan pertama, serta dapat diinstal layaknya aplikasi desktop/mobile (*Standalone App*).
- **Portabilitas Data Penuh**: Menyediakan mekanisme *Backup & Restore* dalam format **JSON** maupun **Excel Multi-Sheet (`.xlsx`)**, serta pelaporan formal **PDF** ber-kop sekolah lengkap dengan logo dan blok tanda tangan.

---

## 2. Fitur Utama Sistem

Aplikasi terdiri atas **9 modul terintegrasi** yang dapat diakses langsung melalui panel navigasi sidebar tanpa guliran vertikal:

| No | Modul | Ringkasan Fungsionalitas |
| :-: | :--- | :--- |
| 1 | **Dashboard Utama** | Ringkasan KPI sekolah (total siswa, rasio L/P, jumlah kelas, kehadiran hari ini, rata-rata nilai), kalender absensi interaktif, grafik tren kehadiran (*Bar Chart*), grafik perkembangan nilai per mata pelajaran (*Line Chart*), serta 3 kartu progres melingkar (*Circular Progress Ring*). |
| 2 | **Manajemen Kelas** | Pengelolaan master kelas (`Nama Kelas`, `Wali Kelas`, `Tahun Ajaran`), penghitungan jumlah siswa otomatis per kelas, pratinjau daftar siswa di kelas terkait, pencarian, filter tahun ajaran, dan proteksi penghapusan kelas yang masih memiliki siswa. |
| 3 | **Manajemen Data Siswa** | CRUD biodata lengkap siswa (`NIS`, `NISN`, `Nama`, `Jenis Kelamin`, `TTL`, `Alamat`, `Nama & No. HP Orang Tua`, `Kelas`, `Tahun Ajaran`), pencarian berdasarkan Nama/NIS/NISN, filter kelas, modal profil detail statistik siswa, **Import Excel/CSV** dengan validasi baris otomatis + unduh template, serta **Export Excel & PDF**. |
| 4 | **Absensi Harian** | Pencatatan daftar hadir berbasis pasangan unik `(Tanggal, Kelas)`. Status pilihan: **Hadir**, **Izin**, **Sakit**, **Alpa**, kolom catatan per siswa, tombol cepat *Tandai Semua Hadir*, kunci mode baca setelah tersimpan dengan tombol *Edit Absensi*, serta *Reset Absensi* dengan konfirmasi. |
| 5 | **Rekap Absensi** | Laporan kehadiran periode **Harian**, **Mingguan**, **Bulanan**, dan **Semester**; filter per kelas dan pencarian nama/NIS; kalkulasi total H/I/S/A serta persentase kehadiran; grafik visualisasi kehadiran; dan **Export Excel & PDF**. |
| 6 | **Nilai Siswa** | Dua mode kerja: **Input Satuan** (modal dengan pratinjau skor akhir langsung) dan **Input Massal (Spreadsheet)** untuk seluruh siswa dalam satu kelas. Komponen penilaian: `Tugas`, `Harian`, `Praktik`, `UTS`, `UAS` dengan kalkulasi Nilai Akhir, Predikat, serta **Ranking Otomatis**, filter kelas/mapel/semester, dan **Export Excel & PDF**. |
| 7 | **Laporan Hasil Belajar (Rapor)** | Pratinjau rapor formal siswa per semester & tahun ajaran lengkap dengan kop sekolah, identitas siswa, tabel nilai seluruh mata pelajaran, rata-rata nilai, predikat umum, **peringkat kelas**, rekapitulasi absensi semester terkait, blok tanda tangan (Orang Tua, Kepala Sekolah, Wali Kelas), serta tombol **Cetak PDF** & cetak browser (`window.print()`). |
| 8 | **Pengaturan Aplikasi** | Konfigurasi identitas sekolah (`Nama`, `Alamat`, `Kepala Sekolah`, `Operator/Guru`, `Tahun Ajaran Aktif`, `Semester Aktif`), unggah & kompresi **Logo Sekolah** (otomatis di-resize maksimal 256px ke PNG Base64), kustomisasi daftar **Mata Pelajaran**, pengaturan **Bobot Penilaian** (wajib total 100% + opsi hitung ulang seluruh nilai lama), dan batas **Predikat Nilai**. |
| 9 | **Backup & Restore** | Pemantauan jumlah record pada IndexedDB, **Backup & Restore JSON** utuh (termasuk logo dan pengaturan), **Export & Import Excel Multi-Sheet** (`Pengaturan`, `Kelas`, `Siswa`, `Absensi`, `Nilai`), serta fitur **Hapus Seluruh Data** dengan pengamanan konfirmasi berlapis (2 tahap + pengetikan frasa verifikasi `HAPUS SEMUA DATA`). |

---

## 3. Arsitektur & Tech Stack

### Diagram Arsitektur Sistem (Dual-Mode: Cloudflare D1 + IndexedDB)

```mermaid
flowchart TB
    subgraph Browser["Lingkungan Browser Pengguna (Offline-First PWA)"]
        UI["Lapisan Presentasi\nReact 19 + Tailwind CSS v4 + Motion + Recharts"]
        Logic["Lapisan Logika & Repository Terpadu\ndatabase.ts + calculations.ts + exporters.ts"]
        Reactivity["Reaktivitas Data\nDexie liveQuery Observable Subscriptions"]

        subgraph LocalStorageLayer["Lapisan Penyimpanan Lokal"]
            IDB[("IndexedDB: SIAS_Academic_DB\nCache Lokal & Offline Fallback")]
            LS[("LocalStorage\nsias_active_page, sias_sidebar_collapsed")]
        end

        subgraph PWA["Lapisan Offline & Caching"]
            SW["Service Worker (Workbox)\nPrecache App Shell (Bypass /api/*)"]
        end
    end

    subgraph Cloudflare["Cloudflare Pages Edge (Opsional saat Binding D1 Aktif)"]
        Functions["Cloudflare Pages Functions\n/functions/api/* (REST Parameterized API)"]
        D1[("Cloudflare D1 (SQLite)\nsias-academic-db (Binding: DB)")]
    end

    User(("Guru / Operator")) <-->|"Interaksi UI & Cetak PDF"| UI
    UI <-->|"Mutasi & Query Terpadu"| Logic
    UI <-->|"State & Navigasi"| LS
    Logic -->|"Jika /api/health bound=true"| Functions
    Functions <-->|"Prepared Statements SQLite"| D1
    Logic -->|"Simpan / Sinkronisasi Cache Lokal"| IDB
    IDB -->|"Emit Perubahan Real-time"| Reactivity
    Reactivity -->|"Perbarui State React"| UI
    SW -->|"Melayani Aset Secara Offline"| UI
```

### Rincian Teknologi (*Tech Stack*)

| Kategori | Teknologi / Pustaka | Versi | Peran dalam Sistem |
| :--- | :--- | :---: | :--- |
| **Core Framework** | React & React DOM | `19.0.1` | Membangun antarmuka SPA (*Single Page Application*) berbasis komponen fungsional dan Hooks. |
| **Bahasa Pemrograman** | TypeScript | `7.0.2` | Menjamin keamanan tipe (*type safety*) pada seluruh model data akademik dan utilitas. |
| **Build Tool** | Vite | `8.3.0` | Bundler modul modern dan *dev server* cepat. |
| **Styling UI** | Tailwind CSS (`@tailwindcss/vite`) | `4.3.3` | Framework CSS *utility-first* dengan palet warna *warm alabaster cream*, *soft mauve*, dan *dusty plum*. |
| **Animasi & Transisi** | Motion (`motion/react`) | `12.23.24` | Efek transisi halaman, modal *spring*, *gliding active sidebar pill*, dan animasi progres. |
| **Ikonografi** | Lucide React | `0.546.0` | Set ikon vektor konsisten untuk navigasi, tombol aksi, dan indikator visual. |
| **Visualisasi Grafik** | Recharts | `3.11.3` | Merender *Bar Chart* statistik absensi dan *Line Chart* perkembangan nilai secara responsif. |
| **Database Lokal** | Dexie.js (IndexedDB Wrapper) | `4.4.7` | Mengelola skema database `SIAS_Academic_DB`, indeks majemuk unik, transaksi atomik, dan `liveQuery`. |
| **Pengolah Spreadsheet** | SheetJS (`xlsx`) | `0.18.5` | Parsing file import `.xlsx`/`.xls`/`.csv` serta menghasilkan file ekspor Excel tunggal maupun multi-sheet. |
| **Generator Dokumen PDF** | `jspdf` & `jspdf-autotable` | `4.2.1` & `5.0.9` | Menghasilkan laporan PDF formal (Data Siswa, Rekap Absensi, Daftar Nilai, dan Rapor) lengkap dengan kop & tanda tangan. |
| **Offline & PWA** | `vite-plugin-pwa` (Workbox) | `2.0.0` | Registrasi *Service Worker* otomatis (`autoUpdate`), manifest instalasi, dan *precaching* aset. |

---

## 4. Struktur Direktori Proyek

```text
/
├── .node-version                   # Penentu versi Node.js (v22) otomatis untuk Cloudflare Pages
├── index.html                      # Entry HTML, metadata SEO/OG, dan pemuatan font Google
├── metadata.json                   # Metadata identitas aplikasi
├── package.json                    # Daftar dependensi dan skrip npm
├── tsconfig.json                   # Konfigurasi TypeScript
├── vite.config.ts                  # Konfigurasi Vite, Tailwind, dan VitePWA (Workbox)
├── wrangler.toml                   # Konfigurasi output build Cloudflare Pages & binding D1 (DB)
├── migrations/
│   └── 0001_initial.sql            # Skema migrasi SQLite Cloudflare D1 (tabel, FK, indeks)
├── functions/                      # Cloudflare Pages Functions (API Edge untuk D1)
│   ├── _lib/d1Helpers.ts           # Helper respons JSON, validasi ID, & inisialisasi tabel D1
│   └── api/
│       ├── health.ts               # GET /api/health (deteksi binding DB)
│       ├── bootstrap.ts            # GET /api/bootstrap (sinkronisasi awal seluruh tabel)
│       ├── settings.ts             # GET, PUT /api/settings (+ hitung ulang nilai)
│       ├── classes.ts              # GET, POST /api/classes
│       ├── classes/[id].ts         # PUT, DELETE /api/classes/:id
│       ├── students.ts             # GET, POST /api/students
│       ├── students/[id].ts        # PUT (cascade classId), DELETE /api/students/:id
│       ├── students/bulk.ts        # POST /api/students/bulk (import massal)
│       ├── attendance.ts           # GET, PUT, DELETE /api/attendance
│       ├── grades.ts               # GET, POST /api/grades
│       ├── grades/[id].ts          # PUT, DELETE /api/grades/:id
│       ├── grades/bulk.ts          # POST /api/grades/bulk (upsert spreadsheet)
│       └── backup.ts               # POST (restore full backup), DELETE (reset/wipe)
├── public/                         # Aset statis, ikon PWA & aturan Cloudflare Pages
│   ├── _headers                    # Aturan HTTP Cache-Control (termasuk /api/* no-store)
│   ├── _redirects                  # Fallback routing SPA (/* /index.html 200) di Cloudflare Pages
│   ├── icon.svg
│   ├── apple-touch-icon.png
│   ├── pwa-192x192.png
│   ├── pwa-512x512.png
│   └── pwa-maskable-512x512.png
└── src/
    ├── main.tsx                    # Bootstrap React DOM & registrasi Service Worker PWA
    ├── App.tsx                     # Root controller, initDatabaseAndSync, & langganan liveQuery
    ├── index.css                   # Konfigurasi Tailwind v4, font, variabel tema, & @media print
    ├── types/
    │   ├── academic.ts             # Definisi interface TypeScript (Entitas DB, Settings, Payload)
    │   └── cloudflare-d1.d.ts      # Definisi tipe TypeScript Cloudflare D1 & PagesFunction
    ├── db/
    │   ├── d1Client.ts             # Klien HTTP REST untuk /api/* & detektor status D1
    │   └── database.ts             # Repository terpadu (Cloudflare D1 + IndexedDB Dexie sync)
    ├── utils/
    │   ├── calculations.ts         # Rumus nilai akhir, predikat, format tanggal ID, & batas periode
    │   ├── exporters.ts            # Engine Import/Export Excel, CSV, JSON, dan Generator PDF
    │   └── preferences.ts          # Persistensi preferensi UI di LocalStorage
    ├── components/
    │   ├── WelcomeScreen.tsx       # Layar selamat datang pertama kali (Nama, Jenjang, Alamat)
    │   ├── Layout.tsx              # Kerangka aplikasi (Sidebar Mauve dengan efek glide, Header, Quick Search)
    │   ├── MotionPrimitives.tsx    # Komponen animasi (AnimatedModal, AnimatedSection, CircularProgressRing)
    │   ├── ConfirmModal.tsx        # Modal konfirmasi reusable untuk aksi destruktif/penting
    │   ├── EmptyState.tsx          # Tampilan kondisi data kosong beserta tombol CTA terarah
    │   ├── PWAInstallButton.tsx    # Indikator status offline & tombol instalasi PWA
    │   └── Toast.tsx               # Sistem notifikasi toast (success, error, info)
    └── pages/
        ├── DashboardPage.tsx       # Halaman Ringkasan Utama, Kalender, Grafik & Progress Ring
        ├── ClassesPage.tsx         # Halaman Manajemen Kelas
        ├── StudentsPage.tsx        # Halaman Manajemen Data Siswa, Profil, & Import/Export
        ├── AttendancePage.tsx      # Halaman Pencatatan Absensi Harian
        ├── AttendanceRecapPage.tsx # Halaman Rekapitulasi & Grafik Absensi
        ├── GradesPage.tsx          # Halaman Pengelolaan Nilai (Mode Satuan & Spreadsheet)
        ├── ReportCardPage.tsx      # Halaman Pratinjau & Cetak Rapor Siswa
        ├── SettingsPage.tsx        # Halaman Pengaturan Sekolah, Bobot, Predikat, & Mapel
        └── BackupPage.tsx          # Halaman Backup/Restore (JSON & Excel) & Reset Data
```

---

## 5. Cara Kerja Sistem

### A. Siklus Inisialisasi & Sinkronisasi Dual-Engine (*D1 + IndexedDB*)
1. Saat aplikasi pertama kali dimuat melalui `src/main.tsx`, *Service Worker* PWA langsung didaftarkan (`registerSW({ immediate: true })`) untuk menyiapkan *cache offline* (rute `/api/*` dikecualikan agar tidak pernah di-*intercept* menjadi halaman HTML).
2. Komponen root `App.tsx` memanggil fungsi `initDatabaseAndSync()` yang:
   - Meminta izin penyimpanan persisten ke browser melalui `navigator.storage.persist()`.
   - Memanggil `checkD1Status()` ke `/api/health` untuk memeriksa apakah respons ber-header `application/json` dan `{ ok: true, bound: true }`.
   - **Mode Cloudflare D1**: Jika `bound === true`, sistem mengunduh seluruh tabel awal dari `/api/bootstrap` dan menyinkronkannya ke cache **IndexedDB** lokal. Seluruh operasi tulis berikutnya dikirimkan ke D1 terlebih dahulu lalu memperbarui IndexedDB.
   - **Mode Offline / Browser Lokal**: Jika berjalan tanpa Cloudflare D1 (lokal / pratinjau / offline), aplikasi beralih otomatis ke `ensureAppSettings()` pada **IndexedDB** tanpa error apa pun.
   - Apabila belum ada konfigurasi sekolah (`onboardingCompleted: false`), aplikasi menampilkan **Welcome Screen** kosong untuk mengisi Nama Sekolah, Jenjang (`PAUD`, `SD`, `SMP`, `SMA`), dan Alamat.
3. `App.tsx` mendaftarkan 5 *observable subscription* menggunakan `dexie` `liveQuery()` pada tabel `classes`, `students`, `attendance`, `grades`, dan `settings`, sehingga setiap perubahan data langsung memperbarui UI secara *real-time*.

### B. Formula Perhitungan Nilai Akhir & Predikat Otomatis
Nilai akhir setiap siswa pada suatu mata pelajaran dihitung secara dinamis menggunakan fungsi `calculateFinalScore()` pada `src/utils/calculations.ts`:

$$\text{Nilai Akhir} = \text{round}\left( \frac{(T \times B_T) + (H \times B_H) + (P \times B_P) + (UTS \times B_{UTS}) + (UAS \times B_{UAS})}{B_T + B_H + B_P + B_{UTS} + B_{UAS}} \times 100 \right) \div 100$$

**Keterangan:**
- $T, H, P, UTS, UAS$: Nilai komponen Tugas, Harian, Praktik, UTS, dan UAS (dibatasi rentang `0` – `100` melalui `clampScore()`).
- $B_T, B_H, B_P, B_{UTS}, B_{UAS}$: Persentase bobot masing-masing komponen (default masing-masing `20%`, total wajib `100%`).
- **Penentuan Predikat (`getPredicate()`)**: Aturan predikat diurutkan berdasarkan `minScore` tertinggi ke terendah. Nilai akhir dicocokkan dengan aturan pertama yang memenuhi syarat `finalScore >= rule.minScore`.
  - Default aturan predikat: `A` ($\ge 90$, *Sangat Baik*), `B` ($\ge 80$, *Baik*), `C` ($\ge 70$, *Cukup*), `D` ($\ge 0$, *Perlu Bimbingan*).
- **Hitung Ulang Massal (*Recalculation*)**: Saat pengguna mengubah bobot atau batas predikat di menu **Pengaturan Aplikasi** dan mencentang opsi hitung ulang, sistem menjalankan transaksi `db.transaction('rw', [db.settings, db.grades])` untuk memperbarui `finalScore` dan `predicate` seluruh rekaman nilai yang sudah ada secara otomatis.

### C. Perhitungan Peringkat Kelas & Batas Periode Waktu
- **Ranking Mata Pelajaran (Menu Nilai Siswa)**: Baris nilai yang telah difilter diurutkan secara *descending* berdasarkan `finalScore` untuk menghasilkan kolom peringkat (`#1`, `#2`, dst.).
- **Peringkat Kelas di Rapor (Menu Laporan Hasil Belajar)**: Sistem menghitung rata-rata seluruh mata pelajaran setiap siswa di kelas pada `semester` dan `academicYear` yang sama, mengurutkan dari rata-rata tertinggi, lalu menentukan posisi siswa (`Peringkat X dari Y siswa`).
- **Kalkulasi Batas Periode Rekap Absensi**:
  - **Harian**: `start = anchorDate`, `end = anchorDate`.
  - **Mingguan (`getWeekBounds`)**: Otomatis menghitung rentang hari **Senin hingga Minggu** dari tanggal yang dipilih.
  - **Bulanan (`getMonthBounds`)**: Tanggal `01` hingga hari terakhir bulan tersebut (`new Date(y, m, 0)`).
  - **Semester (`getSemesterBounds`)**: Semester **Ganjil** mencakup `1 Juli – 31 Desember` tahun awal ajaran; Semester **Genap** mencakup `1 Januari – 30 Juni` tahun akhir ajaran.

### D. Integritas Referensial & Transaksi Atomik
Karena IndexedDB adalah database NoSQL berbasis object store (tidak memiliki *foreign key constraint* bawaan seperti SQL), SIAS menegakkan integritas data di level logika aplikasi:
1. **Proteksi Hapus Kelas**: Kelas tidak dapat dihapus apabila masih terdapat siswa dengan `classId` merujuk ke kelas tersebut (`ClassesPage.tsx`).
2. **Sinkronisasi Perpindahan Kelas Siswa**: Ketika data siswa diedit dan dipindahkan ke kelas lain, seluruh riwayat `attendance` dan `grades` milik `studentId` tersebut otomatis diperbarui `classId`-nya (`StudentsPage.tsx`).
3. **Penghapusan Berantai (*Cascade Delete*) Atomik**: Menghapus seorang siswa dijalankan di dalam transaksi `db.transaction('rw', [db.students, db.attendance, db.grades])` untuk menghapus biodata siswa beserta seluruh catatan absensi dan nilainya secara bersamaan agar tidak meninggalkan *orphan records*.
4. **Kunci Unik Majemuk (*Compound Unique Indexes*)**:
   - Kelas unik berdasarkan `[name+academicYear]`.
   - Siswa unik berdasarkan `nis`.
   - Absensi unik per hari/kelas/siswa melalui `[date+classId+studentId]`.
   - Nilai unik per siswa/mapel/semester/tahun ajaran melalui `[studentId+subject+semester+academicYear]`.

---

## 6. Alur Kerja Sistem (Flowchart)

### 6.1 Flowchart Utama Sistem & Navigasi

```mermaid
flowchart TD
    Start(["Pengguna Membuka Aplikasi SIAS"]) --> InitPWA["Registrasi Service Worker PWA\ndan Muat Bundle Aplikasi"]
    InitPWA --> CheckDB["Panggil ensureAppSettings()\nMinta Persistent Storage Browser"]
    CheckDB --> HasSettings{"Rekaman settings\n'main' tersedia?"}
    HasSettings -- "Tidak" --> SeedDefault["Simpan DEFAULT_SETTINGS\nke IndexedDB"]
    HasSettings -- "Ya" --> SubscribeDB["Jalankan liveQuery() pada\n5 Tabel IndexedDB"]
    SeedDefault --> SubscribeDB
    SubscribeDB --> LoadPrefs["Baca Preferensi UI dari LocalStorage\nsias_active_page & sidebar_collapsed"]
    LoadPrefs --> RenderLayout["Tampilkan Layout Utama\nSidebar + Header + Halaman Aktif"]

    RenderLayout --> NavChoice{"Pilih Menu Navigasi"}
    NavChoice -->|"Dashboard"| P1["Dashboard Utama\nKPI, Kalender, Grafik, Ring"]
    NavChoice -->|"Kelas"| P2["Manajemen Kelas\nCRUD Kelas & Wali Kelas"]
    NavChoice -->|"Siswa"| P3["Data Siswa\nCRUD, Profil, Import/Export"]
    NavChoice -->|"Absensi"| P4["Absensi Harian\nInput Hadir/Izin/Sakit/Alpa"]
    NavChoice -->|"Rekap"| P5["Rekap Absensi\nFilter Periode, Grafik, Export"]
    NavChoice -->|"Nilai"| P6["Nilai Siswa\nMode Satuan & Spreadsheet"]
    NavChoice -->|"Rapor"| P7["Laporan Hasil Belajar\nPratinjau & Cetak PDF"]
    NavChoice -->|"Pengaturan"| P8["Pengaturan Aplikasi\nSekolah, Logo, Bobot, Mapel"]
    NavChoice -->|"Backup"| P9["Backup & Restore\nJSON, Excel, & Reset Data"]

    P2 & P3 & P4 & P6 & P8 & P9 -->|"Mutasi Data ke IndexedDB"| AutoSync["liveQuery Emit Data Terbaru\nke Seluruh Halaman Secara Real-Time"]
    AutoSync --> RenderLayout
```

### 6.2 Flowchart Manajemen Data Siswa & Import Excel/CSV

```mermaid
flowchart TD
    StartSiswa(["Menu Manajemen Data Siswa"]) --> CheckKelas{"Sudah ada minimal\n1 kelas terdaftar?"}
    CheckKelas -- "Belum" --> RedirectKelas["Tampilkan EmptyState\nArahkan ke Manajemen Kelas"]
    CheckKelas -- "Sudah" --> ActionMode{"Pilih Metode Input"}

    ActionMode -->|"Manual (Form Modal)"| InputForm["Isi Biodata Siswa\nNIS, NISN, Nama, JK, Kelas, dll"]
    InputForm --> ValManual{"Validasi:\nNIS/Nama terisi & NIS/NISN unik?"}
    ValManual -- "Tidak" --> ErrManual["Tampilkan Pesan Error di Form"] --> InputForm
    ValManual -- "Ya" --> SaveMode{"Mode Tambah\natau Edit?"}
    SaveMode -- "Tambah" --> DbAdd["db.students.add()"]
    SaveMode -- "Edit" --> CheckMoveClass{"Kelas siswa\nberubah?"}
    CheckMoveClass -- "Ya" --> UpdateCascade["Update siswa + sinkronkan classId\npada tabel attendance & grades"]
    CheckMoveClass -- "Tidak" --> DbUpdate["db.students.update()"]

    ActionMode -->|"Import Excel / CSV"| UploadFile["Pilih File .xlsx / .xls / .csv"]
    UploadFile --> ParseSheet["parseStudentImportFile()\nNormalisasi Header & Format Tanggal"]
    ParseSheet --> LoopRow["Iterasi Tiap Baris Data"]
    LoopRow --> ValRow{"NIS & Nama ada?\nNIS tidak duplikat?\nNama Kelas terdaftar?"}
    ValRow -- "Tidak" --> AddError["Catat ke Daftar Baris Error"]
    ValRow -- "Ya" --> AddValid["Masukkan ke Daftar Siap Impor"]
    AddError & AddValid --> ShowPreview["Tampilkan Pratinjau Impor\nJumlah Valid vs Baris Ditolak"]
    ShowPreview --> ConfirmImport{"Klik Tombol\nImport Siswa?"}
    ConfirmImport -- "Ya" --> BulkAdd["db.students.bulkAdd() ke IndexedDB"]

    DbAdd & UpdateCascade & DbUpdate & BulkAdd --> ToastDone(["Tampilkan Notifikasi Sukses\nTabel Terbarui Otomatis"])
```

### 6.3 Flowchart Absensi Harian & Rekapitulasi

```mermaid
flowchart TD
    StartAbsen(["Menu Absensi Harian"]) --> SelectFilter["Pilih Kelas dan Tanggal Absensi"]
    SelectFilter --> QueryAbsen["Filter Catatan Absensi\nberdasarkan classId & date"]
    QueryAbsen --> HasSaved{"Data absensi tanggal\n& kelas ini sudah ada?"}

    HasSaved -- "Belum Ada" --> DraftDefault["Inisialisasi Draft Semua Siswa\ndengan Status Default: Hadir"]
    HasSaved -- "Sudah Tersimpan" --> LockMode["Muat Data Tersimpan\ndan Aktifkan Mode Terkunci"]

    LockMode --> UserAction{"Aksi Pengguna"}
    UserAction -->|"Klik Edit Absensi"| EditMode["Buka Kunci Input Status & Catatan"]
    UserAction -->|"Klik Reset Absensi"| ConfirmReset{"Konfirmasi Modal\nReset Absensi?"}
    ConfirmReset -- "Ya" --> DeleteDay["Hapus Record Tanggal & Kelas Ini\ndari db.attendance"] --> DraftDefault

    DraftDefault --> EditMode
    EditMode --> FillAtt["Ubah Status (Hadir/Izin/Sakit/Alpa)\natau Klik 'Tandai Semua Hadir' & Isi Catatan"]
    FillAtt --> ClickSave["Klik Simpan Absensi"]
    ClickSave --> TxAbsen["Transaksi IndexedDB (db.attendance):\n1. Hapus data lama tanggal & kelas tsb\n2. bulkAdd() data absensi terbaru"]
    TxAbsen --> LockMode
```

### 6.4 Flowchart Pengelolaan Nilai & Cetak Rapor PDF

```mermaid
flowchart TD
    StartNilai(["Menu Nilai Siswa"]) --> SelectInputMode{"Pilih Mode Input"}

    SelectInputMode -->|"Mode Satuan (Modal)"| FillSingle["Pilih Kelas, Siswa, Mapel,\nSemester, Tahun Ajaran & 5 Nilai"]
    FillSingle --> CheckDup{"Kombinasi Siswa + Mapel +\nSemester + TA sudah ada?"}
    CheckDup -- "Ya (Saat Tambah)" --> ErrDup["Tolak Duplikat & Beri Peringatan"]
    CheckDup -- "Tidak / Mode Edit" --> CalcScore["Hitung Nilai Akhir via calculateFinalScore()\ndan Predikat via getPredicate()"]
    CalcScore --> SaveSingle["Simpan ke db.grades"]

    SelectInputMode -->|"Mode Massal (Spreadsheet)"| SelectMeta["Pilih Kelas, Mapel,\nSemester & Tahun Ajaran"]
    SelectMeta --> LoadGrid["Muat Daftar Siswa Kelas\n& Nilai Eksisting ke Tabel Input"]
    LoadGrid --> EditGrid["Input Nilai Tugas, Harian, Praktik,\nUTS, UAS (0-100) Langsung di Sel"]
    EditGrid --> LivePreview["Hitung Nilai Akhir & Predikat\nSecara Real-Time di Tiap Baris"]
    LivePreview --> SaveBulk["Klik Simpan Semua Nilai\ndb.grades.bulkPut()"]

    SaveSingle & SaveBulk --> RaporFlow(["Menu Laporan Hasil Belajar / Rapor"])
    RaporFlow --> FilterRapor["Pilih Kelas, Siswa, Semester & TA"]
    FilterRapor --> ComputeRapor["Hitung Rata-rata Nilai, Predikat Umum,\nPeringkat Kelas & Rekap Absensi Semester"]
    ComputeRapor --> ExportPDF["Klik Cetak PDF -> exportReportCardPDF()\nGenerate Dokumen Rapor A4 Lengkap"]
```

### 6.5 Flowchart Backup, Restore & Penghapusan Data Berlapis

```mermaid
flowchart TD
    StartBackup(["Menu Backup & Restore"]) --> ChooseOp{"Pilih Operasi"}

    ChooseOp -->|"Backup JSON"| BuildJSON["Ambil Seluruh Tabel via Promise.all()\ndan Unduh File .json"]
    ChooseOp -->|"Export Excel"| BuildXLSX["Konversi 5 Tabel menjadi 5 Sheet Excel\ndan Unduh File .xlsx"]

    ChooseOp -->|"Restore JSON / Excel"| PickFile["Pilih File Backup (.json / .xlsx)"]
    PickFile --> ValidateFile{"Validasi Struktur\n& Schema Backup?"}
    ValidateFile -- "Tidak Valid" --> ErrFile["Tampilkan Error Format Tidak Valid"]
    ValidateFile -- "Valid" --> ModalConfirmRestore{"Konfirmasi Ganti\nSeluruh Data Saat Ini?"}
    ModalConfirmRestore -- "Ya" --> ExecRestore["restoreFullBackup() dalam Transaksi RW\nClear 4 Tabel Akademik lalu bulkPut()"]

    ChooseOp -->|"Hapus Seluruh Data"| Step1Modal{"Konfirmasi Tahap 1:\nPeringatan Penghapusan Total?"}
    Step1Modal -- "Lanjut" --> Step2Modal["Konfirmasi Tahap 2:\nKetik Teks 'HAPUS SEMUA DATA'\n+ Opsional Reset Pengaturan"]
    Step2Modal --> CheckPhrase{"Teks Persis\n'HAPUS SEMUA DATA'?"}
    CheckPhrase -- "Salah" --> ErrPhrase["Tolak Penghapusan"]
    CheckPhrase -- "Benar" --> WipeDB["Transaksi RW IndexedDB:\nHapus grades, attendance, students, classes\n(+ reset settings jika dicentang)"]
```

---

## 7. Desain & Struktur Database Lengkap

Sistem menggunakan **IndexedDB** sebagai mesin basis data utama dengan nama database **`SIAS_Academic_DB`** (Versi `1`) yang dikelola melalui **Dexie.js**, ditambah **LocalStorage** khusus untuk menyimpan preferensi antarmuka pengguna (*state* navigasi).

### 7.1 Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    CLASSES ||--o{ STUDENTS : "menampung (1:N)"
    CLASSES ||--o{ ATTENDANCE : "mencatat_harian (1:N)"
    CLASSES ||--o{ GRADES : "mengelompokkan (1:N)"
    STUDENTS ||--o{ ATTENDANCE : "memiliki_riwayat (1:N)"
    STUDENTS ||--o{ GRADES : "memperoleh_nilai (1:N)"
    SETTINGS ||--o{ GRADES : "mengatur_bobot_dan_predikat"

    CLASSES {
        number id PK "Auto-increment"
        string name UK "Nama kelas, contoh: X IPA 1"
        string homeroomTeacher "Nama wali kelas"
        string academicYear UK "Tahun ajaran, contoh: 2025/2026"
        string createdAt "Timestamp ISO 8601"
    }

    STUDENTS {
        number id PK "Auto-increment"
        string nis UK "Nomor Induk Siswa (Unik)"
        string nisn "Nomor Induk Siswa Nasional"
        string fullName "Nama lengkap siswa"
        string gender "Laki-laki | Perempuan"
        string birthPlace "Tempat lahir"
        string birthDate "Tanggal lahir (YYYY-MM-DD)"
        string address "Alamat tempat tinggal"
        string parentName "Nama orang tua atau wali"
        string parentPhone "Nomor HP orang tua"
        number classId FK "Merujuk ke CLASSES.id"
        string academicYear "Tahun ajaran siswa"
        string createdAt "Timestamp ISO 8601"
    }

    ATTENDANCE {
        number id PK "Auto-increment"
        string date UK "Tanggal absensi (YYYY-MM-DD)"
        number classId FK,UK "Merujuk ke CLASSES.id"
        number studentId FK,UK "Merujuk ke STUDENTS.id"
        string status "Hadir | Izin | Sakit | Alpa"
        string notes "Catatan keterangan tambahan"
        string updatedAt "Timestamp ISO 8601"
    }

    GRADES {
        number id PK "Auto-increment"
        number studentId FK,UK "Merujuk ke STUDENTS.id"
        number classId FK "Merujuk ke CLASSES.id"
        string subject UK "Nama mata pelajaran"
        string semester UK "Ganjil | Genap"
        string academicYear UK "Tahun ajaran penilaian"
        number tugas "Nilai Tugas (0-100)"
        number harian "Nilai Harian (0-100)"
        number praktik "Nilai Praktik (0-100)"
        number uts "Nilai UTS (0-100)"
        number uas "Nilai UAS (0-100)"
        number finalScore "Nilai Akhir terhitung otomatis"
        string predicate "Predikat huruf (A/B/C/D)"
        string updatedAt "Timestamp ISO 8601"
    }

    SETTINGS {
        string id PK "Konstanta 'main'"
        string schoolName "Nama sekolah"
        string schoolAddress "Alamat sekolah"
        string schoolLogo "DataURL PNG Base64"
        string principalName "Nama kepala sekolah"
        string operatorName "Nama operator atau guru"
        string activeAcademicYear "Tahun ajaran aktif"
        string activeSemester "Ganjil | Genap"
        json subjects "Array daftar mata pelajaran"
        json weights "Objek bobot nilai (total 100%)"
        json predicateRules "Array aturan batas predikat"
    }
```

### 7.2 Skema Indeks Dexie (`SIAS_Academic_DB` v1)

```ts
this.version(1).stores({
  classes: '++id, name, academicYear, &[name+academicYear]',
  students: '++id, &nis, nisn, fullName, classId, academicYear',
  attendance: '++id, date, classId, studentId, status, &[date+classId+studentId]',
  grades: '++id, studentId, classId, subject, semester, academicYear, &[studentId+subject+semester+academicYear]',
  settings: 'id',
});
```

> **Notasi Dexie:**
> - `++id`: *Primary Key* numerik *auto-increment*.
> - `&field`: *Unique Index* (mencegah duplikasi data di level mesin IndexedDB).
> - `&[a+b]`: *Compound Unique Index* (menjamin kombinasi kolom bersifat unik).

---

### 7.3 Kamus Data (*Data Dictionary*) Setiap Tabel

#### 1. Tabel `classes` (*Manajemen Kelas*)
Menyimpan daftar kelas beserta wali kelas dan tahun ajarannya.
- **Unique Compound Index**: `[name+academicYear]`

| Atribut | Tipe Data | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `number` | PK, Auto Increment | Identitas unik internal kelas. |
| `name` | `string` | Not Null, Indexed, UK | Nama kelas (misal: `VII-A`, `X IPA 1`). |
| `homeroomTeacher` | `string` | Not Null | Nama lengkap wali kelas. |
| `academicYear` | `string` | Not Null, Indexed, UK | Tahun ajaran kelas (misal: `2025/2026`). |
| `createdAt` | `string` | Not Null | Waktu pembuatan record (ISO 8601 UTC). |

#### 2. Tabel `students` (*Data Induk Siswa*)
Menyimpan biodata lengkap siswa yang terhubung ke tabel `classes`.
- **Unique Index**: `nis`

| Atribut | Tipe Data | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `number` | PK, Auto Increment | Identitas unik internal siswa. |
| `nis` | `string` | Not Null, Unique (`&nis`) | Nomor Induk Siswa sekolah. |
| `nisn` | `string` | Optional, Indexed | Nomor Induk Siswa Nasional (umumnya 10 digit). |
| `fullName` | `string` | Not Null, Indexed | Nama lengkap siswa sesuai dokumen resmi. |
| `gender` | `'Laki-laki' \| 'Perempuan'` | Not Null | Jenis kelamin siswa. |
| `birthPlace` | `string` | Optional | Kota/kabupaten tempat lahir. |
| `birthDate` | `string` | Optional | Tanggal lahir dalam format `YYYY-MM-DD`. |
| `address` | `string` | Optional | Alamat tempat tinggal siswa. |
| `parentName` | `string` | Optional | Nama orang tua atau wali siswa. |
| `parentPhone` | `string` | Optional | Nomor telepon/HP orang tua/wali. |
| `classId` | `number` | FK (`classes.id`), Indexed | Referensi ID kelas tempat siswa terdaftar. |
| `academicYear` | `string` | Not Null, Indexed | Tahun ajaran aktif siswa. |
| `createdAt` | `string` | Not Null | Waktu pendaftaran record (ISO 8601 UTC). |

#### 3. Tabel `attendance` (*Catatan Absensi Harian*)
Menyimpan catatan kehadiran harian setiap siswa berdasarkan tanggal dan kelas sehingga tidak tertukar antar hari maupun antar kelas.
- **Unique Compound Index**: `[date+classId+studentId]`

| Atribut | Tipe Data | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `number` | PK, Auto Increment | Identitas unik internal catatan absensi. |
| `date` | `string` | Not Null, Indexed, UK | Tanggal absensi format `YYYY-MM-DD`. |
| `classId` | `number` | FK (`classes.id`), Indexed, UK | Referensi kelas saat absensi dicatat. |
| `studentId` | `number` | FK (`students.id`), Indexed, UK | Referensi siswa yang diabsen. |
| `status` | `'Hadir' \| 'Izin' \| 'Sakit' \| 'Alpa'` | Not Null, Indexed | Status kehadiran siswa pada tanggal terkait. |
| `notes` | `string` | Optional | Catatan keterangan tambahan (misal alasan izin/sakit). |
| `updatedAt` | `string` | Not Null | Waktu terakhir data absensi disimpan/diubah (ISO 8601). |

#### 4. Tabel `grades` (*Nilai Akademik Siswa*)
Menyimpan rincian 5 komponen nilai, nilai akhir terhitung, dan predikat untuk setiap siswa per mata pelajaran, semester, dan tahun ajaran.
- **Unique Compound Index**: `[studentId+subject+semester+academicYear]`

| Atribut | Tipe Data | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `number` | PK, Auto Increment | Identitas unik internal data nilai. |
| `studentId` | `number` | FK (`students.id`), Indexed, UK | Referensi pemilik nilai. |
| `classId` | `number` | FK (`classes.id`), Indexed | Referensi kelas siswa saat penilaian. |
| `subject` | `string` | Not Null, Indexed, UK | Nama mata pelajaran (sesuai `settings.subjects`). |
| `semester` | `'Ganjil' \| 'Genap'` | Not Null, Indexed, UK | Periode semester penilaian. |
| `academicYear` | `string` | Not Null, Indexed, UK | Tahun ajaran penilaian. |
| `tugas` | `number` | Range `0–100` | Skor komponen Tugas. |
| `harian` | `number` | Range `0–100` | Skor komponen Nilai Harian. |
| `praktik` | `number` | Range `0–100` | Skor komponen Praktik. |
| `uts` | `number` | Range `0–100` | Skor Ujian Tengah Semester. |
| `uas` | `number` | Range `0–100` | Skor Ujian Akhir Semester. |
| `finalScore` | `number` | Computed (`0–100`) | Hasil akhir terhitung otomatis dari bobot aktif. |
| `predicate` | `string` | Computed | Predikat huruf (`A`, `B`, `C`, `D`) berdasarkan aturan predikat. |
| `updatedAt` | `string` | Not Null | Waktu terakhir nilai disimpan/diubah (ISO 8601). |

#### 5. Tabel `settings` (*Pengaturan Global Aplikasi*)
Menyimpan konfigurasi tunggal sekolah dengan kunci primer konstan `id = 'main'`.

| Atribut | Tipe Data | Nilai Default | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `string` | `'main'` | Primary Key konstan untuk konfigurasi utama. |
| `schoolName` | `string` | `''` (kosong awal) | Nama sekolah yang diisi di Welcome Screen / Pengaturan. |
| `schoolLevel` | `'PAUD' \| 'SD' \| 'SMP' \| 'SMA'` | `undefined` | Jenjang pendidikan (menentukan mapel awal otomatis). |
| `schoolAddress` | `string` | `''` (kosong awal) | Alamat resmi sekolah pada kop laporan PDF. |
| `schoolLogo` | `string` | `''` | DataURL Base64 gambar logo sekolah (maksimal 256px PNG). |
| `principalName` | `string` | `''` | Nama kepala sekolah pada kolom tanda tangan rapor. |
| `operatorName` | `string` | `''` | Nama guru/operator yang tampil di sidebar & sapaan dashboard. |
| `activeAcademicYear` | `string` | `'2025/2026'` | Tahun ajaran aktif default di seluruh form input. |
| `activeSemester` | `'Ganjil' \| 'Genap'` | `'Ganjil'` | Semester aktif default pada filter nilai & rapor. |
| `subjects` | `string[]` | Menyesuaikan jenjang | Daftar mata pelajaran yang dapat ditambah/hapus. |
| `weights` | `GradeWeights` | `{ tugas: 20, harian: 20, praktik: 20, uts: 20, uas: 20 }` | Konfigurasi persentase bobot penilaian (total wajib 100%). |
| `predicateRules` | `PredicateRule[]` | `A(>=90), B(>=80), C(>=70), D(>=0)` | Daftar batas skor minimum dan label deskriptif tiap predikat. |
| `onboardingCompleted` | `boolean` | `false` (`0` di D1) | Penanda Welcome Screen sudah dilengkapi atau belum. |

---

### 7.4 Penyimpanan Tambahan (`LocalStorage`) & Skema File Backup

#### A. `LocalStorage` (Preferensi Antarmuka)
Digunakan secara ringan khusus untuk mempertahankan kondisi tampilan pengguna antar sesi (`src/utils/preferences.ts`):

| Key | Tipe Nilai | Default | Fungsi |
| :--- | :--- | :--- | :--- |
| `sias_active_page` | `NavigationPage` | `'dashboard'` | Mengingat halaman terakhir yang dibuka ketika tab di-*refresh*. |
| `sias_sidebar_collapsed` | `'true' \| 'false'` | `'false'` | Menyimpan status lipat (*collapse*) sidebar pada tampilan desktop/tablet. |

#### B. Skema File Backup JSON (`BackupPayload`)
Struktur file `.json` yang dihasilkan oleh fitur **Backup ke JSON** dan divalidasi oleh **Restore dari JSON**:

```json
{
  "app": "SIAS",
  "version": 1,
  "exportedAt": "2026-12-06T09:30:00.000Z",
  "settings": { "id": "main", "schoolName": "...", "weights": {}, "predicateRules": [] },
  "classes": [ { "id": 1, "name": "X IPA 1", "homeroomTeacher": "...", "academicYear": "2025/2026" } ],
  "students": [ { "id": 1, "nis": "2025001", "fullName": "...", "classId": 1 } ],
  "attendance": [ { "id": 1, "date": "2026-12-06", "classId": 1, "studentId": 1, "status": "Hadir" } ],
  "grades": [ { "id": 1, "studentId": 1, "subject": "Matematika", "finalScore": 88.5, "predicate": "B" } ]
}
```

#### C. Skema Backup Excel Multi-Sheet (`.xlsx`)
Saat mengekspor seluruh database ke Excel (`SIAS_Data_Lengkap_YYYY-MM-DD.xlsx`), sistem menghasilkan 5 *worksheet* terstruktur:
1. `Pengaturan`: Identitas sekolah serta kolom JSON serialisasi untuk `subjectsJson`, `weightsJson`, dan `predicateRulesJson`.
2. `Kelas`: Seluruh baris tabel `classes`.
3. `Siswa`: Seluruh baris tabel `students`.
4. `Absensi`: Seluruh baris tabel `attendance`.
5. `Nilai`: Seluruh baris tabel `grades`.

---

## 8. Panduan Instalasi & Pengembangan

### Prasyarat Lingkungan
- **Node.js** versi `18.x` atau `20.x` ke atas
- **npm** (atau *package manager* kompatibel seperti `bun` / `pnpm`)
- Browser modern dengan dukungan IndexedDB & Service Worker (Chrome, Edge, Firefox, atau Safari terbaru)

### Langkah Menjalankan Secara Lokal

1. **Clone repositori ini**
   ```bash
   git clone https://github.com/username/sias-akademik-siswa.git
   cd sias-akademik-siswa
   ```

2. **Instal seluruh dependensi**
   ```bash
   npm install
   ```

3. **Jalankan mode pengembangan (*Development Server*)**
   ```bash
   npm run dev
   ```
   Aplikasi akan berjalan secara lokal pada `http://localhost:3000`.

4. **Pemeriksaan Tipe TypeScript (*Lint / Typecheck*)**
   ```bash
   npm run lint
   ```

5. **Build versi produksi & uji pratinjau PWA (*Offline Ready*)**
   ```bash
   npm run build
   npm run preview
   ```
   > **Catatan PWA Offline:** Fitur *offline* penuh dari Service Worker bekerja optimal pada hasil `npm run build` / `npm run preview` (atau saat *devOptions* aktif). Setelah dimuat sekali, coba matikan koneksi internet atau aktifkan mode *Offline* pada *DevTools -> Network* untuk menguji ketahanan luring.

### Panduan Deployment ke Cloudflare Pages & Setup Database Cloudflare D1

Proyek ini mendukung **2 metode koneksi Cloudflare D1** (serta *fallback* otomatis ke IndexedDB lokal bila belum dikonfigurasi):
1. **Via Secrets (REST API Cloudflare D1)** — cocok untuk AI Studio Secrets, server Node.js (`server.ts`), maupun Cloudflare Pages tanpa menuliskan ID database di `wrangler.toml`:
   - `CLOUDFLARE_ACCOUNT_ID` — Account ID Cloudflare Anda
   - `CLOUDFLARE_D1_DATABASE_ID` — UUID Database D1 (`sias-academic-db`)
   - `CLOUDFLARE_API_TOKEN` — API Token Cloudflare dengan izin **Account → D1 → Edit**
2. **Via Native D1 Binding (`DB`)** — mengikat langsung database D1 ke Cloudflare Pages Functions melalui Dashboard Cloudflare Pages atau `wrangler.toml`.

File konfigurasi terkait:
- `migrations/0001_initial.sql`: Skema SQLite relasional untuk D1 (`settings`, `classes`, `students`, `attendance`, `grades`) beserta *Foreign Key* dan indeks.
- `server.ts` & `src/server/`: Server Express (untuk AI Studio / Node.js) dan adaptor D1 REST API (`d1RestAdapter.ts`).
- `functions/api/*`: Cloudflare Pages Functions untuk seluruh operasi CRUD, *bulk import*, *spreadsheet nilai*, dan *backup/restore*.
- `public/_redirects` & `public/_headers`: Aturan *SPA fallback* dan `Cache-Control: no-store` untuk `/api/*`.
- `.env.example`: Daftar variabel rahasia yang diperlukan (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_D1_DATABASE_ID`, `CLOUDFLARE_API_TOKEN`).

#### Langkah Setup Database Cloudflare D1 Menggunakan Secret

1. **Buat database D1 di Cloudflare Dashboard** (atau via CLI `npm run d1:create`), lalu salin **Database ID** dan **Account ID** Anda.
2. **Buat API Token di Cloudflare Dashboard**:
   - Buka **My Profile** → **API Tokens** → **Create Token** → **Create Custom Token**.
   - Pada bagian **Permissions**, pilih **Account** | **D1** | **Edit**.
   - Simpan dan salin API Token tersebut.
3. **Masukkan 3 Secret di AI Studio / Cloudflare Pages / `.env` lokal**:
   - `CLOUDFLARE_ACCOUNT_ID`
   - `CLOUDFLARE_D1_DATABASE_ID`
   - `CLOUDFLARE_API_TOKEN`
   *(Catatan: Tabel database akan diinisialisasi otomatis pada akses pertama, atau Anda juga dapat menjalankan `migrations/0001_initial.sql` di Console D1 / `npm run d1:migrate:remote`.)*

#### Metode 1: Deploy via GitHub (Dashboard Cloudflare Pages)
1. Push kode ke **GitHub**, lalu buka **Cloudflare Dashboard** $\rightarrow$ **Workers & Pages** $\rightarrow$ **Create** $\rightarrow$ **Pages** $\rightarrow$ **Connect to Git**.
2. Pengaturan Build:
   - **Framework preset**: `Vite` (atau `None`)
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
3. Buka **Settings** $\rightarrow$ **Environment variables** untuk menambahkan 3 Secret di atas (pilih *Encrypt*), **atau** buka **Settings** $\rightarrow$ **Bindings** untuk menambahkan D1 binding bernama `DB`.
4. Klik **Save and Deploy**.

#### Metode 2: Deploy Langsung via Wrangler CLI
```bash
npm run pages:deploy
```
*(Menjalankan `vite build` lalu men-deploy `dist` beserta folder `functions/` ke Cloudflare Pages.)*

---

## 9. Alur Operasional Penggunaan

Untuk penggunaan perdana oleh operator sekolah atau guru, ikuti urutan operasional berikut:

1. **Konfigurasi Awal (`Pengaturan Aplikasi`)**: Isi nama sekolah, alamat, kepala sekolah, operator, tahun ajaran & semester aktif, unggah logo sekolah, serta sesuaikan daftar mata pelajaran dan bobot penilaian.
2. **Pembuatan Kelas (`Manajemen Kelas`)**: Tambahkan seluruh kelas aktif beserta nama wali kelasnya.
3. **Input Data Siswa (`Data Siswa`)**: Tambahkan siswa satu per satu atau gunakan **Import Excel/CSV** dengan mengunduh template `.xlsx` yang telah disediakan (pastikan nama kolom `Kelas` pada Excel sama persis dengan nama kelas yang telah dibuat).
4. **Pencatatan Harian (`Absensi Harian`)**: Pilih kelas dan tanggal, tandai status kehadiran beserta catatan jika ada, lalu klik **Simpan Absensi**.
5. **Pengisian Nilai (`Nilai Siswa`)**: Gunakan tab **Input Massal (Spreadsheet)** untuk mengisi nilai satu kelas per mata pelajaran secara cepat, atau **Input Nilai Satuan** untuk perbaikan nilai per individu.
6. **Pelaporan & Pencetakan (`Rekap Absensi` & `Laporan Hasil Belajar`)**: Pantau statistik kehadiran per periode dan cetak **Rapor PDF** resmi tiap siswa.
7. **Pencadangan Berkala (`Backup & Restore`)**: Unduh file backup **JSON** atau **Excel** secara rutin sebagai arsip cadangan sebelum mengganti perangkat atau membersihkan data browser.

---

<p align="center">
  Dibangun dengan arsitektur <strong>Local-First Web & PWA</strong> untuk mendukung digitalisasi administrasi sekolah yang cepat, mandiri, dan aman.
</p>
