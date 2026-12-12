import Dexie, { type Table } from 'dexie';
import type {
  AdminAuthSession,
  AppSettings,
  AttendanceRecord,
  AttendanceStatus,
  BackupPayload,
  GradeRecord,
  ParentAuthSession,
  ParentLeaveApprovalStatus,
  ParentLeaveRequest,
  ParentLeaveStatus,
  PublicSchoolInfo,
  SchoolClass,
  SchoolLevel,
  Student,
} from '../types/academic';
import { clearPreferences } from '../utils/preferences';
import {
  checkD1Status,
  d1BulkGrades,
  d1BulkStudents,
  d1ChangeAdminCredentials,
  d1ClaimAdmin,
  d1CompleteOnboarding,
  d1CreateClass,
  d1CreateGrade,
  d1CreateStudent,
  d1DeleteAttendance,
  d1DeleteClass,
  d1DeleteGrade,
  d1DeleteParentLeave,
  d1DeleteStudent,
  d1FetchParentPortalMe,
  d1LoginAdmin,
  d1LoginParent,
  d1ResetAll,
  d1RestoreBackup,
  d1RestoreOnboardingBackup,
  d1SaveAttendance,
  d1SaveSettings,
  d1SubmitParentLeave,
  d1UpdateClass,
  d1UpdateGrade,
  d1UpdateParentLeaveApproval,
  d1UpdateStudent,
  fetchD1Bootstrap,
  fetchPublicSchoolInfo,
  getAdminBearerToken,
  isD1Active,
  setAdminBearerToken,
  setParentBearerToken,
  type ParentPortalPayload,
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
  parentPortalEnabled: true,
  autoSyncParentLeave: true,
  parentAccessCode: '',
  adminUsername: '',
  adminConfigured: false,
};

class SIASDatabase extends Dexie {
  classes!: Table<SchoolClass, number>;
  students!: Table<Student, number>;
  attendance!: Table<AttendanceRecord, number>;
  grades!: Table<GradeRecord, number>;
  settings!: Table<AppSettings, string>;
  parentLeaves!: Table<ParentLeaveRequest, number>;

  constructor() {
    super('SIAS_Academic_DB');
    this.version(1).stores({
      classes: '++id, name, academicYear, &[name+academicYear]',
      students: '++id, &nis, nisn, fullName, classId, academicYear',
      attendance: '++id, date, classId, studentId, status, &[date+classId+studentId]',
      grades: '++id, studentId, classId, subject, semester, academicYear, &[studentId+subject+semester+academicYear]',
      settings: 'id',
    });
    this.version(2).stores({
      classes: '++id, name, academicYear, &[name+academicYear]',
      students: '++id, &nis, nisn, fullName, classId, academicYear',
      attendance: '++id, date, classId, studentId, status, &[date+classId+studentId]',
      grades: '++id, studentId, classId, subject, semester, academicYear, &[studentId+subject+semester+academicYear]',
      settings: 'id',
      parentLeaves: '++id, studentId, classId, startDate, endDate, status, approvalStatus, createdAt',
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
  parentLeaves?: ParentLeaveRequest[];
}): Promise<AppSettings> {
  const normalizedSettings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...payload.settings,
    id: 'main',
    parentPortalEnabled: payload.settings?.parentPortalEnabled ?? true,
    autoSyncParentLeave: payload.settings?.autoSyncParentLeave ?? true,
    parentAccessCode: payload.settings?.parentAccessCode ?? '',
  };

  await db.transaction(
    'rw',
    [db.classes, db.students, db.attendance, db.grades, db.settings, db.parentLeaves],
    async () => {
      await db.grades.clear();
      await db.attendance.clear();
      await db.parentLeaves.clear();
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
      if (payload.parentLeaves?.length) {
        await db.parentLeaves.bulkPut(payload.parentLeaves);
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
        parentPortalEnabled: existing.parentPortalEnabled ?? true,
        autoSyncParentLeave: existing.autoSyncParentLeave ?? true,
        parentAccessCode: existing.parentAccessCode ?? '',
      };
      await db.settings.put(upgraded);
      return upgraded;
    }
    return {
      ...DEFAULT_SETTINGS,
      ...existing,
      parentPortalEnabled: existing.parentPortalEnabled ?? true,
      autoSyncParentLeave: existing.autoSyncParentLeave ?? true,
      parentAccessCode: existing.parentAccessCode ?? '',
    };
  }
  await db.settings.put(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

export async function initAppStartup(): Promise<{
  d1Available: boolean;
  publicInfo: PublicSchoolInfo;
}> {
  if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
    navigator.storage.persist().catch(() => {
      // Ignore if browser rejects persistent storage prompt
    });
  }

  const d1Available = await checkD1Status();
  if (d1Available) {
    const publicInfo = await fetchPublicSchoolInfo();
    if (!publicInfo.onboardingCompleted) {
      await clearLocalWorkspaceCache().catch(() => {});
    } else {
      const cached = await db.settings.get('main').catch(() => undefined);
      if (
        cached &&
        (cached.schoolName !== publicInfo.schoolName ||
          cached.schoolLevel !== publicInfo.schoolLevel)
      ) {
        await clearLocalWorkspaceCache().catch(() => {});
      }
    }
    return { d1Available: true, publicInfo };
  }

  const localSettings = await ensureAppSettings();
  const publicInfo: PublicSchoolInfo = {
    schoolName: localSettings.schoolName,
    schoolLevel: localSettings.schoolLevel,
    schoolAddress: localSettings.schoolAddress,
    schoolLogo: localSettings.schoolLogo,
    activeAcademicYear: localSettings.activeAcademicYear,
    activeSemester: localSettings.activeSemester,
    onboardingCompleted: Boolean(localSettings.onboardingCompleted),
    parentPortalEnabled: localSettings.parentPortalEnabled !== false,
    autoSyncParentLeave: localSettings.autoSyncParentLeave !== false,
    hasParentAccessCode: Boolean((localSettings.parentAccessCode ?? '').trim()),
    adminConfigured: Boolean((localSettings.adminPasswordHash ?? '').trim()),
    adminUsername: localSettings.adminUsername ?? '',
  };

  return { d1Available: false, publicInfo };
}

export async function loadAdminWorkspaceData(): Promise<AppSettings> {
  if (isD1Active()) {
    const bootstrap = await fetchD1Bootstrap();
    return syncBootstrapToIndexedDB(bootstrap);
  }
  return ensureAppSettings();
}

export async function initDatabaseAndSync(): Promise<AppSettings> {
  return loadAdminWorkspaceData();
}

export async function completeOnboardingSetup(input: {
  schoolName: string;
  schoolLevel: SchoolLevel;
  schoolAddress: string;
}): Promise<AppSettings> {
  const subjects = SUBJECTS_BY_LEVEL[input.schoolLevel] ?? DEFAULT_SUBJECTS;

  if (isD1Active()) {
    const saved = await d1CompleteOnboarding({
      schoolName: input.schoolName.trim(),
      schoolLevel: input.schoolLevel,
      schoolAddress: input.schoolAddress.trim(),
      subjects,
    });
    await db.settings.put(saved);
    return saved;
  }

  const current = (await db.settings.get('main')) ?? DEFAULT_SETTINGS;
  const updated: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...current,
    id: 'main',
    schoolName: input.schoolName.trim(),
    schoolLevel: input.schoolLevel,
    schoolAddress: input.schoolAddress.trim(),
    subjects,
    onboardingCompleted: true,
  };
  await db.settings.put(updated);
  return updated;
}

export async function restoreOnboardingBackup(payload: BackupPayload): Promise<void> {
  if (isD1Active()) {
    await d1RestoreOnboardingBackup(payload);
    return;
  }
  await restoreFullBackup(payload);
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
  await db.transaction(
    'rw',
    [db.students, db.attendance, db.grades, db.parentLeaves],
    async () => {
      await db.attendance.where('studentId').equals(id).delete();
      await db.grades.where('studentId').equals(id).delete();
      await db.parentLeaves.where('studentId').equals(id).delete();
      await db.students.delete(id);
    }
  );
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
  await db.transaction(
    'rw',
    [db.classes, db.students, db.attendance, db.grades, db.parentLeaves],
    async () => {
      await db.grades.clear();
      await db.attendance.clear();
      await db.parentLeaves.clear();
      await db.students.clear();
      await db.classes.clear();
    }
  );
}

export async function clearLocalWorkspaceCache(): Promise<void> {
  await db.transaction(
    'rw',
    [db.classes, db.students, db.attendance, db.grades, db.parentLeaves, db.settings],
    async () => {
      await db.grades.clear();
      await db.attendance.clear();
      await db.parentLeaves.clear();
      await db.students.clear();
      await db.classes.clear();
      await db.settings.clear();
    }
  );
}

export async function resetEverythingIncludingSettings(): Promise<AppSettings> {
  if (isD1Active()) {
    await d1ResetAll(true);
  }
  await db.transaction(
    'rw',
    [db.classes, db.students, db.attendance, db.grades, db.settings, db.parentLeaves],
    async () => {
      await db.grades.clear();
      await db.attendance.clear();
      await db.parentLeaves.clear();
      await db.students.clear();
      await db.classes.clear();
      await db.settings.put(DEFAULT_SETTINGS);
    }
  );
  logoutAdminUser();
  logoutParentStudent();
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
    [db.classes, db.students, db.attendance, db.grades, db.settings, db.parentLeaves],
    async () => {
      await db.grades.clear();
      await db.attendance.clear();
      await db.parentLeaves.clear();
      await db.students.clear();
      await db.classes.clear();

      if (payload.settings) {
        await db.settings.put({
          ...DEFAULT_SETTINGS,
          ...payload.settings,
          id: 'main',
          schoolLevel: payload.settings.schoolLevel ?? 'SMA',
          onboardingCompleted: true,
          parentPortalEnabled: payload.settings.parentPortalEnabled ?? true,
          autoSyncParentLeave: payload.settings.autoSyncParentLeave ?? true,
          parentAccessCode: payload.settings.parentAccessCode ?? '',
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
      if (payload.parentLeaves?.length) {
        await db.parentLeaves.bulkPut(payload.parentLeaves);
      }
    }
  );
}

export function expandLeaveDates(startDate: string, endDate: string): string[] {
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

function formatParentLeaveNote(parentName: string, reason: string): string {
  const cleanParent = parentName.trim();
  const cleanReason = reason.trim();
  return cleanParent ? `[Wali Murid: ${cleanParent}] ${cleanReason}` : `[Wali Murid] ${cleanReason}`;
}

function normalizePhoneDigitsLocal(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('62') && digits.length > 6) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

function matchBirthDateLocal(storedDate: string, input: string): boolean {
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

function verifyLocalParentCredential(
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

  if (student.birthDate && matchBirthDateLocal(student.birthDate, cleanCred)) {
    return true;
  }

  const storedPhone = normalizePhoneDigitsLocal(student.parentPhone ?? '');
  const inputPhone = normalizePhoneDigitsLocal(cleanCred);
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

const localEncoder = new TextEncoder();

function localBytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function localHexToBytes(hex: string): Uint8Array {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) {
    return new Uint8Array(0);
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function hashLocalPassword(password: string): Promise<string> {
  const iterations = 120000;
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    localEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await globalThis.crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return `pbkdf2$${iterations}$${localBytesToHex(salt)}$${localBytesToHex(new Uint8Array(bits))}`;
}

async function verifyLocalPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]);
  const salt = localHexToBytes(parts[2]);
  const expected = localHexToBytes(parts[3]);
  if (!Number.isInteger(iterations) || iterations < 10000 || salt.length < 8 || expected.length !== 32) {
    return false;
  }
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    localEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await globalThis.crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  const actual = new Uint8Array(bits);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) {
    diff |= actual[i] ^ expected[i];
  }
  return diff === 0;
}

export async function claimAdminCredentials(
  username: string,
  password: string
): Promise<AdminAuthSession> {
  const cleanUser = username.trim() || 'admin';
  if (cleanUser.length < 3) throw new Error('Username minimal 3 karakter.');
  if (password.length < 6) throw new Error('Password minimal 6 karakter.');

  if (isD1Active()) {
    return d1ClaimAdmin(cleanUser, password);
  }

  const current = (await db.settings.get('main')) ?? DEFAULT_SETTINGS;
  if (current.adminPasswordHash) {
    throw new Error('Akun Admin / Guru sudah dibuat sebelumnya.');
  }
  const passwordHash = await hashLocalPassword(password);
  await db.settings.put({
    ...DEFAULT_SETTINGS,
    ...current,
    id: 'main',
    adminUsername: cleanUser,
    adminPasswordHash: passwordHash,
    adminConfigured: true,
  });

  return {
    username: cleanUser,
    role: 'admin',
    loggedInAt: new Date().toISOString(),
  };
}

export async function loginAdminUser(
  username: string,
  password: string
): Promise<AdminAuthSession> {
  const cleanUser = username.trim();
  if (!password) throw new Error('Password wajib diisi.');

  if (isD1Active()) {
    return d1LoginAdmin(cleanUser, password);
  }

  const current = (await db.settings.get('main')) ?? DEFAULT_SETTINGS;
  const storedHash = (current.adminPasswordHash ?? '').trim();
  const storedUser = (current.adminUsername ?? '').trim() || 'admin';
  if (!storedHash) {
    throw new Error('Akun Admin / Guru belum dibuat.');
  }
  if (!cleanUser || cleanUser.toLowerCase() !== storedUser.toLowerCase()) {
    throw new Error('Username atau password Admin / Guru tidak sesuai.');
  }
  if (!(await verifyLocalPassword(password, storedHash))) {
    throw new Error('Username atau password Admin / Guru tidak sesuai.');
  }

  return {
    username: storedUser,
    role: 'admin',
    loggedInAt: new Date().toISOString(),
  };
}

export async function changeAdminCredentials(
  currentPassword: string,
  newUsername: string,
  newPassword: string
): Promise<AdminAuthSession> {
  const cleanUser = newUsername.trim();
  if (!currentPassword) throw new Error('Password saat ini wajib diisi.');
  if (cleanUser.length < 3) throw new Error('Username baru minimal 3 karakter.');
  if (newPassword.length < 6) throw new Error('Password baru minimal 6 karakter.');

  if (isD1Active()) {
    return d1ChangeAdminCredentials(currentPassword, cleanUser, newPassword);
  }

  const current = (await db.settings.get('main')) ?? DEFAULT_SETTINGS;
  const storedHash = (current.adminPasswordHash ?? '').trim();
  if (!storedHash || !(await verifyLocalPassword(currentPassword, storedHash))) {
    throw new Error('Password saat ini tidak sesuai.');
  }
  const nextHash = await hashLocalPassword(newPassword);
  await db.settings.put({
    ...DEFAULT_SETTINGS,
    ...current,
    id: 'main',
    adminUsername: cleanUser,
    adminPasswordHash: nextHash,
    adminConfigured: true,
  });

  return {
    username: cleanUser,
    role: 'admin',
    loggedInAt: new Date().toISOString(),
  };
}

export function logoutAdminUser(): void {
  setAdminBearerToken(null);
}

export function logoutParentStudent(): void {
  setParentBearerToken(null);
}

export async function loginParentStudent(
  nis: string,
  credential: string
): Promise<ParentPortalPayload & { session: ParentAuthSession }> {
  const cleanNis = nis.trim();
  const cleanCred = credential.trim();
  if (!cleanNis || !cleanCred) {
    throw new Error('NIS siswa dan kode verifikasi wajib diisi.');
  }

  if (isD1Active()) {
    return d1LoginParent(cleanNis, cleanCred);
  }

  const settings = (await db.settings.get('main')) ?? DEFAULT_SETTINGS;
  if (settings.parentPortalEnabled === false) {
    throw new Error('Fitur Portal Wali Murid sedang dinonaktifkan oleh sekolah.');
  }

  const allStudents = await db.students.toArray();
  const student = allStudents.find(
    (s) => s.nis.trim().toLowerCase() === cleanNis.toLowerCase()
  );

  if (!student || !student.id) {
    throw new Error('NIS siswa tidak ditemukan atau kode verifikasi tidak sesuai.');
  }

  const valid = verifyLocalParentCredential(student, cleanCred, settings.parentAccessCode);
  if (!valid) {
    throw new Error('NIS siswa tidak ditemukan atau kode verifikasi tidak sesuai.');
  }

  const [schoolClass, attRows, leaveRows] = await Promise.all([
    db.classes.get(student.classId),
    db.attendance.where('studentId').equals(student.id).toArray(),
    db.parentLeaves.where('studentId').equals(student.id).toArray(),
  ]);

  return {
    session: {
      studentId: student.id,
      nis: student.nis,
      fullName: student.fullName,
      classId: student.classId,
      loggedInAt: new Date().toISOString(),
    },
    student,
    schoolClass: schoolClass ?? null,
    attendance: attRows.sort((a, b) => b.date.localeCompare(a.date)),
    parentLeaves: leaveRows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
  };
}

export async function refreshParentPortalData(
  studentId: number
): Promise<ParentPortalPayload> {
  if (isD1Active()) {
    return d1FetchParentPortalMe();
  }
  const student = await db.students.get(studentId);
  if (!student || !student.id) {
    throw new Error('Data siswa tidak ditemukan.');
  }
  const [schoolClass, attRows, leaveRows] = await Promise.all([
    db.classes.get(student.classId),
    db.attendance.where('studentId').equals(student.id).toArray(),
    db.parentLeaves.where('studentId').equals(student.id).toArray(),
  ]);
  return {
    student,
    schoolClass: schoolClass ?? null,
    attendance: attRows.sort((a, b) => b.date.localeCompare(a.date)),
    parentLeaves: leaveRows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
  };
}

export async function toggleParentPortalSettings(patch: {
  parentPortalEnabled?: boolean;
  autoSyncParentLeave?: boolean;
  parentAccessCode?: string;
}): Promise<AppSettings> {
  const current = (await db.settings.get('main')) ?? DEFAULT_SETTINGS;
  const updated: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...current,
    id: 'main',
    ...patch,
  };

  if (isD1Active()) {
    const saved = await d1SaveSettings(updated);
    await db.settings.put(saved);
    return saved;
  }

  await db.settings.put(updated);
  return updated;
}

export async function submitParentLeaveRequest(input: {
  studentId: number;
  classId: number;
  status: AttendanceStatus;
  startDate: string;
  endDate: string;
  reason: string;
  parentName: string;
  parentPhone: string;
}): Promise<{
  parentLeave: ParentLeaveRequest | null;
  autoSynced: boolean;
  appliedDatesCount: number;
}> {
  const dates = expandLeaveDates(input.startDate, input.endDate);
  if (dates.length === 0) {
    throw new Error('Rentang tanggal kehadiran tidak valid.');
  }
  if (input.status !== 'Hadir' && !input.reason.trim()) {
    throw new Error('Keterangan ketidakhadiran wajib diisi.');
  }

  if (isD1Active()) {
    const res = await d1SubmitParentLeave(input);
    if (getAdminBearerToken()) {
      await db.transaction('rw', [db.parentLeaves, db.attendance], async () => {
        if (res.parentLeave) {
          await db.parentLeaves.put(res.parentLeave);
        }
        if (res.attendanceRecords.length > 0) {
          await db.attendance.bulkPut(res.attendanceRecords);
        }
      });
    }
    return {
      parentLeave: res.parentLeave,
      autoSynced: res.autoSynced,
      appliedDatesCount: res.attendanceRecords.length,
    };
  }

  const settings = (await db.settings.get('main')) ?? DEFAULT_SETTINGS;
  if (settings.parentPortalEnabled === false) {
    throw new Error('Fitur Izin Wali Murid saat ini sedang dinonaktifkan oleh sekolah.');
  }

  const now = new Date().toISOString();

  if (input.status === 'Hadir') {
    const cleanReason = input.reason.trim() || 'Hadir (dilaporkan wali murid)';
    const noteText = formatParentLeaveNote(input.parentName, cleanReason);
    await db.transaction('rw', db.attendance, async () => {
      for (const date of dates) {
        const existing = await db.attendance
          .where('[date+classId+studentId]')
          .equals([date, input.classId, input.studentId])
          .first();

        if (existing?.id) {
          await db.attendance.update(existing.id, {
            status: 'Hadir',
            notes: noteText,
            source: 'wali-murid',
            parentLeaveId: undefined,
            updatedAt: now,
          });
        } else {
          await db.attendance.add({
            date,
            classId: input.classId,
            studentId: input.studentId,
            status: 'Hadir',
            notes: noteText,
            source: 'wali-murid',
            updatedAt: now,
          });
        }
      }
    });

    return {
      parentLeave: null,
      autoSynced: true,
      appliedDatesCount: dates.length,
    };
  }

  const autoSync = settings.autoSyncParentLeave !== false;
  const approvalStatus: ParentLeaveApprovalStatus = autoSync ? 'auto' : 'pending';

  const recordToSave: Omit<ParentLeaveRequest, 'id'> = {
    studentId: input.studentId,
    classId: input.classId,
    status: input.status as ParentLeaveStatus,
    startDate: input.startDate,
    endDate: input.endDate,
    reason: input.reason.trim(),
    parentName: input.parentName.trim(),
    parentPhone: input.parentPhone.trim(),
    approvalStatus,
    createdAt: now,
    updatedAt: now,
  };

  let savedLeave!: ParentLeaveRequest;

  await db.transaction('rw', [db.parentLeaves, db.attendance], async () => {
    const leaveId = await db.parentLeaves.add(recordToSave as ParentLeaveRequest);
    savedLeave = { ...recordToSave, id: leaveId };

    if (autoSync) {
      const noteText = formatParentLeaveNote(input.parentName, input.reason);
      for (const date of dates) {
        const existing = await db.attendance
          .where('[date+classId+studentId]')
          .equals([date, input.classId, input.studentId])
          .first();

        if (existing?.id) {
          await db.attendance.update(existing.id, {
            status: input.status as ParentLeaveStatus,
            notes: noteText,
            source: 'wali-murid',
            parentLeaveId: leaveId,
            updatedAt: now,
          });
        } else {
          await db.attendance.add({
            date,
            classId: input.classId,
            studentId: input.studentId,
            status: input.status as ParentLeaveStatus,
            notes: noteText,
            source: 'wali-murid',
            parentLeaveId: leaveId,
            updatedAt: now,
          });
        }
      }
    }
  });

  return {
    parentLeave: savedLeave,
    autoSynced: autoSync,
    appliedDatesCount: autoSync ? dates.length : 0,
  };
}

export async function updateParentLeaveApproval(
  id: number,
  action: 'approve' | 'reject'
): Promise<void> {
  const approvalStatus: Extract<ParentLeaveApprovalStatus, 'approved' | 'rejected'> =
    action === 'approve' ? 'approved' : 'rejected';

  if (isD1Active()) {
    const res = await d1UpdateParentLeaveApproval(id, approvalStatus);
    await db.transaction('rw', [db.parentLeaves, db.attendance], async () => {
      await db.parentLeaves.put(res.parentLeave);
      if (res.attendanceRecords.length > 0) {
        await db.attendance.bulkPut(res.attendanceRecords);
      }
    });
    return;
  }

  const leave = await db.parentLeaves.get(id);
  if (!leave) {
    throw new Error('Data laporan wali murid tidak ditemukan.');
  }

  const now = new Date().toISOString();
  await db.transaction('rw', [db.parentLeaves, db.attendance], async () => {
    await db.parentLeaves.update(id, {
      approvalStatus,
      updatedAt: now,
    });

    if (action === 'approve') {
      const dates = expandLeaveDates(leave.startDate, leave.endDate);
      const noteText = formatParentLeaveNote(leave.parentName, leave.reason);
      for (const date of dates) {
        const existing = await db.attendance
          .where('[date+classId+studentId]')
          .equals([date, leave.classId, leave.studentId])
          .first();

        if (existing?.id) {
          await db.attendance.update(existing.id, {
            status: leave.status,
            notes: noteText,
            source: 'wali-murid',
            parentLeaveId: id,
            updatedAt: now,
          });
        } else {
          await db.attendance.add({
            date,
            classId: leave.classId,
            studentId: leave.studentId,
            status: leave.status,
            notes: noteText,
            source: 'wali-murid',
            parentLeaveId: id,
            updatedAt: now,
          });
        }
      }
    }
  });
}

export async function deleteParentLeaveRecord(id: number): Promise<void> {
  if (isD1Active()) {
    await d1DeleteParentLeave(id);
  }
  await db.parentLeaves.delete(id);
}
