import type {
  AppSettings,
  AttendanceRecord,
  AttendanceStatus,
  BackupPayload,
  Gender,
  GradeRecord,
  GradeWeights,
  PredicateRule,
  SchoolClass,
  SchoolLevel,
  SemesterType,
  Student,
} from '../types/academic.ts';
import type {
  CloudflareEnv,
  D1Database,
  D1PreparedStatement,
} from '../types/cloudflare-d1.ts';
import {
  getD1ConnectionSource,
  resolveD1Database,
} from './d1RestAdapter.ts';

export class ApiHttpError extends Error {
  public readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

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

interface SettingsDbRow {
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
const VALID_GENDERS: Gender[] = ['Laki-laki', 'Perempuan'];
const VALID_STATUSES: AttendanceStatus[] = ['Hadir', 'Izin', 'Sakit', 'Alpa'];
const VALID_SEMESTERS: SemesterType[] = ['Ganjil', 'Genap'];

const initializedDbs = new WeakSet<D1Database>();

const DDL_QUERIES = [
  `CREATE TABLE IF NOT EXISTS settings (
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
  )`,
  `CREATE TABLE IF NOT EXISTS classes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    homeroomTeacher TEXT NOT NULL,
    academicYear TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    UNIQUE (name, academicYear)
  )`,
  `CREATE TABLE IF NOT EXISTS students (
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
  )`,
  `CREATE TABLE IF NOT EXISTS attendance (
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
  )`,
  `CREATE TABLE IF NOT EXISTS grades (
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
  )`,
  'CREATE INDEX IF NOT EXISTS idx_students_classId ON students(classId)',
  'CREATE INDEX IF NOT EXISTS idx_students_fullName ON students(fullName)',
  'CREATE INDEX IF NOT EXISTS idx_attendance_date_class ON attendance(date, classId)',
  'CREATE INDEX IF NOT EXISTS idx_attendance_studentId ON attendance(studentId)',
  'CREATE INDEX IF NOT EXISTS idx_grades_studentId ON grades(studentId)',
  'CREATE INDEX IF NOT EXISTS idx_grades_class_sub_sem ON grades(classId, subject, semester, academicYear)',
];

function safeJsonParse<T>(raw: string | undefined | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function isUniqueConstraintError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.toUpperCase().includes('UNIQUE');
}

function clampScore(val: unknown): number {
  const n = Number(val);
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

export function parsePositiveId(raw: string | number | undefined): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    throw new ApiHttpError('ID tidak valid.', 400);
  }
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

export async function ensureSchema(db: D1Database, useExec: boolean): Promise<void> {
  if (initializedDbs.has(db)) return;

  if (useExec) {
    await db.exec(DDL_QUERIES.join('; '));
  } else {
    await db.batch(DDL_QUERIES.map((q) => db.prepare(q)));
  }

  initializedDbs.add(db);
}

export async function getReadyD1(env: CloudflareEnv): Promise<{
  db: D1Database;
  source: 'binding' | 'secret-api';
}> {
  const source = getD1ConnectionSource(env);
  const db = resolveD1Database(env);
  if (!db || source === 'none') {
    throw new ApiHttpError(
      'Database Cloudflare D1 belum dikonfigurasi (tambahkan binding DB atau Secrets Cloudflare D1).',
      503
    );
  }
  await ensureSchema(db, source === 'secret-api');
  return { db, source };
}

function mapSettingsRow(row: SettingsDbRow | null): AppSettings {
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

async function upsertSettingsRow(db: D1Database, settings: AppSettings): Promise<AppSettings> {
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

async function readOrInitSettings(db: D1Database): Promise<AppSettings> {
  const existing = await db
    .prepare('SELECT * FROM settings WHERE id = ?')
    .bind('main')
    .first<SettingsDbRow>();
  if (existing) return mapSettingsRow(existing);
  return upsertSettingsRow(db, DEFAULT_D1_SETTINGS);
}

export async function handleHealth(env: CloudflareEnv): Promise<{
  status: number;
  body: Record<string, unknown>;
}> {
  const source = getD1ConnectionSource(env);
  if (source === 'none') {
    return {
      status: 503,
      body: {
        ok: false,
        bound: false,
        mode: 'none',
        engine: 'indexeddb',
        message: 'Database Cloudflare D1 belum dikonfigurasi (binding DB atau Secrets belum diisi).',
      },
    };
  }

  try {
    const { db } = await getReadyD1(env);
    await db.prepare('SELECT 1 AS ok').first();
    return {
      status: 200,
      body: {
        ok: true,
        bound: true,
        mode: source,
        engine: 'cloudflare-d1',
      },
    };
  } catch (err) {
    return {
      status: 500,
      body: {
        ok: false,
        bound: false,
        mode: source,
        engine: 'indexeddb',
        error: err instanceof Error ? err.message : 'Gagal terhubung ke Cloudflare D1.',
      },
    };
  }
}

export async function handleBootstrap(env: CloudflareEnv) {
  const { db } = await getReadyD1(env);
  const [settings, classesRes, studentsRes, attendanceRes, gradesRes] = await Promise.all([
    readOrInitSettings(db),
    db.prepare('SELECT * FROM classes ORDER BY id ASC').all<SchoolClass>(),
    db.prepare('SELECT * FROM students ORDER BY id ASC').all<Student>(),
    db.prepare('SELECT * FROM attendance ORDER BY id ASC').all<AttendanceRecord>(),
    db.prepare('SELECT * FROM grades ORDER BY id ASC').all<GradeRecord>(),
  ]);

  return {
    ok: true,
    settings,
    classes: classesRes.results ?? [],
    students: studentsRes.results ?? [],
    attendance: attendanceRes.results ?? [],
    grades: gradesRes.results ?? [],
  };
}

export async function handleGetSettings(env: CloudflareEnv) {
  const { db } = await getReadyD1(env);
  const settings = await readOrInitSettings(db);
  return { ok: true, settings };
}

export async function handlePutSettings(
  env: CloudflareEnv,
  body: { settings?: AppSettings; recalculatedGrades?: GradeRecord[] } | AppSettings
) {
  const { db } = await getReadyD1(env);
  const payloadSettings: AppSettings | undefined =
    body && typeof body === 'object' && 'settings' in body && body.settings
      ? body.settings
      : (body as AppSettings);

  if (!payloadSettings || typeof payloadSettings !== 'object') {
    throw new ApiHttpError('Payload pengaturan tidak valid.', 400);
  }
  if (payloadSettings.onboardingCompleted && !payloadSettings.schoolName?.trim()) {
    throw new ApiHttpError('Nama sekolah wajib diisi.', 400);
  }
  if (payloadSettings.weights) {
    const w = payloadSettings.weights;
    const total =
      Number(w.tugas || 0) +
      Number(w.harian || 0) +
      Number(w.praktik || 0) +
      Number(w.uts || 0) +
      Number(w.uas || 0);
    if (Math.round(total) !== 100) {
      throw new ApiHttpError(`Total bobot penilaian harus 100% (saat ini ${total}%).`, 400);
    }
  }

  const savedSettings = await upsertSettingsRow(db, payloadSettings);
  const recalculated =
    body && typeof body === 'object' && 'recalculatedGrades' in body && Array.isArray(body.recalculatedGrades)
      ? body.recalculatedGrades
      : [];

  if (recalculated.length > 0) {
    const stmts = recalculated
      .filter((g) => Number.isInteger(g.id) && Number(g.id) > 0)
      .map((g) =>
        db
          .prepare('UPDATE grades SET finalScore = ?, predicate = ?, updatedAt = ? WHERE id = ?')
          .bind(
            Number(g.finalScore),
            String(g.predicate || 'D'),
            g.updatedAt || new Date().toISOString(),
            Number(g.id)
          )
      );
    await runInBatches(db, stmts);
  }

  return { ok: true, settings: savedSettings };
}

export async function handleGetClasses(env: CloudflareEnv) {
  const { db } = await getReadyD1(env);
  const res = await db.prepare('SELECT * FROM classes ORDER BY id ASC').all<SchoolClass>();
  return { ok: true, classes: res.results ?? [] };
}

export async function handleCreateClass(env: CloudflareEnv, body: Partial<SchoolClass>) {
  const { db } = await getReadyD1(env);
  const name = (body.name ?? '').trim();
  const homeroomTeacher = (body.homeroomTeacher ?? '').trim();
  const academicYear = (body.academicYear ?? '').trim();
  const createdAt = body.createdAt || new Date().toISOString();

  if (!name) throw new ApiHttpError('Nama kelas wajib diisi.', 400);
  if (!homeroomTeacher) throw new ApiHttpError('Nama wali kelas wajib diisi.', 400);
  if (!academicYear) throw new ApiHttpError('Tahun ajaran wajib diisi.', 400);

  const existing = await db
    .prepare('SELECT id FROM classes WHERE LOWER(name) = LOWER(?) AND academicYear = ?')
    .bind(name, academicYear)
    .first<{ id: number }>();

  if (existing) {
    throw new ApiHttpError(
      `Kelas "${name}" pada tahun ajaran ${academicYear} sudah terdaftar.`,
      409
    );
  }

  try {
    const insertRes = await db
      .prepare(
        'INSERT INTO classes (name, homeroomTeacher, academicYear, createdAt) VALUES (?, ?, ?, ?)'
      )
      .bind(name, homeroomTeacher, academicYear, createdAt)
      .run();

    const insertedId = insertRes.meta.last_row_id;
    const created = insertedId
      ? await db.prepare('SELECT * FROM classes WHERE id = ?').bind(insertedId).first<SchoolClass>()
      : await db
          .prepare('SELECT * FROM classes WHERE name = ? AND academicYear = ?')
          .bind(name, academicYear)
          .first<SchoolClass>();

    return { ok: true, class: created };
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw new ApiHttpError('Nama kelas pada tahun ajaran tersebut sudah terdaftar.', 409);
    }
    throw err;
  }
}

export async function handleUpdateClass(
  env: CloudflareEnv,
  rawId: string | number | undefined,
  body: Partial<SchoolClass>
) {
  const id = parsePositiveId(rawId);
  const { db } = await getReadyD1(env);

  const name = (body.name ?? '').trim();
  const homeroomTeacher = (body.homeroomTeacher ?? '').trim();
  const academicYear = (body.academicYear ?? '').trim();

  if (!name) throw new ApiHttpError('Nama kelas wajib diisi.', 400);
  if (!homeroomTeacher) throw new ApiHttpError('Nama wali kelas wajib diisi.', 400);
  if (!academicYear) throw new ApiHttpError('Tahun ajaran wajib diisi.', 400);

  const dup = await db
    .prepare(
      'SELECT id FROM classes WHERE LOWER(name) = LOWER(?) AND academicYear = ? AND id != ?'
    )
    .bind(name, academicYear, id)
    .first<{ id: number }>();

  if (dup) {
    throw new ApiHttpError(
      `Kelas "${name}" pada tahun ajaran ${academicYear} sudah terdaftar.`,
      409
    );
  }

  try {
    const res = await db
      .prepare('UPDATE classes SET name = ?, homeroomTeacher = ?, academicYear = ? WHERE id = ?')
      .bind(name, homeroomTeacher, academicYear, id)
      .run();

    if ((res.meta.changes ?? 0) === 0) {
      throw new ApiHttpError('Data kelas tidak ditemukan.', 404);
    }

    const updated = await db
      .prepare('SELECT * FROM classes WHERE id = ?')
      .bind(id)
      .first<SchoolClass>();

    return { ok: true, class: updated };
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw new ApiHttpError('Nama kelas pada tahun ajaran tersebut sudah terdaftar.', 409);
    }
    throw err;
  }
}

export async function handleDeleteClass(
  env: CloudflareEnv,
  rawId: string | number | undefined
) {
  const id = parsePositiveId(rawId);
  const { db } = await getReadyD1(env);

  const childCountRow = await db
    .prepare('SELECT COUNT(*) AS count FROM students WHERE classId = ?')
    .bind(id)
    .first<{ count: number }>();

  const childCount = Number(childCountRow?.count ?? 0);
  if (childCount > 0) {
    throw new ApiHttpError(
      `Kelas masih memiliki ${childCount} siswa. Pindahkan atau hapus siswa terlebih dahulu.`,
      409
    );
  }

  const res = await db.prepare('DELETE FROM classes WHERE id = ?').bind(id).run();
  if ((res.meta.changes ?? 0) === 0) {
    throw new ApiHttpError('Data kelas tidak ditemukan.', 404);
  }
  return { ok: true, id };
}

export async function handleGetStudents(env: CloudflareEnv) {
  const { db } = await getReadyD1(env);
  const res = await db.prepare('SELECT * FROM students ORDER BY id ASC').all<Student>();
  return { ok: true, students: res.results ?? [] };
}

export async function handleCreateStudent(env: CloudflareEnv, body: Partial<Student>) {
  const { db } = await getReadyD1(env);
  const nis = (body.nis ?? '').trim();
  const nisn = (body.nisn ?? '').trim();
  const fullName = (body.fullName ?? '').trim();
  const gender = body.gender as Gender;
  const classId = Number(body.classId);
  const academicYear = (body.academicYear ?? '').trim() || '2025/2026';
  const createdAt = body.createdAt || new Date().toISOString();

  if (!nis) throw new ApiHttpError('NIS wajib diisi.', 400);
  if (!fullName) throw new ApiHttpError('Nama lengkap siswa wajib diisi.', 400);
  if (!VALID_GENDERS.includes(gender)) {
    throw new ApiHttpError('Jenis kelamin harus Laki-laki atau Perempuan.', 400);
  }
  if (!Number.isInteger(classId) || classId <= 0) {
    throw new ApiHttpError('Pilih kelas yang valid.', 400);
  }

  const clsExists = await db
    .prepare('SELECT id FROM classes WHERE id = ?')
    .bind(classId)
    .first<{ id: number }>();
  if (!clsExists) {
    throw new ApiHttpError('Kelas yang dipilih tidak ditemukan.', 400);
  }

  const dupNis = await db
    .prepare('SELECT fullName FROM students WHERE LOWER(nis) = LOWER(?)')
    .bind(nis)
    .first<{ fullName: string }>();
  if (dupNis) {
    throw new ApiHttpError(`NIS ${nis} sudah digunakan oleh siswa "${dupNis.fullName}".`, 409);
  }

  if (nisn) {
    const dupNisn = await db
      .prepare('SELECT fullName FROM students WHERE nisn = ?')
      .bind(nisn)
      .first<{ fullName: string }>();
    if (dupNisn) {
      throw new ApiHttpError(`NISN ${nisn} sudah digunakan oleh siswa "${dupNisn.fullName}".`, 409);
    }
  }

  try {
    const insertRes = await db
      .prepare(
        `INSERT INTO students (
          nis, nisn, fullName, gender, birthPlace, birthDate,
          address, parentName, parentPhone, classId, academicYear, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        nis,
        nisn,
        fullName,
        gender,
        (body.birthPlace ?? '').trim(),
        (body.birthDate ?? '').trim(),
        (body.address ?? '').trim(),
        (body.parentName ?? '').trim(),
        (body.parentPhone ?? '').trim(),
        classId,
        academicYear,
        createdAt
      )
      .run();

    const insertedId = insertRes.meta.last_row_id;
    const created = insertedId
      ? await db.prepare('SELECT * FROM students WHERE id = ?').bind(insertedId).first<Student>()
      : await db.prepare('SELECT * FROM students WHERE nis = ?').bind(nis).first<Student>();

    return { ok: true, student: created };
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw new ApiHttpError('NIS siswa sudah terdaftar.', 409);
    }
    throw err;
  }
}

export async function handleUpdateStudent(
  env: CloudflareEnv,
  rawId: string | number | undefined,
  body: Partial<Student>
) {
  const id = parsePositiveId(rawId);
  const { db } = await getReadyD1(env);

  const existing = await db
    .prepare('SELECT * FROM students WHERE id = ?')
    .bind(id)
    .first<Student>();
  if (!existing) {
    throw new ApiHttpError('Data siswa tidak ditemukan.', 404);
  }

  const nis = (body.nis ?? '').trim();
  const nisn = (body.nisn ?? '').trim();
  const fullName = (body.fullName ?? '').trim();
  const gender = body.gender as Gender;
  const classId = Number(body.classId);
  const academicYear = (body.academicYear ?? '').trim() || existing.academicYear || '2025/2026';

  if (!nis) throw new ApiHttpError('NIS wajib diisi.', 400);
  if (!fullName) throw new ApiHttpError('Nama lengkap siswa wajib diisi.', 400);
  if (!VALID_GENDERS.includes(gender)) {
    throw new ApiHttpError('Jenis kelamin tidak valid.', 400);
  }
  if (!Number.isInteger(classId) || classId <= 0) {
    throw new ApiHttpError('Pilih kelas yang valid.', 400);
  }

  const dupNis = await db
    .prepare('SELECT fullName FROM students WHERE LOWER(nis) = LOWER(?) AND id != ?')
    .bind(nis, id)
    .first<{ fullName: string }>();
  if (dupNis) {
    throw new ApiHttpError(`NIS ${nis} sudah digunakan oleh siswa "${dupNis.fullName}".`, 409);
  }

  if (nisn) {
    const dupNisn = await db
      .prepare('SELECT fullName FROM students WHERE nisn = ? AND id != ?')
      .bind(nisn, id)
      .first<{ fullName: string }>();
    if (dupNisn) {
      throw new ApiHttpError(`NISN ${nisn} sudah digunakan oleh siswa "${dupNisn.fullName}".`, 409);
    }
  }

  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        `UPDATE students SET
          nis = ?, nisn = ?, fullName = ?, gender = ?,
          birthPlace = ?, birthDate = ?, address = ?,
          parentName = ?, parentPhone = ?, classId = ?, academicYear = ?
        WHERE id = ?`
      )
      .bind(
        nis,
        nisn,
        fullName,
        gender,
        (body.birthPlace ?? '').trim(),
        (body.birthDate ?? '').trim(),
        (body.address ?? '').trim(),
        (body.parentName ?? '').trim(),
        (body.parentPhone ?? '').trim(),
        classId,
        academicYear,
        id
      ),
  ];

  if (existing.classId !== classId) {
    stmts.push(
      db.prepare('UPDATE attendance SET classId = ? WHERE studentId = ?').bind(classId, id),
      db.prepare('UPDATE grades SET classId = ? WHERE studentId = ?').bind(classId, id)
    );
  }

  try {
    await db.batch(stmts);
    const updated = await db
      .prepare('SELECT * FROM students WHERE id = ?')
      .bind(id)
      .first<Student>();
    return { ok: true, student: updated };
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw new ApiHttpError('NIS siswa sudah terdaftar.', 409);
    }
    throw err;
  }
}

export async function handleDeleteStudent(
  env: CloudflareEnv,
  rawId: string | number | undefined
) {
  const id = parsePositiveId(rawId);
  const { db } = await getReadyD1(env);

  const existing = await db
    .prepare('SELECT id FROM students WHERE id = ?')
    .bind(id)
    .first<{ id: number }>();
  if (!existing) {
    throw new ApiHttpError('Data siswa tidak ditemukan.', 404);
  }

  await db.batch([
    db.prepare('DELETE FROM attendance WHERE studentId = ?').bind(id),
    db.prepare('DELETE FROM grades WHERE studentId = ?').bind(id),
    db.prepare('DELETE FROM students WHERE id = ?').bind(id),
  ]);

  return { ok: true, id };
}

export async function handleBulkStudents(
  env: CloudflareEnv,
  body: { students?: Array<Omit<Student, 'id'>> }
) {
  const { db } = await getReadyD1(env);
  const rows = Array.isArray(body?.students) ? body.students : [];
  if (rows.length === 0) {
    throw new ApiHttpError('Tidak ada data siswa yang dikirim untuk diimpor.', 400);
  }

  const now = new Date().toISOString();
  const cleanRows: Array<Omit<Student, 'id'>> = [];
  const seenNis = new Set<string>();

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const nis = (r.nis ?? '').trim();
    const fullName = (r.fullName ?? '').trim();
    const gender: Gender = VALID_GENDERS.includes(r.gender) ? r.gender : 'Laki-laki';
    const classId = Number(r.classId);

    if (!nis || !fullName || !Number.isInteger(classId) || classId <= 0) {
      throw new ApiHttpError(
        `Baris ke-${i + 1} tidak valid: NIS, Nama Lengkap, dan Kelas wajib diisi.`,
        400
      );
    }
    if (seenNis.has(nis.toLowerCase())) {
      throw new ApiHttpError(`Duplikat NIS "${nis}" dalam file impor.`, 400);
    }
    seenNis.add(nis.toLowerCase());

    cleanRows.push({
      nis,
      nisn: (r.nisn ?? '').trim(),
      fullName,
      gender,
      birthPlace: (r.birthPlace ?? '').trim(),
      birthDate: (r.birthDate ?? '').trim(),
      address: (r.address ?? '').trim(),
      parentName: (r.parentName ?? '').trim(),
      parentPhone: (r.parentPhone ?? '').trim(),
      classId,
      academicYear: (r.academicYear ?? '').trim() || '2025/2026',
      createdAt: r.createdAt || now,
    });
  }

  const stmts = cleanRows.map((s) =>
    db
      .prepare(
        `INSERT INTO students (
          nis, nisn, fullName, gender, birthPlace, birthDate,
          address, parentName, parentPhone, classId, academicYear, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        s.nis,
        s.nisn,
        s.fullName,
        s.gender,
        s.birthPlace,
        s.birthDate,
        s.address,
        s.parentName,
        s.parentPhone,
        s.classId,
        s.academicYear,
        s.createdAt
      )
  );

  try {
    await runInBatches(db, stmts);
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw new ApiHttpError('Sebagian NIS sudah terdaftar di database.', 409);
    }
    throw err;
  }

  const insertedStudents: Student[] = [];
  const nisList = cleanRows.map((r) => r.nis);
  const chunkSize = 50;
  for (let i = 0; i < nisList.length; i += chunkSize) {
    const chunk = nisList.slice(i, i + chunkSize);
    const placeholders = chunk.map(() => '?').join(',');
    const res = await db
      .prepare(`SELECT * FROM students WHERE nis IN (${placeholders}) ORDER BY id ASC`)
      .bind(...chunk)
      .all<Student>();
    if (res.results) insertedStudents.push(...res.results);
  }

  return { ok: true, students: insertedStudents };
}

export async function handleGetAttendance(
  env: CloudflareEnv,
  date?: string | null,
  classIdParam?: string | null
) {
  const { db } = await getReadyD1(env);
  if (date && classIdParam) {
    const classId = parsePositiveId(classIdParam);
    const res = await db
      .prepare('SELECT * FROM attendance WHERE date = ? AND classId = ? ORDER BY id ASC')
      .bind(date, classId)
      .all<AttendanceRecord>();
    return { ok: true, attendance: res.results ?? [] };
  }
  const res = await db.prepare('SELECT * FROM attendance ORDER BY id ASC').all<AttendanceRecord>();
  return { ok: true, attendance: res.results ?? [] };
}

export async function handlePutAttendance(
  env: CloudflareEnv,
  body: {
    date?: string;
    classId?: number;
    records?: Array<{
      studentId: number;
      status: AttendanceStatus;
      notes?: string;
      updatedAt?: string;
    }>;
  }
) {
  const { db } = await getReadyD1(env);
  const date = (body.date ?? '').trim();
  const classId = Number(body.classId);
  const records = Array.isArray(body.records) ? body.records : [];

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new ApiHttpError('Format tanggal absensi tidak valid (YYYY-MM-DD).', 400);
  }
  if (!Number.isInteger(classId) || classId <= 0) {
    throw new ApiHttpError('ID kelas tidak valid.', 400);
  }
  if (records.length === 0) {
    throw new ApiHttpError('Daftar kehadiran siswa tidak boleh kosong.', 400);
  }

  const now = new Date().toISOString();
  const deleteStmt = db
    .prepare('DELETE FROM attendance WHERE date = ? AND classId = ?')
    .bind(date, classId);

  const insertStmts = records.map((rec) => {
    const studentId = Number(rec.studentId);
    if (!Number.isInteger(studentId) || studentId <= 0) {
      throw new ApiHttpError('ID siswa pada absensi tidak valid.', 400);
    }
    const status: AttendanceStatus = VALID_STATUSES.includes(rec.status) ? rec.status : 'Hadir';
    return db
      .prepare(
        `INSERT INTO attendance (date, classId, studentId, status, notes, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind(date, classId, studentId, status, (rec.notes ?? '').trim(), rec.updatedAt || now);
  });

  await runInBatches(db, [deleteStmt, ...insertStmts]);

  const saved = await db
    .prepare('SELECT * FROM attendance WHERE date = ? AND classId = ? ORDER BY id ASC')
    .bind(date, classId)
    .all<AttendanceRecord>();

  return { ok: true, records: saved.results ?? [] };
}

export async function handleDeleteAttendance(
  env: CloudflareEnv,
  date: string,
  classIdRaw: number | string
) {
  const { db } = await getReadyD1(env);
  const classId = Number(classIdRaw);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isInteger(classId) || classId <= 0) {
    throw new ApiHttpError('Parameter date dan classId wajib valid.', 400);
  }
  await db
    .prepare('DELETE FROM attendance WHERE date = ? AND classId = ?')
    .bind(date, classId)
    .run();
  return { ok: true, date, classId };
}

export async function handleGetGrades(env: CloudflareEnv) {
  const { db } = await getReadyD1(env);
  const res = await db.prepare('SELECT * FROM grades ORDER BY id ASC').all<GradeRecord>();
  return { ok: true, grades: res.results ?? [] };
}

export async function handleCreateGrade(env: CloudflareEnv, body: Partial<GradeRecord>) {
  const { db } = await getReadyD1(env);
  const studentId = Number(body.studentId);
  const classId = Number(body.classId);
  const subject = (body.subject ?? '').trim();
  const semester = body.semester as SemesterType;
  const academicYear = (body.academicYear ?? '').trim() || '2025/2026';

  if (!Number.isInteger(studentId) || studentId <= 0) {
    throw new ApiHttpError('ID siswa tidak valid.', 400);
  }
  if (!Number.isInteger(classId) || classId <= 0) {
    throw new ApiHttpError('ID kelas tidak valid.', 400);
  }
  if (!subject) throw new ApiHttpError('Mata pelajaran wajib diisi.', 400);
  if (!VALID_SEMESTERS.includes(semester)) {
    throw new ApiHttpError('Semester harus Ganjil atau Genap.', 400);
  }

  const dup = await db
    .prepare(
      'SELECT id FROM grades WHERE studentId = ? AND subject = ? AND semester = ? AND academicYear = ?'
    )
    .bind(studentId, subject, semester, academicYear)
    .first<{ id: number }>();

  if (dup) {
    throw new ApiHttpError(
      'Nilai untuk siswa, mata pelajaran, semester, dan tahun ajaran ini sudah ada.',
      409
    );
  }

  try {
    const updatedAt = body.updatedAt || new Date().toISOString();
    const res = await db
      .prepare(
        `INSERT INTO grades (
          studentId, classId, subject, semester, academicYear,
          tugas, harian, praktik, uts, uas, finalScore, predicate, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        studentId,
        classId,
        subject,
        semester,
        academicYear,
        clampScore(body.tugas),
        clampScore(body.harian),
        clampScore(body.praktik),
        clampScore(body.uts),
        clampScore(body.uas),
        clampScore(body.finalScore),
        String(body.predicate || 'D'),
        updatedAt
      )
      .run();

    const insertedId = res.meta.last_row_id;
    const created = insertedId
      ? await db.prepare('SELECT * FROM grades WHERE id = ?').bind(insertedId).first<GradeRecord>()
      : await db
          .prepare(
            'SELECT * FROM grades WHERE studentId = ? AND subject = ? AND semester = ? AND academicYear = ?'
          )
          .bind(studentId, subject, semester, academicYear)
          .first<GradeRecord>();

    return { ok: true, grade: created };
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw new ApiHttpError('Data nilai duplikat untuk mata pelajaran dan semester tersebut.', 409);
    }
    throw err;
  }
}

export async function handleUpdateGrade(
  env: CloudflareEnv,
  rawId: string | number | undefined,
  body: Partial<GradeRecord>
) {
  const id = parsePositiveId(rawId);
  const { db } = await getReadyD1(env);

  const existing = await db
    .prepare('SELECT * FROM grades WHERE id = ?')
    .bind(id)
    .first<GradeRecord>();
  if (!existing) throw new ApiHttpError('Data nilai tidak ditemukan.', 404);

  const studentId = Number(body.studentId ?? existing.studentId);
  const classId = Number(body.classId ?? existing.classId);
  const subject = (body.subject ?? existing.subject).trim();
  const semester = (body.semester ?? existing.semester) as SemesterType;
  const academicYear = (body.academicYear ?? existing.academicYear).trim() || '2025/2026';

  if (!subject) throw new ApiHttpError('Mata pelajaran wajib diisi.', 400);
  if (!VALID_SEMESTERS.includes(semester)) {
    throw new ApiHttpError('Semester harus Ganjil atau Genap.', 400);
  }

  const dup = await db
    .prepare(
      'SELECT id FROM grades WHERE studentId = ? AND subject = ? AND semester = ? AND academicYear = ? AND id != ?'
    )
    .bind(studentId, subject, semester, academicYear, id)
    .first<{ id: number }>();

  if (dup) {
    throw new ApiHttpError(
      'Nilai untuk siswa, mata pelajaran, semester, dan tahun ajaran ini sudah ada.',
      409
    );
  }

  try {
    await db
      .prepare(
        `UPDATE grades SET
          studentId = ?, classId = ?, subject = ?, semester = ?, academicYear = ?,
          tugas = ?, harian = ?, praktik = ?, uts = ?, uas = ?,
          finalScore = ?, predicate = ?, updatedAt = ?
        WHERE id = ?`
      )
      .bind(
        studentId,
        classId,
        subject,
        semester,
        academicYear,
        clampScore(body.tugas),
        clampScore(body.harian),
        clampScore(body.praktik),
        clampScore(body.uts),
        clampScore(body.uas),
        clampScore(body.finalScore),
        String(body.predicate || 'D'),
        body.updatedAt || new Date().toISOString(),
        id
      )
      .run();

    const updated = await db
      .prepare('SELECT * FROM grades WHERE id = ?')
      .bind(id)
      .first<GradeRecord>();
    return { ok: true, grade: updated };
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw new ApiHttpError('Data nilai duplikat.', 409);
    }
    throw err;
  }
}

export async function handleDeleteGrade(
  env: CloudflareEnv,
  rawId: string | number | undefined
) {
  const id = parsePositiveId(rawId);
  const { db } = await getReadyD1(env);
  const res = await db.prepare('DELETE FROM grades WHERE id = ?').bind(id).run();
  if ((res.meta.changes ?? 0) === 0) {
    throw new ApiHttpError('Data nilai tidak ditemukan.', 404);
  }
  return { ok: true, id };
}

export async function handleBulkGrades(
  env: CloudflareEnv,
  body: { grades?: GradeRecord[] }
) {
  const { db } = await getReadyD1(env);
  const rows = Array.isArray(body?.grades) ? body.grades : [];
  if (rows.length === 0) {
    throw new ApiHttpError('Tidak ada data nilai yang dikirim.', 400);
  }

  const now = new Date().toISOString();
  const stmts = rows.map((g) => {
    const studentId = Number(g.studentId);
    const classId = Number(g.classId);
    const subject = (g.subject ?? '').trim();
    const semester: SemesterType = VALID_SEMESTERS.includes(g.semester) ? g.semester : 'Ganjil';
    const academicYear = (g.academicYear ?? '').trim() || '2025/2026';

    if (
      !Number.isInteger(studentId) ||
      studentId <= 0 ||
      !Number.isInteger(classId) ||
      classId <= 0 ||
      !subject
    ) {
      throw new ApiHttpError(
        'Data nilai massal mengandung kelas, siswa, atau mata pelajaran yang tidak valid.',
        400
      );
    }

    return db
      .prepare(
        `INSERT INTO grades (
          studentId, classId, subject, semester, academicYear,
          tugas, harian, praktik, uts, uas, finalScore, predicate, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(studentId, subject, semester, academicYear) DO UPDATE SET
          classId = excluded.classId,
          tugas = excluded.tugas,
          harian = excluded.harian,
          praktik = excluded.praktik,
          uts = excluded.uts,
          uas = excluded.uas,
          finalScore = excluded.finalScore,
          predicate = excluded.predicate,
          updatedAt = excluded.updatedAt`
      )
      .bind(
        studentId,
        classId,
        subject,
        semester,
        academicYear,
        clampScore(g.tugas),
        clampScore(g.harian),
        clampScore(g.praktik),
        clampScore(g.uts),
        clampScore(g.uas),
        clampScore(g.finalScore),
        String(g.predicate || 'D'),
        g.updatedAt || now
      );
  });

  await runInBatches(db, stmts);

  const first = rows[0];
  const saved = await db
    .prepare(
      `SELECT * FROM grades
       WHERE classId = ? AND subject = ? AND semester = ? AND academicYear = ?
       ORDER BY id ASC`
    )
    .bind(
      Number(first.classId),
      (first.subject ?? '').trim(),
      first.semester === 'Genap' ? 'Genap' : 'Ganjil',
      (first.academicYear ?? '').trim() || '2025/2026'
    )
    .all<GradeRecord>();

  return { ok: true, grades: saved.results ?? [] };
}

export async function handleRestoreBackup(
  env: CloudflareEnv,
  payload: Partial<BackupPayload>
) {
  const { db } = await getReadyD1(env);
  if (
    !payload ||
    payload.app !== 'SIAS' ||
    !Array.isArray(payload.classes) ||
    !Array.isArray(payload.students)
  ) {
    throw new ApiHttpError('Payload backup SIAS tidak valid.', 400);
  }

  await db.batch([
    db.prepare('DELETE FROM grades'),
    db.prepare('DELETE FROM attendance'),
    db.prepare('DELETE FROM students'),
    db.prepare('DELETE FROM classes'),
  ]);

  if (payload.settings) {
    await upsertSettingsRow(db, {
      ...DEFAULT_D1_SETTINGS,
      ...payload.settings,
      id: 'main',
      schoolLevel: payload.settings.schoolLevel ?? 'SMA',
      onboardingCompleted: true,
    });
  }

  const now = new Date().toISOString();

  const classStmts: D1PreparedStatement[] = payload.classes.map((c) => {
    const hasId = Number.isInteger(c.id) && Number(c.id) > 0;
    return hasId
      ? db
          .prepare(
            'INSERT INTO classes (id, name, homeroomTeacher, academicYear, createdAt) VALUES (?, ?, ?, ?, ?)'
          )
          .bind(
            Number(c.id),
            (c.name ?? '').trim(),
            (c.homeroomTeacher ?? '').trim(),
            (c.academicYear ?? '').trim() || '2025/2026',
            c.createdAt || now
          )
      : db
          .prepare(
            'INSERT INTO classes (name, homeroomTeacher, academicYear, createdAt) VALUES (?, ?, ?, ?)'
          )
          .bind(
            (c.name ?? '').trim(),
            (c.homeroomTeacher ?? '').trim(),
            (c.academicYear ?? '').trim() || '2025/2026',
            c.createdAt || now
          );
  });
  await runInBatches(db, classStmts);

  const studentStmts: D1PreparedStatement[] = payload.students.map((s) => {
    const hasId = Number.isInteger(s.id) && Number(s.id) > 0;
    const gender: Gender = VALID_GENDERS.includes(s.gender) ? s.gender : 'Laki-laki';
    return hasId
      ? db
          .prepare(
            `INSERT INTO students (
              id, nis, nisn, fullName, gender, birthPlace, birthDate,
              address, parentName, parentPhone, classId, academicYear, createdAt
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            Number(s.id),
            String(s.nis ?? '').trim(),
            String(s.nisn ?? '').trim(),
            (s.fullName ?? '').trim(),
            gender,
            (s.birthPlace ?? '').trim(),
            (s.birthDate ?? '').trim(),
            (s.address ?? '').trim(),
            (s.parentName ?? '').trim(),
            String(s.parentPhone ?? '').trim(),
            Number(s.classId),
            (s.academicYear ?? '').trim() || '2025/2026',
            s.createdAt || now
          )
      : db
          .prepare(
            `INSERT INTO students (
              nis, nisn, fullName, gender, birthPlace, birthDate,
              address, parentName, parentPhone, classId, academicYear, createdAt
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            String(s.nis ?? '').trim(),
            String(s.nisn ?? '').trim(),
            (s.fullName ?? '').trim(),
            gender,
            (s.birthPlace ?? '').trim(),
            (s.birthDate ?? '').trim(),
            (s.address ?? '').trim(),
            (s.parentName ?? '').trim(),
            String(s.parentPhone ?? '').trim(),
            Number(s.classId),
            (s.academicYear ?? '').trim() || '2025/2026',
            s.createdAt || now
          );
  });
  await runInBatches(db, studentStmts);

  const attendanceRows = Array.isArray(payload.attendance) ? payload.attendance : [];
  const attendanceStmts: D1PreparedStatement[] = attendanceRows.map((a) => {
    const hasId = Number.isInteger(a.id) && Number(a.id) > 0;
    const status: AttendanceStatus = VALID_STATUSES.includes(a.status) ? a.status : 'Hadir';
    return hasId
      ? db
          .prepare(
            'INSERT INTO attendance (id, date, classId, studentId, status, notes, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)'
          )
          .bind(
            Number(a.id),
            String(a.date ?? ''),
            Number(a.classId),
            Number(a.studentId),
            status,
            (a.notes ?? '').trim(),
            a.updatedAt || now
          )
      : db
          .prepare(
            'INSERT INTO attendance (date, classId, studentId, status, notes, updatedAt) VALUES (?, ?, ?, ?, ?, ?)'
          )
          .bind(
            String(a.date ?? ''),
            Number(a.classId),
            Number(a.studentId),
            status,
            (a.notes ?? '').trim(),
            a.updatedAt || now
          );
  });
  await runInBatches(db, attendanceStmts);

  const gradeRows = Array.isArray(payload.grades) ? payload.grades : [];
  const gradeStmts: D1PreparedStatement[] = gradeRows.map((g) => {
    const hasId = Number.isInteger(g.id) && Number(g.id) > 0;
    const semester: SemesterType = VALID_SEMESTERS.includes(g.semester) ? g.semester : 'Ganjil';
    return hasId
      ? db
          .prepare(
            `INSERT INTO grades (
              id, studentId, classId, subject, semester, academicYear,
              tugas, harian, praktik, uts, uas, finalScore, predicate, updatedAt
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            Number(g.id),
            Number(g.studentId),
            Number(g.classId),
            (g.subject ?? '').trim(),
            semester,
            (g.academicYear ?? '').trim() || '2025/2026',
            Number(g.tugas || 0),
            Number(g.harian || 0),
            Number(g.praktik || 0),
            Number(g.uts || 0),
            Number(g.uas || 0),
            Number(g.finalScore || 0),
            String(g.predicate || 'D'),
            g.updatedAt || now
          )
      : db
          .prepare(
            `INSERT INTO grades (
              studentId, classId, subject, semester, academicYear,
              tugas, harian, praktik, uts, uas, finalScore, predicate, updatedAt
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            Number(g.studentId),
            Number(g.classId),
            (g.subject ?? '').trim(),
            semester,
            (g.academicYear ?? '').trim() || '2025/2026',
            Number(g.tugas || 0),
            Number(g.harian || 0),
            Number(g.praktik || 0),
            Number(g.uts || 0),
            Number(g.uas || 0),
            Number(g.finalScore || 0),
            String(g.predicate || 'D'),
            g.updatedAt || now
          );
  });
  await runInBatches(db, gradeStmts);

  return { ok: true };
}

export async function handleWipeAll(env: CloudflareEnv, includeSettings: boolean) {
  const { db } = await getReadyD1(env);

  await db.batch([
    db.prepare('DELETE FROM grades'),
    db.prepare('DELETE FROM attendance'),
    db.prepare('DELETE FROM students'),
    db.prepare('DELETE FROM classes'),
  ]);

  if (includeSettings) {
    const freshSettings = await upsertSettingsRow(db, DEFAULT_D1_SETTINGS);
    return { ok: true, settings: freshSettings };
  }
  return { ok: true };
}
