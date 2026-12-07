import type { GradeRecord, SemesterType } from '../../src/types/academic';
import type { PagesFunction } from '../../src/types/cloudflare-d1';
import {
  ensureD1Tables,
  errorResponse,
  isUniqueConstraintError,
  jsonResponse,
  parseJsonBody,
  requireD1,
} from '../_lib/d1Helpers';

const VALID_SEMESTERS: SemesterType[] = ['Ganjil', 'Genap'];

function clampScore(val: unknown): number {
  const n = Number(val);
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

export const onRequestGet: PagesFunction = async ({ env }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  try {
    await ensureD1Tables(db);
    const res = await db.prepare('SELECT * FROM grades ORDER BY id ASC').all<GradeRecord>();
    return jsonResponse({ ok: true, grades: res.results ?? [] });
  } catch (err) {
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal mengambil data nilai.',
      500
    );
  }
};

export const onRequestPost: PagesFunction = async ({ env, request }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  try {
    await ensureD1Tables(db);
    const body = await parseJsonBody<Partial<GradeRecord>>(request);

    const studentId = Number(body.studentId);
    const classId = Number(body.classId);
    const subject = (body.subject ?? '').trim();
    const semester = body.semester as SemesterType;
    const academicYear = (body.academicYear ?? '').trim() || '2025/2026';

    if (!Number.isInteger(studentId) || studentId <= 0) {
      return errorResponse('ID siswa tidak valid.', 400);
    }
    if (!Number.isInteger(classId) || classId <= 0) {
      return errorResponse('ID kelas tidak valid.', 400);
    }
    if (!subject) return errorResponse('Mata pelajaran wajib diisi.', 400);
    if (!VALID_SEMESTERS.includes(semester)) {
      return errorResponse('Semester harus Ganjil atau Genap.', 400);
    }

    const dup = await db
      .prepare(
        'SELECT id FROM grades WHERE studentId = ? AND subject = ? AND semester = ? AND academicYear = ?'
      )
      .bind(studentId, subject, semester, academicYear)
      .first<{ id: number }>();

    if (dup) {
      return errorResponse(
        'Nilai untuk siswa, mata pelajaran, semester, dan tahun ajaran ini sudah ada.',
        409
      );
    }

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

    return jsonResponse({ ok: true, grade: created }, 201);
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return errorResponse('Data nilai duplikat untuk mata pelajaran dan semester tersebut.', 409);
    }
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal menyimpan nilai ke D1.',
      500
    );
  }
};
