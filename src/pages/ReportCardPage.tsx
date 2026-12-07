import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { FileDown, FileSpreadsheet, GraduationCap, Printer } from 'lucide-react';
import type {
  AppSettings,
  AttendanceRecord,
  GradeRecord,
  NavigationPage,
  SchoolClass,
  SemesterType,
  Student,
} from '../types/academic';
import { formatDateID, getPredicate, getSemesterBounds, getTodayISO } from '../utils/calculations';
import { exportReportCardPDF } from '../utils/exporters';
import { EmptyState } from '../components/EmptyState';
import { AnimatedSection } from '../components/MotionPrimitives';

interface ReportCardPageProps {
  classes: SchoolClass[];
  students: Student[];
  grades: GradeRecord[];
  attendance: AttendanceRecord[];
  settings: AppSettings;
  onNavigate: (page: NavigationPage) => void;
}

export const ReportCardPage: React.FC<ReportCardPageProps> = ({
  classes,
  students,
  grades,
  attendance,
  settings,
  onNavigate,
}) => {
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [semester, setSemester] = useState<SemesterType>(settings.activeSemester);
  const [academicYear, setAcademicYear] = useState<string>(settings.activeAcademicYear);

  useEffect(() => {
    if (!selectedClassId && classes[0]?.id !== undefined) {
      setSelectedClassId(String(classes[0].id));
    }
  }, [classes, selectedClassId]);

  const classStudents = useMemo(() => {
    const cid = Number(selectedClassId);
    if (!cid) return [];
    return students
      .filter((s) => s.classId === cid)
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
  }, [students, selectedClassId]);

  useEffect(() => {
    if (
      classStudents.length > 0 &&
      !classStudents.some((s) => String(s.id) === selectedStudentId)
    ) {
      setSelectedStudentId(String(classStudents[0].id));
    } else if (classStudents.length === 0) {
      setSelectedStudentId('');
    }
  }, [classStudents, selectedStudentId]);

  const selectedClass = useMemo(
    () => classes.find((c) => String(c.id) === selectedClassId) ?? null,
    [classes, selectedClassId]
  );

  const selectedStudent = useMemo(
    () => students.find((s) => String(s.id) === selectedStudentId) ?? null,
    [students, selectedStudentId]
  );

  const studentGrades = useMemo(() => {
    const sid = Number(selectedStudentId);
    if (!sid) return [];
    return grades
      .filter(
        (g) =>
          g.studentId === sid &&
          g.semester === semester &&
          g.academicYear === academicYear
      )
      .sort((a, b) => a.subject.localeCompare(b.subject, 'id'));
  }, [grades, selectedStudentId, semester, academicYear]);

  const averageScore = useMemo(() => {
    if (studentGrades.length === 0) return 0;
    return (
      studentGrades.reduce((sum, g) => sum + g.finalScore, 0) / studentGrades.length
    );
  }, [studentGrades]);

  const classRanking = useMemo(() => {
    const cid = Number(selectedClassId);
    const sid = Number(selectedStudentId);
    if (!cid || !sid || classStudents.length === 0) {
      return { rank: 0, total: classStudents.length };
    }

    const avgByStudent = classStudents.map((s) => {
      const sGrades = grades.filter(
        (g) =>
          g.studentId === s.id &&
          g.semester === semester &&
          g.academicYear === academicYear
      );
      const avg =
        sGrades.length > 0
          ? sGrades.reduce((sum, g) => sum + g.finalScore, 0) / sGrades.length
          : -1;
      return { studentId: s.id, avg };
    });

    const ranked = avgByStudent
      .filter((x) => x.avg >= 0)
      .sort((a, b) => b.avg - a.avg);
    const idx = ranked.findIndex((x) => x.studentId === sid);
    return {
      rank: idx >= 0 ? idx + 1 : 0,
      total: classStudents.length,
    };
  }, [classStudents, grades, selectedClassId, selectedStudentId, semester, academicYear]);

  const attendanceSummary = useMemo(() => {
    const sid = Number(selectedStudentId);
    if (!sid) return { hadir: 0, izin: 0, sakit: 0, alpa: 0 };
    const bounds = getSemesterBounds(academicYear, semester);
    const records = attendance.filter(
      (a) => a.studentId === sid && a.date >= bounds.start && a.date <= bounds.end
    );
    return {
      hadir: records.filter((r) => r.status === 'Hadir').length,
      izin: records.filter((r) => r.status === 'Izin').length,
      sakit: records.filter((r) => r.status === 'Sakit').length,
      alpa: records.filter((r) => r.status === 'Alpa').length,
    };
  }, [attendance, selectedStudentId, academicYear, semester]);

  if (classes.length === 0 || students.length === 0) {
    return (
      <EmptyState
        icon={FileSpreadsheet}
        title="Belum Ada Data Siswa untuk Rapor"
        description="Tambahkan kelas, siswa, dan nilai akademik terlebih dahulu agar laporan hasil belajar (rapor) dapat ditampilkan dan dicetak."
        actionLabel={classes.length === 0 ? 'Buka Manajemen Kelas' : 'Buka Data Siswa'}
        onAction={() => onNavigate(classes.length === 0 ? 'classes' : 'students')}
      />
    );
  }

  return (
    <div className="space-y-5">
      <AnimatedSection>
        <div className="rounded-[22px] border border-[#D9CCD7] bg-[#E5DBE3] p-4 no-print">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#574158]">Kelas</label>
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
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
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
              >
                {classStudents.length === 0 ? (
                  <option value="">Tidak ada siswa</option>
                ) : (
                  classStudents.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.fullName} ({s.nis})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#574158]">Semester</label>
              <select
                value={semester}
                onChange={(e) => setSemester(e.target.value as SemesterType)}
                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#574158]">Tahun Ajaran</label>
              <input
                type="text"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                disabled={!selectedStudent || !selectedClass}
                onClick={() => {
                  if (!selectedStudent || !selectedClass) return;
                  exportReportCardPDF({
                    settings,
                    student: selectedStudent,
                    schoolClass: selectedClass,
                    semester,
                    academicYear,
                    grades: studentGrades,
                    averageScore,
                    classRank: classRanking.rank,
                    totalStudentsInClass: classRanking.total,
                    attendanceSummary,
                  });
                }}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#6D546E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#574158] disabled:opacity-45 whitespace-nowrap"
              >
                <FileDown className="h-4 w-4" />
                Cetak PDF
              </motion.button>
              <button
                type="button"
                disabled={!selectedStudent}
                onClick={() => window.print()}
                title="Cetak melalui browser"
                className="inline-flex items-center justify-center rounded-full border border-[#D5C6D3] bg-[#FAF8F5] p-2 text-[#423243] hover:bg-white disabled:opacity-45"
              >
                <Printer className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </AnimatedSection>

      {!selectedStudent || !selectedClass ? (
        <EmptyState
          icon={GraduationCap}
          title="Pilih Siswa"
          description="Pilih kelas dan nama siswa untuk menampilkan pratinjau Laporan Hasil Belajar (Rapor)."
        />
      ) : (
        <AnimatedSection delay={0.06}>
          <div className="rounded-[22px] border border-[#D9CCD7] bg-white p-6 sm:p-8 shadow-xs">
            <div className="flex items-center gap-4 border-b-2 border-[#6D546E] pb-4">
              {settings.schoolLogo ? (
                <img
                  src={settings.schoolLogo}
                  alt="Logo Sekolah"
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 shrink-0 object-contain"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#6D546E] text-white">
                  <GraduationCap className="h-7 w-7" />
                </div>
              )}
              <div>
                <h2 className="font-display text-lg font-bold text-[#423243] sm:text-xl">
                  {settings.schoolName}
                </h2>
                <p className="text-xs text-[#756276] sm:text-sm">
                  {settings.schoolLevel ? `Jenjang ${settings.schoolLevel} · ` : ''}
                  {settings.schoolAddress}
                </p>
              </div>
            </div>

            <div className="mt-5 text-center">
              <h3 className="font-display text-base font-bold tracking-wide text-[#423243]">
                LAPORAN HASIL BELAJAR SISWA
              </h3>
              <p className="text-xs text-[#756276]">
                Semester {semester} · Tahun Ajaran {academicYear}
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-2 border-y border-[#E5DAE4] py-4 text-sm sm:grid-cols-2">
              <div className="flex justify-between gap-2">
                <span className="text-[#756276]">Nama Siswa</span>
                <span className="font-semibold text-[#423243]">{selectedStudent.fullName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#756276]">Kelas</span>
                <span className="font-semibold text-[#423243]">{selectedClass.name}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#756276]">NIS / NISN</span>
                <span className="font-mono text-[#423243] tabular-nums">
                  {selectedStudent.nis} / {selectedStudent.nisn || '-'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#756276]">Wali Kelas</span>
                <span className="font-medium text-[#423243]">{selectedClass.homeroomTeacher}</span>
              </div>
            </div>

            <div className="mt-6 overflow-x-auto">
              {studentGrades.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#D5C6D3] py-10 text-center text-sm text-[#756276]">
                  Belum ada nilai yang diinput untuk {selectedStudent.fullName} pada Semester{' '}
                  {semester} ({academicYear}).
                </div>
              ) : (
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="bg-[#6D546E] text-xs font-semibold text-white">
                      <th className="border border-[#6D546E] px-3 py-2.5 w-10">No</th>
                      <th className="border border-[#6D546E] px-3 py-2.5">Mata Pelajaran</th>
                      <th className="border border-[#6D546E] px-2.5 py-2.5 text-right">Tugas</th>
                      <th className="border border-[#6D546E] px-2.5 py-2.5 text-right">Harian</th>
                      <th className="border border-[#6D546E] px-2.5 py-2.5 text-right">Praktik</th>
                      <th className="border border-[#6D546E] px-2.5 py-2.5 text-right">UTS</th>
                      <th className="border border-[#6D546E] px-2.5 py-2.5 text-right">UAS</th>
                      <th className="border border-[#6D546E] px-3 py-2.5 text-right">Nilai Akhir</th>
                      <th className="border border-[#6D546E] px-3 py-2.5 text-center">Predikat</th>
                      <th className="border border-[#6D546E] px-3 py-2.5">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studentGrades.map((g, idx) => {
                      const rule = getPredicate(g.finalScore, settings.predicateRules);
                      return (
                        <tr key={g.id} className={idx % 2 === 1 ? 'bg-[#FAF8F5]' : 'bg-white'}>
                          <td className="border border-[#E5DAE4] px-3 py-2 text-[#756276] tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="border border-[#E5DAE4] px-3 py-2 font-medium text-[#423243]">
                            {g.subject}
                          </td>
                          <td className="border border-[#E5DAE4] px-2.5 py-2 text-right font-mono tabular-nums">
                            {g.tugas}
                          </td>
                          <td className="border border-[#E5DAE4] px-2.5 py-2 text-right font-mono tabular-nums">
                            {g.harian}
                          </td>
                          <td className="border border-[#E5DAE4] px-2.5 py-2 text-right font-mono tabular-nums">
                            {g.praktik}
                          </td>
                          <td className="border border-[#E5DAE4] px-2.5 py-2 text-right font-mono tabular-nums">
                            {g.uts}
                          </td>
                          <td className="border border-[#E5DAE4] px-2.5 py-2 text-right font-mono tabular-nums">
                            {g.uas}
                          </td>
                          <td className="border border-[#E5DAE4] px-3 py-2 text-right font-mono font-bold text-[#6D546E] tabular-nums">
                            {g.finalScore.toFixed(1)}
                          </td>
                          <td className="border border-[#E5DAE4] px-3 py-2 text-center font-bold text-[#423243]">
                            {g.predicate}
                          </td>
                          <td className="border border-[#E5DAE4] px-3 py-2 text-xs text-[#756276]">
                            {rule.label}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="overflow-hidden rounded-2xl border border-[#D9CCD7]">
                <div className="bg-[#ECE4EB] px-4 py-2 text-xs font-bold text-[#423243]">
                  Ringkasan Prestasi Akademik
                </div>
                <div className="divide-y divide-[#F0E8EF] text-sm">
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-[#756276]">Rata-rata Nilai</span>
                    <span className="font-mono font-bold text-[#6D546E] tabular-nums">
                      {studentGrades.length > 0 ? averageScore.toFixed(2) : '-'}
                    </span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-[#756276]">Predikat Keseluruhan</span>
                    <span className="font-bold text-[#423243]">
                      {studentGrades.length > 0
                        ? `${getPredicate(averageScore, settings.predicateRules).grade} (${getPredicate(averageScore, settings.predicateRules).label})`
                        : '-'}
                    </span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-[#756276]">Peringkat Kelas</span>
                    <span className="font-mono font-semibold text-[#423243] tabular-nums">
                      {classRanking.rank > 0
                        ? `Peringkat ${classRanking.rank} dari ${classRanking.total} siswa`
                        : '-'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#D9CCD7]">
                <div className="bg-[#ECE4EB] px-4 py-2 text-xs font-bold text-[#423243]">
                  Rekapitulasi Kehadiran (Semester {semester})
                </div>
                <div className="divide-y divide-[#F0E8EF] text-sm">
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-[#756276]">Hadir</span>
                    <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                      {attendanceSummary.hadir} hari
                    </span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-[#756276]">Izin</span>
                    <span className="font-mono font-semibold text-[#6D546E] tabular-nums">
                      {attendanceSummary.izin} hari
                    </span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-[#756276]">Sakit</span>
                    <span className="font-mono font-semibold text-amber-600 tabular-nums">
                      {attendanceSummary.sakit} hari
                    </span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-[#756276]">Tanpa Keterangan (Alpa)</span>
                    <span className="font-mono font-semibold text-red-600 tabular-nums">
                      {attendanceSummary.alpa} hari
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-8 text-center text-xs text-[#574158] sm:grid-cols-3">
              <div>
                <p>Mengetahui,</p>
                <p className="font-medium">Orang Tua / Wali Siswa</p>
                <p className="mt-14 font-semibold underline decoration-[#D5C6D3] underline-offset-4">
                  {selectedStudent.parentName || '...............................'}
                </p>
              </div>
              <div>
                <p>Mengetahui,</p>
                <p className="font-medium">Kepala Sekolah</p>
                <p className="mt-14 font-semibold underline decoration-[#D5C6D3] underline-offset-4">
                  {settings.principalName}
                </p>
              </div>
              <div>
                <p>Dicetak, {formatDateID(getTodayISO())}</p>
                <p className="font-medium">Wali Kelas {selectedClass.name}</p>
                <p className="mt-14 font-semibold underline decoration-[#D5C6D3] underline-offset-4">
                  {selectedClass.homeroomTeacher}
                </p>
              </div>
            </div>
          </div>
        </AnimatedSection>
      )}
    </div>
  );
};
