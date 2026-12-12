import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AppSettings,
  AttendanceRecord,
  GradeRecord,
  NavigationPage,
  ParentLeaveRequest,
  SchoolClass,
  Student,
} from '../types/academic';
import { formatShortDateID, getTodayISO } from '../utils/calculations';
import { AnimatedSection, CircularProgressRing } from '../components/MotionPrimitives';

interface DashboardPageProps {
  classes: SchoolClass[];
  students: Student[];
  attendance: AttendanceRecord[];
  grades: GradeRecord[];
  parentLeaves?: ParentLeaveRequest[];
  settings: AppSettings;
  onNavigate: (page: NavigationPage) => void;
}

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export const DashboardPage: React.FC<DashboardPageProps> = ({
  classes,
  students,
  attendance,
  grades,
  parentLeaves = [],
  settings,
  onNavigate,
}) => {
  const todayISO = getTodayISO();
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selectedCalDate, setSelectedCalDate] = useState<string>(todayISO);

  const stats = useMemo(() => {
    const totalStudents = students.length;
    const maleStudents = students.filter((s) => s.gender === 'Laki-laki').length;
    const femaleStudents = students.filter((s) => s.gender === 'Perempuan').length;
    const totalClasses = classes.length;

    const todayAtt = attendance.filter((a) => a.date === todayISO);
    const hadirToday = todayAtt.filter((a) => a.status === 'Hadir').length;
    const izinToday = todayAtt.filter((a) => a.status === 'Izin').length;
    const sakitToday = todayAtt.filter((a) => a.status === 'Sakit').length;
    const alpaToday = todayAtt.filter((a) => a.status === 'Alpa').length;

    const totalAttCount = attendance.length;
    const totalHadirAll = attendance.filter((a) => a.status === 'Hadir').length;
    const attendanceRate =
      totalAttCount > 0 ? Math.round((totalHadirAll / totalAttCount) * 100) : 0;

    const avgGrade =
      grades.length > 0
        ? grades.reduce((sum, g) => sum + g.finalScore, 0) / grades.length
        : 0;

    return {
      totalStudents,
      maleStudents,
      femaleStudents,
      totalClasses,
      hadirToday,
      izinToday,
      sakitToday,
      alpaToday,
      attendanceRate,
      totalAttCount,
      totalHadirAll,
      avgGrade,
    };
  }, [students, classes, attendance, grades, todayISO]);

  // Attendance dates set for calendar markers
  const attendanceDatesSet = useMemo(() => {
    const set = new Set<string>();
    attendance.forEach((a) => set.add(a.date));
    return set;
  }, [attendance]);

  const selectedDateAtt = useMemo(() => {
    const list = attendance.filter((a) => a.date === selectedCalDate);
    return {
      total: list.length,
      hadir: list.filter((a) => a.status === 'Hadir').length,
      izin: list.filter((a) => a.status === 'Izin').length,
      sakit: list.filter((a) => a.status === 'Sakit').length,
      alpa: list.filter((a) => a.status === 'Alpa').length,
    };
  }, [attendance, selectedCalDate]);

  // Calendar grid builder
  const calendarDays = useMemo(() => {
    const { year, month } = calendarMonth;
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday=0
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: { day: number | null; iso: string | null }[] = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, iso });
    }
    return cells;
  }, [calendarMonth]);

  const calendarMonthLabel = new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(calendarMonth.year, calendarMonth.month, 1));

  // Chart 1: Attendance trend
  const attendanceTrendData = useMemo(() => {
    const byDate = new Map<
      string,
      { date: string; label: string; Hadir: number; Izin: number; Sakit: number; Alpa: number }
    >();
    for (const rec of attendance) {
      const entry = byDate.get(rec.date) ?? {
        date: rec.date,
        label: formatShortDateID(rec.date).slice(0, 6),
        Hadir: 0,
        Izin: 0,
        Sakit: 0,
        Alpa: 0,
      };
      if (rec.status === 'Hadir') entry.Hadir++;
      else if (rec.status === 'Izin') entry.Izin++;
      else if (rec.status === 'Sakit') entry.Sakit++;
      else if (rec.status === 'Alpa') entry.Alpa++;
      byDate.set(rec.date, entry);
    }
    return Array.from(byDate.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-8);
  }, [attendance]);

  // Chart 2: Average grade per subject
  const gradeProgressData = useMemo(() => {
    const bySubject = new Map<
      string,
      { subject: string; sumFinal: number; sumUts: number; sumUas: number; count: number }
    >();
    for (const g of grades) {
      const cur = bySubject.get(g.subject) ?? {
        subject: g.subject,
        sumFinal: 0,
        sumUts: 0,
        sumUas: 0,
        count: 0,
      };
      cur.sumFinal += g.finalScore;
      cur.sumUts += g.uts;
      cur.sumUas += g.uas;
      cur.count += 1;
      bySubject.set(g.subject, cur);
    }
    return Array.from(bySubject.values()).map((item) => ({
      name: item.subject.length > 14 ? `${item.subject.slice(0, 12)}…` : item.subject,
      'Nilai Akhir': Number((item.sumFinal / item.count).toFixed(1)),
      UTS: Number((item.sumUts / item.count).toFixed(1)),
      UAS: Number((item.sumUas / item.count).toFixed(1)),
    }));
  }, [grades]);

  const classCards = useMemo(() => {
    const counts = new Map<number, number>();
    students.forEach((s) => counts.set(s.classId, (counts.get(s.classId) ?? 0) + 1));
    return classes
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'id'))
      .slice(0, 4)
      .map((c) => ({
        ...c,
        studentCount: c.id ? counts.get(c.id) ?? 0 : 0,
      }));
  }, [classes, students]);

  const malePercent =
    stats.totalStudents > 0
      ? Math.round((stats.maleStudents / stats.totalStudents) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {/* Empty Database Quick Onboarding */}
      {classes.length === 0 && students.length === 0 && (
        <AnimatedSection>
          <div className="flex flex-col gap-4 rounded-[22px] border border-[#D5C6D3] bg-[#E5DBE3] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-[#423243]">
                Selamat Datang di SIAS — {settings.schoolName}
              </h2>
              <p className="mt-1 text-sm text-[#6A576B]">
                Database lokal perangkat siap digunakan. Mulai dengan membuat kelas dan menambahkan data siswa.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => onNavigate('classes')}
                className="rounded-full bg-[#6D546E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#574158] whitespace-nowrap"
              >
                1. Buat Kelas
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => onNavigate('students')}
                className="rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-4 py-2 text-xs font-semibold text-[#423243] hover:bg-white whitespace-nowrap"
              >
                2. Data Siswa
              </motion.button>
            </div>
          </div>
        </AnimatedSection>
      )}

      {/* Main 12-Col Bento Layout Matching Reference Image */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left/Center Main Bento Stack (8 cols) */}
        <div className="space-y-5 xl:col-span-8">
          {/* Top Pair: Kelas & Wali Kelas + Rekap Kehadiran Hari Ini */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Card 1: Kelas & Wali Kelas (styled like Linked Teachers) */}
            <AnimatedSection delay={0.04}>
              <div className="flex h-full flex-col justify-between rounded-[22px] border border-[#D9CCD7] bg-[#E5DBE3] p-5">
                <div>
                  <div className="mb-3.5 flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-[#423243]">
                      Kelas & Wali Kelas
                    </h2>
                    <span className="font-mono text-xs font-semibold text-[#756276] tabular-nums">
                      {stats.totalClasses} kelas
                    </span>
                  </div>

                  {classCards.length === 0 ? (
                    <div className="rounded-2xl bg-[#FAF8F5] p-5 text-center text-xs text-[#756276]">
                      Belum ada kelas terdaftar.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {classCards.map((cls) => {
                        const initials = cls.homeroomTeacher
                          .split(' ')
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((p) => p[0]?.toUpperCase() ?? '')
                          .join('');
                        return (
                          <motion.div
                            key={cls.id}
                            whileHover={{ x: 2 }}
                            onClick={() => onNavigate('classes')}
                            className="flex cursor-pointer items-center justify-between gap-3 rounded-full border border-[#EAE0E9] bg-[#FAF8F5] py-1.5 pl-2 pr-3 transition-shadow hover:shadow-sm"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#8B748C] text-[11px] font-bold text-white">
                                {initials || 'KL'}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-[#423243]">
                                  {cls.name}
                                </p>
                                <p className="truncate text-[11px] text-[#756276]">
                                  {cls.homeroomTeacher}
                                </p>
                              </div>
                            </div>
                            <span className="flex h-7 shrink-0 items-center rounded-full bg-[#6D546E] px-2.5 font-mono text-[11px] font-semibold text-white tabular-nums">
                              {cls.studentCount}
                            </span>
                          </motion.div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="mt-3.5 flex justify-end">
                  <button
                    type="button"
                    onClick={() => onNavigate('classes')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#6D546E] hover:text-[#423243]"
                  >
                    Lihat semua
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </AnimatedSection>

            {/* Card 2: Rekap Kehadiran Hari Ini (styled like Upcoming events) */}
            <AnimatedSection delay={0.08}>
              <div className="flex h-full flex-col justify-between rounded-[22px] border border-[#D9CCD7] bg-[#E5DBE3] p-5">
                <div>
                  <div className="mb-3.5 flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-[#423243]">
                      Kehadiran Hari Ini
                    </h2>
                    <span className="text-xs text-[#756276]">
                      {formatShortDateID(todayISO)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] p-3">
                      <p className="text-[11px] font-medium text-[#756276]">Hadir</p>
                      <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
                        {stats.hadirToday}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] p-3">
                      <p className="text-[11px] font-medium text-[#756276]">Izin</p>
                      <p className="mt-1 font-mono text-xl font-bold text-sky-700 tabular-nums">
                        {stats.izinToday}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] p-3">
                      <p className="text-[11px] font-medium text-[#756276]">Sakit</p>
                      <p className="mt-1 font-mono text-xl font-bold text-amber-600 tabular-nums">
                        {stats.sakitToday}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] p-3">
                      <p className="text-[11px] font-medium text-[#756276]">Alpa</p>
                      <p className="mt-1 font-mono text-xl font-bold text-red-600 tabular-nums">
                        {stats.alpaToday}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('parent-portal')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#574158] hover:text-[#423243]"
                  >
                    <span>
                      Portal Wali Murid (
                      {settings.parentPortalEnabled !== false ? 'Aktif' : 'Nonaktif'}
                      {parentLeaves.filter((l) => l.approvalStatus === 'pending').length > 0
                        ? ` · ${parentLeaves.filter((l) => l.approvalStatus === 'pending').length} tunggu`
                        : ''}
                      )
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('attendance')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#6D546E] hover:text-[#423243]"
                  >
                    Isi absensi
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </AnimatedSection>
          </div>

          {/* Middle Wide Card: Kalender & Statistik Kehadiran (styled like My schedule) */}
          <AnimatedSection delay={0.12}>
            <div className="rounded-[22px] border border-[#D9CCD7] bg-[#E5DBE3] p-5">
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-[#423243]">
                  Kalender & Statistik Kehadiran
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('attendance-recap')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#6D546E] hover:text-[#423243]"
                >
                  Rekap lengkap
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* Mini Calendar matching reference image */}
                <div className="rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] p-3.5 lg:col-span-5">
                  <div className="mb-2.5 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() =>
                        setCalendarMonth((prev) =>
                          prev.month === 0
                            ? { year: prev.year - 1, month: 11 }
                            : { year: prev.year, month: prev.month - 1 }
                        )
                      }
                      aria-label="Bulan sebelumnya"
                      className="rounded-lg p-1 text-[#756276] hover:bg-[#ECE4EB]"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="text-xs font-bold capitalize text-[#423243]">
                      {calendarMonthLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCalendarMonth((prev) =>
                          prev.month === 11
                            ? { year: prev.year + 1, month: 0 }
                            : { year: prev.year, month: prev.month + 1 }
                        )
                      }
                      aria-label="Bulan berikutnya"
                      className="rounded-lg p-1 text-[#756276] hover:bg-[#ECE4EB]"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[#8B748C]">
                    {WEEKDAYS.map((w) => (
                      <div key={w} className="py-1">
                        {w}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1 text-center text-[11px] tabular-nums">
                    {calendarDays.map((cell, idx) => {
                      if (!cell.day || !cell.iso) {
                        return <div key={idx} className="h-7" />;
                      }
                      const isSelected = cell.iso === selectedCalDate;
                      const isToday = cell.iso === todayISO;
                      const hasRecord = attendanceDatesSet.has(cell.iso);

                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          onClick={() => setSelectedCalDate(cell.iso!)}
                          className={`relative flex h-7 items-center justify-center rounded-full font-medium transition-colors ${
                            isSelected
                              ? 'bg-[#6D546E] text-white font-bold'
                              : isToday
                                ? 'bg-[#ECE4EB] text-[#423243] font-bold'
                                : 'text-[#423243] hover:bg-[#ECE4EB]/70'
                          }`}
                        >
                          {cell.day}
                          {hasRecord && !isSelected && (
                            <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-[#E56B8B]" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2.5 flex items-center justify-between border-t border-[#EAE0E9] pt-2 text-[11px] text-[#756276]">
                    <span>{formatShortDateID(selectedCalDate)}</span>
                    <span className="font-mono font-semibold text-[#423243] tabular-nums">
                      {selectedDateAtt.total > 0
                        ? `H:${selectedDateAtt.hadir} · I:${selectedDateAtt.izin} · S:${selectedDateAtt.sakit} · A:${selectedDateAtt.alpa}`
                        : 'Belum ada absensi'}
                    </span>
                  </div>
                </div>

                {/* Attendance Chart */}
                <div className="rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] p-3.5 lg:col-span-7">
                  {attendanceTrendData.length === 0 ? (
                    <div className="flex h-52 flex-col items-center justify-center text-center">
                      <CalendarCheck className="h-7 w-7 text-[#8B748C]" />
                      <p className="mt-2 text-xs font-semibold text-[#423243]">
                        Belum Ada Riwayat Absensi
                      </p>
                      <p className="mt-1 text-[11px] text-[#756276]">
                        Grafik statistik kehadiran muncul otomatis setelah absensi disimpan.
                      </p>
                    </div>
                  ) : (
                    <div className="h-52 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={attendanceTrendData}
                          margin={{ top: 6, right: 8, left: -20, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#E8DFEA" />
                          <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#756276' }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#756276' }} />
                          <Tooltip />
                          <Legend wrapperStyle={{ fontSize: '11px' }} />
                          <Bar dataKey="Hadir" fill="#78BAC2" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="Izin" fill="#8B748C" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="Sakit" fill="#E5AE49" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="Alpa" fill="#E56B8B" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </AnimatedSection>

          {/* Bottom Wide Card: Statistik Siswa & Perkembangan Nilai (styled like My projects) */}
          <AnimatedSection delay={0.16}>
            <div className="rounded-[22px] border border-[#D9CCD7] bg-[#E5DBE3] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-[#423243]">
                  Statistik Siswa & Perkembangan Nilai
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('grades')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#6D546E] hover:text-[#423243]"
                >
                  Kelola nilai
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Quick 4 KPI Tiles */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] px-4 py-3">
                  <p className="text-[11px] font-medium text-[#756276]">Total Siswa</p>
                  <p className="mt-0.5 font-mono text-xl font-bold text-[#423243] tabular-nums">
                    {stats.totalStudents}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] px-4 py-3">
                  <p className="text-[11px] font-medium text-[#756276]">Laki-laki</p>
                  <p className="mt-0.5 font-mono text-xl font-bold text-[#6D546E] tabular-nums">
                    {stats.maleStudents}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] px-4 py-3">
                  <p className="text-[11px] font-medium text-[#756276]">Perempuan</p>
                  <p className="mt-0.5 font-mono text-xl font-bold text-[#8B748C] tabular-nums">
                    {stats.femaleStudents}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] px-4 py-3">
                  <p className="text-[11px] font-medium text-[#756276]">Jumlah Kelas</p>
                  <p className="mt-0.5 font-mono text-xl font-bold text-[#423243] tabular-nums">
                    {stats.totalClasses}
                  </p>
                </div>
              </div>

              {/* Grade Trend Chart */}
              <div className="rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] p-4">
                {gradeProgressData.length === 0 ? (
                  <div className="flex h-48 flex-col items-center justify-center text-center">
                    <TrendingUp className="h-7 w-7 text-[#8B748C]" />
                    <p className="mt-2 text-xs font-semibold text-[#423243]">
                      Belum Ada Data Nilai Siswa
                    </p>
                    <p className="mt-1 text-[11px] text-[#756276]">
                      Input nilai siswa untuk melihat grafik perkembangan nilai per mata pelajaran.
                    </p>
                  </div>
                ) : (
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={gradeProgressData}
                        margin={{ top: 6, right: 12, left: -18, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E8DFEA" />
                        <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#756276' }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#756276' }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Line
                          type="monotone"
                          dataKey="UTS"
                          stroke="#E5AE49"
                          strokeWidth={2}
                          dot={{ r: 3 }}
                        />
                        <Line
                          type="monotone"
                          dataKey="UAS"
                          stroke="#78BAC2"
                          strokeWidth={2}
                          dot={{ r: 3 }}
                        />
                        <Line
                          type="monotone"
                          dataKey="Nilai Akhir"
                          stroke="#6D546E"
                          strokeWidth={2.5}
                          dot={{ r: 4 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>
          </AnimatedSection>
        </div>

        {/* Right Vertical Rail: 3 Stacked Deep Mauve Progress Ring Cards (4 cols) */}
        <AnimatedSection delay={0.1} className="xl:col-span-4">
          <div className="flex h-full flex-col justify-between rounded-[26px] border border-[#D9CCD7] bg-[#E5DBE3] p-5">
            <div className="space-y-4">
              {/* Ring Card 1: Kehadiran */}
              <motion.div
                whileHover={{ y: -2 }}
                onClick={() => onNavigate('attendance-recap')}
                className="flex cursor-pointer flex-col items-center rounded-[22px] bg-[#8B748C] px-5 py-6 text-center text-white shadow-sm transition-shadow hover:shadow-md"
              >
                <p className="text-sm font-medium text-white/90">Tingkat Kehadiran</p>
                <div className="my-3.5">
                  <CircularProgressRing
                    value={stats.attendanceRate}
                    displayValue={`${stats.attendanceRate}%`}
                    color="#E56B8B"
                  />
                </div>
                <p className="text-xs text-white/80 tabular-nums">
                  {stats.totalAttCount > 0
                    ? `${stats.totalHadirAll} hadir dari ${stats.totalAttCount} catatan`
                    : 'Belum ada catatan absensi'}
                </p>
              </motion.div>

              {/* Ring Card 2: Rata-rata Nilai */}
              <motion.div
                whileHover={{ y: -2 }}
                onClick={() => onNavigate('grades')}
                className="flex cursor-pointer flex-col items-center rounded-[22px] bg-[#8B748C] px-5 py-6 text-center text-white shadow-sm transition-shadow hover:shadow-md"
              >
                <p className="text-sm font-medium text-white/90">Rata-rata Nilai</p>
                <div className="my-3.5">
                  <CircularProgressRing
                    value={stats.avgGrade}
                    displayValue={grades.length > 0 ? stats.avgGrade.toFixed(0) : '0'}
                    color="#78BAC2"
                  />
                </div>
                <p className="text-xs text-white/80 tabular-nums">
                  {grades.length > 0
                    ? `Rata-rata ${stats.avgGrade.toFixed(1)} dari ${grades.length} nilai`
                    : 'Belum ada nilai tercatat'}
                </p>
              </motion.div>

              {/* Ring Card 3: Rasio Siswa */}
              <motion.div
                whileHover={{ y: -2 }}
                onClick={() => onNavigate('students')}
                className="flex cursor-pointer flex-col items-center rounded-[22px] bg-[#8B748C] px-5 py-6 text-center text-white shadow-sm transition-shadow hover:shadow-md"
              >
                <p className="text-sm font-medium text-white/90">Siswa Laki-laki / Perempuan</p>
                <div className="my-3.5">
                  <CircularProgressRing
                    value={stats.totalStudents > 0 ? malePercent : 0}
                    displayValue={`${stats.totalStudents}`}
                    color="#E5AE49"
                  />
                </div>
                <p className="text-xs text-white/80 tabular-nums">
                  {stats.maleStudents} Laki-laki · {stats.femaleStudents} Perempuan
                </p>
              </motion.div>
            </div>

            <div className="mt-5 flex items-center justify-center">
              <button
                type="button"
                onClick={() => onNavigate('report-card')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#574158] underline decoration-[#8B748C]/50 underline-offset-4 hover:text-[#423243]"
              >
                Lihat Rapor Siswa
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </AnimatedSection>
      </div>
    </div>
  );
};
