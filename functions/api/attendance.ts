import type { AttendanceRecord, AttendanceStatus } from '../../src/types/academic';
import type { PagesFunction } from '../../src/types/cloudflare-d1';
import {
  ensureD1Tables,
  errorResponse,
  jsonResponse,
  parseJsonBody,
  requireD1,
  runInBatches,
} from '../_lib/d1Helpers';

interface PutAttendanceBody {
  date?: string;
  classId?: number;
  records?: Array<{
    studentId: number;
    status: AttendanceStatus;
    notes?: string;
    updatedAt?: string;
  }>;
}

const VALID_STATUSES: AttendanceStatus[] = ['Hadir', 'Izin', 'Sakit', 'Alpa'];

export const onRequestGet: PagesFunction = async ({ env, request }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  try {
    await ensureD1Tables(db);
    const url = new URL(request.url);
    const date = url.searchParams.get('date');
    const classIdParam = url.searchParams.get('classId');

    if (date && classIdParam) {
      const classId = Number(classIdParam);
      if (!Number.isInteger(classId) || classId <= 0) {
        return errorResponse('Parameter classId tidak valid.', 400);
      }
      const res = await db
        .prepare('SELECT * FROM attendance WHERE date = ? AND classId = ? ORDER BY id ASC')
        .bind(date, classId)
        .all<AttendanceRecord>();
      return jsonResponse({ ok: true, attendance: res.results ?? [] });
    }

    const res = await db.prepare('SELECT * FROM attendance ORDER BY id ASC').all<AttendanceRecord>();
    return jsonResponse({ ok: true, attendance: res.results ?? [] });
  } catch (err) {
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal mengambil data absensi.',
      500
    );
  }
};

export const onRequestPut: PagesFunction = async ({ env, request }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  try {
    await ensureD1Tables(db);
    const body = await parseJsonBody<PutAttendanceBody>(request);
    const date = (body.date ?? '').trim();
    const classId = Number(body.classId);
    const records = Array.isArray(body.records) ? body.records : [];

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return errorResponse('Format tanggal absensi tidak valid (YYYY-MM-DD).', 400);
    }
    if (!Number.isInteger(classId) || classId <= 0) {
      return errorResponse('ID kelas tidak valid.', 400);
    }
    if (records.length === 0) {
      return errorResponse('Daftar kehadiran siswa tidak boleh kosong.', 400);
    }

    const now = new Date().toISOString();
    const deleteStmt = db
      .prepare('DELETE FROM attendance WHERE date = ? AND classId = ?')
      .bind(date, classId);

    const insertStmts = records.map((rec) => {
      const studentId = Number(rec.studentId);
      if (!Number.isInteger(studentId) || studentId <= 0) {
        throw new Error('ID siswa pada absensi tidak valid.');
      }
      const status: AttendanceStatus = VALID_STATUSES.includes(rec.status)
        ? rec.status
        : 'Hadir';
      return db
        .prepare(
          `INSERT INTO attendance (date, classId, studentId, status, notes, updatedAt)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .bind(date, classId, studentId, status, (rec.notes ?? '').trim(), rec.updatedAt || now);
    });

    await runInBatches(db, [deleteStmt, ...insertStmts]);

    const saved = await db
      .prepare('SELECT * FROM attendance WHERE date = ? AND classId = ? ORDER BY id ASC')
      .bind(date, classId)
      .all<AttendanceRecord>();

    return jsonResponse({ ok: true, records: saved.results ?? [] });
  } catch (err) {
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal menyimpan absensi ke D1.',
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
    let date = url.searchParams.get('date') ?? '';
    let classId = Number(url.searchParams.get('classId') ?? 0);

    if ((!date || !classId) && request.headers.get('content-type')?.includes('application/json')) {
      const body = await parseJsonBody<{ date?: string; classId?: number }>(request);
      date = body.date ?? date;
      classId = Number(body.classId ?? classId);
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isInteger(classId) || classId <= 0) {
      return errorResponse('Parameter date dan classId wajib valid.', 400);
    }

    await db
      .prepare('DELETE FROM attendance WHERE date = ? AND classId = ?')
      .bind(date, classId)
      .run();

    return jsonResponse({ ok: true, date, classId });
  } catch (err) {
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal mereset absensi di D1.',
      500
    );
  }
};
