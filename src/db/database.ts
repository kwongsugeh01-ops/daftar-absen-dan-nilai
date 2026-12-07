import Dexie, { type Table } from 'dexie';
import type {
  AppSettings,
  AttendanceRecord,
  BackupPayload,
  GradeRecord,
  SchoolClass,
  SchoolLevel,
  Student,
} from '../types/academic';
import { clearPreferences } from '../utils/preferences';
import {
  checkD1Status,
  d1BulkGrades,
  d1BulkStudents,
  d1CreateClass,
  d1CreateGrade,
  d1CreateStudent,
  d1DeleteAttendance,
  d1DeleteClass,
  d1DeleteGrade,
  d1DeleteStudent,
  d1ResetAll,
  d1RestoreBackup,
  d1SaveAttendance,
  d1SaveSettings,
  d1UpdateClass,
  d1UpdateGrade,
  d1UpdateStudent,
  fetchD1Bootstrap,
  isD1Active,
} from './d1Client';

export const DEFAULT_SUBJECTS = [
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

export const SUBJECTS_BY_LEVEL: Record<SchoolLevel, string[]> = {
  PAUD: [
    'Nilai Agama & Budi Pekerti',
    'Fisik Motorik',
    'Kognitif',
    'Bahasa',
    'Sosial Emosional',
    'Seni & Kreativitas',
  ],
  SD: [
    'Pendidikan Agama & Budi Pekerti',
    'Pendidikan Pancasila',
    'Bahasa Indonesia',
    'Matematika',
    'IPAS (Ilmu Pengetahuan Alam & Sosial)',
    'Bahasa Inggris',
    'Seni Budaya',
    'Pendidikan Jasmani (PJOK)',
    'Muatan Lokal',
  ],
  SMP: DEFAULT_SUBJECTS,
  SMA: [
    'Pendidikan Agama & Budi Pekerti',
    'Pendidikan Pancasila (PPKn)',
    'Bahasa Indonesia',
    'Matematika',
    'Bahasa Inggris',
    'Ilmu Pengetahuan Alam (IPA)',
    'Ilmu Pengetahuan Sosial (IPS)',
    'Sejarah Indonesia',
    'Seni Budaya',
    'Pendidikan Jasmani (PJOK)',
    'Informatika',
  ],
};

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'main',
  schoolName: '',
  schoolLevel: undefined,
  schoolAddress: '',
  schoolLogo: '',
  principalName: '',
  operatorName: '',
  activeAcademicYear: '2025/2026',
  activeSemester: 'Ganjil',
  subjects: DEFAULT_SUBJECTS,
  weights: {
    tugas: 20,
    harian: 20,
    praktik: 20,
    uts: 20,
    uas: 20,
  },
  predicateRules: [
    { grade: 'A', minScore: 90, label: 'Sangat Baik' },
    { grade: 'B', minScore: 80, label: 'Baik' },
    { grade: 'C', minScore: 70, label: 'Cukup' },
    { grade: 'D', minScore: 0, label: 'Perlu Bimbingan' },
  ],
  onboardingCompleted: false,
};

class SIASDatabase extends Dexie {
  classes!: Table<SchoolClass, number>;
  students!: Table<Student, number>;
  attendance!: Table<AttendanceRecord, number>;
  grades!: Table<GradeRecord, number>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('SIAS_Academic_DB');
    this.version(1).stores({
      classes: '++id, name, academicYear, &[name+academicYear]',
      students: '++id, &nis, nisn, fullName, classId, academicYear',
      attendance: '++id, date, classId, studentId, status, &[date+classId+studentId]',
      grades: '++id, studentId, classId, subject, semester, academicYear, &[studentId+subject+semester+academicYear]',
      settings: 'id',
    });
  }
}

export const db = new SIASDatabase();

async function syncBootstrapToIndexedDB(payload: {
  settings: AppSettings;
  classes: SchoolClass[];
  students: Student[];
  attendance: AttendanceRecord[];
  grades: GradeRecord[];
}): Promise<AppSettings> {
  const normalizedSettings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...payload.settings,
    id: 'main',
  };

  await db.transaction(
    'rw',
    [db.classes, db.students, db.attendance, db.grades, db.settings],
    async () => {
      await db.grades.clear();
      await db.attendance.clear();
      await db.students.clear();
      await db.classes.clear();
      await db.settings.put(normalizedSettings);

      if (payload.classes?.length) {
        await db.classes.bulkPut(payload.classes);
      }
      if (payload.students?.length) {
        await db.students.bulkPut(payload.students);
      }
      if (payload.attendance?.length) {
        await db.attendance.bulkPut(payload.attendance);
      }
      if (payload.grades?.length) {
        await db.grades.bulkPut(payload.grades);
      }
    }
  );

  return normalizedSettings;
}

export async function ensureAppSettings(): Promise<AppSettings> {
  if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
    navigator.storage.persist().catch(() => {
      // Ignore if browser rejects persistent storage prompt
    });
  }
  const existing = await db.settings.get('main');
  if (existing) {
    if (existing.onboardingCompleted === undefined) {
      const [classesCount, studentsCount] = await Promise.all([
        db.classes.count(),
        db.students.count(),
      ]);
      const isLegacyDefaultName =
        !existing.schoolName || existing.schoolName === 'SMA Negeri Harapan Bangsa';
      const hasCustomSchool = classesCount > 0 || studentsCount > 0 || !isLegacyDefaultName;
      const upgraded: AppSettings = {
        ...DEFAULT_SETTINGS,
        ...existing,
        schoolName: hasCustomSchool ? existing.schoolName : '',
        schoolAddress: hasCustomSchool ? existing.schoolAddress : '',
        schoolLevel: hasCustomSchool ? existing.schoolLevel ?? 'SMA' : undefined,
        onboardingCompleted: hasCustomSchool,
      };
      await db.settings.put(upgraded);
      return upgraded;
    }
    return {
      ...DEFAULT_SETTINGS,
      ...existing,
    };
  }
  await db.settings.put(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

export async function initDatabaseAndSync(): Promise<AppSettings> {
  if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
    navigator.storage.persist().catch(() => {
      // Ignore if browser rejects persistent storage prompt
    });
  }

  const d1Available = await checkD1Status();
  if (d1Available) {
    try {
      const bootstrap = await fetchD1Bootstrap();
      return await syncBootstrapToIndexedDB(bootstrap);
    } catch {
      // Fall back to local IndexedDB cache if bootstrap request fails
    }
  }

  return ensureAppSettings();
}

export async function completeOnboardingSetup(input: {
  schoolName: string;
  schoolLevel: SchoolLevel;
  schoolAddress: string;
}): Promise<AppSettings> {
  const current = (await db.settings.get('main')) ?? DEFAULT_SETTINGS;
  const updated: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...current,
    id: 'main',
    schoolName: input.schoolName.trim(),
    schoolLevel: input.schoolLevel,
    schoolAddress: input.schoolAddress.trim(),
    subjects: SUBJECTS_BY_LEVEL[input.schoolLevel] ?? DEFAULT_SUBJECTS,
    onboardingCompleted: true,
  };

  if (isD1Active()) {
    const saved = await d1SaveSettings(updated);
    await db.settings.put(saved);
    return saved;
  }

  await db.settings.put(updated);
  return updated;
}

export async function saveSettingsAndRecalculate(
  cleaned: AppSettings,
  recalculatedGrades: GradeRecord[]
): Promise<AppSettings> {
  let finalSettings = cleaned;
  if (isD1Active()) {
    finalSettings = await d1SaveSettings(cleaned, recalculatedGrades);
  }

  await db.transaction('rw', [db.settings, db.grades], async () => {
    await db.settings.put(finalSettings);
    if (recalculatedGrades.length > 0) {
      await db.grades.bulkPut(recalculatedGrades);
    }
  });

  return finalSettings;
}

export async function saveClassRecord(input: {
  id?: number;
  name: string;
  homeroomTeacher: string;
  academicYear: string;
  createdAt?: string;
}): Promise<void> {
  if (input.id) {
    if (isD1Active()) {
      const updated = await d1UpdateClass(input.id, {
        name: input.name,
        homeroomTeacher: input.homeroomTeacher,
        academicYear: input.academicYear,
      });
      await db.classes.put(updated);
      return;
    }
    await db.classes.update(input.id, {
      name: input.name,
      homeroomTeacher: input.homeroomTeacher,
      academicYear: input.academicYear,
    });
    return;
  }

  const newRow: Omit<SchoolClass, 'id'> = {
    name: input.name,
    homeroomTeacher: input.homeroomTeacher,
    academicYear: input.academicYear,
    createdAt: input.createdAt || new Date().toISOString(),
  };

  if (isD1Active()) {
    const created = await d1CreateClass(newRow);
    await db.classes.put(created);
    return;
  }

  await db.classes.add(newRow);
}

export async function deleteClassRecord(id: number): Promise<void> {
  if (isD1Active()) {
    await d1DeleteClass(id);
  }
  await db.classes.delete(id);
}

export async function saveStudentRecord(
  input: Omit<Student, 'id' | 'createdAt'> & { id?: number; createdAt?: string },
  prevClassId?: number
): Promise<void> {
  if (input.id) {
    if (isD1Active()) {
      const updated = await d1UpdateStudent(input.id, input);
      await db.transaction('rw', [db.students, db.attendance, db.grades], async () => {
        await db.students.put(updated);
        if (prevClassId !== undefined && prevClassId !== input.classId) {
          await db.attendance.where('studentId').equals(input.id!).modify({ classId: input.classId });
          await db.grades.where('studentId').equals(input.id!).modify({ classId: input.classId });
        }
      });
      return;
    }

    await db.transaction('rw', [db.students, db.attendance, db.grades], async () => {
      await db.students.update(input.id!, input);
      if (prevClassId !== undefined && prevClassId !== input.classId) {
        await db.attendance.where('studentId').equals(input.id!).modify({ classId: input.classId });
        await db.grades.where('studentId').equals(input.id!).modify({ classId: input.classId });
      }
    });
    return;
  }

  const newStudent: Omit<Student, 'id'> = {
    nis: input.nis,
    nisn: input.nisn,
    fullName: input.fullName,
    gender: input.gender,
    birthPlace: input.birthPlace,
    birthDate: input.birthDate,
    address: input.address,
    parentName: input.parentName,
    parentPhone: input.parentPhone,
    classId: input.classId,
    academicYear: input.academicYear,
    createdAt: input.createdAt || new Date().toISOString(),
  };

  if (isD1Active()) {
    const created = await d1CreateStudent(newStudent);
    await db.students.put(created);
    return;
  }

  await db.students.add(newStudent);
}

export async function bulkAddStudentsRecord(
  rows: Array<Omit<Student, 'id'>>
): Promise<void> {
  if (isD1Active()) {
    const inserted = await d1BulkStudents(rows);
    if (inserted.length > 0) {
      await db.students.bulkPut(inserted);
    }
    return;
  }

  await db.students.bulkAdd(rows);
}

export async function deleteStudentRecord(id: number): Promise<void> {
  if (isD1Active()) {
    await d1DeleteStudent(id);
  }
  await db.transaction('rw', [db.students, db.attendance, db.grades], async () => {
    await db.attendance.where('studentId').equals(id).delete();
    await db.grades.where('studentId').equals(id).delete();
    await db.students.delete(id);
  });
}

export async function saveAttendanceBatch(
  date: string,
  classId: number,
  records: AttendanceRecord[]
): Promise<void> {
  let finalRecords = records;
  if (isD1Active()) {
    finalRecords = await d1SaveAttendance(date, classId, records);
  }

  await db.transaction('rw', db.attendance, async () => {
    await db.attendance
      .where('date')
      .equals(date)
      .and((rec) => rec.classId === classId)
      .delete();
    if (finalRecords.length > 0) {
      await db.attendance.bulkPut(finalRecords);
    }
  });
}

export async function resetAttendanceBatch(date: string, classId: number): Promise<void> {
  if (isD1Active()) {
    await d1DeleteAttendance(date, classId);
  }
  await db.attendance
    .where('date')
    .equals(date)
    .and((rec) => rec.classId === classId)
    .delete();
}

export async function saveGradeRecord(input: GradeRecord): Promise<void> {
  if (input.id) {
    if (isD1Active()) {
      const updated = await d1UpdateGrade(input.id, input);
      await db.grades.put(updated);
      return;
    }
    await db.grades.update(input.id, input);
    return;
  }

  if (isD1Active()) {
    const created = await d1CreateGrade(input);
    await db.grades.put(created);
    return;
  }

  await db.grades.add(input);
}

export async function saveGradesBulkRecord(rows: GradeRecord[]): Promise<void> {
  if (isD1Active()) {
    const savedRows = await d1BulkGrades(rows);
    if (savedRows.length > 0) {
      await db.grades.bulkPut(savedRows);
    }
    return;
  }

  await db.grades.bulkPut(rows);
}

export async function deleteGradeRecord(id: number): Promise<void> {
  if (isD1Active()) {
    await d1DeleteGrade(id);
  }
  await db.grades.delete(id);
}

export async function clearAllAcademicData(): Promise<void> {
  if (isD1Active()) {
    await d1ResetAll(false);
  }
  await db.transaction('rw', [db.classes, db.students, db.attendance, db.grades], async () => {
    await db.grades.clear();
    await db.attendance.clear();
    await db.students.clear();
    await db.classes.clear();
  });
}

export async function resetEverythingIncludingSettings(): Promise<AppSettings> {
  if (isD1Active()) {
    await d1ResetAll(true);
  }
  await db.transaction(
    'rw',
    [db.classes, db.students, db.attendance, db.grades, db.settings],
    async () => {
      await db.grades.clear();
      await db.attendance.clear();
      await db.students.clear();
      await db.classes.clear();
      await db.settings.put(DEFAULT_SETTINGS);
    }
  );
  clearPreferences();
  return DEFAULT_SETTINGS;
}

export async function restoreFullBackup(payload: BackupPayload): Promise<void> {
  if (isD1Active()) {
    await d1RestoreBackup(payload);
    const bootstrap = await fetchD1Bootstrap();
    await syncBootstrapToIndexedDB(bootstrap);
    return;
  }

  await db.transaction(
    'rw',
    [db.classes, db.students, db.attendance, db.grades, db.settings],
    async () => {
      await db.grades.clear();
      await db.attendance.clear();
      await db.students.clear();
      await db.classes.clear();

      if (payload.settings) {
        await db.settings.put({
          ...DEFAULT_SETTINGS,
          ...payload.settings,
          id: 'main',
          schoolLevel: payload.settings.schoolLevel ?? 'SMA',
          onboardingCompleted: true,
        });
      }
      if (payload.classes?.length) {
        await db.classes.bulkPut(payload.classes);
      }
      if (payload.students?.length) {
        await db.students.bulkPut(payload.students);
      }
      if (payload.attendance?.length) {
        await db.attendance.bulkPut(payload.attendance);
      }
      if (payload.grades?.length) {
        await db.grades.bulkPut(payload.grades);
      }
    }
  );
}
