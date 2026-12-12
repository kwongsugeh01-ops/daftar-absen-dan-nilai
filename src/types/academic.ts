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
  | 'parent-portal'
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

export type AttendanceSource = 'guru' | 'wali-murid';

export interface AttendanceRecord {
  id?: number;
  date: string; // YYYY-MM-DD
  classId: number;
  studentId: number;
  status: AttendanceStatus;
  notes: string;
  source?: AttendanceSource;
  parentLeaveId?: number;
  updatedAt: string;
}

export type ParentLeaveStatus = Exclude<AttendanceStatus, 'Hadir'>;

export type ParentLeaveApprovalStatus = 'auto' | 'pending' | 'approved' | 'rejected';

export interface ParentLeaveRequest {
  id?: number;
  studentId: number;
  classId: number;
  status: ParentLeaveStatus;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  reason: string;
  parentName: string;
  parentPhone: string;
  approvalStatus: ParentLeaveApprovalStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ParentAuthSession {
  studentId: number;
  nis: string;
  fullName: string;
  classId: number;
  loggedInAt: string;
}

export interface AdminAuthSession {
  username: string;
  role: 'admin';
  loggedInAt: string;
}

export interface PublicSchoolInfo {
  schoolName: string;
  schoolLevel?: SchoolLevel;
  schoolAddress: string;
  schoolLogo: string;
  activeAcademicYear: string;
  activeSemester: SemesterType;
  onboardingCompleted: boolean;
  parentPortalEnabled: boolean;
  autoSyncParentLeave: boolean;
  hasParentAccessCode: boolean;
  adminConfigured: boolean;
  adminUsername: string;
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
  parentPortalEnabled?: boolean;
  autoSyncParentLeave?: boolean;
  parentAccessCode?: string;
  adminUsername?: string;
  adminConfigured?: boolean;
  adminPasswordHash?: string;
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
  parentLeaves?: ParentLeaveRequest[];
}
