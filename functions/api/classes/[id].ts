import type { SchoolClass } from '../../../src/types/academic';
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

export const onRequestPut: PagesFunction = async ({ env, params, request }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  const id = parsePositiveId(params.id);
  if (!id) return errorResponse('ID kelas tidak valid.', 400);

  try {
    await ensureD1Tables(db);
    const body = await parseJsonBody<Partial<SchoolClass>>(request);
    const name = (body.name ?? '').trim();
    const homeroomTeacher = (body.homeroomTeacher ?? '').trim();
    const academicYear = (body.academicYear ?? '').trim();

    if (!name) return errorResponse('Nama kelas wajib diisi.', 400);
    if (!homeroomTeacher) return errorResponse('Nama wali kelas wajib diisi.', 400);
    if (!academicYear) return errorResponse('Tahun ajaran wajib diisi.', 400);

    const dup = await db
      .prepare(
        'SELECT id FROM classes WHERE LOWER(name) = LOWER(?) AND academicYear = ? AND id != ?'
      )
      .bind(name, academicYear, id)
      .first<{ id: number }>();

    if (dup) {
      return errorResponse(
        `Kelas "${name}" pada tahun ajaran ${academicYear} sudah terdaftar.`,
        409
      );
    }

    const res = await db
      .prepare(
        'UPDATE classes SET name = ?, homeroomTeacher = ?, academicYear = ? WHERE id = ?'
      )
      .bind(name, homeroomTeacher, academicYear, id)
      .run();

    if ((res.meta.changes ?? 0) === 0) {
      return errorResponse('Data kelas tidak ditemukan.', 404);
    }

    const updated = await db
      .prepare('SELECT * FROM classes WHERE id = ?')
      .bind(id)
      .first<SchoolClass>();

    return jsonResponse({ ok: true, class: updated });
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return errorResponse('Nama kelas pada tahun ajaran tersebut sudah terdaftar.', 409);
    }
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal memperbarui kelas di D1.',
      500
    );
  }
};

export const onRequestDelete: PagesFunction = async ({ env, params }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  const id = parsePositiveId(params.id);
  if (!id) return errorResponse('ID kelas tidak valid.', 400);

  try {
    await ensureD1Tables(db);
    const childCountRow = await db
      .prepare('SELECT COUNT(*) AS count FROM students WHERE classId = ?')
      .bind(id)
      .first<{ count: number }>();

    const childCount = Number(childCountRow?.count ?? 0);
    if (childCount > 0) {
      return errorResponse(
        `Kelas masih memiliki ${childCount} siswa. Pindahkan atau hapus siswa terlebih dahulu.`,
        409
      );
    }

    const res = await db.prepare('DELETE FROM classes WHERE id = ?').bind(id).run();
    if ((res.meta.changes ?? 0) === 0) {
      return errorResponse('Data kelas tidak ditemukan.', 404);
    }

    return jsonResponse({ ok: true, id });
  } catch (err) {
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal menghapus kelas dari D1.',
      500
    );
  }
};
