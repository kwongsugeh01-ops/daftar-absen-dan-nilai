import type { GradeRecord, SemesterType } from '../../../src/types/academic';
import type { PagesFunction } from '../../../src/types/cloudflare-d1';
import {
  ensureD1Tables,
  errorResponse,
  jsonResponse,
  parseJsonBody,
  requireD1,
  runInBatches,
} from '../../_lib/d1Helpers';

interface BulkGradesBody {
  grades?: GradeRecord[];
}

const VALID_SEMESTERS: SemesterType[] = ['Ganjil', 'Genap'];

function clampScore(val: unknown): number {
  const n = Number(val);
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

export const onRequestPost: PagesFunction = async ({ env, request }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  try {
    await ensureD1Tables(db);
    const body = await parseJsonBody<BulkGradesBody>(request);
    const rows = Array.isArray(body.grades) ? body.grades : [];

    if (rows.length === 0) {
      return errorResponse('Tidak ada data nilai yang dikirim.', 400);
    }

    const now = new Date().toISOString();
    const stmts = rows.map((g) => {
      const studentId = Number(g.studentId);
      const classId = Number(g.classId);
      const subject = (g.subject ?? '').trim();
      const semester: SemesterType = VALID_SEMESTERS.includes(g.semester) ? g.semester : 'Ganjil';
      const academicYear = (g.academicYear ?? '').trim() || '2025/2026';

      if (!Number.isInteger(studentId) || studentId <= 0 || !Number.isInteger(classId) || classId <= 0 || !subject) {
        throw new Error('Data nilai massal mengandung kelas, siswa, atau mata pelajaran yang tidak valid.');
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

    return jsonResponse({ ok: true, grades: saved.results ?? [] });
  } catch (err) {
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal menyimpan nilai massal ke D1.',
      500
    );
  }
};
