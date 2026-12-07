import type {
  AttendanceStatus,
  BackupPayload,
  Gender,
  SemesterType,
} from '../../src/types/academic';
import type { D1PreparedStatement, PagesFunction } from '../../src/types/cloudflare-d1';
import {
  DEFAULT_D1_SETTINGS,
  ensureD1Tables,
  errorResponse,
  jsonResponse,
  parseJsonBody,
  requireD1,
  runInBatches,
  upsertSettingsRow,
} from '../_lib/d1Helpers';

const VALID_GENDERS: Gender[] = ['Laki-laki', 'Perempuan'];
const VALID_STATUSES: AttendanceStatus[] = ['Hadir', 'Izin', 'Sakit', 'Alpa'];
const VALID_SEMESTERS: SemesterType[] = ['Ganjil', 'Genap'];

export const onRequestPost: PagesFunction = async ({ env, request }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  try {
    await ensureD1Tables(db);
    const payload = await parseJsonBody<Partial<BackupPayload>>(request);

    if (
      !payload ||
      payload.app !== 'SIAS' ||
      !Array.isArray(payload.classes) ||
      !Array.isArray(payload.students)
    ) {
      return errorResponse('Payload backup SIAS tidak valid.', 400);
    }

    // Clear child tables first, then parent tables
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

    return jsonResponse({ ok: true });
  } catch (err) {
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal memulihkan backup ke D1.',
      500
    );
  }
};

export const onRequestDelete: PagesFunction = async ({ env, request }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  try {
    await ensureD1Tables(db);
    const url = new URL(request.url);
    const includeSettings = url.searchParams.get('includeSettings') === 'true';

    await db.batch([
      db.prepare('DELETE FROM grades'),
      db.prepare('DELETE FROM attendance'),
      db.prepare('DELETE FROM students'),
      db.prepare('DELETE FROM classes'),
    ]);

    if (includeSettings) {
      const freshSettings = await upsertSettingsRow(db, DEFAULT_D1_SETTINGS);
      return jsonResponse({ ok: true, settings: freshSettings });
    }

    return jsonResponse({ ok: true });
  } catch (err) {
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal mengosongkan database D1.',
      500
    );
  }
};
