import type { GradeWeights, PredicateRule, SemesterType } from '../types/academic';

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthISO(): string {
  return getTodayISO().slice(0, 7);
}

export function formatDateID(isoDate?: string): string {
  if (!isoDate) return '-';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
}

export function formatShortDateID(isoDate?: string): string {
  if (!isoDate) return '-';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function clampScore(val: number): number {
  if (Number.isNaN(val)) return 0;
  return Math.max(0, Math.min(100, Math.round(val * 100) / 100));
}

export function calculateFinalScore(
  scores: { tugas: number; harian: number; praktik: number; uts: number; uas: number },
  weights: GradeWeights
): number {
  const totalWeight =
    weights.tugas + weights.harian + weights.praktik + weights.uts + weights.uas;
  if (totalWeight <= 0) return 0;
  const weighted =
    scores.tugas * weights.tugas +
    scores.harian * weights.harian +
    scores.praktik * weights.praktik +
    scores.uts * weights.uts +
    scores.uas * weights.uas;
  return Math.round((weighted / totalWeight) * 100) / 100;
}

export function getPredicate(score: number, rules: PredicateRule[]): PredicateRule {
  const sorted = [...rules].sort((a, b) => b.minScore - a.minScore);
  for (const rule of sorted) {
    if (score >= rule.minScore) {
      return rule;
    }
  }
  return sorted[sorted.length - 1] ?? { grade: 'D', minScore: 0, label: 'Perlu Bimbingan' };
}

export function validateWeightsTotal(weights: GradeWeights): number {
  return (
    Number(weights.tugas || 0) +
    Number(weights.harian || 0) +
    Number(weights.praktik || 0) +
    Number(weights.uts || 0) +
    Number(weights.uas || 0)
  );
}

export function getWeekBounds(anchorDate: string): { start: string; end: string } {
  const date = new Date(`${anchorDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    const today = getTodayISO();
    return { start: today, end: today };
  }
  const day = date.getDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const monday = new Date(date);
  monday.setDate(date.getDate() + diffToMon);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const toISO = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { start: toISO(monday), end: toISO(sunday) };
}

export function getMonthBounds(yearMonth: string): { start: string; end: string } {
  const [yStr, mStr] = yearMonth.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) {
    const cur = getCurrentMonthISO();
    return getMonthBounds(cur);
  }
  const lastDay = new Date(y, m, 0).getDate();
  return {
    start: `${yStr}-${mStr}-01`,
    end: `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function getSemesterBounds(
  academicYear: string,
  semester: SemesterType
): { start: string; end: string } {
  const parts = academicYear.split('/').map((s) => Number(s.trim()));
  const startYear = parts[0] || new Date().getFullYear();
  const endYear = parts[1] || startYear + 1;
  if (semester === 'Ganjil') {
    return {
      start: `${startYear}-07-01`,
      end: `${startYear}-12-31`,
    };
  }
  return {
    start: `${endYear}-01-01`,
    end: `${endYear}-06-30`,
  };
}

export function formatAcademicYearOptions(activeYear?: string): string[] {
  const nowYear = new Date().getFullYear();
  const base = new Set<string>([
    `${nowYear - 1}/${nowYear}`,
    `${nowYear}/${nowYear + 1}`,
    `${nowYear + 1}/${nowYear + 2}`,
    '2024/2025',
    '2025/2026',
    '2026/2027',
  ]);
  if (activeYear) base.add(activeYear);
  return Array.from(base).sort();
}
