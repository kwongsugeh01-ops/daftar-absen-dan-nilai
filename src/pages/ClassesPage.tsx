import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { BookOpen, Edit2, Eye, Plus, Search, Trash2, Users, X } from 'lucide-react';
import { deleteClassRecord, saveClassRecord } from '../db/database';
import type { AppSettings, SchoolClass, Student } from '../types/academic';
import { formatAcademicYearOptions } from '../utils/calculations';
import { ConfirmModal } from '../components/ConfirmModal';
import { EmptyState } from '../components/EmptyState';
import { AnimatedModal, AnimatedSection } from '../components/MotionPrimitives';

interface ClassesPageProps {
  classes: SchoolClass[];
  students: Student[];
  settings: AppSettings;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const ClassesPage: React.FC<ClassesPageProps> = ({
  classes,
  students,
  settings,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<SchoolClass | null>(null);
  const [name, setName] = useState('');
  const [homeroomTeacher, setHomeroomTeacher] = useState('');
  const [academicYear, setAcademicYear] = useState(settings.activeAcademicYear);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<SchoolClass | null>(null);
  const [viewingClass, setViewingClass] = useState<SchoolClass | null>(null);

  const studentCountByClass = useMemo(() => {
    const map = new Map<number, number>();
    for (const s of students) {
      map.set(s.classId, (map.get(s.classId) ?? 0) + 1);
    }
    return map;
  }, [students]);

  const yearOptions = useMemo(() => {
    const set = new Set(formatAcademicYearOptions(settings.activeAcademicYear));
    classes.forEach((c) => set.add(c.academicYear));
    return Array.from(set).sort();
  }, [classes, settings.activeAcademicYear]);

  const filteredClasses = useMemo(() => {
    return classes
      .filter((c) => {
        if (yearFilter !== 'ALL' && c.academicYear !== yearFilter) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            c.name.toLowerCase().includes(q) ||
            c.homeroomTeacher.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [classes, search, yearFilter]);

  const studentsInViewingClass = useMemo(() => {
    if (!viewingClass?.id) return [];
    return students
      .filter((s) => s.classId === viewingClass.id)
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
  }, [students, viewingClass]);

  const openAddModal = () => {
    setEditingClass(null);
    setName('');
    setHomeroomTeacher('');
    setAcademicYear(settings.activeAcademicYear);
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (cls: SchoolClass) => {
    setEditingClass(cls);
    setName(cls.name);
    setHomeroomTeacher(cls.homeroomTeacher);
    setAcademicYear(cls.academicYear);
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanTeacher = homeroomTeacher.trim();
    const cleanYear = academicYear.trim();

    if (!cleanName) {
      setFormError('Nama kelas wajib diisi.');
      return;
    }
    if (!cleanTeacher) {
      setFormError('Nama wali kelas wajib diisi.');
      return;
    }
    if (!cleanYear) {
      setFormError('Tahun ajaran wajib diisi.');
      return;
    }

    const duplicate = classes.find(
      (c) =>
        c.name.toLowerCase() === cleanName.toLowerCase() &&
        c.academicYear === cleanYear &&
        c.id !== editingClass?.id
    );
    if (duplicate) {
      setFormError(`Kelas "${cleanName}" pada tahun ajaran ${cleanYear} sudah terdaftar.`);
      return;
    }

    setSaving(true);
    try {
      if (editingClass?.id) {
        await saveClassRecord({
          id: editingClass.id,
          name: cleanName,
          homeroomTeacher: cleanTeacher,
          academicYear: cleanYear,
        });
        onNotify('success', `Data kelas ${cleanName} berhasil diperbarui.`);
      } else {
        await saveClassRecord({
          name: cleanName,
          homeroomTeacher: cleanTeacher,
          academicYear: cleanYear,
          createdAt: new Date().toISOString(),
        });
        onNotify('success', `Kelas ${cleanName} berhasil ditambahkan.`);
      }
      setFormOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan data kelas.';
      setFormError(msg);
      onNotify('error', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.id) return;
    const count = studentCountByClass.get(deleteTarget.id) ?? 0;
    if (count > 0) {
      onNotify(
        'error',
        `Kelas ${deleteTarget.name} masih memiliki ${count} siswa. Pindahkan atau hapus siswa terlebih dahulu.`
      );
      setDeleteTarget(null);
      return;
    }
    try {
      await deleteClassRecord(deleteTarget.id);
      onNotify('success', `Kelas ${deleteTarget.name} berhasil dihapus.`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menghapus kelas dari database.'
      );
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <AnimatedSection>
        <div className="flex flex-col gap-3 rounded-[22px] border border-[#D9CCD7] bg-[#E5DBE3] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#756276]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama kelas atau wali kelas..."
                className="w-full rounded-full border border-[#D5C6D3] bg-[#FAF8F5] py-2 pl-9 pr-4 text-sm text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#6D546E] focus:outline-none"
              />
            </div>
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              aria-label="Filter Tahun Ajaran"
              className="rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-4 py-2 text-sm text-[#423243] focus:border-[#6D546E] focus:outline-none"
            >
              <option value="ALL">Semua Tahun Ajaran</option>
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  TA {y}
                </option>
              ))}
            </select>
          </div>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#6D546E] px-5 py-2 text-sm font-medium text-white hover:bg-[#574158] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Tambah Kelas
          </motion.button>
        </div>
      </AnimatedSection>

      {/* Content */}
      {classes.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Belum Ada Data Kelas"
          description="Buat daftar kelas terlebih dahulu sebelum menambahkan data siswa, absensi harian, atau nilai akademik."
          actionLabel="Tambah Kelas Pertama"
          onAction={openAddModal}
        />
      ) : filteredClasses.length === 0 ? (
        <EmptyState
          icon={Search}
          title="Kelas Tidak Ditemukan"
          description="Tidak ada kelas yang cocok dengan kata kunci pencarian atau tahun ajaran yang dipilih."
          actionLabel="Reset Filter"
          onAction={() => {
            setSearch('');
            setYearFilter('ALL');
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
                    <th className="px-4 py-3.5">Nama Kelas</th>
                    <th className="px-4 py-3.5">Wali Kelas</th>
                    <th className="px-4 py-3.5">Tahun Ajaran</th>
                    <th className="px-4 py-3.5 text-right">Jumlah Siswa</th>
                    <th className="px-4 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E8EF]">
                  {filteredClasses.map((cls, idx) => {
                    const count = cls.id ? studentCountByClass.get(cls.id) ?? 0 : 0;
                    return (
                      <motion.tr
                        key={cls.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.18, delay: Math.min(idx * 0.02, 0.2) }}
                        className="hover:bg-[#FAF8F5] transition-colors"
                      >
                        <td className="px-4 py-3 text-[#756276] tabular-nums">{idx + 1}</td>
                        <td className="px-4 py-3 font-semibold text-[#423243]">{cls.name}</td>
                        <td className="px-4 py-3 text-[#574158]">{cls.homeroomTeacher}</td>
                        <td className="px-4 py-3 text-[#756276] tabular-nums">{cls.academicYear}</td>
                        <td className="px-4 py-3 text-right font-mono text-[#423243] tabular-nums">
                          {count} siswa
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewingClass(cls)}
                              className="inline-flex items-center gap-1 rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-medium text-[#423243] hover:bg-[#ECE4EB] whitespace-nowrap"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Siswa
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(cls)}
                              className="inline-flex items-center gap-1 rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-medium text-[#6D546E] hover:bg-[#ECE4EB] whitespace-nowrap"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(cls)}
                              className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 whitespace-nowrap"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Hapus
                            </button>
                          </div>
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

      {/* Animated Add / Edit Class Modal */}
      <AnimatedModal isOpen={formOpen} onClose={() => setFormOpen(false)} maxWidthClass="max-w-md">
        <div className="rounded-[22px] border border-[#D5C6D3] bg-[#FAF8F5] p-6 shadow-xl">
          <div className="flex items-center justify-between border-b border-[#E5DAE4] pb-4">
            <h2 className="font-display text-base font-bold text-[#423243]">
              {editingClass ? 'Edit Data Kelas' : 'Tambah Kelas Baru'}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg p-1 text-[#756276] hover:bg-[#ECE4EB] hover:text-[#423243]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSave} className="mt-4 space-y-4">
            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#574158]">
                Nama Kelas <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: X IPA 1 atau VII-A"
                className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm text-[#423243] focus:border-[#6D546E] focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#574158]">
                Wali Kelas <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={homeroomTeacher}
                onChange={(e) => setHomeroomTeacher(e.target.value)}
                placeholder="Nama lengkap wali kelas"
                className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm text-[#423243] focus:border-[#6D546E] focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#574158]">
                Tahun Ajaran <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                placeholder="2025/2026"
                className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm text-[#423243] focus:border-[#6D546E] focus:outline-none"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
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
                {saving ? 'Menyimpan...' : editingClass ? 'Simpan Perubahan' : 'Simpan Kelas'}
              </button>
            </div>
          </form>
        </div>
      </AnimatedModal>

      {/* Animated Class Students Viewer Modal */}
      <AnimatedModal
        isOpen={!!viewingClass}
        onClose={() => setViewingClass(null)}
        maxWidthClass="max-w-2xl"
      >
        {viewingClass && (
          <div className="flex max-h-[85vh] flex-col rounded-[22px] border border-[#D5C6D3] bg-[#FAF8F5] shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5DAE4] px-6 py-4">
              <div>
                <h2 className="font-display text-base font-bold text-[#423243]">
                  Daftar Siswa Kelas {viewingClass.name}
                </h2>
                <p className="mt-0.5 text-xs text-[#756276]">
                  Wali Kelas: {viewingClass.homeroomTeacher} · TA {viewingClass.academicYear} ·{' '}
                  {studentsInViewingClass.length} siswa
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingClass(null)}
                className="rounded-lg p-1 text-[#756276] hover:bg-[#ECE4EB] hover:text-[#423243]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {studentsInViewingClass.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <Users className="h-8 w-8 text-[#8B748C]" />
                  <p className="mt-2 text-sm font-medium text-[#423243]">
                    Belum ada siswa di kelas ini
                  </p>
                  <p className="mt-1 text-xs text-[#756276]">
                    Tambahkan siswa melalui menu Data Siswa lalu pilih kelas {viewingClass.name}.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E5DAE4] text-xs font-semibold text-[#756276]">
                    <tr>
                      <th className="pb-2.5">No</th>
                      <th className="pb-2.5">NIS</th>
                      <th className="pb-2.5">Nama Lengkap</th>
                      <th className="pb-2.5">Jenis Kelamin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0E8EF]">
                    {studentsInViewingClass.map((s, idx) => (
                      <tr key={s.id}>
                        <td className="py-2.5 text-[#756276] tabular-nums">{idx + 1}</td>
                        <td className="py-2.5 font-mono text-xs text-[#574158] tabular-nums">
                          {s.nis}
                        </td>
                        <td className="py-2.5 font-medium text-[#423243]">{s.fullName}</td>
                        <td className="py-2.5 text-[#756276]">{s.gender}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="border-t border-[#E5DAE4] px-6 py-3 text-right">
              <button
                type="button"
                onClick={() => setViewingClass(null)}
                className="rounded-xl border border-[#D5C6D3] bg-white px-4 py-1.5 text-sm font-medium text-[#423243] hover:bg-[#ECE4EB]/50"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </AnimatedModal>

      <ConfirmModal
        isOpen={!!deleteTarget}
        title={`Hapus Kelas ${deleteTarget?.name ?? ''}?`}
        description="Tindakan ini akan menghapus data kelas secara permanen dari penyimpanan lokal perangkat."
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
