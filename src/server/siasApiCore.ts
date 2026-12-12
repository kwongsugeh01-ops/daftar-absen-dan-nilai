import type {
  AdminAuthSession,
  AppSettings,
  AttendanceRecord,
  AttendanceStatus,
  BackupPayload,
  Gender,
  GradeRecord,
  GradeWeights,
  ParentAuthSession,
  ParentLeaveApprovalStatus,
  ParentLeaveRequest,
  ParentLeaveStatus,
  PredicateRule,
  PublicSchoolInfo,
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
  parentPortalEnabled: true,
  autoSyncParentLeave: true,
  parentAccessCode: '',
  adminUsername: '',
  adminConfigured: false,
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
  parentPortalEnabled?: number;
  autoSyncParentLeave?: number;
  parentAccessCode?: string;
  adminUsername?: string;
  adminPasswordHash?: string;
  activeSchoolId?: number | null;
  updatedAt?: string;
}

interface SekolahDbRow {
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
const VALID_GENDERS: Gender[] = ['Laki-laki', 'Perempuan'];
const VALID_STATUSES: AttendanceStatus[] = ['Hadir', 'Izin', 'Sakit', 'Alpa'];
const VALID_PARENT_LEAVE_STATUSES: ParentLeaveStatus[] = ['Izin', 'Sakit', 'Alpa'];
const VALID_SEMESTERS: SemesterType[] = ['Ganjil', 'Genap'];

const initializedDbs = new WeakSet<D1Database>();

const DDL_QUERIES = [
  `CREATE TABLE IF NOT EXISTS sekolah (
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
  )`,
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
    activeSchoolId INTEGER DEFAULT NULL,
    parentPortalEnabled INTEGER NOT NULL DEFAULT 1,
    autoSyncParentLeave INTEGER NOT NULL DEFAULT 1,
    parentAccessCode TEXT NOT NULL DEFAULT '',
    adminUsername TEXT NOT NULL DEFAULT '',
    adminPasswordHash TEXT NOT NULL DEFAULT '',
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
    source TEXT NOT NULL DEFAULT 'guru',
    parentLeaveId INTEGER DEFAULT NULL,
    updatedAt TEXT NOT NULL,
    UNIQUE (date, classId, studentId),
    FOREIGN KEY (classId) REFERENCES classes(id) ON UPDATE CASCADE ON DELETE CASCADE,
    FOREIGN KEY (studentId) REFERENCES students(id) ON UPDATE CASCADE ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS parent_leaves (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    studentId INTEGER NOT NULL,
    classId INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('Izin', 'Sakit', 'Alpa')),
    startDate TEXT NOT NULL,
    endDate TEXT NOT NULL,
    reason TEXT NOT NULL,
    parentName TEXT NOT NULL DEFAULT '',
    parentPhone TEXT NOT NULL DEFAULT '',
    approvalStatus TEXT NOT NULL CHECK (approvalStatus IN ('auto', 'pending', 'approved', 'rejected')),
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL,
    FOREIGN KEY (studentId) REFERENCES students(id) ON UPDATE CASCADE ON DELETE CASCADE,
    FOREIGN KEY (classId) REFERENCES classes(id) ON UPDATE CASCADE ON DELETE CASCADE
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
  'CREATE INDEX IF NOT EXISTS idx_parent_leaves_studentId ON parent_leaves(studentId)',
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

  try {
    const [settingsColsRes, attendanceColsRes] = await Promise.all([
      db.prepare('PRAGMA table_info(settings)').all<{ name: string }>(),
      db.prepare('PRAGMA table_info(attendance)').all<{ name: string }>(),
    ]);

    const settingsCols = new Set((settingsColsRes.results ?? []).map((c) => c.name));
    const attendanceCols = new Set((attendanceColsRes.results ?? []).map((c) => c.name));

    const missingAlters: string[] = [];
    if (!settingsCols.has('activeSchoolId')) {
      missingAlters.push('ALTER TABLE settings ADD COLUMN activeSchoolId INTEGER DEFAULT NULL');
    }
    if (!settingsCols.has('parentPortalEnabled')) {
      missingAlters.push('ALTER TABLE settings ADD COLUMN parentPortalEnabled INTEGER NOT NULL DEFAULT 1');
    }
    if (!settingsCols.has('autoSyncParentLeave')) {
      missingAlters.push('ALTER TABLE settings ADD COLUMN autoSyncParentLeave INTEGER NOT NULL DEFAULT 1');
    }
    if (!settingsCols.has('parentAccessCode')) {
      missingAlters.push("ALTER TABLE settings ADD COLUMN parentAccessCode TEXT NOT NULL DEFAULT ''");
    }
    if (!settingsCols.has('adminUsername')) {
      missingAlters.push("ALTER TABLE settings ADD COLUMN adminUsername TEXT NOT NULL DEFAULT ''");
    }
    if (!settingsCols.has('adminPasswordHash')) {
      missingAlters.push("ALTER TABLE settings ADD COLUMN adminPasswordHash TEXT NOT NULL DEFAULT ''");
    }
    if (!attendanceCols.has('source')) {
      missingAlters.push("ALTER TABLE attendance ADD COLUMN source TEXT NOT NULL DEFAULT 'guru'");
    }
    if (!attendanceCols.has('parentLeaveId')) {
      missingAlters.push('ALTER TABLE attendance ADD COLUMN parentLeaveId INTEGER DEFAULT NULL');
    }

    if (missingAlters.length > 0) {
      await Promise.allSettled(missingAlters.map((sql) => db.prepare(sql).run()));
    }
  } catch {
    // Non-fatal if PRAGMA / ALTER fails
  }

  // Ensure existing registered school in settings is synced into sekolah table and linked via activeSchoolId
  try {
    const settingsRow = await db
      .prepare('SELECT * FROM settings WHERE id = ?')
      .bind('main')
      .first<SettingsDbRow>();

    if (
      settingsRow &&
      Boolean(settingsRow.onboardingCompleted) &&
      Boolean((settingsRow.schoolName ?? '').trim())
    ) {
      const cleanName = settingsRow.schoolName.trim();
      const cleanLevel: SchoolLevel = VALID_LEVELS.includes(settingsRow.schoolLevel as SchoolLevel)
        ? (settingsRow.schoolLevel as SchoolLevel)
        : 'SD';
      const linkedSekolah = settingsRow.activeSchoolId
        ? await db
            .prepare('SELECT id, namaSekolah, jenjang, updatedAt FROM sekolah WHERE id = ?')
            .bind(settingsRow.activeSchoolId)
            .first<{ id: number; namaSekolah: string; jenjang: string; updatedAt: string }>()
        : null;

      const isMissingLink = !linkedSekolah;
      const isSettingsNewerMismatch =
        Boolean(linkedSekolah) &&
        (linkedSekolah!.namaSekolah !== cleanName || linkedSekolah!.jenjang !== cleanLevel) &&
        (!linkedSekolah!.updatedAt || (settingsRow.updatedAt ?? '') >= linkedSekolah!.updatedAt);

      if (isMissingLink || isSettingsNewerMismatch) {
        const cleanSemester: SemesterType =
          settingsRow.activeSemester === 'Genap' ? 'Genap' : 'Ganjil';
        const now = settingsRow.updatedAt || new Date().toISOString();

        const existingSekolah = await db
          .prepare('SELECT id FROM sekolah WHERE namaSekolah = ? AND jenjang = ?')
          .bind(cleanName, cleanLevel)
          .first<{ id: number }>();

        let targetSchoolId = existingSekolah?.id ?? null;

        await db.prepare('UPDATE sekolah SET isActive = 0').run();

        if (targetSchoolId) {
          await db
            .prepare(
              `UPDATE sekolah SET
                alamat = ?, logo = ?, kepalaSekolah = ?, operator = ?,
                tahunAjaranAktif = ?, semesterAktif = ?, isActive = 1, updatedAt = ?
               WHERE id = ?`
            )
            .bind(
              settingsRow.schoolAddress ?? '',
              settingsRow.schoolLogo ?? '',
              settingsRow.principalName ?? '',
              settingsRow.operatorName ?? '',
              settingsRow.activeAcademicYear || '2025/2026',
              cleanSemester,
              now,
              targetSchoolId
            )
            .run();
        } else {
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
              cleanName,
              cleanLevel,
              settingsRow.schoolAddress ?? '',
              settingsRow.schoolLogo ?? '',
              settingsRow.principalName ?? '',
              settingsRow.operatorName ?? '',
              settingsRow.activeAcademicYear || '2025/2026',
              cleanSemester,
              now,
              now
            )
            .run();
          targetSchoolId = insertRes.meta.last_row_id ?? null;
          if (!targetSchoolId) {
            const createdRow = await db
              .prepare('SELECT id FROM sekolah WHERE namaSekolah = ? AND jenjang = ?')
              .bind(cleanName, cleanLevel)
              .first<{ id: number }>();
            targetSchoolId = createdRow?.id ?? null;
          }
        }

        if (targetSchoolId) {
          await db
            .prepare('UPDATE settings SET activeSchoolId = ? WHERE id = ?')
            .bind(targetSchoolId, 'main')
            .run();
        }
      }
    }
  } catch {
    // Non-fatal if migration backfill fails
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

function mapSettingsRow(
  row: SettingsDbRow | null,
  env?: CloudflareEnv,
  sekolahRow?: SekolahDbRow | null
): AppSettings {
  const hasEnvPasscode = Boolean((env?.ADMIN_PASSCODE ?? '').trim());
  if (!row && !sekolahRow) {
    return {
      ...DEFAULT_D1_SETTINGS,
      adminConfigured: hasEnvPasscode,
    };
  }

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

  const isOnboarded = sekolahRow
    ? Boolean(sekolahRow.isActive)
    : Boolean(row?.onboardingCompleted);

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
    onboardingCompleted: isOnboarded,
    parentPortalEnabled:
      row?.parentPortalEnabled === undefined ? true : Boolean(row.parentPortalEnabled),
    autoSyncParentLeave:
      row?.autoSyncParentLeave === undefined ? true : Boolean(row.autoSyncParentLeave),
    parentAccessCode: row?.parentAccessCode ?? '',
    adminUsername: row?.adminUsername ?? '',
    adminConfigured: hasEnvPasscode || Boolean((row?.adminPasswordHash ?? '').trim()),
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

  if (matchingRow && matchingRow.id) {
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

    if (currentRow) {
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

async function upsertSettingsRow(
  db: D1Database,
  settings: AppSettings,
  env?: CloudflareEnv,
  adminCredentials?: { adminUsername: string; adminPasswordHash: string }
): Promise<AppSettings> {
  const existingRow = await db
    .prepare('SELECT adminUsername, adminPasswordHash, activeSchoolId FROM settings WHERE id = ?')
    .bind('main')
    .first<{ adminUsername?: string; adminPasswordHash?: string; activeSchoolId?: number | null }>();

  const cleanSchoolName = (settings.schoolName ?? '').trim();
  const cleanLevel =
    settings.schoolLevel && VALID_LEVELS.includes(settings.schoolLevel)
      ? settings.schoolLevel
      : null;
  const cleanSchoolAddress = (settings.schoolAddress ?? '').trim();
  const cleanSchoolLogo = settings.schoolLogo ?? '';
  const cleanPrincipalName = (settings.principalName ?? '').trim();
  const cleanOperatorName = (settings.operatorName ?? '').trim();
  const cleanAcademicYear = (settings.activeAcademicYear ?? '2025/2026').trim() || '2025/2026';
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
  const parentPortalFlag = settings.parentPortalEnabled === false ? 0 : 1;
  const autoSyncFlag = settings.autoSyncParentLeave === false ? 0 : 1;
  const parentAccessCode = (settings.parentAccessCode ?? '').trim();
  const adminUsername =
    adminCredentials !== undefined
      ? adminCredentials.adminUsername.trim()
      : (existingRow?.adminUsername ?? '');
  const adminPasswordHash =
    adminCredentials !== undefined
      ? adminCredentials.adminPasswordHash
      : (existingRow?.adminPasswordHash ?? '');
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
        activeSchoolId, parentPortalEnabled, autoSyncParentLeave, parentAccessCode,
        adminUsername, adminPasswordHash, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
        parentPortalEnabled = excluded.parentPortalEnabled,
        autoSyncParentLeave = excluded.autoSyncParentLeave,
        parentAccessCode = excluded.parentAccessCode,
        adminUsername = excluded.adminUsername,
        adminPasswordHash = excluded.adminPasswordHash,
        updatedAt = excluded.updatedAt`
    )
    .bind(
      'main',
      cleanSchoolName,
      cleanLevel,
      cleanSchoolAddress,
      cleanSchoolLogo,
      cleanPrincipalName,
      cleanOperatorName,
      cleanAcademicYear,
      cleanSemester,
      JSON.stringify(subjects),
      JSON.stringify(weights),
      JSON.stringify(predicateRules),
      onboardingFlag,
      activeSchoolId,
      parentPortalFlag,
      autoSyncFlag,
      parentAccessCode,
      adminUsername,
      adminPasswordHash,
      now
    )
    .run();

  const [row, sekolahRow] = await Promise.all([
    db.prepare('SELECT * FROM settings WHERE id = ?').bind('main').first<SettingsDbRow>(),
    activeSchoolId
      ? db.prepare('SELECT * FROM sekolah WHERE id = ?').bind(activeSchoolId).first<SekolahDbRow>()
      : Promise.resolve(null),
  ]);

  return mapSettingsRow(row, env, sekolahRow);
}

async function readOrInitSchoolAndSettingsRows(db: D1Database): Promise<{
  settingsRow: SettingsDbRow | null;
  sekolahRow: SekolahDbRow | null;
}> {
  let settingsRow = await db
    .prepare('SELECT * FROM settings WHERE id = ?')
    .bind('main')
    .first<SettingsDbRow>();

  if (!settingsRow) {
    await upsertSettingsRow(db, DEFAULT_D1_SETTINGS);
    settingsRow = await db
      .prepare('SELECT * FROM settings WHERE id = ?')
      .bind('main')
      .first<SettingsDbRow>();
  }

  let sekolahRow: SekolahDbRow | null = null;
  if (settingsRow?.activeSchoolId) {
    sekolahRow = await db
      .prepare('SELECT * FROM sekolah WHERE id = ?')
      .bind(settingsRow.activeSchoolId)
      .first<SekolahDbRow>();
  }
  if (!sekolahRow && settingsRow?.onboardingCompleted) {
    sekolahRow = await db
      .prepare('SELECT * FROM sekolah WHERE isActive = 1 ORDER BY id DESC LIMIT 1')
      .first<SekolahDbRow>();
  }

  return { settingsRow, sekolahRow };
}

async function readOrInitSettings(db: D1Database, env?: CloudflareEnv): Promise<AppSettings> {
  const { settingsRow, sekolahRow } = await readOrInitSchoolAndSettingsRows(db);
  return mapSettingsRow(settingsRow, env, sekolahRow);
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
  const [settings, classesRes, studentsRes, attendanceRes, gradesRes, parentLeavesRes] =
    await Promise.all([
      readOrInitSettings(db, env),
      db.prepare('SELECT * FROM classes ORDER BY id ASC').all<SchoolClass>(),
      db.prepare('SELECT * FROM students ORDER BY id ASC').all<Student>(),
      db.prepare('SELECT * FROM attendance ORDER BY id ASC').all<AttendanceRecord>(),
      db.prepare('SELECT * FROM grades ORDER BY id ASC').all<GradeRecord>(),
      db.prepare('SELECT * FROM parent_leaves ORDER BY id DESC').all<ParentLeaveRequest>(),
    ]);

  return {
    ok: true,
    settings,
    classes: classesRes.results ?? [],
    students: studentsRes.results ?? [],
    attendance: attendanceRes.results ?? [],
    grades: gradesRes.results ?? [],
    parentLeaves: parentLeavesRes.results ?? [],
  };
}

export async function handleGetSettings(env: CloudflareEnv) {
  const { db } = await getReadyD1(env);
  const settings = await readOrInitSettings(db, env);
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

  const savedSettings = await upsertSettingsRow(db, payloadSettings, env);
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
    db.prepare('DELETE FROM parent_leaves WHERE studentId = ?').bind(id),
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
      source?: string;
      parentLeaveId?: number;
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
    const source = rec.source === 'wali-murid' ? 'wali-murid' : 'guru';
    const parentLeaveId =
      Number.isInteger(rec.parentLeaveId) && Number(rec.parentLeaveId) > 0
        ? Number(rec.parentLeaveId)
        : null;
    return db
      .prepare(
        `INSERT INTO attendance (date, classId, studentId, status, notes, source, parentLeaveId, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        date,
        classId,
        studentId,
        status,
        (rec.notes ?? '').trim(),
        source,
        parentLeaveId,
        rec.updatedAt || now
      );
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
    db.prepare('DELETE FROM parent_leaves'),
    db.prepare('DELETE FROM students'),
    db.prepare('DELETE FROM classes'),
  ]);

  if (payload.settings) {
    await upsertSettingsRow(
      db,
      {
        ...DEFAULT_D1_SETTINGS,
        ...payload.settings,
        id: 'main',
        schoolLevel: payload.settings.schoolLevel ?? 'SMA',
        onboardingCompleted: true,
      },
      env
    );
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

  const leaveRows = Array.isArray(payload.parentLeaves) ? payload.parentLeaves : [];
  const leaveStmts: D1PreparedStatement[] = leaveRows.map((l) => {
    const leaveStatus: ParentLeaveStatus = VALID_PARENT_LEAVE_STATUSES.includes(l.status)
      ? l.status
      : 'Izin';
    const approval: ParentLeaveApprovalStatus =
      l.approvalStatus === 'pending' ||
      l.approvalStatus === 'approved' ||
      l.approvalStatus === 'rejected'
        ? l.approvalStatus
        : 'auto';
    return db
      .prepare(
        `INSERT INTO parent_leaves (
          studentId, classId, status, startDate, endDate, reason,
          parentName, parentPhone, approvalStatus, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        Number(l.studentId),
        Number(l.classId),
        leaveStatus,
        String(l.startDate ?? ''),
        String(l.endDate ?? ''),
        String(l.reason ?? '').trim(),
        String(l.parentName ?? '').trim(),
        String(l.parentPhone ?? '').trim(),
        approval,
        l.createdAt || now,
        l.updatedAt || now
      );
  });
  await runInBatches(db, leaveStmts);

  return { ok: true };
}

export async function handleWipeAll(env: CloudflareEnv, includeSettings: boolean) {
  const { db } = await getReadyD1(env);

  await db.batch([
    db.prepare('DELETE FROM grades'),
    db.prepare('DELETE FROM attendance'),
    db.prepare('DELETE FROM parent_leaves'),
    db.prepare('DELETE FROM students'),
    db.prepare('DELETE FROM classes'),
  ]);

  if (includeSettings) {
    const freshSettings = await upsertSettingsRow(db, DEFAULT_D1_SETTINGS, env, {
      adminUsername: '',
      adminPasswordHash: '',
    });
    return { ok: true, settings: freshSettings };
  }
  return { ok: true };
}

function expandD1LeaveDates(startDate: string, endDate: string): string[] {
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return [];
  }
  const dates: string[] = [];
  const cursor = new Date(start);
  let guard = 0;
  while (cursor <= end && guard < 60) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, '0');
    const d = String(cursor.getDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${d}`);
    cursor.setDate(cursor.getDate() + 1);
    guard++;
  }
  return dates;
}

function formatD1ParentNote(parentName: string, reason: string): string {
  const cleanParent = parentName.trim();
  const cleanReason = reason.trim();
  return cleanParent ? `[Wali Murid: ${cleanParent}] ${cleanReason}` : `[Wali Murid] ${cleanReason}`;
}

function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('62') && digits.length > 6) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

function matchStudentBirthDate(storedDate: string, input: string): boolean {
  const cleanStored = storedDate.trim();
  const cleanInput = input.trim();
  if (!cleanStored || !cleanInput) return false;
  if (cleanStored === cleanInput) return true;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleanStored);
  if (!isoMatch) return false;
  const [, yyyy, mm, dd] = isoMatch;
  const variants = [
    `${yyyy}-${mm}-${dd}`,
    `${dd}-${mm}-${yyyy}`,
    `${dd}/${mm}/${yyyy}`,
    `${yyyy}/${mm}/${dd}`,
    `${dd}${mm}${yyyy}`,
    `${yyyy}${mm}${dd}`,
  ];
  return variants.includes(cleanInput);
}

function verifyStudentParentCredential(
  student: Student,
  credential: string,
  parentAccessCode?: string
): boolean {
  const cleanCred = credential.trim();
  if (!cleanCred) return false;

  const cleanCode = (parentAccessCode ?? '').trim();
  if (cleanCode && cleanCred === cleanCode) {
    return true;
  }

  if (student.birthDate && matchStudentBirthDate(student.birthDate, cleanCred)) {
    return true;
  }

  const storedPhone = normalizePhoneDigits(student.parentPhone ?? '');
  const inputPhone = normalizePhoneDigits(cleanCred);
  if (storedPhone.length >= 6 && inputPhone === storedPhone) {
    return true;
  }

  const cleanNisn = (student.nisn ?? '').trim();
  if (cleanNisn && cleanCred === cleanNisn) {
    return true;
  }

  const hasStudentVerifier =
    Boolean(student.birthDate?.trim()) || Boolean(storedPhone) || Boolean(cleanNisn);
  if (!cleanCode && !hasStudentVerifier) {
    return student.fullName.trim().toLowerCase() === cleanCred.toLowerCase();
  }

  return false;
}

interface AuthTokenPayload {
  role: 'admin' | 'parent';
  sub: string;
  studentId?: number;
  exp: number;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();
let ephemeralSecretBytes: Uint8Array | null = null;

function getSessionSecretBytes(env: CloudflareEnv): Uint8Array {
  const configured = (env.ADMIN_SESSION_SECRET ?? '').trim();
  if (configured) {
    return textEncoder.encode(configured);
  }
  if (!ephemeralSecretBytes) {
    ephemeralSecretBytes = globalThis.crypto.getRandomValues(new Uint8Array(32));
  }
  return ephemeralSecretBytes;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) {
    return new Uint8Array(0);
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function constantTimeEqualStrings(a: string, b: string): Promise<boolean> {
  const [da, db] = await Promise.all([
    globalThis.crypto.subtle.digest('SHA-256', textEncoder.encode(a)),
    globalThis.crypto.subtle.digest('SHA-256', textEncoder.encode(b)),
  ]);
  return constantTimeEqualBytes(new Uint8Array(da), new Uint8Array(db));
}

async function hashAdminPassword(password: string): Promise<string> {
  const iterations = 120000;
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return `pbkdf2$${iterations}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`;
}

async function verifyAdminPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]);
  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);
  if (!Number.isInteger(iterations) || iterations < 10000 || salt.length < 8 || expected.length !== 32) {
    return false;
  }

  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return constantTimeEqualBytes(new Uint8Array(bits), expected);
}

async function signAuthToken(env: CloudflareEnv, payload: AuthTokenPayload): Promise<string> {
  const payloadB64 = toBase64Url(textEncoder.encode(JSON.stringify(payload)));
  const secretKey = await globalThis.crypto.subtle.importKey(
    'raw',
    getSessionSecretBytes(env) as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await globalThis.crypto.subtle.sign(
    'HMAC',
    secretKey,
    textEncoder.encode(payloadB64)
  );
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifyAuthToken(
  env: CloudflareEnv,
  token: string
): Promise<AuthTokenPayload | null> {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;

  try {
    const secretKey = await globalThis.crypto.subtle.importKey(
      'raw',
      getSessionSecretBytes(env) as BufferSource,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const sigBytes = fromBase64Url(sigB64);
    const ok = await globalThis.crypto.subtle.verify(
      'HMAC',
      secretKey,
      sigBytes as BufferSource,
      textEncoder.encode(payloadB64)
    );
    if (!ok) return null;

    const payload = JSON.parse(textDecoder.decode(fromBase64Url(payloadB64))) as AuthTokenPayload;
    if (!payload || typeof payload.exp !== 'number' || payload.exp <= Date.now()) {
      return null;
    }
    if (payload.role !== 'admin' && payload.role !== 'parent') return null;
    return payload;
  } catch {
    return null;
  }
}

export function extractBearerToken(authHeader: string | undefined | null): string {
  if (!authHeader) return '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return match ? match[1].trim() : '';
}

export async function requireAdminAuth(
  env: CloudflareEnv,
  authHeader: string | undefined | null
): Promise<AuthTokenPayload> {
  const token = extractBearerToken(authHeader);
  if (!token) {
    throw new ApiHttpError('Silakan login sebagai Admin / Guru terlebih dahulu.', 401);
  }
  const payload = await verifyAuthToken(env, token);
  if (!payload || payload.role !== 'admin') {
    throw new ApiHttpError('Sesi login Admin / Guru tidak valid atau telah berakhir.', 401);
  }
  return payload;
}

export async function requireAdminOrParentAuth(
  env: CloudflareEnv,
  authHeader: string | undefined | null,
  targetStudentId?: number
): Promise<AuthTokenPayload> {
  const token = extractBearerToken(authHeader);
  if (!token) {
    throw new ApiHttpError('Silakan login terlebih dahulu.', 401);
  }
  const payload = await verifyAuthToken(env, token);
  if (!payload) {
    throw new ApiHttpError('Sesi login tidak valid atau telah berakhir.', 401);
  }
  if (payload.role === 'parent') {
    if (
      targetStudentId !== undefined &&
      Number(payload.studentId) !== Number(targetStudentId)
    ) {
      throw new ApiHttpError('Akses ditolak: hanya diperbolehkan untuk siswa sendiri.', 403);
    }
  }
  return payload;
}

export async function handleGetPublicSchool(env: CloudflareEnv) {
  const { db } = await getReadyD1(env);
  const { settingsRow, sekolahRow } = await readOrInitSchoolAndSettingsRows(db);
  const mapped = mapSettingsRow(settingsRow, env, sekolahRow);
  const info: PublicSchoolInfo = {
    schoolName: mapped.schoolName,
    schoolLevel: mapped.schoolLevel,
    schoolAddress: mapped.schoolAddress,
    schoolLogo: mapped.schoolLogo,
    activeAcademicYear: mapped.activeAcademicYear,
    activeSemester: mapped.activeSemester,
    onboardingCompleted: Boolean(mapped.onboardingCompleted),
    parentPortalEnabled: mapped.parentPortalEnabled !== false,
    autoSyncParentLeave: mapped.autoSyncParentLeave !== false,
    hasParentAccessCode: Boolean((mapped.parentAccessCode ?? '').trim()),
    adminConfigured: Boolean(mapped.adminConfigured),
    adminUsername: mapped.adminUsername ?? '',
  };
  return { ok: true, publicInfo: info };
}

export async function handleOnboardingSetup(
  env: CloudflareEnv,
  body: {
    schoolName?: string;
    schoolLevel?: SchoolLevel;
    schoolAddress?: string;
    subjects?: string[];
  }
) {
  const { db } = await getReadyD1(env);
  const { settingsRow, sekolahRow } = await readOrInitSchoolAndSettingsRows(db);
  const current = mapSettingsRow(settingsRow, env, sekolahRow);
  if (current.onboardingCompleted) {
    throw new ApiHttpError(
      'Data sekolah sudah terdaftar. Silakan login sebagai Admin / Guru.',
      403
    );
  }

  const schoolName = (body.schoolName ?? '').trim();
  const schoolAddress = (body.schoolAddress ?? '').trim();
  const schoolLevel = body.schoolLevel;
  if (!schoolName) throw new ApiHttpError('Nama sekolah wajib diisi.', 400);
  if (!schoolAddress) throw new ApiHttpError('Alamat sekolah wajib diisi.', 400);
  if (!schoolLevel || !VALID_LEVELS.includes(schoolLevel)) {
    throw new ApiHttpError('Jenjang pendidikan tidak valid.', 400);
  }

  const saved = await upsertSettingsRow(
    db,
    {
      ...current,
      schoolName,
      schoolLevel,
      schoolAddress,
      subjects:
        Array.isArray(body.subjects) && body.subjects.length > 0
          ? body.subjects
          : DEFAULT_D1_SUBJECTS,
      onboardingCompleted: true,
    },
    env
  );

  return { ok: true, settings: saved };
}

export async function handleOnboardingRestore(
  env: CloudflareEnv,
  payload: Partial<BackupPayload>
) {
  const { db } = await getReadyD1(env);
  const { settingsRow, sekolahRow } = await readOrInitSchoolAndSettingsRows(db);
  const current = mapSettingsRow(settingsRow, env, sekolahRow);
  if (current.onboardingCompleted) {
    throw new ApiHttpError(
      'Data sekolah sudah terdaftar. Login sebagai Admin / Guru untuk memulihkan backup.',
      403
    );
  }
  return handleRestoreBackup(env, payload);
}

export async function handleClaimAdmin(
  env: CloudflareEnv,
  body: { username?: string; password?: string }
) {
  const { db } = await getReadyD1(env);
  const { settingsRow, sekolahRow } = await readOrInitSchoolAndSettingsRows(db);
  const current = mapSettingsRow(settingsRow, env, sekolahRow);
  if (!current.onboardingCompleted) {
    throw new ApiHttpError('Daftarkan data sekolah terlebih dahulu.', 400);
  }

  const envPasscode = (env.ADMIN_PASSCODE ?? '').trim();
  if (envPasscode) {
    throw new ApiHttpError(
      'Akses admin dikelola oleh secret server ADMIN_PASSCODE. Silakan langsung login.',
      403
    );
  }
  if ((settingsRow?.adminPasswordHash ?? '').trim()) {
    throw new ApiHttpError(
      'Akun login Admin / Guru sudah dibuat sebelumnya. Silakan login menggunakan username dan password.',
      409
    );
  }

  const username = (body?.username ?? '').trim() || 'admin';
  const password = body?.password ?? '';
  if (username.length < 3) {
    throw new ApiHttpError('Username minimal 3 karakter.', 400);
  }
  if (password.length < 6) {
    throw new ApiHttpError('Password minimal 6 karakter.', 400);
  }

  const passwordHash = await hashAdminPassword(password);
  const now = new Date().toISOString();
  const updateRes = await db
    .prepare(
      `UPDATE settings
       SET adminUsername = ?, adminPasswordHash = ?, updatedAt = ?
       WHERE id = 'main' AND (adminPasswordHash IS NULL OR adminPasswordHash = '')`
    )
    .bind(username, passwordHash, now)
    .run();

  if ((updateRes.meta.changes ?? 0) === 0) {
    throw new ApiHttpError('Akun login Admin / Guru sudah diklaim.', 409);
  }

  const session: AdminAuthSession = {
    username,
    role: 'admin',
    loggedInAt: now,
  };
  const token = await signAuthToken(env, {
    role: 'admin',
    sub: username,
    exp: Date.now() + 12 * 60 * 60 * 1000,
  });

  return { ok: true, token, session };
}

export async function handleAdminLogin(
  env: CloudflareEnv,
  body: { username?: string; password?: string }
) {
  const { db } = await getReadyD1(env);
  const { settingsRow, sekolahRow } = await readOrInitSchoolAndSettingsRows(db);
  const current = mapSettingsRow(settingsRow, env, sekolahRow);
  if (!current.onboardingCompleted) {
    throw new ApiHttpError('Data sekolah belum terdaftar.', 400);
  }

  const username = (body?.username ?? '').trim();
  const password = body?.password ?? '';
  if (!password) {
    throw new ApiHttpError('Password wajib diisi.', 400);
  }

  const envPasscode = (env.ADMIN_PASSCODE ?? '').trim();
  let authenticatedUsername = username || settingsRow?.adminUsername || 'admin';

  if (envPasscode) {
    const ok = await constantTimeEqualStrings(password, envPasscode);
    if (!ok) {
      throw new ApiHttpError('Username atau password Admin / Guru tidak sesuai.', 401);
    }
    if (
      settingsRow?.adminUsername &&
      username &&
      settingsRow.adminUsername.toLowerCase() !== username.toLowerCase()
    ) {
      throw new ApiHttpError('Username atau password Admin / Guru tidak sesuai.', 401);
    }
  } else {
    const storedHash = (settingsRow?.adminPasswordHash ?? '').trim();
    if (!storedHash) {
      throw new ApiHttpError(
        'Akun Admin / Guru belum dibuat. Silakan buat akun terlebih dahulu.',
        403
      );
    }
    const storedUser = (settingsRow?.adminUsername ?? '').trim() || 'admin';
    if (!username || username.toLowerCase() !== storedUser.toLowerCase()) {
      throw new ApiHttpError('Username atau password Admin / Guru tidak sesuai.', 401);
    }
    const valid = await verifyAdminPassword(password, storedHash);
    if (!valid) {
      throw new ApiHttpError('Username atau password Admin / Guru tidak sesuai.', 401);
    }
    authenticatedUsername = storedUser;
  }

  const now = new Date().toISOString();
  const session: AdminAuthSession = {
    username: authenticatedUsername,
    role: 'admin',
    loggedInAt: now,
  };
  const token = await signAuthToken(env, {
    role: 'admin',
    sub: authenticatedUsername,
    exp: Date.now() + 12 * 60 * 60 * 1000,
  });

  return { ok: true, token, session };
}

export async function handleChangeAdminCredentials(
  env: CloudflareEnv,
  authHeader: string | undefined | null,
  body: { currentPassword?: string; newUsername?: string; newPassword?: string }
) {
  await requireAdminAuth(env, authHeader);
  const { db } = await getReadyD1(env);
  const { settingsRow: row } = await readOrInitSchoolAndSettingsRows(db);
  if (!row) {
    throw new ApiHttpError('Pengaturan sekolah tidak ditemukan.', 404);
  }

  const envPasscode = (env.ADMIN_PASSCODE ?? '').trim();
  if (envPasscode) {
    throw new ApiHttpError(
      'Password admin saat ini dikelola melalui secret ADMIN_PASSCODE pada server.',
      400
    );
  }

  const currentPassword = body?.currentPassword ?? '';
  const newUsername = (body?.newUsername ?? '').trim() || row.adminUsername || 'admin';
  const newPassword = body?.newPassword ?? '';

  if (!currentPassword) {
    throw new ApiHttpError('Password saat ini wajib diisi.', 400);
  }
  if (newUsername.length < 3) {
    throw new ApiHttpError('Username baru minimal 3 karakter.', 400);
  }
  if (newPassword.length < 6) {
    throw new ApiHttpError('Password baru minimal 6 karakter.', 400);
  }

  const storedHash = (row.adminPasswordHash ?? '').trim();
  if (!storedHash || !(await verifyAdminPassword(currentPassword, storedHash))) {
    throw new ApiHttpError('Password saat ini tidak sesuai.', 401);
  }

  const nextHash = await hashAdminPassword(newPassword);
  const now = new Date().toISOString();
  await db
    .prepare('UPDATE settings SET adminUsername = ?, adminPasswordHash = ?, updatedAt = ? WHERE id = ?')
    .bind(newUsername, nextHash, now, 'main')
    .run();

  const session: AdminAuthSession = {
    username: newUsername,
    role: 'admin',
    loggedInAt: now,
  };
  const token = await signAuthToken(env, {
    role: 'admin',
    sub: newUsername,
    exp: Date.now() + 12 * 60 * 60 * 1000,
  });

  return { ok: true, token, session };
}

export async function handleParentLogin(
  env: CloudflareEnv,
  body: { nis?: string; credential?: string }
) {
  const { db } = await getReadyD1(env);
  const settings = await readOrInitSettings(db, env);
  if (settings.parentPortalEnabled === false) {
    throw new ApiHttpError('Fitur Portal Wali Murid sedang dinonaktifkan oleh sekolah.', 403);
  }

  const nis = (body?.nis ?? '').trim();
  const credential = (body?.credential ?? '').trim();
  if (!nis || !credential) {
    throw new ApiHttpError('NIS siswa dan kode verifikasi wajib diisi.', 400);
  }

  const student = await db
    .prepare('SELECT * FROM students WHERE LOWER(nis) = LOWER(?)')
    .bind(nis)
    .first<Student>();

  if (!student || !student.id) {
    throw new ApiHttpError('NIS siswa tidak ditemukan atau kode verifikasi tidak sesuai.', 401);
  }

  const valid = verifyStudentParentCredential(student, credential, settings.parentAccessCode);
  if (!valid) {
    throw new ApiHttpError('NIS siswa tidak ditemukan atau kode verifikasi tidak sesuai.', 401);
  }

  const studentId = Number(student.id);
  const [schoolClass, attRes, leaveRes] = await Promise.all([
    db.prepare('SELECT * FROM classes WHERE id = ?').bind(student.classId).first<SchoolClass>(),
    db
      .prepare('SELECT * FROM attendance WHERE studentId = ? ORDER BY date DESC, id DESC')
      .bind(studentId)
      .all<AttendanceRecord>(),
    db
      .prepare('SELECT * FROM parent_leaves WHERE studentId = ? ORDER BY id DESC')
      .bind(studentId)
      .all<ParentLeaveRequest>(),
  ]);

  const session: ParentAuthSession = {
    studentId,
    nis: student.nis,
    fullName: student.fullName,
    classId: Number(student.classId),
    loggedInAt: new Date().toISOString(),
  };

  const token = await signAuthToken(env, {
    role: 'parent',
    sub: student.nis,
    studentId,
    exp: Date.now() + 12 * 60 * 60 * 1000,
  });

  return {
    ok: true,
    session,
    token,
    student,
    schoolClass: schoolClass ?? null,
    attendance: attRes.results ?? [],
    parentLeaves: leaveRes.results ?? [],
  };
}

export async function handleGetParentPortalMe(
  env: CloudflareEnv,
  authHeader: string | undefined | null
) {
  const token = extractBearerToken(authHeader);
  const payload = token ? await verifyAuthToken(env, token) : null;
  if (!payload || payload.role !== 'parent' || !payload.studentId) {
    throw new ApiHttpError('Sesi Wali Murid tidak valid. Silakan login kembali.', 401);
  }

  const { db } = await getReadyD1(env);
  const student = await db
    .prepare('SELECT * FROM students WHERE id = ?')
    .bind(payload.studentId)
    .first<Student>();
  if (!student || !student.id) {
    throw new ApiHttpError('Data siswa tidak ditemukan.', 404);
  }

  const [schoolClass, attRes, leaveRes] = await Promise.all([
    db.prepare('SELECT * FROM classes WHERE id = ?').bind(student.classId).first<SchoolClass>(),
    db
      .prepare('SELECT * FROM attendance WHERE studentId = ? ORDER BY date DESC, id DESC')
      .bind(payload.studentId)
      .all<AttendanceRecord>(),
    db
      .prepare('SELECT * FROM parent_leaves WHERE studentId = ? ORDER BY id DESC')
      .bind(payload.studentId)
      .all<ParentLeaveRequest>(),
  ]);

  return {
    ok: true,
    student,
    schoolClass: schoolClass ?? null,
    attendance: attRes.results ?? [],
    parentLeaves: leaveRes.results ?? [],
  };
}

export async function handleGetParentLeaves(env: CloudflareEnv) {
  const { db } = await getReadyD1(env);
  const res = await db
    .prepare('SELECT * FROM parent_leaves ORDER BY id DESC')
    .all<ParentLeaveRequest>();
  return { ok: true, parentLeaves: res.results ?? [] };
}

export async function handleCreateParentLeave(
  env: CloudflareEnv,
  body: {
    studentId?: number;
    classId?: number;
    status?: AttendanceStatus;
    startDate?: string;
    endDate?: string;
    reason?: string;
    parentName?: string;
    parentPhone?: string;
  },
  scopedParentStudentId?: number
) {
  const { db } = await getReadyD1(env);
  const settings = await readOrInitSettings(db, env);
  if (settings.parentPortalEnabled === false) {
    throw new ApiHttpError('Fitur Izin Wali Murid sedang dinonaktifkan oleh sekolah.', 403);
  }

  const studentId = scopedParentStudentId ?? Number(body.studentId);
  const status = body.status as AttendanceStatus;
  const startDate = (body.startDate ?? '').trim();
  const endDate = (body.endDate ?? startDate).trim();
  const reason = (body.reason ?? '').trim();
  const parentName = (body.parentName ?? '').trim();
  const parentPhone = (body.parentPhone ?? '').trim();

  if (!Number.isInteger(studentId) || studentId <= 0) {
    throw new ApiHttpError('Siswa tidak valid.', 400);
  }
  if (!VALID_STATUSES.includes(status)) {
    throw new ApiHttpError('Status kehadiran harus Hadir, Izin, Sakit, atau Alpa.', 400);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    throw new ApiHttpError('Format tanggal tidak valid (YYYY-MM-DD).', 400);
  }
  const dates = expandD1LeaveDates(startDate, endDate);
  if (dates.length === 0) {
    throw new ApiHttpError('Rentang tanggal kehadiran tidak valid.', 400);
  }

  const studentRow = await db
    .prepare('SELECT id, classId FROM students WHERE id = ?')
    .bind(studentId)
    .first<{ id: number; classId: number }>();
  if (!studentRow) {
    throw new ApiHttpError('Data siswa tidak ditemukan.', 404);
  }

  const classId = Number(studentRow.classId);
  if (!Number.isInteger(classId) || classId <= 0) {
    throw new ApiHttpError('Kelas tidak valid.', 400);
  }

  const now = new Date().toISOString();

  if (status === 'Hadir') {
    const cleanReason = reason || 'Hadir (dilaporkan wali murid)';
    const noteText = formatD1ParentNote(parentName, cleanReason);
    const stmts = dates.map((date) =>
      db
        .prepare(
          `INSERT INTO attendance (date, classId, studentId, status, notes, source, parentLeaveId, updatedAt)
           VALUES (?, ?, ?, 'Hadir', ?, 'wali-murid', NULL, ?)
           ON CONFLICT(date, classId, studentId) DO UPDATE SET
             status = 'Hadir',
             notes = excluded.notes,
             source = 'wali-murid',
             parentLeaveId = NULL,
             updatedAt = excluded.updatedAt`
        )
        .bind(date, classId, studentId, noteText, now)
    );
    await runInBatches(db, stmts);

    const placeholders = dates.map(() => '?').join(',');
    const synced = await db
      .prepare(
        `SELECT * FROM attendance WHERE classId = ? AND studentId = ? AND date IN (${placeholders}) ORDER BY id ASC`
      )
      .bind(classId, studentId, ...dates)
      .all<AttendanceRecord>();

    return {
      ok: true,
      parentLeave: null,
      autoSynced: true,
      attendanceRecords: synced.results ?? [],
    };
  }

  if (!reason) {
    throw new ApiHttpError('Keterangan ketidakhadiran wajib diisi.', 400);
  }

  const autoSync = settings.autoSyncParentLeave !== false;
  const approvalStatus: ParentLeaveApprovalStatus = autoSync ? 'auto' : 'pending';

  const insertRes = await db
    .prepare(
      `INSERT INTO parent_leaves (
        studentId, classId, status, startDate, endDate, reason,
        parentName, parentPhone, approvalStatus, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      studentId,
      classId,
      status,
      startDate,
      endDate,
      reason,
      parentName,
      parentPhone,
      approvalStatus,
      now,
      now
    )
    .run();

  const leaveId = Number(insertRes.meta.last_row_id || 0);
  const createdLeave = leaveId
    ? await db
        .prepare('SELECT * FROM parent_leaves WHERE id = ?')
        .bind(leaveId)
        .first<ParentLeaveRequest>()
    : await db
        .prepare('SELECT * FROM parent_leaves ORDER BY id DESC LIMIT 1')
        .first<ParentLeaveRequest>();

  const attendanceRecords: AttendanceRecord[] = [];
  if (autoSync && createdLeave?.id) {
    const noteText = formatD1ParentNote(parentName, reason);
    const stmts = dates.map((date) =>
      db
        .prepare(
          `INSERT INTO attendance (date, classId, studentId, status, notes, source, parentLeaveId, updatedAt)
           VALUES (?, ?, ?, ?, ?, 'wali-murid', ?, ?)
           ON CONFLICT(date, classId, studentId) DO UPDATE SET
             status = excluded.status,
             notes = excluded.notes,
             source = 'wali-murid',
             parentLeaveId = excluded.parentLeaveId,
             updatedAt = excluded.updatedAt`
        )
        .bind(date, classId, studentId, status, noteText, createdLeave.id, now)
    );
    await runInBatches(db, stmts);

    const placeholders = dates.map(() => '?').join(',');
    const synced = await db
      .prepare(
        `SELECT * FROM attendance WHERE classId = ? AND studentId = ? AND date IN (${placeholders}) ORDER BY id ASC`
      )
      .bind(classId, studentId, ...dates)
      .all<AttendanceRecord>();
    attendanceRecords.push(...(synced.results ?? []));
  }

  return {
    ok: true,
    parentLeave: createdLeave,
    autoSynced: autoSync,
    attendanceRecords,
  };
}

export async function handleUpdateParentLeaveApproval(
  env: CloudflareEnv,
  rawId: string | number | undefined,
  body: { approvalStatus?: string }
) {
  const id = parsePositiveId(rawId);
  const { db } = await getReadyD1(env);

  const leave = await db
    .prepare('SELECT * FROM parent_leaves WHERE id = ?')
    .bind(id)
    .first<ParentLeaveRequest>();
  if (!leave) {
    throw new ApiHttpError('Data laporan wali murid tidak ditemukan.', 404);
  }

  const approvalStatus = body.approvalStatus === 'approved' ? 'approved' : 'rejected';
  const now = new Date().toISOString();

  await db
    .prepare('UPDATE parent_leaves SET approvalStatus = ?, updatedAt = ? WHERE id = ?')
    .bind(approvalStatus, now, id)
    .run();

  const updatedLeave = await db
    .prepare('SELECT * FROM parent_leaves WHERE id = ?')
    .bind(id)
    .first<ParentLeaveRequest>();

  const attendanceRecords: AttendanceRecord[] = [];
  if (approvalStatus === 'approved') {
    const dates = expandD1LeaveDates(leave.startDate, leave.endDate);
    const noteText = formatD1ParentNote(leave.parentName, leave.reason);
    const stmts = dates.map((date) =>
      db
        .prepare(
          `INSERT INTO attendance (date, classId, studentId, status, notes, source, parentLeaveId, updatedAt)
           VALUES (?, ?, ?, ?, ?, 'wali-murid', ?, ?)
           ON CONFLICT(date, classId, studentId) DO UPDATE SET
             status = excluded.status,
             notes = excluded.notes,
             source = 'wali-murid',
             parentLeaveId = excluded.parentLeaveId,
             updatedAt = excluded.updatedAt`
        )
        .bind(date, leave.classId, leave.studentId, leave.status, noteText, id, now)
    );
    await runInBatches(db, stmts);

    if (dates.length > 0) {
      const placeholders = dates.map(() => '?').join(',');
      const synced = await db
        .prepare(
          `SELECT * FROM attendance WHERE classId = ? AND studentId = ? AND date IN (${placeholders}) ORDER BY id ASC`
        )
        .bind(leave.classId, leave.studentId, ...dates)
        .all<AttendanceRecord>();
      attendanceRecords.push(...(synced.results ?? []));
    }
  }

  return { ok: true, parentLeave: updatedLeave, attendanceRecords };
}

export async function handleDeleteParentLeave(
  env: CloudflareEnv,
  rawId: string | number | undefined
) {
  const id = parsePositiveId(rawId);
  const { db } = await getReadyD1(env);
  await db.prepare('DELETE FROM parent_leaves WHERE id = ?').bind(id).run();
  return { ok: true, id };
}
