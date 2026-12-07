import type { GradeRecord, SemesterType } from '../../../src/types/academic';
import type { PagesFunction } from '../../../src/types/cloudflare-d1';
import {
  ensureD1Tables,
  errorResponse,
  isUniqueConstraintError,
  jsonResponse,
  parseJsonBody,
  parsePositiveId,
  requireD1,
} from '../../_lib/d1Helpers';

const VALID_SEMESTERS: SemesterType[] = ['Ganjil', 'Genap'];

function clampScore(val: unknown): number {
  const n = Number(val);
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

export const onRequestPut: PagesFunction = async ({ env, params, request }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  const id = parsePositiveId(params.id);
  if (!id) return errorResponse('ID nilai tidak valid.', 400);

  try {
    await ensureD1Tables(db);
    const existing = await db
      .prepare('SELECT * FROM grades WHERE id = ?')
      .bind(id)
      .first<GradeRecord>();
    if (!existing) return errorResponse('Data nilai tidak ditemukan.', 404);

    const body = await parseJsonBody<Partial<GradeRecord>>(request);
    const studentId = Number(body.studentId ?? existing.studentId);
    const classId = Number(body.classId ?? existing.classId);
    const subject = (body.subject ?? existing.subject).trim();
    const semester = (body.semester ?? existing.semester) as SemesterType;
    const academicYear = (body.academicYear ?? existing.academicYear).trim() || '2025/2026';

    if (!subject) return errorResponse('Mata pelajaran wajib diisi.', 400);
    if (!VALID_SEMESTERS.includes(semester)) {
      return errorResponse('Semester harus Ganjil atau Genap.', 400);
    }

    const dup = await db
      .prepare(
        'SELECT id FROM grades WHERE studentId = ? AND subject = ? AND semester = ? AND academicYear = ? AND id != ?'
      )
      .bind(studentId, subject, semester, academicYear, id)
      .first<{ id: number }>();

    if (dup) {
      return errorResponse(
        'Nilai untuk siswa, mata pelajaran, semester, dan tahun ajaran ini sudah ada.',
        409
      );
    }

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

    return jsonResponse({ ok: true, grade: updated });
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return errorResponse('Data nilai duplikat.', 409);
    }
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal memperbarui nilai di D1.',
      500
    );
  }
};

export const onRequestDelete: PagesFunction = async ({ env, params }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  const id = parsePositiveId(params.id);
  if (!id) return errorResponse('ID nilai tidak valid.', 400);

  try {
    await ensureD1Tables(db);
    const res = await db.prepare('DELETE FROM grades WHERE id = ?').bind(id).run();
    if ((res.meta.changes ?? 0) === 0) {
      return errorResponse('Data nilai tidak ditemukan.', 404);
    }
    return jsonResponse({ ok: true, id });
  } catch (err) {
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal menghapus nilai dari D1.',
      500
    );
  }
};
