import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarCheck,
  Check,
  Eye,
  EyeOff,
  FileSpreadsheet,
  GraduationCap,
  KeyRound,
  Lock,
  LogIn,
  MapPin,
  School,
  ShieldCheck,
  Upload,
  User,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  claimAdminCredentials,
  completeOnboardingSetup,
  loginAdminUser,
  restoreOnboardingBackup,
} from '../db/database';
import type {
  AdminAuthSession,
  PublicSchoolInfo,
  SchoolLevel,
} from '../types/academic';
import { parseBackupJSONFile } from '../utils/exporters';

export type WelcomeStep = 1 | 2 | 3;
type AuthChoice = 'login' | 'signup';

interface WelcomeScreenProps {
  publicInfo: PublicSchoolInfo;
  initialStep?: WelcomeStep;
  onAuthenticated: (session: AdminAuthSession) => Promise<void>;
  onRefreshPublicInfo: () => Promise<PublicSchoolInfo>;
  onOpenParentPortal: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const SCHOOL_LEVELS: {
  value: SchoolLevel;
  label: string;
  subtitle: string;
  placeholderName: string;
}[] = [
  {
    value: 'PAUD',
    label: 'PAUD',
    subtitle: 'TK · KB · RA',
    placeholderName: 'Contoh: PAUD Tunas Harapan',
  },
  {
    value: 'SD',
    label: 'SD',
    subtitle: 'Sekolah Dasar / MI',
    placeholderName: 'Contoh: SD Negeri 01 Nusantara',
  },
  {
    value: 'SMP',
    label: 'SMP',
    subtitle: 'Menengah Pertama / MTs',
    placeholderName: 'Contoh: SMP Negeri 1 Harapan',
  },
  {
    value: 'SMA',
    label: 'SMA',
    subtitle: 'SMA · SMK · MA',
    placeholderName: 'Contoh: SMA Negeri 1 Merdeka',
  },
];

const STEPS_META: { step: WelcomeStep; title: string }[] = [
  { step: 1, title: '01. Pengenalan' },
  { step: 2, title: '02. Keunggulan' },
  { step: 3, title: '03. Masuk atau Daftar' },
];

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  publicInfo,
  initialStep = 1,
  onAuthenticated,
  onRefreshPublicInfo,
  onOpenParentPortal,
  onNotify,
}) => {
  const [step, setStep] = useState<WelcomeStep>(initialStep);
  const [authChoice, setAuthChoice] = useState<AuthChoice>(() =>
    publicInfo.onboardingCompleted && publicInfo.adminConfigured ? 'login' : 'signup'
  );

  // Sign Up / Onboarding state
  const [schoolLevel, setSchoolLevel] = useState<SchoolLevel | ''>(
    publicInfo.schoolLevel ?? ''
  );
  const [schoolName, setSchoolName] = useState('');
  const [schoolAddress, setSchoolAddress] = useState('');
  const [signupUsername, setSignupUsername] = useState(
    publicInfo.adminUsername?.trim() || 'admin'
  );
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);

  // Login state
  const [loginUsername, setLoginUsername] = useState(
    publicInfo.adminUsername?.trim() || 'admin'
  );
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setStep(initialStep);
  }, [initialStep]);

  useEffect(() => {
    if (publicInfo.adminUsername?.trim()) {
      setLoginUsername(publicInfo.adminUsername.trim());
      setSignupUsername(publicInfo.adminUsername.trim());
    } else if (!publicInfo.onboardingCompleted) {
      setLoginUsername('admin');
      setSignupUsername('admin');
    }
    if (publicInfo.onboardingCompleted && publicInfo.adminConfigured) {
      setAuthChoice('login');
    } else if (!publicInfo.onboardingCompleted) {
      setAuthChoice('signup');
    }
  }, [publicInfo.adminUsername, publicInfo.onboardingCompleted, publicInfo.adminConfigured]);

  const activeLevelMeta =
    SCHOOL_LEVELS.find((item) => item.value === schoolLevel) ?? null;

  const goToStep = (next: WelcomeStep) => {
    setError('');
    setStep(next);
  };

  const handleSelectAuthChoice = (choice: AuthChoice) => {
    setError('');
    setAuthChoice(choice);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanUser = loginUsername.trim();
    if (cleanUser.length < 3) {
      setError('Username minimal 3 karakter.');
      return;
    }
    if (!loginPassword) {
      setError('Password wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const session = await loginAdminUser(cleanUser, loginPassword);
      setLoginPassword('');
      await onAuthenticated(session);
      onNotify('success', `Login berhasil. Selamat datang, ${session.username}!`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Username atau password Admin / Guru tidak sesuai.';
      setError(msg);
      onNotify('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Case 1: School already registered, claiming first Admin/Guru credentials
    if (publicInfo.onboardingCompleted) {
      if (publicInfo.adminConfigured) {
        setAuthChoice('login');
        return;
      }

      const cleanUser = signupUsername.trim();
      if (cleanUser.length < 3) {
        setError('Username minimal 3 karakter.');
        return;
      }
      if (signupPassword.length < 6) {
        setError('Password minimal 6 karakter.');
        return;
      }
      if (signupPassword !== signupConfirmPassword) {
        setError('Konfirmasi password tidak cocok.');
        return;
      }

      setSubmitting(true);
      try {
        const session = await claimAdminCredentials(cleanUser, signupPassword);
        setSignupPassword('');
        setSignupConfirmPassword('');
        await onAuthenticated(session);
        onNotify(
          'success',
          `Akun Admin / Guru (${session.username}) berhasil dibuat. Selamat datang!`
        );
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Gagal membuat akun Admin / Guru.';
        setError(msg);
        onNotify('error', msg);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Case 2: Brand new school registration + initial admin credential setup
    const cleanName = schoolName.trim();
    const cleanAddress = schoolAddress.trim();
    const cleanUser = signupUsername.trim();

    if (!schoolLevel) {
      setError('Silakan pilih jenjang pendidikan (PAUD, SD, SMP, atau SMA) terlebih dahulu.');
      return;
    }
    if (!cleanName) {
      setError('Nama sekolah wajib diisi.');
      return;
    }
    if (!cleanAddress) {
      setError('Alamat sekolah wajib diisi.');
      return;
    }
    if (!publicInfo.adminConfigured) {
      if (cleanUser.length < 3) {
        setError('Username Admin / Guru minimal 3 karakter.');
        return;
      }
      if (signupPassword.length < 6) {
        setError('Password minimal 6 karakter.');
        return;
      }
      if (signupPassword !== signupConfirmPassword) {
        setError('Konfirmasi password tidak cocok.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const saved = await completeOnboardingSetup({
        schoolName: cleanName,
        schoolLevel,
        schoolAddress: cleanAddress,
      });

      if (!publicInfo.adminConfigured) {
        const session = await claimAdminCredentials(cleanUser, signupPassword);
        setSignupPassword('');
        setSignupConfirmPassword('');
        await onAuthenticated(session);
        onNotify(
          'success',
          `Pendaftaran ${saved.schoolName} selesai! Selamat datang, ${session.username}.`
        );
      } else {
        await onRefreshPublicInfo();
        setAuthChoice('login');
        onNotify(
          'success',
          `Sekolah ${saved.schoolName} terdaftar! Silakan login menggunakan passcode admin server.`
        );
      }
    } catch (err) {
      await onRefreshPublicInfo().catch(() => {});
      const msg =
        err instanceof Error ? err.message : 'Gagal menyelesaikan pendaftaran sekolah.';
      setError(msg);
      onNotify('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setSubmitting(true);
    try {
      const payload = await parseBackupJSONFile(file);
      await restoreOnboardingBackup(payload);
      const updatedInfo = await onRefreshPublicInfo();
      setStep(3);
      setAuthChoice(updatedInfo.adminConfigured ? 'login' : 'signup');
      onNotify(
        'success',
        `Data sekolah "${payload.settings?.schoolName || 'SIAS'}" berhasil dipulihkan.`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'File backup JSON tidak valid.';
      setError(msg);
      onNotify('error', msg);
    } finally {
      setSubmitting(false);
      if (restoreInputRef.current) restoreInputRef.current.value = '';
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#423243] flex flex-col justify-between px-4 py-6 sm:px-8 lg:px-12">
      {/* Top Bar */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-8 border-b border-[#E5DAE4] pb-4">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#6D546E] text-white">
            <GraduationCap className="h-5 w-5" />
          </div>
          <span className="font-display text-lg font-extrabold tracking-tight text-[#423243]">
            SIAS<span className="text-[#8B748C]">.</span>
          </span>
        </div>

        {/* Interactive Step Switcher */}
        <nav aria-label="Tahap Pengenalan" className="hidden md:flex items-center gap-2">
          {STEPS_META.map((item) => {
            const active = step === item.step;
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => goToStep(item.step)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#ECE4EB] text-[#423243]'
                    : 'text-[#756276] hover:text-[#423243]'
                }`}
              >
                {item.title}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {step < 3 ? (
            <button
              type="button"
              onClick={() => goToStep(3)}
              className="rounded-lg border border-[#D5C6D3] bg-white px-4 py-2 text-xs font-semibold text-[#423243] hover:bg-[#ECE4EB] transition-colors whitespace-nowrap shrink-0"
            >
              Lewati ke Masuk / Daftar
            </button>
          ) : publicInfo.onboardingCompleted && publicInfo.parentPortalEnabled ? (
            <button
              type="button"
              onClick={onOpenParentPortal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5C6D3] bg-white px-4 py-2 text-xs font-semibold text-[#423243] hover:bg-[#ECE4EB] transition-colors whitespace-nowrap shrink-0"
            >
              <UserCheck className="h-3.5 w-3.5 text-[#6D546E]" />
              <span>Portal Wali Murid</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => goToStep(1)}
              className="rounded-lg border border-[#D5C6D3] bg-white px-4 py-2 text-xs font-semibold text-[#423243] hover:bg-[#ECE4EB] transition-colors whitespace-nowrap shrink-0"
            >
              Lihat Pengenalan
            </button>
          )}
        </div>
      </header>

      {/* Main Centered Multi-Page Content */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center py-8 sm:py-10">
        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.section
              key="welcome-step-1"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="grid w-full grid-cols-1 items-stretch gap-6 lg:grid-cols-12"
            >
              {/* Left Editorial Hero */}
              <div className="lg:col-span-7 flex flex-col justify-between rounded-[24px] border border-[#D9CCD7] bg-white p-7 sm:p-10">
                <div className="space-y-5">
                  <p className="text-xs font-semibold text-[#756276]">
                    Halaman 1 dari 3 · Sistem Informasi Akademik Siswa
                  </p>

                  <h1 className="font-display text-3xl sm:text-4xl font-extrabold leading-tight tracking-tight text-[#423243] [text-wrap:balance]">
                    Administrasi Kelas, Absensi, Nilai, dan Rapor Sekolah dalam Satu Tempat
                  </h1>

                  <p className="max-w-2xl text-[15px] leading-relaxed text-[#574158]">
                    Kelola seluruh aktivitas akademik sekolah mulai dari jenjang PAUD, SD, SMP,
                    hingga SMA secara terstruktur. Dirancang agar guru dan operator dapat bekerja
                    cepat tanpa alur yang rumit.
                  </p>

                  {publicInfo.onboardingCompleted && (
                    <div className="border-t border-[#E5DAE4] pt-4 text-xs text-[#574158] space-y-1">
                      <p className="font-semibold text-[#423243]">
                        Sekolah Terdaftar: {publicInfo.schoolName}
                      </p>
                      <p className="text-[#756276]">
                        {publicInfo.schoolLevel ? `Jenjang ${publicInfo.schoolLevel} · ` : ''}
                        TA {publicInfo.activeAcademicYear} · Semester {publicInfo.activeSemester}
                      </p>
                    </div>
                  )}
                </div>

                <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#E5DAE4] pt-6">
                  <p className="text-xs text-[#756276]">
                    Siap digunakan online maupun offline di perangkat sekolah.
                  </p>
                  <button
                    type="button"
                    onClick={() => goToStep(2)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#6D546E] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#574158] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Lanjut</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Right Domain Visual Overview */}
              <div className="lg:col-span-5 flex flex-col justify-between rounded-[24px] border border-[#D9CCD7] bg-[#ECE4EB] p-7 sm:p-9">
                <div className="space-y-4">
                  <p className="text-xs font-semibold text-[#6D546E]">
                    Cakupan Jenjang & Modul Utama
                  </p>
                  <h2 className="font-display text-xl font-bold text-[#423243] [text-wrap:balance]">
                    Dirancang untuk Operasional Harian Sekolah
                  </h2>

                  <div className="divide-y divide-[#D5C6D3] border-y border-[#D5C6D3]">
                    <div className="flex items-start gap-3 py-3.5">
                      <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[#6D546E]" />
                      <div>
                        <p className="text-sm font-bold text-[#423243]">
                          Manajemen Kelas & Data Siswa
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#574158]">
                          Atur rombongan belajar, wali kelas, serta impor daftar siswa massal dari
                          Excel.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 py-3.5">
                      <CalendarCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#6D546E]" />
                      <div>
                        <p className="text-sm font-bold text-[#423243]">
                          Absensi Harian & Rekap Otomatis
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#574158]">
                          Pencatatan Hadir, Izin, Sakit, dan Alpa lengkap dengan persentase
                          kehadiran siswa.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 py-3.5">
                      <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-[#6D546E]" />
                      <div>
                        <p className="text-sm font-bold text-[#423243]">
                          Penilaian Bobot & Rapor Cetak
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#574158]">
                          Hitung nilai akhir berdasarkan bobot sekolah dan cetak rapor resmi format
                          PDF atau Excel.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-between text-xs text-[#574158]">
                  <span>4 Jenjang Pendidikan</span>
                  <span className="font-mono font-semibold text-[#423243] tabular-nums">
                    PAUD · SD · SMP · SMA
                  </span>
                </div>
              </div>
            </motion.section>
          )}

          {step === 2 && (
            <motion.section
              key="welcome-step-2"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="w-full rounded-[24px] border border-[#D9CCD7] bg-white p-7 sm:p-10 space-y-8"
            >
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5DAE4] pb-6">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#756276]">
                    Halaman 2 dari 3 · Keunggulan & Alur Kerja
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#423243] [text-wrap:balance]">
                    Terhubung Antara Sekolah, Guru, dan Wali Murid
                  </h2>
                </div>
                <p className="max-w-md text-xs leading-relaxed text-[#756276]">
                  Setiap hak akses dipisahkan secara aman agar pengelolaan sekolah dan pelaporan
                  wali murid berjalan tertib.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                <div className="rounded-2xl border border-[#E5DAE4] bg-[#FAF8F5] p-6 space-y-3">
                  <p className="font-mono text-xs font-semibold text-[#6D546E] tabular-nums">
                    01 · Akses Admin & Guru
                  </p>
                  <h3 className="font-display text-lg font-bold text-[#423243]">
                    Kendali Penuh Akademik
                  </h3>
                  <p className="text-xs leading-relaxed text-[#574158]">
                    Setelah login, Admin dan Guru dapat mengelola seluruh data kelas, siswa,
                    absensi, bobot nilai, rapor, serta memverifikasi izin siswa.
                  </p>
                  <ul className="space-y-1.5 pt-2 text-xs text-[#423243]">
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6D546E]" />
                      <span>Deteksi otomatis duplikat NIS saat impor Excel</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6D546E]" />
                      <span>Ekspor & pemulihan cadangan data JSON/Excel</span>
                    </li>
                  </ul>
                </div>

                <div className="rounded-2xl border border-[#E5DAE4] bg-[#FAF8F5] p-6 space-y-3">
                  <p className="font-mono text-xs font-semibold text-[#6D546E] tabular-nums">
                    02 · Portal Wali Murid
                  </p>
                  <h3 className="font-display text-lg font-bold text-[#423243]">
                    Input Kehadiran Terbatas
                  </h3>
                  <p className="text-xs leading-relaxed text-[#574158]">
                    Wali murid masuk menggunakan NIS dan kode verifikasi siswa untuk melaporkan
                    status Hadir, Izin, Sakit, atau Alpa beserta keterangannya.
                  </p>
                  <ul className="space-y-1.5 pt-2 text-xs text-[#423243]">
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6D546E]" />
                      <span>Laporan izin otomatis masuk ke absensi atau antrean verifikasi</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6D546E]" />
                      <span>Fitur dapat diaktifkan atau dinonaktifkan kapan saja</span>
                    </li>
                  </ul>
                </div>

                <div className="rounded-2xl border border-[#E5DAE4] bg-[#FAF8F5] p-6 space-y-3">
                  <p className="font-mono text-xs font-semibold text-[#6D546E] tabular-nums">
                    03 · Keamanan & Penyimpanan
                  </p>
                  <h3 className="font-display text-lg font-bold text-[#423243]">
                    Sinkronisasi Andal
                  </h3>
                  <p className="text-xs leading-relaxed text-[#574158]">
                    Data sekolah tersimpan aman di basis data server maupun penyimpanan lokal
                    perangkat dengan perlindungan login Admin / Guru.
                  </p>
                  <ul className="space-y-1.5 pt-2 text-xs text-[#423243]">
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6D546E]" />
                      <span>Kredensial terenkripsi di server & mudah diperbarui</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6D546E]" />
                      <span>Mata pelajaran otomatis mengikuti jenjang sekolah</span>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5DAE4] pt-6">
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#D5C6D3] bg-white px-5 py-2.5 text-sm font-semibold text-[#423243] hover:bg-[#ECE4EB] transition-colors whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Kembali</span>
                </button>

                <button
                  type="button"
                  onClick={() => goToStep(3)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#6D546E] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#574158] transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Lanjut ke Pilihan Masuk / Daftar</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </motion.section>
          )}

          {step === 3 && (
            <motion.section
              key="welcome-step-3"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="grid w-full grid-cols-1 items-stretch gap-6 lg:grid-cols-12"
            >
              {/* Left Column: Choice Selector (Login vs Sign Up) + Parent Portal + Backup Restore */}
              <div className="lg:col-span-5 flex flex-col justify-between rounded-[24px] border border-[#D9CCD7] bg-[#ECE4EB] p-6 sm:p-8">
                <div className="space-y-5">
                  <div>
                    <p className="text-xs font-semibold text-[#6D546E]">
                      Halaman 3 dari 3 · Akses Aplikasi
                    </p>
                    <h2 className="mt-1 font-display text-2xl font-extrabold text-[#423243] [text-wrap:balance]">
                      Pilih Login atau Sign Up
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#574158]">
                      {publicInfo.onboardingCompleted
                        ? `Sekolah terdaftar: ${publicInfo.schoolName}. Masuk ke akun Admin / Guru atau buat akun jika belum diatur.`
                        : 'Daftarkan sekolah dan akun Admin / Guru baru, atau masuk jika sekolah sudah terdaftar.'}
                    </p>
                  </div>

                  {/* Interactive Choice Cards */}
                  <div className="space-y-3" aria-label="Pilih Login atau Sign Up">
                    <button
                      type="button"
                      onClick={() => handleSelectAuthChoice('login')}
                      aria-pressed={authChoice === 'login'}
                      className={`flex w-full items-start gap-3.5 rounded-2xl border p-4 text-left transition-colors ${
                        authChoice === 'login'
                          ? 'border-[#6D546E] bg-[#6D546E] text-white'
                          : 'border-[#D5C6D3] bg-white text-[#423243] hover:bg-[#FAF8F5]'
                      }`}
                    >
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          authChoice === 'login'
                            ? 'bg-white/15 text-white'
                            : 'bg-[#ECE4EB] text-[#6D546E]'
                        }`}
                      >
                        <LogIn className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-display text-sm font-bold">Login (Masuk)</p>
                        <p
                          className={`mt-0.5 text-xs leading-relaxed ${
                            authChoice === 'login' ? 'text-white/85' : 'text-[#756276]'
                          }`}
                        >
                          Masuk sebagai Admin / Guru untuk sekolah yang sudah terdaftar.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelectAuthChoice('signup')}
                      aria-pressed={authChoice === 'signup'}
                      className={`flex w-full items-start gap-3.5 rounded-2xl border p-4 text-left transition-colors ${
                        authChoice === 'signup'
                          ? 'border-[#6D546E] bg-[#6D546E] text-white'
                          : 'border-[#D5C6D3] bg-white text-[#423243] hover:bg-[#FAF8F5]'
                      }`}
                    >
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          authChoice === 'signup'
                            ? 'bg-white/15 text-white'
                            : 'bg-[#ECE4EB] text-[#6D546E]'
                        }`}
                      >
                        <UserPlus className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-display text-sm font-bold">Sign Up (Daftar)</p>
                        <p
                          className={`mt-0.5 text-xs leading-relaxed ${
                            authChoice === 'signup' ? 'text-white/85' : 'text-[#756276]'
                          }`}
                        >
                          {publicInfo.onboardingCompleted && !publicInfo.adminConfigured
                            ? 'Buat akun Admin / Guru pertama untuk sekolah yang sudah terdaftar.'
                            : 'Daftarkan identitas sekolah baru dan akun Admin / Guru.'}
                        </p>
                      </div>
                    </button>
                  </div>

                  {/* Secondary Parent Portal Access */}
                  {publicInfo.onboardingCompleted && publicInfo.parentPortalEnabled && (
                    <div className="border-t border-[#D5C6D3] pt-4 space-y-2.5">
                      <p className="text-xs font-semibold text-[#574158]">
                        Akses Khusus Orang Tua / Wali Siswa
                      </p>
                      <button
                        type="button"
                        onClick={onOpenParentPortal}
                        className="flex w-full min-h-[42px] items-center justify-between rounded-xl border border-[#D5C6D3] bg-white px-4 py-2.5 text-xs font-semibold text-[#423243] hover:bg-[#FAF8F5] transition-colors"
                      >
                        <span className="inline-flex items-center gap-2">
                          <UserCheck className="h-4 w-4 text-[#6D546E]" />
                          <span>Masuk ke Portal Wali Murid</span>
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-[#6D546E]" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#D5C6D3] pt-4">
                  <button
                    type="button"
                    onClick={() => goToStep(2)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#574158] hover:text-[#423243] whitespace-nowrap shrink-0"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Kembali ke Halaman 2</span>
                  </button>

                  {!publicInfo.onboardingCompleted && (
                    <div>
                      <input
                        ref={restoreInputRef}
                        type="file"
                        accept=".json,application/json"
                        onChange={handleRestoreBackup}
                        className="hidden"
                        id="welcome-restore-json"
                      />
                      <label
                        htmlFor="welcome-restore-json"
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#D5C6D3] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#423243] hover:bg-[#FAF8F5] whitespace-nowrap"
                      >
                        <Upload className="h-3.5 w-3.5 text-[#6D546E]" />
                        <span>Pulihkan Backup JSON</span>
                      </label>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Active Form for Login or Sign Up */}
              <div className="lg:col-span-7 flex flex-col justify-between rounded-[24px] border border-[#D9CCD7] bg-white p-6 sm:p-8">
                {authChoice === 'login' ? (
                  <div className="flex h-full flex-col justify-between space-y-6">
                    <div>
                      <div className="flex items-start justify-between gap-3 border-b border-[#E5DAE4] pb-4">
                        <div>
                          <p className="text-xs font-semibold text-[#756276]">
                            Masuk ke Panel Sekolah
                          </p>
                          <h3 className="mt-1 font-display text-xl font-bold text-[#423243]">
                            Login Admin / Guru
                          </h3>
                        </div>
                        <KeyRound className="h-5 w-5 shrink-0 text-[#6D546E]" />
                      </div>

                      {!publicInfo.onboardingCompleted ? (
                        <div className="mt-6 space-y-4">
                          <div className="rounded-2xl border border-[#E5DAE4] bg-[#FAF8F5] p-5 space-y-2">
                            <p className="text-sm font-bold text-[#423243]">
                              Belum Ada Data Sekolah Terdaftar
                            </p>
                            <p className="text-xs leading-relaxed text-[#574158]">
                              Untuk mulai menggunakan SIAS, silakan pilih{' '}
                              <span className="font-semibold text-[#423243]">Sign Up (Daftar)</span>{' '}
                              untuk mengisi identitas sekolah dan membuat akun Admin / Guru, atau
                              pulihkan data dari file backup JSON.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSelectAuthChoice('signup')}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#6D546E] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#574158] transition-colors whitespace-nowrap"
                          >
                            <UserPlus className="h-4 w-4" />
                            <span>Daftar Sekolah & Akun Baru</span>
                          </button>
                        </div>
                      ) : !publicInfo.adminConfigured ? (
                        <div className="mt-6 space-y-4">
                          <div className="rounded-2xl border border-[#E5DAE4] bg-[#FAF8F5] p-5 space-y-2">
                            <p className="text-sm font-bold text-[#423243]">
                              Akun Admin / Guru Belum Dibuat
                            </p>
                            <p className="text-xs leading-relaxed text-[#574158]">
                              Sekolah <span className="font-semibold">{publicInfo.schoolName}</span>{' '}
                              sudah terdaftar, namun username dan password login belum diatur.
                              Silakan buat akun login terlebih dahulu melalui menu Sign Up.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSelectAuthChoice('signup')}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#6D546E] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#574158] transition-colors whitespace-nowrap"
                          >
                            <ShieldCheck className="h-4 w-4" />
                            <span>Buat Akun Login Admin / Guru</span>
                          </button>
                        </div>
                      ) : (
                        <form onSubmit={handleLoginSubmit} className="mt-6 space-y-4">
                          <div className="rounded-xl border border-[#E5DAE4] bg-[#FAF8F5] px-4 py-3 text-xs text-[#574158]">
                            Sekolah aktif:{' '}
                            <span className="font-semibold text-[#423243]">
                              {publicInfo.schoolName}
                            </span>{' '}
                            · TA {publicInfo.activeAcademicYear} · Sem {publicInfo.activeSemester}
                          </div>

                          {error && (
                            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                              <span>{error}</span>
                            </div>
                          )}

                          <div>
                            <label
                              htmlFor="welcome-login-username"
                              className="mb-1.5 block text-xs font-semibold text-[#574158]"
                            >
                              Username Admin / Guru <span className="text-red-500">*</span>
                            </label>
                            <div className="relative">
                              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B748C]" />
                              <input
                                id="welcome-login-username"
                                type="text"
                                value={loginUsername}
                                onChange={(e) => setLoginUsername(e.target.value)}
                                placeholder="Contoh: admin"
                                autoComplete="username"
                                required
                                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] py-2.5 pl-10 pr-4 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:bg-white focus:outline-none"
                              />
                            </div>
                          </div>

                          <div>
                            <label
                              htmlFor="welcome-login-password"
                              className="mb-1.5 block text-xs font-semibold text-[#574158]"
                            >
                              Password <span className="text-red-500">*</span>
                            </label>
                            <div className="relative">
                              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B748C]" />
                              <input
                                id="welcome-login-password"
                                type={showLoginPassword ? 'text' : 'password'}
                                value={loginPassword}
                                onChange={(e) => setLoginPassword(e.target.value)}
                                placeholder="Masukkan password Admin / Guru"
                                autoComplete="current-password"
                                required
                                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] py-2.5 pl-10 pr-10 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:bg-white focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => setShowLoginPassword((prev) => !prev)}
                                aria-label={
                                  showLoginPassword ? 'Sembunyikan password' : 'Tampilkan password'
                                }
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#756276] hover:bg-[#ECE4EB]"
                              >
                                {showLoginPassword ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                          </div>

                          <div className="pt-2">
                            <button
                              type="submit"
                              disabled={submitting}
                              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#6D546E] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#574158] disabled:opacity-50 transition-colors"
                            >
                              <LogIn className="h-4 w-4" />
                              <span>{submitting ? 'Memverifikasi...' : 'Masuk ke Dashboard'}</span>
                            </button>
                          </div>
                        </form>
                      )}
                    </div>

                    <div className="border-t border-[#E5DAE4] pt-4 text-xs text-[#756276]">
                      Demi keamanan, sesi Admin / Guru hanya aktif selama tab browser dibuka.
                    </div>
                  </div>
                ) : (
                  <div className="flex h-full flex-col justify-between space-y-5">
                    <div>
                      <div className="flex items-start justify-between gap-3 border-b border-[#E5DAE4] pb-4">
                        <div>
                          <p className="text-xs font-semibold text-[#756276]">
                            {publicInfo.onboardingCompleted && !publicInfo.adminConfigured
                              ? 'Aktivasi Akun Sekolah Terdaftar'
                              : 'Pendaftaran Sekolah Baru'}
                          </p>
                          <h3 className="mt-1 font-display text-xl font-bold text-[#423243]">
                            {publicInfo.onboardingCompleted && !publicInfo.adminConfigured
                              ? 'Buat Akun Login Admin / Guru'
                              : publicInfo.onboardingCompleted
                                ? 'Sekolah Sudah Terdaftar'
                                : 'Daftar Sekolah & Akun Admin'}
                          </h3>
                        </div>
                        <UserPlus className="h-5 w-5 shrink-0 text-[#6D546E]" />
                      </div>

                      {publicInfo.onboardingCompleted && publicInfo.adminConfigured ? (
                        <div className="mt-6 space-y-4">
                          <div className="rounded-2xl border border-[#E5DAE4] bg-[#FAF8F5] p-5 space-y-2">
                            <p className="text-sm font-bold text-[#423243]">
                              {publicInfo.schoolName} Sudah Terdaftar
                            </p>
                            <p className="text-xs leading-relaxed text-[#574158]">
                              Identitas sekolah dan akun Admin / Guru sudah aktif pada database ini.
                              Silakan gunakan pilihan <span className="font-semibold">Login</span>{' '}
                              untuk masuk ke Dashboard.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSelectAuthChoice('login')}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#6D546E] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#574158] transition-colors whitespace-nowrap"
                          >
                            <LogIn className="h-4 w-4" />
                            <span>Masuk ke Halaman Login</span>
                          </button>
                        </div>
                      ) : (
                        <form onSubmit={handleSignUpSubmit} className="mt-5 space-y-4">
                          {error && (
                            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                              <span>{error}</span>
                            </div>
                          )}

                          {publicInfo.onboardingCompleted && !publicInfo.adminConfigured && (
                            <div className="rounded-xl border border-[#E5DAE4] bg-[#FAF8F5] px-4 py-3 text-xs text-[#574158]">
                              Melengkapi akun Admin / Guru untuk{' '}
                              <span className="font-semibold text-[#423243]">
                                {publicInfo.schoolName}
                              </span>{' '}
                              {publicInfo.schoolLevel ? `(${publicInfo.schoolLevel})` : ''}
                            </div>
                          )}

                          {!publicInfo.onboardingCompleted && (
                            <>
                              <div>
                                <label className="mb-1.5 block text-xs font-semibold text-[#574158]">
                                  Jenjang Pendidikan <span className="text-red-500">*</span>
                                </label>
                                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                  {SCHOOL_LEVELS.map((level) => {
                                    const active = schoolLevel === level.value;
                                    return (
                                      <button
                                        key={level.value}
                                        type="button"
                                        onClick={() => setSchoolLevel(level.value)}
                                        aria-pressed={active}
                                        className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors ${
                                          active
                                            ? 'border-[#6D546E] bg-[#6D546E] text-white'
                                            : 'border-[#D5C6D3] bg-[#FAF8F5] text-[#423243] hover:bg-[#ECE4EB]'
                                        }`}
                                      >
                                        <span className="font-display text-sm font-bold leading-tight">
                                          {level.label}
                                        </span>
                                        <span
                                          className={`mt-0.5 text-[11px] leading-tight ${
                                            active ? 'text-white/85' : 'text-[#756276]'
                                          }`}
                                        >
                                          {level.subtitle}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                                <div>
                                  <label
                                    htmlFor="signup-school-name"
                                    className="mb-1.5 block text-xs font-semibold text-[#574158]"
                                  >
                                    Nama Sekolah <span className="text-red-500">*</span>
                                  </label>
                                  <div className="relative">
                                    <School className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B748C]" />
                                    <input
                                      id="signup-school-name"
                                      type="text"
                                      value={schoolName}
                                      onChange={(e) => setSchoolName(e.target.value)}
                                      placeholder={
                                        activeLevelMeta?.placeholderName ??
                                        'Contoh: SD Negeri 01 Nusantara'
                                      }
                                      className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] py-2 pl-9 pr-3 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:bg-white focus:outline-none"
                                      required
                                    />
                                  </div>
                                </div>

                                <div>
                                  <label
                                    htmlFor="signup-school-address"
                                    className="mb-1.5 block text-xs font-semibold text-[#574158]"
                                  >
                                    Alamat Sekolah <span className="text-red-500">*</span>
                                  </label>
                                  <div className="relative">
                                    <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B748C]" />
                                    <input
                                      id="signup-school-address"
                                      type="text"
                                      value={schoolAddress}
                                      onChange={(e) => setSchoolAddress(e.target.value)}
                                      placeholder="Contoh: Jl. Pendidikan No. 12, Surabaya"
                                      className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] py-2 pl-9 pr-3 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:bg-white focus:outline-none"
                                      required
                                    />
                                  </div>
                                </div>
                              </div>
                            </>
                          )}

                          {!publicInfo.adminConfigured && (
                            <div className="space-y-3.5 border-t border-[#E5DAE4] pt-3.5">
                              <div>
                                <label
                                  htmlFor="signup-admin-username"
                                  className="mb-1.5 block text-xs font-semibold text-[#574158]"
                                >
                                  Username Admin / Guru <span className="text-red-500">*</span>
                                </label>
                                <div className="relative">
                                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B748C]" />
                                  <input
                                    id="signup-admin-username"
                                    type="text"
                                    value={signupUsername}
                                    onChange={(e) => setSignupUsername(e.target.value)}
                                    placeholder="Minimal 3 karakter (contoh: admin)"
                                    autoComplete="username"
                                    required
                                    className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] py-2 pl-10 pr-4 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:bg-white focus:outline-none"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                                <div>
                                  <label
                                    htmlFor="signup-admin-password"
                                    className="mb-1.5 block text-xs font-semibold text-[#574158]"
                                  >
                                    Password (min. 6 karakter){' '}
                                    <span className="text-red-500">*</span>
                                  </label>
                                  <div className="relative">
                                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B748C]" />
                                    <input
                                      id="signup-admin-password"
                                      type={showSignupPassword ? 'text' : 'password'}
                                      value={signupPassword}
                                      onChange={(e) => setSignupPassword(e.target.value)}
                                      placeholder="Minimal 6 karakter"
                                      autoComplete="new-password"
                                      required
                                      className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] py-2 pl-9 pr-9 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:bg-white focus:outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setShowSignupPassword((prev) => !prev)}
                                      aria-label={
                                        showSignupPassword
                                          ? 'Sembunyikan password'
                                          : 'Tampilkan password'
                                      }
                                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#756276] hover:bg-[#ECE4EB]"
                                    >
                                      {showSignupPassword ? (
                                        <EyeOff className="h-4 w-4" />
                                      ) : (
                                        <Eye className="h-4 w-4" />
                                      )}
                                    </button>
                                  </div>
                                </div>

                                <div>
                                  <label
                                    htmlFor="signup-admin-confirm"
                                    className="mb-1.5 block text-xs font-semibold text-[#574158]"
                                  >
                                    Konfirmasi Password <span className="text-red-500">*</span>
                                  </label>
                                  <div className="relative">
                                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B748C]" />
                                    <input
                                      id="signup-admin-confirm"
                                      type={showSignupPassword ? 'text' : 'password'}
                                      value={signupConfirmPassword}
                                      onChange={(e) => setSignupConfirmPassword(e.target.value)}
                                      placeholder="Ulangi password"
                                      autoComplete="new-password"
                                      required
                                      className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] py-2 pl-9 pr-3 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:bg-white focus:outline-none"
                                    />
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}

                          <div className="pt-2">
                            <button
                              type="submit"
                              disabled={submitting}
                              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#6D546E] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#574158] disabled:opacity-50 transition-colors"
                            >
                              <ShieldCheck className="h-4 w-4" />
                              <span>
                                {submitting
                                  ? 'Menyimpan...'
                                  : publicInfo.onboardingCompleted
                                    ? 'Simpan Akun & Masuk ke Dashboard'
                                    : 'Daftarkan Sekolah & Masuk'}
                              </span>
                            </button>
                          </div>
                        </form>
                      )}
                    </div>

                    <div className="border-t border-[#E5DAE4] pt-4 text-xs text-[#756276]">
                      Logo sekolah, nama kepala sekolah, dan bobot penilaian dapat dilengkapi di menu
                      Pengaturan Aplikasi setelah masuk.
                    </div>
                  </div>
                )}
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {/* Bottom Step Progress Indicator */}
      <footer className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 border-t border-[#E5DAE4] pt-4 text-xs text-[#756276]">
        <span>SIAS · Sistem Informasi Akademik Siswa</span>
        <div className="flex items-center gap-2">
          {STEPS_META.map((item) => (
            <button
              key={item.step}
              type="button"
              onClick={() => goToStep(item.step)}
              aria-label={`Buka ${item.title}`}
              className={`h-2 rounded-full transition-all ${
                step === item.step
                  ? 'w-7 bg-[#6D546E]'
                  : 'w-2 bg-[#D5C6D3] hover:bg-[#8B748C]'
              }`}
            />
          ))}
        </div>
      </footer>
    </div>
  );
};
