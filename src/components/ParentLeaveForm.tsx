import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  FileText,
  Lock,
  Phone,
  Search,
  Send,
  ShieldOff,
  User,
  UserCheck,
} from 'lucide-react';
import { submitParentLeaveRequest } from '../db/database';
import type {
  AppSettings,
  AttendanceStatus,
  ParentLeaveRequest,
  SchoolClass,
  Student,
} from '../types/academic';
import { formatDateID, getTodayISO } from '../utils/calculations';

interface ParentLeaveFormProps {
  classes: SchoolClass[];
  students: Student[];
  settings: AppSettings;
  lockedStudent?: Student | null;
  allowPresentStatus?: boolean;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onSubmitted?: (result: {
    parentLeave: ParentLeaveRequest | null;
    autoSynced: boolean;
    appliedDatesCount: number;
  }) => void;
}

const ATTENDANCE_STATUS_OPTIONS: {
  value: AttendanceStatus;
  title: string;
  desc: string;
  activeClass: string;
}[] = [
  {
    value: 'Hadir',
    title: 'Hadir',
    desc: 'Siswa hadir mengikuti pembelajaran hari ini',
    activeClass: 'border-emerald-600 bg-emerald-600 text-white shadow-xs',
  },
  {
    value: 'Izin',
    title: 'Izin',
    desc: 'Keperluan keluarga, acara, atau izin resmi lainnya',
    activeClass: 'border-[#6D546E] bg-[#6D546E] text-white shadow-xs',
  },
  {
    value: 'Sakit',
    title: 'Sakit',
    desc: 'Kurang sehat / perlu beristirahat atau berobat',
    activeClass: 'border-amber-600 bg-amber-600 text-white shadow-xs',
  },
  {
    value: 'Alpa',
    title: 'Alpa / Lainnya',
    desc: 'Tidak dapat hadir di luar kategori izin & sakit',
    activeClass: 'border-red-600 bg-red-600 text-white shadow-xs',
  },
];

const LEAVE_QUICK_REASONS = [
  'Sakit demam, perlu istirahat di rumah',
  'Batuk / flu dan periksa ke dokter',
  'Menghadiri acara keluarga',
  'Keperluan keluarga mendadak',
];

const PRESENT_QUICK_REASONS = [
  'Hadir tepat waktu mengikuti pelajaran',
  'Hadir dan diantarkan wali murid',
  'Hadir mengikuti kegiatan sekolah penuh',
];

export const ParentLeaveForm: React.FC<ParentLeaveFormProps> = ({
  classes,
  students,
  settings,
  lockedStudent = null,
  allowPresentStatus = false,
  onNotify,
  onSubmitted,
}) => {
  const isPortalEnabled = settings.parentPortalEnabled !== false;
  const isAutoSync = settings.autoSyncParentLeave !== false;

  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [studentQuery, setStudentQuery] = useState<string>('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [status, setStatus] = useState<AttendanceStatus>(allowPresentStatus ? 'Hadir' : 'Izin');
  const [startDate, setStartDate] = useState<string>(getTodayISO());
  const [endDate, setEndDate] = useState<string>(getTodayISO());
  const [reason, setReason] = useState<string>('');
  const [parentName, setParentName] = useState<string>('');
  const [parentPhone, setParentPhone] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<{
    studentName: string;
    className: string;
    submittedStatus: AttendanceStatus;
    startDate: string;
    endDate: string;
    reason: string;
    parentLeave: ParentLeaveRequest | null;
    autoSynced: boolean;
    appliedDatesCount: number;
  } | null>(null);

  const statusOptions = useMemo(
    () =>
      allowPresentStatus
        ? ATTENDANCE_STATUS_OPTIONS
        : ATTENDANCE_STATUS_OPTIONS.filter((opt) => opt.value !== 'Hadir'),
    [allowPresentStatus]
  );

  const classMap = useMemo(() => {
    const map = new Map<number, SchoolClass>();
    classes.forEach((c) => {
      if (c.id !== undefined) map.set(c.id, c);
    });
    return map;
  }, [classes]);

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return students
      .filter((s) => {
        if (classFilter !== 'ALL' && String(s.classId) !== classFilter) return false;
        if (!q) return true;
        return (
          s.fullName.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          (s.parentName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
  }, [students, classFilter, studentQuery]);

  const selectedStudent = useMemo(() => {
    if (lockedStudent) return lockedStudent;
    const sid = Number(selectedStudentId);
    if (!sid) return null;
    return students.find((s) => s.id === sid) ?? null;
  }, [lockedStudent, students, selectedStudentId]);

  useEffect(() => {
    if (selectedStudent) {
      setParentName(selectedStudent.parentName || '');
      setParentPhone(selectedStudent.parentPhone || '');
    }
  }, [selectedStudent]);

  const daysCount = useMemo(() => {
    if (!startDate || !endDate) return 0;
    const s = new Date(`${startDate}T00:00:00`);
    const e = new Date(`${endDate}T00:00:00`);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return 0;
    return Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  }, [startDate, endDate]);

  const handleStartDateChange = (val: string) => {
    setStartDate(val);
    if (!endDate || endDate < val) {
      setEndDate(val);
    }
  };

  const handleResetForm = () => {
    setLastResult(null);
    setReason('');
    setStatus(allowPresentStatus ? 'Hadir' : 'Izin');
    setStartDate(getTodayISO());
    setEndDate(getTodayISO());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPortalEnabled) {
      onNotify('error', 'Fitur Wali Murid sedang dinonaktifkan oleh sekolah.');
      return;
    }
    if (!selectedStudent || !selectedStudent.id) {
      onNotify('error', 'Silakan pilih nama siswa terlebih dahulu.');
      return;
    }
    if (!startDate || !endDate || daysCount <= 0) {
      onNotify('error', 'Rentang tanggal kehadiran tidak valid.');
      return;
    }
    if (daysCount > 60) {
      onNotify('error', 'Maksimal rentang tanggal dalam satu pengiriman adalah 60 hari.');
      return;
    }
    if (status !== 'Hadir' && !reason.trim()) {
      onNotify('error', 'Keterangan ketidakhadiran wajib diisi.');
      return;
    }

    const cleanReason =
      reason.trim() || (status === 'Hadir' ? 'Hadir (dilaporkan wali murid)' : '');

    setSubmitting(true);
    try {
      const res = await submitParentLeaveRequest({
        studentId: selectedStudent.id,
        classId: selectedStudent.classId,
        status,
        startDate,
        endDate,
        reason: cleanReason,
        parentName: parentName.trim(),
        parentPhone: parentPhone.trim(),
      });

      const clsName = classMap.get(selectedStudent.classId)?.name || '-';
      setLastResult({
        studentName: selectedStudent.fullName,
        className: clsName,
        submittedStatus: status,
        startDate,
        endDate,
        reason: cleanReason,
        ...res,
      });

      onNotify(
        'success',
        res.autoSynced
          ? `Absensi ${status} untuk ${selectedStudent.fullName} otomatis masuk ke Absensi Harian.`
          : `Laporan ${status} untuk ${selectedStudent.fullName} berhasil dikirim dan menunggu verifikasi guru.`
      );
      onSubmitted?.(res);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menyimpan data absensi siswa.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!isPortalEnabled) {
    return (
      <div className="rounded-[24px] border border-[#D9CCD7] bg-white p-8 text-center shadow-xs">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#ECE4EB] text-[#6D546E]">
          <ShieldOff className="h-7 w-7" />
        </div>
        <h3 className="mt-4 font-display text-lg font-bold text-[#423243]">
          Fitur Portal Wali Murid Sedang Nonaktif
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#756276]">
          Saat ini pihak sekolah menonaktifkan input absensi dan izin dari wali murid. Hubungi pihak
          sekolah atau operator jika layanan perlu diaktifkan kembali.
        </p>
      </div>
    );
  }

  if (!lockedStudent && students.length === 0) {
    return (
      <div className="rounded-[24px] border border-[#D9CCD7] bg-white p-8 text-center shadow-xs">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#ECE4EB] text-[#6D546E]">
          <AlertCircle className="h-7 w-7" />
        </div>
        <h3 className="mt-4 font-display text-lg font-bold text-[#423243]">
          Belum Ada Data Siswa Terdaftar
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#756276]">
          Data kelas dan siswa belum tersedia. Tambahkan data siswa terlebih dahulu agar wali murid
          dapat mengirimkan laporan kehadiran.
        </p>
      </div>
    );
  }

  if (lastResult) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-[24px] border border-emerald-200 bg-white p-6 sm:p-8 shadow-xs space-y-5"
      >
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div>
            <h3 className="font-display text-lg font-bold text-[#423243]">
              {lastResult.submittedStatus === 'Hadir'
                ? 'Kehadiran Siswa Tercatat'
                : 'Laporan Ketidakhadiran Terkirim'}
            </h3>
            <p className="mt-1 text-sm text-[#574158]">
              {lastResult.autoSynced
                ? `Status ${lastResult.submittedStatus} beserta keterangan telah otomatis tercatat di daftar Absensi Harian sekolah (${lastResult.appliedDatesCount} hari).`
                : 'Laporan berhasil dicatat dan sedang menunggu konfirmasi dari guru/operator sebelum masuk ke absensi.'}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5DAE4] bg-[#FAF8F5] p-4 text-sm space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-[#423243]">
              {lastResult.studentName} · Kelas {lastResult.className}
            </span>
            <span className="rounded-full bg-[#ECE4EB] px-3 py-0.5 text-xs font-semibold text-[#6D546E]">
              {lastResult.submittedStatus}
            </span>
          </div>
          <p className="text-xs text-[#756276]">
            Tanggal:{' '}
            <span className="font-semibold text-[#423243]">
              {formatDateID(lastResult.startDate)}
              {lastResult.endDate !== lastResult.startDate
                ? ` s/d ${formatDateID(lastResult.endDate)}`
                : ''}
            </span>
          </p>
          {lastResult.reason && (
            <p className="text-xs text-[#574158]">
              Keterangan: <span className="italic">"{lastResult.reason}"</span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={handleResetForm}
            className="inline-flex items-center gap-2 rounded-full bg-[#6D546E] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#574158]"
          >
            {allowPresentStatus ? 'Input Absen Lagi' : 'Kirim Laporan Lainnya'}
          </button>
        </div>
      </motion.div>
    );
  }

  const quickPresets = status === 'Hadir' ? PRESENT_QUICK_REASONS : LEAVE_QUICK_REASONS;

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-[24px] border border-[#D9CCD7] bg-white p-5 sm:p-7 shadow-xs space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5DAE4] pb-4">
        <div>
          <h3 className="font-display text-base sm:text-lg font-bold text-[#423243]">
            {allowPresentStatus
              ? 'Form Input Absen Kehadiran Siswa'
              : 'Form Pemberitahuan Ketidakhadiran Siswa'}
          </h3>
          <p className="mt-0.5 text-xs text-[#756276]">
            {isAutoSync
              ? 'Data kehadiran yang dikirim otomatis tercatat ke Absensi Harian sekolah.'
              : 'Status Hadir langsung tercatat, sedangkan Izin/Sakit/Alpa menunggu verifikasi guru.'}
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
            isAutoSync
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              : 'bg-amber-50 text-amber-700 border border-amber-200'
          }`}
        >
          <UserCheck className="h-3.5 w-3.5" />
          {isAutoSync ? 'Otomatis Masuk Absensi' : 'Perlu Verifikasi Guru'}
        </span>
      </div>

      {/* Step 1: Data Siswa */}
      {lockedStudent ? (
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#8B748C]">
            1. Siswa Terautentikasi
          </p>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D5C6D3] bg-[#ECE4EB]/65 px-4 py-3 text-xs text-[#423243]">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#6D546E] text-white">
                <Lock className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#423243]">{lockedStudent.fullName}</p>
                <p className="font-mono text-[11px] text-[#574158]">NIS {lockedStudent.nis}</p>
              </div>
            </div>
            <div className="text-right text-[#574158]">
              <p className="font-semibold text-[#423243]">
                Kelas {classMap.get(lockedStudent.classId)?.name || '-'}
              </p>
              <p className="text-[11px]">
                Wali Kelas: {classMap.get(lockedStudent.classId)?.homeroomTeacher || '-'}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-[#8B748C]">
            1. Pilih Data Siswa
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#574158]">
                Filter Kelas
              </label>
              <select
                value={classFilter}
                onChange={(e) => {
                  setClassFilter(e.target.value);
                  setSelectedStudentId('');
                }}
                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2.5 text-sm text-[#423243] focus:border-[#6D546E] focus:outline-none"
              >
                <option value="ALL">Semua Kelas</option>
                {classes.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#574158]">
                Cari Nama Siswa / NIS
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B748C]" />
                <input
                  type="text"
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  placeholder="Ketik nama siswa atau nomor NIS..."
                  className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] py-2.5 pl-9 pr-3 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#574158]">
              Nama Siswa <span className="text-red-500">*</span>
            </label>
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              required
              className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2.5 text-sm text-[#423243] focus:border-[#6D546E] focus:bg-white focus:outline-none"
            >
              <option value="">
                {filteredStudents.length > 0
                  ? `-- Pilih Siswa (${filteredStudents.length} tersedia) --`
                  : '-- Tidak ada siswa yang cocok --'}
              </option>
              {filteredStudents.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.fullName} — NIS {s.nis} ({classMap.get(s.classId)?.name || '-'})
                </option>
              ))}
            </select>
          </div>

          {selectedStudent && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5DAE4] bg-[#ECE4EB]/55 px-4 py-2.5 text-xs text-[#423243]">
              <div>
                <span className="font-bold">{selectedStudent.fullName}</span>
                <span className="mx-2 text-[#8B748C]">·</span>
                <span className="font-mono">NIS {selectedStudent.nis}</span>
              </div>
              <div className="text-[#574158]">
                Kelas:{' '}
                <span className="font-semibold">
                  {classMap.get(selectedStudent.classId)?.name || '-'}
                </span>{' '}
                ({classMap.get(selectedStudent.classId)?.homeroomTeacher || 'Wali Kelas'})
              </div>
            </div>
          )}
        </div>
      )}

      {/* Step 2: Status Kehadiran */}
      <div className="space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-[#8B748C]">
          2. Pilih Status Kehadiran <span className="text-red-500">*</span>
        </p>
        <div
          className={`grid grid-cols-1 gap-3 ${
            statusOptions.length === 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'
          }`}
        >
          {statusOptions.map((opt) => {
            const active = status === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatus(opt.value)}
                aria-pressed={active}
                className={`flex flex-col items-start rounded-2xl border p-4 text-left transition-colors ${
                  active
                    ? opt.activeClass
                    : 'border-[#D5C6D3] bg-[#FAF8F5] text-[#423243] hover:bg-[#ECE4EB]/60'
                }`}
              >
                <span className="font-display text-sm font-bold">{opt.title}</span>
                <span
                  className={`mt-1 text-xs leading-snug ${
                    active ? 'text-white/90' : 'text-[#756276]'
                  }`}
                >
                  {opt.desc}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 3: Tanggal & Keterangan */}
      <div className="space-y-4">
        <p className="text-xs font-bold uppercase tracking-wider text-[#8B748C]">
          3. Tanggal & Keterangan
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#574158]">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#6D546E]" />
                {status === 'Hadir' ? 'Tanggal Kehadiran' : 'Tanggal Mulai Tidak Masuk'}{' '}
                <span className="text-red-500">*</span>
              </span>
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => handleStartDateChange(e.target.value)}
              required
              className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2.5 text-sm text-[#423243] focus:border-[#6D546E] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#574158]">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#6D546E]" />
                Sampai Tanggal <span className="text-red-500">*</span>
              </span>
            </label>
            <input
              type="date"
              min={startDate}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              required
              className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2.5 text-sm text-[#423243] focus:border-[#6D546E] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {daysCount > 0 && (
          <p className="text-xs font-medium text-[#6D546E]">
            Durasi tercatat:{' '}
            <span className="font-bold">
              {daysCount} hari ({formatDateID(startDate)}
              {endDate !== startDate ? ` – ${formatDateID(endDate)}` : ''})
            </span>
          </p>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#574158]">
            <span className="inline-flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-[#6D546E]" />
              {status === 'Hadir' ? (
                <span>Keterangan Kehadiran (Opsional)</span>
              ) : (
                <span>
                  Keterangan Ketidakhadiran <span className="text-red-500">*</span>
                </span>
              )}
            </span>
          </label>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {quickPresets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setReason(preset)}
                className="rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-1 text-[11px] font-medium text-[#574158] hover:bg-[#ECE4EB]"
              >
                + {preset}
              </button>
            ))}
          </div>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              status === 'Hadir'
                ? 'Catatan tambahan kehadiran (opsional, misalnya: hadir tepat waktu)...'
                : 'Tuliskan alasan/keterangan siswa tidak masuk (contoh: Sakit demam sejak semalam, izin menghadiri pernikahan keluarga, dll)...'
            }
            required={status !== 'Hadir'}
            className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Step 4: Identitas Wali Murid */}
      <div className="space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-[#8B748C]">
          4. Identitas Wali Murid (Pelapor)
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#574158]">
              <span className="inline-flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-[#6D546E]" />
                Nama Wali Murid
              </span>
            </label>
            <input
              type="text"
              value={parentName}
              onChange={(e) => setParentName(e.target.value)}
              placeholder="Nama orang tua / wali murid"
              className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2.5 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#574158]">
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-[#6D546E]" />
                No. HP / WhatsApp (Opsional)
              </span>
            </label>
            <input
              type="tel"
              value={parentPhone}
              onChange={(e) => setParentPhone(e.target.value)}
              placeholder="08xxxxxxxxxx"
              className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2.5 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col-reverse gap-3 border-t border-[#E5DAE4] pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-[#756276]">
          {status === 'Hadir' || isAutoSync
            ? 'Setelah dikirim, status & keterangan langsung masuk ke Absensi Harian.'
            : 'Setelah dikirim, laporan akan diperiksa oleh guru/wali kelas.'}
        </p>

        <motion.button
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.99 }}
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#6D546E] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#574158] disabled:opacity-50 whitespace-nowrap"
        >
          <Send className="h-4 w-4" />
          <span>
            {submitting
              ? 'Menyimpan...'
              : allowPresentStatus
                ? 'Simpan Absensi Kehadiran'
                : 'Kirim Laporan Ketidakhadiran'}
          </span>
        </motion.button>
      </div>
    </form>
  );
};
