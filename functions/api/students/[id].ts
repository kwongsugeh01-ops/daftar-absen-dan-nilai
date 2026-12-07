import type { Gender, Student } from '../../../src/types/academic';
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

const VALID_GENDERS: Gender[] = ['Laki-laki', 'Perempuan'];

export const onRequestPut: PagesFunction = async ({ env, params, request }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  const id = parsePositiveId(params.id);
  if (!id) return errorResponse('ID siswa tidak valid.', 400);

  try {
    await ensureD1Tables(db);
    const existing = await db
      .prepare('SELECT * FROM students WHERE id = ?')
      .bind(id)
      .first<Student>();
    if (!existing) {
      return errorResponse('Data siswa tidak ditemukan.', 404);
    }

    const body = await parseJsonBody<Partial<Student>>(request);
    const nis = (body.nis ?? '').trim();
    const nisn = (body.nisn ?? '').trim();
    const fullName = (body.fullName ?? '').trim();
    const gender = body.gender as Gender;
    const classId = Number(body.classId);
    const academicYear = (body.academicYear ?? '').trim() || existing.academicYear || '2025/2026';

    if (!nis) return errorResponse('NIS wajib diisi.', 400);
    if (!fullName) return errorResponse('Nama lengkap siswa wajib diisi.', 400);
    if (!VALID_GENDERS.includes(gender)) {
      return errorResponse('Jenis kelamin tidak valid.', 400);
    }
    if (!Number.isInteger(classId) || classId <= 0) {
      return errorResponse('Pilih kelas yang valid.', 400);
    }

    const dupNis = await db
      .prepare('SELECT fullName FROM students WHERE LOWER(nis) = LOWER(?) AND id != ?')
      .bind(nis, id)
      .first<{ fullName: string }>();
    if (dupNis) {
      return errorResponse(`NIS ${nis} sudah digunakan oleh siswa "${dupNis.fullName}".`, 409);
    }

    if (nisn) {
      const dupNisn = await db
        .prepare('SELECT fullName FROM students WHERE nisn = ? AND id != ?')
        .bind(nisn, id)
        .first<{ fullName: string }>();
      if (dupNisn) {
        return errorResponse(
          `NISN ${nisn} sudah digunakan oleh siswa "${dupNisn.fullName}".`,
          409
        );
      }
    }

    const stmts = [
      db
        .prepare(
          `UPDATE students SET
            nis = ?, nisn = ?, fullName = ?, gender = ?,
            birthPlace = ?, birthDate = ?, address = ?,
            parentName = ?, parentPhone = ?, classId = ?, academicYear = ?
          WHERE id = ?`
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
          id
        ),
    ];

    if (existing.classId !== classId) {
      stmts.push(
        db.prepare('UPDATE attendance SET classId = ? WHERE studentId = ?').bind(classId, id),
        db.prepare('UPDATE grades SET classId = ? WHERE studentId = ?').bind(classId, id)
      );
    }

    await db.batch(stmts);

    const updated = await db
      .prepare('SELECT * FROM students WHERE id = ?')
      .bind(id)
      .first<Student>();

    return jsonResponse({ ok: true, student: updated });
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return errorResponse('NIS siswa sudah terdaftar.', 409);
    }
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal memperbarui data siswa di D1.',
      500
    );
  }
};

export const onRequestDelete: PagesFunction = async ({ env, params }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  const id = parsePositiveId(params.id);
  if (!id) return errorResponse('ID siswa tidak valid.', 400);

  try {
    await ensureD1Tables(db);
    const existing = await db
      .prepare('SELECT id FROM students WHERE id = ?')
      .bind(id)
      .first<{ id: number }>();
    if (!existing) {
      return errorResponse('Data siswa tidak ditemukan.', 404);
    }

    await db.batch([
      db.prepare('DELETE FROM attendance WHERE studentId = ?').bind(id),
      db.prepare('DELETE FROM grades WHERE studentId = ?').bind(id),
      db.prepare('DELETE FROM students WHERE id = ?').bind(id),
    ]);

    return jsonResponse({ ok: true, id });
  } catch (err) {
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal menghapus data siswa dari D1.',
      500
    );
  }
};
