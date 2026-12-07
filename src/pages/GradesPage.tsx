import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  Edit2,
  FileSpreadsheet,
  FileText,
  Plus,
  Save,
  Search,
  TableProperties,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteGradeRecord,
  saveGradeRecord,
  saveGradesBulkRecord,
} from '../db/database';
import type {
  AppSettings,
  GradeRecord,
  NavigationPage,
  SchoolClass,
  SemesterType,
  Student,
} from '../types/academic';
import { calculateFinalScore, clampScore, getPredicate } from '../utils/calculations';
import { exportGradesExcel, exportGradesPDF, type GradeExportRow } from '../utils/exporters';
import { ConfirmModal } from '../components/ConfirmModal';
import { EmptyState } from '../components/EmptyState';
import { AnimatedModal, AnimatedSection } from '../components/MotionPrimitives';

interface GradesPageProps {
  classes: SchoolClass[];
  students: Student[];
  grades: GradeRecord[];
  settings: AppSettings;
  onNavigate: (page: NavigationPage) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

interface BulkDraftRow {
  studentId: number;
  tugas: string;
  harian: string;
  praktik: string;
  uts: string;
  uas: string;
  existingId?: number;
}

export const GradesPage: React.FC<GradesPageProps> = ({
  classes,
  students,
  grades,
  settings,
  onNavigate,
  onNotify,
}) => {
  const [mode, setMode] = useState<'list' | 'bulk'>('list');

  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [semesterFilter, setSemesterFilter] = useState<string>(settings.activeSemester);
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingGrade, setEditingGrade] = useState<GradeRecord | null>(null);
  const [formClassId, setFormClassId] = useState<string>('');
  const [formStudentId, setFormStudentId] = useState<string>('');
  const [formSubject, setFormSubject] = useState<string>(settings.subjects[0] || 'Matematika');
  const [formSemester, setFormSemester] = useState<SemesterType>(settings.activeSemester);
  const [formAcademicYear, setFormAcademicYear] = useState<string>(settings.activeAcademicYear);
  const [formScores, setFormScores] = useState({
    tugas: '0',
    harian: '0',
    praktik: '0',
    uts: '0',
    uas: '0',
  });
  const [formError, setFormError] = useState('');
  const [savingSingle, setSavingSingle] = useState(false);

  const [bulkClassId, setBulkClassId] = useState<string>('');
  const [bulkSubject, setBulkSubject] = useState<string>(settings.subjects[0] || 'Matematika');
  const [bulkSemester, setBulkSemester] = useState<SemesterType>(settings.activeSemester);
  const [bulkAcademicYear, setBulkAcademicYear] = useState<string>(settings.activeAcademicYear);
  const [bulkRows, setBulkRows] = useState<Record<number, BulkDraftRow>>({});
  const [savingBulk, setSavingBulk] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<GradeRecord | null>(null);

  const classMap = useMemo(() => {
    const map = new Map<number, SchoolClass>();
    classes.forEach((c) => {
      if (c.id !== undefined) map.set(c.id, c);
    });
    return map;
  }, [classes]);

  const studentMap = useMemo(() => {
    const map = new Map<number, Student>();
    students.forEach((s) => {
      if (s.id !== undefined) map.set(s.id, s);
    });
    return map;
  }, [students]);

  useEffect(() => {
    if (!bulkClassId && classes[0]?.id !== undefined) {
      setBulkClassId(String(classes[0].id));
    }
  }, [classes, bulkClassId]);

  const bulkClassStudents = useMemo(() => {
    const cid = Number(bulkClassId);
    if (!cid) return [];
    return students
      .filter((s) => s.classId === cid)
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
  }, [students, bulkClassId]);

  useEffect(() => {
    const cid = Number(bulkClassId);
    if (!cid) {
      setBulkRows({});
      return;
    }
    const existingMap = new Map<number, GradeRecord>();
    grades
      .filter(
        (g) =>
          g.classId === cid &&
          g.subject === bulkSubject &&
          g.semester === bulkSemester &&
          g.academicYear === bulkAcademicYear
      )
      .forEach((g) => existingMap.set(g.studentId, g));

    const next: Record<number, BulkDraftRow> = {};
    for (const s of bulkClassStudents) {
      if (s.id === undefined) continue;
      const ex = existingMap.get(s.id);
      next[s.id] = {
        studentId: s.id,
        tugas: ex ? String(ex.tugas) : '',
        harian: ex ? String(ex.harian) : '',
        praktik: ex ? String(ex.praktik) : '',
        uts: ex ? String(ex.uts) : '',
        uas: ex ? String(ex.uas) : '',
        existingId: ex?.id,
      };
    }
    setBulkRows(next);
  }, [bulkClassStudents, bulkClassId, bulkSubject, bulkSemester, bulkAcademicYear, grades]);

  const rankedRows: (GradeExportRow & { raw: GradeRecord })[] = useMemo(() => {
    const filtered = grades.filter((g) => {
      if (classFilter !== 'ALL' && String(g.classId) !== classFilter) return false;
      if (subjectFilter !== 'ALL' && g.subject !== subjectFilter) return false;
      if (semesterFilter !== 'ALL' && g.semester !== semesterFilter) return false;
      if (search.trim()) {
        const stu = studentMap.get(g.studentId);
        const q = search.toLowerCase();
        if (
          !stu ||
          (!stu.fullName.toLowerCase().includes(q) && !stu.nis.toLowerCase().includes(q))
        ) {
          return false;
        }
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => b.finalScore - a.finalScore);
    return sorted.map((g, idx) => {
      const stu = studentMap.get(g.studentId);
      const cls = classMap.get(g.classId);
      return {
        rank: idx + 1,
        nis: stu?.nis || '-',
        studentName: stu?.fullName || 'Siswa Dihapus',
        className: cls?.name || '-',
        subject: g.subject,
        semester: g.semester,
        academicYear: g.academicYear,
        tugas: g.tugas,
        harian: g.harian,
        praktik: g.praktik,
        uts: g.uts,
        uas: g.uas,
        finalScore: g.finalScore,
        predicate: g.predicate,
        raw: g,
      };
    });
  }, [grades, classFilter, subjectFilter, semesterFilter, search, studentMap, classMap]);

  const studentsForModalClass = useMemo(() => {
    const cid = Number(formClassId);
    if (!cid) return [];
    return students
      .filter((s) => s.classId === cid)
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
  }, [students, formClassId]);

  const liveModalFinal = useMemo(() => {
    const scores = {
      tugas: clampScore(Number(formScores.tugas || 0)),
      harian: clampScore(Number(formScores.harian || 0)),
      praktik: clampScore(Number(formScores.praktik || 0)),
      uts: clampScore(Number(formScores.uts || 0)),
      uas: clampScore(Number(formScores.uas || 0)),
    };
    const finalScore = calculateFinalScore(scores, settings.weights);
    const pred = getPredicate(finalScore, settings.predicateRules);
    return { finalScore, pred };
  }, [formScores, settings.weights, settings.predicateRules]);

  const openAddModal = () => {
    const defaultCid = classes[0]?.id !== undefined ? String(classes[0].id) : '';
    const firstStu = students.find((s) => String(s.classId) === defaultCid);
    setEditingGrade(null);
    setFormClassId(defaultCid);
    setFormStudentId(firstStu?.id !== undefined ? String(firstStu.id) : '');
    setFormSubject(settings.subjects[0] || 'Matematika');
    setFormSemester(settings.activeSemester);
    setFormAcademicYear(settings.activeAcademicYear);
    setFormScores({ tugas: '0', harian: '0', praktik: '0', uts: '0', uas: '0' });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (g: GradeRecord) => {
    setEditingGrade(g);
    setFormClassId(String(g.classId));
    setFormStudentId(String(g.studentId));
    setFormSubject(g.subject);
    setFormSemester(g.semester);
    setFormAcademicYear(g.academicYear);
    setFormScores({
      tugas: String(g.tugas),
      harian: String(g.harian),
      praktik: String(g.praktik),
      uts: String(g.uts),
      uas: String(g.uas),
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSaveSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    const cid = Number(formClassId);
    const sid = Number(formStudentId);
    if (!cid || !sid) {
      setFormError('Pilih kelas dan siswa terlebih dahulu.');
      return;
    }
    if (!formSubject.trim()) {
      setFormError('Mata pelajaran wajib diisi.');
      return;
    }

    const nums = {
      tugas: Number(formScores.tugas),
      harian: Number(formScores.harian),
      praktik: Number(formScores.praktik),
      uts: Number(formScores.uts),
      uas: Number(formScores.uas),
    };
    for (const [k, v] of Object.entries(nums)) {
      if (Number.isNaN(v) || v < 0 || v > 100) {
        setFormError(`Nilai ${k.toUpperCase()} harus berada antara 0 sampai 100.`);
        return;
      }
    }

    const duplicate = grades.find(
      (g) =>
        g.studentId === sid &&
        g.subject === formSubject &&
        g.semester === formSemester &&
        g.academicYear === formAcademicYear &&
        g.id !== editingGrade?.id
    );
    if (duplicate) {
      setFormError(
        'Nilai untuk siswa, mata pelajaran, semester, dan tahun ajaran ini sudah ada. Silakan edit data yang sudah ada.'
      );
      return;
    }

    const finalScore = calculateFinalScore(nums, settings.weights);
    const predicate = getPredicate(finalScore, settings.predicateRules).grade;

    setSavingSingle(true);
    try {
      const payload = {
        studentId: sid,
        classId: cid,
        subject: formSubject,
        semester: formSemester,
        academicYear: formAcademicYear,
        tugas: clampScore(nums.tugas),
        harian: clampScore(nums.harian),
        praktik: clampScore(nums.praktik),
        uts: clampScore(nums.uts),
        uas: clampScore(nums.uas),
        finalScore,
        predicate,
        updatedAt: new Date().toISOString(),
      };
      if (editingGrade?.id) {
        await saveGradeRecord({ ...payload, id: editingGrade.id });
        onNotify('success', 'Nilai siswa berhasil diperbarui.');
      } else {
        await saveGradeRecord(payload);
        onNotify('success', 'Nilai siswa berhasil ditambahkan.');
      }
      setModalOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan nilai.';
      setFormError(msg);
      onNotify('error', msg);
    } finally {
      setSavingSingle(false);
    }
  };

  const handleBulkCellChange = (
    studentId: number,
    field: 'tugas' | 'harian' | 'praktik' | 'uts' | 'uas',
    val: string
  ) => {
    setBulkRows((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] ?? {
          studentId,
          tugas: '',
          harian: '',
          praktik: '',
          uts: '',
          uas: '',
        }),
        [field]: val,
      },
    }));
  };

  const handleSaveBulk = async () => {
    const cid = Number(bulkClassId);
    if (!cid || bulkClassStudents.length === 0) return;

    const toSave: GradeRecord[] = [];
    for (const s of bulkClassStudents) {
      if (s.id === undefined) continue;
      const row = bulkRows[s.id];
      if (!row) continue;
      const hasAnyInput =
        row.tugas !== '' ||
        row.harian !== '' ||
        row.praktik !== '' ||
        row.uts !== '' ||
        row.uas !== '';
      if (!hasAnyInput && !row.existingId) continue;

      const scores = {
        tugas: clampScore(Number(row.tugas || 0)),
        harian: clampScore(Number(row.harian || 0)),
        praktik: clampScore(Number(row.praktik || 0)),
        uts: clampScore(Number(row.uts || 0)),
        uas: clampScore(Number(row.uas || 0)),
      };
      const finalScore = calculateFinalScore(scores, settings.weights);
      const predicate = getPredicate(finalScore, settings.predicateRules).grade;
      toSave.push({
        ...(row.existingId ? { id: row.existingId } : {}),
        studentId: s.id,
        classId: cid,
        subject: bulkSubject,
        semester: bulkSemester,
        academicYear: bulkAcademicYear,
        ...scores,
        finalScore,
        predicate,
        updatedAt: new Date().toISOString(),
      });
    }

    if (toSave.length === 0) {
      onNotify('info', 'Isi minimal satu nilai siswa sebelum menyimpan.');
      return;
    }

    setSavingBulk(true);
    try {
      await saveGradesBulkRecord(toSave);
      onNotify(
        'success',
        `Berhasil menyimpan ${toSave.length} nilai mata pelajaran ${bulkSubject}.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menyimpan nilai massal.'
      );
    } finally {
      setSavingBulk(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.id) return;
    try {
      await deleteGradeRecord(deleteTarget.id);
      onNotify('success', 'Data nilai berhasil dihapus.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menghapus data nilai.'
      );
    } finally {
      setDeleteTarget(null);
    }
  };

  if (classes.length === 0 || students.length === 0) {
    return (
      <EmptyState
        icon={Award}
        title="Data Kelas & Siswa Diperlukan"
        description="Tambahkan kelas dan data siswa terlebih dahulu untuk mulai menginput dan mengelola nilai akademik."
        actionLabel={classes.length === 0 ? 'Buka Manajemen Kelas' : 'Buka Data Siswa'}
        onAction={() => onNavigate(classes.length === 0 ? 'classes' : 'students')}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Mode Switcher with gliding tab */}
      <AnimatedSection>
        <div className="flex flex-col gap-3 rounded-[22px] border border-[#D9CCD7] bg-[#E5DBE3] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-full border border-[#D5C6D3] bg-[#FAF8F5] p-1 gap-1">
            {(
              [
                { id: 'list', label: 'Daftar & Ranking Nilai', icon: Award },
                { id: 'bulk', label: 'Input Massal (Spreadsheet)', icon: TableProperties },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMode(tab.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isActive ? 'text-white' : 'text-[#574158] hover:text-[#423243]'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="gradesModeGlide"
                      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[#6D546E]"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="text-xs text-[#574158] tabular-nums">
            Bobot aktif: Tugas {settings.weights.tugas}% · Harian {settings.weights.harian}% ·
            Praktik {settings.weights.praktik}% · UTS {settings.weights.uts}% · UAS{' '}
            {settings.weights.uas}%
          </div>
        </div>
      </AnimatedSection>

      {mode === 'list' ? (
        <>
          <AnimatedSection delay={0.04}>
            <div className="rounded-[22px] border border-[#D9CCD7] bg-[#E5DBE3] p-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#756276]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari nama siswa atau NIS..."
                    className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] py-2 pl-9 pr-3 text-sm focus:border-[#6D546E] focus:outline-none"
                  />
                </div>

                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                >
                  <option value="ALL">Semua Kelas</option>
                  {classes.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <select
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                  className="rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                >
                  <option value="ALL">Semua Mata Pelajaran</option>
                  {settings.subjects.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>

                <select
                  value={semesterFilter}
                  onChange={(e) => setSemesterFilter(e.target.value)}
                  className="rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                >
                  <option value="ALL">Semua Semester</option>
                  <option value="Ganjil">Semester Ganjil</option>
                  <option value="Genap">Semester Genap</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#D5C6D3] pt-3">
                <button
                  type="button"
                  disabled={rankedRows.length === 0}
                  onClick={() => exportGradesExcel(rankedRows)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-[#423243] hover:bg-white disabled:opacity-40 whitespace-nowrap"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                  Export Excel
                </button>
                <button
                  type="button"
                  disabled={rankedRows.length === 0}
                  onClick={() =>
                    exportGradesPDF(
                      rankedRows,
                      settings,
                      `Semester: ${semesterFilter === 'ALL' ? 'Semua' : semesterFilter} · Mapel: ${subjectFilter === 'ALL' ? 'Semua' : subjectFilter}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-[#423243] hover:bg-white disabled:opacity-40 whitespace-nowrap"
                >
                  <FileText className="h-3.5 w-3.5 text-red-600" />
                  Export PDF
                </button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  onClick={openAddModal}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#6D546E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#574158] whitespace-nowrap"
                >
                  <Plus className="h-4 w-4" />
                  Input Nilai Satuan
                </motion.button>
              </div>
            </div>
          </AnimatedSection>

          {grades.length === 0 ? (
            <EmptyState
              icon={Award}
              title="Belum Ada Data Nilai"
              description="Mulai input nilai siswa secara satuan atau gunakan mode Spreadsheet untuk menginput nilai seluruh kelas sekaligus."
              actionLabel="Input Nilai Satuan"
              onAction={openAddModal}
              secondaryLabel="Input Massal (Spreadsheet)"
              onSecondaryAction={() => setMode('bulk')}
            />
          ) : rankedRows.length === 0 ? (
            <EmptyState
              icon={Search}
              title="Nilai Tidak Ditemukan"
              description="Tidak ada data nilai yang sesuai dengan filter kelas, mata pelajaran, atau semester."
              actionLabel="Reset Filter"
              onAction={() => {
                setClassFilter('ALL');
                setSubjectFilter('ALL');
                setSemesterFilter('ALL');
                setSearch('');
              }}
            />
          ) : (
            <AnimatedSection delay={0.08}>
              <div className="overflow-hidden rounded-[22px] border border-[#D9CCD7] bg-white shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#E5DAE4] bg-[#ECE4EB]/65 text-xs font-semibold text-[#574158]">
                      <tr>
                        <th className="px-3 py-3.5 w-14">Rank</th>
                        <th className="px-3 py-3.5">Siswa</th>
                        <th className="px-3 py-3.5">Kelas</th>
                        <th className="px-3 py-3.5">Mata Pelajaran</th>
                        <th className="px-3 py-3.5">Sem</th>
                        <th className="px-3 py-3.5 text-right">Tugas</th>
                        <th className="px-3 py-3.5 text-right">Harian</th>
                        <th className="px-3 py-3.5 text-right">Praktik</th>
                        <th className="px-3 py-3.5 text-right">UTS</th>
                        <th className="px-3 py-3.5 text-right">UAS</th>
                        <th className="px-3 py-3.5 text-right">Akhir</th>
                        <th className="px-3 py-3.5 text-center">Pred</th>
                        <th className="px-3 py-3.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0E8EF]">
                      {rankedRows.map((r) => (
                        <tr key={r.raw.id} className="hover:bg-[#FAF8F5]">
                          <td className="px-3 py-3 font-mono font-bold text-[#6D546E] tabular-nums">
                            #{r.rank}
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-medium text-[#423243]">{r.studentName}</div>
                            <div className="font-mono text-[11px] text-[#8E7A8F]">{r.nis}</div>
                          </td>
                          <td className="px-3 py-3 text-[#574158]">{r.className}</td>
                          <td className="px-3 py-3 text-[#423243]">{r.subject}</td>
                          <td className="px-3 py-3 text-xs text-[#756276]">{r.semester}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">{r.tugas}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">{r.harian}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">{r.praktik}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">{r.uts}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">{r.uas}</td>
                          <td className="px-3 py-3 text-right font-mono font-bold text-[#6D546E] tabular-nums">
                            {r.finalScore.toFixed(1)}
                          </td>
                          <td className="px-3 py-3 text-center font-bold text-[#423243]">
                            {r.predicate}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(r.raw)}
                                title="Edit nilai"
                                className="rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] p-1.5 text-[#6D546E] hover:bg-[#ECE4EB]"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(r.raw)}
                                title="Hapus nilai"
                                className="rounded-xl border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </AnimatedSection>
          )}
        </>
      ) : (
        <div className="space-y-4">
          <AnimatedSection delay={0.04}>
            <div className="rounded-[22px] border border-[#D9CCD7] bg-[#E5DBE3] p-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#574158]">Kelas</label>
                  <select
                    value={bulkClassId}
                    onChange={(e) => setBulkClassId(e.target.value)}
                    className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.name} ({c.academicYear})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#574158]">
                    Mata Pelajaran
                  </label>
                  <select
                    value={bulkSubject}
                    onChange={(e) => setBulkSubject(e.target.value)}
                    className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                  >
                    {settings.subjects.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#574158]">Semester</label>
                  <select
                    value={bulkSemester}
                    onChange={(e) => setBulkSemester(e.target.value as SemesterType)}
                    className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                  >
                    <option value="Ganjil">Ganjil</option>
                    <option value="Genap">Genap</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#574158]">
                    Tahun Ajaran
                  </label>
                  <input
                    type="text"
                    value={bulkAcademicYear}
                    onChange={(e) => setBulkAcademicYear(e.target.value)}
                    className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[#D5C6D3] pt-3">
                <p className="text-xs text-[#574158]">
                  Ketik angka 0–100 di tiap kolom. Nilai Akhir & Predikat dihitung otomatis.
                </p>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  disabled={savingBulk || bulkClassStudents.length === 0}
                  onClick={handleSaveBulk}
                  className="inline-flex items-center gap-2 rounded-full bg-[#6D546E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#574158] disabled:opacity-45 whitespace-nowrap"
                >
                  <Save className="h-4 w-4" />
                  {savingBulk ? 'Menyimpan...' : 'Simpan Semua Nilai'}
                </motion.button>
              </div>
            </div>
          </AnimatedSection>

          {bulkClassStudents.length === 0 ? (
            <EmptyState
              icon={TableProperties}
              title="Belum Ada Siswa di Kelas Ini"
              description="Pilih kelas lain yang sudah memiliki siswa atau tambahkan siswa terlebih dahulu."
              actionLabel="Kelola Siswa"
              onAction={() => onNavigate('students')}
            />
          ) : (
            <AnimatedSection delay={0.08}>
              <div className="overflow-hidden rounded-[22px] border border-[#D9CCD7] bg-white shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#E5DAE4] bg-[#ECE4EB]/65 text-xs font-semibold text-[#574158]">
                      <tr>
                        <th className="px-3 py-3 w-10">No</th>
                        <th className="px-3 py-3 min-w-[180px]">Nama Siswa</th>
                        <th className="px-2 py-3 w-24 text-center">Tugas ({settings.weights.tugas}%)</th>
                        <th className="px-2 py-3 w-24 text-center">Harian ({settings.weights.harian}%)</th>
                        <th className="px-2 py-3 w-24 text-center">Praktik ({settings.weights.praktik}%)</th>
                        <th className="px-2 py-3 w-24 text-center">UTS ({settings.weights.uts}%)</th>
                        <th className="px-2 py-3 w-24 text-center">UAS ({settings.weights.uas}%)</th>
                        <th className="px-3 py-3 w-24 text-right">Nilai Akhir</th>
                        <th className="px-3 py-3 w-20 text-center">Predikat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0E8EF]">
                      {bulkClassStudents.map((s, idx) => {
                        const sid = s.id!;
                        const row = bulkRows[sid] ?? {
                          studentId: sid,
                          tugas: '',
                          harian: '',
                          praktik: '',
                          uts: '',
                          uas: '',
                        };
                        const finalScore = calculateFinalScore(
                          {
                            tugas: clampScore(Number(row.tugas || 0)),
                            harian: clampScore(Number(row.harian || 0)),
                            praktik: clampScore(Number(row.praktik || 0)),
                            uts: clampScore(Number(row.uts || 0)),
                            uas: clampScore(Number(row.uas || 0)),
                          },
                          settings.weights
                        );
                        const hasVal =
                          row.tugas !== '' ||
                          row.harian !== '' ||
                          row.praktik !== '' ||
                          row.uts !== '' ||
                          row.uas !== '';
                        const pred = getPredicate(finalScore, settings.predicateRules).grade;

                        return (
                          <tr key={sid} className="hover:bg-[#FAF8F5]">
                            <td className="px-3 py-2 text-[#756276] tabular-nums">{idx + 1}</td>
                            <td className="px-3 py-2">
                              <div className="font-medium text-[#423243]">{s.fullName}</div>
                              <div className="font-mono text-[11px] text-[#8E7A8F]">{s.nis}</div>
                            </td>
                            {(['tugas', 'harian', 'praktik', 'uts', 'uas'] as const).map((field) => (
                              <td key={field} className="px-2 py-2">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  step="0.5"
                                  value={row[field]}
                                  onChange={(e) => handleBulkCellChange(sid, field, e.target.value)}
                                  placeholder="0"
                                  className="w-full rounded-lg border border-[#D5C6D3] bg-white px-2 py-1.5 text-right font-mono text-xs tabular-nums focus:border-[#6D546E] focus:outline-none"
                                />
                              </td>
                            ))}
                            <td className="px-3 py-2 text-right font-mono font-bold text-[#6D546E] tabular-nums">
                              {hasVal ? finalScore.toFixed(1) : '-'}
                            </td>
                            <td className="px-3 py-2 text-center font-bold text-[#423243]">
                              {hasVal ? pred : '-'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </AnimatedSection>
          )}
        </div>
      )}

      {/* Animated Single Grade Add / Edit Modal */}
      <AnimatedModal isOpen={modalOpen} onClose={() => setModalOpen(false)} maxWidthClass="max-w-lg">
        <div className="rounded-[22px] border border-[#D5C6D3] bg-[#FAF8F5] p-6 shadow-xl">
          <div className="flex items-center justify-between border-b border-[#E5DAE4] pb-4">
            <h2 className="font-display text-base font-bold text-[#423243]">
              {editingGrade ? 'Edit Nilai Siswa' : 'Input Nilai Siswa'}
            </h2>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg p-1 text-[#756276] hover:bg-[#ECE4EB] hover:text-[#423243]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSaveSingle} className="mt-4 space-y-4">
            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#574158]">Kelas</label>
                <select
                  value={formClassId}
                  disabled={!!editingGrade}
                  onChange={(e) => {
                    const cid = e.target.value;
                    setFormClassId(cid);
                    const first = students.find((s) => String(s.classId) === cid);
                    setFormStudentId(first?.id !== undefined ? String(first.id) : '');
                  }}
                  className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm disabled:bg-[#ECE4EB]/60"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#574158]">Siswa</label>
                <select
                  value={formStudentId}
                  disabled={!!editingGrade}
                  onChange={(e) => setFormStudentId(e.target.value)}
                  className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm disabled:bg-[#ECE4EB]/60"
                >
                  <option value="">-- Pilih Siswa --</option>
                  {studentsForModalClass.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.fullName} ({s.nis})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#574158]">
                  Mata Pelajaran
                </label>
                <select
                  value={formSubject}
                  onChange={(e) => setFormSubject(e.target.value)}
                  className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm"
                >
                  {settings.subjects.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#574158]">Semester</label>
                <select
                  value={formSemester}
                  onChange={(e) => setFormSemester(e.target.value as SemesterType)}
                  className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm"
                >
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#574158]">
                  Tahun Ajaran
                </label>
                <input
                  type="text"
                  value={formAcademicYear}
                  onChange={(e) => setFormAcademicYear(e.target.value)}
                  className="w-full rounded-xl border border-[#D5C6D3] bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {(['tugas', 'harian', 'praktik', 'uts', 'uas'] as const).map((field) => (
                <div key={field}>
                  <label className="mb-1 block text-xs font-semibold text-[#574158] uppercase">
                    {field}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={formScores[field]}
                    onChange={(e) =>
                      setFormScores((prev) => ({ ...prev, [field]: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#D5C6D3] bg-white px-2.5 py-2 text-right font-mono text-sm tabular-nums focus:border-[#6D546E] focus:outline-none"
                    required
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-[#D5C6D3] bg-[#ECE4EB] px-4 py-3 text-sm">
              <span className="font-medium text-[#423243]">Hasil Perhitungan Otomatis</span>
              <span className="font-mono font-bold text-[#6D546E] tabular-nums">
                {liveModalFinal.finalScore.toFixed(1)} · Predikat {liveModalFinal.pred.grade} (
                {liveModalFinal.pred.label})
              </span>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-[#D5C6D3] bg-white px-4 py-2 text-sm font-medium text-[#423243] hover:bg-[#ECE4EB]/50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingSingle}
                className="rounded-xl bg-[#6D546E] px-4 py-2 text-sm font-medium text-white hover:bg-[#574158] disabled:opacity-50"
              >
                {savingSingle ? 'Menyimpan...' : 'Simpan Nilai'}
              </button>
            </div>
          </form>
        </div>
      </AnimatedModal>

      <ConfirmModal
        isOpen={!!deleteTarget}
        title="Hapus Data Nilai?"
        description="Nilai mata pelajaran ini akan dihapus secara permanen dari database lokal."
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
