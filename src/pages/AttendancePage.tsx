import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  CalendarCheck,
  CheckCheck,
  Edit3,
  RotateCcw,
  Save,
  UserCheck,
  Users,
} from 'lucide-react';
import { resetAttendanceBatch, saveAttendanceBatch } from '../db/database';
import type {
  AttendanceRecord,
  AttendanceSource,
  AttendanceStatus,
  NavigationPage,
  SchoolClass,
  Student,
} from '../types/academic';
import { formatDateID, getTodayISO } from '../utils/calculations';
import { ConfirmModal } from '../components/ConfirmModal';
import { EmptyState } from '../components/EmptyState';
import { AnimatedSection } from '../components/MotionPrimitives';

interface AttendancePageProps {
  classes: SchoolClass[];
  students: Student[];
  attendance: AttendanceRecord[];
  onNavigate: (page: NavigationPage) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

interface DraftEntry {
  status: AttendanceStatus;
  notes: string;
  source?: AttendanceSource;
  parentLeaveId?: number;
}

const STATUS_OPTIONS: { value: AttendanceStatus; activeClass: string }[] = [
  { value: 'Hadir', activeClass: 'bg-emerald-600 text-white border-emerald-600' },
  { value: 'Izin', activeClass: 'bg-[#6D546E] text-white border-[#6D546E]' },
  { value: 'Sakit', activeClass: 'bg-amber-600 text-white border-amber-600' },
  { value: 'Alpa', activeClass: 'bg-red-600 text-white border-red-600' },
];

export const AttendancePage: React.FC<AttendancePageProps> = ({
  classes,
  students,
  attendance,
  onNavigate,
  onNotify,
}) => {
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayISO());
  const [drafts, setDrafts] = useState<Record<number, DraftEntry>>({});
  const [isEditingSaved, setIsEditingSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  useEffect(() => {
    if (!selectedClassId && classes.length > 0 && classes[0].id !== undefined) {
      setSelectedClassId(String(classes[0].id));
    } else if (
      selectedClassId &&
      !classes.some((c) => String(c.id) === selectedClassId)
    ) {
      setSelectedClassId(classes[0]?.id !== undefined ? String(classes[0].id) : '');
    }
  }, [classes, selectedClassId]);

  const classIdNum = Number(selectedClassId);

  const classStudents = useMemo(() => {
    if (!classIdNum) return [];
    return students
      .filter((s) => s.classId === classIdNum)
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
  }, [students, classIdNum]);

  const savedRecordsForDayAndClass = useMemo(() => {
    if (!classIdNum || !selectedDate) return [];
    return attendance.filter(
      (a) => a.classId === classIdNum && a.date === selectedDate
    );
  }, [attendance, classIdNum, selectedDate]);

  const parentAutoCount = useMemo(() => {
    return savedRecordsForDayAndClass.filter((r) => r.source === 'wali-murid').length;
  }, [savedRecordsForDayAndClass]);

  const hasSavedAttendance = useMemo(() => {
    if (savedRecordsForDayAndClass.length === 0) return false;
    if (classStudents.length > 0) {
      const savedStudentIds = new Set(savedRecordsForDayAndClass.map((r) => r.studentId));
      const allCovered = classStudents.every(
        (s) => s.id !== undefined && savedStudentIds.has(s.id)
      );
      if (allCovered) return true;
    }
    return savedRecordsForDayAndClass.some((r) => r.source !== 'wali-murid');
  }, [savedRecordsForDayAndClass, classStudents]);

  useEffect(() => {
    const savedMap = new Map<number, AttendanceRecord>();
    savedRecordsForDayAndClass.forEach((rec) => savedMap.set(rec.studentId, rec));

    const nextDrafts: Record<number, DraftEntry> = {};
    for (const s of classStudents) {
      if (s.id === undefined) continue;
      const existing = savedMap.get(s.id);
      nextDrafts[s.id] = existing
        ? {
            status: existing.status,
            notes: existing.notes || '',
            source: existing.source,
            parentLeaveId: existing.parentLeaveId,
          }
        : { status: 'Hadir', notes: '' };
    }
    setDrafts(nextDrafts);
    setIsEditingSaved(!hasSavedAttendance);
  }, [classStudents, savedRecordsForDayAndClass, hasSavedAttendance]);

  const summary = useMemo(() => {
    let hadir = 0;
    let izin = 0;
    let sakit = 0;
    let alpa = 0;
    for (const s of classStudents) {
      if (s.id === undefined) continue;
      const status = drafts[s.id]?.status ?? 'Hadir';
      if (status === 'Hadir') hadir++;
      else if (status === 'Izin') izin++;
      else if (status === 'Sakit') sakit++;
      else if (status === 'Alpa') alpa++;
    }
    return { hadir, izin, sakit, alpa };
  }, [classStudents, drafts]);

  const updateStudentDraft = (studentId: number, patch: Partial<DraftEntry>) => {
    setDrafts((prev) => ({
      ...prev,
      [studentId]: {
        status: prev[studentId]?.status ?? 'Hadir',
        notes: prev[studentId]?.notes ?? '',
        source:
          patch.status && patch.status === 'Hadir'
            ? 'guru'
            : prev[studentId]?.source,
        parentLeaveId:
          patch.status && patch.status === 'Hadir'
            ? undefined
            : prev[studentId]?.parentLeaveId,
        ...patch,
      },
    }));
  };

  const handleMarkAllPresent = () => {
    setIsEditingSaved(true);
    let preservedParentCount = 0;
    setDrafts((prev) => {
      const updated: Record<number, DraftEntry> = { ...prev };
      for (const s of classStudents) {
        if (s.id === undefined) continue;
        const current = prev[s.id];
        if (current?.source === 'wali-murid' && current.status !== 'Hadir') {
          preservedParentCount++;
          continue;
        }
        updated[s.id] = {
          status: 'Hadir',
          notes: current?.notes ?? '',
          source: 'guru',
        };
      }
      return updated;
    });
    onNotify(
      'info',
      preservedParentCount > 0
        ? `Siswa lainnya ditandai Hadir (${preservedParentCount} laporan izin/sakit dari wali murid tetap dipertahankan). Klik Simpan Absensi untuk menyimpan.`
        : 'Seluruh siswa ditandai Hadir. Klik Simpan Absensi untuk menyimpan.'
    );
  };

  const handleSaveAttendance = async () => {
    if (!classIdNum || !selectedDate || classStudents.length === 0) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const newRecords: AttendanceRecord[] = classStudents
        .filter((s): s is Student & { id: number } => s.id !== undefined)
        .map((s) => ({
          date: selectedDate,
          classId: classIdNum,
          studentId: s.id,
          status: drafts[s.id]?.status ?? 'Hadir',
          notes: (drafts[s.id]?.notes ?? '').trim(),
          source: drafts[s.id]?.source ?? 'guru',
          parentLeaveId: drafts[s.id]?.parentLeaveId,
          updatedAt: now,
        }));

      await saveAttendanceBatch(selectedDate, classIdNum, newRecords);

      setIsEditingSaved(false);
      onNotify(
        'success',
        `Absensi tanggal ${formatDateID(selectedDate)} berhasil disimpan untuk ${classStudents.length} siswa.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menyimpan absensi ke database.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleResetAttendance = async () => {
    if (!classIdNum || !selectedDate) return;
    try {
      await resetAttendanceBatch(selectedDate, classIdNum);

      const resetDrafts: Record<number, DraftEntry> = {};
      for (const s of classStudents) {
        if (s.id !== undefined) {
          resetDrafts[s.id] = { status: 'Hadir', notes: '' };
        }
      }
      setDrafts(resetDrafts);
      setIsEditingSaved(true);
      onNotify('success', `Absensi tanggal ${formatDateID(selectedDate)} berhasil direset.`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal mereset data absensi.'
      );
    } finally {
      setResetConfirmOpen(false);
    }
  };

  if (classes.length === 0) {
    return (
      <EmptyState
        icon={CalendarCheck}
        title="Belum Ada Kelas Terdaftar"
        description="Untuk mencatat absensi harian, buat kelas dan tambahkan siswa terlebih dahulu."
        actionLabel="Buka Manajemen Kelas"
        onAction={() => onNavigate('classes')}
      />
    );
  }

  return (
    <div className="space-y-5">
      <AnimatedSection>
        <div className="rounded-[22px] border border-[#D9CCD7] bg-[#E5DBE3] p-4 space-y-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:w-auto lg:min-w-[440px]">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#574158]">
                  Pilih Kelas
                </label>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm text-[#423243] focus:border-[#6D546E] focus:outline-none"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name} ({c.academicYear})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#574158]">
                  Tanggal Absensi
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm text-[#423243] focus:border-[#6D546E] focus:outline-none"
                />
              </div>
            </div>

            {classStudents.length > 0 && (
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  onClick={handleMarkAllPresent}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-[#423243] hover:bg-white whitespace-nowrap shrink-0"
                >
                  <CheckCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>Semua Hadir</span>
                </button>

                {hasSavedAttendance && !isEditingSaved && (
                  <button
                    type="button"
                    onClick={() => setIsEditingSaved(true)}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-[#8B748C] bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-[#6D546E] hover:bg-white whitespace-nowrap shrink-0"
                  >
                    <Edit3 className="h-4 w-4 shrink-0" />
                    <span>Edit Absensi</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setResetConfirmOpen(true)}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-red-200 bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-4 w-4 shrink-0" />
                  <span>Reset Absensi</span>
                </button>

                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  disabled={saving || (hasSavedAttendance && !isEditingSaved)}
                  onClick={handleSaveAttendance}
                  className="col-span-2 sm:col-span-1 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-[#6D546E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#574158] disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <Save className="h-4 w-4 shrink-0" />
                  <span>{saving ? 'Menyimpan...' : 'Simpan Absensi'}</span>
                </motion.button>
              </div>
            )}
          </div>

          {classStudents.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#D5C6D3] pt-3 text-xs text-[#574158]">
              <div className="flex flex-wrap items-center gap-2">
                {hasSavedAttendance ? (
                  <span className="font-semibold text-emerald-700">
                    Absensi tanggal {formatDateID(selectedDate)} sudah tersimpan
                    {isEditingSaved ? ' (Mode Edit Aktif)' : ' (Klik Edit Absensi untuk mengubah)'}
                  </span>
                ) : (
                  <span className="font-semibold text-amber-700">
                    Belum ada catatan absensi lengkap untuk tanggal {formatDateID(selectedDate)}
                  </span>
                )}
                {parentAutoCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('parent-portal')}
                    className="inline-flex items-center gap-1 rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D546E] hover:bg-white"
                  >
                    <UserCheck className="h-3 w-3" />
                    {parentAutoCount} otomatis dari Wali Murid
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                <span className="text-emerald-700">Hadir: {summary.hadir}</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#6D546E]">Izin: {summary.izin}</span>
                <span aria-hidden="true">·</span>
                <span className="text-amber-700">Sakit: {summary.sakit}</span>
                <span aria-hidden="true">·</span>
                <span className="text-red-700">Alpa: {summary.alpa}</span>
              </div>
            </div>
          )}
        </div>
      </AnimatedSection>

      {classStudents.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Belum Ada Siswa di Kelas Ini"
          description="Tambahkan siswa ke kelas yang dipilih agar daftar hadir dapat diisi."
          actionLabel="Kelola Data Siswa"
          onAction={() => onNavigate('students')}
        />
      ) : (
        <AnimatedSection delay={0.05}>
          {/* Mobile & Tablet Card View — Zero horizontal scroll, all 4 status buttons visible */}
          <div className="space-y-3 lg:hidden">
            {classStudents.map((s, idx) => {
              const sid = s.id!;
              const entry = drafts[sid] ?? { status: 'Hadir', notes: '' };
              const locked = hasSavedAttendance && !isEditingSaved;

              return (
                <motion.div
                  key={sid}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, delay: Math.min(idx * 0.015, 0.18) }}
                  className="rounded-[20px] border border-[#D9CCD7] bg-white p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#423243] break-words">
                        <span className="mr-1.5 font-mono text-xs text-[#8B748C] tabular-nums">
                          {idx + 1}.
                        </span>
                        {s.fullName}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-[#756276] tabular-nums">
                        NIS {s.nis}
                      </p>
                    </div>
                    {entry.source === 'wali-murid' && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#ECE4EB] px-2.5 py-0.5 text-[10px] font-semibold text-[#6D546E]">
                        <UserCheck className="h-3 w-3" />
                        Wali Murid
                      </span>
                    )}
                  </div>

                  {/* All 4 attendance statuses rendered side-by-side in 4 equal columns without horizontal scrolling */}
                  <div
                    className="grid grid-cols-4 gap-1.5 w-full"
                    role="group"
                    aria-label={`Status kehadiran ${s.fullName}`}
                  >
                    {STATUS_OPTIONS.map((opt) => {
                      const active = entry.status === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={locked}
                          onClick={() => updateStudentDraft(sid, { status: opt.value })}
                          aria-pressed={active}
                          className={`flex min-h-[44px] w-full items-center justify-center rounded-xl border px-1 py-2 text-xs font-semibold transition-colors ${
                            active
                              ? opt.activeClass
                              : 'border-[#D5C6D3] bg-[#FAF8F5] text-[#574158] hover:bg-[#ECE4EB]'
                          } ${locked ? 'cursor-not-allowed opacity-75' : ''}`}
                        >
                          {opt.value}
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <input
                      type="text"
                      disabled={locked}
                      value={entry.notes}
                      onChange={(e) => updateStudentDraft(sid, { notes: e.target.value })}
                      placeholder={locked ? 'Tidak ada catatan' : 'Catatan kehadiran (opsional)...'}
                      className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2.5 text-xs text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:bg-white focus:outline-none disabled:opacity-75"
                    />
                  </div>
                </motion.div>
              );
            })}

            {(!hasSavedAttendance || isEditingSaved) && (
              <div className="pt-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveAttendance}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#6D546E] px-5 py-3 text-sm font-semibold text-white hover:bg-[#574158] disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  <span>{saving ? 'Menyimpan...' : 'Simpan Absensi'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Desktop Table View */}
          <div className="hidden lg:block overflow-hidden rounded-[22px] border border-[#D9CCD7] bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E5DAE4] bg-[#ECE4EB]/65 text-xs font-semibold text-[#574158]">
                  <tr>
                    <th className="px-4 py-3.5 w-12">No</th>
                    <th className="px-4 py-3.5 w-28">NIS</th>
                    <th className="px-4 py-3.5">Nama Siswa</th>
                    <th className="px-4 py-3.5">Status Kehadiran</th>
                    <th className="px-4 py-3.5 min-w-[220px]">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E8EF]">
                  {classStudents.map((s, idx) => {
                    const sid = s.id!;
                    const entry = drafts[sid] ?? { status: 'Hadir', notes: '' };
                    const locked = hasSavedAttendance && !isEditingSaved;

                    return (
                      <motion.tr
                        key={sid}
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.16, delay: Math.min(idx * 0.015, 0.2) }}
                        className="hover:bg-[#FAF8F5]"
                      >
                        <td className="px-4 py-3 text-[#756276] tabular-nums">{idx + 1}</td>
                        <td className="px-4 py-3 font-mono text-xs text-[#756276] tabular-nums">
                          {s.nis}
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#423243]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{s.fullName}</span>
                            {entry.source === 'wali-murid' && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#ECE4EB] px-2 py-0.5 text-[10px] font-semibold text-[#6D546E]">
                                <UserCheck className="h-3 w-3" />
                                Otomatis Wali Murid
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="inline-flex rounded-full border border-[#D5C6D3] bg-[#FAF8F5] p-1 gap-1">
                            {STATUS_OPTIONS.map((opt) => {
                              const active = entry.status === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  disabled={locked}
                                  onClick={() => updateStudentDraft(sid, { status: opt.value })}
                                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                    active
                                      ? opt.activeClass
                                      : 'border-transparent bg-transparent text-[#574158] hover:bg-[#ECE4EB]'
                                  } ${locked ? 'cursor-not-allowed opacity-75' : ''}`}
                                >
                                  {opt.value}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="text"
                            disabled={locked}
                            value={entry.notes}
                            onChange={(e) => updateStudentDraft(sid, { notes: e.target.value })}
                            placeholder={locked ? '-' : 'Tambahkan catatan...'}
                            className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-1.5 text-xs text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:outline-none disabled:bg-[#FAF8F5] disabled:text-[#8E7A8F]"
                          />
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </AnimatedSection>
      )}

      <ConfirmModal
        isOpen={resetConfirmOpen}
        title="Reset Absensi Tanggal Ini?"
        description={`Data absensi kelas yang dipilih pada tanggal ${formatDateID(selectedDate)} akan dihapus/dikosongkan dan dikembalikan ke pilihan awal.`}
        confirmLabel="Ya, Reset Absensi"
        onConfirm={handleResetAttendance}
        onCancel={() => setResetConfirmOpen(false)}
      />
    </div>
  );
};
