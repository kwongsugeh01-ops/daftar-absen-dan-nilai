import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  KeyRound,
  Save,
  Search,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  deleteParentLeaveRecord,
  toggleParentPortalSettings,
  updateParentLeaveApproval,
} from '../db/database';
import type {
  AppSettings,
  NavigationPage,
  ParentLeaveApprovalStatus,
  ParentLeaveRequest,
  ParentLeaveStatus,
  SchoolClass,
  Student,
} from '../types/academic';
import { formatDateID, getTodayISO } from '../utils/calculations';
import { ConfirmModal } from '../components/ConfirmModal';
import { EmptyState } from '../components/EmptyState';
import { AnimatedSection } from '../components/MotionPrimitives';
import { ParentLeaveForm } from '../components/ParentLeaveForm';

interface ParentPortalPageProps {
  classes: SchoolClass[];
  students: Student[];
  parentLeaves: ParentLeaveRequest[];
  settings: AppSettings;
  onNavigate: (page: NavigationPage) => void;
  onOpenStandalone: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

type PortalTab = 'list' | 'form';

const STATUS_BADGE: Record<ParentLeaveStatus, string> = {
  Izin: 'bg-[#ECE4EB] text-[#6D546E] border-[#D5C6D3]',
  Sakit: 'bg-amber-50 text-amber-800 border-amber-200',
  Alpa: 'bg-red-50 text-red-700 border-red-200',
};

const APPROVAL_META: Record<
  ParentLeaveApprovalStatus,
  { label: string; badgeClass: string }
> = {
  auto: {
    label: 'Otomatis Masuk Absensi',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  approved: {
    label: 'Disetujui · Masuk Absensi',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  pending: {
    label: 'Menunggu Verifikasi',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  rejected: {
    label: 'Ditolak',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
  },
};

export const ParentPortalPage: React.FC<ParentPortalPageProps> = ({
  classes,
  students,
  parentLeaves,
  settings,
  onNavigate,
  onOpenStandalone,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<PortalTab>('list');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ParentLeaveStatus>('ALL');
  const [approvalFilter, setApprovalFilter] = useState<'ALL' | 'pending' | 'synced' | 'rejected'>(
    'ALL'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [togglingSetting, setTogglingSetting] = useState(false);
  const [accessCodeInput, setAccessCodeInput] = useState(settings.parentAccessCode ?? '');
  const [savingCode, setSavingCode] = useState(false);
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ParentLeaveRequest | null>(null);

  useEffect(() => {
    setAccessCodeInput(settings.parentAccessCode ?? '');
  }, [settings.parentAccessCode]);

  const isPortalEnabled = settings.parentPortalEnabled !== false;
  const isAutoSync = settings.autoSyncParentLeave !== false;
  const todayISO = getTodayISO();

  const studentMap = useMemo(() => {
    const map = new Map<number, Student>();
    students.forEach((s) => {
      if (s.id !== undefined) map.set(s.id, s);
    });
    return map;
  }, [students]);

  const classMap = useMemo(() => {
    const map = new Map<number, SchoolClass>();
    classes.forEach((c) => {
      if (c.id !== undefined) map.set(c.id, c);
    });
    return map;
  }, [classes]);

  const stats = useMemo(() => {
    const total = parentLeaves.length;
    const synced = parentLeaves.filter(
      (l) => l.approvalStatus === 'auto' || l.approvalStatus === 'approved'
    ).length;
    const pending = parentLeaves.filter((l) => l.approvalStatus === 'pending').length;
    const today = parentLeaves.filter(
      (l) => l.startDate <= todayISO && l.endDate >= todayISO
    ).length;
    return { total, synced, pending, today };
  }, [parentLeaves, todayISO]);

  const filteredLeaves = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return parentLeaves
      .filter((item) => {
        if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
        if (approvalFilter === 'pending' && item.approvalStatus !== 'pending') return false;
        if (
          approvalFilter === 'synced' &&
          item.approvalStatus !== 'auto' &&
          item.approvalStatus !== 'approved'
        ) {
          return false;
        }
        if (approvalFilter === 'rejected' && item.approvalStatus !== 'rejected') return false;

        if (!q) return true;
        const st = studentMap.get(item.studentId);
        const cls = classMap.get(item.classId);
        return (
          (st?.fullName || '').toLowerCase().includes(q) ||
          (st?.nis || '').toLowerCase().includes(q) ||
          (cls?.name || '').toLowerCase().includes(q) ||
          item.reason.toLowerCase().includes(q) ||
          item.parentName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [parentLeaves, statusFilter, approvalFilter, searchQuery, studentMap, classMap]);

  const handleTogglePortal = async () => {
    if (togglingSetting) return;
    setTogglingSetting(true);
    try {
      const next = !isPortalEnabled;
      await toggleParentPortalSettings({ parentPortalEnabled: next });
      onNotify(
        'success',
        next
          ? 'Fitur Wali Murid diaktifkan. Wali murid kini dapat mengirim laporan ketidakhadiran.'
          : 'Fitur Wali Murid dinonaktifkan.'
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengubah pengaturan.');
    } finally {
      setTogglingSetting(false);
    }
  };

  const handleToggleAutoSync = async () => {
    if (togglingSetting) return;
    setTogglingSetting(true);
    try {
      const next = !isAutoSync;
      await toggleParentPortalSettings({ autoSyncParentLeave: next });
      onNotify(
        'success',
        next
          ? 'Otomatis masuk ke Absensi Harian diaktifkan.'
          : 'Otomatis masuk ke Absensi dinonaktifkan. Laporan wali murid akan menunggu verifikasi guru.'
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengubah pengaturan.');
    } finally {
      setTogglingSetting(false);
    }
  };

  const handleSaveAccessCode = async () => {
    if (savingCode) return;
    setSavingCode(true);
    try {
      const cleanCode = accessCodeInput.trim();
      await toggleParentPortalSettings({ parentAccessCode: cleanCode });
      onNotify(
        'success',
        cleanCode
          ? 'PIN akses login Wali Murid berhasil disimpan.'
          : 'PIN akses dikosongkan. Login wali murid menggunakan Tanggal Lahir / No. HP Wali / NISN.'
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan PIN akses.');
    } finally {
      setSavingCode(false);
    }
  };

  const handleCopyPortalLink = async () => {
    const portalUrl = `${window.location.origin}/?portal=wali-murid`;
    try {
      await navigator.clipboard.writeText(portalUrl);
      onNotify('success', 'Link Login Portal Wali Murid berhasil disalin ke clipboard.');
    } catch {
      onNotify('info', `Link Login Portal Wali Murid: ${portalUrl}`);
    }
  };

  const handleApproval = async (id: number, action: 'approve' | 'reject') => {
    setProcessingId(id);
    try {
      await updateParentLeaveApproval(id, action);
      onNotify(
        'success',
        action === 'approve'
          ? 'Laporan disetujui dan otomatis dimasukkan ke Absensi Harian.'
          : 'Laporan ketidakhadiran ditandai ditolak.'
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memproses laporan.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.id) return;
    try {
      await deleteParentLeaveRecord(deleteTarget.id);
      onNotify('success', 'Riwayat laporan wali murid berhasil dihapus.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus laporan.');
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Control Banner: Aktif / Nonaktif & Portal Link */}
      <AnimatedSection>
        <div className="rounded-[22px] border border-[#D9CCD7] bg-[#E5DBE3] p-5 space-y-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-[#6D546E]" />
                <h2 className="font-display text-base font-bold text-[#423243]">
                  Pengaturan & Portal Izin Wali Murid
                </h2>
              </div>
              <p className="text-xs text-[#574158] max-w-2xl">
                Wali murid dapat mengirimkan pemberitahuan ketika siswa tidak masuk (Izin, Sakit,
                atau Alpa) beserta keterangannya agar otomatis tercatat ke aplikasi absensi.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyPortalLink}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-4 py-2 text-xs font-semibold text-[#423243] hover:bg-white whitespace-nowrap"
              >
                <Copy className="h-3.5 w-3.5 text-[#6D546E]" />
                Salin Link Login Wali Murid
              </button>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={onOpenStandalone}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#6D546E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#574158] whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Buka Login Wali Murid
              </motion.button>
            </div>
          </div>

          {/* 2 Toggle Switches */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] px-4 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-[#423243]">Fitur Wali Murid</p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      isPortalEnabled
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {isPortalEnabled ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#756276]">
                  Aktifkan atau nonaktifkan akses laporan ketidakhadiran oleh wali murid.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isPortalEnabled}
                aria-label="Aktifkan Fitur Wali Murid"
                disabled={togglingSetting}
                onClick={handleTogglePortal}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none disabled:opacity-60 ${
                  isPortalEnabled ? 'bg-[#6D546E]' : 'bg-[#C9B9C7]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                    isPortalEnabled ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] px-4 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-[#423243]">Otomatis Masuk Absensi</p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      isAutoSync && isPortalEnabled
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {isAutoSync ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#756276]">
                  {isAutoSync
                    ? 'Izin/Sakit/Alpa + keterangan dari wali murid langsung tercatat di Absensi Harian.'
                    : 'Laporan masuk ke daftar tunggu untuk disetujui guru sebelum masuk absensi.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isAutoSync}
                aria-label="Otomatis Masuk Absensi"
                disabled={togglingSetting || !isPortalEnabled}
                onClick={handleToggleAutoSync}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
                  isAutoSync ? 'bg-emerald-600' : 'bg-[#C9B9C7]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                    isAutoSync ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* PIN / Kode Akses Login Wali Murid */}
          <div className="flex flex-col gap-3 rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#6D546E]" />
                <p className="text-sm font-bold text-[#423243]">
                  PIN / Kode Akses Login Wali Murid (Opsional)
                </p>
              </div>
              <p className="mt-0.5 text-xs text-[#756276]">
                Wali murid login memakai <span className="font-semibold">NIS Siswa</span> + PIN ini
                (atau Tanggal Lahir / No. HP Wali / NISN) dan hanya dapat menginput absensi siswa.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                type="text"
                value={accessCodeInput}
                onChange={(e) => setAccessCodeInput(e.target.value)}
                placeholder="Kosongkan atau isi PIN..."
                className="w-44 rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-xs text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:outline-none"
              />
              <button
                type="button"
                disabled={savingCode}
                onClick={handleSaveAccessCode}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#6D546E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#574158] disabled:opacity-50 whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5" />
                {savingCode ? 'Menyimpan...' : 'Simpan PIN'}
              </button>
            </div>
          </div>
        </div>
      </AnimatedSection>

      {/* KPI Strip */}
      <AnimatedSection delay={0.04}>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-[20px] border border-[#D9CCD7] bg-white p-4">
            <p className="text-xs font-medium text-[#756276]">Total Laporan Masuk</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#423243] tabular-nums">
              {stats.total}
            </p>
          </div>
          <div className="rounded-[20px] border border-[#D9CCD7] bg-white p-4">
            <p className="text-xs font-medium text-[#756276]">Masuk ke Absensi</p>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              {stats.synced}
            </p>
          </div>
          <div className="rounded-[20px] border border-[#D9CCD7] bg-white p-4">
            <p className="text-xs font-medium text-[#756276]">Menunggu Verifikasi</p>
            <p className="mt-1 font-mono text-2xl font-bold text-amber-600 tabular-nums">
              {stats.pending}
            </p>
          </div>
          <div className="rounded-[20px] border border-[#D9CCD7] bg-white p-4">
            <p className="text-xs font-medium text-[#756276]">Berlaku Hari Ini</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#6D546E] tabular-nums">
              {stats.today}
            </p>
          </div>
        </div>
      </AnimatedSection>

      {/* Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-[#D5C6D3] bg-[#ECE4EB]/60 p-1 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('list')}
            className={`relative rounded-full px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'list'
                ? 'bg-[#6D546E] text-white shadow-xs'
                : 'text-[#574158] hover:text-[#423243]'
            }`}
          >
            Daftar Laporan Wali Murid ({parentLeaves.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('form')}
            className={`relative rounded-full px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'form'
                ? 'bg-[#6D546E] text-white shadow-xs'
                : 'text-[#574158] hover:text-[#423243]'
            }`}
          >
            Input Laporan Wali Murid
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('attendance')}
          className="text-xs font-semibold text-[#6D546E] hover:text-[#423243] underline underline-offset-4"
        >
          Buka Absensi Harian →
        </button>
      </div>

      {activeTab === 'form' ? (
        <AnimatedSection delay={0.05}>
          <ParentLeaveForm
            classes={classes}
            students={students}
            settings={settings}
            onNotify={onNotify}
          />
        </AnimatedSection>
      ) : (
        <AnimatedSection delay={0.05}>
          <div className="space-y-4">
            {/* Filters */}
            <div className="grid grid-cols-1 gap-3 rounded-[20px] border border-[#D9CCD7] bg-white p-4 sm:grid-cols-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B748C]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama siswa, NIS, atau keterangan..."
                  className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] py-2 pl-9 pr-3 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:outline-none"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ParentLeaveStatus)}
                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm text-[#423243] focus:border-[#6D546E] focus:outline-none"
              >
                <option value="ALL">Semua Status (Izin, Sakit, Alpa)</option>
                <option value="Izin">Izin</option>
                <option value="Sakit">Sakit</option>
                <option value="Alpa">Alpa</option>
              </select>

              <select
                value={approvalFilter}
                onChange={(e) =>
                  setApprovalFilter(
                    e.target.value as 'ALL' | 'pending' | 'synced' | 'rejected'
                  )
                }
                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm text-[#423243] focus:border-[#6D546E] focus:outline-none"
              >
                <option value="ALL">Semua Status Sinkronisasi</option>
                <option value="synced">Sudah Masuk Absensi</option>
                <option value="pending">Menunggu Verifikasi</option>
                <option value="rejected">Ditolak</option>
              </select>
            </div>

            {filteredLeaves.length === 0 ? (
              <EmptyState
                icon={UserCheck}
                title="Belum Ada Laporan Wali Murid"
                description={
                  parentLeaves.length === 0
                    ? 'Saat wali murid mengirimkan pemberitahuan Izin, Sakit, atau Alpa beserta keterangannya, data akan muncul di sini.'
                    : 'Tidak ada laporan yang sesuai dengan filter pencarian saat ini.'
                }
                actionLabel={
                  parentLeaves.length === 0 ? 'Buat Laporan Ketidakhadiran' : undefined
                }
                onAction={parentLeaves.length === 0 ? () => setActiveTab('form') : undefined}
              />
            ) : (
              <div className="space-y-3">
                {filteredLeaves.map((item) => {
                  const st = studentMap.get(item.studentId);
                  const cls = classMap.get(item.classId);
                  const approvalMeta = APPROVAL_META[item.approvalStatus];
                  const isBusy = processingId === item.id;

                  return (
                    <div
                      key={item.id ?? `${item.studentId}-${item.createdAt}`}
                      className="rounded-[20px] border border-[#D9CCD7] bg-white p-4 sm:p-5 shadow-xs space-y-3"
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-sm sm:text-base font-bold text-[#423243]">
                              {st?.fullName || `Siswa #${item.studentId}`}
                            </h3>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_BADGE[item.status]}`}
                            >
                              {item.status}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${approvalMeta.badgeClass}`}
                            >
                              {item.approvalStatus === 'pending' ? (
                                <Clock className="h-3 w-3" />
                              ) : item.approvalStatus === 'rejected' ? (
                                <XCircle className="h-3 w-3" />
                              ) : (
                                <CheckCircle2 className="h-3 w-3" />
                              )}
                              {approvalMeta.label}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#756276]">
                            NIS <span className="font-mono">{st?.nis || '-'}</span> · Kelas{' '}
                            <span className="font-semibold text-[#423243]">
                              {cls?.name || '-'}
                            </span>{' '}
                            · Tanggal:{' '}
                            <span className="font-semibold text-[#423243]">
                              {formatDateID(item.startDate)}
                              {item.endDate !== item.startDate
                                ? ` s/d ${formatDateID(item.endDate)}`
                                : ''}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {item.approvalStatus === 'pending' && item.id !== undefined && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleApproval(item.id!, 'approve')}
                                className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Masukkan ke Absensi
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleApproval(item.id!, 'reject')}
                                className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                              >
                                Tolak
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            aria-label="Hapus riwayat laporan"
                            className="rounded-xl p-2 text-[#8E7A8F] hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] px-4 py-3 text-xs text-[#423243]">
                        <p className="font-semibold text-[#6D546E]">Keterangan Wali Murid:</p>
                        <p className="mt-1 text-sm leading-relaxed">{item.reason}</p>
                        {(item.parentName || item.parentPhone) && (
                          <p className="mt-2 text-[11px] text-[#756276]">
                            Pelapor: <span className="font-semibold">{item.parentName || '-'}</span>
                            {item.parentPhone ? ` · HP/WA: ${item.parentPhone}` : ''}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </AnimatedSection>
      )}

      <ConfirmModal
        isOpen={!!deleteTarget}
        title="Hapus Riwayat Laporan Wali Murid?"
        description="Riwayat laporan ini akan dihapus dari daftar Portal Wali Murid. Data absensi yang sudah tercatat di Absensi Harian tetap tersimpan."
        confirmLabel="Ya, Hapus"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
