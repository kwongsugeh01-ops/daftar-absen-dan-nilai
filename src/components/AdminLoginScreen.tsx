import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  LogIn,
  ShieldCheck,
  User,
  UserCheck,
} from 'lucide-react';
import { claimAdminCredentials, loginAdminUser } from '../db/database';
import type { AdminAuthSession, PublicSchoolInfo } from '../types/academic';

interface AdminLoginScreenProps {
  publicInfo: PublicSchoolInfo;
  onAuthenticated: (session: AdminAuthSession) => Promise<void>;
  onOpenParentPortal: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const AdminLoginScreen: React.FC<AdminLoginScreenProps> = ({
  publicInfo,
  onAuthenticated,
  onOpenParentPortal,
  onNotify,
}) => {
  const needsFirstClaim = !publicInfo.adminConfigured;

  const [username, setUsername] = useState<string>(
    publicInfo.adminUsername?.trim() || 'admin'
  );
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (publicInfo.adminUsername?.trim()) {
      setUsername(publicInfo.adminUsername.trim());
    }
  }, [publicInfo.adminUsername]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanUser = username.trim();
    if (cleanUser.length < 3) {
      setError('Username minimal 3 karakter.');
      return;
    }

    if (needsFirstClaim) {
      if (password.length < 6) {
        setError('Password minimal 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Konfirmasi password tidak cocok.');
        return;
      }
    } else if (!password) {
      setError('Password wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const session = needsFirstClaim
        ? await claimAdminCredentials(cleanUser, password)
        : await loginAdminUser(cleanUser, password);

      setPassword('');
      setConfirmPassword('');
      await onAuthenticated(session);
      onNotify(
        'success',
        needsFirstClaim
          ? `Akun Admin / Guru (${session.username}) berhasil dibuat. Selamat datang!`
          : `Login berhasil. Selamat datang, ${session.username}!`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memproses login Admin / Guru.';
      setError(msg);
      onNotify('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#423243] flex items-center justify-center px-4 py-8 sm:px-6 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 items-stretch gap-6"
      >
        {/* Left School Identity Card */}
        <div className="lg:col-span-5 flex flex-col justify-between rounded-[26px] border border-[#D9CCD7] bg-[#ECE4EB] p-6 sm:p-8">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              {publicInfo.schoolLogo ? (
                <img
                  src={publicInfo.schoolLogo}
                  alt="Logo Sekolah"
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 shrink-0 rounded-2xl bg-white object-contain p-1 shadow-xs"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#6D546E] text-white shadow-xs">
                  <GraduationCap className="h-6 w-6" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6D546E]">
                  Sekolah Terdaftar{publicInfo.schoolLevel ? ` · Jenjang ${publicInfo.schoolLevel}` : ''}
                </p>
                <h1 className="truncate font-display text-lg font-extrabold text-[#423243]">
                  {publicInfo.schoolName || 'SIAS Sekolah'}
                </h1>
              </div>
            </div>

            <div className="rounded-2xl border border-[#D5C6D3] bg-[#FAF8F5]/90 p-4 space-y-2 text-xs text-[#574158]">
              {publicInfo.schoolAddress && (
                <p className="leading-relaxed break-words">{publicInfo.schoolAddress}</p>
              )}
              <p className="font-semibold text-[#423243]">
                TA {publicInfo.activeAcademicYear} · Semester {publicInfo.activeSemester}
              </p>
            </div>

            <div className="space-y-2.5 border-t border-[#D5C6D3] pt-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#756276]">
                Akses Admin / Guru
              </p>
              <p className="text-sm leading-relaxed text-[#574158]">
                Kelola data kelas, data siswa, absensi harian, rekap kehadiran, nilai akademik,
                rapor PDF/Excel, serta verifikasi laporan izin dari wali murid.
              </p>
            </div>
          </div>

          {/* Parent Portal Shortcut */}
          <div className="mt-8 rounded-[20px] border border-[#D5C6D3] bg-white/85 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#ECE4EB] text-[#6D546E]">
                <UserCheck className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-[#423243]">Anda Wali Murid?</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#756276]">
                  Masuk ke Portal Wali Murid dengan NIS siswa untuk menginput kehadiran atau izin.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenParentPortal}
              className="flex w-full items-center justify-center gap-2 rounded-full border border-[#6D546E] bg-white px-4 py-2 text-xs font-semibold text-[#6D546E] hover:bg-[#ECE4EB] transition-colors"
            >
              <span>Buka Portal Wali Murid</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Right Login / Claim Panel */}
        <div className="lg:col-span-7 flex flex-col justify-between rounded-[26px] border border-[#D9CCD7] bg-white p-6 sm:p-8 shadow-xs">
          <div>
            <div className="flex items-start justify-between gap-3 border-b border-[#E5DAE4] pb-4">
              <div>
                <p className="text-xs font-semibold text-[#8B748C]">
                  {needsFirstClaim
                    ? 'Aktivasi Keamanan Sekolah · Langkah Pertama'
                    : 'Portal Pengelola Sekolah'}
                </p>
                <h2 className="mt-1 font-display text-xl sm:text-2xl font-extrabold text-[#423243]">
                  {needsFirstClaim ? 'Buat Akun Login Admin / Guru' : 'Login Admin / Guru'}
                </h2>
              </div>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#ECE4EB] text-[#6D546E]">
                {needsFirstClaim ? (
                  <ShieldCheck className="h-5 w-5" />
                ) : (
                  <KeyRound className="h-5 w-5" />
                )}
              </div>
            </div>

            {needsFirstClaim && (
              <div className="mt-5 rounded-2xl border border-[#D5C6D3] bg-[#ECE4EB]/60 p-4 text-xs leading-relaxed text-[#423243]">
                <p className="font-bold">Data sekolah sudah terdaftar, namun akun login belum diatur.</p>
                <p className="mt-1 text-[#574158]">
                  Buat username dan password Admin / Guru Anda sekarang untuk melindungi akses data
                  siswa, absensi, nilai, dan pengaturan sekolah.
                </p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-login-username"
                  className="mb-1.5 block text-xs font-semibold text-[#574158]"
                >
                  Username Admin / Guru <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B748C]" />
                  <input
                    id="admin-login-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Contoh: admin"
                    autoComplete="username"
                    required
                    className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] py-2.5 pl-10 pr-4 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-login-password"
                  className="mb-1.5 block text-xs font-semibold text-[#574158]"
                >
                  {needsFirstClaim ? 'Buat Password (min. 6 karakter)' : 'Password'}{' '}
                  <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B748C]" />
                  <input
                    id="admin-login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={needsFirstClaim ? 'Minimal 6 karakter' : 'Masukkan password'}
                    autoComplete={needsFirstClaim ? 'new-password' : 'current-password'}
                    required
                    className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] py-2.5 pl-10 pr-10 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#756276] hover:bg-[#ECE4EB]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {needsFirstClaim && (
                <div>
                  <label
                    htmlFor="admin-login-confirm-password"
                    className="mb-1.5 block text-xs font-semibold text-[#574158]"
                  >
                    Konfirmasi Password <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B748C]" />
                    <input
                      id="admin-login-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ulangi password"
                      autoComplete="new-password"
                      required
                      className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] py-2.5 pl-10 pr-4 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="pt-2">
                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  type="submit"
                  disabled={submitting}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#6D546E] px-6 py-3 text-sm font-semibold text-white hover:bg-[#574158] disabled:opacity-50 transition-colors"
                >
                  {needsFirstClaim ? (
                    <ShieldCheck className="h-4 w-4" />
                  ) : (
                    <LogIn className="h-4 w-4" />
                  )}
                  <span>
                    {submitting
                      ? 'Memproses...'
                      : needsFirstClaim
                        ? 'Simpan Akun & Masuk ke Dashboard'
                        : 'Masuk sebagai Admin / Guru'}
                  </span>
                </motion.button>
              </div>
            </form>
          </div>

          <div className="mt-6 border-t border-[#E5DAE4] pt-4 text-xs text-[#756276]">
            {needsFirstClaim ? (
              <p>
                Simpan username & password Anda dengan aman. Anda dapat mengubahnya kapan saja di
                menu <span className="font-semibold text-[#423243]">Pengaturan Aplikasi</span>.
              </p>
            ) : (
              <p>
                Demi keamanan, sesi Admin / Guru hanya aktif selama tab browser ini dibuka dan akan
                meminta login kembali saat halaman dimuat ulang.
              </p>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
