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
  PublicSchoolInfo,
  SchoolClass,
  SchoolLevel,
  Student,
} from '../types/academic';

export type StorageMode = 'd1' | 'indexeddb';
export type D1ConnectionMode = 'binding' | 'secret-api' | 'none';

let currentStorageMode: StorageMode = 'indexeddb';
let currentD1ConnectionMode: D1ConnectionMode = 'none';

// Session tokens held strictly in JS memory (never localStorage or sessionStorage)
let adminBearerToken: string | null = null;
let parentBearerToken: string | null = null;

export function setAdminBearerToken(token: string | null): void {
  adminBearerToken = token;
}

export function getAdminBearerToken(): string | null {
  return adminBearerToken;
}

export function setParentBearerToken(token: string | null): void {
  parentBearerToken = token;
}

export function getParentBearerToken(): string | null {
  return parentBearerToken;
}

export function getStorageMode(): StorageMode {
  return currentStorageMode;
}

export function getD1ConnectionMode(): D1ConnectionMode {
  return currentD1ConnectionMode;
}

export function isD1Active(): boolean {
  return currentStorageMode === 'd1';
}

interface HealthResponse {
  ok?: boolean;
  bound?: boolean;
  mode?: D1ConnectionMode;
  engine?: string;
}

interface BootstrapResponse {
  ok: boolean;
  settings: AppSettings;
  classes: SchoolClass[];
  students: Student[];
  attendance: AttendanceRecord[];
  grades: GradeRecord[];
  parentLeaves?: ParentLeaveRequest[];
}

export interface ParentPortalPayload {
  session?: ParentAuthSession;
  student: Student;
  schoolClass: SchoolClass | null;
  attendance: AttendanceRecord[];
  parentLeaves: ParentLeaveRequest[];
}

async function probeHealthOnce(): Promise<{
  bound: boolean;
  mode: D1ConnectionMode;
  transientError: boolean;
}> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch('/api/health', {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { bound: false, mode: 'none', transientError: false };
    }
    const payload = (await res.json()) as HealthResponse;
    if (res.ok && payload?.ok === true && payload?.bound === true) {
      return { bound: true, mode: payload.mode ?? 'binding', transientError: false };
    }
    if (payload?.mode === 'none' || payload?.bound === false) {
      return { bound: false, mode: 'none', transientError: res.status >= 500 };
    }
    return { bound: false, mode: 'none', transientError: res.status >= 500 };
  } catch {
    return { bound: false, mode: 'none', transientError: true };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function checkD1Status(): Promise<boolean> {
  if (typeof window === 'undefined') {
    currentStorageMode = 'indexeddb';
    currentD1ConnectionMode = 'none';
    return false;
  }

  let probe = await probeHealthOnce();
  if (!probe.bound && probe.transientError) {
    await new Promise((resolve) => window.setTimeout(resolve, 600));
    probe = await probeHealthOnce();
  }

  if (probe.bound) {
    currentStorageMode = 'd1';
    currentD1ConnectionMode = probe.mode;
    return true;
  }

  currentStorageMode = 'indexeddb';
  currentD1ConnectionMode = 'none';
  return false;
}

async function apiJson<T>(
  url: string,
  init?: RequestInit,
  tokenOverride?: string | null
): Promise<T> {
  const token = tokenOverride !== undefined ? tokenOverride : adminBearerToken;
  const authHeaders: Record<string, string> = token
    ? { Authorization: `Bearer ${token}` }
    : {};

  const res = await fetch(url, {
    ...init,
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
      ...(init?.headers ?? {}),
    },
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('Server API Cloudflare D1 tidak merespons format JSON.');
  }

  const data = (await res.json()) as T & { ok?: boolean; error?: string };
  if (!res.ok) {
    throw new Error(data?.error || `Permintaan API gagal (HTTP ${res.status}).`);
  }
  return data;
}

export async function fetchPublicSchoolInfo(): Promise<PublicSchoolInfo> {
  const res = await apiJson<{ ok: boolean; publicInfo: PublicSchoolInfo }>(
    '/api/public/school',
    { method: 'GET' },
    null
  );
  return res.publicInfo;
}

export async function d1CompleteOnboarding(input: {
  schoolName: string;
  schoolLevel: SchoolLevel;
  schoolAddress: string;
  subjects: string[];
}): Promise<AppSettings> {
  const res = await apiJson<{ ok: boolean; settings: AppSettings }>(
    '/api/onboarding',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    null
  );
  return res.settings;
}

export async function d1RestoreOnboardingBackup(payload: BackupPayload): Promise<void> {
  await apiJson<{ ok: boolean }>(
    '/api/onboarding/restore',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    null
  );
}

export async function d1ClaimAdmin(
  username: string,
  password: string
): Promise<AdminAuthSession> {
  const res = await apiJson<{ ok: boolean; token: string; session: AdminAuthSession }>(
    '/api/admin-auth/claim',
    {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    },
    null
  );
  adminBearerToken = res.token;
  return res.session;
}

export async function d1LoginAdmin(
  username: string,
  password: string
): Promise<AdminAuthSession> {
  const res = await apiJson<{ ok: boolean; token: string; session: AdminAuthSession }>(
    '/api/admin-auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    },
    null
  );
  adminBearerToken = res.token;
  return res.session;
}

export async function d1ChangeAdminCredentials(
  currentPassword: string,
  newUsername: string,
  newPassword: string
): Promise<AdminAuthSession> {
  const res = await apiJson<{ ok: boolean; token: string; session: AdminAuthSession }>(
    '/api/admin-auth/change-credentials',
    {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newUsername, newPassword }),
    }
  );
  adminBearerToken = res.token;
  return res.session;
}

export async function fetchD1Bootstrap(): Promise<BootstrapResponse> {
  return apiJson<BootstrapResponse>('/api/bootstrap', { method: 'GET' });
}

export async function d1SaveSettings(
  settings: AppSettings,
  recalculatedGrades?: GradeRecord[]
): Promise<AppSettings> {
  const res = await apiJson<{ ok: boolean; settings: AppSettings }>('/api/settings', {
    method: 'PUT',
    body: JSON.stringify({ settings, recalculatedGrades }),
  });
  return res.settings;
}

export async function d1CreateClass(
  data: Omit<SchoolClass, 'id'>
): Promise<SchoolClass> {
  const res = await apiJson<{ ok: boolean; class: SchoolClass }>('/api/classes', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.class;
}

export async function d1UpdateClass(
  id: number,
  data: Partial<SchoolClass>
): Promise<SchoolClass> {
  const res = await apiJson<{ ok: boolean; class: SchoolClass }>(`/api/classes/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  return res.class;
}

export async function d1DeleteClass(id: number): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/classes/${id}`, {
    method: 'DELETE',
  });
}

export async function d1CreateStudent(data: Omit<Student, 'id'>): Promise<Student> {
  const res = await apiJson<{ ok: boolean; student: Student }>('/api/students', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.student;
}

export async function d1UpdateStudent(
  id: number,
  data: Partial<Student>
): Promise<Student> {
  const res = await apiJson<{ ok: boolean; student: Student }>(`/api/students/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  return res.student;
}

export async function d1BulkStudents(
  students: Array<Omit<Student, 'id'>>
): Promise<Student[]> {
  const res = await apiJson<{ ok: boolean; students: Student[] }>('/api/students/bulk', {
    method: 'POST',
    body: JSON.stringify({ students }),
  });
  return res.students;
}

export async function d1DeleteStudent(id: number): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/students/${id}`, {
    method: 'DELETE',
  });
}

export async function d1SaveAttendance(
  date: string,
  classId: number,
  records: AttendanceRecord[]
): Promise<AttendanceRecord[]> {
  const res = await apiJson<{ ok: boolean; records: AttendanceRecord[] }>('/api/attendance', {
    method: 'PUT',
    body: JSON.stringify({ date, classId, records }),
  });
  return res.records;
}

export async function d1DeleteAttendance(date: string, classId: number): Promise<void> {
  const params = new URLSearchParams({ date, classId: String(classId) });
  await apiJson<{ ok: boolean }>(`/api/attendance?${params.toString()}`, {
    method: 'DELETE',
  });
}

export async function d1CreateGrade(data: Omit<GradeRecord, 'id'>): Promise<GradeRecord> {
  const res = await apiJson<{ ok: boolean; grade: GradeRecord }>('/api/grades', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.grade;
}

export async function d1UpdateGrade(
  id: number,
  data: Partial<GradeRecord>
): Promise<GradeRecord> {
  const res = await apiJson<{ ok: boolean; grade: GradeRecord }>(`/api/grades/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  return res.grade;
}

export async function d1BulkGrades(grades: GradeRecord[]): Promise<GradeRecord[]> {
  const res = await apiJson<{ ok: boolean; grades: GradeRecord[] }>('/api/grades/bulk', {
    method: 'POST',
    body: JSON.stringify({ grades }),
  });
  return res.grades;
}

export async function d1DeleteGrade(id: number): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/grades/${id}`, {
    method: 'DELETE',
  });
}

export async function d1RestoreBackup(payload: BackupPayload): Promise<void> {
  await apiJson<{ ok: boolean }>('/api/backup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function d1ResetAll(includeSettings: boolean): Promise<void> {
  await apiJson<{ ok: boolean }>(
    `/api/backup?includeSettings=${includeSettings ? 'true' : 'false'}`,
    {
      method: 'DELETE',
    }
  );
}

export async function d1SubmitParentLeave(payload: {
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
  attendanceRecords: AttendanceRecord[];
}> {
  const token = adminBearerToken ?? parentBearerToken;
  const res = await apiJson<{
    ok: boolean;
    parentLeave: ParentLeaveRequest | null;
    autoSynced?: boolean;
    attendanceRecords: AttendanceRecord[];
  }>(
    '/api/parent-leaves',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token
  );
  return {
    parentLeave: res.parentLeave ?? null,
    autoSynced: res.autoSynced ?? res.parentLeave?.approvalStatus === 'auto',
    attendanceRecords: res.attendanceRecords ?? [],
  };
}

export async function d1LoginParent(
  nis: string,
  credential: string
): Promise<ParentPortalPayload & { session: ParentAuthSession }> {
  const res = await apiJson<{
    ok: boolean;
    session: ParentAuthSession;
    token: string;
    student: Student;
    schoolClass: SchoolClass | null;
    attendance: AttendanceRecord[];
    parentLeaves: ParentLeaveRequest[];
  }>(
    '/api/parent-auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ nis, credential }),
    },
    null
  );
  parentBearerToken = res.token;
  return {
    session: res.session,
    student: res.student,
    schoolClass: res.schoolClass,
    attendance: res.attendance ?? [],
    parentLeaves: res.parentLeaves ?? [],
  };
}

export async function d1FetchParentPortalMe(): Promise<ParentPortalPayload> {
  const res = await apiJson<{
    ok: boolean;
    student: Student;
    schoolClass: SchoolClass | null;
    attendance: AttendanceRecord[];
    parentLeaves: ParentLeaveRequest[];
  }>('/api/parent-portal/me', { method: 'GET' }, parentBearerToken);
  return {
    student: res.student,
    schoolClass: res.schoolClass,
    attendance: res.attendance ?? [],
    parentLeaves: res.parentLeaves ?? [],
  };
}

export async function d1UpdateParentLeaveApproval(
  id: number,
  approvalStatus: Extract<ParentLeaveApprovalStatus, 'approved' | 'rejected'>
): Promise<{
  parentLeave: ParentLeaveRequest;
  attendanceRecords: AttendanceRecord[];
}> {
  const res = await apiJson<{
    ok: boolean;
    parentLeave: ParentLeaveRequest;
    attendanceRecords: AttendanceRecord[];
  }>(`/api/parent-leaves/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ approvalStatus }),
  });
  return {
    parentLeave: res.parentLeave,
    attendanceRecords: res.attendanceRecords ?? [],
  };
}

export async function d1DeleteParentLeave(id: number): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/parent-leaves/${id}`, {
    method: 'DELETE',
  });
}
