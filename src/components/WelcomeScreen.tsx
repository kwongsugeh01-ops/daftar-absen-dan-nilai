import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Check, GraduationCap, MapPin, School, Upload } from 'lucide-react';
import { completeOnboardingSetup, restoreOnboardingBackup } from '../db/database';
import type { AppSettings, SchoolLevel } from '../types/academic';
import { parseBackupJSONFile } from '../utils/exporters';

interface WelcomeScreenProps {
  initialSettings: AppSettings;
  onCompleted: (updated: AppSettings) => void;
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

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  initialSettings,
  onCompleted,
  onNotify,
}) => {
  const [schoolLevel, setSchoolLevel] = useState<SchoolLevel | ''>(
    initialSettings.schoolLevel ?? ''
  );
  const [schoolName, setSchoolName] = useState('');
  const [schoolAddress, setSchoolAddress] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const activeLevelMeta =
    SCHOOL_LEVELS.find((item) => item.value === schoolLevel) ?? null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = schoolName.trim();
    const cleanAddress = schoolAddress.trim();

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

    setError('');
    setSubmitting(true);
    try {
      const updated = await completeOnboardingSetup({
        schoolName: cleanName,
        schoolLevel,
        schoolAddress: cleanAddress,
      });
      onCompleted(updated);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menyimpan profil sekolah awal.';
      setError(msg);
      onNotify('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmitting(true);
    try {
      const payload = await parseBackupJSONFile(file);
      await restoreOnboardingBackup(payload);
      onNotify(
        'success',
        `Data sekolah "${payload.settings?.schoolName || 'SIAS'}" berhasil dipulihkan.`
      );
      onCompleted({
        ...initialSettings,
        ...payload.settings,
        id: 'main',
        schoolLevel: payload.settings?.schoolLevel ?? 'SMA',
        onboardingCompleted: true,
      });
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'File backup JSON tidak valid.'
      );
    } finally {
      setSubmitting(false);
      if (restoreInputRef.current) restoreInputRef.current.value = '';
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#423243] flex items-center justify-center px-4 py-8 sm:px-6 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 items-stretch gap-6"
      >
        {/* Left Editorial Welcome Panel */}
        <div className="lg:col-span-5 flex flex-col justify-between rounded-[26px] border border-[#D9CCD7] bg-[#ECE4EB] p-6 sm:p-8">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#6D546E] text-white shadow-xs">
                <GraduationCap className="h-6 w-6" />
              </div>
              <div>
                <p className="font-display text-xl font-extrabold tracking-tight text-[#423243]">
                  SIAS<span className="text-[#8B748C]">.</span>
                </p>
                <p className="text-xs text-[#756276]">
                  Sistem Informasi Akademik Siswa
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#423243] [text-wrap:balance]">
                Selamat Datang di Administrasi Sekolah Digital
              </h1>
              <p className="text-sm leading-relaxed text-[#574158]">
                Atur identitas sekolah Anda terlebih dahulu sebelum mulai mengelola data kelas,
                siswa, absensi harian, penilaian, dan rapor.
              </p>
            </div>

            <div className="border-t border-[#D5C6D3] pt-5 space-y-3 text-sm text-[#423243]">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#756276]">
                Keunggulan Penyimpanan Lokal
              </p>
              <ul className="space-y-2.5 text-sm text-[#574158]">
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#6D546E]" />
                  <span>Tersimpan permanen di browser perangkat (IndexedDB)</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#6D546E]" />
                  <span>Tetap dapat digunakan secara offline tanpa koneksi internet</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#6D546E]" />
                  <span>Daftar mata pelajaran otomatis menyesuaikan jenjang sekolah</span>
                </li>
              </ul>
            </div>
          </div>

          {/* Live Identity Preview */}
          <div className="mt-8 rounded-[20px] border border-[#D9CCD7] bg-[#8B748C] p-5 text-white">
            <p className="text-xs font-medium text-white/80">
              {schoolLevel
                ? `Pratinjau Kop Sekolah · Jenjang ${schoolLevel}`
                : 'Pratinjau Kop Sekolah'}
            </p>
            <p className="mt-1.5 font-display text-base font-bold leading-snug break-words">
              {schoolName.trim() || 'Nama sekolah belum diisi'}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-white/85 break-words">
              {schoolAddress.trim() || 'Alamat sekolah akan tampil di kop laporan PDF dan rapor.'}
            </p>
          </div>
        </div>

        {/* Right Setup Form Panel */}
        <div className="lg:col-span-7 flex flex-col justify-between rounded-[26px] border border-[#D9CCD7] bg-white p-6 sm:p-8 shadow-xs">
          <div>
            <div className="border-b border-[#E5DAE4] pb-4">
              <p className="text-xs font-semibold text-[#8B748C]">
                Pengaturan Awal · Langkah Pertama
              </p>
              <h2 className="mt-1 font-display text-xl font-bold text-[#423243]">
                Lengkapi Identitas Sekolah
              </h2>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              {/* Jenjang Selector */}
              <div>
                <label className="mb-2 block text-xs font-semibold text-[#574158]">
                  Jenjang Pendidikan <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {SCHOOL_LEVELS.map((level) => {
                    const active = schoolLevel === level.value;
                    return (
                      <button
                        key={level.value}
                        type="button"
                        onClick={() => setSchoolLevel(level.value)}
                        aria-pressed={active}
                        className={`flex min-h-[58px] flex-col items-start justify-center rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                          active
                            ? 'border-[#6D546E] bg-[#6D546E] text-white shadow-xs'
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

              {/* Nama Sekolah */}
              <div>
                <label
                  htmlFor="welcome-school-name"
                  className="mb-1.5 block text-xs font-semibold text-[#574158]"
                >
                  Nama Sekolah <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <School className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B748C]" />
                  <input
                    id="welcome-school-name"
                    type="text"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder={activeLevelMeta?.placeholderName ?? 'Contoh: SD Negeri 01 Nusantara'}
                    className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] py-2.5 pl-10 pr-4 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:bg-white focus:outline-none"
                    required
                  />
                </div>
              </div>

              {/* Alamat Sekolah */}
              <div>
                <label
                  htmlFor="welcome-school-address"
                  className="mb-1.5 block text-xs font-semibold text-[#574158]"
                >
                  Alamat Sekolah <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#8B748C]" />
                  <textarea
                    id="welcome-school-address"
                    rows={3}
                    value={schoolAddress}
                    onChange={(e) => setSchoolAddress(e.target.value)}
                    placeholder="Contoh: Jl. Pendidikan No. 12, Kel. Harapan, Kec. Sukamaju, Kota Bandung"
                    className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] py-2.5 pl-10 pr-4 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:bg-white focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="pt-2">
                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  type="submit"
                  disabled={submitting}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#6D546E] px-6 py-3 text-sm font-semibold text-white hover:bg-[#574158] disabled:opacity-50 transition-colors"
                >
                  <span>{submitting ? 'Menyimpan...' : 'Simpan & Masuk ke Dashboard'}</span>
                  <ArrowRight className="h-4 w-4" />
                </motion.button>
              </div>
            </form>
          </div>

          <div className="mt-6 flex flex-col gap-3 border-t border-[#E5DAE4] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-[#756276]">
              Logo sekolah, kepala sekolah, dan bobot nilai dapat diatur di menu Pengaturan.
            </p>
            <div className="shrink-0">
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
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-4 py-2 text-xs font-semibold text-[#423243] hover:bg-[#ECE4EB] whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5 text-[#6D546E]" />
                Pulihkan Backup JSON
              </label>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
