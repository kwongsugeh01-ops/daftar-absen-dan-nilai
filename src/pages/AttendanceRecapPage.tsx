import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { BarChart3, FileSpreadsheet, FileText, Search } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AppSettings,
  AttendanceRecord,
  NavigationPage,
  SchoolClass,
  SemesterType,
  Student,
} from '../types/academic';
import {
  formatDateID,
  getCurrentMonthISO,
  getMonthBounds,
  getSemesterBounds,
  getTodayISO,
  getWeekBounds,
} from '../utils/calculations';
import {
  exportAttendanceRecapExcel,
  exportAttendanceRecapPDF,
  type AttendanceRecapRow,
} from '../utils/exporters';
import { EmptyState } from '../components/EmptyState';
import { AnimatedSection } from '../components/MotionPrimitives';

interface AttendanceRecapPageProps {
  classes: SchoolClass[];
  students: Student[];
  attendance: AttendanceRecord[];
  settings: AppSettings;
  onNavigate: (page: NavigationPage) => void;
}

type RecapPeriod = 'daily' | 'weekly' | 'monthly' | 'semester';

export const AttendanceRecapPage: React.FC<AttendanceRecapPageProps> = ({
  classes,
  students,
  attendance,
  settings,
  onNavigate,
}) => {
  const [period, setPeriod] = useState<RecapPeriod>('monthly');
  const [anchorDate, setAnchorDate] = useState<string>(getTodayISO());
  const [monthValue, setMonthValue] = useState<string>(getCurrentMonthISO());
  const [semesterValue, setSemesterValue] = useState<SemesterType>(settings.activeSemester);
  const [academicYear, setAcademicYear] = useState<string>(settings.activeAcademicYear);
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [searchName, setSearchName] = useState<string>('');

  const classMap = useMemo(() => {
    const map = new Map<number, SchoolClass>();
    classes.forEach((c) => {
      if (c.id !== undefined) map.set(c.id, c);
    });
    return map;
  }, [classes]);

  const dateBounds = useMemo(() => {
    if (period === 'daily') {
      return {
        start: anchorDate,
        end: anchorDate,
        label: `Harian (${formatDateID(anchorDate)})`,
      };
    }
    if (period === 'weekly') {
      const b = getWeekBounds(anchorDate);
      return {
        start: b.start,
        end: b.end,
        label: `Mingguan (${formatDateID(b.start)} - ${formatDateID(b.end)})`,
      };
    }
    if (period === 'monthly') {
      const b = getMonthBounds(monthValue);
      return {
        start: b.start,
        end: b.end,
        label: `Bulanan (${monthValue})`,
      };
    }
    const b = getSemesterBounds(academicYear, semesterValue);
    return {
      start: b.start,
      end: b.end,
      label: `Semester ${semesterValue} ${academicYear}`,
    };
  }, [period, anchorDate, monthValue, semesterValue, academicYear]);

  const filteredRecords = useMemo(() => {
    return attendance.filter(
      (rec) => rec.date >= dateBounds.start && rec.date <= dateBounds.end
    );
  }, [attendance, dateBounds]);

  const recapRows: AttendanceRecapRow[] = useMemo(() => {
    const countsByStudent = new Map<
      number,
      { hadir: number; izin: number; sakit: number; alpa: number }
    >();

    for (const rec of filteredRecords) {
      const cur = countsByStudent.get(rec.studentId) ?? {
        hadir: 0,
        izin: 0,
        sakit: 0,
        alpa: 0,
      };
      if (rec.status === 'Hadir') cur.hadir++;
      else if (rec.status === 'Izin') cur.izin++;
      else if (rec.status === 'Sakit') cur.sakit++;
      else if (rec.status === 'Alpa') cur.alpa++;
      countsByStudent.set(rec.studentId, cur);
    }

    return students
      .filter((s) => {
        if (classFilter !== 'ALL' && String(s.classId) !== classFilter) return false;
        if (searchName.trim()) {
          const q = searchName.toLowerCase();
          return (
            s.fullName.toLowerCase().includes(q) || s.nis.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .map((s) => {
        const c = countsByStudent.get(s.id ?? -1) ?? {
          hadir: 0,
          izin: 0,
          sakit: 0,
          alpa: 0,
        };
        const total = c.hadir + c.izin + c.sakit + c.alpa;
        const percentage = total > 0 ? (c.hadir / total) * 100 : 0;
        return {
          studentId: s.id ?? 0,
          nis: s.nis,
          fullName: s.fullName,
          className: classMap.get(s.classId)?.name || '-',
          hadir: c.hadir,
          izin: c.izin,
          sakit: c.sakit,
          alpa: c.alpa,
          total,
          percentage,
        };
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
  }, [students, filteredRecords, classFilter, searchName, classMap]);

  const totals = useMemo(() => {
    return recapRows.reduce(
      (acc, r) => ({
        hadir: acc.hadir + r.hadir,
        izin: acc.izin + r.izin,
        sakit: acc.sakit + r.sakit,
        alpa: acc.alpa + r.alpa,
      }),
      { hadir: 0, izin: 0, sakit: 0, alpa: 0 }
    );
  }, [recapRows]);

  const chartData = useMemo(() => {
    if (classFilter === 'ALL') {
      const byClass = new Map<
        string,
        { name: string; Hadir: number; Izin: number; Sakit: number; Alpa: number }
      >();
      for (const r of recapRows) {
        const entry = byClass.get(r.className) ?? {
          name: r.className,
          Hadir: 0,
          Izin: 0,
          Sakit: 0,
          Alpa: 0,
        };
        entry.Hadir += r.hadir;
        entry.Izin += r.izin;
        entry.Sakit += r.sakit;
        entry.Alpa += r.alpa;
        byClass.set(r.className, entry);
      }
      return Array.from(byClass.values());
    }
    return recapRows.slice(0, 15).map((r) => ({
      name: r.fullName.split(' ')[0],
      Hadir: r.hadir,
      Izin: r.izin,
      Sakit: r.sakit,
      Alpa: r.alpa,
    }));
  }, [recapRows, classFilter]);

  if (students.length === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title="Belum Ada Data Siswa"
        description="Tambahkan data kelas dan siswa terlebih dahulu untuk melihat rekapitulasi absensi."
        actionLabel="Buka Data Siswa"
        onAction={() => onNavigate('students')}
      />
    );
  }

  return (
    <div className="space-y-5">
      <AnimatedSection>
        <div className="rounded-[22px] border border-[#D9CCD7] bg-[#E5DBE3] p-4 space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Gliding Segmented Period Tabs */}
            <div className="inline-flex flex-wrap rounded-full border border-[#D5C6D3] bg-[#FAF8F5] p-1 gap-1">
              {(
                [
                  { id: 'daily', label: 'Harian' },
                  { id: 'weekly', label: 'Mingguan' },
                  { id: 'monthly', label: 'Bulanan' },
                  { id: 'semester', label: 'Semester' },
                ] as { id: RecapPeriod; label: string }[]
              ).map((tab) => {
                const isActive = period === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPeriod(tab.id)}
                    className={`relative rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      isActive ? 'text-white' : 'text-[#574158] hover:text-[#423243]'
                    }`}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="recapPeriodGlide"
                        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-[#6D546E]"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={recapRows.length === 0}
                onClick={() => exportAttendanceRecapExcel(recapRows, dateBounds.label)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-[#423243] hover:bg-white disabled:opacity-40 whitespace-nowrap"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                Export Excel
              </button>
              <button
                type="button"
                disabled={recapRows.length === 0}
                onClick={() =>
                  exportAttendanceRecapPDF(
                    recapRows,
                    settings,
                    dateBounds.label,
                    classFilter === 'ALL'
                      ? 'Semua Kelas'
                      : classMap.get(Number(classFilter))?.name || '-'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D5C6D3] bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-[#423243] hover:bg-white disabled:opacity-40 whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5 text-red-600" />
                Export PDF
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(period === 'daily' || period === 'weekly') && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#574158]">
                  {period === 'daily' ? 'Tanggal' : 'Tanggal dalam Minggu'}
                </label>
                <input
                  type="date"
                  value={anchorDate}
                  onChange={(e) => setAnchorDate(e.target.value)}
                  className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                />
              </div>
            )}

            {period === 'monthly' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#574158]">
                  Bulan
                </label>
                <input
                  type="month"
                  value={monthValue}
                  onChange={(e) => setMonthValue(e.target.value)}
                  className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                />
              </div>
            )}

            {period === 'semester' && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#574158]">
                    Semester
                  </label>
                  <select
                    value={semesterValue}
                    onChange={(e) => setSemesterValue(e.target.value as SemesterType)}
                    className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                  >
                    <option value="Ganjil">Ganjil (Jul - Des)</option>
                    <option value="Genap">Genap (Jan - Jun)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#574158]">
                    Tahun Ajaran
                  </label>
                  <input
                    type="text"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
                  />
                </div>
              </>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#574158]">
                Filter Kelas
              </label>
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#6D546E] focus:outline-none"
              >
                <option value="ALL">Semua Kelas</option>
                {classes.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#574158]">
                Cari Nama Siswa / NIS
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#756276]" />
                <input
                  type="text"
                  value={searchName}
                  onChange={(e) => setSearchName(e.target.value)}
                  placeholder="Ketik nama atau NIS..."
                  className="w-full rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] py-2 pl-9 pr-3 text-sm focus:border-[#6D546E] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      </AnimatedSection>

      {/* KPI Cards */}
      <AnimatedSection delay={0.04}>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-[20px] border border-[#D9CCD7] bg-white p-4">
            <p className="text-xs font-medium text-[#756276]">Total Hadir</p>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              {totals.hadir}
            </p>
          </div>
          <div className="rounded-[20px] border border-[#D9CCD7] bg-white p-4">
            <p className="text-xs font-medium text-[#756276]">Total Izin</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#6D546E] tabular-nums">
              {totals.izin}
            </p>
          </div>
          <div className="rounded-[20px] border border-[#D9CCD7] bg-white p-4">
            <p className="text-xs font-medium text-[#756276]">Total Sakit</p>
            <p className="mt-1 font-mono text-2xl font-bold text-amber-600 tabular-nums">
              {totals.sakit}
            </p>
          </div>
          <div className="rounded-[20px] border border-[#D9CCD7] bg-white p-4">
            <p className="text-xs font-medium text-[#756276]">Total Alpa</p>
            <p className="mt-1 font-mono text-2xl font-bold text-red-600 tabular-nums">
              {totals.alpa}
            </p>
          </div>
        </div>
      </AnimatedSection>

      {chartData.length > 0 && (
        <AnimatedSection delay={0.08}>
          <div className="rounded-[22px] border border-[#D9CCD7] bg-[#E5DBE3] p-5">
            <div className="mb-3">
              <h2 className="font-display text-sm font-bold text-[#423243]">
                Grafik Kehadiran Siswa
              </h2>
              <p className="text-xs text-[#756276]">{dateBounds.label}</p>
            </div>
            <div className="h-72 w-full rounded-2xl border border-[#EAE0E9] bg-[#FAF8F5] p-3">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8DFEA" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#756276' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#756276' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Hadir" fill="#78BAC2" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Izin" fill="#8B748C" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Sakit" fill="#E5AE49" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Alpa" fill="#E56B8B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </AnimatedSection>
      )}

      <AnimatedSection delay={0.12}>
        <div className="overflow-hidden rounded-[22px] border border-[#D9CCD7] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5DAE4] bg-[#ECE4EB]/65 text-xs font-semibold text-[#574158]">
                <tr>
                  <th className="px-4 py-3.5 w-12">No</th>
                  <th className="px-4 py-3.5">NIS</th>
                  <th className="px-4 py-3.5">Nama Siswa</th>
                  <th className="px-4 py-3.5">Kelas</th>
                  <th className="px-4 py-3.5 text-right">Hadir</th>
                  <th className="px-4 py-3.5 text-right">Izin</th>
                  <th className="px-4 py-3.5 text-right">Sakit</th>
                  <th className="px-4 py-3.5 text-right">Alpa</th>
                  <th className="px-4 py-3.5 text-right">Pertemuan</th>
                  <th className="px-4 py-3.5 text-right">Persentase</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0E8EF]">
                {recapRows.map((r, idx) => (
                  <tr key={r.studentId} className="hover:bg-[#FAF8F5]">
                    <td className="px-4 py-3 text-[#756276] tabular-nums">{idx + 1}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#756276] tabular-nums">
                      {r.nis}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#423243]">{r.fullName}</td>
                    <td className="px-4 py-3 text-[#574158]">{r.className}</td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-700 tabular-nums">
                      {r.hadir}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[#6D546E] tabular-nums">
                      {r.izin}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-amber-600 tabular-nums">
                      {r.sakit}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-red-600 tabular-nums">
                      {r.alpa}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[#574158] tabular-nums">
                      {r.total}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#6D546E] tabular-nums">
                      {r.total > 0 ? `${r.percentage.toFixed(1)}%` : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </AnimatedSection>
    </div>
  );
};
