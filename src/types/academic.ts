export type Gender = 'Laki-laki' | 'Perempuan';

export type SchoolLevel = 'PAUD' | 'SD' | 'SMP' | 'SMA';

export type AttendanceStatus = 'Hadir' | 'Izin' | 'Sakit' | 'Alpa';

export type SemesterType = 'Ganjil' | 'Genap';

export type NavigationPage =
  | 'dashboard'
  | 'students'
  | 'classes'
  | 'attendance'
  | 'attendance-recap'
  | 'grades'
  | 'report-card'
  | 'settings'
  | 'backup';

export interface SchoolClass {
  id?: number;
  name: string;
  homeroomTeacher: string;
  academicYear: string;
  createdAt: string;
}

export interface Student {
  id?: number;
  nis: string;
  nisn: string;
  fullName: string;
  gender: Gender;
  birthPlace: string;
  birthDate: string;
  address: string;
  parentName: string;
  parentPhone: string;
  classId: number;
  academicYear: string;
  createdAt: string;
}

export interface AttendanceRecord {
  id?: number;
  date: string; // YYYY-MM-DD
  classId: number;
  studentId: number;
  status: AttendanceStatus;
  notes: string;
  updatedAt: string;
}

export interface GradeRecord {
  id?: number;
  studentId: number;
  classId: number;
  subject: string;
  semester: SemesterType;
  academicYear: string;
  tugas: number;
  harian: number;
  praktik: number;
  uts: number;
  uas: number;
  finalScore: number;
  predicate: string;
  updatedAt: string;
}

export interface GradeWeights {
  tugas: number;
  harian: number;
  praktik: number;
  uts: number;
  uas: number;
}

export interface PredicateRule {
  grade: string;
  minScore: number;
  label: string;
}

export interface AppSettings {
  id: string; // 'main'
  schoolName: string;
  schoolLevel?: SchoolLevel;
  schoolAddress: string;
  schoolLogo: string; // base64 DataURL or empty
  principalName: string;
  operatorName: string;
  activeAcademicYear: string;
  activeSemester: SemesterType;
  subjects: string[];
  weights: GradeWeights;
  predicateRules: PredicateRule[];
  onboardingCompleted?: boolean;
}

export interface BackupPayload {
  app: 'SIAS';
  version: number;
  exportedAt: string;
  settings: AppSettings;
  classes: SchoolClass[];
  students: Student[];
  attendance: AttendanceRecord[];
  grades: GradeRecord[];
}
