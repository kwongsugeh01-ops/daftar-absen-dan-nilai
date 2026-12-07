-- Migration 0001: Skema Awal Database Cloudflare D1 (SQLite) untuk SIAS
-- Jalankan lokal : npx wrangler d1 migrations apply sias-academic-db --local
-- Jalankan remote: npx wrangler d1 migrations apply sias-academic-db --remote

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS settings (
  id TEXT PRIMARY KEY DEFAULT 'main',
  schoolName TEXT NOT NULL DEFAULT '',
  schoolLevel TEXT DEFAULT NULL,
  schoolAddress TEXT NOT NULL DEFAULT '',
  schoolLogo TEXT NOT NULL DEFAULT '',
  principalName TEXT NOT NULL DEFAULT '',
  operatorName TEXT NOT NULL DEFAULT '',
  activeAcademicYear TEXT NOT NULL DEFAULT '2025/2026',
  activeSemester TEXT NOT NULL DEFAULT 'Ganjil',
  subjectsJson TEXT NOT NULL DEFAULT '[]',
  weightsJson TEXT NOT NULL DEFAULT '{"tugas":20,"harian":20,"praktik":20,"uts":20,"uas":20}',
  predicateRulesJson TEXT NOT NULL DEFAULT '[{"grade":"A","minScore":90,"label":"Sangat Baik"},{"grade":"B","minScore":80,"label":"Baik"},{"grade":"C","minScore":70,"label":"Cukup"},{"grade":"D","minScore":0,"label":"Perlu Bimbingan"}]',
  onboardingCompleted INTEGER NOT NULL DEFAULT 0,
  updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS classes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  homeroomTeacher TEXT NOT NULL,
  academicYear TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  UNIQUE (name, academicYear)
);

CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nis TEXT NOT NULL UNIQUE,
  nisn TEXT NOT NULL DEFAULT '',
  fullName TEXT NOT NULL,
  gender TEXT NOT NULL CHECK (gender IN ('Laki-laki', 'Perempuan')),
  birthPlace TEXT NOT NULL DEFAULT '',
  birthDate TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  parentName TEXT NOT NULL DEFAULT '',
  parentPhone TEXT NOT NULL DEFAULT '',
  classId INTEGER NOT NULL,
  academicYear TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  FOREIGN KEY (classId) REFERENCES classes(id) ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  classId INTEGER NOT NULL,
  studentId INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Hadir', 'Izin', 'Sakit', 'Alpa')),
  notes TEXT NOT NULL DEFAULT '',
  updatedAt TEXT NOT NULL,
  UNIQUE (date, classId, studentId),
  FOREIGN KEY (classId) REFERENCES classes(id) ON UPDATE CASCADE ON DELETE CASCADE,
  FOREIGN KEY (studentId) REFERENCES students(id) ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS grades (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  studentId INTEGER NOT NULL,
  classId INTEGER NOT NULL,
  subject TEXT NOT NULL,
  semester TEXT NOT NULL CHECK (semester IN ('Ganjil', 'Genap')),
  academicYear TEXT NOT NULL,
  tugas REAL NOT NULL DEFAULT 0,
  harian REAL NOT NULL DEFAULT 0,
  praktik REAL NOT NULL DEFAULT 0,
  uts REAL NOT NULL DEFAULT 0,
  uas REAL NOT NULL DEFAULT 0,
  finalScore REAL NOT NULL DEFAULT 0,
  predicate TEXT NOT NULL DEFAULT 'D',
  updatedAt TEXT NOT NULL,
  UNIQUE (studentId, subject, semester, academicYear),
  FOREIGN KEY (studentId) REFERENCES students(id) ON UPDATE CASCADE ON DELETE CASCADE,
  FOREIGN KEY (classId) REFERENCES classes(id) ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_students_classId ON students(classId);
CREATE INDEX IF NOT EXISTS idx_students_fullName ON students(fullName);
CREATE INDEX IF NOT EXISTS idx_attendance_date_class ON attendance(date, classId);
CREATE INDEX IF NOT EXISTS idx_attendance_studentId ON attendance(studentId);
CREATE INDEX IF NOT EXISTS idx_grades_studentId ON grades(studentId);
CREATE INDEX IF NOT EXISTS idx_grades_class_sub_sem ON grades(classId, subject, semester, academicYear);
