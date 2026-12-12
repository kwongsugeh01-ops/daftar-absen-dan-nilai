-- Migration 0002: Tabel khusus profil/data sekolah di Cloudflare D1
-- Jalankan lokal : npx wrangler d1 migrations apply sias-academic-db --local
-- Jalankan remote: npx wrangler d1 migrations apply sias-academic-db --remote

CREATE TABLE IF NOT EXISTS sekolah (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  npsn TEXT NOT NULL DEFAULT '',
  namaSekolah TEXT NOT NULL,
  jenjang TEXT NOT NULL CHECK (jenjang IN ('PAUD', 'SD', 'SMP', 'SMA')),
  alamat TEXT NOT NULL DEFAULT '',
  logo TEXT NOT NULL DEFAULT '',
  kepalaSekolah TEXT NOT NULL DEFAULT '',
  operator TEXT NOT NULL DEFAULT '',
  tahunAjaranAktif TEXT NOT NULL DEFAULT '2025/2026',
  semesterAktif TEXT NOT NULL DEFAULT 'Ganjil' CHECK (semesterAktif IN ('Ganjil', 'Genap')),
  isActive INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  UNIQUE (namaSekolah, jenjang)
);

INSERT OR IGNORE INTO sekolah (
  npsn, namaSekolah, jenjang, alamat, logo,
  kepalaSekolah, operator, tahunAjaranAktif, semesterAktif,
  isActive, createdAt, updatedAt
)
SELECT
  '',
  schoolName,
  CASE WHEN schoolLevel IN ('PAUD', 'SD', 'SMP', 'SMA') THEN schoolLevel ELSE 'SD' END,
  schoolAddress,
  schoolLogo,
  principalName,
  operatorName,
  activeAcademicYear,
  CASE WHEN activeSemester IN ('Ganjil', 'Genap') THEN activeSemester ELSE 'Ganjil' END,
  CASE WHEN onboardingCompleted = 1 THEN 1 ELSE 0 END,
  COALESCE(updatedAt, datetime('now')),
  COALESCE(updatedAt, datetime('now'))
FROM settings
WHERE id = 'main' AND TRIM(schoolName) != '' AND onboardingCompleted = 1;
