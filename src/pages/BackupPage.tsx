import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  DatabaseBackup,
  Download,
  FileJson,
  FileSpreadsheet,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  clearAllAcademicData,
  db,
  restoreFullBackup,
} from '../db/database';
import { getD1ConnectionMode, getStorageMode } from '../db/d1Client';
import type {
  AppSettings,
  AttendanceRecord,
  BackupPayload,
  GradeRecord,
  SchoolClass,
  Student,
} from '../types/academic';
import {
  downloadBackupJSON,
  exportFullBackupExcel,
  parseBackupJSONFile,
  parseFullBackupExcelFile,
} from '../utils/exporters';
import { ConfirmModal } from '../components/ConfirmModal';
import { AnimatedModal, AnimatedSection } from '../components/MotionPrimitives';

interface BackupPageProps {
  classes: SchoolClass[];
  students: Student[];
  attendance: AttendanceRecord[];
  grades: GradeRecord[];
  settings: AppSettings;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onResetFromStart: () => Promise<void>;
}

export const BackupPage: React.FC<BackupPageProps> = ({
  classes,
  students,
  attendance,
  grades,
  settings,
  onNotify,
  onResetFromStart,
}) => {
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const excelInputRef = useRef<HTMLInputElement>(null);

  const [pendingRestore, setPendingRestore] = useState<{
    payload: BackupPayload;
    sourceLabel: string;
  } | null>(null);
  const [restoring, setRestoring] = useState(false);

  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [wipeStep1Open, setWipeStep1Open] = useState(false);
  const [wipeStep2Open, setWipeStep2Open] = useState(false);
  const [wipeConfirmText, setWipeConfirmText] = useState('');
  const [wipeIncludeSettings, setWipeIncludeSettings] = useState(false);
  const [wiping, setWiping] = useState(false);

  const storageMode = getStorageMode();
  const d1ConnectionMode = getD1ConnectionMode();

  const buildPayload = async (): Promise<BackupPayload> => {
    const [allClasses, allStudents, allAttendance, allGrades, allParentLeaves, currentSettings] =
      await Promise.all([
        db.classes.toArray(),
        db.students.toArray(),
        db.attendance.toArray(),
        db.grades.toArray(),
        db.parentLeaves.toArray(),
        db.settings.get('main'),
      ]);
    return {
      app: 'SIAS',
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: currentSettings ?? settings,
      classes: allClasses,
      students: allStudents,
      attendance: allAttendance,
      grades: allGrades,
      parentLeaves: allParentLeaves,
    };
  };

  const handleBackupJSON = async () => {
    try {
      const payload = await buildPayload();
      downloadBackupJSON(payload);
      onNotify('success', 'File backup JSON seluruh data berhasil diunduh.');
    } catch {
      onNotify('error', 'Gagal membuat file backup JSON.');
    }
  };

  const handleExportExcelAll = async () => {
    try {
      const payload = await buildPayload();
      exportFullBackupExcel(payload);
      onNotify('success', 'Seluruh data berhasil diekspor ke file Excel.');
    } catch {
      onNotify('error', 'Gagal mengekspor data ke Excel.');
    }
  };

  const handleSelectJSONRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const payload = await parseBackupJSONFile(file);
      setPendingRestore({ payload, sourceLabel: `JSON (${file.name})` });
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'File JSON backup tidak valid.'
      );
    } finally {
      if (jsonInputRef.current) jsonInputRef.current.value = '';
    }
  };

  const handleSelectExcelRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const payload = await parseFullBackupExcelFile(file, settings);
      setPendingRestore({ payload, sourceLabel: `Excel (${file.name})` });
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'File Excel tidak valid untuk restore.'
      );
    } finally {
      if (excelInputRef.current) excelInputRef.current.value = '';
    }
  };

  const handleExecuteRestore = async () => {
    if (!pendingRestore || restoring) return;
    setRestoring(true);
    try {
      await restoreFullBackup(pendingRestore.payload);
      onNotify(
        'success',
        `Restore data dari ${pendingRestore.sourceLabel} berhasil (${pendingRestore.payload.classes.length} kelas, ${pendingRestore.payload.students.length} siswa).`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal memulihkan data ke database lokal.'
      );
    } finally {
      setRestoring(false);
      setPendingRestore(null);
    }
  };

  const handleExecuteWipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (wipeConfirmText.trim() !== 'HAPUS SEMUA DATA') {
      onNotify('error', 'Ketik "HAPUS SEMUA DATA" persis sesuai instruksi.');
      return;
    }
    setWiping(true);
    try {
      if (wipeIncludeSettings) {
        await onResetFromStart();
      } else {
        await clearAllAcademicData();
        onNotify('success', 'Seluruh data akademik di perangkat ini berhasil dihapus.');
      }
      setWipeStep2Open(false);
      setWipeConfirmText('');
    } catch {
      onNotify('error', 'Gagal menghapus data dari database lokal.');
    } finally {
      setWiping(false);
    }
  };

  const handleConfirmResetFromStart = async () => {
    setResetting(true);
    try {
      await onResetFromStart();
      setResetConfirmOpen(false);
    } catch {
      onNotify('error', 'Gagal mereset aplikasi dari awal.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-5">
      <AnimatedSection>
        <div className="rounded-[22px] border border-[#D9CCD7] bg-[#E5DBE3] p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#6D546E] text-white">
              <DatabaseBackup className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#423243]">
                {storageMode === 'd1'
                  ? d1ConnectionMode === 'secret-api'
                    ? 'Status Penyimpanan: Cloudflare D1 (Secret API) + Cache Lokal (IndexedDB)'
                    : 'Status Penyimpanan: Cloudflare D1 (Binding) + Cache Lokal (IndexedDB)'
                  : 'Status Penyimpanan Lokal (IndexedDB)'}
              </h2>
              <p className="mt-0.5 text-xs text-[#6A576B]">
                {storageMode === 'd1'
                  ? 'Database terhubung aman ke Cloudflare D1 dan disinkronkan otomatis ke IndexedDB lokal browser. Tetap lakukan backup berkala untuk keamanan arsip sekolah.'
                  : 'Seluruh data tersimpan permanen di perangkat ini dan tetap tersedia secara offline. Untuk menghubungkan Cloudflare D1, atur Secrets CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID, dan CLOUDFLARE_API_TOKEN (atau binding DB di Cloudflare Pages).'}
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] p-3.5">
              <p className="text-xs text-[#756276]">Total Kelas</p>
              <p className="mt-1 font-mono text-xl font-bold text-[#423243] tabular-nums">
                {classes.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] p-3.5">
              <p className="text-xs text-[#756276]">Total Siswa</p>
              <p className="mt-1 font-mono text-xl font-bold text-[#423243] tabular-nums">
                {students.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] p-3.5">
              <p className="text-xs text-[#756276]">Catatan Absensi</p>
              <p className="mt-1 font-mono text-xl font-bold text-[#423243] tabular-nums">
                {attendance.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] p-3.5">
              <p className="text-xs text-[#756276]">Data Nilai</p>
              <p className="mt-1 font-mono text-xl font-bold text-[#423243] tabular-nums">
                {grades.length}
              </p>
            </div>
          </div>
        </div>
      </AnimatedSection>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <AnimatedSection delay={0.05}>
          <div className="flex h-full flex-col justify-between rounded-[22px] border border-[#D9CCD7] bg-white p-6 space-y-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <FileJson className="h-5 w-5 text-[#6D546E]" />
                <h3 className="font-display text-base font-bold text-[#423243]">
                  Backup & Restore Format JSON
                </h3>
              </div>
              <p className="text-sm leading-relaxed text-[#756276]">
                Cadangkan seluruh data (pengaturan sekolah, logo, kelas, siswa, absensi, dan nilai)
                ke dalam satu file JSON utuh untuk dipindahkan atau dipulihkan kapan saja.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={handleBackupJSON}
                className="inline-flex items-center gap-2 rounded-full bg-[#6D546E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#574158]"
              >
                <Download className="h-4 w-4" />
                Backup ke JSON
              </motion.button>

              <input
                ref={jsonInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleSelectJSONRestore}
                className="hidden"
                id="restore-json-input"
              />
              <label
                htmlFor="restore-json-input"
                className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-4 py-2 text-xs font-semibold text-[#423243] hover:bg-[#ECE4EB]"
              >
                <Upload className="h-4 w-4 text-[#6D546E]" />
                Restore dari JSON
              </label>
            </div>
          </div>
        </AnimatedSection>

        <AnimatedSection delay={0.1}>
          <div className="flex h-full flex-col justify-between rounded-[22px] border border-[#D9CCD7] bg-white p-6 space-y-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="h-5 w-5 text-emerald-700" />
                <h3 className="font-display text-base font-bold text-[#423243]">
                  Export & Import Lengkap Format Excel (.xlsx)
                </h3>
              </div>
              <p className="text-sm leading-relaxed text-[#756276]">
                Ekspor seluruh tabel basis data ke dalam file Excel multi-sheet (Pengaturan, Kelas,
                Siswa, Absensi, Nilai) yang dapat dibuka di Microsoft Excel maupun diimpor kembali.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={handleExportExcelAll}
                className="inline-flex items-center gap-2 rounded-full bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <Download className="h-4 w-4" />
                Export Semua ke Excel
              </motion.button>

              <input
                ref={excelInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleSelectExcelRestore}
                className="hidden"
                id="restore-excel-input"
              />
              <label
                htmlFor="restore-excel-input"
                className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-4 py-2 text-xs font-semibold text-[#423243] hover:bg-[#ECE4EB]"
              >
                <Upload className="h-4 w-4 text-emerald-700" />
                Import dari Excel
              </label>
            </div>
          </div>
        </AnimatedSection>
      </div>

      <AnimatedSection delay={0.14}>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="flex flex-col justify-between rounded-[22px] border border-[#D9CCD7] bg-white p-6 space-y-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#423243]">
                Reset Aplikasi dari Awal
              </h3>
              <p className="mt-1 text-sm text-[#756276]">
                Mengosongkan seluruh data (kelas, siswa, absensi, nilai, serta identitas sekolah)
                dan mengembalikan aplikasi ke Welcome Screen awal seperti baru pertama kali dibuka.
              </p>
            </div>
            <div>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => setResetConfirmOpen(true)}
                className="inline-flex items-center gap-2 rounded-full border border-[#6D546E] bg-[#FAF8F5] px-4 py-2 text-xs font-semibold text-[#6D546E] hover:bg-[#ECE4EB] whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                Reset dari Awal
              </motion.button>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-[22px] border border-red-200 bg-white p-6 space-y-4">
            <div>
              <h3 className="font-display text-base font-bold text-red-700">
                Hapus Seluruh Data Akademik
              </h3>
              <p className="mt-1 text-sm text-[#756276]">
                Menghapus permanen seluruh data kelas, siswa, absensi, dan nilai dari penyimpanan
                browser. Pastikan Anda sudah melakukan backup terlebih dahulu.
              </p>
            </div>
            <div>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => setWipeStep1Open(true)}
                className="inline-flex items-center gap-2 rounded-full bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap"
              >
                <Trash2 className="h-4 w-4" />
                Hapus Seluruh Data
              </motion.button>
            </div>
          </div>
        </div>
      </AnimatedSection>

      <ConfirmModal
        isOpen={resetConfirmOpen}
        title="Reset Aplikasi dari Awal?"
        description="Seluruh data kelas, siswa, absensi, nilai, serta profil sekolah akan dihapus permanen dan aplikasi akan kembali ke Welcome Screen awal."
        confirmLabel={resetting ? 'Mereset...' : 'Ya, Reset dari Awal'}
        onConfirm={handleConfirmResetFromStart}
        onCancel={() => setResetConfirmOpen(false)}
      />

      <ConfirmModal
        isOpen={!!pendingRestore}
        danger={false}
        title="Pulihkan Data dari Backup?"
        description={
          pendingRestore
            ? `Data saat ini akan diganti dengan isi file ${pendingRestore.sourceLabel}: ${pendingRestore.payload.classes.length} kelas, ${pendingRestore.payload.students.length} siswa, ${pendingRestore.payload.attendance.length} catatan absensi, dan ${pendingRestore.payload.grades.length} data nilai.`
            : ''
        }
        confirmLabel={restoring ? 'Memulihkan...' : 'Ya, Pulihkan Data'}
        onConfirm={handleExecuteRestore}
        onCancel={() => setPendingRestore(null)}
      />

      <ConfirmModal
        isOpen={wipeStep1Open}
        title="Peringatan Penghapusan Total"
        description="Anda akan menghapus seluruh data kelas, siswa, absensi, dan nilai yang tersimpan di browser ini. Data yang dihapus tidak dapat dikembalikan tanpa file backup."
        confirmLabel="Lanjutkan ke Konfirmasi Akhir"
        onConfirm={() => {
          setWipeStep1Open(false);
          setWipeConfirmText('');
          setWipeIncludeSettings(false);
          setWipeStep2Open(true);
        }}
        onCancel={() => setWipeStep1Open(false)}
      />

      <AnimatedModal
        isOpen={wipeStep2Open}
        onClose={() => setWipeStep2Open(false)}
        maxWidthClass="max-w-md"
      >
        <div className="rounded-[22px] border border-red-200 bg-[#FAF8F5] p-6 shadow-xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 text-red-700">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h3 className="font-display text-base font-bold">Konfirmasi Akhir Penghapusan</h3>
            </div>
            <button
              type="button"
              onClick={() => setWipeStep2Open(false)}
              className="rounded-lg p-1 text-[#756276] hover:bg-[#ECE4EB]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleExecuteWipe} className="mt-4 space-y-4">
            <p className="text-sm text-[#574158]">
              Untuk melanjutkan penghapusan permanen, ketik kalimat berikut secara persis:
            </p>
            <div className="rounded-xl bg-[#ECE4EB] px-3 py-2 font-mono text-xs font-bold text-[#423243]">
              HAPUS SEMUA DATA
            </div>
            <input
              type="text"
              value={wipeConfirmText}
              onChange={(e) => setWipeConfirmText(e.target.value)}
              placeholder="Ketik HAPUS SEMUA DATA"
              className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 font-mono text-sm focus:border-red-600 focus:outline-none"
              required
            />

            <label className="flex items-center gap-2 text-xs text-[#574158] cursor-pointer">
              <input
                type="checkbox"
                checked={wipeIncludeSettings}
                onChange={(e) => setWipeIncludeSettings(e.target.checked)}
                className="h-4 w-4 rounded border-[#D5C6D3] text-red-600"
              />
              Reset juga pengaturan sekolah, bobot nilai, dan daftar mata pelajaran ke awal
            </label>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setWipeStep2Open(false)}
                className="rounded-xl border border-[#D5C6D3] bg-white px-4 py-2 text-sm font-medium text-[#423243] hover:bg-[#ECE4EB]/50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={wiping || wipeConfirmText.trim() !== 'HAPUS SEMUA DATA'}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-40"
              >
                {wiping ? 'Menghapus...' : 'Hapus Permanen'}
              </button>
            </div>
          </form>
        </div>
      </AnimatedModal>
    </div>
  );
};
