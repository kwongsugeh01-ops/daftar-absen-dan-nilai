import type {
  AttendanceRecord,
  GradeRecord,
  SchoolClass,
  Student,
} from '../../src/types/academic';
import type { PagesFunction } from '../../src/types/cloudflare-d1';
import {
  ensureD1Tables,
  errorResponse,
  jsonResponse,
  readOrInitSettings,
  requireD1,
} from '../_lib/d1Helpers';

export const onRequestGet: PagesFunction = async ({ env }) => {
  const db = requireD1(env);
  if (!db) {
    return errorResponse('Binding database Cloudflare D1 (DB) tidak ditemukan.', 503);
  }

  try {
    await ensureD1Tables(db);

    const [settings, classesRes, studentsRes, attendanceRes, gradesRes] = await Promise.all([
      readOrInitSettings(db),
      db.prepare('SELECT * FROM classes ORDER BY id ASC').all<SchoolClass>(),
      db.prepare('SELECT * FROM students ORDER BY id ASC').all<Student>(),
      db.prepare('SELECT * FROM attendance ORDER BY id ASC').all<AttendanceRecord>(),
      db.prepare('SELECT * FROM grades ORDER BY id ASC').all<GradeRecord>(),
    ]);

    return jsonResponse({
      ok: true,
      settings,
      classes: classesRes.results ?? [],
      students: studentsRes.results ?? [],
      attendance: attendanceRes.results ?? [],
      grades: gradesRes.results ?? [],
    });
  } catch (err) {
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal memuat data awal dari Cloudflare D1.',
      500
    );
  }
};
