import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Download,
  Edit2,
  Eye,
  FileSpreadsheet,
  FileText,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { db } from '../db/database';
import type {
  AppSettings,
  AttendanceRecord,
  Gender,
  GradeRecord,
  NavigationPage,
  SchoolClass,
  Student,
} from '../types/academic';
import { formatDateID, formatShortDateID } from '../utils/calculations';
import {
  downloadStudentTemplateExcel,
  exportStudentsExcel,
  exportStudentsPDF,
  parseStudentImportFile,
  type ParsedStudentImportResult,
} from '../utils/exporters';
import { ConfirmModal } from '../components/ConfirmModal';
import { EmptyState } from '../components/EmptyState';
import { AnimatedModal, AnimatedSection } from '../components/MotionPrimitives';

interface StudentsPageProps {
  students: Student[];
  classes: SchoolClass[];
  attendance: AttendanceRecord[];
  grades: GradeRecord[];
  settings: AppSettings;
  onNavigate: (page: NavigationPage) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

interface StudentFormState {
  nis: string;
  nisn: string;
  fullName: string;
  gender: Gender;
  birthPlace: string;
  birthDate: string;
  address: string;
  parentName: string;
  parentPhone: string;
  classId: string;
  academicYear: string;
}

export const StudentsPage: React.FC<StudentsPageProps> = ({
  students,
  classes,
  attendance,
  grades,
  settings,
  onNavigate,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<string>('ALL');

  const [formOpen, setFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [form, setForm] = useState<StudentFormState>({
    nis: '',
    nisn: '',
    fullName: '',
    gender: 'Laki-laki',
    birthPlace: '',
    birthDate: '',
    address: '',
    parentName: '',
    parentPhone: '',
    classId: '',
    academicYear: settings.activeAcademicYear,
  });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [detailStudent, setDetailStudent] = useState<Student | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<ParsedStudentImportResult | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const classMap = useMemo(() => {
    const map = new Map<number, SchoolClass>();
    classes.forEach((c) => {
      if (c.id !== undefined) map.set(c.id, c);
    });
    return map;
  }, [classes]);

  const filteredStudents = useMemo(() => {
    return students
      .filter((s) => {
        if (classFilter !== 'ALL' && String(s.classId) !== classFilter) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            s.fullName.toLowerCase().includes(q) ||
            s.nis.toLowerCase().includes(q) ||
            (s.nisn || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
  }, [students, classFilter, search]);

  const openAddModal = () => {
    if (classes.length === 0) {
      onNotify('info', 'Buat kelas terlebih dahulu sebelum menambahkan siswa.');
      onNavigate('classes');
      return;
    }
    setEditingStudent(null);
    setForm({
      nis: '',
      nisn: '',
      fullName: '',
      gender: 'Laki-laki',
      birthPlace: '',
      birthDate: '',
      address: '',
      parentName: '',
      parentPhone: '',
      classId: String(classes[0]?.id ?? ''),
      academicYear: settings.activeAcademicYear,
    });
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (s: Student) => {
    setEditingStudent(s);
    setForm({
      nis: s.nis,
      nisn: s.nisn || '',
      fullName: s.fullName,
      gender: s.gender,
      birthPlace: s.birthPlace || '',
      birthDate: s.birthDate || '',
      address: s.address || '',
      parentName: s.parentName || '',
      parentPhone: s.parentPhone || '',
      classId: String(s.classId),
      academicYear: s.academicYear || settings.activeAcademicYear,
    });
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const nis = form.nis.trim();
    const nisn = form.nisn.trim();
    const fullName = form.fullName.trim();
    const classId = Number(form.classId);

    if (!nis) {
      setFormError('NIS wajib diisi.');
      return;
    }
    if (!fullName) {
      setFormError('Nama lengkap siswa wajib diisi.');
      return;
    }
    if (!classId || !classMap.has(classId)) {
      setFormError('Pilih kelas yang valid.');
      return;
    }

    const dupNis = students.find(
      (s) => s.nis.toLowerCase() === nis.toLowerCase() && s.id !== editingStudent?.id
    );
    if (dupNis) {
      setFormError(`NIS ${nis} sudah digunakan oleh siswa "${dupNis.fullName}".`);
      return;
    }
    if (nisn) {
      const dupNisn = students.find(
        (s) => s.nisn && s.nisn === nisn && s.id !== editingStudent?.id
      );
      if (dupNisn) {
        setFormError(`NISN ${nisn} sudah digunakan oleh siswa "${dupNisn.fullName}".`);
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        nis,
        nisn,
        fullName,
        gender: form.gender,
        birthPlace: form.birthPlace.trim(),
        birthDate: form.birthDate,
        address: form.address.trim(),
        parentName: form.parentName.trim(),
        parentPhone: form.parentPhone.trim(),
        classId,
        academicYear: form.academicYear.trim() || settings.activeAcademicYear,
      };

      if (editingStudent?.id) {
        await db.students.update(editingStudent.id, payload);
        if (editingStudent.classId !== classId) {
          await db.attendance.where('studentId').equals(editingStudent.id).modify({ classId });
          await db.grades.where('studentId').equals(editingStudent.id).modify({ classId });
        }
        onNotify('success', `Data siswa ${fullName} berhasil diperbarui.`);
      } else {
        await db.students.add({
          ...payload,
          createdAt: new Date().toISOString(),
        });
        onNotify('success', `Siswa ${fullName} berhasil ditambahkan.`);
      }
      setFormOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan data siswa.';
      setFormError(msg);
      onNotify('error', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.id) return;
    try {
      const sid = deleteTarget.id;
      await db.transaction('rw', [db.students, db.attendance, db.grades], async () => {
        await db.attendance.where('studentId').equals(sid).delete();
        await db.grades.where('studentId').equals(sid).delete();
        await db.students.delete(sid);
      });
      onNotify('success', `Data siswa ${deleteTarget.fullName} beserta riwayatnya berhasil dihapus.`);
    } catch {
      onNotify('error', 'Gagal menghapus data siswa.');
    } finally {
      setDeleteTarget(null);
    }
  };

  const handleSelectImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const existingNis = new Set(students.map((s) => s.nis.trim()));
      const result = await parseStudentImportFile(
        file,
        classes,
        existingNis,
        settings.activeAcademicYear
      );
      setImportPreview(result);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal membaca file Excel/CSV.'
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCommitImport = async () => {
    if (!importPreview || importPreview.validRows.length === 0) return;
    setImporting(true);
    try {
      const now = new Date().toISOString();
      await db.students.bulkAdd(
        importPreview.validRows.map((row) => ({ ...row, createdAt: now }))
      );
      onNotify(
        'success',
        `Berhasil mengimpor ${importPreview.validRows.length} data siswa ke database lokal.`
      );
      setImportPreview(null);
      setImportOpen(false);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan data impor.'
      );
    } finally {
      setImporting(false);
    }
  };

  const detailStats = useMemo(() => {
    if (!detailStudent?.id) return null;
    const sid = detailStudent.id;
    const stuAtt = attendance.filter((a) => a.studentId === sid);
    const hadir = stuAtt.filter((a) => a.status === 'Hadir').length;
    const izin = stuAtt.filter((a) => a.status === 'Izin').length;
    const sakit = stuAtt.filter((a) => a.status === 'Sakit').length;
    const alpa = stuAtt.filter((a) => a.status === 'Alpa').length;
    const stuGrades = grades.filter((g) => g.studentId === sid);
    const avgGrade =
      stuGrades.length > 0
        ? stuGrades.reduce((sum, g) => sum + g.finalScore, 0) / stuGrades.length
        : 0;
    return { hadir, izin, sakit, alpa, stuGrades, avgGrade };
  }, [detailStudent, attendance, grades]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <AnimatedSection>
        <div className="flex flex-col gap-3 rounded-[22px] border border-[#D9CCD7] bg-[#E5DBE3] p-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#756276]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama siswa, NIS, atau NISN..."
                className="w-full rounded-full border border-[#D5C6D3] bg-[#FAF8F5] py-2 pl-9 pr-4 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:outline-none"
              />
            </div>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              aria-label="Filter Kelas"
              className="rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-4 py-2 text-sm text-[#423243] focus:border-[#6D546E] focus:outline-none"
            >
              <option value="ALL">Semua Kelas ({students.length})</option>
              {classes.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setImportPreview(null);
                setImportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-[#423243] hover:bg-white whitespace-nowrap shrink-0"
            >
              <Upload className="h-3.5 w-3.5 text-[#6D546E]" />
              Import Excel/CSV
            </button>
            <button
              type="button"
              disabled={filteredStudents.length === 0}
              onClick={() => exportStudentsExcel(filteredStudents, classMap)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-[#423243] hover:bg-white disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
              Excel
            </button>
            <button
              type="button"
              disabled={filteredStudents.length === 0}
              onClick={() =>
                exportStudentsPDF(
                  filteredStudents,
                  classMap,
                  settings,
                  classFilter !== 'ALL' ? `Kelas ${classMap.get(Number(classFilter))?.name ?? ''}` : undefined
                )
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-[#423243] hover:bg-white disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <FileText className="h-3.5 w-3.5 text-red-600" />
              PDF
            </button>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#6D546E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#574158] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Tambah Siswa
            </motion.button>
          </div>
        </div>
      </AnimatedSection>

      {/* Content */}
      {classes.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Belum Ada Kelas Terdaftar"
          description="Data siswa wajib terhubung ke kelas. Buat minimal satu kelas di menu Manajemen Kelas sebelum menambahkan siswa."
          actionLabel="Buka Manajemen Kelas"
          onAction={() => onNavigate('classes')}
        />
      ) : students.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Belum Ada Data Siswa"
          description="Tambahkan data siswa secara manual atau impor daftar siswa dari file Excel (.xlsx) atau CSV."
          actionLabel="Tambah Siswa Pertama"
          onAction={openAddModal}
          secondaryLabel="Import Excel / CSV"
          onSecondaryAction={() => setImportOpen(true)}
        />
      ) : filteredStudents.length === 0 ? (
        <EmptyState
          icon={Search}
          title="Siswa Tidak Ditemukan"
          description="Tidak ada data siswa yang sesuai dengan kata kunci atau kelas yang dipilih."
          actionLabel="Reset Pencarian"
          onAction={() => {
            setSearch('');
            setClassFilter('ALL');
          }}
        />
      ) : (
        <AnimatedSection delay={0.05}>
          <div className="overflow-hidden rounded-[22px] border border-[#D9CCD7] bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E5DAE4] bg-[#ECE4EB]/65 text-xs font-semibold text-[#574158]">
                  <tr>
                    <th className="px-4 py-3.5 w-12">No</th>
                    <th className="px-4 py-3.5">NIS / NISN</th>
                    <th className="px-4 py-3.5">Nama Lengkap</th>
                    <th className="px-4 py-3.5">L/P</th>
                    <th className="px-4 py-3.5">Kelas</th>
                    <th className="px-4 py-3.5">Orang Tua / Wali</th>
                    <th className="px-4 py-3.5">No. HP</th>
                    <th className="px-4 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E8EF]">
                  {filteredStudents.map((s, idx) => (
                    <motion.tr
                      key={s.id}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.16, delay: Math.min(idx * 0.015, 0.2) }}
                      className="hover:bg-[#FAF8F5] transition-colors"
                    >
                      <td className="px-4 py-3 text-[#756276] tabular-nums">{idx + 1}</td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">
                        <div className="font-semibold text-[#423243]">{s.nis}</div>
                        {s.nisn && <div className="text-[#8E7A8F]">NISN: {s.nisn}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#423243]">{s.fullName}</div>
                        {(s.birthPlace || s.birthDate) && (
                          <div className="text-xs text-[#756276]">
                            {s.birthPlace || '-'}, {formatShortDateID(s.birthDate)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[#574158]">{s.gender === 'Laki-laki' ? 'L' : 'P'}</td>
                      <td className="px-4 py-3 font-semibold text-[#6D546E]">
                        {classMap.get(s.classId)?.name || '-'}
                      </td>
                      <td className="px-4 py-3 text-[#574158]">{s.parentName || '-'}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[#756276] tabular-nums">
                        {s.parentPhone || '-'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailStudent(s)}
                            className="inline-flex items-center gap-1 rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-medium text-[#423243] hover:bg-[#ECE4EB] whitespace-nowrap"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Profil
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(s)}
                            className="inline-flex items-center gap-1 rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-medium text-[#6D546E] hover:bg-[#ECE4EB] whitespace-nowrap"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(s)}
                            className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 whitespace-nowrap"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Hapus
                          </button>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-[#E5DAE4] bg-[#FAF8F5] px-4 py-2.5 text-xs text-[#756276]">
              Menampilkan <strong className="text-[#423243] tabular-nums">{filteredStudents.length}</strong> dari{' '}
              <strong className="text-[#423243] tabular-nums">{students.length}</strong> siswa
            </div>
          </div>
        </AnimatedSection>
      )}

      {/* Animated Add / Edit Student Modal */}
      <AnimatedModal isOpen={formOpen} onClose={() => setFormOpen(false)} maxWidthClass="max-w-2xl">
        <div className="flex max-h-[90vh] flex-col rounded-[22px] border border-[#D5C6D3] bg-[#FAF8F5] shadow-xl">
          <div className="flex items-center justify-between border-b border-[#E5DAE4] px-6 py-4">
            <h2 className="font-display text-base font-bold text-[#423243]">
              {editingStudent ? 'Edit Biodata Siswa' : 'Tambah Data Siswa Baru'}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg p-1 text-[#756276] hover:bg-[#ECE4EB] hover:text-[#423243]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-4">
            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#574158]">
                  NIS <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.nis}
                  onChange={(e) => setForm({ ...form, nis: e.target.value })}
                  placeholder="Contoh: 2025001"
                  className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#574158]">NISN</label>
                <input
                  type="text"
                  value={form.nisn}
                  onChange={(e) => setForm({ ...form, nisn: e.target.value })}
                  placeholder="10 digit NISN"
                  className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#574158]">
                  Nama Lengkap Siswa <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="Nama lengkap sesuai akta/ijazah"
                  className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#574158]">
                  Jenis Kelamin <span className="text-red-500">*</span>
                </label>
                <select
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value as Gender })}
                  className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                >
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#574158]">
                  Kelas <span className="text-red-500">*</span>
                </label>
                <select
                  value={form.classId}
                  onChange={(e) => {
                    const cls = classMap.get(Number(e.target.value));
                    setForm({
                      ...form,
                      classId: e.target.value,
                      academicYear: cls?.academicYear || form.academicYear,
                    });
                  }}
                  className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                  required
                >
                  <option value="">-- Pilih Kelas --</option>
                  {classes.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name} ({c.academicYear})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#574158]">
                  Tempat Lahir
                </label>
                <input
                  type="text"
                  value={form.birthPlace}
                  onChange={(e) => setForm({ ...form, birthPlace: e.target.value })}
                  placeholder="Kota kelahiran"
                  className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#574158]">
                  Tanggal Lahir
                </label>
                <input
                  type="date"
                  value={form.birthDate}
                  onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
                  className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#574158]">Alamat</label>
                <textarea
                  rows={2}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Alamat tempat tinggal siswa"
                  className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#574158]">
                  Nama Orang Tua / Wali
                </label>
                <input
                  type="text"
                  value={form.parentName}
                  onChange={(e) => setForm({ ...form, parentName: e.target.value })}
                  placeholder="Nama ayah / ibu / wali"
                  className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#574158]">
                  Nomor HP Orang Tua
                </label>
                <input
                  type="tel"
                  value={form.parentPhone}
                  onChange={(e) => setForm({ ...form, parentPhone: e.target.value })}
                  placeholder="08xxxxxxxxxx"
                  className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#574158]">
                  Tahun Ajaran
                </label>
                <input
                  type="text"
                  value={form.academicYear}
                  onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                  className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-[#E5DAE4] pt-4">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-xl border border-[#D5C6D3] bg-white px-4 py-2 text-sm font-medium text-[#423243] hover:bg-[#ECE4EB]/50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#6D546E] px-4 py-2 text-sm font-medium text-white hover:bg-[#574158] disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : editingStudent ? 'Simpan Perubahan' : 'Simpan Siswa'}
              </button>
            </div>
          </form>
        </div>
      </AnimatedModal>

      {/* Animated Detail Profile Modal */}
      <AnimatedModal
        isOpen={!!detailStudent}
        onClose={() => setDetailStudent(null)}
        maxWidthClass="max-w-2xl"
      >
        {detailStudent && (
          <div className="flex max-h-[90vh] flex-col rounded-[22px] border border-[#D5C6D3] bg-[#FAF8F5] shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5DAE4] px-6 py-4">
              <div>
                <h2 className="font-display text-base font-bold text-[#423243]">
                  Profil Lengkap Siswa
                </h2>
                <p className="mt-0.5 text-xs text-[#756276]">
                  NIS {detailStudent.nis} · {classMap.get(detailStudent.classId)?.name || '-'} · TA{' '}
                  {detailStudent.academicYear}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailStudent(null)}
                className="rounded-lg p-1 text-[#756276] hover:bg-[#ECE4EB] hover:text-[#423243]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="grid grid-cols-1 gap-x-6 gap-y-3 border-b border-[#E5DAE4] pb-5 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs text-[#756276]">Nama Lengkap</p>
                  <p className="font-semibold text-[#423243]">{detailStudent.fullName}</p>
                </div>
                <div>
                  <p className="text-xs text-[#756276]">Jenis Kelamin</p>
                  <p className="font-medium text-[#423243]">{detailStudent.gender}</p>
                </div>
                <div>
                  <p className="text-xs text-[#756276]">NIS / NISN</p>
                  <p className="font-mono text-[#423243] tabular-nums">
                    {detailStudent.nis} / {detailStudent.nisn || '-'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#756276]">Tempat, Tanggal Lahir</p>
                  <p className="font-medium text-[#423243]">
                    {detailStudent.birthPlace || '-'}, {formatDateID(detailStudent.birthDate)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#756276]">Orang Tua / Wali</p>
                  <p className="font-medium text-[#423243]">{detailStudent.parentName || '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-[#756276]">Nomor HP Orang Tua</p>
                  <p className="font-mono text-[#423243] tabular-nums">
                    {detailStudent.parentPhone || '-'}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-xs text-[#756276]">Alamat</p>
                  <p className="text-[#423243]">{detailStudent.address || '-'}</p>
                </div>
              </div>

              {detailStats && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div className="rounded-2xl border border-[#D9CCD7] bg-white p-3">
                    <p className="text-xs text-[#756276]">Hadir</p>
                    <p className="mt-1 font-mono text-lg font-bold text-emerald-700 tabular-nums">
                      {detailStats.hadir}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#D9CCD7] bg-white p-3">
                    <p className="text-xs text-[#756276]">Izin</p>
                    <p className="mt-1 font-mono text-lg font-bold text-sky-700 tabular-nums">
                      {detailStats.izin}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#D9CCD7] bg-white p-3">
                    <p className="text-xs text-[#756276]">Sakit</p>
                    <p className="mt-1 font-mono text-lg font-bold text-amber-600 tabular-nums">
                      {detailStats.sakit}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#D9CCD7] bg-white p-3">
                    <p className="text-xs text-[#756276]">Alpa</p>
                    <p className="mt-1 font-mono text-lg font-bold text-red-600 tabular-nums">
                      {detailStats.alpa}
                    </p>
                  </div>
                  <div className="col-span-2 rounded-2xl border border-[#D9CCD7] bg-white p-3 sm:col-span-1">
                    <p className="text-xs text-[#756276]">Rata-rata</p>
                    <p className="mt-1 font-mono text-lg font-bold text-[#6D546E] tabular-nums">
                      {detailStats.stuGrades.length > 0 ? detailStats.avgGrade.toFixed(1) : '-'}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#E5DAE4] px-6 py-3">
              <button
                type="button"
                onClick={() => {
                  const target = detailStudent;
                  setDetailStudent(null);
                  openEditModal(target);
                }}
                className="rounded-xl border border-[#D5C6D3] bg-white px-4 py-1.5 text-sm font-medium text-[#423243] hover:bg-[#ECE4EB]/50"
              >
                Edit Biodata
              </button>
              <button
                type="button"
                onClick={() => setDetailStudent(null)}
                className="rounded-xl bg-[#6D546E] px-4 py-1.5 text-sm font-medium text-white hover:bg-[#574158]"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </AnimatedModal>

      {/* Animated Import Modal */}
      <AnimatedModal isOpen={importOpen} onClose={() => setImportOpen(false)} maxWidthClass="max-w-2xl">
        <div className="flex max-h-[90vh] flex-col rounded-[22px] border border-[#D5C6D3] bg-[#FAF8F5] shadow-xl">
          <div className="flex items-center justify-between border-b border-[#E5DAE4] px-6 py-4">
            <h2 className="font-display text-base font-bold text-[#423243]">
              Import Data Siswa dari Excel / CSV
            </h2>
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="rounded-lg p-1 text-[#756276] hover:bg-[#ECE4EB] hover:text-[#423243]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            <div className="rounded-2xl border border-[#D5C6D3] bg-[#ECE4EB]/60 p-4 text-xs leading-relaxed text-[#574158]">
              <p className="font-semibold text-[#423243]">Panduan Format Kolom:</p>
              <p className="mt-1">
                Kolom wajib: <strong>NIS</strong>, <strong>Nama Lengkap</strong>, dan{' '}
                <strong>Kelas</strong> (nama kelas harus sudah terdaftar di Manajemen Kelas).
                Kolom opsional: NISN, Jenis Kelamin, Tempat Lahir, Tanggal Lahir (YYYY-MM-DD),
                Alamat, Nama Orang Tua, Nomor HP Orang Tua, Tahun Ajaran.
              </p>
              <button
                type="button"
                onClick={() => downloadStudentTemplateExcel(classes, settings.activeAcademicYear)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-[#D5C6D3] bg-white px-3 py-1.5 text-xs font-medium text-[#423243] hover:bg-[#FAF8F5]"
              >
                <Download className="h-3.5 w-3.5 text-[#6D546E]" />
                Unduh Template Excel (.xlsx)
              </button>
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleSelectImportFile}
                className="block w-full text-sm text-[#574158] file:mr-4 file:rounded-xl file:border-0 file:bg-[#6D546E] file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-[#574158]"
              />
            </div>

            {importPreview && (
              <div className="space-y-3">
                <div className="flex items-center gap-4 text-sm">
                  <span className="font-medium text-emerald-700">
                    Siap diimpor: {importPreview.validRows.length} siswa
                  </span>
                  <span aria-hidden="true" className="text-[#D5C6D3]">
                    ·
                  </span>
                  <span className="font-medium text-red-600">
                    Ditolak/Error: {importPreview.errors.length} baris
                  </span>
                </div>

                {importPreview.errors.length > 0 && (
                  <div className="max-h-40 overflow-y-auto rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 space-y-1">
                    {importPreview.errors.map((err, i) => (
                      <p key={i}>• {err}</p>
                    ))}
                  </div>
                )}

                {importPreview.validRows.length > 0 && (
                  <div className="max-h-48 overflow-auto rounded-xl border border-[#D5C6D3] bg-white">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#ECE4EB]/65 font-semibold text-[#574158]">
                        <tr>
                          <th className="px-3 py-2">NIS</th>
                          <th className="px-3 py-2">Nama Lengkap</th>
                          <th className="px-3 py-2">L/P</th>
                          <th className="px-3 py-2">Kelas</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0E8EF]">
                        {importPreview.validRows.slice(0, 20).map((row, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-1.5 font-mono">{row.nis}</td>
                            <td className="px-3 py-1.5">{row.fullName}</td>
                            <td className="px-3 py-1.5">{row.gender}</td>
                            <td className="px-3 py-1.5">{classMap.get(row.classId)?.name}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#E5DAE4] px-6 py-4">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="rounded-xl border border-[#D5C6D3] bg-white px-4 py-2 text-sm font-medium text-[#423243] hover:bg-[#ECE4EB]/50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!importPreview || importPreview.validRows.length === 0 || importing}
              onClick={handleCommitImport}
              className="rounded-xl bg-[#6D546E] px-4 py-2 text-sm font-medium text-white hover:bg-[#574158] disabled:opacity-40"
            >
              {importing
                ? 'Mengimpor...'
                : `Import ${importPreview?.validRows.length ?? 0} Siswa`}
            </button>
          </div>
        </div>
      </AnimatedModal>

      <ConfirmModal
        isOpen={!!deleteTarget}
        title={`Hapus Siswa ${deleteTarget?.fullName ?? ''}?`}
        description="Seluruh biodata, riwayat absensi, dan nilai milik siswa ini juga akan dihapus secara permanen."
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
