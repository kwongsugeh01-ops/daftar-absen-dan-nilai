import type {
  AppSettings,
  GradeWeights,
  PredicateRule,
  SchoolLevel,
  SemesterType,
} from '../../src/types/academic';
import type {
  CloudflareEnv,
  D1Database,
  D1PreparedStatement,
} from '../../src/types/cloudflare-d1';
import {
  isD1RestDatabase,
  resolveD1Database,
} from '../../src/server/d1RestAdapter';

export const DEFAULT_D1_SUBJECTS: string[] = [
  'Pendidikan Agama & Budi Pekerti',
  'Pendidikan Pancasila (PPKn)',
  'Bahasa Indonesia',
  'Matematika',
  'Ilmu Pengetahuan Alam (IPA)',
  'Ilmu Pengetahuan Sosial (IPS)',
  'Bahasa Inggris',
  'Seni Budaya',
  'Pendidikan Jasmani (PJOK)',
  'Informatika',
];

export const DEFAULT_D1_WEIGHTS: GradeWeights = {
  tugas: 20,
  harian: 20,
  praktik: 20,
  uts: 20,
  uas: 20,
};

export const DEFAULT_D1_PREDICATES: PredicateRule[] = [
  { grade: 'A', minScore: 90, label: 'Sangat Baik' },
  { grade: 'B', minScore: 80, label: 'Baik' },
  { grade: 'C', minScore: 70, label: 'Cukup' },
  { grade: 'D', minScore: 0, label: 'Perlu Bimbingan' },
];

export const DEFAULT_D1_SETTINGS: AppSettings = {
  id: 'main',
  schoolName: '',
  schoolLevel: undefined,
  schoolAddress: '',
  schoolLogo: '',
  principalName: '',
  operatorName: '',
  activeAcademicYear: '2025/2026',
  activeSemester: 'Ganjil',
  subjects: DEFAULT_D1_SUBJECTS,
  weights: DEFAULT_D1_WEIGHTS,
  predicateRules: DEFAULT_D1_PREDICATES,
  onboardingCompleted: false,
};

export interface SettingsDbRow {
  id: string;
  schoolName: string;
  schoolLevel: string | null;
  schoolAddress: string;
  schoolLogo: string;
  principalName: string;
  operatorName: string;
  activeAcademicYear: string;
  activeSemester: string;
  subjectsJson: string;
  weightsJson: string;
  predicateRulesJson: string;
  onboardingCompleted: number;
  updatedAt?: string;
}

const VALID_LEVELS: SchoolLevel[] = ['PAUD', 'SD', 'SMP', 'SMA'];

let schemaInitialized = false;

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ ok: false, error: message }, status);
}

export function requireD1(env: CloudflareEnv): D1Database | null {
  return resolveD1Database(env);
}

export async function parseJsonBody<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new Error('Format body JSON tidak valid.');
  }
}

export function parsePositiveId(raw: string | undefined): number | null {
  if (!raw) return null;
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

export async function runInBatches(
  db: D1Database,
  statements: D1PreparedStatement[],
  chunkSize = 80
): Promise<void> {
  for (let i = 0; i < statements.length; i += chunkSize) {
    const chunk = statements.slice(i, i + chunkSize);
    if (chunk.length > 0) {
      await db.batch(chunk);
    }
  }
}

export async function ensureD1Tables(db: D1Database): Promise<void> {
  if (schemaInitialized) {
    return;
  }

  if (isD1RestDatabase(db)) {
    await db.exec(
      [
        `CREATE TABLE IF NOT EXISTS settings (id TEXT PRIMARY KEY DEFAULT 'main', schoolName TEXT NOT NULL DEFAULT '', schoolLevel TEXT DEFAULT NULL, schoolAddress TEXT NOT NULL DEFAULT '', schoolLogo TEXT NOT NULL DEFAULT '', principalName TEXT NOT NULL DEFAULT '', operatorName TEXT NOT NULL DEFAULT '', activeAcademicYear TEXT NOT NULL DEFAULT '2025/2026', activeSemester TEXT NOT NULL DEFAULT 'Ganjil', subjectsJson TEXT NOT NULL DEFAULT '[]', weightsJson TEXT NOT NULL DEFAULT '{"tugas":20,"harian":20,"praktik":20,"uts":20,"uas":20}', predicateRulesJson TEXT NOT NULL DEFAULT '[{"grade":"A","minScore":90,"label":"Sangat Baik"},{"grade":"B","minScore":80,"label":"Baik"},{"grade":"C","minScore":70,"label":"Cukup"},{"grade":"D","minScore":0,"label":"Perlu Bimbingan"}]', onboardingCompleted INTEGER NOT NULL DEFAULT 0, updatedAt TEXT NOT NULL DEFAULT (datetime('now')))`,
        `CREATE TABLE IF NOT EXISTS classes (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, homeroomTeacher TEXT NOT NULL, academicYear TEXT NOT NULL, createdAt TEXT NOT NULL, UNIQUE (name, academicYear))`,
        `CREATE TABLE IF NOT EXISTS students (id INTEGER PRIMARY KEY AUTOINCREMENT, nis TEXT NOT NULL UNIQUE, nisn TEXT NOT NULL DEFAULT '', fullName TEXT NOT NULL, gender TEXT NOT NULL CHECK (gender IN ('Laki-laki', 'Perempuan')), birthPlace TEXT NOT NULL DEFAULT '', birthDate TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', parentName TEXT NOT NULL DEFAULT '', parentPhone TEXT NOT NULL DEFAULT '', classId INTEGER NOT NULL, academicYear TEXT NOT NULL, createdAt TEXT NOT NULL, FOREIGN KEY (classId) REFERENCES classes(id) ON UPDATE CASCADE ON DELETE RESTRICT)`,
        `CREATE TABLE IF NOT EXISTS attendance (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, classId INTEGER NOT NULL, studentId INTEGER NOT NULL, status TEXT NOT NULL CHECK (status IN ('Hadir', 'Izin', 'Sakit', 'Alpa')), notes TEXT NOT NULL DEFAULT '', updatedAt TEXT NOT NULL, UNIQUE (date, classId, studentId), FOREIGN KEY (classId) REFERENCES classes(id) ON UPDATE CASCADE ON DELETE CASCADE, FOREIGN KEY (studentId) REFERENCES students(id) ON UPDATE CASCADE ON DELETE CASCADE)`,
        `CREATE TABLE IF NOT EXISTS grades (id INTEGER PRIMARY KEY AUTOINCREMENT, studentId INTEGER NOT NULL, classId INTEGER NOT NULL, subject TEXT NOT NULL, semester TEXT NOT NULL CHECK (semester IN ('Ganjil', 'Genap')), academicYear TEXT NOT NULL, tugas REAL NOT NULL DEFAULT 0, harian REAL NOT NULL DEFAULT 0, praktik REAL NOT NULL DEFAULT 0, uts REAL NOT NULL DEFAULT 0, uas REAL NOT NULL DEFAULT 0, finalScore REAL NOT NULL DEFAULT 0, predicate TEXT NOT NULL DEFAULT 'D', updatedAt TEXT NOT NULL, UNIQUE (studentId, subject, semester, academicYear), FOREIGN KEY (studentId) REFERENCES students(id) ON UPDATE CASCADE ON DELETE CASCADE, FOREIGN KEY (classId) REFERENCES classes(id) ON UPDATE CASCADE ON DELETE CASCADE)`,
        `CREATE INDEX IF NOT EXISTS idx_students_classId ON students(classId)`,
        `CREATE INDEX IF NOT EXISTS idx_students_fullName ON students(fullName)`,
        `CREATE INDEX IF NOT EXISTS idx_attendance_date_class ON attendance(date, classId)`,
        `CREATE INDEX IF NOT EXISTS idx_attendance_studentId ON attendance(studentId)`,
        `CREATE INDEX IF NOT EXISTS idx_grades_studentId ON grades(studentId)`,
        `CREATE INDEX IF NOT EXISTS idx_grades_class_sub_sem ON grades(classId, subject, semester, academicYear)`,
      ].join('; ')
    );
    schemaInitialized = true;
    return;
  }

  const ddlStatements: D1PreparedStatement[] = [
    db.prepare(`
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
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS classes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        homeroomTeacher TEXT NOT NULL,
        academicYear TEXT NOT NULL,
        createdAt TEXT NOT NULL,
        UNIQUE (name, academicYear)
      )
    `),
    db.prepare(`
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
      )
    `),
    db.prepare(`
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
      )
    `),
    db.prepare(`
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
      )
    `),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_students_classId ON students(classId)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_students_fullName ON students(fullName)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_attendance_date_class ON attendance(date, classId)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_attendance_studentId ON attendance(studentId)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_grades_studentId ON grades(studentId)'),
    db.prepare(
      'CREATE INDEX IF NOT EXISTS idx_grades_class_sub_sem ON grades(classId, subject, semester, academicYear)'
    ),
  ];

  await db.batch(ddlStatements);
  schemaInitialized = true;
}

function safeJsonParse<T>(raw: string | undefined | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function mapSettingsRow(row: SettingsDbRow | null): AppSettings {
  if (!row) return { ...DEFAULT_D1_SETTINGS };
  const parsedLevel = VALID_LEVELS.includes(row.schoolLevel as SchoolLevel)
    ? (row.schoolLevel as SchoolLevel)
    : undefined;
  const parsedSemester: SemesterType = row.activeSemester === 'Genap' ? 'Genap' : 'Ganjil';
  const subjects = safeJsonParse<string[]>(row.subjectsJson, DEFAULT_D1_SUBJECTS);
  const weights = safeJsonParse<GradeWeights>(row.weightsJson, DEFAULT_D1_WEIGHTS);
  const predicateRules = safeJsonParse<PredicateRule[]>(
    row.predicateRulesJson,
    DEFAULT_D1_PREDICATES
  );

  return {
    id: 'main',
    schoolName: row.schoolName ?? '',
    schoolLevel: parsedLevel,
    schoolAddress: row.schoolAddress ?? '',
    schoolLogo: row.schoolLogo ?? '',
    principalName: row.principalName ?? '',
    operatorName: row.operatorName ?? '',
    activeAcademicYear: row.activeAcademicYear || '2025/2026',
    activeSemester: parsedSemester,
    subjects: Array.isArray(subjects) && subjects.length > 0 ? subjects : DEFAULT_D1_SUBJECTS,
    weights: weights ?? DEFAULT_D1_WEIGHTS,
    predicateRules:
      Array.isArray(predicateRules) && predicateRules.length > 0
        ? predicateRules
        : DEFAULT_D1_PREDICATES,
    onboardingCompleted: Boolean(row.onboardingCompleted),
  };
}

export async function upsertSettingsRow(
  db: D1Database,
  settings: AppSettings
): Promise<AppSettings> {
  const cleanLevel =
    settings.schoolLevel && VALID_LEVELS.includes(settings.schoolLevel)
      ? settings.schoolLevel
      : null;
  const cleanSemester: SemesterType = settings.activeSemester === 'Genap' ? 'Genap' : 'Ganjil';
  const subjects =
    Array.isArray(settings.subjects) && settings.subjects.length > 0
      ? settings.subjects
      : DEFAULT_D1_SUBJECTS;
  const weights = settings.weights ?? DEFAULT_D1_WEIGHTS;
  const predicateRules =
    Array.isArray(settings.predicateRules) && settings.predicateRules.length > 0
      ? settings.predicateRules
      : DEFAULT_D1_PREDICATES;
  const onboardingFlag = settings.onboardingCompleted ? 1 : 0;
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO settings (
        id, schoolName, schoolLevel, schoolAddress, schoolLogo,
        principalName, operatorName, activeAcademicYear, activeSemester,
        subjectsJson, weightsJson, predicateRulesJson, onboardingCompleted, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        schoolName = excluded.schoolName,
        schoolLevel = excluded.schoolLevel,
        schoolAddress = excluded.schoolAddress,
        schoolLogo = excluded.schoolLogo,
        principalName = excluded.principalName,
        operatorName = excluded.operatorName,
        activeAcademicYear = excluded.activeAcademicYear,
        activeSemester = excluded.activeSemester,
        subjectsJson = excluded.subjectsJson,
        weightsJson = excluded.weightsJson,
        predicateRulesJson = excluded.predicateRulesJson,
        onboardingCompleted = excluded.onboardingCompleted,
        updatedAt = excluded.updatedAt`
    )
    .bind(
      'main',
      (settings.schoolName ?? '').trim(),
      cleanLevel,
      (settings.schoolAddress ?? '').trim(),
      settings.schoolLogo ?? '',
      (settings.principalName ?? '').trim(),
      (settings.operatorName ?? '').trim(),
      (settings.activeAcademicYear ?? '2025/2026').trim() || '2025/2026',
      cleanSemester,
      JSON.stringify(subjects),
      JSON.stringify(weights),
      JSON.stringify(predicateRules),
      onboardingFlag,
      now
    )
    .run();

  const row = await db
    .prepare('SELECT * FROM settings WHERE id = ?')
    .bind('main')
    .first<SettingsDbRow>();

  return mapSettingsRow(row);
}

export async function readOrInitSettings(db: D1Database): Promise<AppSettings> {
  const existing = await db
    .prepare('SELECT * FROM settings WHERE id = ?')
    .bind('main')
    .first<SettingsDbRow>();

  if (existing) {
    return mapSettingsRow(existing);
  }

  return upsertSettingsRow(db, DEFAULT_D1_SETTINGS);
}

export function isUniqueConstraintError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.toUpperCase().includes('UNIQUE');
}
