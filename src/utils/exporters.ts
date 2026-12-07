import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type {
  AppSettings,
  AttendanceRecord,
  BackupPayload,
  Gender,
  GradeRecord,
  SchoolClass,
  SchoolLevel,
  SemesterType,
  Student,
} from '../types/academic';
import { formatDateID, formatShortDateID, getPredicate, getTodayISO } from './calculations';

function addSchoolPdfHeader(doc: jsPDF, settings: AppSettings, title: string, subtitle?: string): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  let textStartX = 14;

  if (settings.schoolLogo) {
    try {
      doc.addImage(settings.schoolLogo, 'PNG', 14, 10, 18, 18);
      textStartX = 36;
    } catch {
      try {
        doc.addImage(settings.schoolLogo, 'JPEG', 14, 10, 18, 18);
        textStartX = 36;
      } catch {
        textStartX = 14;
      }
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 37, 71);
  doc.text(settings.schoolName || 'SIAS Sekolah', textStartX, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const addressLine = settings.schoolLevel
    ? `Jenjang ${settings.schoolLevel} · ${settings.schoolAddress || '-'}`
    : settings.schoolAddress || '-';
  doc.text(addressLine, textStartX, 22);

  doc.setDrawColor(15, 37, 71);
  doc.setLineWidth(0.6);
  doc.line(14, 31, pageWidth - 14, 31);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(title, 14, 39);

  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(subtitle, 14, 45);
    return 50;
  }
  return 45;
}

function getLastTableY(doc: jsPDF, fallback: number): number {
  const last = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable;
  return last?.finalY ?? fallback;
}

// ======================= STUDENTS EXPORT / IMPORT =======================

export function exportStudentsExcel(
  students: Student[],
  classMap: Map<number, SchoolClass>
): void {
  const rows = students.map((s, idx) => ({
    No: idx + 1,
    NIS: s.nis,
    NISN: s.nisn || '-',
    'Nama Lengkap': s.fullName,
    'Jenis Kelamin': s.gender,
    'Tempat Lahir': s.birthPlace || '-',
    'Tanggal Lahir': s.birthDate || '-',
    Alamat: s.address || '-',
    'Nama Orang Tua/Wali': s.parentName || '-',
    'Nomor HP Orang Tua': s.parentPhone || '-',
    Kelas: classMap.get(s.classId)?.name || '-',
    'Tahun Ajaran': s.academicYear,
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data Siswa');
  XLSX.writeFile(wb, `Data_Siswa_${getTodayISO()}.xlsx`);
}

export function exportStudentsPDF(
  students: Student[],
  classMap: Map<number, SchoolClass>,
  settings: AppSettings,
  filterLabel?: string
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const startY = addSchoolPdfHeader(
    doc,
    settings,
    'DAFTAR DATA SISWA',
    `Tahun Ajaran ${settings.activeAcademicYear}${filterLabel ? ` · ${filterLabel}` : ''} · Dicetak ${formatDateID(getTodayISO())}`
  );

  autoTable(doc, {
    startY,
    head: [['No', 'NIS', 'NISN', 'Nama Lengkap', 'L/P', 'Tempat, Tgl Lahir', 'Kelas', 'Orang Tua/Wali', 'No. HP']],
    body: students.map((s, idx) => [
      idx + 1,
      s.nis,
      s.nisn || '-',
      s.fullName,
      s.gender === 'Laki-laki' ? 'L' : 'P',
      `${s.birthPlace || '-'}, ${formatShortDateID(s.birthDate)}`,
      classMap.get(s.classId)?.name || '-',
      s.parentName || '-',
      s.parentPhone || '-',
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 37, 71], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(`Data_Siswa_${getTodayISO()}.pdf`);
}

export function downloadStudentTemplateExcel(classes: SchoolClass[], activeAcademicYear: string): void {
  const sampleClass = classes[0]?.name || 'VII-A';
  const rows = [
    {
      NIS: '2025001',
      NISN: '0098765432',
      'Nama Lengkap': 'Contoh Nama Siswa',
      'Jenis Kelamin': 'Laki-laki',
      'Tempat Lahir': 'Bandung',
      'Tanggal Lahir': '2010-05-14',
      Alamat: 'Jl. Merdeka No. 10',
      'Nama Orang Tua': 'Budi Santoso',
      'Nomor HP Orang Tua': '081234567890',
      Kelas: sampleClass,
      'Tahun Ajaran': activeAcademicYear,
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template Siswa');
  XLSX.writeFile(wb, 'Template_Import_Siswa_SIAS.xlsx');
}

export interface ParsedStudentImportResult {
  validRows: Omit<Student, 'id' | 'createdAt'>[];
  errors: string[];
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normalizeExcelDate(val: unknown): string {
  if (typeof val === 'number') {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const str = String(val ?? '').trim();
  if (!str) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return str;
}

export async function parseStudentImportFile(
  file: File,
  classes: SchoolClass[],
  existingNisSet: Set<string>,
  defaultAcademicYear: string
): Promise<ParsedStudentImportResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) {
    return { validRows: [], errors: ['File tidak memiliki sheet data.'] };
  }
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[firstSheet], {
    defval: '',
  });

  if (rawRows.length === 0) {
    return { validRows: [], errors: ['File kosong, tidak ada baris siswa untuk diimpor.'] };
  }

  const classByName = new Map<string, SchoolClass>();
  for (const cls of classes) {
    classByName.set(cls.name.trim().toLowerCase(), cls);
  }

  const validRows: Omit<Student, 'id' | 'createdAt'>[] = [];
  const errors: string[] = [];
  const seenNisInFile = new Set<string>();

  rawRows.forEach((raw, index) => {
    const rowNum = index + 2;
    const mapped: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw)) {
      mapped[normalizeHeader(k)] = v;
    }

    const nis = String(mapped['nis'] ?? '').trim();
    const nisn = String(mapped['nisn'] ?? '').trim();
    const fullName = String(
      mapped['namalengkap'] ?? mapped['namalengkapsiswa'] ?? mapped['nama'] ?? mapped['namasiswa'] ?? ''
    ).trim();
    const rawGender = String(
      mapped['jeniskelamin'] ?? mapped['gender'] ?? mapped['jk'] ?? mapped['lp'] ?? 'Laki-laki'
    )
      .trim()
      .toLowerCase();
    const gender: Gender =
      rawGender === 'p' || rawGender.includes('perempuan') || rawGender === 'female'
        ? 'Perempuan'
        : 'Laki-laki';

    let birthPlace = String(mapped['tempatlahir'] ?? '').trim();
    let birthDate = normalizeExcelDate(mapped['tanggallahir'] ?? '');
    const ttl = String(mapped['tempattanggallahir'] ?? mapped['ttl'] ?? '').trim();
    if ((!birthPlace || !birthDate) && ttl) {
      const parts = ttl.split(',').map((s) => s.trim());
      if (!birthPlace && parts[0]) birthPlace = parts[0];
      if (!birthDate && parts[1]) birthDate = normalizeExcelDate(parts[1]);
    }

    const address = String(mapped['alamat'] ?? '').trim();
    const parentName = String(
      mapped['namaorangtua'] ?? mapped['namaorangtuawali'] ?? mapped['orangtua'] ?? mapped['wali'] ?? ''
    ).trim();
    const parentPhone = String(
      mapped['nomorhp'] ??
        mapped['nomorhporangtua'] ??
        mapped['nohporangtua'] ??
        mapped['nohp'] ??
        mapped['telepon'] ??
        ''
    ).trim();
    const className = String(mapped['kelas'] ?? '').trim();
    const academicYear = String(mapped['tahunajaran'] ?? defaultAcademicYear).trim() || defaultAcademicYear;

    if (!nis) {
      errors.push(`Baris ${rowNum}: NIS wajib diisi.`);
      return;
    }
    if (!fullName) {
      errors.push(`Baris ${rowNum} (NIS ${nis}): Nama lengkap wajib diisi.`);
      return;
    }
    if (existingNisSet.has(nis) || seenNisInFile.has(nis)) {
      errors.push(`Baris ${rowNum}: NIS ${nis} duplikat atau sudah terdaftar.`);
      return;
    }
    const matchedClass = classByName.get(className.toLowerCase());
    if (!matchedClass || !matchedClass.id) {
      errors.push(
        `Baris ${rowNum} (${fullName}): Kelas "${className || '-'}" belum terdaftar di Manajemen Kelas.`
      );
      return;
    }

    seenNisInFile.add(nis);
    validRows.push({
      nis,
      nisn,
      fullName,
      gender,
      birthPlace,
      birthDate,
      address,
      parentName,
      parentPhone,
      classId: matchedClass.id,
      academicYear,
    });
  });

  return { validRows, errors };
}

// ======================= ATTENDANCE RECAP EXPORT =======================

export interface AttendanceRecapRow {
  studentId: number;
  nis: string;
  fullName: string;
  className: string;
  hadir: number;
  izin: number;
  sakit: number;
  alpa: number;
  total: number;
  percentage: number;
}

export function exportAttendanceRecapExcel(
  rows: AttendanceRecapRow[],
  periodLabel: string
): void {
  const data = rows.map((r, idx) => ({
    No: idx + 1,
    NIS: r.nis,
    'Nama Siswa': r.fullName,
    Kelas: r.className,
    Hadir: r.hadir,
    Izin: r.izin,
    Sakit: r.sakit,
    Alpa: r.alpa,
    'Total Pertemuan': r.total,
    'Persentase Hadir (%)': `${r.percentage.toFixed(1)}%`,
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap Absensi');
  XLSX.writeFile(wb, `Rekap_Absensi_${periodLabel.replace(/\s+/g, '_')}.xlsx`);
}

export function exportAttendanceRecapPDF(
  rows: AttendanceRecapRow[],
  settings: AppSettings,
  periodLabel: string,
  classFilterLabel: string
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const startY = addSchoolPdfHeader(
    doc,
    settings,
    'LAPORAN REKAPITULASI KEHADIRAN SISWA',
    `Periode: ${periodLabel} · Kelas: ${classFilterLabel} · Dicetak ${formatDateID(getTodayISO())}`
  );

  autoTable(doc, {
    startY,
    head: [['No', 'NIS', 'Nama Siswa', 'Kelas', 'H', 'I', 'S', 'A', 'Total', '% Hadir']],
    body: rows.map((r, idx) => [
      idx + 1,
      r.nis,
      r.fullName,
      r.className,
      r.hadir,
      r.izin,
      r.sakit,
      r.alpa,
      r.total,
      `${r.percentage.toFixed(1)}%`,
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 37, 71], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right' },
      9: { halign: 'right' },
    },
  });

  doc.save(`Rekap_Absensi_${getTodayISO()}.pdf`);
}

// ======================= GRADES EXPORT =======================

export interface GradeExportRow {
  rank: number;
  nis: string;
  studentName: string;
  className: string;
  subject: string;
  semester: SemesterType;
  academicYear: string;
  tugas: number;
  harian: number;
  praktik: number;
  uts: number;
  uas: number;
  finalScore: number;
  predicate: string;
}

export function exportGradesExcel(rows: GradeExportRow[]): void {
  const data = rows.map((r) => ({
    Peringkat: r.rank,
    NIS: r.nis,
    'Nama Siswa': r.studentName,
    Kelas: r.className,
    'Mata Pelajaran': r.subject,
    Semester: r.semester,
    'Tahun Ajaran': r.academicYear,
    Tugas: r.tugas,
    Harian: r.harian,
    Praktik: r.praktik,
    UTS: r.uts,
    UAS: r.uas,
    'Nilai Akhir': r.finalScore,
    Predikat: r.predicate,
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Nilai Siswa');
  XLSX.writeFile(wb, `Nilai_Siswa_${getTodayISO()}.xlsx`);
}

export function exportGradesPDF(
  rows: GradeExportRow[],
  settings: AppSettings,
  filterSummary: string
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const startY = addSchoolPdfHeader(
    doc,
    settings,
    'DAFTAR NILAI AKADEMIK SISWA',
    `${filterSummary} · Dicetak ${formatDateID(getTodayISO())}`
  );

  autoTable(doc, {
    startY,
    head: [['Rank', 'NIS', 'Nama Siswa', 'Kelas', 'Mata Pelajaran', 'Sem', 'Tugas', 'Harian', 'Praktik', 'UTS', 'UAS', 'Akhir', 'Pred']],
    body: rows.map((r) => [
      r.rank,
      r.nis,
      r.studentName,
      r.className,
      r.subject,
      r.semester,
      r.tugas,
      r.harian,
      r.praktik,
      r.uts,
      r.uas,
      r.finalScore.toFixed(1),
      r.predicate,
    ]),
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [15, 37, 71], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(`Nilai_Siswa_${getTodayISO()}.pdf`);
}

// ======================= REPORT CARD (RAPOR) PDF =======================

export interface ReportCardPDFInput {
  settings: AppSettings;
  student: Student;
  schoolClass: SchoolClass;
  semester: SemesterType;
  academicYear: string;
  grades: GradeRecord[];
  averageScore: number;
  classRank: number;
  totalStudentsInClass: number;
  attendanceSummary: { hadir: number; izin: number; sakit: number; alpa: number };
}

export function exportReportCardPDF(input: ReportCardPDFInput): void {
  const {
    settings,
    student,
    schoolClass,
    semester,
    academicYear,
    grades,
    averageScore,
    classRank,
    totalStudentsInClass,
    attendanceSummary,
  } = input;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = addSchoolPdfHeader(
    doc,
    settings,
    'LAPORAN HASIL BELAJAR SISWA (RAPOR)',
    `Semester ${semester} · Tahun Ajaran ${academicYear}`
  );

  // Student identity grid
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 41, 59);

  const leftColX = 14;
  const rightColX = 115;

  doc.text(`Nama Siswa   : ${student.fullName}`, leftColX, y);
  doc.text(`Kelas               : ${schoolClass.name}`, rightColX, y);
  y += 5.5;
  doc.text(`NIS / NISN     : ${student.nis} / ${student.nisn || '-'}`, leftColX, y);
  doc.text(`Semester          : ${semester}`, rightColX, y);
  y += 5.5;
  doc.text(`Wali Kelas     : ${schoolClass.homeroomTeacher || '-'}`, leftColX, y);
  doc.text(`Tahun Ajaran   : ${academicYear}`, rightColX, y);
  y += 7;

  // Grades table
  autoTable(doc, {
    startY: y,
    head: [['No', 'Mata Pelajaran', 'Tugas', 'Harian', 'Praktik', 'UTS', 'UAS', 'Nilai Akhir', 'Predikat', 'Keterangan']],
    body: grades.map((g, idx) => {
      const predRule = getPredicate(g.finalScore, settings.predicateRules);
      return [
        idx + 1,
        g.subject,
        g.tugas,
        g.harian,
        g.praktik,
        g.uts,
        g.uas,
        g.finalScore.toFixed(1),
        g.predicate,
        predRule.label,
      ];
    }),
    styles: { fontSize: 8.5, cellPadding: 2.3 },
    headStyles: { fillColor: [15, 37, 71], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right', fontStyle: 'bold' },
      8: { halign: 'center', fontStyle: 'bold' },
    },
  });

  y = getLastTableY(doc, y + 30) + 8;

  // Summary + Attendance side-by-side tables
  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: pageWidth / 2 + 4 },
    head: [['Ringkasan Akademik', 'Hasil']],
    body: [
      ['Jumlah Mata Pelajaran', `${grades.length} Mapel`],
      ['Rata-rata Nilai Akhir', averageScore.toFixed(2)],
      ['Predikat Umum', getPredicate(averageScore, settings.predicateRules).grade],
      ['Peringkat Kelas', classRank > 0 ? `Peringkat ${classRank} dari ${totalStudentsInClass} siswa` : '-'],
    ],
    styles: { fontSize: 8.5, cellPadding: 2.3 },
    headStyles: { fillColor: [23, 52, 97], textColor: 255 },
  });

  const summaryEndY = getLastTableY(doc, y + 25);

  autoTable(doc, {
    startY: y,
    margin: { left: pageWidth / 2 + 4, right: 14 },
    head: [['Ketidakhadiran / Kehadiran', 'Jumlah']],
    body: [
      ['Hadir', `${attendanceSummary.hadir} hari`],
      ['Izin', `${attendanceSummary.izin} hari`],
      ['Sakit', `${attendanceSummary.sakit} hari`],
      ['Tanpa Keterangan (Alpa)', `${attendanceSummary.alpa} hari`],
    ],
    styles: { fontSize: 8.5, cellPadding: 2.3 },
    headStyles: { fillColor: [23, 52, 97], textColor: 255 },
  });

  const attEndY = getLastTableY(doc, y + 25);
  const sigY = Math.max(summaryEndY, attEndY) + 14;

  if (sigY < 260) {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);

    doc.text('Mengetahui,', 18, sigY);
    doc.text('Orang Tua / Wali Siswa', 18, sigY + 5);
    doc.text(student.parentName || '.........................', 18, sigY + 24);

    doc.text(`Dicetak, ${formatDateID(getTodayISO())}`, 136, sigY);
    doc.text('Wali Kelas', 136, sigY + 5);
    doc.text(schoolClass.homeroomTeacher || '.........................', 136, sigY + 24);

    doc.text('Kepala Sekolah', 82, sigY + 30);
    doc.setFont('helvetica', 'bold');
    doc.text(settings.principalName || '.........................', 82, sigY + 48);
  }

  const safeName = student.fullName.replace(/[^a-zA-Z0-9]/g, '_');
  doc.save(`Rapor_${safeName}_${semester}_${academicYear.replace('/', '-')}.pdf`);
}

// ======================= BACKUP & RESTORE (JSON + EXCEL) =======================

export function downloadBackupJSON(payload: BackupPayload): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SIAS_Backup_${getTodayISO()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function parseBackupJSONFile(file: File): Promise<BackupPayload> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<BackupPayload>;
  if (!parsed || parsed.app !== 'SIAS' || !Array.isArray(parsed.classes) || !Array.isArray(parsed.students)) {
    throw new Error('Format file JSON backup tidak valid atau bukan file backup SIAS.');
  }
  return {
    app: 'SIAS',
    version: parsed.version || 1,
    exportedAt: parsed.exportedAt || new Date().toISOString(),
    settings: parsed.settings!,
    classes: parsed.classes || [],
    students: parsed.students || [],
    attendance: parsed.attendance || [],
    grades: parsed.grades || [],
  };
}

export function exportFullBackupExcel(payload: BackupPayload): void {
  const wb = XLSX.utils.book_new();

  const settingsSheet = XLSX.utils.json_to_sheet([
    {
      id: payload.settings.id,
      schoolName: payload.settings.schoolName,
      schoolLevel: payload.settings.schoolLevel ?? 'SMA',
      schoolAddress: payload.settings.schoolAddress,
      principalName: payload.settings.principalName,
      operatorName: payload.settings.operatorName,
      activeAcademicYear: payload.settings.activeAcademicYear,
      activeSemester: payload.settings.activeSemester,
      subjectsJson: JSON.stringify(payload.settings.subjects),
      weightsJson: JSON.stringify(payload.settings.weights),
      predicateRulesJson: JSON.stringify(payload.settings.predicateRules),
    },
  ]);
  XLSX.utils.book_append_sheet(wb, settingsSheet, 'Pengaturan');

  const classesSheet = XLSX.utils.json_to_sheet(payload.classes);
  XLSX.utils.book_append_sheet(wb, classesSheet, 'Kelas');

  const studentsSheet = XLSX.utils.json_to_sheet(payload.students);
  XLSX.utils.book_append_sheet(wb, studentsSheet, 'Siswa');

  const attendanceSheet = XLSX.utils.json_to_sheet(payload.attendance);
  XLSX.utils.book_append_sheet(wb, attendanceSheet, 'Absensi');

  const gradesSheet = XLSX.utils.json_to_sheet(payload.grades);
  XLSX.utils.book_append_sheet(wb, gradesSheet, 'Nilai');

  XLSX.writeFile(wb, `SIAS_Data_Lengkap_${getTodayISO()}.xlsx`);
}

export async function parseFullBackupExcelFile(
  file: File,
  fallbackSettings: AppSettings
): Promise<BackupPayload> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const requiredSheets = ['Kelas', 'Siswa'];
  for (const name of requiredSheets) {
    if (!wb.SheetNames.includes(name)) {
      throw new Error(`Sheet "${name}" tidak ditemukan. Gunakan file Excel hasil ekspor lengkap SIAS.`);
    }
  }

  const classes = XLSX.utils.sheet_to_json<SchoolClass>(wb.Sheets['Kelas'] || {});
  const students = XLSX.utils.sheet_to_json<Student>(wb.Sheets['Siswa'] || {});
  const attendance = wb.Sheets['Absensi']
    ? XLSX.utils.sheet_to_json<AttendanceRecord>(wb.Sheets['Absensi'])
    : [];
  const grades = wb.Sheets['Nilai']
    ? XLSX.utils.sheet_to_json<GradeRecord>(wb.Sheets['Nilai'])
    : [];

  let settings = fallbackSettings;
  if (wb.Sheets['Pengaturan']) {
    const rawSet = XLSX.utils.sheet_to_json<Record<string, string>>(wb.Sheets['Pengaturan']);
    if (rawSet[0]) {
      const row = rawSet[0];
      const validLevels: SchoolLevel[] = ['PAUD', 'SD', 'SMP', 'SMA'];
      const parsedLevel = validLevels.includes(row.schoolLevel as SchoolLevel)
        ? (row.schoolLevel as SchoolLevel)
        : fallbackSettings.schoolLevel ?? 'SMA';
      settings = {
        ...fallbackSettings,
        id: 'main',
        schoolName: row.schoolName || fallbackSettings.schoolName,
        schoolLevel: parsedLevel,
        schoolAddress: row.schoolAddress || fallbackSettings.schoolAddress,
        principalName: row.principalName || fallbackSettings.principalName,
        operatorName: row.operatorName || fallbackSettings.operatorName,
        activeAcademicYear: row.activeAcademicYear || fallbackSettings.activeAcademicYear,
        activeSemester:
          row.activeSemester === 'Genap' ? 'Genap' : fallbackSettings.activeSemester,
        subjects: row.subjectsJson ? JSON.parse(row.subjectsJson) : fallbackSettings.subjects,
        weights: row.weightsJson ? JSON.parse(row.weightsJson) : fallbackSettings.weights,
        predicateRules: row.predicateRulesJson
          ? JSON.parse(row.predicateRulesJson)
          : fallbackSettings.predicateRules,
        onboardingCompleted: true,
      };
    }
  }

  return {
    app: 'SIAS',
    version: 1,
    exportedAt: new Date().toISOString(),
    settings,
    classes: classes.map((c) => ({ ...c, id: Number(c.id) })),
    students: students.map((s) => ({
      ...s,
      id: Number(s.id),
      classId: Number(s.classId),
      nis: String(s.nis),
      nisn: String(s.nisn || ''),
      parentPhone: String(s.parentPhone || ''),
    })),
    attendance: attendance.map((a) => ({
      ...a,
      id: Number(a.id),
      classId: Number(a.classId),
      studentId: Number(a.studentId),
    })),
    grades: grades.map((g) => ({
      ...g,
      id: Number(g.id),
      classId: Number(g.classId),
      studentId: Number(g.studentId),
      tugas: Number(g.tugas),
      harian: Number(g.harian),
      praktik: Number(g.praktik),
      uts: Number(g.uts),
      uas: Number(g.uas),
      finalScore: Number(g.finalScore),
    })),
  };
}
