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
  activeSchoolId?: number | null;
  updatedAt?: string;
}

export interface SekolahDbRow {
  id: number;
  npsn: string;
  namaSekolah: string;
  jenjang: SchoolLevel;
  alamat: string;
  logo: string;
  kepalaSekolah: string;
  operator: string;
  tahunAjaranAktif: string;
  semesterAktif: SemesterType;
  isActive: number;
  createdAt: string;
  updatedAt: string;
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
        `CREATE TABLE IF NOT EXISTS sekolah (id INTEGER PRIMARY KEY AUTOINCREMENT, npsn TEXT NOT NULL DEFAULT '', namaSekolah TEXT NOT NULL, jenjang TEXT NOT NULL CHECK (jenjang IN ('PAUD', 'SD', 'SMP', 'SMA')), alamat TEXT NOT NULL DEFAULT '', logo TEXT NOT NULL DEFAULT '', kepalaSekolah TEXT NOT NULL DEFAULT '', operator TEXT NOT NULL DEFAULT '', tahunAjaranAktif TEXT NOT NULL DEFAULT '2025/2026', semesterAktif TEXT NOT NULL DEFAULT 'Ganjil' CHECK (semesterAktif IN ('Ganjil', 'Genap')), isActive INTEGER NOT NULL DEFAULT 0, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL, UNIQUE (namaSekolah, jenjang))`,
        `CREATE TABLE IF NOT EXISTS settings (id TEXT PRIMARY KEY DEFAULT 'main', schoolName TEXT NOT NULL DEFAULT '', schoolLevel TEXT DEFAULT NULL, schoolAddress TEXT NOT NULL DEFAULT '', schoolLogo TEXT NOT NULL DEFAULT '', principalName TEXT NOT NULL DEFAULT '', operatorName TEXT NOT NULL DEFAULT '', activeAcademicYear TEXT NOT NULL DEFAULT '2025/2026', activeSemester TEXT NOT NULL DEFAULT 'Ganjil', subjectsJson TEXT NOT NULL DEFAULT '[]', weightsJson TEXT NOT NULL DEFAULT '{"tugas":20,"harian":20,"praktik":20,"uts":20,"uas":20}', predicateRulesJson TEXT NOT NULL DEFAULT '[{"grade":"A","minScore":90,"label":"Sangat Baik"},{"grade":"B","minScore":80,"label":"Baik"},{"grade":"C","minScore":70,"label":"Cukup"},{"grade":"D","minScore":0,"label":"Perlu Bimbingan"}]', onboardingCompleted INTEGER NOT NULL DEFAULT 0, activeSchoolId INTEGER DEFAULT NULL, updatedAt TEXT NOT NULL DEFAULT (datetime('now')))`,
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
  } else {
    const ddlStatements: D1PreparedStatement[] = [
      db.prepare(`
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
        )
      `),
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
          activeSchoolId INTEGER DEFAULT NULL,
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
  }

  try {
    await db.prepare('ALTER TABLE settings ADD COLUMN activeSchoolId INTEGER DEFAULT NULL').run();
  } catch {
    // Ignore if column already exists
  }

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

export function mapSettingsRow(
  row: SettingsDbRow | null,
  sekolahRow?: SekolahDbRow | null
): AppSettings {
  if (!row && !sekolahRow) return { ...DEFAULT_D1_SETTINGS };
  const rawLevel = sekolahRow?.jenjang ?? row?.schoolLevel ?? null;
  const parsedLevel = VALID_LEVELS.includes(rawLevel as SchoolLevel)
    ? (rawLevel as SchoolLevel)
    : undefined;
  const rawSemester = sekolahRow?.semesterAktif ?? row?.activeSemester ?? 'Ganjil';
  const parsedSemester: SemesterType = rawSemester === 'Genap' ? 'Genap' : 'Ganjil';
  const subjects = safeJsonParse<string[]>(row?.subjectsJson, DEFAULT_D1_SUBJECTS);
  const weights = safeJsonParse<GradeWeights>(row?.weightsJson, DEFAULT_D1_WEIGHTS);
  const predicateRules = safeJsonParse<PredicateRule[]>(
    row?.predicateRulesJson,
    DEFAULT_D1_PREDICATES
  );

  return {
    id: 'main',
    schoolName: sekolahRow ? sekolahRow.namaSekolah : (row?.schoolName ?? ''),
    schoolLevel: parsedLevel,
    schoolAddress: sekolahRow ? sekolahRow.alamat : (row?.schoolAddress ?? ''),
    schoolLogo: sekolahRow ? sekolahRow.logo : (row?.schoolLogo ?? ''),
    principalName: sekolahRow ? sekolahRow.kepalaSekolah : (row?.principalName ?? ''),
    operatorName: sekolahRow ? sekolahRow.operator : (row?.operatorName ?? ''),
    activeAcademicYear:
      (sekolahRow ? sekolahRow.tahunAjaranAktif : row?.activeAcademicYear) || '2025/2026',
    activeSemester: parsedSemester,
    subjects: Array.isArray(subjects) && subjects.length > 0 ? subjects : DEFAULT_D1_SUBJECTS,
    weights: weights ?? DEFAULT_D1_WEIGHTS,
    predicateRules:
      Array.isArray(predicateRules) && predicateRules.length > 0
        ? predicateRules
        : DEFAULT_D1_PREDICATES,
    onboardingCompleted: sekolahRow
      ? Boolean(sekolahRow.isActive)
      : Boolean(row?.onboardingCompleted),
  };
}

async function syncSchoolToSekolahTable(
  db: D1Database,
  settings: AppSettings,
  currentActiveSchoolId: number | null | undefined,
  now: string
): Promise<number | null> {
  const cleanSchoolName = (settings.schoolName ?? '').trim();
  const cleanLevel =
    settings.schoolLevel && VALID_LEVELS.includes(settings.schoolLevel)
      ? settings.schoolLevel
      : null;

  if (!settings.onboardingCompleted || !cleanSchoolName || !cleanLevel) {
    await db.prepare('UPDATE sekolah SET isActive = 0').run();
    return null;
  }

  const cleanAddress = (settings.schoolAddress ?? '').trim();
  const cleanLogo = settings.schoolLogo ?? '';
  const cleanPrincipal = (settings.principalName ?? '').trim();
  const cleanOperator = (settings.operatorName ?? '').trim();
  const cleanAcademicYear = (settings.activeAcademicYear ?? '2025/2026').trim() || '2025/2026';
  const cleanSemester: SemesterType = settings.activeSemester === 'Genap' ? 'Genap' : 'Ganjil';

  const matchingRow = await db
    .prepare('SELECT id FROM sekolah WHERE namaSekolah = ? AND jenjang = ?')
    .bind(cleanSchoolName, cleanLevel)
    .first<{ id: number }>();

  let targetId: number | null = null;

  if (matchingRow?.id) {
    targetId = matchingRow.id;
    await db
      .prepare(
        `UPDATE sekolah SET
          alamat = ?, logo = ?, kepalaSekolah = ?, operator = ?,
          tahunAjaranAktif = ?, semesterAktif = ?, isActive = 1, updatedAt = ?
         WHERE id = ?`
      )
      .bind(
        cleanAddress,
        cleanLogo,
        cleanPrincipal,
        cleanOperator,
        cleanAcademicYear,
        cleanSemester,
        now,
        targetId
      )
      .run();
  } else if (currentActiveSchoolId && Number.isInteger(currentActiveSchoolId)) {
    const currentRow = await db
      .prepare('SELECT id FROM sekolah WHERE id = ?')
      .bind(currentActiveSchoolId)
      .first<{ id: number }>();
    if (currentRow?.id) {
      targetId = currentRow.id;
      await db
        .prepare(
          `UPDATE sekolah SET
            namaSekolah = ?, jenjang = ?, alamat = ?, logo = ?,
            kepalaSekolah = ?, operator = ?, tahunAjaranAktif = ?,
            semesterAktif = ?, isActive = 1, updatedAt = ?
           WHERE id = ?`
        )
        .bind(
          cleanSchoolName,
          cleanLevel,
          cleanAddress,
          cleanLogo,
          cleanPrincipal,
          cleanOperator,
          cleanAcademicYear,
          cleanSemester,
          now,
          targetId
        )
        .run();
    }
  }

  if (!targetId) {
    const insertRes = await db
      .prepare(
        `INSERT INTO sekolah (
          npsn, namaSekolah, jenjang, alamat, logo,
          kepalaSekolah, operator, tahunAjaranAktif, semesterAktif,
          isActive, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
      )
      .bind(
        '',
        cleanSchoolName,
        cleanLevel,
        cleanAddress,
        cleanLogo,
        cleanPrincipal,
        cleanOperator,
        cleanAcademicYear,
        cleanSemester,
        now,
        now
      )
      .run();
    targetId = insertRes.meta.last_row_id ?? null;
    if (!targetId) {
      const created = await db
        .prepare('SELECT id FROM sekolah WHERE namaSekolah = ? AND jenjang = ?')
        .bind(cleanSchoolName, cleanLevel)
        .first<{ id: number }>();
      targetId = created?.id ?? null;
    }
  }

  if (targetId) {
    await db.prepare('UPDATE sekolah SET isActive = 0 WHERE id != ?').bind(targetId).run();
  }

  return targetId;
}

export async function upsertSettingsRow(
  db: D1Database,
  settings: AppSettings
): Promise<AppSettings> {
  const existingRow = await db
    .prepare('SELECT activeSchoolId FROM settings WHERE id = ?')
    .bind('main')
    .first<{ activeSchoolId?: number | null }>();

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

  const activeSchoolId = await syncSchoolToSekolahTable(
    db,
    settings,
    existingRow?.activeSchoolId,
    now
  );

  await db
    .prepare(
      `INSERT INTO settings (
        id, schoolName, schoolLevel, schoolAddress, schoolLogo,
        principalName, operatorName, activeAcademicYear, activeSemester,
        subjectsJson, weightsJson, predicateRulesJson, onboardingCompleted,
        activeSchoolId, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
        activeSchoolId = excluded.activeSchoolId,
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
      activeSchoolId,
      now
    )
    .run();

  const [row, sekolahRow] = await Promise.all([
    db.prepare('SELECT * FROM settings WHERE id = ?').bind('main').first<SettingsDbRow>(),
    activeSchoolId
      ? db.prepare('SELECT * FROM sekolah WHERE id = ?').bind(activeSchoolId).first<SekolahDbRow>()
      : Promise.resolve(null),
  ]);

  return mapSettingsRow(row, sekolahRow);
}

export async function readOrInitSettings(db: D1Database): Promise<AppSettings> {
  const existing = await db
    .prepare('SELECT * FROM settings WHERE id = ?')
    .bind('main')
    .first<SettingsDbRow>();

  if (existing) {
    let sekolahRow: SekolahDbRow | null = null;
    if (existing.activeSchoolId) {
      sekolahRow = await db
        .prepare('SELECT * FROM sekolah WHERE id = ?')
        .bind(existing.activeSchoolId)
        .first<SekolahDbRow>();
    }
    if (!sekolahRow && existing.onboardingCompleted) {
      sekolahRow = await db
        .prepare('SELECT * FROM sekolah WHERE isActive = 1 ORDER BY id DESC LIMIT 1')
        .first<SekolahDbRow>();
    }
    return mapSettingsRow(existing, sekolahRow);
  }

  return upsertSettingsRow(db, DEFAULT_D1_SETTINGS);
}

export function isUniqueConstraintError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.toUpperCase().includes('UNIQUE');
}
