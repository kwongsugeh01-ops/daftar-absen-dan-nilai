import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Eye, EyeOff, ImagePlus, KeyRound, Plus, RotateCcw, Save, Trash2, X } from 'lucide-react';
import { changeAdminCredentials, db, saveSettingsAndRecalculate } from '../db/database';
import type {
  AdminAuthSession,
  AppSettings,
  GradeRecord,
  GradeWeights,
  PredicateRule,
  SchoolLevel,
  SemesterType,
} from '../types/academic';
import { calculateFinalScore, getPredicate, validateWeightsTotal } from '../utils/calculations';
import { ConfirmModal } from '../components/ConfirmModal';
import { AnimatedSection } from '../components/MotionPrimitives';

interface SettingsPageProps {
  settings: AppSettings;
  adminSession: AdminAuthSession;
  onAdminSessionUpdated: (session: AdminAuthSession) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onResetFromStart: () => Promise<void>;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  adminSession,
  onAdminSessionUpdated,
  onNotify,
  onResetFromStart,
}) => {
  const [form, setForm] = useState<AppSettings>(settings);
  const [newSubject, setNewSubject] = useState('');
  const [recalculateExisting, setRecalculateExisting] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newUsername, setNewUsername] = useState(
    settings.adminUsername || adminSession.username || 'admin'
  );
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showAdminPasswords, setShowAdminPasswords] = useState(false);
  const [savingCredentials, setSavingCredentials] = useState(false);

  useEffect(() => {
    setForm(settings);
    if (settings.adminUsername) {
      setNewUsername(settings.adminUsername);
    }
  }, [settings]);

  const totalWeight = validateWeightsTotal(form.weights);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('error', 'Pilih file gambar PNG atau JPG untuk logo sekolah.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 256;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/png');
          setForm((prev) => ({ ...prev, schoolLogo: dataUrl }));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    if (logoInputRef.current) logoInputRef.current.value = '';
  };

  const handleWeightChange = (key: keyof GradeWeights, val: string) => {
    const num = Math.max(0, Math.min(100, Number(val || 0)));
    setForm((prev) => ({
      ...prev,
      weights: { ...prev.weights, [key]: num },
    }));
  };

  const handlePredicateChange = (index: number, patch: Partial<PredicateRule>) => {
    setForm((prev) => ({
      ...prev,
      predicateRules: prev.predicateRules.map((r, i) => (i === index ? { ...r, ...patch } : r)),
    }));
  };

  const handleAddSubject = () => {
    const clean = newSubject.trim();
    if (!clean) return;
    if (form.subjects.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      onNotify('info', `Mata pelajaran "${clean}" sudah ada.`);
      return;
    }
    setForm((prev) => ({ ...prev, subjects: [...prev.subjects, clean] }));
    setNewSubject('');
  };

  const handleRemoveSubject = (sub: string) => {
    if (form.subjects.length <= 1) {
      onNotify('error', 'Minimal harus ada 1 mata pelajaran aktif.');
      return;
    }
    setForm((prev) => ({
      ...prev,
      subjects: prev.subjects.filter((s) => s !== sub),
    }));
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.schoolName.trim()) {
      onNotify('error', 'Nama sekolah wajib diisi.');
      return;
    }
    if (totalWeight !== 100) {
      onNotify(
        'error',
        `Total bobot penilaian harus tepat 100% (saat ini ${totalWeight}%).`
      );
      return;
    }

    setSaving(true);
    try {
      const cleaned: AppSettings = {
        ...form,
        id: 'main',
        schoolName: form.schoolName.trim(),
        schoolLevel: form.schoolLevel ?? 'SMA',
        schoolAddress: form.schoolAddress.trim(),
        principalName: form.principalName.trim(),
        operatorName: form.operatorName.trim(),
        activeAcademicYear: form.activeAcademicYear.trim() || '2025/2026',
        onboardingCompleted: true,
        parentPortalEnabled: form.parentPortalEnabled !== false,
        autoSyncParentLeave: form.autoSyncParentLeave !== false,
        parentAccessCode: (form.parentAccessCode ?? '').trim(),
      };

      let recalculatedGrades: GradeRecord[] = [];
      if (recalculateExisting) {
        const allGrades = await db.grades.toArray();
        if (allGrades.length > 0) {
          recalculatedGrades = allGrades.map((g) => {
            const finalScore = calculateFinalScore(
              {
                tugas: g.tugas,
                harian: g.harian,
                praktik: g.praktik,
                uts: g.uts,
                uas: g.uas,
              },
              cleaned.weights
            );
            const predicate = getPredicate(finalScore, cleaned.predicateRules).grade;
            return {
              ...g,
              finalScore,
              predicate,
              updatedAt: new Date().toISOString(),
            };
          });
        }
      }

      await saveSettingsAndRecalculate(cleaned, recalculatedGrades);

      onNotify('success', 'Pengaturan aplikasi berhasil disimpan.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAdminCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = newUsername.trim();
    if (!currentPassword) {
      onNotify('error', 'Masukkan password saat ini untuk verifikasi.');
      return;
    }
    if (cleanUser.length < 3) {
      onNotify('error', 'Username baru minimal 3 karakter.');
      return;
    }
    if (newPassword.length < 6) {
      onNotify('error', 'Password baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      onNotify('error', 'Konfirmasi password baru tidak cocok.');
      return;
    }

    setSavingCredentials(true);
    try {
      const updatedSession = await changeAdminCredentials(
        currentPassword,
        cleanUser,
        newPassword
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      onAdminSessionUpdated(updatedSession);
      onNotify('success', 'Username dan password Admin / Guru berhasil diperbarui.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal memperbarui kredensial Admin / Guru.'
      );
    } finally {
      setSavingCredentials(false);
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleSaveSettings} className="space-y-5">
      <AnimatedSection>
        <div className="rounded-[22px] border border-[#D9CCD7] bg-white p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-bold text-[#423243]">
              Identitas Sekolah & Tahun Ajaran Aktif
            </h2>
            <p className="mt-0.5 text-xs text-[#756276]">
              Informasi ini tampil pada kop laporan PDF, rapor siswa, dan header aplikasi.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#574158]">
                Nama Sekolah <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={form.schoolName}
                onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#574158]">
                Jenjang Pendidikan
              </label>
              <select
                value={form.schoolLevel ?? 'SMA'}
                onChange={(e) =>
                  setForm({ ...form, schoolLevel: e.target.value as SchoolLevel })
                }
                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
              >
                <option value="PAUD">PAUD (TK / KB / RA)</option>
                <option value="SD">SD / MI</option>
                <option value="SMP">SMP / MTs</option>
                <option value="SMA">SMA / SMK / MA</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#574158]">
                Alamat Sekolah
              </label>
              <input
                type="text"
                value={form.schoolAddress}
                onChange={(e) => setForm({ ...form, schoolAddress: e.target.value })}
                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#574158]">
                Nama Kepala Sekolah
              </label>
              <input
                type="text"
                value={form.principalName}
                onChange={(e) => setForm({ ...form, principalName: e.target.value })}
                placeholder="Nama lengkap kepala sekolah"
                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#574158]">
                Nama Operator / Guru
              </label>
              <input
                type="text"
                value={form.operatorName}
                onChange={(e) => setForm({ ...form, operatorName: e.target.value })}
                placeholder="Nama operator atau guru"
                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#574158]">
                Tahun Ajaran Aktif
              </label>
              <input
                type="text"
                value={form.activeAcademicYear}
                onChange={(e) => setForm({ ...form, activeAcademicYear: e.target.value })}
                placeholder="2025/2026"
                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#574158]">
                Semester Aktif
              </label>
              <select
                value={form.activeSemester}
                onChange={(e) =>
                  setForm({ ...form, activeSemester: e.target.value as SemesterType })
                }
                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
          </div>

          <div className="border-t border-[#E5DAE4] pt-4">
            <label className="mb-2 block text-xs font-semibold text-[#574158]">Logo Sekolah</label>
            <div className="flex flex-wrap items-center gap-4">
              {form.schoolLogo ? (
                <div className="flex items-center gap-3">
                  <img
                    src={form.schoolLogo}
                    alt="Preview Logo"
                    referrerPolicy="no-referrer"
                    className="h-16 w-16 rounded-xl border border-[#D5C6D3] object-contain p-1"
                  />
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, schoolLogo: '' })}
                    className="inline-flex items-center gap-1 rounded-full border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus Logo
                  </button>
                </div>
              ) : (
                <p className="text-xs text-[#756276]">Belum ada logo diunggah.</p>
              )}

              <div>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                  id="school-logo-input"
                />
                <label
                  htmlFor="school-logo-input"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-[#423243] hover:bg-[#ECE4EB]"
                >
                  <ImagePlus className="h-4 w-4 text-[#6D546E]" />
                  {form.schoolLogo ? 'Ganti Logo' : 'Unggah Logo'}
                </label>
              </div>
            </div>
          </div>
        </div>
      </AnimatedSection>

      <AnimatedSection delay={0.05}>
        <div className="rounded-[22px] border border-[#D9CCD7] bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#423243]">
                Bobot Penilaian Nilai Akhir (%)
              </h2>
              <p className="mt-0.5 text-xs text-[#756276]">
                Total seluruh komponen bobot wajib berjumlah tepat 100%.
              </p>
            </div>
            <span
              className={`font-mono text-sm font-bold tabular-nums ${
                totalWeight === 100 ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              Total: {totalWeight}%
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            {(
              [
                { key: 'tugas', label: 'Tugas (%)' },
                { key: 'harian', label: 'Harian (%)' },
                { key: 'praktik', label: 'Praktik (%)' },
                { key: 'uts', label: 'UTS (%)' },
                { key: 'uas', label: 'UAS (%)' },
              ] as { key: keyof GradeWeights; label: string }[]
            ).map((item) => (
              <div key={item.key}>
                <label className="mb-1 block text-xs font-semibold text-[#574158]">
                  {item.label}
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={form.weights[item.key]}
                  onChange={(e) => handleWeightChange(item.key, e.target.value)}
                  className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-right font-mono text-sm tabular-nums focus:border-[#6D546E] focus:outline-none"
                />
              </div>
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs text-[#574158] cursor-pointer">
            <input
              type="checkbox"
              checked={recalculateExisting}
              onChange={(e) => setRecalculateExisting(e.target.checked)}
              className="h-4 w-4 rounded border-[#D5C6D3] accent-[#6D546E]"
            />
            Hitung ulang otomatis Nilai Akhir & Predikat pada seluruh data nilai yang sudah tersimpan
          </label>
        </div>
      </AnimatedSection>

      <AnimatedSection delay={0.1}>
        <div className="rounded-[22px] border border-[#D9CCD7] bg-white p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#423243]">
              Batas Predikat Nilai
            </h2>
            <p className="mt-0.5 text-xs text-[#756276]">
              Tentukan batas nilai minimum dan keterangan untuk masing-masing predikat.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {form.predicateRules.map((rule, idx) => (
              <div
                key={rule.grade}
                className="rounded-2xl border border-[#D9CCD7] bg-[#ECE4EB]/55 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-bold text-[#423243]">
                    Predikat {rule.grade}
                  </span>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#756276]">
                    Nilai Minimum
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={rule.minScore}
                    onChange={(e) =>
                      handlePredicateChange(idx, { minScore: Number(e.target.value || 0) })
                    }
                    className="w-full rounded-xl border border-[#D5C6D3] bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#756276]">
                    Keterangan
                  </label>
                  <input
                    type="text"
                    value={rule.label}
                    onChange={(e) => handlePredicateChange(idx, { label: e.target.value })}
                    className="w-full rounded-xl border border-[#D5C6D3] bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </AnimatedSection>

      <AnimatedSection delay={0.14}>
        <div className="rounded-[22px] border border-[#D9CCD7] bg-white p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#423243]">
              Daftar Mata Pelajaran
            </h2>
            <p className="mt-0.5 text-xs text-[#756276]">
              Mata pelajaran yang tersedia pada menu pengelolaan nilai siswa.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:max-w-md">
            <input
              type="text"
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddSubject();
                }
              }}
              placeholder="Tambah mata pelajaran baru..."
              className="flex-1 rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddSubject}
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-4 py-2 text-xs font-semibold text-[#423243] hover:bg-[#ECE4EB] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Tambah
            </button>
          </div>

          <div className="divide-y divide-[#F0E8EF] rounded-2xl border border-[#D9CCD7]">
            {form.subjects.map((sub) => (
              <div key={sub} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <span className="text-[#423243]">{sub}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveSubject(sub)}
                  aria-label={`Hapus ${sub}`}
                  className="rounded-lg p-1 text-[#8E7A8F] hover:bg-red-50 hover:text-red-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </AnimatedSection>

      <AnimatedSection delay={0.18}>
        <div className="rounded-[22px] border border-[#D9CCD7] bg-white p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#423243]">
              Pengaturan Fitur Wali Murid (Izin Ketidakhadiran)
            </h2>
            <p className="mt-0.5 text-xs text-[#756276]">
              Atur apakah wali murid dapat melaporkan siswa yang tidak masuk (Izin, Sakit, atau Alpa)
              beserta keterangannya agar otomatis masuk ke dalam aplikasi absensi.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#D9CCD7] bg-[#FAF8F5] p-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[#423243]">Fitur Wali Murid</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      form.parentPortalEnabled !== false
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {form.parentPortalEnabled !== false ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#756276]">
                  Mengizinkan wali murid mengakses Portal Wali Murid untuk mengirim pemberitahuan
                  izin, sakit, atau alpa siswa.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={form.parentPortalEnabled !== false}
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    parentPortalEnabled: !(prev.parentPortalEnabled !== false),
                  }))
                }
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none ${
                  form.parentPortalEnabled !== false ? 'bg-[#6D546E]' : 'bg-[#C9B9C7]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                    form.parentPortalEnabled !== false ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#D9CCD7] bg-[#FAF8F5] p-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[#423243]">
                    Otomatis Masuk Absensi
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      form.autoSyncParentLeave !== false
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {form.autoSyncParentLeave !== false ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#756276]">
                  Jika aktif, saat siswa dilaporkan tidak masuk oleh wali murid, status dan
                  keterangannya otomatis masuk ke daftar Absensi Harian.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={form.autoSyncParentLeave !== false}
                disabled={form.parentPortalEnabled === false}
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    autoSyncParentLeave: !(prev.autoSyncParentLeave !== false),
                  }))
                }
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
                  form.autoSyncParentLeave !== false ? 'bg-emerald-600' : 'bg-[#C9B9C7]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                    form.autoSyncParentLeave !== false ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-[#D9CCD7] bg-[#FAF8F5] p-4 space-y-2">
            <label
              htmlFor="settings-parent-access-code"
              className="block text-xs font-bold text-[#423243]"
            >
              PIN / Kode Akses Login Wali Murid (Opsional)
            </label>
            <input
              id="settings-parent-access-code"
              type="text"
              value={form.parentAccessCode ?? ''}
              onChange={(e) => setForm({ ...form, parentAccessCode: e.target.value })}
              placeholder="Contoh: 123456 (kosongkan jika verifikasi memakai Tanggal Lahir / No. HP Wali / NISN)"
              className="w-full max-w-md rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:outline-none"
            />
            <p className="text-[11px] leading-relaxed text-[#756276]">
              Wali murid login menggunakan <span className="font-semibold text-[#423243]">NIS Siswa</span>{' '}
              dan salah satu verifikasi: PIN akses ini (jika diisi), Tanggal Lahir siswa
              (DD-MM-YYYY), No. HP Wali terdaftar, atau NISN. Setelah login, wali murid hanya dapat
              menginput absen kehadiran anaknya.
            </p>
          </div>
        </div>
      </AnimatedSection>

      <div className="flex justify-end">
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          type="submit"
          disabled={saving || totalWeight !== 100}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[#6D546E] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#574158] disabled:opacity-45"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Menyimpan Pengaturan...' : 'Simpan Pengaturan'}
        </motion.button>
      </div>
      </form>

      <AnimatedSection delay={0.22}>
        <form
          onSubmit={handleSaveAdminCredentials}
          className="rounded-[22px] border border-[#D9CCD7] bg-white p-6 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#423243]">
                Keamanan Akun Login Admin / Guru
              </h2>
              <p className="mt-0.5 text-xs text-[#756276]">
                Ubah username atau password yang digunakan untuk mengakses panel Admin & Guru.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECE4EB] px-3 py-1 text-xs font-semibold text-[#6D546E]">
                <KeyRound className="h-3.5 w-3.5" />
                Aktif: {adminSession.username}
              </span>
              <button
                type="button"
                onClick={() => setShowAdminPasswords((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-1 text-xs font-medium text-[#574158] hover:bg-[#ECE4EB]"
              >
                {showAdminPasswords ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" />
                    Sembunyikan
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    Tampilkan
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-admin-username"
                className="mb-1 block text-xs font-semibold text-[#574158]"
              >
                Username Admin / Guru <span className="text-red-500">*</span>
              </label>
              <input
                id="settings-admin-username"
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                required
                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm text-[#423243] focus:border-[#6D546E] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="settings-admin-current-pass"
                className="mb-1 block text-xs font-semibold text-[#574158]"
              >
                Password Saat Ini <span className="text-red-500">*</span>
              </label>
              <input
                id="settings-admin-current-pass"
                type={showAdminPasswords ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Masukkan password aktif saat ini"
                required
                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm text-[#423243] focus:border-[#6D546E] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="settings-admin-new-pass"
                className="mb-1 block text-xs font-semibold text-[#574158]"
              >
                Password Baru (min. 6 karakter) <span className="text-red-500">*</span>
              </label>
              <input
                id="settings-admin-new-pass"
                type={showAdminPasswords ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                required
                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm text-[#423243] focus:border-[#6D546E] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="settings-admin-confirm-pass"
                className="mb-1 block text-xs font-semibold text-[#574158]"
              >
                Konfirmasi Password Baru <span className="text-red-500">*</span>
              </label>
              <input
                id="settings-admin-confirm-pass"
                type={showAdminPasswords ? 'text' : 'password'}
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Ulangi password baru"
                required
                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm text-[#423243] focus:border-[#6D546E] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end border-t border-[#E5DAE4] pt-4">
            <button
              type="submit"
              disabled={savingCredentials}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-[#6D546E] bg-white px-5 py-2 text-xs font-semibold text-[#6D546E] hover:bg-[#ECE4EB] disabled:opacity-50"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {savingCredentials ? 'Memperbarui...' : 'Perbarui Username & Password'}
            </button>
          </div>
        </form>
      </AnimatedSection>

      <div className="flex justify-start pt-1">
        <button
          type="button"
          onClick={() => setResetConfirmOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-full border border-red-200 bg-white px-5 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50"
        >
          <RotateCcw className="h-4 w-4" />
          Reset dari Awal
        </button>
      </div>

      <ConfirmModal
        isOpen={resetConfirmOpen}
        title="Reset Aplikasi dari Awal?"
        description="Seluruh data kelas, siswa, absensi, nilai, serta identitas sekolah akan dihapus permanen dan aplikasi akan kembali ke Welcome Screen awal."
        confirmLabel={resetting ? 'Mereset...' : 'Ya, Reset dari Awal'}
        onConfirm={async () => {
          setResetting(true);
          try {
            await onResetFromStart();
            setResetConfirmOpen(false);
          } finally {
            setResetting(false);
          }
        }}
        onCancel={() => setResetConfirmOpen(false)}
      />
    </div>
  );
};
