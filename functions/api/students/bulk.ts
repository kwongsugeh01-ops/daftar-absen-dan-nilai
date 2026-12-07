import type { Gender, Student } from '../../../src/types/academic';
import type { PagesFunction } from '../../../src/types/cloudflare-d1';
import {
  ensureD1Tables,
  errorResponse,
  isUniqueConstraintError,
  jsonResponse,
  parseJsonBody,
  requireD1,
  runInBatches,
} from '../../_lib/d1Helpers';

interface BulkStudentsBody {
  students?: Array<Omit<Student, 'id'>>;
}

const VALID_GENDERS: Gender[] = ['Laki-laki', 'Perempuan'];

export const onRequestPost: PagesFunction = async ({ env, request }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  try {
    await ensureD1Tables(db);
    const body = await parseJsonBody<BulkStudentsBody>(request);
    const rows = Array.isArray(body.students) ? body.students : [];

    if (rows.length === 0) {
      return errorResponse('Tidak ada data siswa yang dikirim untuk diimpor.', 400);
    }

    const now = new Date().toISOString();
    const cleanRows: Array<Omit<Student, 'id'>> = [];
    const seenNis = new Set<string>();

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const nis = (r.nis ?? '').trim();
      const fullName = (r.fullName ?? '').trim();
      const gender: Gender = VALID_GENDERS.includes(r.gender) ? r.gender : 'Laki-laki';
      const classId = Number(r.classId);

      if (!nis || !fullName || !Number.isInteger(classId) || classId <= 0) {
        return errorResponse(
          `Baris ke-${i + 1} tidak valid: NIS, Nama Lengkap, dan Kelas wajib diisi.`,
          400
        );
      }
      if (seenNis.has(nis.toLowerCase())) {
        return errorResponse(`Duplikat NIS "${nis}" dalam file impor.`, 400);
      }
      seenNis.add(nis.toLowerCase());

      cleanRows.push({
        nis,
        nisn: (r.nisn ?? '').trim(),
        fullName,
        gender,
        birthPlace: (r.birthPlace ?? '').trim(),
        birthDate: (r.birthDate ?? '').trim(),
        address: (r.address ?? '').trim(),
        parentName: (r.parentName ?? '').trim(),
        parentPhone: (r.parentPhone ?? '').trim(),
        classId,
        academicYear: (r.academicYear ?? '').trim() || '2025/2026',
        createdAt: r.createdAt || now,
      });
    }

    const stmts = cleanRows.map((s) =>
      db
        .prepare(
          `INSERT INTO students (
            nis, nisn, fullName, gender, birthPlace, birthDate,
            address, parentName, parentPhone, classId, academicYear, createdAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          s.nis,
          s.nisn,
          s.fullName,
          s.gender,
          s.birthPlace,
          s.birthDate,
          s.address,
          s.parentName,
          s.parentPhone,
          s.classId,
          s.academicYear,
          s.createdAt
        )
    );

    await runInBatches(db, stmts);

    const insertedStudents: Student[] = [];
    const nisList = cleanRows.map((r) => r.nis);
    const chunkSize = 50;
    for (let i = 0; i < nisList.length; i += chunkSize) {
      const chunk = nisList.slice(i, i + chunkSize);
      const placeholders = chunk.map(() => '?').join(',');
      const res = await db
        .prepare(`SELECT * FROM students WHERE nis IN (${placeholders}) ORDER BY id ASC`)
        .bind(...chunk)
        .all<Student>();
      if (res.results) {
        insertedStudents.push(...res.results);
      }
    }

    return jsonResponse({ ok: true, students: insertedStudents }, 201);
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return errorResponse('Sebagian NIS sudah terdaftar di database.', 409);
    }
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal mengimpor data siswa ke D1.',
      500
    );
  }
};
