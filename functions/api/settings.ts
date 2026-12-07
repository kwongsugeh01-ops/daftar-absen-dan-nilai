import type { AppSettings, GradeRecord } from '../../src/types/academic';
import type { PagesFunction } from '../../src/types/cloudflare-d1';
import {
  ensureD1Tables,
  errorResponse,
  jsonResponse,
  parseJsonBody,
  readOrInitSettings,
  requireD1,
  runInBatches,
  upsertSettingsRow,
} from '../_lib/d1Helpers';

interface PutSettingsBody {
  settings?: AppSettings;
  recalculatedGrades?: GradeRecord[];
}

export const onRequestGet: PagesFunction = async ({ env }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  try {
    await ensureD1Tables(db);
    const settings = await readOrInitSettings(db);
    return jsonResponse({ ok: true, settings });
  } catch (err) {
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal mengambil pengaturan dari D1.',
      500
    );
  }
};

export const onRequestPut: PagesFunction = async ({ env, request }) => {
  const db = requireD1(env);
  if (!db) return errorResponse('Binding D1 (DB) tidak ditemukan.', 503);

  try {
    await ensureD1Tables(db);
    const body = await parseJsonBody<PutSettingsBody | AppSettings>(request);
    const payloadSettings: AppSettings | undefined =
      'settings' in body && body.settings ? body.settings : (body as AppSettings);

    if (!payloadSettings || typeof payloadSettings !== 'object') {
      return errorResponse('Payload pengaturan tidak valid.', 400);
    }

    if (payloadSettings.onboardingCompleted && !payloadSettings.schoolName?.trim()) {
      return errorResponse('Nama sekolah wajib diisi.', 400);
    }

    if (payloadSettings.weights) {
      const w = payloadSettings.weights;
      const total =
        Number(w.tugas || 0) +
        Number(w.harian || 0) +
        Number(w.praktik || 0) +
        Number(w.uts || 0) +
        Number(w.uas || 0);
      if (Math.round(total) !== 100) {
        return errorResponse(`Total bobot penilaian harus 100% (saat ini ${total}%).`, 400);
      }
    }

    const savedSettings = await upsertSettingsRow(db, payloadSettings);

    const recalculated =
      'recalculatedGrades' in body && Array.isArray(body.recalculatedGrades)
        ? body.recalculatedGrades
        : [];

    if (recalculated.length > 0) {
      const stmts = recalculated
        .filter((g) => Number.isInteger(g.id) && Number(g.id) > 0)
        .map((g) =>
          db
            .prepare(
              'UPDATE grades SET finalScore = ?, predicate = ?, updatedAt = ? WHERE id = ?'
            )
            .bind(
              Number(g.finalScore),
              String(g.predicate || 'D'),
              g.updatedAt || new Date().toISOString(),
              Number(g.id)
            )
        );
      await runInBatches(db, stmts);
    }

    return jsonResponse({ ok: true, settings: savedSettings });
  } catch (err) {
    return errorResponse(
      err instanceof Error ? err.message : 'Gagal menyimpan pengaturan ke D1.',
      500
    );
  }
};
