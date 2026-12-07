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
  await db.settings.put(updated);
  return updated;
}

export async function clearAllAcademicData(): Promise<void> {
  await db.transaction('rw', [db.classes, db.students, db.attendance, db.grades], async () => {
    await db.grades.clear();
    await db.attendance.clear();
    await db.students.clear();
    await db.classes.clear();
  });
}

export async function resetEverythingIncludingSettings(): Promise<AppSettings> {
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
