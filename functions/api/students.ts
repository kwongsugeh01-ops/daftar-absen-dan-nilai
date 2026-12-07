import type { Gender, Student } from '../../src/types/academic';
import type { PagesFunction } from '../../src/types/cloudflare-d1';
import {
  ensureD1Tables,
  errorResponse,
  isUniqueConstraintError,
  jsonResponse,
  parseJsonBody,
  requireD1,
} from '../_lib/d1Helpers';

const VALID_GENDERS: Gender[] = ['Laki-laki', 'Perempuan'];

export const onRequestGet: PagesFunction = async ({ env }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  try {
    await ensureD1Tables(db);
    const res = await db.prepare('SELECT * FROM students ORDER BY id ASC').all<Student>();
    return jsonResponse({ ok: true, students: res.results ?? [] });
  } catch (err) {
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal mengambil data siswa.',
      500
    );
  }
};

export const onRequestPost: PagesFunction = async ({ env, request }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  try {
    await ensureD1Tables(db);
    const body = await parseJsonBody<Partial<Student>>(request);

    const nis = (body.nis ?? '').trim();
    const nisn = (body.nisn ?? '').trim();
    const fullName = (body.fullName ?? '').trim();
    const gender = body.gender as Gender;
    const classId = Number(body.classId);
    const academicYear = (body.academicYear ?? '').trim() || '2025/2026';
    const createdAt = body.createdAt || new Date().toISOString();

    if (!nis) return errorResponse('NIS wajib diisi.', 400);
    if (!fullName) return errorResponse('Nama lengkap siswa wajib diisi.', 400);
    if (!VALID_GENDERS.includes(gender)) {
      return errorResponse('Jenis kelamin harus Laki-laki atau Perempuan.', 400);
    }
    if (!Number.isInteger(classId) || classId <= 0) {
      return errorResponse('Pilih kelas yang valid.', 400);
    }

    const clsExists = await db
      .prepare('SELECT id FROM classes WHERE id = ?')
      .bind(classId)
      .first<{ id: number }>();
    if (!clsExists) {
      return errorResponse('Kelas yang dipilih tidak ditemukan.', 400);
    }

    const dupNis = await db
      .prepare('SELECT fullName FROM students WHERE LOWER(nis) = LOWER(?)')
      .bind(nis)
      .first<{ fullName: string }>();
    if (dupNis) {
      return errorResponse(`NIS ${nis} sudah digunakan oleh siswa "${dupNis.fullName}".`, 409);
    }

    if (nisn) {
      const dupNisn = await db
        .prepare('SELECT fullName FROM students WHERE nisn = ?')
        .bind(nisn)
        .first<{ fullName: string }>();
      if (dupNisn) {
        return errorResponse(
          `NISN ${nisn} sudah digunakan oleh siswa "${dupNisn.fullName}".`,
          409
        );
      }
    }

    const insertRes = await db
      .prepare(
        `INSERT INTO students (
          nis, nisn, fullName, gender, birthPlace, birthDate,
          address, parentName, parentPhone, classId, academicYear, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        nis,
        nisn,
        fullName,
        gender,
        (body.birthPlace ?? '').trim(),
        (body.birthDate ?? '').trim(),
        (body.address ?? '').trim(),
        (body.parentName ?? '').trim(),
        (body.parentPhone ?? '').trim(),
        classId,
        academicYear,
        createdAt
      )
      .run();

    const insertedId = insertRes.meta.last_row_id;
    const created = insertedId
      ? await db.prepare('SELECT * FROM students WHERE id = ?').bind(insertedId).first<Student>()
      : await db.prepare('SELECT * FROM students WHERE nis = ?').bind(nis).first<Student>();

    return jsonResponse({ ok: true, student: created }, 201);
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return errorResponse('NIS siswa sudah terdaftar.', 409);
    }
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal menambahkan siswa ke D1.',
      500
    );
  }
};
