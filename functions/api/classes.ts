import type { SchoolClass } from '../../src/types/academic';
import type { PagesFunction } from '../../src/types/cloudflare-d1';
import {
  ensureD1Tables,
  errorResponse,
  isUniqueConstraintError,
  jsonResponse,
  parseJsonBody,
  requireD1,
} from '../_lib/d1Helpers';

export const onRequestGet: PagesFunction = async ({ env }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  try {
    await ensureD1Tables(db);
    const res = await db.prepare('SELECT * FROM classes ORDER BY id ASC').all<SchoolClass>();
    return jsonResponse({ ok: true, classes: res.results ?? [] });
  } catch (err) {
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal mengambil data kelas.',
      500
    );
  }
};

export const onRequestPost: PagesFunction = async ({ env, request }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  try {
    await ensureD1Tables(db);
    const body = await parseJsonBody<Partial<SchoolClass>>(request);
    const name = (body.name ?? '').trim();
    const homeroomTeacher = (body.homeroomTeacher ?? '').trim();
    const academicYear = (body.academicYear ?? '').trim();
    const createdAt = body.createdAt || new Date().toISOString();

    if (!name) return errorResponse('Nama kelas wajib diisi.', 400);
    if (!homeroomTeacher) return errorResponse('Nama wali kelas wajib diisi.', 400);
    if (!academicYear) return errorResponse('Tahun ajaran wajib diisi.', 400);

    const existing = await db
      .prepare('SELECT id FROM classes WHERE LOWER(name) = LOWER(?) AND academicYear = ?')
      .bind(name, academicYear)
      .first<{ id: number }>();

    if (existing) {
      return errorResponse(
        `Kelas "${name}" pada tahun ajaran ${academicYear} sudah terdaftar.`,
        409
      );
    }

    const insertRes = await db
      .prepare(
        'INSERT INTO classes (name, homeroomTeacher, academicYear, createdAt) VALUES (?, ?, ?, ?)'
      )
      .bind(name, homeroomTeacher, academicYear, createdAt)
      .run();

    const insertedId = insertRes.meta.last_row_id;
    const created = insertedId
      ? await db.prepare('SELECT * FROM classes WHERE id = ?').bind(insertedId).first<SchoolClass>()
      : await db
          .prepare('SELECT * FROM classes WHERE name = ? AND academicYear = ?')
          .bind(name, academicYear)
          .first<SchoolClass>();

    return jsonResponse({ ok: true, class: created }, 201);
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return errorResponse('Nama kelas pada tahun ajaran tersebut sudah terdaftar.', 409);
    }
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal menambahkan kelas ke D1.',
      500
    );
  }
};
