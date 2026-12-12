import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  CalendarCheck,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  LogIn,
  LogOut,
  ShieldCheck,
  ShieldOff,
  UserCheck,
} from 'lucide-react';
import type { ParentPortalPayload } from '../db/d1Client';
import { DEFAULT_SETTINGS, loginParentStudent, refreshParentPortalData } from '../db/database';
import type {
  AppSettings,
  AttendanceStatus,
  ParentAuthSession,
  PublicSchoolInfo,
} from '../types/academic';
import { formatDateID } from '../utils/calculations';
import { ParentLeaveForm } from './ParentLeaveForm';

interface ParentPortalStandaloneProps {
  publicInfo: PublicSchoolInfo;
  parentSession: ParentAuthSession | null;
  parentPortalData: ParentPortalPayload | null;
  onLoginSuccess: (payload: ParentPortalPayload & { session: ParentAuthSession }) => void;
  onRefreshPortalData: (payload: ParentPortalPayload) => void;
  onLogout: () => void;
  onExitStandalone: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const ATTENDANCE_BADGE: Record<AttendanceStatus, string> = {
  Hadir: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Izin: 'bg-[#ECE4EB] text-[#6D546E] border-[#D5C6D3]',
  Sakit: 'bg-amber-50 text-amber-800 border-amber-200',
  Alpa: 'bg-red-50 text-red-700 border-red-200',
};

export const ParentPortalStandalone: React.FC<ParentPortalStandaloneProps> = ({
  publicInfo,
  parentSession,
  parentPortalData,
  onLoginSuccess,
  onRefreshPortalData,
  onLogout,
  onExitStandalone,
  onNotify,
}) => {
  const [nis, setNis] = useState('');
  const [credential, setCredential] = useState('');
  const [showCredential, setShowCredential] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState('');

  const isPortalEnabled = publicInfo.parentPortalEnabled !== false;
  const hasGlobalPin = Boolean(publicInfo.hasParentAccessCode);

  const effectiveSettings = useMemo<AppSettings>(
    () => ({
      ...DEFAULT_SETTINGS,
      schoolName: publicInfo.schoolName,
      schoolLevel: publicInfo.schoolLevel,
      schoolAddress: publicInfo.schoolAddress,
      schoolLogo: publicInfo.schoolLogo,
      activeAcademicYear: publicInfo.activeAcademicYear,
      activeSemester: publicInfo.activeSemester,
      onboardingCompleted: publicInfo.onboardingCompleted,
      parentPortalEnabled: publicInfo.parentPortalEnabled,
      autoSyncParentLeave: publicInfo.autoSyncParentLeave,
      parentAccessCode: hasGlobalPin ? 'CONFIGURED' : '',
    }),
    [publicInfo, hasGlobalPin]
  );

  const authenticatedStudent =
    parentSession && parentPortalData?.student?.id === parentSession.studentId
      ? parentPortalData.student
      : null;

  const schoolClass = parentPortalData?.schoolClass ?? null;

  const studentAttendanceHistory = useMemo(() => {
    if (!authenticatedStudent?.id || !parentPortalData) return [];
    return parentPortalData.attendance
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 12);
  }, [parentPortalData, authenticatedStudent]);

  const studentLeaveHistory = useMemo(() => {
    if (!authenticatedStudent?.id || !parentPortalData) return [];
    return parentPortalData.parentLeaves
      .slice()
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 8);
  }, [parentPortalData, authenticatedStudent]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (!isPortalEnabled) {
      setLoginError('Portal Wali Murid sedang dinonaktifkan oleh sekolah.');
      return;
    }

    setLoggingIn(true);
    try {
      const result = await loginParentStudent(nis, credential);
      setNis('');
      setCredential('');
      onLoginSuccess(result);
      onNotify('success', `Selamat datang, Wali Murid dari ${result.session.fullName}.`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'NIS siswa atau kode verifikasi tidak sesuai.';
      setLoginError(msg);
      onNotify('error', msg);
    } finally {
      setLoggingIn(false);
    }
  };

  const handleAfterParentSubmit = async () => {
    if (!authenticatedStudent?.id) return;
    try {
      const refreshed = await refreshParentPortalData(authenticatedStudent.id);
      onRefreshPortalData(refreshed);
    } catch {
      // Non-fatal: submission itself already succeeded
    }
  };

  const handleLogoutClick = () => {
    setLoginError('');
    onLogout();
    onNotify('info', 'Anda telah keluar dari akun Wali Murid.');
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#423243]">
      <header className="border-b border-[#E5DAE4] bg-[#ECE4EB]/80">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            {publicInfo.schoolLogo ? (
              <img
                src={publicInfo.schoolLogo}
                alt="Logo Sekolah"
                referrerPolicy="no-referrer"
                className="h-10 w-10 shrink-0 rounded-xl bg-white object-contain p-1 shadow-xs"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#6D546E] text-white shadow-xs">
                <GraduationCap className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6D546E]">
                Portal Wali Murid · Absensi Kehadiran
              </p>
              <h1 className="truncate font-display text-base sm:text-lg font-extrabold text-[#423243]">
                {publicInfo.schoolName || 'SIAS Sekolah'}
              </h1>
              {publicInfo.schoolAddress && (
                <p className="truncate text-xs text-[#756276]">{publicInfo.schoolAddress}</p>
              )}
            </div>
          </div>

          {authenticatedStudent ? (
            <div className="flex items-center gap-2.5 shrink-0">
              <div className="hidden sm:block text-right">
                <p className="text-xs font-bold text-[#423243]">{authenticatedStudent.fullName}</p>
                <p className="font-mono text-[11px] text-[#756276]">
                  NIS {authenticatedStudent.nis} · {schoolClass?.name || '-'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogoutClick}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onExitStandalone}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#D5C6D3] bg-white px-3.5 py-2 text-xs font-semibold text-[#423243] hover:bg-[#FAF8F5] whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#6D546E]" />
              Login Admin / Guru
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 space-y-6">
        {!authenticatedStudent ? (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mx-auto max-w-md pt-4"
          >
            <div className="rounded-[24px] border border-[#D9CCD7] bg-white p-6 sm:p-8 shadow-xs space-y-6">
              <div className="text-center space-y-2">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ECE4EB] text-[#6D546E]">
                  <KeyRound className="h-6 w-6" />
                </div>
                <h2 className="font-display text-xl font-extrabold text-[#423243]">
                  Login Wali Murid
                </h2>
                <p className="text-xs leading-relaxed text-[#756276]">
                  Masuk menggunakan NIS siswa untuk menginput status kehadiran (Hadir, Izin, Sakit,
                  atau Alpa) khusus untuk putra/putri Anda.
                </p>
              </div>

              {!isPortalEnabled ? (
                <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4 text-center space-y-2">
                  <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-600">
                    <ShieldOff className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-bold text-red-800">Portal Wali Murid Nonaktif</p>
                  <p className="text-xs text-red-700">
                    Saat ini login dan input absen oleh wali murid sedang dinonaktifkan oleh pihak
                    sekolah.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  {loginError && (
                    <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{loginError}</span>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="parent-login-nis"
                      className="mb-1.5 block text-xs font-semibold text-[#574158]"
                    >
                      NIS Siswa <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="parent-login-nis"
                      type="text"
                      value={nis}
                      onChange={(e) => setNis(e.target.value)}
                      placeholder="Contoh: 2025001"
                      autoComplete="username"
                      required
                      className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3.5 py-2.5 font-mono text-sm text-[#423243] placeholder:font-sans placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="parent-login-credential"
                      className="mb-1.5 block text-xs font-semibold text-[#574158]"
                    >
                      {hasGlobalPin ? 'PIN Akses / Kode Verifikasi' : 'Kode Verifikasi Siswa'}{' '}
                      <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="parent-login-credential"
                        type={showCredential ? 'text' : 'password'}
                        value={credential}
                        onChange={(e) => setCredential(e.target.value)}
                        placeholder={
                          hasGlobalPin
                            ? 'Masukkan PIN dari sekolah atau tanggal lahir siswa'
                            : 'Tanggal lahir (DD-MM-YYYY), No. HP Wali, atau NISN'
                        }
                        autoComplete="current-password"
                        required
                        className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] py-2.5 pl-3.5 pr-10 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCredential((prev) => !prev)}
                        aria-label={showCredential ? 'Sembunyikan kode' : 'Tampilkan kode'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#756276] hover:bg-[#ECE4EB]"
                      >
                        {showCredential ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#756276]">
                      {hasGlobalPin
                        ? 'Gunakan PIN Akses Wali Murid yang diberikan sekolah, atau Tanggal Lahir (DD-MM-YYYY) / No. HP Wali / NISN.'
                        : 'Gunakan Tanggal Lahir siswa (contoh: 14-05-2012), No. HP Wali terdaftar, atau NISN.'}
                    </p>
                  </div>

                  <motion.button
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.99 }}
                    type="submit"
                    disabled={loggingIn}
                    className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#6D546E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#574158] disabled:opacity-50"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>{loggingIn ? 'Memverifikasi...' : 'Masuk ke Absensi Siswa'}</span>
                  </motion.button>
                </form>
              )}
            </div>
          </motion.div>
        ) : (
          <>
            <div className="rounded-[22px] border border-[#D9CCD7] bg-[#E5DBE3] p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-[#423243]">
                  Input Absen Kehadiran — {authenticatedStudent.fullName}
                </h2>
                <p className="mt-0.5 text-xs text-[#574158]">
                  Kelas {schoolClass?.name || '-'} · NIS{' '}
                  <span className="font-mono">{authenticatedStudent.nis}</span> · TA{' '}
                  {publicInfo.activeAcademicYear} · Semester {publicInfo.activeSemester}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#6D546E] px-3 py-1 text-xs font-semibold text-white">
                <ShieldCheck className="h-3.5 w-3.5" />
                Akses Terbatas: Input Absen
              </span>
            </div>

            <ParentLeaveForm
              classes={schoolClass ? [schoolClass] : []}
              students={[authenticatedStudent]}
              settings={effectiveSettings}
              lockedStudent={authenticatedStudent}
              allowPresentStatus={true}
              onNotify={onNotify}
              onSubmitted={handleAfterParentSubmit}
            />

            {(studentAttendanceHistory.length > 0 || studentLeaveHistory.length > 0) && (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {studentAttendanceHistory.length > 0 && (
                  <div className="rounded-[22px] border border-[#D9CCD7] bg-white p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <CalendarCheck className="h-4 w-4 text-[#6D546E]" />
                      <h3 className="font-display text-sm font-bold text-[#423243]">
                        Riwayat Kehadiran Tercatat ({studentAttendanceHistory.length})
                      </h3>
                    </div>
                    <div className="divide-y divide-[#F0E8EF]">
                      {studentAttendanceHistory.map((rec) => (
                        <div
                          key={rec.id ?? `${rec.date}-${rec.studentId}`}
                          className="py-2.5 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#423243]">
                              {formatDateID(rec.date)}
                            </p>
                            {rec.notes && (
                              <p className="mt-0.5 text-xs text-[#574158] break-words">
                                {rec.notes}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${ATTENDANCE_BADGE[rec.status]}`}
                            >
                              {rec.status}
                            </span>
                            {rec.source === 'wali-murid' && (
                              <span className="text-[10px] font-medium text-[#756276]">
                                Input Wali Murid
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {studentLeaveHistory.length > 0 && (
                  <div className="rounded-[22px] border border-[#D9CCD7] bg-white p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <UserCheck className="h-4 w-4 text-[#6D546E]" />
                      <h3 className="font-display text-sm font-bold text-[#423243]">
                        Riwayat Laporan Ketidakhadiran ({studentLeaveHistory.length})
                      </h3>
                    </div>
                    <div className="divide-y divide-[#F0E8EF]">
                      {studentLeaveHistory.map((item) => (
                        <div
                          key={item.id ?? `${item.studentId}-${item.createdAt}`}
                          className="py-2.5 flex flex-col gap-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#423243]">
                              {formatDateID(item.startDate)}
                              {item.endDate !== item.startDate
                                ? ` - ${formatDateID(item.endDate)}`
                                : ''}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="rounded-full bg-[#ECE4EB] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D546E]">
                                {item.status}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  item.approvalStatus === 'auto' ||
                                  item.approvalStatus === 'approved'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : item.approvalStatus === 'pending'
                                      ? 'bg-amber-50 text-amber-700'
                                      : 'bg-red-50 text-red-700'
                                }`}
                              >
                                {item.approvalStatus === 'auto'
                                  ? 'Masuk Absensi'
                                  : item.approvalStatus === 'approved'
                                    ? 'Disetujui'
                                    : item.approvalStatus === 'pending'
                                      ? 'Menunggu'
                                      : 'Ditolak'}
                              </span>
                            </div>
                          </div>
                          <p className="text-xs text-[#574158]">{item.reason}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};
